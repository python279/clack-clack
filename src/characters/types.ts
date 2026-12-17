/**
 * 角色定义（数据驱动）。
 *
 * 当前由 render.ts 用程序绘制 SVG 占位。后续替换为帧动画资源时，
 * 只需在 CharacterDef 里增加 assets 字段，main.ts 和 handover.ts 不需要改。
 */
export type HairStyle = "long" | "bob" | "twin";

export interface Palette {
  skin: string;
  hair: string;
  hairShade: string;
  eye: string;
  outfit: string;
  outfitAccent: string;
  keyCap: string;
  deskBase: string;
}

export interface CharacterDef {
  /** 必须与 src-tauri/src/lib.rs 的 CATALOG 一致 */
  id: string;
  defaultName: string;
  hair: HairStyle;
  glasses: boolean;
  palette: Palette;
}
