/**
 * 界面翻译。页面和代码里直接写中文，英文翻译表以中文原文为 key（见 i18n-en.ts）。
 * 切换语言时 translateDom 会遍历文本节点和常用属性；代码里动态设置的文字用 t() 包一层。
 */
import { EN } from "./i18n-en";

let lang = "zh-CN";

export function setLang(next: string): void {
  lang = next === "en" ? "en" : "zh-CN";
  document.documentElement.lang = lang;
}

export function getLang(): string {
  return lang;
}

export function t(zh: string): string {
  return lang === "en" ? (EN[zh] ?? zh) : zh;
}

const originals = new WeakMap<Node, string>();
const ATTRS = ["placeholder", "title", "alt"] as const;

/** 翻译 root 下的所有静态文字。会记住中文原文，切回中文时可以还原。 */
export function translateDom(root: ParentNode = document.body): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest("[data-no-i18n]")) continue;
    const original = originals.get(node) ?? node.nodeValue ?? "";
    originals.set(node, original);
    const trimmed = original.trim();
    if (!trimmed) continue;
    node.nodeValue = original.replace(trimmed, t(trimmed));
  }
  root.querySelectorAll<HTMLElement>("*").forEach((el) => {
    for (const attr of ATTRS) {
      const key = `i18n${attr[0].toUpperCase()}${attr.slice(1)}`;
      const original = el.dataset[key] ?? el.getAttribute(attr);
      if (original == null) continue;
      el.dataset[key] = original;
      el.setAttribute(attr, t(original));
    }
  });
  originalTitle ??= document.title;
  document.title = t(originalTitle);
}

let originalTitle: string | undefined;
