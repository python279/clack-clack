/**
 * 换班动画：
 *   1. 新角色从左侧走入（约 1s）
 *   2. 两人顶着额头对峙 3s，播放对峙音效
 *   3. 旧角色向右离开（约 0.9s）
 *   4. 新角色走到键盘前坐下（约 0.7s），键盘淡入
 */
const WALK_IN_X = -60;
const ENTER_FROM_X = -320;
const LEAVE_TO_X = 340;
const CONFRONT_MS = 3000;

export interface HandoverHooks {
  onConfront?: () => void;
  onSeated?: () => void;
  /** 关闭换班动画时直接切换 */
  instant?: boolean;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runHandover(
  out: HTMLElement | null,
  into: HTMLElement,
  hooks: HandoverHooks = {},
): Promise<void> {
  if (!out || hooks.instant) {
    out?.remove();
    into.classList.add("seated");
    hooks.onSeated?.();
    return;
  }

  // 旧角色起身：键盘淡出
  out.classList.remove("seated");
  into.classList.add("walking");

  // 1. 新角色走入
  await into.animate(
    [{ transform: `translateX(${ENTER_FROM_X}px)` }, { transform: `translateX(${WALK_IN_X}px)` }],
    { duration: 1000, easing: "ease-out", fill: "forwards" },
  ).finished;

  // 2. 对峙
  out.classList.add("facing");
  into.classList.add("facing");
  hooks.onConfront?.();
  await wait(CONFRONT_MS);
  out.classList.remove("facing");
  into.classList.remove("facing");

  // 3. 旧角色离开
  await out.animate(
    [
      { transform: "translateX(0px)", opacity: 1 },
      { transform: `translateX(${LEAVE_TO_X}px)`, opacity: 0 },
    ],
    { duration: 900, easing: "ease-in", fill: "forwards" },
  ).finished;
  out.remove();

  // 4. 新角色走到键盘前坐下
  await into.animate(
    [{ transform: `translateX(${WALK_IN_X}px)` }, { transform: "translateX(0px)" }],
    { duration: 700, easing: "ease-in-out", fill: "forwards" },
  ).finished;
  into.getAnimations().forEach((a) => a.cancel());
  into.classList.remove("walking");
  into.classList.add("seated");
  hooks.onSeated?.();
}
