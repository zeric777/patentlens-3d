"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

interface Health {
  ai: "live" | "demo";
  provider: "anthropic" | "deepseek" | null;
  model: string | null;
  patents: "patentsview" | "serpapi" | "demo";
}

export function Header() {
  const [health, setHealth] = useState<Health | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/health")
      .then((r) => r.json())
      .then((h) => alive && setHealth(h))
      .catch(() => {});
    return () => {
      alive = false;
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
              <ModeBadge label="AI" live={health.ai === "live"} liveText={health.model ?? "AI"} />
              <ModeBadge
                label="专利库"
                live={health.patents !== "demo"}
                liveText={health.patents === "patentsview" ? "PatentsView" : "SerpApi"}
              />
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function ModeBadge({ label, live, liveText }: { label: string; live: boolean; liveText: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${
        live ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"
      }`}
      title={live ? "已接入真实服务" : "未配置 API Key，使用内置 Demo 数据"}
    >
      <span className={`size-1.5 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500"}`} />
      {label}：{live ? liveText : "Demo"}
    </span>
  );
}
