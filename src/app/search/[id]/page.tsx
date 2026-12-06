"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { demoIdFromSession, loadSession, saveSession } from "@/lib/client/session";
import { postJson, ApiClientError } from "@/lib/client/api";
import { findDemoCase } from "@/lib/demo/cases";
import type { DataMode, ImageAnalysis, SearchResultItem, SearchSession } from "@/lib/types";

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

/** 会话保存在 sessionStorage，只在客户端渲染以避免水合不一致 */
export default dynamic(() => Promise.resolve(SearchView), {
  ssr: false,
  loading: () => <div className="grid flex-1 place-items-center text-sub text-sm">加载检索结果…</div>,
});

function SearchView() {
  const { id } = useParams<{ id: string }>();
  const [session, setSession] = useState<SearchSession | null>(() => loadSession(id));
  const [missing, setMissing] = useState(() => !session && !demoIdFromSession(id));
  const [keywords, setKeywords] = useState<string[]>(() => session?.analysis.keywords ?? []);
  const [cpc, setCpc] = useState<{ code: string; desc: string }[]>(() => session?.analysis.cpc ?? []);
  const [kwInput, setKwInput] = useState("");
  const [cpcInput, setCpcInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 读取会话；若是 demo 分享链接而本地没有会话，则重建
  const hasSession = !!session;
  useEffect(() => {
    let alive = true;
    const demoId = demoIdFromSession(id);
    if (hasSession || !demoId) return;
    (async () => {
      try {
        const a = await postJson<AnalyzeRes>("/api/analyze", { demoId });
        const r = await postJson<SearchRes>("/api/search", { analysis: a.analysis, demoId });
        if (!alive) return;
        const ns: SearchSession = {
          id,
          createdAt: Date.now(),
          demoId,
          imageDataUrl: findDemoCase(demoId)?.image,
          focusText: findDemoCase(demoId)?.focus,
          analysis: a.analysis,
          results: r.results,
          mode: { ai: a.mode, patents: r.patentsMode },
          warnings: [...a.warnings, ...r.warnings],
        };
        saveSession(ns);
        setSession(ns);
        setKeywords(ns.analysis.keywords);
        setCpc(ns.analysis.cpc);
      } catch {
        if (alive) setMissing(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, hasSession]);

  const dirty = useMemo(
    () =>
      !!session &&
      (keywords.join("|") !== session.analysis.keywords.join("|") || cpc.map((c) => c.code).join("|") !== session.analysis.cpc.map((c) => c.code).join("|")),
    [session, keywords, cpc],
  );

  async function rerun() {
    if (!session || !keywords.length) return;
    setBusy(true);
    setError(null);
    const analysis: ImageAnalysis = {
      ...session.analysis,
      keywords,
      cpc: cpc.length ? cpc : session.analysis.cpc,
      query: keywords.join(" "),
    };
    try {
      const r = await postJson<SearchRes>("/api/search", { analysis, demoId: dirty ? undefined : session.demoId });
      const ns: SearchSession = { ...session, analysis, results: r.results, mode: { ...session.mode, patents: r.patentsMode }, warnings: r.warnings };
      saveSession(ns);
      setSession(ns);
    } catch (e) {
      setError(e instanceof ApiClientError ? `${e.message}${e.detail ? `：${e.detail}` : ""}` : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-xl font-semibold">检索会话已失效</h1>
        <p className="mt-2 text-sub text-sm">检索结果保存在当前浏览器标签页中（sessionStorage）。请返回首页重新上传图片。</p>
        <Link href="/" className="mt-6 inline-block rounded-lg bg-ink px-4 py-2 text-sm text-white">返回首页</Link>
      </div>
    );
  }
  if (!session) {
    return <div className="grid flex-1 place-items-center text-sub text-sm">加载检索结果…</div>;
  }

  const a = session.analysis;
  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      {/* 左侧固定栏 */}
      <aside className="lg:sticky lg:top-20 h-fit space-y-4">
        <div className="rounded-xl border border-line bg-panel p-3 shadow-sm">
          {session.imageDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={session.imageDataUrl} alt="上传原图" className="w-full aspect-[4/3] object-contain rounded-lg bg-canvas" />
          ) : (
            <div className="grid aspect-[4/3] place-items-center rounded-lg bg-canvas text-xs text-sub">原图未保存（体积过大）</div>
          )}
          <div className="mt-3">
            <div className="font-semibold leading-snug">{a.productNameZh}</div>
            <div className="text-xs text-sub">{a.productName}</div>
            <p className="mt-2 text-sm text-sub leading-relaxed">{a.summaryZh}</p>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-panel p-3 shadow-sm space-y-4">
          <div>
            <div className="text-xs font-medium text-sub">结构特征 · Structural features</div>
            <ul className="mt-2 space-y-1">
              {a.features.map((f) => (
                <li key={f.en} className="text-sm">
                  <span className="text-ink">{f.zh}</span> <span className="text-xs text-sub">{f.en}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-xs font-medium text-sub">检索关键词 · Keywords（可增删）</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {keywords.map((k) => (
                <span key={k} className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2 py-0.5 text-xs">
                  {k}
                  <button aria-label={`删除 ${k}`} onClick={() => setKeywords((p) => p.filter((x) => x !== k))} className="text-sub hover:text-red-600">
                    ×
                  </button>
                </span>
              ))}
            </div>
            <form
              className="mt-2 flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const v = kwInput.trim();
                if (v && !keywords.includes(v)) setKeywords((p) => [...p, v]);
                setKwInput("");
              }}
            >
              <input value={kwInput} onChange={(e) => setKwInput(e.target.value)} placeholder="添加英文关键词" className="flex-1 min-w-0 rounded-md border border-line px-2 py-1 text-xs outline-none focus:border-accent" />
              <button className="rounded-md border border-line px-2 text-xs hover:border-accent">添加</button>
            </form>
          </div>
          <div>
            <div className="text-xs font-medium text-sub">CPC 分类号</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {cpc.map((c) => (
                <span key={c.code} title={c.desc} className="inline-flex items-center gap-1 rounded-md border border-blue/20 bg-blue/5 px-2 py-0.5 font-mono text-xs text-blue">
                  {c.code}
                  <button aria-label={`删除 ${c.code}`} onClick={() => setCpc((p) => p.filter((x) => x.code !== c.code))} className="text-sub hover:text-red-600">
                    ×
                  </button>
                </span>
              ))}
            </div>
            <form
              className="mt-2 flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const v = cpcInput.trim().toUpperCase().replace(/\s+/g, "");
                if (/^[A-HY]\d{2}[A-Z](\d{1,4}(\/\d{1,6})?)?$/.test(v) && !cpc.some((c) => c.code === v)) setCpc((p) => [...p, { code: v, desc: "用户添加" }]);
                setCpcInput("");
              }}
            >
              <input value={cpcInput} onChange={(e) => setCpcInput(e.target.value)} placeholder="如 F16M11/38" className="flex-1 min-w-0 rounded-md border border-line px-2 py-1 font-mono text-xs outline-none focus:border-accent" />
              <button className="rounded-md border border-line px-2 text-xs hover:border-accent">添加</button>
            </form>
          </div>
          <div>
            <div className="text-xs font-medium text-sub">英文检索式 · Query</div>
            <code className="mt-1 block rounded-md bg-canvas p-2 font-mono text-[11px] leading-relaxed break-words">{dirty ? keywords.join(" ") : a.query}</code>
          </div>
          <button
            onClick={rerun}
            disabled={busy || !keywords.length}
            className={`w-full rounded-lg px-3 py-2 text-sm font-medium transition disabled:opacity-40 ${dirty ? "bg-accent text-white hover:brightness-95" : "bg-ink text-white"}`}
          >
            {busy ? "检索中…" : dirty ? "按修改后的关键词重新检索" : "重新检索"}
          </button>
          {error && <div className="text-xs text-red-600 break-words">{error}</div>}
        </div>
      </aside>

      {/* 右侧结果 */}
      <section className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-xl font-semibold">相似美国专利</h1>
          <span className="text-sm text-sub">Top {session.results.length} · 按结构相似度排序</span>
          <span className="ml-auto text-xs text-sub">
            数据源：{session.mode.patents === "live" ? "PatentsView" : session.mode.patents === "serpapi" ? "SerpApi Google Patents" : "内置 Demo 专利库"} · 解析：
            {session.mode.ai === "live" ? "Claude 视觉" : "Demo 预置"}
          </span>
        </div>
        {session.warnings.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 space-y-0.5">
            {session.warnings.map((w) => (
              <div key={w}>⚠ {w}</div>
            ))}
          </div>
        )}
        <div className={`mt-4 grid gap-3 transition ${busy ? "opacity-50" : ""}`}>
          {session.results.length === 0 && <div className="rounded-xl border border-line bg-panel p-8 text-center text-sub">没有匹配结果，试试删减关键词后重新检索。</div>}
          {session.results.map((r, i) => (
            <ResultCard key={r.patent.number} item={r} rank={i + 1} sid={session.id} />
          ))}
        </div>
      </section>
    </div>
  );
}

function ResultCard({ item, rank, sid }: { item: SearchResultItem; rank: number; sid: string }) {
  const p = item.patent;
  const color = item.similarity >= 85 ? "#e8590c" : item.similarity >= 70 ? "#2563eb" : "#5b6672";
  const expired = /expired/i.test(p.legalStatus ?? "");
  return (
    <article className="rounded-xl border border-line bg-panel p-4 shadow-sm hover:border-sub/40 transition">
      <div className="flex gap-4">
        <div className="shrink-0 text-center w-16">
          <div className="relative mx-auto size-14">
            <svg viewBox="0 0 36 36" className="size-14 -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#e8ebef" strokeWidth="3" />
              <circle cx="18" cy="18" r="15.5" fill="none" stroke={color} strokeWidth="3" strokeDasharray={`${(item.similarity / 100) * 97.4} 97.4`} strokeLinecap="round" />
            </svg>
            <div className="absolute inset-0 grid place-items-center font-mono text-sm font-semibold" style={{ color }}>
              {item.similarity}
            </div>
          </div>
          <div className="mt-1 text-[10px] text-sub">结构相似度</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-sub">#{rank}</span>
            <span className="font-mono text-sm font-semibold">{p.displayNumber}</span>
            {p.legalStatus && (
              <span className={`rounded px-1.5 py-0.5 text-[10px] ${expired ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>{p.legalStatus}</span>
            )}
          </div>
          <h2 className="mt-1 font-semibold leading-snug">{p.title}</h2>
          {p.titleZh && <div className="text-sm text-sub">{p.titleZh}</div>}
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-sub">
            <span>专利权人：{p.assignee}</span>
            {p.filingDate && <span>申请日 {p.filingDate}</span>}
            {p.grantDate && <span>授权日 {p.grantDate}</span>}
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {p.cpc.slice(0, 5).map((c) => (
              <span key={c} className="rounded border border-blue/20 bg-blue/5 px-1.5 py-0.5 font-mono text-[10px] text-blue">
                {c}
              </span>
            ))}
          </div>
          <p className="mt-2 text-sm">
            <span className="text-accent font-medium">匹配原因：</span>
            {item.reason}
          </p>
        </div>
        <div className="hidden sm:flex shrink-0 flex-col justify-between items-end">
          <Link
            href={`/patent/${p.number}?sid=${encodeURIComponent(sid)}`}
            className="rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white hover:bg-black whitespace-nowrap"
          >
            查看详情与 3D 演示 →
          </Link>
          <a href={p.links.google} target="_blank" rel="noreferrer" className="text-xs text-blue hover:underline">
            Google Patents ↗
          </a>
        </div>
      </div>
      <Link href={`/patent/${p.number}?sid=${encodeURIComponent(sid)}`} className="sm:hidden mt-3 block rounded-lg bg-ink px-3 py-2 text-center text-sm text-white">
        查看详情与 3D 演示 →
      </Link>
    </article>
  );
}
