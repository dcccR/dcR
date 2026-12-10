import { useState } from "react";
import { useNavigate } from "react-router-dom";

/** 全域搜尋入口：單字＋文法＋例句（§9 全域搜尋）。 */
export function SearchBar({
  initial = "",
  placeholder = "搜尋單字、文法、例句（可不打變音符，變格形也找得到）",
  onChange,
  autoFocus,
}: {
  initial?: string;
  placeholder?: string;
  /** 有給就變成就地篩選；沒給則按 Enter 前往搜尋頁。 */
  onChange?: (q: string) => void;
  autoFocus?: boolean;
}) {
  const [q, setQ] = useState(initial);
  const navigate = useNavigate();
  return (
    <form
      role="search"
      className="mb-4 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!onChange && q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
      }}
    >
      <input
        type="search"
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => {
          setQ(e.target.value);
          onChange?.(e.target.value);
        }}
        placeholder={placeholder}
        aria-label="搜尋"
        className="min-w-0 flex-1 rounded border border-[var(--rule)] bg-[var(--paper-2)] px-3 py-2 text-base outline-none focus:border-[var(--ink)]"
      />
      {!onChange && (
        <button type="submit" className="rounded border border-[var(--ink)] px-3 text-sm">
          搜尋
        </button>
      )}
    </form>
  );
}
