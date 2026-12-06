import type { PatentRecord } from "@/lib/types";
import { canonicalNumber, displayNumber, parsePatentNumber, patentLinks } from "@/lib/patent-number";

/**
 * 内置 Demo 专利库 —— 均为真实美国专利。
 * 元数据核对来源：Google Patents 公开页面（2026-12 核对）。
 * 法律状态为 Google Patents 推定状态，并非法律结论。
 * Claim 1 要素为英文要点转述（非逐字原文），原文请以 USPTO / Google Patents 为准。
 */
type Seed = Omit<PatentRecord, "number" | "displayNumber" | "links" | "source"> & { id: string };

function make(seed: Seed): PatentRecord {
  const p = parsePatentNumber(seed.id)!;
  const { id: _id, ...rest } = seed;
  void _id;
  return {
    ...rest,
    number: canonicalNumber(p),
    displayNumber: displayNumber(p),
    links: patentLinks(p),
    source: "demo",
    claim1Note:
      rest.claim1Note ?? "以下为 Claim 1 要素的要点转述，便于理解；法律解释请以 USPTO 公告原文为准。",
  };
}

const seeds: Seed[] = [
  /* ---------------- Demo A：头戴耳机头梁调节 ---------------- */
  {
    id: "US6724906B2",
    title: "Adjustable headphone",
    titleZh: "可调节头戴式耳机",
    assignee: "Alex Naksen; Dennis Naksen (Individual)",
    inventors: ["Alex Naksen", "Dennis Naksen"],
    filingDate: "2002-05-07",
    grantDate: "2004-04-20",
    legalStatus: "Expired – Fee Related（Google Patents 推定）",
    cpc: ["H04R1/1066", "H04R1/1008", "H04R1/1058", "H04R5/033"],
    abstract:
      "A headphone with two self-adjusting earpieces joined by a headpiece. The headpiece comprises a stiff resilient headband assembly and a soft flexible headstrap resting on the wearer's head. The headstrap is anchored to a sliding block that travels along a bifurcated gear rack on the inner surface of the headband; a spring-loaded detent on the block engages the rack. Each earpiece forms a hollow ball-and-socket joint with its headband arm, giving wide angular motion for different ear shapes.",
    principleZh:
      "头梁内侧做成一条「齿条」，与头顶软带相连的滑块骑在齿条上。滑块内有片簧压住的卡销（detent），平时卡在齿间锁住高度；按下释放按钮后卡销退出齿槽，滑块即可上下滑动调节佩戴高度，松手后卡销自动回弹落入新齿位。耳罩通过「空心球窝关节」挂在头梁臂上，可在各方向摆动以贴合耳廓。",
    claim1Elements: [
      { label: "(a)", en: "A stiff, resilient headband assembly having a plurality of depressions on its inner surface arranged as a gear rack", zh: "刚性且有弹性的头梁组件，内表面设有呈齿条排列的多个凹槽" },
      { label: "(b)", en: "A flexible headstrap movably joined to the headband assembly", zh: "与头梁组件活动连接的柔性头带" },
      { label: "(c)", en: "A sliding block anchoring the headstrap and movable along the gear rack, with at least one spring-loaded detent engaging the rack and means for manually disengaging the detent", zh: "固定头带的滑块可沿齿条移动，至少一个弹簧加载的卡销与齿条啮合，并设有手动解锁装置（说明书中为释放按钮 64）" },
      { label: "(d)", en: "A self-adjusting earpiece mounted on at least one of the two arms of the headband assembly", zh: "安装在头梁两臂中至少一臂上的自适应耳罩" },
      { label: "(e)", en: "A hollow ball-and-socket joint: the spherical driver cup acts as the ball and mates with the arm's inner spherical surface as the socket", zh: "空心球窝关节：球形驱动单元杯体为球头，与臂的内球面配合为球窝" },
      { label: "(f)", en: "The earpiece can be fully adjusted to fit the pinna closely with virtually no pressure and hold that fit", zh: "耳罩可完全调整以几乎无压力地贴合耳廓并保持该位置" },
    ],
  },
  {
    id: "US10219068B2",
    title: "Headset with major and minor adjustments",
    titleZh: "具有主/微调节的头戴式耳机",
    assignee: "Voyetra Turtle Beach, Inc.",
    inventors: ["Scot Robert Cochran", "Tim Wiley", "Andy Logan"],
    filingDate: "2015-07-16",
    grantDate: "2019-02-26",
    legalStatus: "Active（Google Patents 推定）",
    cpc: ["H04R1/1091", "H04R1/1066", "H04R1/1008", "H04R5/0335"],
    abstract:
      "A headset with a headband, endcaps, slides, ear cups and a flexible floating band. Moving the headband slides up or down within the ear cups, held by ball detents, changes the headset size and clamping force (major adjustment), while the floating band provides smaller fit adjustments (minor adjustment).",
    principleZh: "头梁两端的滑轨插入耳罩导槽，由滚珠卡位分档锁定实现「大调节」；头梁下方另有一条悬浮软带，提供贴合头顶的「微调节」。",
    claim1Elements: [
      { label: "(a)", en: "A headband with an endcap at each end and a slide attached to each endcap", zh: "头梁两端各有端盖，端盖上连接滑轨" },
      { label: "(b)", en: "Ear cups attached to the slides, each with a guide that retains the slide's cross-bar while allowing up/down travel", zh: "耳罩连接滑轨，导向件约束滑轨横杆、允许上下移动" },
      { label: "(c)", en: "A second flexible band above the slides, connected to the endcaps and not contacting the slides", zh: "滑轨上方第二条柔性带连接两端盖且不接触滑轨" },
      { label: "(d)", en: "Head pressure adjusted by moving at least one slide; travel limited by the guide and cross-bar", zh: "通过移动滑轨调节头部压力，行程由导向件与横杆限制" },
    ],
  },
  {
    id: "US8755555B2",
    title: "Adjustable and convertible audio headphones",
    titleZh: "可调节、可转换的音频耳机",
    assignee: "The Echo Design Group, Inc.",
    inventors: ["Christopher Dougherty", "Steven D. Roberts"],
    filingDate: "2012-04-13",
    grantDate: "2014-06-17",
    legalStatus: "Active（Google Patents 推定）",
    cpc: ["H04R1/1066", "H04R1/1058", "H04R1/10", "A61F11/145"],
    abstract:
      "Headphones with a headband, a hinged adjustment member and an earpiece that slides along the adjustment member. A spring in the hinge resists movement in one direction only, a detent mechanism holds the earpiece in position, and the earpiece can be detached and replaced with another ear covering such as an earmuff.",
    principleZh: "头梁端部铰接调节臂，臂内弹簧只在单向旋转时受压；耳罩开槽套在调节臂上滑动，由卡位机构锁定位置，耳罩可拆换为耳套。",
  },
  {
    id: "US5117465A",
    title: "Earphone with adjustable headband with progressively shallow detents",
    titleZh: "具有渐浅卡位的可调头带耳机",
    assignee: "GN Netcom Unex Inc (orig. Unex Corp.)",
    inventors: ["James T. MacDonald"],
    filingDate: "1991-03-15",
    grantDate: "1992-05-26",
    legalStatus: "Expired – Lifetime（Google Patents 推定）",
    cpc: ["H04R1/10", "H04R1/105", "H04R5/033", "H04R5/0335"],
    abstract:
      "A resilient headband carries a positioning member near one end that is received in a housing slidable along it. The housing has a row of depressions, each shallower than the preceding one, so the positioning member snaps into a selected depression to hold the speaker at a chosen position.",
    principleZh: "头带端部的定位凸点在耳机壳体的一排凹坑中滑动，凹坑逐个变浅，使调节越往外越省力、越往内锁得越牢。",
  },

  /* ---------------- Demo B：BOA 旋钮收线系统 ---------------- */
  {
    id: "US5934599A",
    title: "Footwear lacing system",
    titleZh: "鞋类系带系统",
    assignee: "Gary R. Hammerslag (Individual)；现权利人记录为 Boa Technology Inc.",
    inventors: ["Gary R. Hammerslag"],
    filingDate: "1997-08-22",
    grantDate: "1999-08-10",
    legalStatus: "Expired – Lifetime（Google Patents 推定）",
    cpc: ["A43C11/165", "A43C11/16", "A43C11/00", "A43C1/00"],
    abstract:
      "A footwear lacing system in which a lace attached to a tightening mechanism runs through opposing guide members along the foot and ankle. The lace and guides have low-friction surfaces so tension distributes evenly across the footwear. The tightening mechanism permits incremental adjustment, and a release mechanism allows the lace to be loosened quickly.",
    principleZh:
      "钢丝细绳穿过鞋两侧的低摩擦导向件，一端连到后跟/鞋舌处的收线器。旋转旋钮通过棘轮带动线轴卷绳，两侧导向件被拉近、鞋面均匀收紧；棘爪防止回松，拔起/反转旋钮即可快速释放。低摩擦路径让张力沿整个脚背均匀分布。",
    claim1Elements: [
      { label: "前序", en: "A closure system for footwear having an upper with a lateral side and a medial side", zh: "用于具有内外侧鞋面的鞋类的闭合系统" },
      { label: "(a)", en: "A first lace guide on the lateral side and a second lace guide on the medial side", zh: "外侧设第一导线件，内侧设第二导线件" },
      { label: "(b)", en: "Each lace guide has a longitudinal lace pathway and first and second transverse guide surfaces", zh: "每个导线件具有纵向穿线通道及第一、第二横向导向面" },
      { label: "(c)", en: "A lace slidably extending along the lace pathways of the guides", zh: "鞋带可滑动地沿导线件通道延伸" },
      { label: "(d)", en: "A tightening mechanism on the footwear for retracting the lace to draw the first lace guide toward the second", zh: "鞋上的收紧机构回收鞋带，使第一导线件向第二导线件靠拢" },
    ],
  },
  {
    id: "US7950112B2",
    title: "Reel based closure system",
    titleZh: "基于卷轴的闭合系统",
    assignee: "Boa Technology Inc.",
    inventors: ["Gary R. Hammerslag", "Mike Mayberry", "Mark Soderberg"],
    filingDate: "2007-08-20",
    grantDate: "2011-05-31",
    legalStatus: "Expired – Lifetime（Google Patents 推定）",
    cpc: ["A43C11/165", "A43C11/16", "A43C11/004", "A43B5/16"],
    abstract:
      "A closure system, mainly for footwear, in which a lace attached to a tightening mechanism runs through guide members on two opposing closure portions. Low-friction lace and guides let tension equalize; the reel-based tightening mechanism (spool, knob, pawls engaging ratchet teeth) allows incremental tightening, quick release, and resists accidental loosening.",
    principleZh: "卷轴式收线器：旋钮经行星齿轮驱动线轴，棘爪与棘齿配合实现单向分档收紧，具备快速释放功能。",
  },
  {
    id: "US8381362B2",
    title: "Reel based closure system",
    titleZh: "基于卷轴的闭合系统（续案）",
    assignee: "Boa Technology Inc.",
    inventors: ["Gary R. Hammerslag", "Mike Mayberry", "Mark S. Soderberg"],
    filingDate: "2010-08-09",
    grantDate: "2013-02-26",
    legalStatus: "Expired – Lifetime（Google Patents 推定）",
    cpc: ["A43C11/165", "A43C11/16", "A43C1/003", "A43C11/008"],
    abstract:
      "A footwear lacing system routes a low-friction lace through guide members on opposing sides of a shoe; the lace is wound onto a rotatable spool turned by a control knob. A safety device can hold the spool against unwinding and be released to allow the lace to slide for a dynamic fit.",
    principleZh: "同族续案：旋钮控制线轴卷绳，带可解除的防回转安全装置。",
  },
  {
    id: "US8713820B2",
    title: "Guides for lacing systems",
    titleZh: "系带系统的导向件",
    assignee: "Boa Technology Inc.",
    inventors: ["Mark Kerns", "Mark Soderberg", "Adam Auell"],
    filingDate: "2011-01-21",
    grantDate: "2014-05-06",
    legalStatus: "Active（Google Patents 推定）",
    cpc: ["A43C1/00", "A43C1/003", "A43C1/04", "A43C11/00"],
    abstract:
      "Lacing systems for footwear and other articles using flexible webbing lace guides. Paired guide elements angled toward each other let the lace pass consecutively on one side before crossing, reducing sharp turns in the lace path.",
    principleZh: "柔性织带导向件成对倾斜布置，减小鞋带转弯的急弯半径，降低摩擦与磨损。",
  },

  /* ---------------- Demo C：折叠支架 ---------------- */
  {
    id: "US8550421B2",
    title: "Foldable supporting stand for a portable electronic device",
    titleZh: "便携式电子设备的可折叠支撑架",
    assignee: "Free Free Industrial Corp.",
    inventors: ["Sheng-Yu Liu"],
    filingDate: "2011-07-06",
    grantDate: "2013-10-08",
    legalStatus: "Expired – Fee Related（Google Patents 推定，2017 年因未缴年费失效）",
    cpc: ["F16M11/38", "F16M11/24", "F16M11/20", "F16M11/06", "F16M13/00"],
    abstract:
      "A stand having a base body, two front legs that fold toward or away from each other to hold a device, and a rear leg. The rear leg has a body that folds toward or away from the front legs and an extension that folds onto the rear leg body, which defines a receiving space for the extension. Moving the extension in or out of the receiving space changes the device's inclination.",
    principleZh:
      "底座前侧铰接两条可左右张开的前腿用于托住平板；后侧铰接一条后腿，后腿框架内还藏有一段可翻出的延长腿。延长腿收起或翻出改变后腿有效长度，从而改变平板倾角。各转轴外包弹性套筒抱紧，形成阻尼，松手即停在任意角度。",
    claim1Elements: [
      { label: "(a)", en: "A base body having a front side and a rear side", zh: "具有前侧与后侧的底座" },
      { label: "(b)", en: "Two front legs near the front side for holding the device, foldable toward each other or unfoldable away from each other", zh: "前侧两条前腿托持设备，可相向折叠或向外张开" },
      { label: "(c)", en: "A rear leg body near the rear side, foldable toward the front legs or unfoldable rearward", zh: "后侧后腿本体，可向前腿折叠或向后展开" },
      { label: "(d)", en: "A rear leg extension foldably connected to the rear leg body, which defines a receiving space for the extension", zh: "与后腿本体折叠连接的后腿延长段，后腿本体形成容纳空间" },
      { label: "(e)", en: "The inclination of the front legs changes as the extension moves between folded (received) and unfolded positions", zh: "延长段在收纳/展开位置间切换时，前腿倾角随之改变" },
      { label: "(f)", en: "The rear leg body includes a frame defining the receiving space and a rear leg pivot part pivoted to the base body", zh: "后腿本体包含形成容纳空间的框架及与底座枢接的枢转部" },
      { label: "(g)", en: "A first pivot shaft extends into the base body and the rear leg pivot part so they rotate together", zh: "第一转轴伸入底座与后腿枢转部并使其同步转动" },
      { label: "(h)", en: "A resilient first sleeve non-rotatably seated in the base body grips the shaft so it resists rotation absent external force", zh: "不可转动地装在底座内的弹性套筒抱紧转轴，无外力时阻止转动（阻尼定位）" },
    ],
  },
  {
    id: "US9151439B2",
    title: "Support for portable computing device",
    titleZh: "便携式计算设备支架",
    assignee: "Fu Tai Hua Industry (Shenzhen) Co., Ltd.; Hon Hai Precision Industry Co., Ltd.",
    inventors: ["Yong Liang", "Lin-Lin Pan", "Chia-Te Yu", "Liang-Yi Lu"],
    filingDate: "2012-06-28",
    grantDate: "2015-10-06",
    legalStatus: "Expired – Fee Related（Google Patents 推定）",
    cpc: ["F16M11/38", "A47B23/043", "E05D11/1028", "F16M2200/024"],
    abstract:
      "A foldable stand with a main frame, a back plate and a hinge that lets the back plate be set and locked at a chosen angle. A base member pivots from the bottom of the main frame so a tablet rests with its back against the frame and its bottom edge on the base.",
    principleZh: "主框架顶端经铰链连接背板，铰链内的凹凸定位块与弹簧实现分档锁角；底部翻出托板承托设备下缘。",
  },
  {
    id: "US9549479B2",
    title: "Friction hinge for tablet computers",
    titleZh: "平板电脑摩擦铰链",
    assignee: "Microsoft Technology Licensing, LLC",
    inventors: ["Joe Gault", "Scott Bowers", "Brian Bitz", "Aseem Singla"],
    filingDate: "2014-05-20",
    grantDate: "2017-01-17",
    legalStatus: "Active（Google Patents 推定）",
    cpc: ["G06F1/1681", "H05K5/0226", "G06F1/1633", "H05K5/0234"],
    abstract:
      "A hinge connecting a tablet's kickstand to its body that keeps a nearly constant gap between them across the full rotation, supports up to about 180 degrees, and allows low-force opening to a first position.",
    principleZh: "转轴外的摩擦带/卡箍提供阻尼，伸缩连杆与锚定连杆配合，使支撑脚在整个转动过程中与机身保持恒定间隙。",
  },
  {
    id: "US11256291B2",
    title: "Screened device stand",
    titleZh: "带屏设备支架",
    assignee: "Adam Lee Casey (Individual)",
    inventors: ["Adam Lee Casey"],
    filingDate: "2020-08-24",
    grantDate: "2022-02-22",
    legalStatus: "Active（Google Patents 推定）",
    cpc: ["G06F1/1607", "F16M11/041", "F16M13/022", "F16C11/045"],
    abstract:
      "A detachable stand with a holder that attaches to a screened device and a foot portion hinged to the holder. The foot swings between closed and open positions, and the stand can be slid along the screen to adjust the viewing angle.",
    principleZh: "夹持座卡在设备边缘，底部导槽内的摩擦元件与支脚圆头配合形成阻尼铰链；支脚翻开即成支架。",
  },
];

export const DEMO_PATENTS: PatentRecord[] = seeds.map(make);

export function findDemoPatent(number: string): PatentRecord | undefined {
  const p = parsePatentNumber(number);
  if (!p) return undefined;
  return DEMO_PATENTS.find((d) => parsePatentNumber(d.number)!.digits === p.digits);
}
