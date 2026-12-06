import type { PartSpecInput, PatentSceneSpecInput } from "@/lib/scene/schema";

/**
 * US 8,550,421 B2 —— Foldable supporting stand for a portable electronic device
 * 画架式三脚结构：底座（枢轴毂）在上，两条前腿托住设备，后腿在后支撑。
 * 演示：前腿左右张开 → 后腿延长段从容纳空间翻出 → 后腿有效长度增加，设备倾角变陡 → 收回。
 * 几何关系按两种状态均「着地」求解：
 *   状态 A（延长段收起）：毂高 91.9，前腿倾角 40°，后腿 23.2°，后腿有效长 100
 *   状态 B（延长段翻出）：毂高 112.8，前腿倾角 20°，后腿 37.4°，后腿有效长 142
 */
const HUB_Y = 91.9;
const D_HUB = 20.9;
const D_FRONT = 20; // 前腿倾角变化（度）
const D_REAR = 14.2; // 后腿倾角变化（度）
const SPREAD = 10; // 前腿外张角
const SPREAD_AXIS: [number, number, number] = [0, 0.643, 0.766]; // 状态 A 前腿平面法向（毂坐标系）

function frontLeg(sign: 1 | -1): PartSpecInput[] {
  const s = sign === 1 ? "r" : "l";
  const zh = sign === 1 ? "右" : "左";
  return [
    {
      id: `front_${s}`,
      name: `Front leg 3 (${s.toUpperCase()})`,
      nameZh: `前腿（${zh}）`,
      refNumeral: "3",
      role: "moving",
      description: "托持设备背面的前腿，可与另一前腿相向折叠或向外张开。",
      material: "alu",
      parent: "base",
      geometry: { type: "extrude", shape: [[-3, 0], [3, 0], [3, -120], [-3, -120]], depth: 5, bevel: 0.6 },
      position: [sign * 14, 0, 6],
      rotation: [-40, 0, 0],
      explodeVector: [sign * 30, 0, 20],
      label: sign === 1 ? { text: "前腿 3", offset: [8, -60, 0] } : undefined,
    },
    {
      id: `stopper_${s}`,
      name: `Stopper 33 (${s.toUpperCase()})`,
      nameZh: `托爪（${zh}）`,
      refNumeral: "33",
      role: "fixed",
      description: "前腿下端的托爪，承托设备下缘。",
      material: "alu",
      parent: `front_${s}`,
      geometry: { type: "box", size: [10, 4, 10], radius: 1 },
      position: [0, -117, 5],
      explodeVector: [0, -8, 8],
      label: sign === 1 ? { text: "托爪 33", offset: [6, -4, 4] } : undefined,
    },
    {
      id: `pad_${s}`,
      name: `Anti-slip pad 335 (${s.toUpperCase()})`,
      nameZh: `防滑垫（${zh}）`,
      refNumeral: "335",
      role: "elastic",
      material: "rubber",
      parent: `stopper_${s}`,
      geometry: { type: "box", size: [10, 1, 10], radius: 0.4 },
      position: [0, 2.5, 0],
      explodeVector: [0, 6, 0],
    },
    {
      id: `sleeve2_${s}`,
      name: `Resilient second sleeve 322 (${s.toUpperCase()})`,
      nameZh: `第二弹性套筒（${zh}）`,
      refNumeral: "322",
      role: "elastic",
      description: "包覆第二转轴的弹性套筒，为前腿提供转动阻尼。",
      material: "rubber",
      parent: "base",
      geometry: { type: "cylinder", radiusTop: 3.6, radiusBottom: 3.6, height: 7, axis: "x" },
      position: [sign * 14, 0, 6],
      explodeVector: [sign * 12, 10, 0],
    },
  ];
}

const legAnims = (sign: 1 | -1) => {
  const s = sign === 1 ? "r" : "l";
  const pivot: [number, number, number] = [sign * 14, 0, 6];
  return [
    { id: `spread_${s}`, target: `front_${s}`, type: "rotate" as const, axis: SPREAD_AXIS, pivot, from: 0, to: sign * SPREAD, start: 0, end: 0.12 },
    { id: `unspread_${s}`, target: `front_${s}`, type: "rotate" as const, axis: SPREAD_AXIS, pivot, from: 0, to: -sign * SPREAD, start: 0.88, end: 1 },
    { id: `lean_b_${s}`, target: `front_${s}`, type: "rotate" as const, axis: [1, 0, 0] as [number, number, number], pivot, from: 0, to: D_FRONT, start: 0.2, end: 0.45 },
    { id: `lean_a_${s}`, target: `front_${s}`, type: "rotate" as const, axis: [1, 0, 0] as [number, number, number], pivot, from: 0, to: -D_FRONT, start: 0.58, end: 0.83 },
  ];
};

export const standScene: PatentSceneSpecInput = {
  version: "1.0",
  meta: {
    patentNumber: "US8550421B2",
    title: "Foldable supporting stand — rear leg extension in receiving space, resilient-sleeve pivot damping",
    summaryZh:
      "两条前腿可左右张开托住平板；后腿框架内藏延长段，翻出后后腿变长、设备倾角变陡；各转轴由弹性套筒抱紧形成阻尼，可在任意位置停住。",
    units: "mm",
    generatedBy: "preset",
    notes: "两种状态的毂高与腿角按「前后腿均着地」几何求解；平板为环境参考件。",
  },
  environment: { background: "#eef1f4", grid: true },
  camera: { position: [230, 135, -210], target: [0, 55, 10], fov: 40 },
  views: { iso: { position: [230, 135, -210], target: [0, 55, 10] } },
  materials: {
    alu: { color: "#c3cad2", metalness: 0.85, roughness: 0.32, opacity: 1, label: "6063 铝合金阳极氧化" },
    hub: { color: "#39424d", metalness: 0.3, roughness: 0.45, opacity: 1, label: "锌合金压铸" },
    frame: { color: "#9aa5b1", metalness: 0.8, roughness: 0.35, opacity: 1, label: "铝合金框架" },
    ext: { color: "#e8590c", metalness: 0.3, roughness: 0.45, opacity: 1, label: "铝合金（橙色阳极）" },
    steel: { color: "#d9dee4", metalness: 0.95, roughness: 0.2, opacity: 1, label: "SUS304 转轴" },
    rubber: { color: "#1f2328", metalness: 0, roughness: 0.95, opacity: 1, label: "TPE / 硅胶" },
    device: { color: "#20262e", metalness: 0.4, roughness: 0.2, opacity: 0.45, label: "平板（参考）" },
  },
  parts: [
    {
      id: "base",
      name: "Base body 2",
      nameZh: "底座（枢轴毂）",
      refNumeral: "2",
      role: "housing",
      description: "具有前侧与后侧的底座，前后腿分别枢接其上；开启「透明外壳」可见转轴与弹性套筒。",
      material: "hub",
      geometry: { type: "box", size: [48, 14, 24], radius: 3 },
      position: [0, HUB_Y, 0],
      explodeVector: [0, 34, 0],
      label: { text: "底座 2", offset: [0, 12, 0] },
    },
    {
      id: "shaft2",
      name: "Second pivot shaft 321",
      nameZh: "第二转轴（前）",
      refNumeral: "321",
      role: "fastener",
      material: "steel",
      parent: "base",
      geometry: { type: "cylinder", radiusTop: 1.8, radiusBottom: 1.8, height: 42, axis: "x" },
      position: [0, 0, 6],
      explodeVector: [0, 14, 10],
    },
    {
      id: "shaft1",
      name: "First pivot shaft 421",
      nameZh: "第一转轴（后）",
      refNumeral: "421",
      role: "fastener",
      description: "伸入底座与后腿枢转部的转轴，使二者同步转动。",
      material: "steel",
      parent: "base",
      geometry: { type: "cylinder", radiusTop: 2.2, radiusBottom: 2.2, height: 42, axis: "x" },
      position: [0, 0, -6],
      explodeVector: [0, 14, -10],
      label: { text: "第一转轴 421", offset: [-26, 4, 0] },
    },
    {
      id: "sleeve1_r",
      name: "Resilient first sleeve 422 (R)",
      nameZh: "第一弹性套筒（右）",
      refNumeral: "422",
      role: "elastic",
      description: "不可转动地嵌在底座内，抱紧第一转轴——无外力时阻止转动（阻尼定位）。",
      material: "rubber",
      parent: "base",
      geometry: { type: "cylinder", radiusTop: 4, radiusBottom: 4, height: 8, axis: "x" },
      position: [17, 0, -6],
      explodeVector: [14, 10, -8],
      label: { text: "弹性套筒 422", offset: [8, 6, -4] },
    },
    {
      id: "sleeve1_l",
      name: "Resilient first sleeve 422 (L)",
      nameZh: "第一弹性套筒（左）",
      refNumeral: "422",
      role: "elastic",
      material: "rubber",
      parent: "base",
      geometry: { type: "cylinder", radiusTop: 4, radiusBottom: 4, height: 8, axis: "x" },
      position: [-17, 0, -6],
      explodeVector: [-14, 10, -8],
    },
    ...frontLeg(1),
    ...frontLeg(-1),
    {
      id: "rear_frame",
      name: "Rear leg body 41 (frame 412)",
      nameZh: "后腿本体（框架）",
      refNumeral: "41",
      role: "moving",
      description: "后腿本体：框架 412 围出容纳空间 411，顶部枢转部 413 与底座枢接。",
      material: "frame",
      parent: "base",
      geometry: {
        type: "extrude",
        shape: [[-12, 0], [12, 0], [12, -100], [-12, -100]],
        holes: [[[-8, -6], [-8, -94], [8, -94], [8, -6]]],
        depth: 6,
        bevel: 0.5,
      },
      position: [0, 0, -6],
      rotation: [23.2, 0, 0],
      explodeVector: [0, 0, -36],
      label: { text: "后腿 41 / 容纳空间 411", offset: [16, -50, 0] },
    },
    {
      id: "rear_ext",
      name: "Rear leg extension 43",
      nameZh: "后腿延长段",
      refNumeral: "43",
      role: "moving",
      description: "与后腿本体折叠连接；收入容纳空间或翻出，从而改变设备倾角。",
      material: "ext",
      parent: "rear_frame",
      geometry: { type: "extrude", shape: [[-6, 0], [6, 0], [6, 44], [-6, 44]], depth: 4, bevel: 0.4 },
      position: [0, -98, 0],
      explodeVector: [0, 0, -18],
      label: { text: "延长段 43", offset: [10, 20, 0] },
    },
    {
      id: "ext_pin",
      name: "Rear leg pivot shaft 44",
      nameZh: "延长段铰轴",
      refNumeral: "44",
      role: "fastener",
      material: "steel",
      parent: "rear_frame",
      geometry: { type: "cylinder", radiusTop: 1.6, radiusBottom: 1.6, height: 26, axis: "x" },
      position: [0, -98, 0],
      explodeVector: [0, 0, -10],
    },
    {
      id: "tablet",
      name: "Portable electronic device 1",
      nameZh: "平板设备（参考）",
      refNumeral: "1",
      role: "context",
      material: "device",
      parent: "base",
      geometry: { type: "box", size: [200, 140, 7], radius: 5 },
      position: [0, -30.6, 39.5],
      rotation: [-40, 0, 0],
      explodeVector: [0, 0, 60],
    },
  ],
  animations: [
    ...legAnims(1),
    ...legAnims(-1),
    // 状态 A → B
    { id: "ext_unfold", target: "rear_ext", type: "rotate", axis: [1, 0, 0], from: 0, to: -180, start: 0.2, end: 0.45 },
    { id: "rear_b", target: "rear_frame", type: "rotate", axis: [1, 0, 0], from: 0, to: D_REAR, start: 0.2, end: 0.45 },
    { id: "hub_up", target: "base", type: "translate", axis: [0, 1, 0], from: 0, to: D_HUB, start: 0.2, end: 0.45 },
    { id: "tab_b", target: "tablet", type: "rotate", axis: [1, 0, 0], pivot: [0, 0, 6], from: 0, to: D_FRONT, start: 0.2, end: 0.45 },
    // 状态 B → A
    { id: "ext_fold", target: "rear_ext", type: "rotate", axis: [1, 0, 0], from: 0, to: 180, start: 0.58, end: 0.83 },
    { id: "rear_a", target: "rear_frame", type: "rotate", axis: [1, 0, 0], from: 0, to: -D_REAR, start: 0.58, end: 0.83 },
    { id: "hub_down", target: "base", type: "translate", axis: [0, 1, 0], from: 0, to: -D_HUB, start: 0.58, end: 0.83 },
    { id: "tab_a", target: "tablet", type: "rotate", axis: [1, 0, 0], pivot: [0, 0, 6], from: 0, to: -D_FRONT, start: 0.58, end: 0.83 },
  ],
  arrows: [
    { id: "m_spread", kind: "motion", origin: [52, 20, 78], direction: [1, 0, 0], length: 16, label: "前腿向外张开", visibleDuring: [0, 0.13] },
    { id: "m_unspread", kind: "motion", origin: [68, 20, 78], direction: [-1, 0, 0], length: 16, label: "前腿收拢", visibleDuring: [0.87, 1] },
    { id: "m_unfold", kind: "motion", origin: [0, -104, -12], direction: [0, -1, 0], length: 16, label: "延长段翻出", attachTo: "rear_frame", visibleDuring: [0.2, 0.45] },
    { id: "m_fold", kind: "motion", origin: [0, -150, -12], direction: [0, 1, 0], length: 16, label: "延长段收回", attachTo: "rear_frame", visibleDuring: [0.58, 0.83] },
    { id: "m_raise", kind: "motion", origin: [34, 6, 0], direction: [0, 1, 0], length: 14, label: "倾角变陡", attachTo: "base", visibleDuring: [0.2, 0.45] },
    { id: "f_damp", kind: "force", origin: [-44, 0, -6], direction: [1, 0, 0], length: 12, label: "套筒抱紧 = 阻尼", attachTo: "base" },
    { id: "f_weight", kind: "force", origin: [70, 80, 50], direction: [0, -1, 0], length: 22, label: "设备重量" },
  ],
  timeline: {
    duration: 12,
    loop: true,
    steps: [
      { t: 0, label: "① 两条前腿 3 向外张开，适配设备宽度" },
      { t: 0.2, label: "② 后腿延长段 43 从容纳空间 411 翻出，后腿有效长度增加" },
      { t: 0.45, label: "③ 设备倾角由 40° 变为 20°（更陡）；弹性套筒抱紧转轴保持姿态" },
      { t: 0.58, label: "④ 延长段收回，倾角恢复" },
      { t: 0.88, label: "⑤ 前腿收拢，便于折叠收纳" },
    ],
  },
  section: { normal: [-1, 0, 0], offset: 0 },
};
