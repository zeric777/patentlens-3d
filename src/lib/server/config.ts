import "server-only";

/**
 * 运行模式：
 *  - 未配置 ANTHROPIC_API_KEY → AI 能力走 Demo（预置解析 / 关键词重排 / 预置对比 / 模板 3D）
 *  - 未配置 PATENTSVIEW_API_KEY 且未配置 SERPAPI_API_KEY → 专利数据走内置 Demo 库
 *  - DEMO_MODE=1 可强制全部 Demo
 */
export const config = {
  forceDemo: process.env.DEMO_MODE === "1" || process.env.DEMO_MODE === "true",
  anthropicKey: process.env.ANTHROPIC_API_KEY || "",
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
  patentsViewKey: process.env.PATENTSVIEW_API_KEY || "",
  serpApiKey: process.env.SERPAPI_API_KEY || "",
  timeouts: {
    analyzeMs: Number(process.env.AI_TIMEOUT_ANALYZE_MS || 60_000),
    sceneMs: Number(process.env.AI_TIMEOUT_SCENE_MS || 180_000),
    patentApiMs: Number(process.env.PATENT_API_TIMEOUT_MS || 15_000),
  },
  sceneCacheDir: process.env.SCENE_CACHE_DIR || ".cache/scenes",
};

export const aiEnabled = () => !config.forceDemo && !!config.anthropicKey;
export const patentSource = (): "patentsview" | "serpapi" | "demo" => {
  if (config.forceDemo) return "demo";
  if (config.patentsViewKey) return "patentsview";
  if (config.serpApiKey) return "serpapi";
  return "demo";
};
