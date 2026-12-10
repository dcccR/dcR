import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { searchExamples, searchGrammar, searchWords, splitHighlight } from "@/lib/grammar";
import { PageHeader } from "@/components/AppShell";
import { SearchBar } from "@/components/SearchBar";
import { GenderTag, StarButton, posLabel } from "@/components/Bits";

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

/** 全域搜尋：單字／文法節／例句，捷中英三向、去變音符、變格形反查。 */
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get("q") ?? "";
  const wordHits = searchWords(q);
  const grammarHits = searchGrammar(q);
  const exampleHits = searchExamples(q);

  return (
    <>
      <PageHeader title="搜尋 Hledat" subtitle="單字＋文法＋例句" back={() => navigate(-1)} />
      <SearchBar
        initial={q}
        autoFocus={!q}
        onChange={(v) => setParams(v ? { q: v } : {}, { replace: true })}
      />

      {q.trim() && (
        <div className="space-y-5">
          <section>
            <h2 className="mb-1 px-1 font-narrow text-xl font-bold">
              單字 <span className="tag-mono text-[var(--ink-soft)]">{wordHits.length}</span>
            </h2>
            <ul className="sheet divide-y divide-[var(--rule)] rounded">
              {wordHits.map((h) => (
                <li key={h.word.id} className="flex items-center gap-2 px-3 py-2">
                  <Link to={`/vocab/word/${h.word.id}`} className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-lg font-semibold">
                        <Hl text={h.word.cz} q={q} />
                      </span>
                      <GenderTag gender={h.word.gender} />
                      <span className="tag-mono text-[var(--ink-soft)]">{posLabel(h.word)}</span>
                      {h.viaForm && (
                        <span className="tag-mono text-[var(--red)]">由變格形 {h.viaForm} 找到</span>
                      )}
                    </span>
                    <span className="block text-sm text-[var(--ink-soft)]">
                      <Hl text={h.word.zh} q={q} />
                    </span>
                  </Link>
                  <StarButton wordId={h.word.id} size="sm" />
                </li>
              ))}
              {!wordHits.length && <li className="px-3 py-3 text-[var(--ink-soft)]">沒有找到。</li>}
            </ul>
          </section>

          <section>
            <h2 className="mb-1 px-1 font-narrow text-xl font-bold">
              文法節 <span className="tag-mono text-[var(--ink-soft)]">{grammarHits.length}</span>
            </h2>
            <ul className="sheet divide-y divide-[var(--rule)] rounded">
              {grammarHits.map((h) => (
                <li key={h.section.id}>
                  <Link
                    to={`/grammar/${h.section.number}?q=${encodeURIComponent(q)}`}
                    className="block px-3 py-2"
                  >
                    <span className="block font-narrow text-lg">
                      <span className="tag-mono mr-2 text-[var(--ink-soft)]">{h.section.number}</span>
                      <Hl text={h.section.titleZh || h.section.titleCz} q={q} />
                    </span>
                    {h.snippet && (
                      <span className="block text-sm text-[var(--ink-soft)]">
                        <Hl text={h.snippet} q={q} />
                      </span>
                    )}
                  </Link>
                </li>
              ))}
              {!grammarHits.length && <li className="px-3 py-3 text-[var(--ink-soft)]">沒有找到。</li>}
            </ul>
          </section>

          {exampleHits.length > 0 && (
            <section>
              <h2 className="mb-1 px-1 font-narrow text-xl font-bold">
                例句 <span className="tag-mono text-[var(--ink-soft)]">{exampleHits.length}</span>
              </h2>
              <ul className="sheet divide-y divide-[var(--rule)] rounded">
                {exampleHits.map((h, i) => (
                  <li key={i}>
                    <Link to={`/vocab/word/${h.word.id}`} className="block px-3 py-2">
                      <span className="block font-semibold">
                        <Hl text={h.cz} q={q} />
                      </span>
                      <span className="block text-sm text-[var(--ink-soft)]">
                        {h.zh} ・ {h.word.cz}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
