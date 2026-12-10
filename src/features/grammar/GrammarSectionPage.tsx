import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getWords, grammar, grammarByNumber, lookupForm } from "@/lib/content";
import { categoryZh, fold } from "@/lib/grammar";
import { speak } from "@/lib/audio";
import { useUser } from "@/store/user";
import { PageHeader } from "@/components/AppShell";
import { Chip, GenderTag, StarButton } from "@/components/Bits";
import { Speak } from "@/components/Speak";
import type { Word } from "@/types/content";

const WORD_RE = /([A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F]+)/g;

/**
 * 把原教材的 bodyHtml 整理成閱讀用 HTML：
 * 表格包上 .tscroll（行動裝置橫向捲動）、.cz-i 內的捷克字切成可點的 span、
 * 有搜尋字時在內文標記命中處。
 */
function prepareBody(html: string, q: string): string {
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, "text/html");
  const root = doc.getElementById("root")!;

  for (const table of Array.from(root.querySelectorAll("table"))) {
    if (table.parentElement?.classList.contains("tscroll")) continue;
    const wrap = doc.createElement("div");
    wrap.className = "tscroll";
    table.replaceWith(wrap);
    wrap.appendChild(table);
  }

  for (const el of Array.from(root.querySelectorAll(".cz-i"))) {
    el.setAttribute("data-say", el.textContent ?? "");
    const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const t of texts) {
      const frag = doc.createDocumentFragment();
      const parts = (t.textContent ?? "").split(WORD_RE);
      parts.forEach((p, i) => {
        if (i % 2 === 1) {
          const s = doc.createElement("span");
          s.className = "w";
          s.textContent = p;
          frag.appendChild(s);
        } else if (p) frag.appendChild(doc.createTextNode(p));
      });
      t.replaceWith(frag);
    }
  }

  const key = fold(q.trim());
  if (key) {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const t of texts) {
      const text = t.textContent ?? "";
      const folded = fold(text);
      if (folded.length !== text.length || !folded.includes(key)) continue;
      const frag = doc.createDocumentFragment();
      let i = 0;
      for (;;) {
        const j = folded.indexOf(key, i);
        if (j < 0) break;
        if (j > i) frag.appendChild(doc.createTextNode(text.slice(i, j)));
        const m = doc.createElement("mark");
        m.className = "mark";
        m.textContent = text.slice(j, j + key.length);
        frag.appendChild(m);
        i = j + key.length;
      }
      if (i < text.length) frag.appendChild(doc.createTextNode(text.slice(i)));
      t.replaceWith(frag);
    }
  }
  return root.innerHTML;
}

interface Picked {
  token: string;
  sentence: string;
  words: Word[];
}

function WordSheet({ picked, onClose }: { picked: Picked; onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <div
      className="fixed inset-x-0 z-30 mx-auto max-w-app px-3"
      style={{ bottom: "calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px) + 0.5rem)" }}
    >
      <div className="sheet rounded p-3 shadow-lg" role="dialog" aria-label={`單字 ${picked.token}`}>
        <div className="mb-2 flex items-center gap-2">
          <span className="flex-1 font-narrow text-xl font-bold">{picked.token}</span>
          <Speak text={picked.token} />
          <button type="button" onClick={onClose} className="hit text-[var(--ink-soft)]" aria-label="關閉">
            ✕
          </button>
        </div>
        {picked.words.length ? (
          <ul className="space-y-1">
            {picked.words.slice(0, 4).map((w) => (
              <li key={w.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/vocab/word/${w.id}`)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="font-semibold">{w.cz}</span>
                  <GenderTag gender={w.gender} />
                  <span className="truncate text-[var(--ink-soft)]">{w.zh}</span>
                </button>
                <StarButton wordId={w.id} size="sm" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--ink-soft)]">單字表裡還沒有這個字。</p>
        )}
        {picked.sentence && picked.sentence.trim() !== picked.token && (
          <button
            type="button"
            onClick={() => speak(picked.sentence)}
            className="mt-2 w-full rounded border border-[var(--rule)] px-3 py-1.5 text-left text-sm"
          >
            🔊 朗讀整句：<span className="font-semibold">{picked.sentence}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** §6.2 文法節閱讀頁。 */
export function GrammarSectionPage() {
  const { number } = useParams<{ number: string }>();
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  const navigate = useNavigate();
  const section = grammarByNumber(Number(number));
  const status = useUser((s) => (section ? s.grammarProgress[section.id] : undefined));
  const setStatus = useUser((s) => s.setGrammarStatus);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [showAllWords, setShowAllWords] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const html = useMemo(() => (section ? prepareBody(section.bodyHtml, q) : ""), [section, q]);

  useEffect(() => {
    setPicked(null);
    setShowAllWords(false);
    if (q) {
      const first = bodyRef.current?.querySelector("mark");
      if (first) {
        first.scrollIntoView({ block: "center" });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [number, q]);

  if (!section) return <p>找不到第 {number} 節。</p>;

  const sorted = [...grammar].sort((a, b) => a.number - b.number);
  const idx = sorted.findIndex((g) => g.id === section.id);
  const prev = sorted[idx - 1];
  const next = sorted[idx + 1];
  const related = getWords(section.relatedWordIds);
  const shownWords = showAllWords ? related : related.slice(0, 16);

  const onBodyClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const w = target.closest(".w") as HTMLElement | null;
    if (!w) return;
    const token = w.textContent ?? "";
    const sentence = (w.closest("[data-say]") as HTMLElement | null)?.dataset.say ?? token;
    setPicked({ token, sentence, words: lookupForm(token) });
  };

  return (
    <>
      <PageHeader
        title={`${section.number}. ${section.titleZh || section.titleCz}`}
        subtitle={[section.titleZh && section.titleCz !== section.titleZh ? section.titleCz : "", section.source].filter(Boolean).join(" ・ ")}
        back={() => navigate("/grammar")}
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {section.categories.map((c) => (
          <Link key={c} to={`/grammar?view=cat`}>
            <Chip>{categoryZh(c)}</Chip>
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setStatus(section.id, status ? "new" : "read")}
          className={`ml-auto rounded-full border px-3 py-1 text-xs ${
            status ? "border-[var(--green)] bg-[var(--green)] text-[var(--paper-2)]" : "border-[var(--rule)]"
          }`}
        >
          {status ? "✓ 已讀" : "標為已讀"}
        </button>
      </div>

      {related.length > 0 && (
        <div className="mb-3">
          <p className="tag-mono mb-1 text-[var(--ink-soft)]">本節相關單字 {related.length}</p>
          <div className="flex flex-wrap gap-1.5">
            {shownWords.map((w) => (
              <Chip key={w.id} onClick={() => navigate(`/vocab/word/${w.id}`)}>
                {w.cz}
              </Chip>
            ))}
            {related.length > 16 && (
              <Chip tone="marker" onClick={() => setShowAllWords(!showAllWords)}>
                {showAllWords ? "收起" : `全部 ${related.length} 個`}
              </Chip>
            )}
          </div>
        </div>
      )}

      <p className="mb-2 text-xs text-[var(--ink-soft)]">點粗體捷克文的任一個字：查單字、朗讀。</p>

      <article
        ref={bodyRef}
        className="gram sheet rounded p-3 sm:p-4"
        onClick={onBodyClick}
        dangerouslySetInnerHTML={{ __html: html }}
      />

      <nav className="mt-4 grid grid-cols-2 gap-2">
        {prev ? (
          <Link to={`/grammar/${prev.number}`} className="sheet rounded p-3 text-sm">
            <span className="tag-mono block text-[var(--ink-soft)]">← 上一節 {prev.number}</span>
            {prev.titleZh || prev.titleCz}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <button
            type="button"
            onClick={() => {
              setStatus(section.id, status === "quizzed" ? "quizzed" : "read");
              navigate(`/grammar/${next.number}`);
            }}
            className="sheet rounded p-3 text-right text-sm"
          >
            <span className="tag-mono block text-[var(--ink-soft)]">讀完了，下一節 {next.number} →</span>
            {next.titleZh || next.titleCz}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setStatus(section.id, "read");
              navigate("/grammar");
            }}
            className="sheet rounded p-3 text-right text-sm"
          >
            <span className="tag-mono block text-[var(--ink-soft)]">讀完了</span>回到文法目錄
          </button>
        )}
      </nav>

      {picked && <WordSheet picked={picked} onClose={() => setPicked(null)} />}
    </>
  );
}
