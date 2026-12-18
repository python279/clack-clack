/**
 * 角色定义（数据驱动）。
 *
 * 角色是一套程序生成的 SVG 骨骼：体型、发型、服装、配饰都由这里的数据决定，
 * 渲染见 figure.ts，动画见 rig.ts。以后想换成手绘或位图，只需替换对应部件的绘制函数。
 */
export type HairStyle =
  | "long"
  | "wavy"
  | "bob"
  | "curlbob"
  | "twin"
  | "ponytail"
  | "bun"
  | "sidetail";
export type Fringe = "swept" | "blunt" | "parted";
/** girl 少女（大头短腿）· youth 青年 · mature 成熟（小头长腿） */
export type Build = "girl" | "youth" | "mature";
export type Pattern = "solid" | "stripe" | "plaid" | "dots";
export type GlassesStyle = "thin" | "black" | "round";
export type SitStyle = "together" | "swing" | "cross" | "tap" | "jiggle" | "prim" | "tuck";
export type Sleeve = "none" | "short" | "three" | "long";

export interface Palette {
  skin: string;
  hair: string;
  hairShade: string;
  eye: string;
  /** 主色，用于键盘周边和默认点缀 */
  outfit: string;
  outfitAccent: string;
  keyCap: string;
  deskBase: string;
  /** 唇色，默认粉红 */
  lip?: string;
}

export interface Tint {
  color: string;
  color2?: string;
  pattern?: Pattern;
}

export type TopKind = "camisole" | "shirt" | "knit" | "hoodie" | "turtleneck" | "qipao" | "vest";
export interface TopSpec extends Tint {
  kind: TopKind;
  sleeve: Sleeve;
  /** 下摆位置，默认 waist */
  hem?: "crop" | "waist" | "hip";
  /** 外层背心 / 针织下面的衬衫颜色 */
  under?: string;
  /** 领结 / 蝴蝶结颜色 */
  tie?: string;
  trim?: string;
}

export interface LayerSpec extends Tint {
  kind: "blazer" | "cardigan" | "jacket";
  sleeve: Sleeve;
  open?: boolean;
  trim?: string;
}

export type BottomKind =
  | "pencil"
  | "mini"
  | "pleated"
  | "long"
  | "shorts"
  | "straight"
  | "wide"
  | "cargo";
export interface BottomSpec extends Tint {
  kind: BottomKind;
  /** 裙长，占大腿长的倍数（>1 过膝）。不填用各类型默认值 */
  length?: number;
  trim?: string;
}

export type LegwearKind = "bare" | "sheer" | "black" | "tights" | "overknee" | "socks";
export interface LegwearSpec {
  kind: LegwearKind;
  color?: string;
  trim?: string;
}

export type ShoeKind = "heels" | "loafer" | "sneaker" | "platform" | "boots" | "mary" | "flats";
export interface ShoeSpec {
  kind: ShoeKind;
  color: string;
  accent?: string;
}

export interface Outfit {
  top: TopSpec;
  layer?: LayerSpec;
  bottom: BottomSpec;
  legwear: LegwearSpec;
  shoes: ShoeSpec;
}

export type AccessoryKind =
  | "earrings"
  | "hairpin"
  | "bow"
  | "choker"
  | "necklace"
  | "badge"
  | "watch"
  | "scarf"
  | "headphones";
export interface Accessory {
  kind: AccessoryKind;
  color: string;
  /** hairpin 放在哪一侧 */
  side?: "l" | "r";
}

export interface CharacterDef {
  /** 必须与 src-tauri/src/settings.rs 的 CATALOG 一致 */
  id: string;
  defaultName: string;
  defaultNameEn: string;
  /** 人设一句话，仅用于文档和画廊 */
  persona: string;
  build: Build;
  hair: HairStyle;
  fringe: Fringe;
  glasses?: GlassesStyle;
  palette: Palette;
  outfit: Outfit;
  accessories: Accessory[];
  sit: SitStyle;
}
