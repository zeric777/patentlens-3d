"use client";
import { useEffect, useRef, useState } from "react";
import { PatentSceneEngine, type ViewName } from "@/lib/three/engine";
import type { PatentSceneSpec } from "@/lib/scene/schema";

interface Props {
  spec: PatentSceneSpec;
  selected: string | null;
  onSelect: (id: string | null) => void;
}

const VIEWS: { id: ViewName; zh: string; en: string }[] = [
  { id: "front", zh: "正面", en: "Front" },
  { id: "side", zh: "侧面", en: "Side" },
  { id: "top", zh: "顶部", en: "Top" },
  { id: "iso", zh: "等轴", en: "Iso" },
];

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function SceneViewer({ spec, selected, onSelect }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<PatentSceneEngine | null>(null);
  const onSelectRef = useRef(onSelect);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [explode, setExplode] = useState(0);
  const [shell, setShell] = useState(false);
  const [section, setSection] = useState(false);
  const [sectionT, setSectionT] = useState(0.5);
  const [labels, setLabels] = useState(true);
  const [arrows, setArrows] = useState(true);
  const [err, setErr] = useState<string | null>(() => (webglAvailable() ? null : "当前浏览器不支持 WebGL，无法显示 3D 模型。"));

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // 引擎生命周期：spec 变化时重建（父组件以 key 重挂载以重置 UI 状态），卸载时彻底释放
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !webglAvailable()) return;
    let engine: PatentSceneEngine | null = null;
    try {
      engine = new PatentSceneEngine(host, spec, {
        onSelect: (id) => onSelectRef.current(id),
        onProgress: (p, pl) => {
          setProgress(p);
          setPlaying(pl);
        },
        onError: (e) => setErr(e.message),
      });
      engineRef.current = engine;
    } catch (e) {
      const msg = `3D 引擎初始化失败：${e instanceof Error ? e.message : String(e)}`;
      queueMicrotask(() => setErr(msg));
    }
    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, [spec]);

  useEffect(() => {
    engineRef.current?.select(selected);
  }, [selected]);

  const steps = spec.timeline.steps;
  const currentStep = [...steps].reverse().find((s) => progress >= s.t - 1e-3);
  const e = () => engineRef.current;

  return (
    <div className="relative size-full min-h-[420px] overflow-hidden rounded-xl border border-line bg-[#eef1f4]">
      <div ref={hostRef} className="absolute inset-0" />

      {err && (
        <div className="absolute inset-0 grid place-items-center bg-white/80 p-6 text-center text-sm text-red-700">{err}</div>
      )}

      {/* 视角预设 */}
      <div className="absolute top-3 right-3 flex rounded-lg border border-line bg-white/90 p-0.5 shadow-sm backdrop-blur">
        {VIEWS.map((v) => (
          <button key={v.id} onClick={() => e()?.setView(v.id)} className="rounded-md px-2.5 py-1 text-xs hover:bg-canvas" title={v.en}>
            {v.zh}
          </button>
        ))}
      </div>

      {/* 显示控制 */}
      <div className="absolute top-14 right-3 w-48 rounded-lg border border-line bg-white/92 p-3 text-xs shadow-sm backdrop-blur space-y-2.5">
        <Toggle label="透明外壳" en="X-ray shell" on={shell} set={(v) => (setShell(v), e()?.setShellTransparent(v))} />
        <Toggle label="剖面视图" en="Section" on={section} set={(v) => (setSection(v), e()?.setSection(v, sectionT))} />
        {section && (
          <input
            aria-label="剖切位置"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={sectionT}
            onChange={(ev) => {
              const t = Number(ev.target.value);
              setSectionT(t);
              e()?.setSection(true, t);
            }}
            className="pl-range w-full"
          />
        )}
        <Toggle label="零件标注" en="Labels" on={labels} set={(v) => (setLabels(v), e()?.setLabelsVisible(v))} />
        <Toggle label="运动/受力箭头" en="Arrows" on={arrows} set={(v) => (setArrows(v), e()?.setArrowsVisible(v))} />
        <div>
          <div className="flex justify-between">
            <span>爆炸图 <span className="text-sub">Explode</span></span>
            <span className="font-mono text-sub">{Math.round(explode * 100)}%</span>
          </div>
          <input
            aria-label="爆炸图"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={explode}
            onChange={(ev) => {
              const v = Number(ev.target.value);
              setExplode(v);
              e()?.setExplode(v);
            }}
            className="pl-range mt-1 w-full"
          />
        </div>
      </div>

      {/* 当前步骤 */}
      {currentStep && (
        <div className="absolute left-3 top-3 max-w-[min(520px,calc(100%-240px))] rounded-lg bg-ink/85 px-3 py-2 text-xs leading-relaxed text-white shadow">
          {currentStep.label}
        </div>
      )}

      {/* 时间轴 */}
      <div className="absolute inset-x-3 bottom-10 flex items-center gap-2 rounded-lg border border-line bg-white/92 px-2 py-1.5 shadow-sm backdrop-blur">
        <button
          onClick={() => (playing ? e()?.pause() : e()?.play())}
          className="grid size-7 place-items-center rounded-md bg-ink text-white"
          aria-label={playing ? "暂停" : "播放"}
        >
          {playing ? (
            <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor">
              <rect x="3" y="2" width="3.5" height="12" rx="1" />
              <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor">
              <path d="M4 2.5v11a.5.5 0 0 0 .77.42l8.5-5.5a.5.5 0 0 0 0-.84l-8.5-5.5A.5.5 0 0 0 4 2.5Z" />
            </svg>
          )}
        </button>
        <button onClick={() => e()?.reset()} className="rounded-md px-2 py-1 text-xs hover:bg-canvas" aria-label="重置">
          ↺ 重置
        </button>
        <div className="relative flex-1">
          <input
            aria-label="时间轴"
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={progress}
            onChange={(ev) => {
              e()?.pause();
              e()?.seek(Number(ev.target.value));
            }}
            className="pl-range w-full"
          />
          <div className="pointer-events-none absolute inset-x-0 -bottom-1 h-1">
            {steps.map((s) => (
              <span key={s.t} className="absolute top-0 h-1 w-px bg-sub/50" style={{ left: `${s.t * 100}%` }} />
            ))}
          </div>
        </div>
        <span className="w-12 text-right font-mono text-[11px] text-sub">{(progress * spec.timeline.duration).toFixed(1)}s</span>
        <select
          aria-label="倍速"
          value={speed}
          onChange={(ev) => {
            const v = Number(ev.target.value);
            setSpeed(v);
            e()?.setSpeed(v);
          }}
          className="rounded-md border border-line bg-white px-1 py-0.5 text-xs"
        >
          {[0.25, 0.5, 1, 1.5, 2].map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </div>

      {/* 免责声明 */}
      <div className="pointer-events-none absolute inset-x-3 bottom-2 text-center text-[10.5px] text-sub">
        ⚠ AI 根据专利说明书生成的示意性 3D 结构演示，非官方 CAD，不构成法律意见
        <span className="ml-2 text-sub/70">· 左键旋转 / 右键平移 / 滚轮缩放 / 单击零件高亮</span>
      </div>
    </div>
  );
}

function Toggle({ label, en, on, set }: { label: string; en: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2">
      <span>
        {label} <span className="text-sub">{en}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => set(!on)}
        className={`relative h-4 w-7 shrink-0 rounded-full transition ${on ? "bg-accent" : "bg-line"}`}
      >
        <span className={`absolute top-0.5 size-3 rounded-full bg-white shadow transition ${on ? "left-3.5" : "left-0.5"}`} />
      </button>
    </label>
  );
}
