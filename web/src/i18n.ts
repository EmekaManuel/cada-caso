import { uiZh, templates } from './ui-zh.ts';
import { rulesZh } from './rules-zh.ts';

export type Language = 'en' | 'zh-CN';
export const LANGUAGE_KEY = 'cada-caso.language';
let language: Language = 'en';

/** Display text only. Unknown content stays verbatim; never translate document bytes or contract arguments. */
export function translate(source: string, lang: Language = language): string {
  if (lang === 'en') return source;
  const trimmed = source.trim();
  let value = Object.hasOwn(uiZh, trimmed) ? uiZh[trimmed] : Object.hasOwn(rulesZh, trimmed) ? rulesZh[trimmed] : undefined;
  if (value === undefined) {
    for (const [pattern, render] of templates) {
      const match = trimmed.match(pattern);
      if (match) { value = render(match, (s) => translate(s, lang)); break; }
    }
  }
  return value === undefined ? source : source.replace(trimmed, () => value!);
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const generatedCopy: Record<string, string> = { ...rulesZh, 'in every case that reaches this row': '到达此行的所有情况', 'anything except ': '除以下内容外的任意答案：', 'AND': '且', 'OR': '或', 'NOT': '非', 'or': '或', 'cases': '种情况', 'any answers': '任意答案' };
const generatedPattern = new RegExp(`(?<![A-Za-z])(?:${Object.keys(generatedCopy).sort((a, b) => b.length - a.length).map(escapeRegex).join('|')})(?![A-Za-z])`, 'g');
/** Only for generated condition/breakdown text: replace label leaves without touching the expression or rule. */
export function translateGenerated(source: string, lang: Language = language): string {
  return lang === 'en' ? source : source.replace(generatedPattern, (part) => generatedCopy[part]!);
}

type TextState = { source: string; rendered: string };
const texts = new WeakMap<Text, TextState>();
const attributes = new WeakMap<Element, Map<string, TextState>>();
const protectedSelector = 'script, style, code, .mono, [data-signed-original], [data-localization-ignore]';
const translatedAttributes = ['aria-label', 'placeholder', 'title'];

/** Retain original English separately from rendered text, including detached result/verification screens. */
export function localize(root: Node): void {
  if (root instanceof Element && root.closest(protectedSelector)) return;
  if (root instanceof Text) {
    if (root.parentElement?.closest(protectedSelector)) return;
    const previous = texts.get(root);
    const source = previous && root.data === previous.rendered ? previous.source : root.data;
    const rendered = root.parentElement?.closest('[data-generated-text]') ? translateGenerated(source) : translate(source);
    texts.set(root, { source, rendered });
    if (root.data !== rendered) root.data = rendered;
    return;
  }
  if (root instanceof Element) {
    const saved = attributes.get(root) ?? new Map<string, TextState>();
    for (const name of translatedAttributes) {
      const current = root.getAttribute(name);
      if (current === null) { saved.delete(name); continue; }
      const previous = saved.get(name);
      const source = previous && current === previous.rendered ? previous.source : current;
      const rendered = translate(source);
      saved.set(name, { source, rendered });
      if (current !== rendered) root.setAttribute(name, rendered);
    }
    attributes.set(root, saved);
  }
  for (const child of root.childNodes) localize(child);
}

export function initLanguage(): void {
  const selector = document.getElementById('language') as HTMLSelectElement;
  // English remains the default. A saved explicit preference wins, including on hash routes and reloads.
  try { if (localStorage.getItem(LANGUAGE_KEY) === 'zh-CN') language = 'zh-CN'; } catch { /* Storage can be blocked. */ }
  const update = () => {
    document.documentElement.lang = language;
    selector.value = language;
    localize(document.body);
  };
  const observer = new MutationObserver((records) => {
    observer.disconnect();
    for (const record of records) {
      if (record.type === 'childList') for (const node of record.addedNodes) localize(node);
      else localize(record.target);
    }
    observe();
  });
  const observe = () => observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: translatedAttributes });
  selector.addEventListener('change', () => {
    language = selector.value === 'zh-CN' ? 'zh-CN' : 'en';
    try { localStorage.setItem(LANGUAGE_KEY, language); } catch { /* Selection still works in memory. */ }
    // Include pending async updates before disconnecting; update walks the current DOM.
    observer.disconnect(); update(); observe();
  });
  update(); observe();
}
