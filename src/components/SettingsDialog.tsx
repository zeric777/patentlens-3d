"use client";
import { useEffect, useState } from "react";
import { api, ApiClientError } from "@/lib/client/api";
import {
  aiHeaders,
  DEFAULT_MODELS,
  EMPTY_SETTINGS,
  hasAnyKey,
  loadAISettings,
  maskKey,
  MODEL_SUGGESTIONS,
  saveAISettings,
  type AIProviderName,
  type AISettings,
  type PatentProviderName,
} from "@/lib/client/settings";

const PROVIDERS: { id: AIProviderName; name: string; hint: string; keyUrl: string; keyPlaceholder: string }[] = [
  {
    id: "deepseek",
    name: "DeepSeek",
    hint: "deepseek-flash 支持看图；deepseek-v4-pro 只用于文字任务，看图那一步会自动改用 deepseek-flash。",
    keyUrl: "https://platform.deepseek.com/api_keys",
    keyPlaceholder: "sk-...",
  },
  {
    id: "anthropic",
    name: "Claude",
    hint: "Anthropic Console 的按量付费 API Key（Claude Pro/Max 会员订阅不能用于网页接口）。",
    keyUrl: "https://console.anthropic.com/settings/keys",
    keyPlaceholder: "sk-ant-...",
  },
];

const PATENT_SOURCES: { id: PatentProviderName; name: string; hint: string; keyUrl: string }[] = [
  {
    id: "patentsview",
    name: "PatentsView",
    hint: "美国专利商标局资助的官方数据接口，免费；需申请 API Key（申请入口近期可能不稳定）。",
    keyUrl: "https://patentsview-support.atlassian.net/servicedesk/customer/portal/1",
  },
  {
    id: "serpapi",
    name: "SerpApi",
    hint: "第三方 Google Patents 检索服务，注册即得 Key；按检索次数计费，有少量免费额度。",
    keyUrl: "https://serpapi.com/manage-api-key",
  },
];

type TestState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "ok"; text: string }
  | { status: "fail"; text: string };

export function SettingsDialog({
  onClose,
  serverKeys,
}: {
  onClose: () => void;
  serverKeys?: { anthropic: boolean; deepseek: boolean; patentsview?: boolean; serpapi?: boolean };
}) {
  const [saved] = useState(loadAISettings);
  const [form, setForm] = useState<AISettings>(() => saved ?? EMPTY_SETTINGS);
  const [showKey, setShowKey] = useState(false);
  const [showPatentKey, setShowPatentKey] = useState(false);
  const [test, setTest] = useState<TestState>({ status: "idle" });
  const [patentTest, setPatentTest] = useState<TestState>({ status: "idle" });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const p = PROVIDERS.find((x) => x.id === form.provider)!;
  const ps = PATENT_SOURCES.find((x) => x.id === form.patentSource)!;
  const update = (patch: Partial<AISettings>) => {
    setForm((f) => ({ ...f, ...patch }));
    setTest({ status: "idle" });
  };
  const updatePatent = (patch: Partial<AISettings>) => {
    setForm((f) => ({ ...f, ...patch }));
    setPatentTest({ status: "idle" });
  };

  async function runPatentTest() {
    const serverHas = !!serverKeys?.[form.patentSource];
    if (!form.patentKey.trim() && !serverHas) {
      setPatentTest({ status: "fail", text: "请先填写专利检索 Key" });
      return;
    }
    setPatentTest({ status: "running" });
    try {
      // 只发专利相关请求头：空 Key 时由服务端使用 .env.local 中该数据源的 Key
      const headers: Record<string, string> = { "x-patent-source": form.patentSource };
      if (form.patentKey.trim()) headers["x-patent-key"] = form.patentKey.trim();
      const r = await api<{ ok: boolean; count: number; from?: "browser" | "env"; ms: number }>("/api/patents/test", {
        method: "POST",
        headers,
        timeoutMs: 45_000,
      });
      const via = r.from === "env" ? "（.env.local）" : "";
      setPatentTest({ status: "ok", text: `连接成功${via} · 测试检索返回 ${r.count} 条 · ${(r.ms / 1000).toFixed(1)}s` });
    } catch (e) {
      const msg = e instanceof ApiClientError ? `${e.message}${e.detail ? `：${e.detail}` : ""}` : String(e);
      setPatentTest({ status: "fail", text: msg });
    }
  }

  async function runTest() {
    const useServerEnv = !form.key.trim() && !!serverHasKey;
    if (!form.key.trim() && !useServerEnv) {
      setTest({ status: "fail", text: "请先填写 API Key" });
      return;
    }
    setTest({ status: "running" });
    try {
      const headers: Record<string, string> = useServerEnv
        ? { "x-ai-provider": form.provider, ...(form.model.trim() ? { "x-ai-model": form.model.trim() } : {}) }
        : aiHeaders(form);
      const r = await api<{ ok: boolean; model: string; visionModel?: string; from?: "browser" | "env"; ms: number }>("/api/ai/test", {
        method: "POST",
        headers,
        timeoutMs: 45_000,
      });
      const via = r.from === "env" ? "（.env.local）" : "";
      const visionNote = r.visionModel && r.visionModel !== r.model ? ` · 视觉 ${r.visionModel}` : "";
      setTest({ status: "ok", text: `连接成功${via} · ${r.model}${visionNote} · ${(r.ms / 1000).toFixed(1)}s` });
    } catch (e) {
      const msg = e instanceof ApiClientError ? `${e.message}${e.detail ? `：${e.detail}` : ""}` : String(e);
      setTest({ status: "fail", text: msg });
    }
  }

  function save() {
    const clean = { ...form, key: form.key.trim(), model: form.model.trim(), patentKey: form.patentKey.trim() };
    saveAISettings(hasAnyKey(clean) ? clean : null);
    onClose();
  }

  function clear() {
    saveAISettings(null);
    onClose();
  }

  const serverHasKey = serverKeys?.[form.provider];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="w-full max-w-md rounded-xl border border-line bg-panel shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center border-b border-line px-5 py-3">
          <h2 id="settings-title" className="font-semibold">
            设置
          </h2>
          <button className="ml-auto text-sub hover:text-ink text-lg leading-none" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>

        <div className="max-h-[72vh] space-y-4 overflow-y-auto px-5 py-4 text-sm">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink">① AI（看图 · 重排 · 对比 · 3D 生成）</h3>
          <div>
            <div className="mb-1.5 text-xs font-medium text-sub">AI 服务商</div>
            <div className="grid grid-cols-2 gap-2">
              {PROVIDERS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => update({ provider: x.id, model: "" })}
                  className={`rounded-lg border px-3 py-2 text-left transition ${
                    form.provider === x.id ? "border-accent bg-accent-soft text-ink" : "border-line hover:border-sub"
                  }`}
                >
                  <div className="font-medium">{x.name}</div>
                  <div className="text-[11px] text-sub">默认 {DEFAULT_MODELS[x.id]}</div>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-sub">{p.hint}</p>
          </div>

          <label className="block">
            <div className="mb-1.5 flex items-baseline text-xs font-medium text-sub">
              API Key
              <a href={p.keyUrl} target="_blank" rel="noreferrer" className="ml-auto font-normal text-blue hover:underline">
                去获取 ↗
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type={showKey ? "text" : "password"}
                value={form.key}
                onChange={(e) => update({ key: e.target.value })}
                placeholder={p.keyPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 font-mono text-xs outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="rounded-lg border border-line px-2.5 text-xs text-sub hover:text-ink"
              >
                {showKey ? "隐藏" : "显示"}
              </button>
            </div>
            {serverHasKey && !form.key && (
              <p className="mt-1 text-[11px] text-emerald-700">服务端 .env.local 已配置该服务商的 Key，这里留空即可使用。</p>
            )}
          </label>

          <label className="block">
            <div className="mb-1.5 text-xs font-medium text-sub">模型（可选）</div>
            <input
              list={`models-${form.provider}`}
              value={form.model}
              onChange={(e) => update({ model: e.target.value })}
              placeholder={DEFAULT_MODELS[form.provider]}
              spellCheck={false}
              className="w-full rounded-lg border border-line px-3 py-2 font-mono text-xs outline-none focus:border-accent"
            />
            <datalist id={`models-${form.provider}`}>
              {MODEL_SUGGESTIONS[form.provider].map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>

          <div className="flex items-start gap-2">
            <TestResult state={test} />
            <button
              type="button"
              onClick={runTest}
              disabled={test.status === "running"}
              className="ml-auto shrink-0 rounded-lg border border-line px-3 py-1.5 text-xs hover:border-sub disabled:opacity-50"
            >
              测试 AI 连接
            </button>
          </div>

          <div className="border-t border-line pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink">② 美国专利检索</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-sub">
              不填则只在内置的 12 件示例专利中检索；填写后检索真实美国专利库。
            </p>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-medium text-sub">数据源</div>
            <div className="grid grid-cols-2 gap-2">
              {PATENT_SOURCES.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => updatePatent({ patentSource: x.id })}
                  className={`rounded-lg border px-3 py-2 text-left transition ${
                    form.patentSource === x.id ? "border-accent bg-accent-soft text-ink" : "border-line hover:border-sub"
                  }`}
                >
                  <div className="font-medium">{x.name}</div>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-sub">{ps.hint}</p>
          </div>

          <label className="block">
            <div className="mb-1.5 flex items-baseline text-xs font-medium text-sub">
              {ps.name} API Key
              <a href={ps.keyUrl} target="_blank" rel="noreferrer" className="ml-auto font-normal text-blue hover:underline">
                去获取 ↗
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type={showPatentKey ? "text" : "password"}
                value={form.patentKey}
                onChange={(e) => updatePatent({ patentKey: e.target.value })}
                placeholder="粘贴 API Key"
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 font-mono text-xs outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => setShowPatentKey((v) => !v)}
                className="rounded-lg border border-line px-2.5 text-xs text-sub hover:text-ink"
              >
                {showPatentKey ? "隐藏" : "显示"}
              </button>
            </div>
            {serverKeys?.[form.patentSource] && !form.patentKey && (
              <p className="mt-1 text-[11px] text-emerald-700">服务端 .env.local 已配置该数据源的 Key，这里留空即可使用。</p>
            )}
          </label>

          <div className="flex items-start gap-2">
            <TestResult state={patentTest} />
            <button
              type="button"
              onClick={runPatentTest}
              disabled={patentTest.status === "running"}
              className="ml-auto shrink-0 rounded-lg border border-line px-3 py-1.5 text-xs hover:border-sub disabled:opacity-50"
            >
              测试检索连接
            </button>
          </div>

          <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-sub">
            Key 只保存在本浏览器（localStorage），仅随请求发给本站服务端去调用对应接口，不会发往其他地方。
            {(saved?.key || saved?.patentKey) && (
              <>
                {" "}
                当前已保存：{[saved?.key && `AI ${maskKey(saved.key)}`, saved?.patentKey && `专利 ${maskKey(saved.patentKey)}`]
                  .filter(Boolean)
                  .join("，")}
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 border-t border-line px-5 py-3">
          {saved && (
            <button type="button" onClick={clear} className="text-xs text-sub hover:text-red-600">
              清除已保存
            </button>
          )}
          <button type="button" onClick={save} className="ml-auto rounded-lg bg-ink px-4 py-1.5 text-sm text-white hover:bg-black">
            保存
          </button>
        </div>
      </div>
    </div>
  );
}

function TestResult({ state }: { state: TestState }) {
  if (state.status === "idle") return <div className="flex-1" />;
  return (
    <div
      className={`min-w-0 flex-1 rounded-lg px-3 py-1.5 text-xs break-words ${
        state.status === "ok"
          ? "bg-emerald-50 text-emerald-700"
          : state.status === "fail"
            ? "bg-red-50 text-red-700"
            : "bg-canvas text-sub"
      }`}
    >
      {state.status === "running" ? "正在测试…" : state.text}
    </div>
  );
}
