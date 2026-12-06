import type { Comparison, ImageAnalysis } from "@/lib/types";

export interface DemoCase {
  id: "headphone" | "boa" | "stand";
  label: string;
  labelEn: string;
  image: string;
  focus: string;
  analysis: ImageAnalysis;
  /** 排序后的结果：专利号 + 相似度 + 匹配原因 */
  ranked: { number: string; similarity: number; reason: string }[];
  /** 预置的结构对比（按专利号） */
  comparisons: Record<string, Comparison>;
}

const RISK =
  "以上为基于公开文本与示意模型的技术比对，仅供研发参考，不构成法律意见；产品上市前请由专利律师进行 FTO（自由实施）分析。";

export const DEMO_CASES: DemoCase[] = [
  {
    id: "headphone",
    label: "头戴耳机头梁调节机构",
    labelEn: "Headphone headband slider",
    image: "/demo/headphone.svg",
    focus: "头梁滑块 + 齿条卡位锁定、释放按钮",
    analysis: {
      productName: "Over-ear headphone with adjustable headband",
      productNameZh: "头戴式耳机（可调头梁）",
      summaryZh:
        "图中为头戴式耳机，头梁内侧可见分段齿槽，头顶软带两端连接滑块。核心结构为「齿条 + 弹簧卡销」的分档锁定调节，以及耳罩相对头梁的多向摆动连接。",
      features: [
        { en: "headband with gear rack / detent notches", zh: "头梁内侧齿条（分档卡槽）" },
        { en: "sliding block carrying headstrap", zh: "承载头顶软带的滑块" },
        { en: "spring-loaded detent with release button", zh: "片簧加载卡销 + 释放按钮" },
        { en: "flexible headstrap", zh: "柔性头顶软带" },
        { en: "ball-and-socket earcup joint", zh: "耳罩球窝关节，多向摆动" },
      ],
      keywords: ["headphone", "headband", "gear rack", "detent", "sliding block", "release button", "headstrap", "ball and socket", "earpiece", "adjustable"],
      cpc: [
        { code: "H04R1/1066", desc: "耳机与头梁之间连接的结构细节" },
        { code: "H04R1/1008", desc: "头戴式（贴耳/包耳）耳机" },
        { code: "H04R5/0335", desc: "立体声耳机的头梁" },
      ],
      query: "headphone headband gear rack detent sliding block release button headstrap adjustable earpiece ball socket",
    },
    ranked: [
      { number: "US6724906B2", similarity: 94, reason: "齿条 + 弹簧卡销 + 释放按钮的头带滑块机构与图中结构高度一致" },
      { number: "US5117465A", similarity: 81, reason: "同为头带定位件在一排卡位凹坑中分档锁定" },
      { number: "US10219068B2", similarity: 76, reason: "滑轨 + 滚珠卡位的分档调节，另有悬浮头带" },
      { number: "US8755555B2", similarity: 68, reason: "耳罩沿调节臂滑动并由卡位机构锁定" },
    ],
    comparisons: {
      US6724906B2: {
        similarities: [
          { point: "齿条式分档锁定", detail: "用户产品头梁内侧的分段齿槽对应 Claim 1(a) 的「呈齿条排列的凹槽」。" },
          { point: "滑块承载头顶软带", detail: "软带两端连接滑块并沿头梁移动，对应 Claim 1(b)(c)。" },
          { point: "弹簧卡销 + 手动解锁", detail: "按键解锁后滑动、松手回弹锁定，对应 Claim 1(c) 的弹簧卡销与手动解锁装置（释放按钮 64）。" },
        ],
        differences: [
          { point: "耳罩连接方式", detail: "若用户产品耳罩采用 U 形叉臂 + 单轴转动，而非「空心球窝关节」，则不满足 Claim 1(e)。" },
          { point: "软带结构", detail: "若产品为整体式头梁、无独立柔性头带，则不满足 Claim 1(b)。" },
        ],
        designArounds: [
          { idea: "改用摩擦阻尼无级调节", rationale: "以摩擦片/阻尼套代替齿条 + 卡销，避开 Claim 1(a)(c) 的齿条与弹簧卡销要素。" },
          { idea: "耳罩采用单轴或双轴叉臂铰接", rationale: "不使用驱动杯体作为球头的空心球窝，避开 Claim 1(e)。" },
          { idea: "伸缩臂调节设于耳罩端", rationale: "调节在头梁臂伸缩处完成而非软带滑块，改变 Claim 1(c) 的滑块-软带关系。" },
        ],
        riskNote: "该专利 Google Patents 推定状态为「Expired – Fee Related」，失效专利一般可自由实施，但仍需律师确认。" + RISK,
      },
    },
  },
  {
    id: "boa",
    label: "BOA 旋钮收线扣",
    labelEn: "Reel / dial lacing closure",
    image: "/demo/boa.svg",
    focus: "旋钮棘轮收线、钢丝绳导向件、快速释放",
    analysis: {
      productName: "Dial-based reel lacing closure on a shoe",
      productNameZh: "鞋用旋钮式收线扣（卷轴系带）",
      summaryZh:
        "图中为运动鞋上的旋钮收线装置：细钢丝绳穿过鞋面两侧的导向件后汇入旋钮。旋转旋钮卷绳收紧，棘轮防止回松，拔起旋钮快速释放。",
      features: [
        { en: "rotary dial / knob", zh: "旋转旋钮" },
        { en: "spool winding the lace", zh: "卷绳线轴" },
        { en: "ratchet teeth and pawl (anti-reverse)", zh: "棘齿 + 棘爪单向锁止" },
        { en: "low-friction lace guides on medial/lateral sides", zh: "鞋面两侧低摩擦导线件" },
        { en: "steel cable lace", zh: "钢丝细绳" },
        { en: "quick release by pulling knob", zh: "拔起旋钮快速释放" },
      ],
      keywords: ["lacing system", "reel", "spool", "knob", "ratchet", "pawl", "lace guide", "footwear", "tightening mechanism", "release"],
      cpc: [
        { code: "A43C11/165", desc: "以线轴/卷轴旋转收紧鞋带的紧固件" },
        { code: "A43C1/00", desc: "鞋带紧固" },
        { code: "A43C11/16", desc: "以线、栓等固定的鞋用紧固件" },
      ],
      query: "footwear lacing system reel spool knob ratchet pawl lace guide tightening mechanism release cable",
    },
    ranked: [
      { number: "US5934599A", similarity: 92, reason: "导线件 + 鞋带 + 收紧机构回收鞋带拉近两侧，为该类旋钮系带的基础专利" },
      { number: "US7950112B2", similarity: 89, reason: "卷轴收线器（线轴、旋钮、棘爪-棘齿）结构与图中旋钮高度对应" },
      { number: "US8381362B2", similarity: 84, reason: "同族续案：旋钮驱动线轴 + 可解除防回转装置" },
      { number: "US8713820B2", similarity: 63, reason: "聚焦柔性织带导向件，与图中导线件局部对应" },
    ],
    comparisons: {
      US5934599A: {
        similarities: [
          { point: "两侧导线件 + 滑动鞋带", detail: "鞋面内外侧导向件 + 可滑动的钢丝绳，对应 Claim 1(a)(c)。" },
          { point: "收紧机构回收鞋带", detail: "旋钮卷绳把两侧导线件拉近，对应 Claim 1(d)。" },
          { point: "低摩擦张力均布", detail: "与说明书「低摩擦导向使张力均匀分布」的技术效果一致。" },
        ],
        differences: [
          { point: "导线件结构", detail: "Claim 1(b) 要求导线件具备纵向通道与两个横向导向面；若产品使用开放式挂钩/织带环，结构可能不同。" },
          { point: "收紧机构位置", detail: "本专利实施例多置于后跟，图中旋钮位于鞋舌/侧面，但 Claim 1 未限定位置。" },
        ],
        designArounds: [
          { idea: "导线件采用开放式织带环", rationale: "不形成「纵向通道 + 两个横向导向面」，可能避开 Claim 1(b)（需结合说明书解释）。" },
          { idea: "改为单侧固定、单侧收线的拉链式结构", rationale: "不再「将第一导线件拉向第二导线件」，改变 Claim 1(d) 的作用方式。" },
        ],
        riskNote: "该专利 Google Patents 推定状态为「Expired – Lifetime」；但同族后续专利（如 US7950112B2 等）及 Boa 的大量改进专利需逐一排查。" + RISK,
      },
    },
  },
  {
    id: "stand",
    label: "折叠机械支架",
    labelEn: "Foldable tablet stand",
    image: "/demo/stand.svg",
    focus: "后腿延长段调角、转轴弹性套筒阻尼、前腿左右张开",
    analysis: {
      productName: "Foldable desktop stand for tablet / phone",
      productNameZh: "可折叠平板/手机桌面支架",
      summaryZh:
        "图中为可折叠桌面支架：底座前侧两条可张开的托脚、后侧一条可折叠支撑腿，支撑腿中部还有可翻出的延长段，用于切换两档倾角；转轴处有阻尼。",
      features: [
        { en: "base body with front and rear pivots", zh: "带前/后枢轴的底座" },
        { en: "two foldable front legs spreading laterally", zh: "可左右张开的两条前托脚" },
        { en: "foldable rear leg with extension in receiving space", zh: "可折叠后腿，框架内藏延长段" },
        { en: "resilient sleeve gripping pivot shaft (friction damping)", zh: "弹性套筒抱紧转轴形成阻尼" },
        { en: "adjustable inclination angle", zh: "倾角可调" },
      ],
      keywords: ["foldable stand", "portable electronic device", "rear leg", "extension", "pivot shaft", "resilient sleeve", "friction", "inclination", "front legs", "base"],
      cpc: [
        { code: "F16M11/38", desc: "以折叠/枢转改变支腿长度的支架" },
        { code: "F16M11/24", desc: "可改变支腿高度/长度的支架" },
        { code: "F16M13/00", desc: "定位设备的其他支撑装置" },
      ],
      query: "foldable stand portable electronic device rear leg extension pivot shaft resilient sleeve friction inclination front legs",
    },
    ranked: [
      { number: "US8550421B2", similarity: 93, reason: "底座 + 可张开前腿 + 带延长段后腿 + 弹性套筒阻尼，结构几乎一一对应" },
      { number: "US9151439B2", similarity: 79, reason: "主框架 + 背板分档铰链 + 底部托板的折叠支架" },
      { number: "US11256291B2", similarity: 66, reason: "夹持座 + 摩擦阻尼支脚，通过翻折支脚调角" },
      { number: "US9549479B2", similarity: 61, reason: "以摩擦铰链实现支撑脚任意角度悬停" },
    ],
    comparisons: {
      US8550421B2: {
        similarities: [
          { point: "底座 + 两条可张开前腿", detail: "对应 Claim 1(a)(b)。" },
          { point: "后腿 + 可翻折延长段调角", detail: "后腿框架内容纳延长段，翻出/收起切换倾角，对应 Claim 1(c)(d)(e)(f)。" },
          { point: "弹性套筒阻尼转轴", detail: "转轴外包弹性套筒提供摩擦阻尼，对应 Claim 1(g)(h)。" },
        ],
        differences: [
          { point: "前腿运动方式", detail: "若产品前托为整体托板而非两条可左右张开的腿，则不满足 Claim 1(b)。" },
          { point: "调角方式", detail: "若产品采用齿状分档或连续摩擦铰链调角而非延长段，则不满足 Claim 1(d)(e)。" },
        ],
        designArounds: [
          { idea: "改用伸缩式后腿", rationale: "以伸缩杆替代「可折叠延长段 + 容纳空间」，避开 Claim 1(d)(f)。" },
          { idea: "阻尼改为碟簧/波形垫圈轴向压紧", rationale: "不使用「抱紧转轴的弹性套筒」，避开 Claim 1(h)。" },
          { idea: "前托采用一体式 U 形托架", rationale: "无两条可张开前腿，避开 Claim 1(b)。" },
        ],
        riskNote: "该专利 Google Patents 推定已于 2017 年因未缴年费失效。" + RISK,
      },
    },
  },
];

export const findDemoCase = (id: string) => DEMO_CASES.find((c) => c.id === id);

/** 根据文字/关键词猜测最接近的 Demo 案例（无 AI 时的降级路径） */
export function guessDemoCase(text: string): DemoCase {
  const t = text.toLowerCase();
  const score = (c: DemoCase) =>
    [...c.analysis.keywords, c.label, c.focus, c.labelEn].reduce(
      (s, k) => s + (t.includes(k.toLowerCase()) ? 1 : 0),
      0,
    ) +
    (/耳机|头梁|headphone|headband|耳罩/.test(text) && c.id === "headphone" ? 3 : 0) +
    (/鞋|旋钮|拉线|收线|boa|lace|reel|knob/i.test(text) && c.id === "boa" ? 3 : 0) +
    (/支架|折叠|stand|铰链|平板|tablet/i.test(text) && c.id === "stand" ? 3 : 0);
  return [...DEMO_CASES].sort((a, b) => score(b) - score(a))[0];
}
