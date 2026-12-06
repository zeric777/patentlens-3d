"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, postJson, ApiClientError } from "@/lib/client/api";
import { loadSession } from "@/lib/client/session";
import { SETTINGS_EVENT } from "@/lib/client/settings";
import type { PatentSceneSpec } from "@/lib/scene/schema";
import type { Comparison, PatentRecord, SearchSession } from "@/lib/types";

const SceneViewer = dynamic(() => import("@/components/SceneViewer"), {
  ssr: false,
  loading: () => <div className="grid size-full min-h-[420px] place-items-center rounded-xl border border-line bg-[#eef1f4] text-sm text-sub">加载 3D 引擎…</div>,
});

type Tab = "compare" | "detail" | "parts";
type SceneSource = "preset" | "cache" | "ai" | "template" | null;

/** 工作台依赖 sessionStorage 与 WebGL，仅在客户端渲染 */
export default dynamic(() => Promise.resolve(PatentPage), {
  ssr: false,
  loading: () => <div className="grid flex-1 place-items-center text-sm text-sub">加载中…</div>,
});

function PatentPage() {
  const { patentNumber } = useParams<{ patentNumber: string }>();
  const sid = useSearchParams().get("sid");
  return (
    <Suspense fallback={<div className="grid flex-1 place-items-center text-sm text-sub">加载中…</div>}>
      {/* key：切换专利时整体重挂载，重置所有状态 */}
      <Workbench key={`${patentNumber}|${sid ?? ""}`} patentNumber={patentNumber} sid={sid} />
    </Suspense>
  );
}

const errText = (e: unknown) => (e instanceof ApiClientError ? `${e.message}${e.detail ? `：${e.detail}` : ""}` : String(e));

function Workbench({ patentNumber, sid }: { patentNumber: string; sid: string | null }) {
  const [session] = useState<SearchSession | null>(() => (sid ? loadSession(sid) : null));
  const [patent, setPatent] = useState<PatentRecord | null>(null);
  const [patentErr, setPatentErr] = useState<string | null>(null);
  const [scene, setScene] = useState<PatentSceneSpec | null>(null);
  const [sceneSource, setSceneSource] = useState<SceneSource>(null);
  const [sceneLoading, setSceneLoading] = useState(true);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genElapsed, setGenElapsed] = useState(0);
  const [sceneWarnings, setSceneWarnings] = useState<string[]>([]);
  const [sceneErr, setSceneErr] = useState<string | null>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [compareState, setCompareState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [compareMsg, setCompareMsg] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>("compare");
  const [selected, setSelected] = useState<string | null>(null);

  // 结构对比
  const loadCompare = useCallback(async () => {
    setCompareState("loading");
    try {
      const r = await postJson<{ comparison: Comparison; warnings: string[] }>("/api/compare", {
        number: patentNumber,
        analysis: session?.analysis,
        imageDataUrl: session?.imageDataUrl?.startsWith("data:") ? session.imageDataUrl : undefined,
        demoId: session?.demoId,
      });
      setComparison(r.comparison);
      setCompareMsg(r.warnings);
      setCompareState("done");
    } catch (e) {
      setCompareMsg([errText(e)]);
      setCompareState("error");
    }
  }, [patentNumber, session]);

  // 专利元数据 + 3D 场景
  useEffect(() => {
    let alive = true;
    const fetchSceneState = () =>
      api<{ scene: PatentSceneSpec | null; source: SceneSource; aiEnabled: boolean }>(`/api/scene?number=${encodeURIComponent(patentNumber)}`)
        .then((r) => {
          if (!alive) return;
          setScene((prev) => prev ?? r.scene);
          setSceneSource((prev) => prev ?? r.source);
          setAiEnabled(r.aiEnabled);
        })
        .catch((e) => alive && setSceneErr(errText(e)))
        .finally(() => alive && setSceneLoading(false));

    const patentUrl = `/api/patent/${encodeURIComponent(patentNumber)}`;
    // 中文解读（AI 翻译标题 / 原理 / Claim 1）单独请求：先显示英文原文，译好后再补上，避免详情页被 AI 调用卡住
    let latest: PatentRecord | null = null;
    const needsZh = (p: PatentRecord | null) => !!p && p.source !== "demo" && (!p.titleZh || !p.principleZh);
    const fetchEnrichment = () => {
      if (!needsZh(latest)) return;
      api<{ patent: PatentRecord }>(`${patentUrl}?enrich=1`, { timeoutMs: 120_000 })
        .then((r) => {
          if (!alive) return;
          latest = r.patent;
          setPatent(r.patent);
        })
        .catch(() => {
          /* 中文解读失败不影响英文原文展示 */
        });
    };

    api<{ patent: PatentRecord }>(patentUrl)
      .then((r) => {
        if (!alive) return;
        latest = r.patent;
        setPatent(r.patent);
        void loadCompare();
        fetchEnrichment();
      })
      .catch((e) => alive && setPatentErr(errText(e)));
    void fetchSceneState();

    // 浏览器「设置」更新 Key/模型后，实时刷新 aiEnabled、结构对比与中文解读，无需手动刷新页面
    const onSettingsChange = () => {
      void fetchSceneState();
      void loadCompare();
      fetchEnrichment();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key?.startsWith("patentlens.ai-settings")) onSettingsChange();
    };
    window.addEventListener(SETTINGS_EVENT, onSettingsChange);
    window.addEventListener("storage", onStorage);
    return () => {
      alive = false;
      window.removeEventListener(SETTINGS_EVENT, onSettingsChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [patentNumber, loadCompare]);

  async function generate(force = false) {
    setGenerating(true);
    setSceneErr(null);
    setGenElapsed(0);
    const t0 = Date.now();
    const timer = setInterval(() => setGenElapsed(Math.round((Date.now() - t0) / 1000)), 500);
    try {
      const r = await postJson<{ scene: PatentSceneSpec; source: SceneSource; warnings: string[] }>(
        "/api/scene",
        { number: patentNumber, ...(force ? { force: true } : {}) },
        320_000,
      );
      setScene(r.scene);
      setSceneSource(r.source);
      setSceneWarnings(r.warnings);
    } catch (e) {
      setSceneErr(errText(e));
    } finally {
      clearInterval(timer);
      setGenerating(false);
    }
  }

  const onSelect = useCallback((id: string | null) => setSelected(id), []);
  const selectedPart = scene?.parts.find((p) => p.id === selected);

  if (patentErr) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-xl font-semibold">无法加载专利 {decodeURIComponent(patentNumber)}</h1>
        <p className="mt-2 text-sm text-sub break-words">{patentErr}</p>
        <Link href="/" className="mt-6 inline-block rounded-lg bg-ink px-4 py-2 text-sm text-white">返回首页</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_460px]">
      {/* 左：3D 画布 */}
      <section className="lg:sticky lg:top-[72px] h-[68vh] lg:h-[calc(100vh-88px)] min-h-[460px] flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm">
          {sid ? (
            <Link href={`/search/${sid}`} className="text-blue hover:underline">← 返回检索结果</Link>
          ) : (
            <Link href="/" className="text-blue hover:underline">← 首页</Link>
          )}
          <span className="text-sub">/</span>
          <span className="font-mono font-semibold">{patent?.displayNumber ?? decodeURIComponent(patentNumber)}</span>
          {scene && <SourceBadge source={sceneSource ?? scene.meta.generatedBy} />}
          {scene && aiEnabled && sceneSource !== "preset" && (
            <button
              type="button"
              onClick={() => generate(true)}
              disabled={generating || !patent}
              className="ml-auto rounded-md border border-line bg-panel px-2.5 py-1 text-xs text-sub hover:border-accent hover:text-ink disabled:opacity-50"
            >
              {generating ? `重新生成中… ${genElapsed}s` : "↻ 重新生成 3D"}
            </button>
          )}
        </div>
        <div className="relative flex-1 min-h-0">
          {scene ? (
            <SceneViewer key={`${sceneSource}:${scene.meta.patentNumber}:${scene.meta.generatedBy}:${scene.parts.length}`} spec={scene} selected={selected} onSelect={onSelect} />
          ) : (
            <div className="grid size-full place-items-center rounded-xl border border-line bg-[#eef1f4] bg-blueprint p-6">
              {sceneLoading ? (
                <span className="text-sm text-sub">读取 3D 模型…</span>
              ) : (
                <div className="max-w-md text-center">
                  <div className="text-lg font-semibold">该专利尚无 3D 原理演示模型</div>
                  <p className="mt-2 text-sm text-sub">
                    {aiEnabled
                      ? "由 AI 阅读专利摘要与权利要求，按 PatentSceneSpec Schema 生成 3D 装配 JSON（经 Zod 校验与缓存），约需 1–3 分钟。"
                      : "当前为 Demo 模式（未配置 AI API Key，可在右上角「设置」中填写），将按 CPC 类别载入同类机构的模板演示。"}
                  </p>
                  <button
                    onClick={() => generate(false)}
                    disabled={generating || !patent}
                    className="mt-4 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white hover:brightness-95 disabled:opacity-50"
                  >
                    {generating ? `生成中… ${genElapsed}s` : aiEnabled ? "✦ AI 生成 3D 原理演示" : "载入类别模板演示（Demo）"}
                  </button>
                  {sceneErr && <div className="mt-3 text-xs text-red-600 break-words">{sceneErr}</div>}
                </div>
              )}
            </div>
          )}
        </div>
        {sceneErr && scene && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700 break-words">⚠ {sceneErr}</div>
        )}
        {(sceneWarnings.length > 0 || scene?.meta.notes) && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 space-y-0.5">
            {scene?.meta.notes && <div>ⓘ {scene.meta.notes}</div>}
            {sceneWarnings.map((w) => (
              <div key={w}>⚠ {w}</div>
            ))}
          </div>
        )}
      </section>

      {/* 右：信息面板 */}
      <section className="min-w-0 rounded-xl border border-line bg-panel shadow-sm h-fit">
        <div className="p-4 border-b border-line">
          {patent ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold">{patent.displayNumber}</span>
                {patent.legalStatus && <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] text-sub">{patent.legalStatus}</span>}
              </div>
              <h1 className="mt-1 text-lg font-semibold leading-snug">{patent.title}</h1>
              {patent.titleZh && <div className="text-sm text-sub">{patent.titleZh}</div>}
              <div className="mt-1 text-xs text-sub">{patent.assignee}</div>
            </>
          ) : (
            <div className="h-16 animate-pulse rounded bg-canvas" />
          )}
          {selectedPart && (
            <div className="mt-3 rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-xs">
              <div className="font-medium">
                已选中：{selectedPart.nameZh ?? selectedPart.name}
                {selectedPart.refNumeral && <span className="ml-1 font-mono text-sub">[{selectedPart.refNumeral}]</span>}
                <button onClick={() => setSelected(null)} className="float-right text-sub hover:text-ink">清除</button>
              </div>
              {selectedPart.description && <div className="mt-0.5 text-sub">{selectedPart.description}</div>}
            </div>
          )}
        </div>
        <div className="flex border-b border-line px-2">
          {(
            [
              ["compare", "结构对比", "Compare"],
              ["detail", "专利详情", "Details"],
              ["parts", "零件清单", "Parts"],
            ] as const
          ).map(([id, zh, en]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm transition ${tab === id ? "border-accent font-medium text-ink" : "border-transparent text-sub hover:text-ink"}`}
            >
              {zh} <span className="text-[10px] text-sub">{en}</span>
            </button>
          ))}
        </div>
        <div className="p-4">
          {tab === "compare" && (
            <CompareTab session={session} comparison={comparison} state={compareState} msgs={compareMsg} retry={loadCompare} />
          )}
          {tab === "detail" && patent && <DetailTab patent={patent} />}
          {tab === "parts" && <PartsTab scene={scene} selected={selected} onSelect={setSelected} />}
        </div>
      </section>
    </div>
  );
}

function SourceBadge({ source }: { source: string }) {
  const map: Record<string, [string, string]> = {
    preset: ["精细预置模型", "bg-emerald-50 text-emerald-700 border-emerald-200"],
    cache: ["AI 生成（缓存）", "bg-blue/5 text-blue border-blue/20"],
    ai: ["AI 生成", "bg-blue/5 text-blue border-blue/20"],
    template: ["类别模板（非专属）", "bg-amber-50 text-amber-700 border-amber-200"],
  };
  const [text, cls] = map[source] ?? [source, "bg-canvas text-sub border-line"];
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] ${cls}`}>{text}</span>;
}

function CompareTab({
  session,
  comparison,
  state,
  msgs,
  retry,
}: {
  session: SearchSession | null;
  comparison: Comparison | null;
  state: string;
  msgs: string[];
  retry: () => void;
}) {
  return (
    <div className="space-y-4">
      {session?.imageDataUrl ? (
        <div className="flex gap-3 items-center rounded-lg bg-canvas p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={session.imageDataUrl} alt="用户原图" className="size-20 shrink-0 rounded object-contain bg-white" />
          <div className="min-w-0 text-xs">
            <div className="font-medium">您的产品：{session.analysis.productNameZh}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {session.analysis.features.slice(0, 5).map((f) => (
                <span key={f.en} className="rounded bg-white px-1.5 py-0.5 border border-line">{f.zh}</span>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-canvas p-2 text-xs text-sub">提示：从检索结果页进入，可获得针对您上传图片的结构对比。</div>
      )}
      {state === "loading" && <div className="py-8 text-center text-sm text-sub">结构对比分析中…</div>}
      {state === "error" && (
        <div className="text-sm text-red-600">
          {msgs.join("；")} <button onClick={retry} className="ml-2 underline">重试</button>
        </div>
      )}
      {comparison && (
        <>
          {msgs.length > 0 && <div className="text-xs text-amber-700">{msgs.map((m) => `⚠ ${m}`).join(" ")}</div>}
          <Block title="相似结构点" en="Similarities" color="#e8590c" items={comparison.similarities.map((s) => [s.point, s.detail])} />
          <Block title="核心差异点" en="Differences" color="#2563eb" items={comparison.differences.map((s) => [s.point, s.detail])} />
          <Block title="潜在规避设计思路" en="Design-around" color="#059669" items={comparison.designArounds.map((s) => [s.idea, s.rationale])} />
          <div className="rounded-lg border border-line bg-canvas p-3 text-xs leading-relaxed text-sub">⚖ {comparison.riskNote}</div>
        </>
      )}
    </div>
  );
}

function Block({ title, en, color, items }: { title: string; en: string; color: string; items: [string, string][] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold" style={{ color }}>
        {title} <span className="text-[10px] font-normal text-sub">{en}</span>
      </h3>
      <ul className="mt-2 space-y-2">
        {items.map(([a, b], i) => (
          <li key={i} className="border-l-2 pl-3 text-sm" style={{ borderColor: color }}>
            <div className="font-medium">{a}</div>
            <div className="text-xs text-sub leading-relaxed">{b}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DetailTab({ patent: p }: { patent: PatentRecord }) {
  const rows: [string, React.ReactNode][] = [
    ["专利号", <span key="n" className="font-mono">{p.displayNumber}</span>],
    ["专利权人", p.assignee],
    ["发明人", p.inventors.join("; ") || "—"],
    ["申请日", p.filingDate ?? "—"],
    ["授权日", p.grantDate ?? "—"],
    ["法律状态", p.legalStatus ?? "以 USPTO 为准"],
    [
      "CPC",
      <span key="c" className="flex flex-wrap gap-1">
        {p.cpc.map((c) => (
          <span key={c} className="rounded border border-blue/20 bg-blue/5 px-1.5 font-mono text-[11px] text-blue">{c}</span>
        ))}
      </span>,
    ],
    ["数据来源", p.source === "demo" ? "内置 Demo（Google Patents 公开数据核对）" : p.source === "patentsview" ? "PatentsView API" : "SerpApi Google Patents"],
  ];
  return (
    <div className="space-y-5">
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-b border-line/70 align-top">
              <td className="w-20 py-1.5 pr-2 text-xs text-sub">{k}</td>
              <td className="py-1.5">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {p.principleZh && (
        <div>
          <h3 className="text-sm font-semibold">通俗工作原理 <span className="text-[10px] font-normal text-sub">How it works</span></h3>
          <p className="mt-1.5 text-sm leading-relaxed">{p.principleZh}</p>
        </div>
      )}
      <div>
        <h3 className="text-sm font-semibold">摘要 <span className="text-[10px] font-normal text-sub">Abstract</span></h3>
        <p className="mt-1.5 text-sm leading-relaxed text-sub">{p.abstract || "—"}</p>
      </div>
      <div>
        <h3 className="text-sm font-semibold">独立权利要求 Claim 1 拆解</h3>
        {p.claim1Elements?.length ? (
          <ol className="mt-2 space-y-2">
            {p.claim1Elements.map((c, i) => (
              <li key={i} className="rounded-lg border border-line p-2.5">
                <div className="flex gap-2">
                  <span className="shrink-0 font-mono text-xs text-accent">{c.label}</span>
                  <div className="min-w-0">
                    {c.zh && <div className="text-sm">{c.zh}</div>}
                    <div className="text-xs text-sub leading-relaxed">{c.en}</div>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-1.5 text-sm text-sub">暂无权利要求拆解数据，请通过下方链接查看原文。</p>
        )}
        {p.claim1Note && <p className="mt-2 text-[11px] text-sub">ⓘ {p.claim1Note}</p>}
      </div>
      <div>
        <h3 className="text-sm font-semibold">原始专利附图 <span className="text-[10px] font-normal text-sub">Drawings</span></h3>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {[1, 2, 3].map((n) => (
            <a key={n} href={p.links.google} target="_blank" rel="noreferrer" className="grid aspect-[3/4] place-items-center rounded-lg border border-dashed border-line bg-canvas text-xs text-sub hover:border-accent">
              FIG. {n}
              <br />
              查看原图 ↗
            </a>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <a href={p.links.uspto} target="_blank" rel="noreferrer" className="flex-1 rounded-lg border border-line px-3 py-2 text-center text-sm hover:border-accent">USPTO Patent Public Search ↗</a>
          <a href={p.links.google} target="_blank" rel="noreferrer" className="flex-1 rounded-lg border border-line px-3 py-2 text-center text-sm hover:border-accent">Google Patents ↗</a>
        </div>
      </div>
    </div>
  );
}

const ROLE_ZH: Record<string, string> = {
  housing: "外壳",
  fixed: "固定件",
  moving: "运动件",
  elastic: "弹性件",
  cable: "线缆",
  fastener: "紧固件",
  context: "参考件",
};

function PartsTab({ scene, selected, onSelect }: { scene: PatentSceneSpec | null; selected: string | null; onSelect: (id: string | null) => void }) {
  const refs = useRef(new Map<string, HTMLLIElement>());
  useEffect(() => {
    if (selected) refs.current.get(selected)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);
  const parts = useMemo(() => scene?.parts ?? [], [scene]);
  if (!scene) return <p className="text-sm text-sub">当前尚无 3D 模型，生成后即可查看零件清单。</p>;
  return (
    <div>
      <div className="mb-2 text-xs text-sub">共 {parts.length} 个零件 · 点击条目在 3D 中高亮，点击 3D 零件同步定位到此处</div>
      <ul className="max-h-[60vh] overflow-auto space-y-1.5 pr-1">
        {parts.map((p) => {
          const mat = scene.materials[p.material];
          const on = p.id === selected;
          return (
            <li
              key={p.id}
              ref={(el) => {
                if (el) refs.current.set(p.id, el);
                else refs.current.delete(p.id);
              }}
            >
              <button
                onClick={() => onSelect(on ? null : p.id)}
                className={`w-full rounded-lg border px-3 py-2 text-left transition ${on ? "border-accent bg-accent-soft" : "border-line hover:border-sub/40"}`}
              >
                <div className="flex items-center gap-2">
                  <span className="size-3 shrink-0 rounded-sm border border-black/10" style={{ background: mat?.color }} />
                  <span className="text-sm font-medium">{p.nameZh ?? p.name}</span>
                  {p.refNumeral && <span className="font-mono text-[11px] text-sub">[{p.refNumeral}]</span>}
                  <span className="ml-auto rounded bg-canvas px-1.5 py-0.5 text-[10px] text-sub">{ROLE_ZH[p.role] ?? p.role}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-sub">
                  {p.name}
                  {mat?.label && <> · 材料：{mat.label}</>}
                </div>
                {p.description && <div className="mt-1 text-xs leading-relaxed">{p.description}</div>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
