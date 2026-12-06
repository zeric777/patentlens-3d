import type { AnimationSpec, ArrowSpec, PartSpecInput, PatentSceneSpecInput } from "@/lib/scene/schema";

/**
 * US 6,724,906 B2 —— Adjustable headphone
 * 演示：齿条 + 弹簧卡销分档锁定、释放按钮解锁、滑块带动头顶软带升降、
 *       头梁弹性外扩、耳罩空心球窝关节多向摆动。
 * 坐标：头梁圆心在原点，XY 平面为正视面，Y 朝上，单位 mm。
 */
type Anim = Omit<AnimationSpec, "easing" | "yoyo" | "axis"> & Partial<Pick<AnimationSpec, "easing" | "yoyo" | "axis">>;

const R_ARM_X = 82; // 臂中心 X
const BLOCK_Y = 10;
const CUP_Y = -48;

function side(sign: 1 | -1) {
  const s = sign === 1 ? "r" : "l";
  const zh = sign === 1 ? "右" : "左";
  const inward: [number, number, number] = [-sign, 0, 0];
  const parts: PartSpecInput[] = [
    {
      id: `arm_${s}`,
      name: `Arm (${s.toUpperCase()})`,
      nameZh: `头梁臂（${zh}）`,
      refNumeral: "50",
      role: "fixed",
      description: "头梁组件两端的刚性臂，内侧承载齿条，下端形成球窝。",
      material: "shell",
      parent: "headband",
      geometry: { type: "box", size: [8, 66, 24], radius: 2 },
      position: [sign * R_ARM_X, -3, 0],
      explodeVector: [sign * 30, 0, 0],
    },
    {
      id: `rack_${s}`,
      name: `Gear rack 31 (${s.toUpperCase()})`,
      nameZh: `齿条（${zh}）`,
      refNumeral: "31",
      role: "fixed",
      description: "头梁组件内表面的一排凹槽（齿条），为卡销提供分档锁定位置。",
      material: "steel",
      parent: `arm_${s}`,
      geometry: { type: "rack", length: 54, teeth: 11, height: 4, width: 14, toothDepth: 1.8 },
      position: [-sign * 6, 4, 0],
      rotation: [0, 0, sign * 90],
      explodeVector: [-sign * 14, 0, 0],
      label: { text: "齿条 31", offset: [0, 0, 12] },
    },
    {
      id: `block_${s}`,
      name: `Sliding block 60 (${s.toUpperCase()})`,
      nameZh: `滑块（${zh}）`,
      refNumeral: "60",
      role: "housing",
      description: "固定头顶软带端部，沿齿条上下滑动；由前后壳 61/62 组成（开启「透明外壳」可见内部片簧与卡销）。",
      material: "block",
      parent: `arm_${s}`,
      geometry: { type: "box", size: [10, 14, 22], radius: 2 },
      position: [-sign * 15, BLOCK_Y + 3, 0],
      explodeVector: [-sign * 26, 0, 0],
      label: { text: "滑块 60", offset: [-sign * 4, 10, 0] },
    },
    {
      id: `detent_${s}`,
      name: `Detent 66 (${s.toUpperCase()})`,
      nameZh: `卡销（${zh}）`,
      refNumeral: "66",
      role: "moving",
      description: "片簧压向齿条的楔形卡销，落入齿间即锁定滑块高度。",
      material: "steel",
      parent: `block_${s}`,
      geometry: {
        type: "extrude",
        shape: [
          [0, -2.5],
          [sign * 4.2, 0],
          [0, 2.5],
        ],
        depth: 8,
      },
      position: [sign * 5, 0, 0],
      explodeVector: [sign * 10, 0, 6],
      label: { text: "卡销 66", offset: [sign * 3, -5, 8] },
    },
    {
      id: `spring_${s}`,
      name: `Flat spring 63 (${s.toUpperCase()})`,
      nameZh: `片簧（${zh}）`,
      refNumeral: "63",
      role: "elastic",
      description: "把卡销持续压向齿条；按下按钮时被压缩。",
      material: "spring",
      parent: `block_${s}`,
      geometry: { type: "box", size: [4, 1.2, 12] },
      position: [sign * 1, 4.5, 0],
      explodeVector: [0, 8, 8],
    },
    {
      id: `button_${s}`,
      name: `Release button 64 (${s.toUpperCase()})`,
      nameZh: `释放按钮（${zh}）`,
      refNumeral: "64",
      role: "moving",
      description: "权利要求中的「手动解锁装置」：按下后卡销脱离齿条。",
      material: "accent",
      parent: `block_${s}`,
      geometry: { type: "cylinder", radiusTop: 4, radiusBottom: 4, height: 5, axis: "x" },
      position: [-sign * 7.5, 0, 0],
      explodeVector: [-sign * 12, 0, 0],
      label: { text: "释放按钮 64", offset: [-sign * 6, -7, 0] },
    },
    {
      id: `socket_${s}`,
      name: `Mating socket (${s.toUpperCase()})`,
      nameZh: `球窝（${zh}）`,
      role: "housing",
      description: "臂下端的内球面，与驱动杯体构成空心球窝关节。",
      material: "shell",
      parent: `arm_${s}`,
      geometry: { type: "sphere", radius: 23, thetaLength: 72 },
      position: [sign * 2, CUP_Y + 3, 0],
      rotation: [0, 0, -sign * 90],
      explodeVector: [sign * 18, 0, 0],
    },
    {
      id: `cup_${s}`,
      name: `Spherical driver cup 71 (${s.toUpperCase()})`,
      nameZh: `球形驱动杯（${zh}）`,
      refNumeral: "71",
      role: "moving",
      description: "作为「球头」嵌入球窝，可各向摆动以贴合耳廓。",
      material: "cup",
      parent: `arm_${s}`,
      geometry: { type: "sphere", radius: 20 },
      position: [sign * 2, CUP_Y + 3, 0],
      explodeVector: [0, -26, 0],
      label: { text: "球窝关节", offset: [sign * 10, -24, 0] },
    },
    {
      id: `driver_${s}`,
      name: `Driver unit 80 (${s.toUpperCase()})`,
      nameZh: `发声单元（${zh}）`,
      refNumeral: "80",
      role: "fixed",
      material: "steel",
      parent: `cup_${s}`,
      geometry: { type: "cylinder", radiusTop: 15, radiusBottom: 15, height: 3, axis: "x" },
      position: [-sign * 12, 0, 0],
      explodeVector: [-sign * 14, 0, 0],
    },
    {
      id: `pad_${s}`,
      name: `Ear pad (${s.toUpperCase()})`,
      nameZh: `耳垫（${zh}）`,
      role: "elastic",
      material: "pad",
      parent: `cup_${s}`,
      geometry: { type: "torus", radius: 17, tube: 6 },
      position: [-sign * 19, 0, 0],
      rotation: [0, 90, 0],
      explodeVector: [-sign * 26, 0, 0],
    },
  ];

  const anims: Anim[] = [
    // 第一次解锁 → 下滑 → 锁定
    { id: `btn_press1_${s}`, target: `button_${s}`, type: "translate", axis: inward, from: 0, to: -2.5, start: 0, end: 0.07 },
    { id: `det_out1_${s}`, target: `detent_${s}`, type: "translate", axis: inward, from: 0, to: 2.6, start: 0, end: 0.07 },
    { id: `spr_c1_${s}`, target: `spring_${s}`, type: "flex", axis: [1, 0, 0], from: 1, to: 0.55, start: 0, end: 0.07 },
    { id: `slide_dn_${s}`, target: `block_${s}`, type: "translate", axis: [0, 1, 0], from: 0, to: -15, start: 0.09, end: 0.27 },
    { id: `btn_rel1_${s}`, target: `button_${s}`, type: "translate", axis: inward, from: 0, to: 2.5, start: 0.29, end: 0.35, easing: "spring" },
    { id: `det_in1_${s}`, target: `detent_${s}`, type: "translate", axis: inward, from: 0, to: -2.6, start: 0.29, end: 0.35, easing: "spring" },
    { id: `spr_r1_${s}`, target: `spring_${s}`, type: "flex", axis: [1, 0, 0], from: 1, to: 1 / 0.55, start: 0.29, end: 0.35 },
    // 佩戴：头梁臂弹性外扩 + 耳罩球窝摆动
    { id: `spread_${s}`, target: `arm_${s}`, type: "rotate", axis: [0, 0, 1], pivot: [sign * R_ARM_X, 30, 0], from: 0, to: sign * 5, start: 0.38, end: 0.64, yoyo: true },
    { id: `swingz_${s}`, target: `cup_${s}`, type: "rotate", axis: [0, 0, 1], from: 0, to: sign * 12, start: 0.4, end: 0.66, yoyo: true },
    { id: `swingy_${s}`, target: `cup_${s}`, type: "rotate", axis: [0, 1, 0], from: 0, to: 16, start: 0.44, end: 0.66, yoyo: true },
    // 第二次解锁 → 上滑复位 → 锁定
    { id: `btn_press2_${s}`, target: `button_${s}`, type: "translate", axis: inward, from: 0, to: -2.5, start: 0.68, end: 0.74 },
    { id: `det_out2_${s}`, target: `detent_${s}`, type: "translate", axis: inward, from: 0, to: 2.6, start: 0.68, end: 0.74 },
    { id: `spr_c2_${s}`, target: `spring_${s}`, type: "flex", axis: [1, 0, 0], from: 1, to: 0.55, start: 0.68, end: 0.74 },
    { id: `slide_up_${s}`, target: `block_${s}`, type: "translate", axis: [0, 1, 0], from: 0, to: 15, start: 0.76, end: 0.92 },
    { id: `btn_rel2_${s}`, target: `button_${s}`, type: "translate", axis: inward, from: 0, to: 2.5, start: 0.93, end: 0.99, easing: "spring" },
    { id: `det_in2_${s}`, target: `detent_${s}`, type: "translate", axis: inward, from: 0, to: -2.6, start: 0.93, end: 0.99, easing: "spring" },
    { id: `spr_r2_${s}`, target: `spring_${s}`, type: "flex", axis: [1, 0, 0], from: 1, to: 1 / 0.55, start: 0.93, end: 0.99 },
  ];

  const arrows: ArrowSpec[] = [
    { id: `f_press1_${s}`, kind: "force", origin: [-sign * 22, 0, 0], direction: [sign, 0, 0], length: 9, label: "按压", attachTo: `block_${s}`, visibleDuring: [0, 0.08] },
    { id: `f_press2_${s}`, kind: "force", origin: [-sign * 22, 0, 0], direction: [sign, 0, 0], length: 9, label: "按压", attachTo: `block_${s}`, visibleDuring: [0.68, 0.75] },
    { id: `m_down_${s}`, kind: "motion", origin: [-sign * 15, BLOCK_Y + 3 + 14, 16], direction: [0, -1, 0], length: 18, label: sign === 1 ? "滑块下移" : undefined, attachTo: `arm_${s}`, visibleDuring: [0.09, 0.27] },
    { id: `m_up_${s}`, kind: "motion", origin: [-sign * 15, BLOCK_Y + 3 - 30, 16], direction: [0, 1, 0], length: 18, label: sign === 1 ? "滑块上移" : undefined, attachTo: `arm_${s}`, visibleDuring: [0.76, 0.92] },
    { id: `m_spread_${s}`, kind: "motion", origin: [sign * 110, CUP_Y, 0], direction: [sign, 0, 0], length: 16, label: sign === 1 ? "弹性外扩" : undefined, visibleDuring: [0.38, 0.62] },
  ];
  return { parts, anims, arrows };
}

const R = side(1);
const L = side(-1);

export const headphoneScene: PatentSceneSpecInput = {
  version: "1.0",
  meta: {
    patentNumber: "US6724906B2",
    title: "Adjustable headphone — headband rack & detent + ball-and-socket earpiece",
    summaryZh:
      "按下释放按钮 → 片簧压缩、卡销退出齿条 → 滑块带头顶软带滑动 → 松手卡销回弹锁定；佩戴时头梁弹性外扩，耳罩经空心球窝各向摆动。",
    units: "mm",
    generatedBy: "preset",
    notes: "齿条在专利中位于头梁组件内表面，本模型将其简化布置在两侧臂的内侧直段上以便观察。",
  },
  environment: { background: "#eef1f4", grid: true },
  camera: { position: [185, 85, 285], target: [0, 0, 0], fov: 40 },
  materials: {
    shell: { color: "#2b3036", metalness: 0.2, roughness: 0.55, opacity: 1, label: "PC/ABS 注塑" },
    steel: { color: "#b9c2cc", metalness: 0.9, roughness: 0.28, opacity: 1, label: "不锈钢 SUS301" },
    spring: { color: "#d4a72c", metalness: 0.85, roughness: 0.3, opacity: 1, label: "弹簧钢 65Mn" },
    block: { color: "#4b6584", metalness: 0.3, roughness: 0.45, opacity: 1, label: "POM（自润滑）" },
    accent: { color: "#e8590c", metalness: 0.1, roughness: 0.5, opacity: 1, label: "PC 按键" },
    strap: { color: "#7c8794", metalness: 0, roughness: 0.9, opacity: 1, label: "TPU/织物" },
    cup: { color: "#3d4752", metalness: 0.35, roughness: 0.4, opacity: 1, label: "ABS 杯体" },
    pad: { color: "#1c1f23", metalness: 0, roughness: 0.95, opacity: 1, label: "蛋白皮 + 记忆棉" },
  },
  parts: [
    {
      id: "headband",
      name: "Headband 30",
      nameZh: "头梁",
      refNumeral: "30",
      role: "fixed",
      description: "刚性且有弹性的头梁主体，与两侧臂组成头梁组件 20。",
      material: "shell",
      geometry: { type: "curvedTube", bendRadius: 85, width: 30, thickness: 6, startAngle: 15, endAngle: 165 },
      position: [0, 0, 0],
      explodeVector: [0, 40, 0],
      label: { text: "头梁组件 20", offset: [0, 96, 0] },
    },
    ...R.parts,
    ...L.parts,
    {
      id: "headstrap",
      name: "Headstrap 40",
      nameZh: "头顶软带",
      refNumeral: "40",
      role: "elastic",
      description: "贴合头顶的柔性软带，两端锚固在滑块上随之升降。",
      material: "strap",
      geometry: { type: "curvedTube", bendRadius: 64, width: 24, thickness: 3, startAngle: 13, endAngle: 167 },
      position: [0, -5, 0],
      explodeVector: [0, -30, 0],
      label: { text: "头顶软带 40", offset: [0, 50, 14] },
    },
  ],
  animations: [
    ...R.anims,
    ...L.anims,
    { id: "strap_dn", target: "headstrap", type: "translate", axis: [0, 1, 0], from: 0, to: -15, start: 0.09, end: 0.27 },
    { id: "strap_up", target: "headstrap", type: "translate", axis: [0, 1, 0], from: 0, to: 15, start: 0.76, end: 0.92 },
  ],
  arrows: [...R.arrows, ...L.arrows],
  timeline: {
    duration: 12,
    loop: true,
    steps: [
      { t: 0, label: "① 按下释放按钮 64：片簧 63 压缩，卡销 66 退出齿条" },
      { t: 0.09, label: "② 滑块 60 带动头顶软带 40 沿齿条 31 下移" },
      { t: 0.29, label: "③ 松开按钮：卡销回弹落入齿间，高度锁定" },
      { t: 0.38, label: "④ 佩戴：头梁弹性外扩，耳罩经空心球窝关节各向摆动" },
      { t: 0.68, label: "⑤ 再次解锁，滑块上移复位并锁定" },
    ],
  },
  section: { normal: [0, 0, -1], offset: 0 },
};
