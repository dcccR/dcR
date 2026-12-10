// 把 content/lessons/*.json（新課次的文法＋單字）併進 content/*.json。
//   npm run add-lessons
//
// 為什麼不重跑 ingest：L1–L7 的教材 HTML 不在版控裡，重跑會退回種子資料。
// 所以 L8 起，content/*.json 本身就是正本，新課用這支腳本「追加」：
//   - 既有單字、小節的 id 不變，學習紀錄（★、需加強、小節進度）不受影響
//   - 同一課重跑不會重複加入（以 id／節號判斷）
//
// lessons/<課>.json 的格式：
//   { lesson, topics:[{id,cz,zh}], grammar:[{number,titleCz,titleZh,source,categories,bodyHtml}],
//     words:[{id,cz,zh,en,pos,gender?,declension?,adjForms?,verb?{aspect,pair,present,negation},
//             rekce?,note?,examples:[{cz,zh}],topics,sources,grammarRefs?,alsoWritten?,czFem?,pluraleTantum?}],
//     updates:[{id, sources?, examples?, note?, rekce?, zh?, topics?, grammarRefs?}] }

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./lib/raw.js";
import { deaccent } from "./lib/slug.js";
import { checkpointsFor } from "./lib/units.js";
import { deriveVerbClass, deriveVerbGroups, reflexiveOf, VERB_GROUP_LABELS, VERB_GROUP_ORDER } from "./lib/verbs.js";
import type { Example, GrammarSection, LemmaIndex, Topic, Unit, VerbGroup, Word } from "../src/types/content.js";

const CONTENT = path.join(ROOT, "content");
const read = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(CONTENT, name), "utf8")) as T;
const write = (name: string, data: unknown) =>
  fs.writeFileSync(path.join(CONTENT, name), `${JSON.stringify(data, null, 2)}\n`, "utf8");

type LessonWord = Omit<Word, "examples" | "units" | "verb"> & {
  examples: { cz: string; zh: string }[];
  verb?: { aspect: "impf" | "pf"; pair?: string; present: string[]; negation?: string; pairPresent?: string[] };
};
interface Lesson {
  lesson: string;
  topics: Topic[];
  grammar: Omit<GrammarSection, "id" | "relatedWordIds">[];
  words: LessonWord[];
  updates: (Partial<Omit<Word, "examples">> & { id: string; examples?: { cz: string; zh: string }[] })[];
}

const topics = read<Topic[]>("topics.json");
const words = read<Word[]>("words.json");
const units = read<Unit[]>("units.json");
const grammar = read<GrammarSection[]>("grammar.json");
const lemmaIndex = read<LemmaIndex>("lemma-index.json");

const wordById = new Map(words.map((w) => [w.id, w]));
const fold = (s: string) => deaccent(s).toLowerCase();

/** 句中找出該字實際出現的形（找不到就留空，App 照樣能顯示）。 */
function targetFormOf(sentence: string, w: { cz: string; declension?: Word["declension"]; verb?: { present: string[] }; adjForms?: Word["adjForms"] }): string {
  const forms = [
    w.cz,
    ...Object.values(w.declension?.sg ?? {}),
    ...(w.verb?.present ?? []),
    ...Object.values(w.adjForms ?? {}),
  ]
    .map((f) => String(f).replace(/\s+(se|si)$/, "").split(/\s+/)[0])
    .filter(Boolean);
  const toks = sentence.split(/[^\p{L}]+/u);
  for (const f of forms) {
    const hit = toks.find((t) => fold(t) === fold(f));
    if (hit) return hit;
  }
  return "";
}

function toExamples(id: string, start: number, list: { cz: string; zh: string }[], w: LessonWord | Word): Example[] {
  return list.map((e, i) => ({
    id: `${id}_ex${start + i + 1}`,
    cz: e.cz,
    zh: e.zh ?? "",
    targetForm: targetFormOf(e.cz, w as never),
    origin: "textbook",
    reviewed: Boolean(e.zh),
  }));
}

function addForm(form: string, id: string) {
  for (const key of [form.toLowerCase(), deaccent(form).toLowerCase()]) {
    if (!key) continue;
    (lemmaIndex[key] ??= []).includes(id) || lemmaIndex[key].push(id);
  }
}
function indexWord(w: Word) {
  const forms = [
    w.cz,
    ...(w.alsoWritten ?? []),
    ...(w.czFem ? [w.czFem] : []),
    ...Object.values(w.declension?.sg ?? {}),
    ...Object.values(w.adjForms ?? {}),
    ...(w.verb?.present ?? []),
    ...(w.verb?.pairPresent ?? []),
  ];
  for (const f of forms) {
    const bare = String(f).replace(/\s*\([^)]*\)/g, "").replace(/[.!?…,]/g, "").trim();
    if (!bare) continue;
    addForm(bare, w.id);
    for (const tok of bare.split(/\s+/)) addForm(tok, w.id);
  }
}

/** 把新字切成小節，接在該主題（或動詞分區）既有小節後面。 */
function appendUnits(key: string, topicId: string, title: { cz: string; zh: string }, members: Word[], group?: VerbGroup) {
  if (!members.length) return;
  const existing = units.filter((u) => u.id.startsWith(`u_${key}_`));
  let index = existing.length;
  const chunks: Word[][] = [];
  for (let i = 0; i < members.length; i += 10) chunks.push(members.slice(i, i + 10));
  if (chunks.length > 1 && chunks[chunks.length - 1].length < 4) {
    const last = chunks.pop()!;
    const prev = chunks[chunks.length - 1];
    if (prev.length + last.length <= 12) prev.push(...last);
    else {
      while (last.length < 4) last.unshift(prev.pop()!);
      chunks.push(last);
    }
  }
  for (const chunk of chunks) {
    index += 1;
    const id = `u_${key}_${String(index).padStart(2, "0")}`;
    const u: Unit = {
      id,
      topicId,
      index,
      title: { cz: `${title.cz} ${index}`, zh: `${title.zh} ・ 第 ${index} 節` },
      subtitle: chunk.length > 1 ? `${chunk[0].cz} → ${chunk[chunk.length - 1].cz}` : chunk[0].cz,
      wordIds: chunk.map((w) => w.id),
      checkpoints: checkpointsFor(chunk.length),
      ...(group ? { verbGroup: group } : {}),
    };
    units.push(u);
    for (const w of chunk) w.units.push(id);
  }
}

const dir = path.join(CONTENT, "lessons");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : [];
let addedWords = 0;
let addedGrammar = 0;

for (const file of files) {
  const lesson = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as Lesson;

  for (const t of lesson.topics ?? []) if (!topics.some((x) => x.id === t.id)) topics.push(t);

  for (const g of lesson.grammar ?? []) {
    if (grammar.some((x) => x.number === g.number)) continue;
    grammar.push({ ...g, id: `g${g.number}`, relatedWordIds: [] });
    addedGrammar++;
  }

  const fresh: Word[] = [];
  for (const lw of lesson.words ?? []) {
    if (wordById.has(lw.id)) continue;
    const w: Word = { ...(lw as unknown as Word), examples: [], units: [] };
    w.examples = toExamples(lw.id, 0, lw.examples ?? [], lw);
    if (lw.verb) {
      const reflexive = reflexiveOf(lw.cz);
      const verbClass = deriveVerbClass(lw.cz, lw.verb.present[0]);
      w.verb = {
        aspect: lw.verb.aspect,
        pair: lw.verb.pair,
        verbClass,
        groups: deriveVerbGroups(lw.cz, verbClass, reflexive),
        present: lw.verb.present,
        ...(lw.verb.pairPresent ? { pairPresent: lw.verb.pairPresent } : {}),
        negation: lw.verb.negation,
        reflexive,
      } as Word["verb"];
      if (!w.topics.includes("verb")) w.topics = ["verb", ...w.topics];
    }
    words.push(w);
    wordById.set(w.id, w);
    fresh.push(w);
    addedWords++;
  }

  for (const up of lesson.updates ?? []) {
    const w = wordById.get(up.id);
    if (!w) {
      console.warn(`更新略過：找不到 ${up.id}`);
      continue;
    }
    for (const s of up.sources ?? []) if (!w.sources.includes(s)) w.sources.push(s);
    for (const t of up.topics ?? []) if (!w.topics.includes(t)) w.topics.push(t);
    if (up.grammarRefs) w.grammarRefs = [...new Set([...(w.grammarRefs ?? []), ...up.grammarRefs])].sort((a, b) => a - b);
    const newEx = (up.examples ?? []).filter((e) => !w.examples.some((x) => x.cz === e.cz));
    w.examples.push(...toExamples(w.id, w.examples.length, newEx, w));
    if (up.note) w.note = up.note;
    if (up.rekce) w.rekce = up.rekce;
    if (up.zh) w.zh = up.zh;
  }

  // 小節：每個主題底下還沒有小節的字（新字、或更新時加了新主題的字）接在後面；動詞依變化分區
  const hasUnitIn = (w: Word, key: string) => w.units.some((u) => u.startsWith(`u_${key}_`));
  for (const topic of topics) {
    if (topic.standalone) continue;
    appendUnits(topic.id, topic.id, { cz: topic.cz, zh: topic.zh }, words.filter((w) => w.topics.includes(topic.id) && !hasUnitIn(w, topic.id)));
  }
  const verbsNoUnit = words.filter((w) => w.verb && w.topics.includes("verb") && !hasUnitIn(w, "verb"));
  for (const g of VERB_GROUP_ORDER) {
    appendUnits(`verb_${g}`, "verb", { cz: VERB_GROUP_LABELS[g].cz, zh: VERB_GROUP_LABELS[g].zh }, verbsNoUnit.filter((w) => w.verb!.groups.includes(g)), g);
  }

  for (const w of fresh) indexWord(w);
}

// 文法節的相關單字：有標這一節的單字
for (const g of grammar) {
  const rel = new Set(g.relatedWordIds);
  for (const w of words) if (w.grammarRefs?.includes(g.number)) rel.add(w.id);
  g.relatedWordIds = [...rel];
}
grammar.sort((a, b) => a.number - b.number);

write("topics.json", topics);
write("words.json", words);
write("units.json", units);
write("grammar.json", grammar);
write("lemma-index.json", lemmaIndex);
console.log(`add-lessons ✓  讀 ${files.length} 課・新增單字 ${addedWords}・新增文法 ${addedGrammar} 節・共 ${words.length} 字／${grammar.length} 節／${units.length} 小節`);
