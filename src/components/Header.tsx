"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { aiHeaders, SETTINGS_EVENT } from "@/lib/client/settings";
import { SettingsDialog } from "./SettingsDialog";

interface Health {
  ai: "live" | "demo";
  provider: "anthropic" | "deepseek" | null;
  aiFrom: "browser" | "env" | null;
  serverKeys?: { anthropic: boolean; deepseek: boolean; patentsview?: boolean; serpapi?: boolean };
  model: string | null;
  patents: "patentsview" | "serpapi" | "demo";
}

export function Header() {
  const [health, setHealth] = useState<Health | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/health", { headers: aiHeaders(), cache: "no-store" })
        .then((r) => r.json())
        .then((h) => alive && setHealth(h))
        .catch(() => {});
    load();
    // 设置变更（本页或其他标签页）后刷新徽章
    const onStorage = (e: StorageEvent) => e.key?.startsWith("patentlens.ai-settings") && load();
    window.addEventListener(SETTINGS_EVENT, load);
    window.addEventListener("storage", onStorage);
    return () => {
      alive = false;
      window.removeEventListener(SETTINGS_EVENT, load);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return (
    <header className="h-14 shrink-0 border-b border-line bg-panel/90 backdrop-blur sticky top-0 z-40">
      <div className="h-full mx-auto max-w-[1600px] px-4 flex items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid place-items-center size-7 rounded-md bg-ink text-white">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2 3 7v10l9 5 9-5V7z" />
              <path d="m3 7 9 5 9-5M12 12v10" />
            </svg>
          </span>
          <span className="font-semibold tracking-tight">PatentLens 3D</span>
          <span className="hidden sm:inline text-xs text-sub">以图搜美国专利 · Image-to-US-Patent + 3D</span>
        </Link>
        <div className="ml-auto flex items-center gap-2 text-[11px]">
          {health && (
            <>
              <button type="button" onClick={() => setSettingsOpen(true)} title="点击修改 AI 设置">
                <ModeBadge label="AI" live={health.ai === "live"} liveText={health.model ?? "AI"} />
              </button>
              <button type="button" onClick={() => setSettingsOpen(true)} title="点击修改专利检索设置">
                <ModeBadge
                  label="专利库"
                  live={health.patents !== "demo"}
                  liveText={health.patents === "patentsview" ? "PatentsView" : "SerpApi"}
                />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-panel px-2.5 py-0.5 text-sub hover:border-sub hover:text-ink"
          >
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
            设置
          </button>
        </div>
      </div>
      {settingsOpen && <SettingsDialog onClose={closeSettings} serverKeys={health?.serverKeys} />}
    </header>
  );
}

function ModeBadge({ label, live, liveText }: { label: string; live: boolean; liveText: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${
        live ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"
      }`}
      title={live ? "已接入真实服务" : "未配置 API Key，使用内置 Demo 数据（点右上角「设置」填写）"}
    >
      <span className={`size-1.5 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500"}`} />
      {label}：{live ? liveText : "Demo"}
    </span>
  );
}
