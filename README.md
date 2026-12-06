# PatentLens 3D

**以图搜美国专利 + 交互式 3D 专利原理演示**（Image → US Patents → Interactive 3D）

上传产品照片 / 机械草图 / 结构截图 → 识别核心机械结构 → 生成英文检索式与 CPC → 检索美国专利并按结构相似度排序 → 打开「专利详情 + 3D 工程演示」工作台：动画时间轴、爆炸图、透明外壳、剖面、零件标注、运动/受力箭头、零件双向高亮，以及结构对比、Claim 1 拆解与规避设计思路。

> **开箱即用**：不配置任何 API Key 也能完整体验全部页面与 3D 交互（Demo 模式：3 组真实美国专利数据 + 手工精调的 3D 装配模型）。

---

## 快速开始

```bash
git clone <this repo> && cd patentlens-3d
npm install
npm run dev          # http://localhost:3000
```

要求 Node.js ≥ 20.9。打开首页后点击任一「示例图片」即可走完整流程。

### 接入 AI 与专利检索（推荐：直接在网页里填）

打开网页后点右上角 **设置**，面板分两部分，各自可单独「测试」后保存：

1. **AI**：选择 DeepSeek 或 Claude，粘贴 API Key（模型可选）。
2. **美国专利检索**：选择 PatentsView（官方免费，需申请 Key）或 SerpApi（Google Patents，注册即得 Key，按次计费），粘贴 Key。不填则只在内置的 12 件示例专利中检索。

- Key 只保存在当前浏览器的 localStorage，随请求以请求头（`x-ai-provider` / `x-ai-key` / `x-ai-model`、`x-patent-source` / `x-patent-key`）发给本站服务端，仅在该请求内生效，服务端不落盘、不打日志。
- 网页设置优先于下面的环境变量；网页里留空则使用环境变量中的 Key。
- 右上角「AI」「专利库」徽章显示当前生效的服务，点击可打开设置。

### 接入真实服务（环境变量方式，可选）

```bash
cp .env.example .env.local
# 填写 ANTHROPIC_API_KEY 或 DEEPSEEK_API_KEY（AI 视觉解析 / 重排 / 对比 / 3D 生成）
# 填写 PATENTSVIEW_API_KEY（真实美国专利检索），或 SERPAPI_API_KEY（备选适配器）
npm run dev
```

页面右上角徽章实时显示当前 AI 与专利库是 `Demo` 还是真实服务（`GET /api/health`）。

| 变量 | 作用 | 未配置时 |
| --- | --- | --- |
| `AI_PROVIDER` | `anthropic` 或 `deepseek`；留空按已填的 Key 自动选择（都填时优先 anthropic） | — |
| `ANTHROPIC_API_KEY` | Claude：视觉解析、结构相似度重排、结构对比、生成 3D 装配 JSON | 预置解析 / 关键词启发式评分 / 启发式对比 / 类别模板 3D |
| `ANTHROPIC_MODEL` | 模型，默认 `claude-opus-5-5`；也可用 `claude-sonnet-5-5` / `claude-haiku-5-5` | — |
| `DEEPSEEK_API_KEY` | DeepSeek：同上四项能力（OpenAI 兼容接口） | 同上 |
| `DEEPSEEK_MODEL` | 文本任务模型，默认 `deepseek-flash`（可选 `deepseek-v4-pro`） | — |
| `DEEPSEEK_VISION_MODEL` | 仅当主模型为纯文本模型（如 `deepseek-v4-pro`）时，看图那一步改用的模型；须支持图片输入，默认 `deepseek-flash` | — |
| `DEEPSEEK_BASE_URL` | 默认 `https://api.deepseek.com` | — |
| `PATENTSVIEW_API_KEY` | PatentsView PatentSearch API 检索与详情 | 内置 Demo 专利库（12 件真实专利） |
| `SERPAPI_API_KEY` | SerpApi Google Patents 适配器（PatentsView 未配置时启用） | — |
| `SERPAPI_BASE_URL` | 默认 `https://serpapi.com`（测试时可指向本地模拟服务） | — |
| `AI_TIMEOUT_*_MS` / `PATENT_API_TIMEOUT_MS` | 各外部调用的超时 | 60s / 180s / 15s |
| `DEMO_MODE=1` | 强制 Demo 模式 | — |
| `SCENE_CACHE_DIR` | AI 生成 3D 场景的文件缓存目录 | `.cache/scenes` |

### 常用脚本

```bash
npm run check            # typecheck + lint + 预置 3D 场景 Schema 校验
npm run validate:scenes  # 仅校验 src/lib/demo/scenes/* 是否符合 PatentSceneSpec
npm run build && npm start
```

---

## 系统架构

```mermaid
flowchart LR
  subgraph Browser["浏览器（Next.js App Router · React 19）"]
    H["/ 首页<br/>上传 · 粘贴 · 示例 · 4 步状态"]
    S["/search/[id]<br/>原图 + 标签 Chips + CPC · 结果列表"]
    P["/patent/[patentNumber]<br/>3D 工作台 + 详情 Tabs"]
    E["PatentSceneEngine<br/>(Three.js)"]
    P --> E
  end

  subgraph API["Route Handlers（Node）"]
    A1["POST /api/analyze"]
    A2["POST /api/search"]
    A3["GET /api/patent/:number"]
    A4["POST /api/compare"]
    A5["GET|POST /api/scene"]
    A6["GET /api/health"]
  end

  subgraph Core["服务层 src/lib/server"]
    SV["services.ts<br/>编排 + 降级策略"]
    AI["ai/json.ts + anthropic.ts / deepseek.ts<br/>流式调用 · Zod 校验 · 自修复 · 超时 · 回退"]
    PS["patents/*<br/>PatentSource 适配器"]
    C["cache.ts<br/>内存 LRU + 文件缓存 · 并发去重"]
    D["demo/*<br/>专利库 · 案例 · 预置 3D"]
  end

  H --> A1 --> SV
  H --> A2 --> SV
  S --> A2
  P --> A3 --> SV
  P --> A4 --> SV
  P --> A5 --> SV
  SV --> AI --> Claude[(Anthropic Claude)]
  AI --> DS[(DeepSeek)]
  SV --> PS --> PV[(PatentsView)]
  PS --> SA[(SerpApi)]
  SV --> C
  SV --> D
```

**数据流**：首页调用 `analyze`（Step 1–2）→ `search`（Step 3–4）→ 结果写入 `sessionStorage` 并跳转 `/search/[id]`；工作台按专利号读取详情、3D 场景（预置 → 缓存 → 按需 AI 生成）与结构对比。

**降级策略**（每个外部调用都有超时 + 有限重试 + 兜底）：

| 环节 | 正常路径 | 失败 / 未配置时 |
| --- | --- | --- |
| 视觉解析 | Claude / DeepSeek 视觉（Zod 校验，校验失败回传错误让模型自修复一轮） | 按补充描述匹配最接近的 Demo 案例解析 |
| 检索 | PatentsView（先 CPC 约束，结果不足再放宽；字段被拒时退回最小字段集）/ SerpApi | 内置 Demo 专利库 |
| 重排 | AI 结构相似度评分 | 关键词 + CPC 启发式评分 |
| 结构对比 | AI（带原图） | 预置对比（Demo 主专利）/ 启发式对比 |
| 3D 模型 | 预置 → 缓存 → AI 按 Schema 生成（Zod + 引用完整性校验，最多 2 轮自修复，同专利并发请求合并） | 按 CPC 选取「类别模板」，并显著标注「非专属」 |

AI 调用统一走 `callAIJSON()`（`ai/json.ts`）：按 `AI_PROVIDER` 选择 Provider，负责 Zod 校验、把校验错误回传给模型修复、整体超时；各 Provider 只负责一次补全：

- **Claude**（`ai/anthropic.ts`）：流式请求 + `finalMessage()`、自适应思考、`effort` 分级；服务端拒答回退（`fallbacks: "default"`）仅对 Opus / Sonnet / Fable 开启（Haiku 不支持该参数）；SDK 的类型化错误映射为超时 / 限流 / 鉴权 / 拒答等可读错误。
- **DeepSeek**（`ai/deepseek.ts`）：OpenAI 兼容 `/chat/completions`，流式 SSE、`response_format: json_object`、思考模式（`effort` 映射为 `reasoning_effort`：low / medium → low，high → high，max → max；`none` 关闭思考，用于连接测试）；主模型为纯文本模型（如 `deepseek-v4-pro`）时，含图片的请求自动改用 `DEEPSEEK_VISION_MODEL`（图片以 `image_url` data URL 传入）；401/402/429 等映射为可读错误。

---

## 目录结构

```
src/
├─ app/
│  ├─ page.tsx                     # 首页：上传/拖拽/粘贴、示例、4 步处理状态
│  ├─ search/[id]/page.tsx         # 检索结果：原图 + 可编辑关键词/CPC + 结果卡片
│  ├─ patent/[patentNumber]/page.tsx  # 工作台：3D 画布 + 结构对比/专利详情/零件清单
│  └─ api/{analyze,search,compare,scene,health,patent/[number]}/route.ts
├─ components/
│  ├─ SceneViewer.tsx              # 3D 画布 UI：时间轴/倍速/爆炸/透明/剖面/标注/箭头/视角
│  ├─ ProcessSteps.tsx  Header.tsx
├─ lib/
│  ├─ scene/schema.ts              # ★ PatentSceneSpec：TypeScript + Zod 定义与语义校验
│  ├─ three/engine.ts              # ★ 通用 Three.js 渲染引擎（无泄漏 dispose、ResizeObserver）
│  ├─ three/geometry.ts            # 参数化几何体构建
│  ├─ server/
│  │  ├─ services.ts               # 业务编排与降级
│  │  ├─ ai/{core,json,anthropic,deepseek,prompts,tasks}.ts
│  │  ├─ patents/{source,patentsview,serpapi}.ts
│  │  ├─ cache.ts  config.ts  http.ts  request.ts
│  ├─ demo/
│  │  ├─ patents.ts                # 12 件真实美国专利（元数据 + Claim 1 拆解）
│  │  ├─ cases.ts                  # 3 个示例案例：解析结果、排序、预置结构对比
│  │  └─ scenes/{headphone,boa,stand,generic}.ts  # 精细预置 3D 装配数据
│  ├─ client/{api,session,image}.ts
│  ├─ types.ts  patent-number.ts
public/demo/*.svg                  # 3 张示例图（示意线稿）
scripts/validate-scenes.ts
```

---

## PatentSceneSpec（3D 装配 JSON Schema）

完整定义见 [`src/lib/scene/schema.ts`](src/lib/scene/schema.ts)（Zod 为唯一事实来源，TS 类型由其推导）。要点：

- **单位**：mm / 度；Y 轴朝上；`position`/`rotation` 相对父零件。
- **`materials`**：`{ color, metalness, roughness, opacity, emissive?, label? }`，`label` 用于零件清单中的材料说明。
- **`parts[]`**：`id, name, nameZh, refNumeral(附图标记), role, material, parent?, geometry, position, rotation, scale?, explodeVector, label?`
  - `role`：`housing`（透明外壳开关作用对象）/ `fixed` / `moving` / `elastic` / `cable` / `fastener` / `context`（参考件，不计入包围盒）
  - `geometry.type`：`box`（可圆角）· `cylinder`（轴向 x/y/z）· `sphere`（可截球冠）· `torus`（可圆弧）· `tube`（样条扫掠：线缆/鞋带）· `curvedTube`（圆弧弯管或矩形截面弯带）· `cClip`（C 形卡扣）· `gear`（含棘轮）· `rack`（齿条）· `extrude`（任意多边形挤出，可带孔）
- **`animations[]`**：`translate`（mm）/ `rotate`（度，绕经过 `pivot` 的 `axis`）/ `flex`（沿轴向缩放：弹性外扩/压缩）/ `scale`；`start`/`end` 为 0–1 归一化时间；同一零件多条动画按声明顺序在父空间复合，可实现「解锁 → 滑动 → 锁定」等分段动作。
- **`arrows[]`**：`motion`（蓝）/ `force`（红），可 `attachTo` 某零件随动，可用 `visibleDuring` 只在某段时间显示。
- **`timeline`**：`duration`、`loop`、`steps[{t,label}]`（画布左上角显示当前步骤说明）。
- **`views`**（可选，缺省按包围球自动计算正面/侧面/顶部/等轴）与 **`section`**（剖切平面法向）。

`parseSceneSpec()` = Zod 结构校验 + 引用完整性校验（材质/父零件/动画目标/箭头挂载存在、无重复 id、父子无环）。LLM 输出与预置数据走同一套校验。

### 渲染引擎要点（`PatentSceneEngine`）

- 每个零件是一个 `matrixAutoUpdate=false` 的 Group，姿态 = 基础矩阵 ×（按序复合的动画矩阵）× 爆炸偏移，`flex` 用矩阵 `I + (s-1)·a·aᵀ` 实现沿任意轴的弹性缩放。
- `ResizeObserver` 响应式缩放、DPR 上限 2；CSS2D 标注；射线拾取区分「拖拽」与「点击」，透明外壳时优先拾取内部零件，剖面开启时忽略被剖掉部分。
- `dispose()` 取消 RAF、断开 ResizeObserver、移除事件监听、释放全部几何体/材质/环境贴图/渲染列表并 `forceContextLoss()`，React 组件卸载或切换模型时调用，避免 WebGL 上下文与显存泄漏。

---

## 内置 Demo 数据

| 示例 | 主专利（含精细预置 3D） | 其他检索结果（真实专利） |
| --- | --- | --- |
| 头戴耳机头梁调节机构 | **US 6,724,906 B2** Adjustable headphone — 齿条 + 弹簧卡销 + 释放按钮、空心球窝耳罩 | US 5,117,465 A · US 10,219,068 B2 · US 8,755,555 B2 |
| BOA 旋钮收线扣 | **US 5,934,599 A** Footwear lacing system — 导线件 + 鞋带 + 收紧机构 | US 7,950,112 B2 · US 8,381,362 B2 · US 8,713,820 B2 |
| 折叠机械支架 | **US 8,550,421 B2** Foldable supporting stand — 后腿延长段调角、弹性套筒阻尼 | US 9,151,439 B2 · US 11,256,291 B2 · US 9,549,479 B2 |

- 专利号、标题、权利人、发明人、申请/授权日、CPC、法律状态均按 Google Patents 公开页面核对（法律状态为其推定状态，非法律结论）。
- Claim 1 拆解为**要点转述**（非逐字原文），页面已注明，并提供 USPTO / Google Patents 原文直达链接。
- 支架模型的两种姿态按「前后腿均着地」几何求解（毂高 91.9 ↔ 112.8 mm，前腿倾角 40° ↔ 20°）；耳机模型为便于观察，将齿条简化布置在臂内侧直段（页面有说明）。
- 结构相似度分数与对比结论为演示用的预置内容。

## 已知限制

- Demo 模式下上传自定义图片不会真正识别，而是按「补充关注的结构特征」文字匹配最接近的示例。
- PatentsView API 的字段在版本间有调整，客户端做了容错与字段集回退；若接口再次变化，需对照 <https://search.patentsview.org/docs/> 调整 `src/lib/server/patents/patentsview.ts`。
- 检索会话保存在当前标签页的 `sessionStorage`；示例会话链接可在新标签页中自动重建，自定义上传的不行。
- 3D 模型为原理示意，**非官方 CAD，不构成法律意见**。

## 技术栈

Next.js 16（App Router, Route Handlers）· React 19 · TypeScript · Tailwind CSS 4 · Three.js · Zod 4 · `@anthropic-ai/sdk`
