/**
 * 换班动画（全身骨骼）：
 *   1. 旧角色从凳子上站起来，新角色从左侧走入（约 1s）
 *   2. 两人顶着额头对峙 3s，叉腰晃动，播放对峙音效
 *   3. 旧角色向右走出画面（约 0.9s）
 *   4. 新角色走到键盘前，坐上凳子，桌子淡入
 */
import type { Mounted } from "./characters/mount";

const WALK_IN_X = -60;
const ENTER_FROM_X = -320;
const LEAVE_TO_X = 340;
const CONFRONT_MS = 3000;
const SIT_MS = 700;

export interface HandoverHooks {
  onConfront?: () => void;
  onSeated?: () => void;
  /** 关闭换班动画时直接切换 */
  instant?: boolean;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 水平滑动。动画结束后把终点写进 inline style，而不是靠 fill: forwards：
 * 多个 forwards 动画叠在同一元素上时，取消最后一个会让第一个的终点"复活"。
 */
async function slide(
  el: HTMLElement,
  from: number,
  to: number,
  ms: number,
  easing: string,
  fade = false,
): Promise<void> {
  el.style.transform = `translateX(${from}px)`;
  await el.animate(
    [
      { transform: `translateX(${from}px)`, opacity: 1 },
      { transform: `translateX(${to}px)`, opacity: fade ? 0 : 1 },
    ],
    { duration: ms, easing },
  ).finished;
  el.style.transform = `translateX(${to}px)`;
  if (fade) el.style.opacity = "0";
}

export async function runHandover(
  out: Mounted | null,
  into: Mounted,
  hooks: HandoverHooks = {},
): Promise<void> {
  if (!out || hooks.instant) {
    if (out) {
      out.rig.dispose();
      out.el.remove();
    }
    into.rig.seated = true;
    hooks.onSeated?.();
    return;
  }

  // 1. 旧角色起身，新角色走入
  out.rig.reset();
  out.rig.seated = false;
  into.rig.seated = false;
  into.rig.walking = true;
  await slide(into.el, ENTER_FROM_X, WALK_IN_X, 1000, "ease-out");

  // 2. 对峙
  into.rig.walking = false;
  into.rig.confront = true;
  out.rig.confront = true;
  hooks.onConfront?.();
  await wait(CONFRONT_MS);
  into.rig.confront = false;
  out.rig.confront = false;

  // 3. 旧角色走出画面
  out.rig.walking = true;
  await slide(out.el, 0, LEAVE_TO_X, 900, "ease-in", true);
  out.rig.dispose();
  out.el.remove();

  // 4. 新角色走到键盘前坐下
  into.rig.walking = true;
  await slide(into.el, WALK_IN_X, 0, 700, "ease-in-out");
  into.el.style.transform = "";
  into.rig.walking = false;
  into.rig.seated = true;
  await wait(SIT_MS);
  hooks.onSeated?.();
}
