/** 与 src-tauri/src/settings.rs 的 Settings 字段保持一致。 */
export interface Settings {
  character: string;
  names: Record<string, string>;
  transition: boolean;
  auto_switch: boolean;
  auto_switch_minutes: number;
  clash_sound: boolean;
  pet_scale: number;
  mirror: boolean;
  reduce_motion: boolean;
  show_pet: boolean;
  always_on_top: boolean;
  all_desktops: boolean;
  click_through: boolean;
  paused: boolean;
  privacy: boolean;
  key_bubble: boolean;
  key_sound: boolean;
  key_volume: number;
  key_timbre: string;
  mouse_sound: boolean;
  mouse_volume: number;
  mouse_timbre: string;
  /** auto | zh-CN | en */
  language: string;
  /** work | party */
  stage_mode: string;
  /** full 全身 | half 半身 */
  view: string;
  /** 60 | 75 | 87 */
  kb_layout: string;
  numpad: boolean;
  keycap_legends: boolean;
  password_guard: boolean;
  fullscreen_hide: boolean;
  video_mute: boolean;
  /** none | green | blue | magenta | custom */
  live_bg: string;
  live_bg_color: string;
  onboarded: boolean;
  /** 桌宠窗口位置（物理像素），由 Rust 维护 */
  pet_pos: [number, number] | null;
}

export interface CharacterInfo {
  id: string;
  name: string;
  default_name: string;
}

export interface SettingsPayload extends Settings {
  characters: CharacterInfo[];
  autostart: boolean;
  input_monitoring: boolean;
  accessibility: boolean;
  screen_capture: boolean;
  /** 实际使用的语言：zh-CN | en */
  lang: string;
  platform: "macos" | "windows" | "linux";
  party_error: string | null;
}

export interface SystemState {
  fullscreen: boolean;
  video: boolean;
}

export interface PartyEvent {
  level: number;
  beat: boolean;
  playing: boolean;
}

export interface InputEvent {
  kind: "key_down" | "key_up" | "mouse_move" | "mouse_down" | "mouse_up" | "wheel";
  key: string | null;
}
