/**
 * 发型。坐标系与头部一致（头心约 160,92，下巴 134）。
 * back：画在躯干后面（披发、马尾）；front：画在脸前面（刘海、鬓发、辫子）。
 */
import { shade } from "./color";
import type { Fringe, HairStyle, Palette } from "./types";

export interface HairParts {
  back: string;
  front: string;
}

const cap = (hair: string) => `<ellipse cx="160" cy="86" rx="43" ry="47" fill="${hair}"/>`;

function fringe(kind: Fringe, hair: string, shade2: string): string {
  switch (kind) {
    case "blunt":
      return (
        `<path d="M119 94 C115 52 142 41 160 41 C181 41 205 52 201 94 L201 77 Q160 66 119 77Z" fill="${hair}"/>` +
        `<path d="M132 70 L130 80 M148 68 L147 78 M164 68 L165 78 M180 70 L182 80" stroke="${shade2}" stroke-width="2" opacity="0.4"/>`
      );
    case "parted":
      return (
        `<path d="M119 94 C117 54 140 43 160 46 C152 64 138 82 123 96Z" fill="${hair}"/>` +
        `<path d="M201 94 C203 54 180 43 160 46 C168 64 182 82 197 96Z" fill="${hair}"/>` +
        `<path d="M160 46 C150 62 140 76 128 90" stroke="${shade2}" stroke-width="2" fill="none" opacity="0.4"/>`
      );
    default:
      return (
        `<path d="M122 88 C124 52 150 44 160 44 C178 44 198 56 198 88 C186 76 176 66 160 62 C146 68 132 78 122 88Z" fill="${hair}"/>` +
        `<path d="M160 62 C176 66 186 76 198 88 C196 74 186 60 170 52Z" fill="${shade2}" opacity="0.5"/>`
      );
  }
}

export function hairParts(style: HairStyle, fr: Fringe, p: Palette, accent: string): HairParts {
  const h = p.hair;
  const s = p.hairShade;
  const front0 = fringe(fr, h, s);

  switch (style) {
    case "long":
      return {
        back:
          `<path d="M96 72 C88 140 90 200 102 240 L218 240 C230 200 232 140 224 72 C220 24 100 24 96 72Z" fill="${h}"/>` +
          `<path d="M108 120 C106 170 108 210 114 236 M212 120 C214 170 212 210 206 236" stroke="${s}" stroke-width="3" fill="none" opacity="0.35"/>`,
        front:
          front0 +
          `<path d="M121 82 C112 130 112 170 118 206 L133 202 C129 166 131 130 135 98Z" fill="${h}"/>` +
          `<path d="M199 82 C208 130 208 170 202 206 L187 202 C191 166 189 130 185 98Z" fill="${h}"/>`,
      };
    case "wavy": {
      let curls = "";
      for (let x = 108; x <= 212; x += 13) {
        curls += `<circle cx="${x}" cy="${236 + (x % 26 === 0 ? 4 : 0)}" r="11" fill="${h}"/>`;
      }
      return {
        back:
          `<path d="M95 72 C86 140 90 190 100 230 L220 230 C230 190 234 140 225 72 C220 24 100 24 95 72Z" fill="${h}"/>` +
          curls +
          `<path d="M104 120 C98 150 112 170 104 200 M216 120 C222 150 208 170 216 200" stroke="${s}" stroke-width="3" fill="none" opacity="0.35"/>`,
        front:
          front0 +
          `<path d="M121 82 C108 120 124 146 112 176 C108 192 118 204 124 210 L138 204 C130 186 140 170 132 150 C128 130 138 112 136 98Z" fill="${h}"/>` +
          `<path d="M199 82 C212 120 196 146 208 176 C212 192 202 204 196 210 L182 204 C190 186 180 170 188 150 C192 130 182 112 184 98Z" fill="${h}"/>`,
      };
    }
    case "bob":
      return {
        back:
          `<path d="M116 50 C98 60 92 110 98 142 C100 150 112 152 120 148 L200 148 C208 152 220 150 222 142 C228 110 222 60 204 50 C186 34 134 34 116 50Z" fill="${h}"/>`,
        front:
          front0 +
          `<path d="M121 82 C116 112 116 130 122 146 L134 140 C130 124 130 108 134 94Z" fill="${h}"/>` +
          `<path d="M199 82 C204 112 204 130 198 146 L186 140 C190 124 190 108 186 94Z" fill="${h}"/>`,
      };
    case "curlbob":
      return {
        back:
          `<path d="M114 50 C90 60 82 108 90 140 C94 158 112 164 124 154 L196 154 C208 164 226 158 230 140 C238 108 230 60 206 50 C188 34 132 34 114 50Z" fill="${h}"/>` +
          `<circle cx="100" cy="150" r="11" fill="${h}"/><circle cx="220" cy="150" r="11" fill="${h}"/>` +
          `<path d="M98 150 Q104 144 108 152 M216 152 Q222 144 226 150" stroke="${s}" stroke-width="2" fill="none" opacity="0.5"/>`,
        front:
          front0 +
          `<path d="M121 82 C112 112 112 134 120 150 L134 142 C128 126 130 108 134 94Z" fill="${h}"/>` +
          `<path d="M199 82 C208 112 208 134 200 150 L186 142 C192 126 190 108 186 94Z" fill="${h}"/>`,
      };
    case "twin": {
      const tail = (dir: 1 | -1) => {
        const x = (v: number) => 160 + dir * (v - 160);
        return (
          `<path d="M${x(132)} 64 C${x(106)} 76 ${x(98)} 104 ${x(100)} 136 C${x(102)} 176 ${x(110)} 202 ${x(120)} 224 L${x(140)} 208 C${x(130)} 178 ${x(128)} 144 ${x(138)} 96Z" fill="${h}"/>` +
          `<path d="M${x(112)} 110 C${x(114)} 146 ${x(118)} 180 ${x(124)} 206" stroke="${s}" stroke-width="3" fill="none" opacity="0.4"/>` +
          `<circle cx="${x(132)}" cy="70" r="7" fill="${accent}"/>`
        );
      };
      return { back: cap(h) + tail(1) + tail(-1), front: front0 };
    }
    case "ponytail":
      return {
        back:
          cap(h) +
          `<path d="M192 50 C238 46 252 100 238 148 C230 176 216 188 208 204 C204 178 218 158 218 128 C218 104 208 88 188 80Z" fill="${h}"/>` +
          `<path d="M214 100 C226 120 226 150 214 184" stroke="${s}" stroke-width="3" fill="none" opacity="0.4"/>`,
        front:
          front0 +
          `<circle cx="192" cy="58" r="6" fill="${accent}"/>` +
          `<path d="M121 82 C116 112 118 126 124 138 L134 132 C130 118 130 106 134 94Z" fill="${h}"/>` +
          `<path d="M199 82 C204 112 202 126 196 138 L186 132 C190 118 190 106 186 94Z" fill="${h}"/>`,
      };
    case "bun":
      return {
        back:
          cap(h) +
          `<circle cx="160" cy="30" r="20" fill="${h}"/>` +
          `<path d="M146 24 Q160 14 174 24" stroke="${shade(h, 0.25)}" stroke-width="2.4" fill="none" opacity="0.6"/>`,
        front:
          front0 +
          `<rect x="141" y="42" width="38" height="6" rx="3" fill="${accent}"/>` +
          `<path d="M121 82 C117 108 118 120 124 130 L133 124 C130 112 130 102 134 94Z" fill="${h}"/>` +
          `<path d="M199 82 C203 108 202 120 196 130 L187 124 C190 112 190 102 186 94Z" fill="${h}"/>`,
      };
    case "sidetail": {
      let braid = "";
      for (let i = 0; i < 6; i++) {
        const y = 126 + i * 17;
        const x = 200 + Math.sin(i * 0.9) * 4 + i * 1.6;
        braid += `<ellipse cx="${x.toFixed(1)}" cy="${y}" rx="${(9 - i * 0.5).toFixed(1)}" ry="10" fill="${h}"/>`;
        braid += `<path d="M${(x - 5).toFixed(1)} ${y - 5} L${(x + 5).toFixed(1)} ${y + 5}" stroke="${s}" stroke-width="1.6" opacity="0.5"/>`;
      }
      return {
        back:
          `<path d="M114 50 C96 62 90 112 98 152 C102 164 116 166 122 158 L198 158 C206 166 220 164 224 152 C230 112 224 62 206 50 C188 34 132 34 114 50Z" fill="${h}"/>`,
        front:
          front0 +
          `<path d="M121 82 C116 112 116 130 122 146 L134 140 C130 124 130 108 134 94Z" fill="${h}"/>` +
          braid +
          `<circle cx="209" cy="224" r="6" fill="${accent}"/>`,
      };
    }
  }
}
