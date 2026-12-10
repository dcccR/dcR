import { Link, useSearchParams } from "react-router-dom";
import { grammar } from "@/lib/content";
import {
  CATEGORY_LABELS,
  categoryZh,
  grammarByLesson,
  lessonOf,
  searchGrammar,
  splitHighlight,
} from "@/lib/grammar";
import { useUser } from "@/store/user";
import { PageHeader } from "@/components/AppShell";
import { SearchBar } from "@/components/SearchBar";
import type { GrammarSection } from "@/types/content";

function Hl({ text, q }: { text: string; q: string }) {
  return (
    <>
      {splitHighlight(text, q).map((p, i) =>
        p.hit ? (
          <span key={i} className="mark">
            {p.t}
          </span>
        ) : (
          <span key={i}>{p.t}</span>
        ),
      )}
    </>
  );
}

function Row({ g, q, snippet }: { g: GrammarSection; q: string; snippet?: string }) {
  const status = useUser((s) => s.grammarProgress[g.id]);
  const to = `/grammar/${g.number}${q ? `?q=${encodeURIComponent(q)}` : ""}`;
  return (
    <li>
      <Link to={to} className="flex items-start gap-3 px-3 py-2.5">
        <span className="tag-mono mt-1 w-7 shrink-0 text-right text-[var(--ink-soft)]">{g.number}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-narrow text-lg leading-snug">
            <Hl text={g.titleZh || g.titleCz} q={q} />
          </span>
          <span className="block text-sm text-[var(--ink-soft)]">
            {g.titleCz && g.titleCz !== g.titleZh && (
              <>
                <Hl text={g.titleCz} q={q} /> ・{" "}
              </>
            )}
            {g.source}
          </span>
          {snippet && (
            <span className="mt-1 block text-sm text-[var(--ink-soft)]">
              <Hl text={snippet} q={q} />
            </span>
          )}
        </span>
        <span
          aria-label={status ? "已讀" : "未讀"}
          className={`mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs ${
            status
              ? "border-[var(--green)] bg-[var(--green)] text-[var(--paper-2)]"
              : "border-[var(--rule)]"
          }`}
        >
          {status ? "✓" : ""}
        </span>
      </Link>
    </li>
  );
}

function Group({ title, sections, q }: { title: string; sections: GrammarSection[]; q: string }) {
  const progress = useUser((s) => s.grammarProgress);
  const read = sections.filter((g) => progress[g.id]).length;
  return (
    <section className="mb-4">
      <h2 className="mb-1 flex items-baseline justify-between px-1">
        <span className="font-narrow text-xl font-bold">{title}</span>
        <span className="tag-mono text-[var(--ink-soft)]">
          {read} / {sections.length} 已讀
        </span>
      </h2>
      <ul className="sheet divide-y divide-[var(--rule)] rounded">
        {sections.map((g) => (
          <Row key={g.id} g={g} q={q} />
        ))}
      </ul>
    </section>
  );
}

/** §6 文法模組：依課次或依分區瀏覽，可就地搜尋。 */
export function GrammarPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const view = params.get("view") === "cat" ? "cat" : "lesson";
  const lesson = params.get("lesson") ?? "all";
  const progress = useUser((s) => s.grammarProgress);
  const readCount = grammar.filter((g) => progress[g.id]).length;

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  const lessons = grammarByLesson();
  const inLesson = (g: GrammarSection) => lesson === "all" || lessonOf(g.source) === lesson;

  return (
    <>
      <PageHeader
        title="Gramatika 文法"
        subtitle={`共 ${grammar.length} 節・已讀 ${readCount} 節`}
      />

      <SearchBar
        initial={q}
        placeholder="搜尋文法（標題與內文，可不打變音符）"
        onChange={(v) => update({ q: v })}
      />

      {q.trim() ? (
        <>
          {(() => {
            const hits = searchGrammar(q).filter((h) => inLesson(h.section));
            return (
              <>
                <p className="mb-2 flex items-center justify-between text-sm text-[var(--ink-soft)]">
                  <span>文法中找到 {hits.length} 節</span>
                  <Link to={`/search?q=${encodeURIComponent(q)}`} className="underline">
                    也搜尋單字與例句 →
                  </Link>
                </p>
                <ul className="sheet divide-y divide-[var(--rule)] rounded">
                  {hits.map((h) => (
                    <Row key={h.section.id} g={h.section} q={q} snippet={h.inTitle ? undefined : h.snippet} />
                  ))}
                  {!hits.length && <li className="px-3 py-4 text-[var(--ink-soft)]">沒有找到。</li>}
                </ul>
              </>
            );
          })()}
        </>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded border border-[var(--ink)] text-sm">
              {(
                [
                  ["lesson", "依課次"],
                  ["cat", "依主題分區"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => update({ view: v === "lesson" ? null : v })}
                  className={`px-3 py-1 ${view === v ? "bg-[var(--ink)] text-[var(--paper-2)]" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <select
              value={lesson}
              onChange={(e) => update({ lesson: e.target.value === "all" ? null : e.target.value })}
              className="tag-mono rounded border border-[var(--rule)] bg-[var(--paper-2)] px-2 py-1"
              aria-label="課次"
            >
              <option value="all">全部課次</option>
              {lessons.map((l) => (
                <option key={l.lesson} value={l.lesson}>
                  {l.lesson}
                </option>
              ))}
            </select>
          </div>

          {view === "lesson"
            ? lessons
                .filter((l) => lesson === "all" || l.lesson === lesson)
                .map((l) => <Group key={l.lesson} title={`Lekce ${l.lesson.slice(1)}・第 ${l.lesson.slice(1)} 課`} sections={l.sections} q="" />)
            : CATEGORY_LABELS.map((c) => {
                const ss = grammar.filter((g) => g.categories.includes(c.id) && inLesson(g));
                return ss.length ? <Group key={c.id} title={categoryZh(c.id)} sections={ss} q="" /> : null;
              })}
          {view === "cat" &&
            (() => {
              const none = grammar.filter((g) => !g.categories.length && inLesson(g));
              return none.length ? <Group title="其他" sections={none} q="" /> : null;
            })()}
        </>
      )}
    </>
  );
}
