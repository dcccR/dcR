// 文法模組的共用邏輯：分區標籤、課次分組、搜尋（去變音符）。

import { grammar, lookupForm, words } from "@/lib/content";
import type { GrammarCategory, GrammarSection, Word } from "@/types/content";

/** §6.1 分區（照學習邏輯，不照課本順序）。 */
export const CATEGORY_LABELS: { id: GrammarCategory; zh: string }[] = [
  { id: "pronunciation", zh: "發音與拼寫" },
  { id: "person-tense", zh: "人稱與時態" },
  { id: "case-1", zh: "第 1 格（主格）" },
  { id: "case-2", zh: "第 2 格（屬格）" },
  { id: "case-4", zh: "第 4 格（賓格）" },
  { id: "case-6", zh: "第 6 格（位格）" },
  { id: "case-7", zh: "第 7 格（工具格）" },
  { id: "adjective", zh: "形容詞與副詞" },
  { id: "pronoun", zh: "代名詞與所有格" },
  { id: "verb-type", zh: "動詞特殊用法" },
  { id: "motion-verbs", zh: "移動動詞" },
  { id: "frequency-time", zh: "頻率與時間" },
  { id: "number-date", zh: "數字與日期" },
  { id: "preposition", zh: "介系詞" },
  { id: "syntax", zh: "語序與句法" },
  { id: "situation", zh: "實用場景" },
];

export const categoryZh = (c: GrammarCategory) =>
  CATEGORY_LABELS.find((x) => x.id === c)?.zh ?? c;

/** "L8p2" → "L8"。 */
export const lessonOf = (source: string) => source.replace(/p\d+$/, "");

/** 依課次分組（保持課本順序）。 */
export function grammarByLesson(): { lesson: string; sections: GrammarSection[] }[] {
  const out: { lesson: string; sections: GrammarSection[] }[] = [];
  for (const g of [...grammar].sort((a, b) => a.number - b.number)) {
    const l = lessonOf(g.source);
    const last = out[out.length - 1];
    if (last && last.lesson === l) last.sections.push(g);
    else out.push({ lesson: l, sections: [g] });
  }
  return out;
}

/** 小寫＋去變音符，搜尋用。 */
export const fold = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const stripHtml = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

const plainCache = new Map<string, { raw: string; folded: string }>();
function plainOf(g: GrammarSection) {
  let p = plainCache.get(g.id);
  if (!p) {
    const raw = stripHtml(g.bodyHtml);
    p = { raw, folded: fold(raw) };
    plainCache.set(g.id, p);
  }
  return p;
}

export interface GrammarHit {
  section: GrammarSection;
  inTitle: boolean;
  /** 內文命中的前後文片段。 */
  snippet?: string;
}

export function searchGrammar(q: string): GrammarHit[] {
  const key = fold(q.trim());
  if (!key) return [];
  const hits: GrammarHit[] = [];
  for (const g of grammar) {
    const inTitle =
      fold(`${g.titleCz} ${g.titleZh}`).includes(key) || String(g.number) === key;
    const p = plainOf(g);
    // fold 不改變字元數（NFD 後去掉組合符號，與原字串長度一致的情況佔絕大多數），
    // 但為了穩當，片段一律從 folded 位置回推到原文同一位置附近。
    const idx = p.folded.indexOf(key);
    if (!inTitle && idx < 0) continue;
    let snippet: string | undefined;
    if (idx >= 0) {
      const start = Math.max(0, idx - 24);
      snippet = (start > 0 ? "…" : "") + p.raw.slice(start, idx + key.length + 36) + "…";
    }
    hits.push({ section: g, inTitle, snippet });
  }
  return hits.sort((a, b) => Number(b.inTitle) - Number(a.inTitle) || a.section.number - b.section.number);
}

export interface WordHit {
  word: Word;
  /** 透過變格形找到時，記下輸入的形。 */
  viaForm?: string;
}

export function searchWords(q: string, limit = 60): WordHit[] {
  const key = fold(q.trim());
  if (!key) return [];
  const scored: { w: Word; s: number }[] = [];
  for (const w of words) {
    const c = fold(w.cz);
    let s = -1;
    if (c === key) s = 0;
    else if (c.startsWith(key)) s = 1;
    else if (c.includes(key)) s = 2;
    else if (fold(w.zh).includes(key)) s = 3;
    else if (w.en && fold(w.en).includes(key)) s = 4;
    if (s >= 0) scored.push({ w, s });
  }
  scored.sort((a, b) => a.s - b.s || a.w.cz.length - b.w.cz.length);
  const hits: WordHit[] = scored.slice(0, limit).map((x) => ({ word: x.w }));
  // 變格形反查（Praze → Praha）
  const seen = new Set(hits.map((h) => h.word.id));
  for (const w of lookupForm(q.trim())) {
    if (!seen.has(w.id)) hits.unshift({ word: w, viaForm: q.trim() });
  }
  return hits;
}

export interface ExampleHit {
  word: Word;
  cz: string;
  zh: string;
}

export function searchExamples(q: string, limit = 30): ExampleHit[] {
  const key = fold(q.trim());
  if (key.length < 2) return [];
  const out: ExampleHit[] = [];
  for (const w of words) {
    for (const ex of w.examples) {
      if (fold(ex.cz).includes(key) || (ex.zh && fold(ex.zh).includes(key))) {
        out.push({ word: w, cz: ex.cz, zh: ex.zh });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}

/** 在一般文字中標出命中（去變音符比對）。 */
export function splitHighlight(text: string, q: string): { t: string; hit: boolean }[] {
  const key = fold(q.trim());
  if (!key) return [{ t: text, hit: false }];
  const folded = fold(text);
  // 只有在長度一致時才能用 folded 的位置切原文
  if (folded.length !== text.length) return [{ t: text, hit: false }];
  const parts: { t: string; hit: boolean }[] = [];
  let i = 0;
  for (;;) {
    const j = folded.indexOf(key, i);
    if (j < 0) break;
    if (j > i) parts.push({ t: text.slice(i, j), hit: false });
    parts.push({ t: text.slice(j, j + key.length), hit: true });
    i = j + key.length;
  }
  if (i < text.length) parts.push({ t: text.slice(i), hit: false });
  return parts;
}
