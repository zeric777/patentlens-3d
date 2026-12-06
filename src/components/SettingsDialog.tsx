"use client";
import { useEffect, useState } from "react";
import { api, ApiClientError } from "@/lib/client/api";
import {
  aiHeaders,
  DEFAULT_MODELS,
  loadAISettings,
  maskKey,
  MODEL_SUGGESTIONS,
  saveAISettings,
  type AIProviderName,
  type AISettings,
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
  serverKeys?: { anthropic: boolean; deepseek: boolean };
}) {
  const [saved] = useState(loadAISettings);
  const [form, setForm] = useState<AISettings>(() => saved ?? { provider: "deepseek", key: "", model: "" });
  const [showKey, setShowKey] = useState(false);
  const [test, setTest] = useState<TestState>({ status: "idle" });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const p = PROVIDERS.find((x) => x.id === form.provider)!;
  const update = (patch: Partial<AISettings>) => {
    setForm((f) => ({ ...f, ...patch }));
    setTest({ status: "idle" });
  };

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
    saveAISettings(form.key.trim() ? { ...form, key: form.key.trim(), model: form.model.trim() } : null);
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
            AI 设置
          </h2>
          <button className="ml-auto text-sub hover:text-ink text-lg leading-none" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>

        <div className="space-y-4 px-5 py-4 text-sm">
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

          {test.status !== "idle" && (
            <div
              className={`rounded-lg px-3 py-2 text-xs break-words ${
                test.status === "ok"
                  ? "bg-emerald-50 text-emerald-700"
                  : test.status === "fail"
                    ? "bg-red-50 text-red-700"
                    : "bg-canvas text-sub"
              }`}
            >
              {test.status === "running" ? "正在测试连接…" : test.text}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-sub">
            Key 只保存在本浏览器（localStorage），仅随请求发给本站服务端去调用 AI 接口，不会发往其他地方。
            {saved?.key && <> 当前已保存：{maskKey(saved.key)}</>}
          </p>
        </div>

        <div className="flex items-center gap-2 border-t border-line px-5 py-3">
          {saved && (
            <button type="button" onClick={clear} className="text-xs text-sub hover:text-red-600">
              清除已保存
            </button>
          )}
          <button
            type="button"
            onClick={runTest}
            disabled={test.status === "running"}
            className="ml-auto rounded-lg border border-line px-3 py-1.5 text-sm hover:border-sub disabled:opacity-50"
          >
            测试连接
          </button>
          <button type="button" onClick={save} className="rounded-lg bg-ink px-4 py-1.5 text-sm text-white hover:bg-black">
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
