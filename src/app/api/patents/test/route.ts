import { activePatents } from "@/lib/server/config";
import { withAI } from "@/lib/server/ai-settings";
import { patentsViewSource } from "@/lib/server/patents/patentsview";
import { serpApiSource } from "@/lib/server/patents/serpapi";
import { errMsg } from "@/lib/server/http";

export const maxDuration = 60;

/** POST /api/patents/test —— 用当前请求的专利数据源配置做一次极小的检索，验证 Key 可用 */
export async function POST(req: Request) {
  return withAI(req, async () => {
    const p = activePatents();
    if (p.source === "demo") {
      return Response.json({ ok: false, error: "未填写专利检索 Key" }, { status: 400 });
    }
    const src = p.source === "patentsview" ? patentsViewSource : serpApiSource;
    const t0 = Date.now();
    try {
      const results = await src.search({
        query: "headphone headband adjustable slider",
        keywords: ["headphone", "headband"],
        cpc: [],
        limit: 3,
      });
      return Response.json({ ok: true, source: p.source, from: p.from, count: results.length, ms: Date.now() - t0 });
    } catch (e) {
      const msg = errMsg(e);
      const status = /\b(401|403)\b/.test(msg) ? 401 : 502;
      return Response.json(
        { ok: false, source: p.source, error: status === 401 ? "Key 无效或无权限" : "检索失败", detail: msg.slice(0, 300) },
        { status },
      );
    }
  });
}
