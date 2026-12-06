"use client";

export type StepState = "pending" | "active" | "done" | "warn" | "error";

export const STEPS = [
  { zh: "视觉特征与结构解析", en: "Visual & structural parsing" },
  { zh: "生成英文检索式与 CPC 分类号", en: "Query & CPC generation" },
  { zh: "检索美国专利库", en: "US patent retrieval" },
  { zh: "结构相似度重排", en: "Structural re-ranking" },
];

export function ProcessSteps({ states, notes }: { states: StepState[]; notes: (string | undefined)[] }) {
  return (
    <ol className="grid gap-2">
      {STEPS.map((s, i) => {
        const st = states[i];
        return (
          <li
            key={s.zh}
            className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 transition ${
              st === "active" ? "border-accent bg-accent-soft" : "border-line bg-panel"
            }`}
          >
            <span className="mt-0.5 grid place-items-center size-5 shrink-0">
              {st === "active" && <span className="size-4 rounded-full border-2 border-accent border-t-transparent animate-spin" />}
              {st === "done" && (
                <svg viewBox="0 0 20 20" className="size-5 text-emerald-600" fill="currentColor">
                  <path d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.3-4 4a1 1 0 0 1-1.4 0l-2-2a1 1 0 1 1 1.4-1.4L9 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4Z" />
                </svg>
              )}
              {st === "warn" && <span className="size-4 rounded-full bg-amber-400 text-[10px] font-bold text-white grid place-items-center">!</span>}
              {st === "error" && <span className="size-4 rounded-full bg-red-500 text-[10px] font-bold text-white grid place-items-center">×</span>}
              {st === "pending" && <span className="size-4 rounded-full border-2 border-line" />}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-medium">
                <span className="font-mono text-sub mr-1.5">0{i + 1}</span>
                {s.zh}
                <span className="ml-2 text-xs font-normal text-sub">{s.en}</span>
              </div>
              {notes[i] && <div className="mt-0.5 text-xs text-sub break-words">{notes[i]}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
