//! Party Time：采集系统正在播放的声音，做简单的节拍检测，推给桌宠窗口。
//!
//! - macOS 13+：ScreenCaptureKit 的音频输出（需要「屏幕录制」权限，排除本应用自己的声音）。
//! - Windows：WASAPI 回环录制默认输出设备。
//!
//! 采集只在内存里计算音量和节拍，不保存、不上传任何音频。

use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, mpsc};
use std::time::{Duration, Instant, SystemTime};
use tauri::{AppHandle, Emitter};

#[derive(Serialize, Clone)]
pub struct PartyEvent {
    /// 当前响度 0..1
    pub level: f32,
    /// 这一帧是否检测到节拍
    pub beat: bool,
    /// 最近是否有音乐在播放
    pub playing: bool,
}

/// 能量法节拍检测：当前窗口能量明显高于最近约 1 秒的平均能量时记为一拍。
struct Analyzer {
    app: AppHandle,
    window: Vec<f32>,
    history: Vec<f32>,
    last_beat: Instant,
    last_emit: Instant,
    last_sound: Instant,
    pending_beat: bool,
}

const WINDOW: usize = 1024;
const HISTORY: usize = 43;
const SILENCE_RMS: f32 = 0.004;

impl Analyzer {
    fn new(app: AppHandle) -> Self {
        let long_ago = Instant::now() - Duration::from_secs(60);
        Self {
            app,
            window: Vec::with_capacity(WINDOW),
            history: Vec::with_capacity(HISTORY),
            last_beat: long_ago,
            last_emit: long_ago,
            last_sound: long_ago,
            pending_beat: false,
        }
    }

    /// 输入单声道采样（-1..1）。
    fn push(&mut self, samples: impl Iterator<Item = f32>) {
        for s in samples {
            self.window.push(s);
            if self.window.len() == WINDOW {
                self.analyze();
                self.window.clear();
            }
        }
    }

    fn analyze(&mut self) {
        let energy = self.window.iter().map(|s| s * s).sum::<f32>() / WINDOW as f32;
        let rms = energy.sqrt();
        let avg = if self.history.is_empty() {
            energy
        } else {
            self.history.iter().sum::<f32>() / self.history.len() as f32
        };
        if self.history.len() == HISTORY {
            self.history.remove(0);
        }
        self.history.push(energy);

        let now = Instant::now();
        if rms > SILENCE_RMS {
            self.last_sound = now;
        }
        if rms > SILENCE_RMS * 2.0
            && energy > avg * 1.35
            && now.duration_since(self.last_beat) > Duration::from_millis(280)
        {
            self.last_beat = now;
            self.pending_beat = true;
        }

        // 限制到约 30 次/秒，节拍不会因为限流丢失
        if now.duration_since(self.last_emit) >= Duration::from_millis(33) {
            self.last_emit = now;
            let event = PartyEvent {
                level: (rms * 4.0).min(1.0),
                beat: std::mem::take(&mut self.pending_beat),
                playing: now.duration_since(self.last_sound) < Duration::from_secs(2),
            };
            let _ = self.app.emit("party", event);
        }
    }
}

/// 正在运行的采集。Drop 时停止。
pub struct Capture {
    stop: Option<mpsc::Sender<()>>,
}

impl Drop for Capture {
    fn drop(&mut self) {
        if let Some(tx) = self.stop.take() {
            let _ = tx.send(());
        }
    }
}

/// 检查采集是否还活着的间隔。
const WATCH_INTERVAL: Duration = Duration::from_secs(2);
/// 两次检查之间墙上时间超过这个值，说明系统刚睡眠唤醒过。
const SLEEP_GAP: Duration = Duration::from_secs(8);

/// 开始采集。采集在独立线程里运行；返回前会等待启动结果，便于把错误告诉用户。
///
/// 系统睡眠唤醒、切换输出设备后，系统声音流常常静默失效，所以线程会定时检查：
/// 发现刚睡眠唤醒或流报错，就重新建立采集；重建失败则下一轮继续重试。
pub fn start(app: AppHandle) -> Result<Capture, String> {
    let (stop_tx, stop_rx) = mpsc::channel::<()>();
    let (ready_tx, ready_rx) = mpsc::channel::<Result<(), String>>();
    std::thread::spawn(move || {
        let broken = Arc::new(AtomicBool::new(false));
        let open = || backend::open(Analyzer::new(app.clone()), broken.clone());
        let mut stream = match open() {
            Ok(stream) => {
                let _ = ready_tx.send(Ok(()));
                Some(stream)
            }
            Err(e) => {
                let _ = ready_tx.send(Err(e));
                return;
            }
        };
        let mut last = SystemTime::now();
        // 只有超时才继续循环；收到停止信号或 Capture 被丢弃都退出
        while let Err(mpsc::RecvTimeoutError::Timeout) = stop_rx.recv_timeout(WATCH_INTERVAL) {
            let now = SystemTime::now();
            let slept = now.duration_since(last).map_or(true, |d| d > SLEEP_GAP);
            last = now;
            if slept || broken.swap(false, Ordering::Relaxed) || stream.is_none() {
                drop(stream.take());
                stream = open().ok();
            }
        }
        drop(stream);
    });
    match ready_rx.recv_timeout(Duration::from_secs(10)) {
        Ok(Ok(())) => Ok(Capture {
            stop: Some(stop_tx),
        }),
        Ok(Err(e)) => Err(e),
        Err(_) => Err("启动系统声音采集超时".into()),
    }
}

#[cfg(target_os = "macos")]
mod backend {
    use super::Analyzer;
    use screencapturekit::prelude::*;
    use std::sync::atomic::AtomicBool;
    use std::sync::{Arc, Mutex};

    struct Handler(Mutex<Analyzer>);

    impl SCStreamOutputTrait for Handler {
        fn did_output_sample_buffer(&self, sample: CMSampleBuffer, kind: SCStreamOutputType) {
            if !matches!(kind, SCStreamOutputType::Audio) {
                return;
            }
            let Ok(list) = sample.audio_buffer_list() else { return };
            // 32 位浮点、每个声道一个缓冲区：只取第一个声道就足够判断节奏
            let Some(buffer) = list.buffer(0) else { return };
            let samples = buffer
                .data()
                .as_chunks::<4>()
                .0
                .iter()
                .map(|b| f32::from_ne_bytes(*b));
            if let Ok(mut analyzer) = self.0.lock() {
                analyzer.push(samples);
            }
        }
    }

    pub struct Stream(SCStream);

    impl Drop for Stream {
        fn drop(&mut self) {
            let _ = self.0.stop_capture();
        }
    }

    pub fn open(analyzer: Analyzer, _broken: Arc<AtomicBool>) -> Result<Stream, String> {
        if !crate::permissions::screen_capture_granted() {
            crate::permissions::request_screen_capture();
            return Err("需要「屏幕录制」权限才能采集系统声音，授权后请重启应用".into());
        }
        let content = SCShareableContent::get().map_err(|e| format!("无法获取屏幕内容：{e:?}"))?;
        let display = content
            .displays()
            .into_iter()
            .next()
            .ok_or("没有找到显示器")?;
        let filter = SCContentFilter::create()
            .with_display(&display)
            .with_excluding_windows(&[])
            .build()
            .map_err(|e| format!("{e:?}"))?;
        // 只要声音：画面尺寸压到最小、帧率压到最低
        let config = SCStreamConfiguration::new()
            .with_width(2)
            .with_height(2)
            .with_minimum_frame_interval(&CMTime::new(1, 1))
            .with_captures_audio(true)
            .with_excludes_current_process_audio(true)
            .with_sample_rate(48000)
            .with_channel_count(2);
        let mut stream = SCStream::new(&filter, &config).map_err(|e| format!("{e:?}"))?;
        stream
            .add_output_handler(Handler(Mutex::new(analyzer)), SCStreamOutputType::Audio)
            .map_err(|e| format!("{e:?}"))?;
        stream
            .start_capture()
            .map_err(|e| format!("无法开始采集（需要 macOS 13 或更高版本）：{e:?}"))?;
        Ok(Stream(stream))
    }
}

#[cfg(windows)]
mod backend {
    use super::Analyzer;
    use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
    use cpal::{SampleFormat, Stream};
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};

    pub fn open(mut analyzer: Analyzer, broken: Arc<AtomicBool>) -> Result<Stream, String> {
        let host = cpal::default_host();
        let device = host.default_output_device().ok_or("没有找到声音输出设备")?;
        let supported = device.default_output_config().map_err(|e| e.to_string())?;
        let format = supported.sample_format();
        let config = supported.config();
        let channels = config.channels.max(1) as usize;
        // 在输出设备上建立输入流，WASAPI 会自动使用回环录制
        let stream = device
            .build_input_stream_raw(
                config,
                format,
                move |data: &cpal::Data, _| match format {
                    SampleFormat::F32 => {
                        if let Some(s) = data.as_slice::<f32>() {
                            analyzer.push(s.chunks(channels).map(|f| f[0]));
                        }
                    }
                    SampleFormat::I16 => {
                        if let Some(s) = data.as_slice::<i16>() {
                            analyzer.push(s.chunks(channels).map(|f| f[0] as f32 / 32768.0));
                        }
                    }
                    SampleFormat::I32 => {
                        if let Some(s) = data.as_slice::<i32>() {
                            analyzer.push(s.chunks(channels).map(|f| f[0] as f32 / 2147483648.0));
                        }
                    }
                    _ => {}
                },
                move |e| {
                    // 输出设备被拔掉、切换或睡眠唤醒后流会失效，通知监视线程重建
                    eprintln!("系统声音采集出错: {e}");
                    broken.store(true, Ordering::Relaxed);
                },
                None,
            )
            .map_err(|e| e.to_string())?;
        stream.play().map_err(|e| e.to_string())?;
        Ok(stream)
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
mod backend {
    use super::Analyzer;
    use std::sync::Arc;
    use std::sync::atomic::AtomicBool;
    pub struct Stream;
    pub fn open(_analyzer: Analyzer, _broken: Arc<AtomicBool>) -> Result<Stream, String> {
        Err("当前平台不支持采集系统声音".into())
    }
}
