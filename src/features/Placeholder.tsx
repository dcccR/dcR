import { PageHeader } from "@/components/AppShell";

export function PracticePage() {
  return (
    <>
      <PageHeader title="Cvičení 練習" subtitle="聽力與閱讀模組排在 M6" />
      <div className="sheet rounded p-4 text-sm text-[var(--ink-soft)]">
        <p>聽力（Part L2 聽問選答、L3 短對話）與閱讀（R1 標示、R2 短文本、R3 短文）會在 M6 加入。</p>
        <p className="mt-2">
          資料結構已定義在 <code>src/types/content.ts</code>，
          <code>content/listening.json</code> 與 <code>content/reading.json</code> 已就位。
        </p>
      </div>
    </>
  );
}
