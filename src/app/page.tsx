"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DEMO_CASES } from "@/lib/demo/cases";
import { fileToDataUrl } from "@/lib/client/image";
import { postJson, ApiClientError } from "@/lib/client/api";
import { newSessionId, saveSession } from "@/lib/client/session";
import { ProcessSteps, type StepState } from "@/components/ProcessSteps";
import type { DataMode, ImageAnalysis, SearchResultItem } from "@/lib/types";

interface AnalyzeRes {
  analysis: ImageAnalysis;
  demoId?: string;
  mode: DataMode;
  warnings: string[];
}
interface SearchRes {
  results: SearchResultItem[];
  patentsMode: DataMode | "serpapi";
  warnings: string[];
}

export default function HomePage() {
  const router = useRouter();
  const [image, setImage] = useState<string | null>(null);
  const [demoId, setDemoId] = useState<string | null>(null);
  const [focus, setFocus] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [states, setStates] = useState<StepState[]>(["pending", "pending", "pending", "pending"]);
  const [notes, setNotes] = useState<(string | undefined)[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<boolean>(false);

  const acceptFile = useCallback(async (file: File | undefined | null) => {
    if (!file) return;
    setError(null);
    try {
      setImage(await fileToDataUrl(file));
      setDemoId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  // 剪贴板粘贴
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith("image/"));
      if (item) {
        e.preventDefault();
        void acceptFile(item.getAsFile());
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [acceptFile]);

  // 卸载后不再写状态/跳转；挂载时复位（兼容 StrictMode 的二次挂载）
  useEffect(() => {
    abortRef.current = false;
    return () => {
      abortRef.current = true;
    };
  }, []);

  const setStep = (i: number, s: StepState, note?: string) => {
    setStates((prev) => prev.map((v, j) => (j === i ? s : v)));
    if (note !== undefined) setNotes((prev) => Object.assign([...prev], { [i]: note }));
  };

  async function run(opts: { image: string | null; demoId: string | null; focus: string }) {
    if (!opts.image && !opts.demoId) {
      setError("请先上传图片，或点击下方示例。");
      return;
    }
    setBusy(true);
    setError(null);
    setStates(["active", "pending", "pending", "pending"]);
    setNotes([]);
    const warnings: string[] = [];
    try {
      const isDataUrl = opts.image?.startsWith("data:");
      const a = await postJson<AnalyzeRes>("/api/analyze", {
        imageDataUrl: isDataUrl ? opts.image : undefined,
        demoId: opts.demoId ?? undefined,
        focusText: opts.focus || undefined,
      });
      if (abortRef.current) return;
      warnings.push(...a.warnings);
      setStep(0, a.warnings.length ? "warn" : "done", `${a.analysis.productNameZh} · ${a.analysis.features.length} 个结构特征`);
      setStep(1, "active");
      await new Promise((r) => setTimeout(r, 250));
      setStep(1, "done", `${a.analysis.keywords.slice(0, 5).join(", ")} … · CPC ${a.analysis.cpc.map((c) => c.code).join(" / ")}`);
      setStep(2, "active");
      const s = await postJson<SearchRes>("/api/search", { analysis: a.analysis, demoId: a.demoId });
      if (abortRef.current) return;
      warnings.push(...s.warnings);
      const sourceName = s.patentsMode === "live" ? "PatentsView" : s.patentsMode === "serpapi" ? "SerpApi" : "内置 Demo 专利库";
      setStep(2, s.warnings.length ? "warn" : "done", `${sourceName} · ${s.results.length} 件候选`);
      setStep(3, "active");
      await new Promise((r) => setTimeout(r, 250));
      setStep(3, "done", s.results[0] ? `Top 1：${s.results[0].patent.displayNumber}（${s.results[0].similarity}%）` : "无结果");

      const id = newSessionId(a.demoId);
      saveSession({
        id,
        createdAt: Date.now(),
        demoId: a.demoId,
        imageDataUrl: opts.image ?? undefined,
        focusText: opts.focus || undefined,
        analysis: a.analysis,
        results: s.results,
        mode: { ai: a.mode, patents: s.patentsMode },
        warnings,
      });
      await new Promise((r) => setTimeout(r, 350));
      router.push(`/search/${id}`);
    } catch (e) {
      const msg = e instanceof ApiClientError ? `${e.message}${e.detail ? `：${e.detail}` : ""}` : String(e);
      setError(msg);
      setStates((prev) => prev.map((v) => (v === "active" ? "error" : v)));
      setBusy(false);
    }
  }

  return (
    <div className="bg-blueprint flex-1">
      <div className="mx-auto max-w-6xl px-4 py-10 lg:py-14">
        <div className="max-w-3xl">
          <div className="text-xs font-mono tracking-wider text-accent">IMAGE → US PATENTS → INTERACTIVE 3D</div>
          <h1 className="mt-2 text-3xl lg:text-4xl font-semibold tracking-tight">以图搜美国专利，并在浏览器里拆开它的原理</h1>
          <p className="mt-3 text-sub">
            上传产品照片、机械草图或结构截图，自动识别核心机构、生成英文检索式与 CPC，检索结构相似的美国专利，
            并以可交互的 3D 工程演示（动画 / 爆炸图 / 剖面 / 受力箭头）理解每件专利的工作原理。
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          {/* 上传区 */}
          <section className="rounded-xl border border-line bg-panel p-4 shadow-sm">
            <div
              role="button"
              tabIndex={0}
              onClick={() => !busy && fileRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void acceptFile(e.dataTransfer.files?.[0]);
              }}
              className={`relative grid place-items-center aspect-[4/3] rounded-lg border-2 border-dashed cursor-pointer overflow-hidden transition ${
                dragOver ? "border-accent bg-accent-soft" : "border-line bg-canvas hover:border-sub/40"
              }`}
            >
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="待检索图片" className="absolute inset-0 size-full object-contain bg-white" />
              ) : (
                <div className="text-center px-6">
                  <svg viewBox="0 0 24 24" className="mx-auto size-10 text-sub/60" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M3 16.5V19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2.5M7.5 9 12 4.5 16.5 9M12 4.5V16" />
                  </svg>
                  <div className="mt-3 font-medium">拖拽图片到此处，或点击选择 / ⌘V 粘贴</div>
                  <div className="mt-1 text-xs text-sub">Drop, click or paste · 产品照片 / 机械草图 / 结构截图 · ≤ 20MB</div>
                </div>
              )}
              {image && !busy && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setImage(null);
                    setDemoId(null);
                  }}
                  className="absolute top-2 right-2 rounded-md bg-white/90 border border-line px-2 py-1 text-xs hover:bg-white"
                >
                  移除
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void acceptFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <label className="mt-4 block">
              <span className="text-sm font-medium">补充关注的结构特征 <span className="text-sub font-normal">（可选 · Focus features）</span></span>
              <input
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                disabled={busy}
                placeholder="如：旋钮拉线机构、铰链限位、齿条卡位锁定"
                className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
              />
            </label>
            <button
              type="button"
              disabled={busy || (!image && !demoId)}
              onClick={() => run({ image, demoId, focus })}
              className="mt-4 w-full rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-black disabled:opacity-40"
            >
              {busy ? "处理中…" : "开始检索 · Search US Patents"}
            </button>

            <div className="mt-5">
              <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs">
                <span className="font-medium text-sub">示例图片 · 一键体验</span>
                <span className="text-[11px] text-sub/80">示例走预置数据；测试已配置的 DeepSeek / Claude 请上传或粘贴图片</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {DEMO_CASES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setImage(c.image);
                      setDemoId(c.id);
                      setFocus(c.focus);
                      void run({ image: c.image, demoId: c.id, focus: c.focus });
                    }}
                    className={`group rounded-lg border bg-white p-1.5 text-left transition hover:border-accent disabled:opacity-50 ${
                      demoId === c.id ? "border-accent" : "border-line"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.image} alt={c.label} className="aspect-[4/3] w-full rounded object-cover" />
                    <div className="mt-1.5 px-0.5 text-xs font-medium leading-tight">{c.label}</div>
                    <div className="px-0.5 text-[10px] text-sub">{c.labelEn}</div>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 处理状态 */}
          <section className="rounded-xl border border-line bg-panel p-4 shadow-sm h-fit">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">处理流程 <span className="text-xs font-normal text-sub">Pipeline</span></h2>
              {busy && <span className="text-xs text-accent">运行中</span>}
            </div>
            <div className="mt-3">
              <ProcessSteps states={states} notes={notes} />
            </div>
            {error && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 break-words">{error}</div>
            )}
            <div className="mt-4 rounded-lg bg-canvas px-3 py-2.5 text-xs leading-relaxed text-sub">
              未配置 API Key 时自动进入 <b className="text-ink">Demo 模式</b>：使用 3 组内置真实美国专利数据与精细预置的 3D 装配模型；
              点右上角 <b className="text-ink">设置</b> 填入 DeepSeek 或 Claude 的 API Key 即可切换为 AI 解析与生成；真实专利检索需在{" "}
              <code className="font-mono">.env.local</code> 配置 <code className="font-mono">PATENTSVIEW_API_KEY</code>。
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
