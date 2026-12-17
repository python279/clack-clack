import type { CharacterDef } from "./types";

/**
 * 角色目录。三位均为原创占位形象，发布前替换为正式美术。
 * id 顺序与 src-tauri/src/lib.rs 的 CATALOG 保持一致，默认角色为第一个。
 */
export const catalog: CharacterDef[] = [
  {
    id: "xuejie",
    defaultName: "学姐",
    hair: "long",
    glasses: true,
    palette: {
      skin: "#f9e0cf",
      hair: "#2b2233",
      hairShade: "#1c1624",
      eye: "#3b2a5a",
      outfit: "#f4f1ff",
      outfitAccent: "#5b6cc4",
      keyCap: "#f1eaf2",
      deskBase: "#6d6479",
    },
  },
  {
    id: "xiaokui",
    defaultName: "小葵",
    hair: "bob",
    glasses: false,
    palette: {
      skin: "#fbe3d4",
      hair: "#f08aa8",
      hairShade: "#d46a8a",
      eye: "#7a4a2a",
      outfit: "#ffd27a",
      outfitAccent: "#ff8a5b",
      keyCap: "#fff4e0",
      deskBase: "#8a6d4f",
    },
  },
  {
    id: "lanlan",
    defaultName: "蓝蓝",
    hair: "twin",
    glasses: false,
    palette: {
      skin: "#f6d7c3",
      hair: "#4a7fd1",
      hairShade: "#2f5ba6",
      eye: "#2f9ec9",
      outfit: "#2d3b55",
      outfitAccent: "#9bd1ff",
      keyCap: "#e6f2ff",
      deskBase: "#3a4a66",
    },
  },
];

export function byId(id: string): CharacterDef {
  return catalog.find((c) => c.id === id) ?? catalog[0];
}
