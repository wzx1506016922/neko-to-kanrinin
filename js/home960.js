/* ============================================================
   第一关 · 960×540 竖切片（A′ 近景）

   和 320 版共用：chart.js / judge.js / audio.js / calibrate.js
   这一层只重写「空间」：
   - 镜头 1.1×，底边钉住，房间按参考图取景
   - 猫不再贴地滑行，而是按拍跑到地板 / 床 / 椅子 / 书桌 / 门口
   - 判定点还是谱面给的拍；每个判定点落在哪个表面，由 PLAN 排
   - 换表面 = 一段「跑 + 蹬地」，同表面 = 四足走
   底图加载 art/room-gameplay-clean.png（离线的地板补齐版，旧猫/旧人已抹掉）；
   追猫人是 js/human960.js 的代码占位，只在地板跑，按拍落后猫 0.8 拍、
   并保持 HUMAN_GAP 的身位，避免停在猫身上。正式美术到位后换图/换精灵。
   ============================================================ */
(() => {
'use strict';

const canvas = document.getElementById('c');
const g = canvas.getContext('2d');
g.imageSmoothingEnabled = false;

const W = 960, H = 540;
const SRCW = 966, SRCH = 543;
const ZOOM = 1.1;
const viewW = W / ZOOM, viewH = H / ZOOM;
const cropX = (SRCW - viewW) / 2;
const cropY = SRCH - 24 - viewH;   // 底边钉住，别裁掉近处地板

/* ---------- 参数 ---------- */
const QP = new URLSearchParams(location.search);
const NO_AUDIO = QP.get('noaudio') === '1';
const BOT      = QP.get('bot') === '1';
const AUTO     = QP.get('auto') === '1';
const DEBUG    = QP.get('debug') === '1';
const ROUTE    = QP.get('route') === '1';
const FREEZE   = QP.has('freeze') ? parseFloat(QP.get('freeze')) : null;
const PRESS_AT = QP.has('pressat') ? parseFloat(QP.get('pressat')) : null;
const ROOM_ONLY = QP.get('room') === '1';   // 导出构图参考用：只画房间
const HUD_OFF   = QP.get('hud') === '0';
if (HUD_OFF) document.getElementById('hud').style.display = 'none';
const SEEK_BAR = Math.max(0, Math.min(CHART.totalBars,
                  parseInt(QP.get('seek') || '0', 10) || 0));

const BEAT  = CHART.BEAT;
const TOTAL = CHART.totalBeats;
const MGR_START = CHART.managerStart;
const MGR_END   = CHART.managerEnd;
const HIT_SEC = () => JUDGE.window;   // 随难度变（菜单里能换），所以每次现取

/* ---------- 小工具 ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = k => 1 - Math.pow(1 - k, 3);
const lerp = (a, b, k) => a + (b - a) * k;

function px(x, y, w, h, col){
  g.fillStyle = col;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/* ---------- 空间：落脚点 ----------
   x/y 是参考图世界坐标（966×543），y 是脚底所在的表面高度。
   s 只用来判断「换没换表面」：同表面走，换表面跑 + 蹬地。 */
const SPOTS = {
  start: { x: 660, y: 500, s: 'floor' },   // 开场：猫在床前地板
  fR:    { x: 720, y: 500, s: 'floor' },
  bedA:  { x: 535, y: 290, s: 'bed' },
  bedB:  { x: 580, y: 290, s: 'bed' },
  bedC:  { x: 620, y: 290, s: 'bed' },
  fC:    { x: 640, y: 500, s: 'floor' },
  desk:  { x: 315, y: 248, s: 'desk' },
  doorA: { x: 820, y: 448, s: 'floor' },   // 门口地面（墙脚线以下）
  doorB: { x: 775, y: 465, s: 'floor' },
  doorC: { x: 858, y: 470, s: 'floor' },
  doorD: { x: 810, y: 492, s: 'floor' },
  finA:  { x: 700, y: 500, s: 'floor' },
  finB:  { x: 775, y: 500, s: 'floor' },
  finC:  { x: 850, y: 500, s: 'floor' },
};

/* 教学谱 12 个事件：tap → four → third → 混段 → 收尾。
   每种信号第一次出现时猫待在容易看清的地方，四连/拦截各在床和门口排练一遍。 */
const PLAN_TUTORIAL = [
  'start', 'fR',                 // tap ×2
  'bedA', 'bedB',                // four ×2
  'doorA', 'doorB',              // third ×2
  'bedC', 'bedB', 'fC',          // four / third / tap
  'finA', 'finB', 'finC',        // finale
];

/* 普通谱 17 个事件各自落在哪个表面。
   追毛：地板 → 床；四连：床上 → 地板 → 书桌；
   拦截：门口一带；混在一起：床 → 门口地板；收尾：门边。 */
const PLAN_NORMAL = [
  'start', 'fR', 'bedA', 'bedB',
  'bedB',                       // four on bed
  'fC',                         // four on floor
  'desk',                       // four on desk
  'doorA', 'doorB', 'doorC', 'doorD',   // thirds at the door
  'bedC',                       // four on bed
  'bedB',                       // third, staring at the door from bed
  'fC',                         // tap, then hide during manager
  'finA', 'finB', 'finC',       // finale walks towards the door
];

/* 困难谱 24 个事件：前奏就开追，追毛中间多一声闷喵，每次拦截后面各跟一声闷喵。
   猫在闷喵那一拍不摆姿势、不跑，所以那些落点只是占位；
   真正的路线还是由有判定点的事件决定。 */
const PLAN_HARD = [
  'start', 'start', 'fR', 'bedA',               // 前奏两下 → 追毛两下
  'bedA', 'bedB',                                // mute, tap
  'bedB', 'fC', 'desk',                          // four ×3
  'doorA', 'doorA', 'doorB', 'doorB',            // third → mute, ×4
  'doorC', 'doorC', 'doorD', 'doorD',
  'bedC', 'bedB', 'bedB', 'fC',                  // four, third, mute, tap
  'finA', 'finB', 'finC',                        // finale
];

/* ---------- 按当前的难度把谱面铺到落脚点 ----------
   CHART.use() 换谱，EVENTS/TARGETS/ORDER/LEGS/HLEGS 全部重建。
   菜单里换难度之后 start() 会再调一次，不用刷新页面。
   拍长、总小节数、段落都不变，所以 TOTAL / SEEK 这些常量不用动。 */
let EVENTS = [], TARGETS = [], ORDER = [], LEGS = [], HLEGS = [];

function buildLane(){
  CHART.use(JUDGE.chartName);
  EVENTS = CHART.events;

  const PLAN = CHART.variant === 'hard' ? PLAN_HARD
             : CHART.variant === 'tutorial' ? PLAN_TUTORIAL
             : PLAN_NORMAL;
  if (EVENTS.length !== PLAN.length){
    console.warn('PLAN 长度和谱面事件数不一致', CHART.variant, EVENTS.length, PLAN.length);
  }
  EVENTS.forEach((ev, i) => {
    const name = PLAN[Math.min(i, PLAN.length - 1)];
    ev.spotName = name;
    ev.spot = SPOTS[name] || SPOTS.start;
    ev.path = [ev.spot];        // 四连现在原地扭，不再一拍换一个点
  });

  TARGETS = [];
  EVENTS.forEach(ev => ev.targets.forEach((b, k) => {
    TARGETS.push({ beat: b, ev, k, hit: false, pos: ev.spot });
  }));

  ORDER = TARGETS.slice().sort((a, b) => a.beat - b.beat);

  /* 按拍算死的路线
     第一个判定点从 signalStart 才出发（前一拍的动作要演完），
     后面连打的点一拍一段。四连原地扭，所以 from/to 同一个点。
     到站：tap / four 踩「喵」那一拍，third 踩 actionBeat（喵后一拍）。
     —— 和 320 版的到达规则一致。 */
  LEGS = [];
  let prev = null;
  ORDER.forEach(tg => {
    const first = tg.k === 0;
    const fromBeat = first ? tg.ev.signalStart : prev.beat;
    const fromPos = prev ? prev.pos : tg.pos;
    const arrive = tg.ev.signal === 'third' ? tg.ev.actionBeat : tg.ev.meowBeat;
    const arriveBeat = Math.max(fromBeat + 1, arrive);
    const dx = tg.pos.x - fromPos.x, dy = tg.pos.y - fromPos.y;
    const L = {
      tg, from: fromPos, to: tg.pos, fromBeat, arriveBeat,
      dist: Math.hypot(dx, dy),
      dir: Math.sign(dx) || 1,
    };
    tg.leg = L;
    LEGS.push(L);
    prev = tg;
  });

  /* 追猫人的路线和猫同源，也按同一张谱重算 */
  HLEGS = [];
  let hpPrev = null;
  let arc = 0;
  ORDER.forEach(tg => {
    const first = tg.k === 0;
    const fromBeat = first ? tg.ev.signalStart : hpPrev.beat;
    const base = humanSpotFor(tg.pos);
    const from = hpPrev ? hpPrev.hp : humanFollowSpot(base, null);
    // 同一事件里的后续判定点猫没动，人也站着等
    const to = !hpPrev ? from
               : (tg.k > 0 ? hpPrev.hp : humanFollowSpot(base, hpPrev.hp));
    const arriveBeat = Math.max(fromBeat + 1,
      tg.ev.signal === 'third' ? tg.ev.actionBeat : tg.ev.meowBeat);
    const dx = to.x - from.x, dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const L = { tg, from, to, fromBeat, arriveBeat, dist, arc0: arc,
                dir: Math.sign(dx) || 1 };
    hpPrev = { hp: to, beat: tg.beat };
    arc += dist;
    HLEGS.push(L);
  });
}

const START_P = SPOTS.start;

/* ---------- 位置 / 姿势 ---------- */

function legAt(beat){
  let out = LEGS[0];
  for (const L of LEGS){
    if (beat >= L.fromBeat) out = L;
    else break;
  }
  return out;
}

/** 谱面姿势：信号一直保持到 actionBeat，避免「喵」那一拍弹回站姿。 */
function chartPoseAt(beat){
  if (beat >= MGR_START && beat < MGR_END) return { mode: 'hide' };
  let ev = null;
  for (const e of EVENTS){
    // 闷喵是隔壁的猫：我们这只不摆姿势，也不出手。
    // 视觉上它只是待在原地——真正的信息在那一声音色里。
    if (e.fake) continue;
    if (beat >= e.signalStart - 0.0001 && beat < e.endBeat) ev = e;
  }
  if (!ev) return { mode: 'idle' };

  if (beat < ev.actionBeat){
    const ph = beat < ev.meowBeat
      ? (beat - ev.signalStart) / Math.max(0.001, ev.meowBeat - ev.signalStart)
      : 1;
    return { mode: 'signal', sig: ev.signal, phase: ph };
  }
  const len = Math.max(0.5, ev.endBeat - ev.actionBeat);
  return { mode: 'action', sig: ev.signal, phase: (beat - ev.actionBeat) / len };
}

function walkPose(phase, wiggle){
  return { mode: 'move', gait: 'walk', phase, wiggle: wiggle || 0 };
}
function airPose(u){
  return { mode: 'move', gait: 'air', phase: u,
           lowest: (u >= 0.12 && u <= 0.88) ? 134 : CAT960.CAT_FOOT };
}

/** 一段路上 k 处的点。换表面时前半跑、后半蹬出去（下跳反过来）。 */
function legPoint(L, k, beat){
  const a = L.from, b = L.to;
  const wig = (L.tg.ev.signal === 'four'
               && beat >= L.tg.ev.signalStart
               && beat < L.tg.ev.endBeat) ? 1 : 0;

  if (L.dist <= 2){
    return { x: b.x, y: b.y, air: 0, pose: chartPoseAt(beat),
             dir: 1, moving: false };
  }

  if (a.s === b.s){
    const t = easeOut(k);
    return {
      x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), air: 0,
      pose: walkPose(t * L.dist / 26, wig),
      dir: L.dir, moving: true,
    };
  }

  const up = b.y < a.y;
  const dir = L.dir;
  const off = 45 * dir;
  const runT = up ? 0.55 : 0.35;
  const arc = 18 + Math.min(60, Math.abs(b.y - a.y) * 0.18);

  if (up){
    /* 先跑到目标正下方，再蹬上去 */
    const takeX = b.x - off;
    if (k < runT){
      const u = k / runT, t = easeOut(u);
      return {
        x: lerp(a.x, takeX, t), y: a.y, air: 0,
        pose: walkPose(t * Math.abs(takeX - a.x) / 26, wig),
        dir, moving: true,
      };
    }
    const u = (k - runT) / (1 - runT);
    return {
      x: lerp(takeX, b.x, u), y: lerp(a.y, b.y, u),
      air: arc * Math.sin(Math.PI * u),
      pose: airPose(u), dir, moving: true,
    };
  }

  /* 先蹬下来，再跑到目标 */
  const landX = a.x + off;
  if (k < runT){
    const u = k / runT;
    return {
      x: lerp(a.x, landX, u), y: lerp(a.y, b.y, u),
      air: arc * Math.sin(Math.PI * u),
      pose: airPose(u), dir, moving: true,
    };
  }
  const u = (k - runT) / (1 - runT), t = easeOut(u);
  return {
    x: lerp(landX, b.x, t), y: b.y, air: 0,
    pose: walkPose(t * Math.abs(b.x - landX) / 26, wig),
    dir, moving: true,
  };
}

function catStateAt(beat){
  const L = legAt(beat);
  if (!L || beat < L.fromBeat){
    const p = L ? L.from : START_P;
    return { x: p.x, y: p.y, air: 0, pose: chartPoseAt(beat), dir: 1, moving: false };
  }
  const span = Math.max(0.001, L.arriveBeat - L.fromBeat);
  const k = clamp((beat - L.fromBeat) / span, 0, 1);
  if (k < 1 && L.dist > 2) return legPoint(L, k, beat);
  return { x: L.to.x, y: L.to.y, air: 0, pose: chartPoseAt(beat), dir: 1, moving: false };
}

function screenPt(p){
  return { x: (p.x - cropX) * ZOOM, y: (p.y - cropY) * ZOOM };
}

/* ---------- 追猫的人 ----------
   人只在地板上跑：猫上床/上书桌时，人站在家具前的地板抬头够。
   位置按猫的同一个谱面时间表，但整体晚 0.8 拍；同表面的地板点退后 26px
   （y 小 = 远），画的时候按脚底 y 和猫分前后。 */
const HUMAN_LAG = 0.8;
const HUMAN_FLOOR_Y = 472;
const HUMAN_GAP = 78;     // 人和猫至少隔这么远（世界 px），不然站着会叠成一团

function humanSpotFor(p){
  if (p.s === 'floor') return { x: p.x, y: p.y - 26, s: 'floor' };
  return { x: p.x, y: HUMAN_FLOOR_Y, s: 'floor' };
}

/* 追猫人的落点 = 猫落点往回缩 HUMAN_GAP（沿来路方向）。
   这样猫停下做动作时，人停在后面，不会正好压在猫身上。 */
function humanFollowSpot(base, from){
  if (!from) return { x: base.x - HUMAN_GAP, y: base.y, s: 'floor' };
  const dx = base.x - from.x, dy = base.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d <= 1) return { x: base.x, y: base.y, s: 'floor' };
  const back = Math.min(HUMAN_GAP, d * 0.85);
  return {
    x: base.x - (dx / d) * back,
    y: base.y - (dy / d) * back,
    s: 'floor',
  };
}

/* HLEGS 在 buildLane() 里重建 */

function humanStateAt(beat){
  const hb = beat - HUMAN_LAG;
  let L = HLEGS[0];
  for (const H of HLEGS){
    if (hb >= H.fromBeat) L = H;
    else break;
  }
  const idleAt = (pos, dir) => ({
    x: pos.x, y: pos.y, moving: false, dir: dir || 1,
    phase: 0, mode: 'idle',
  });
  if (!L || hb < L.fromBeat){
    return idleAt(L ? L.from : HLEGS[0].from, 1);
  }
  const span = Math.max(0.001, L.arriveBeat - L.fromBeat);
  const k = clamp((hb - L.fromBeat) / span, 0, 1);
  if (k >= 1) return idleAt(L.to, L.dir);
  if (L.dist <= 2) return idleAt(L.from, L.dir);
  const t = easeOut(k);
  const moving = L.dist > 2;
  return {
    x: lerp(L.from.x, L.to.x, t),
    y: lerp(L.from.y, L.to.y, t),
    moving,
    dir: L.dir,
    phase: (L.arc0 + L.dist * t) / 95,
    mode: 'run',
  };
}

function humanDrawState(beat, catSt){
  const st = humanStateAt(beat);
  if (beat >= MGR_START && beat < MGR_END) st.mode = 'hide';
  st.reach = null;
  if (st.mode !== 'hide' && catSt.pose && catSt.pose.mode === 'action'){
    const hp = screenPt(st), cp = screenPt(catSt);
    // 只在地板高度伸手；猫在床/桌上时够不到，别画成垂直长臂
    if (Math.abs(cp.x - hp.x) < 130 && Math.abs(cp.y - hp.y) < 90){
      st.reach = {
        x: cp.x - Math.round(hp.x - HUMAN.OX),
        y: (cp.y - 30) - Math.round(hp.y - HUMAN.FOOT),
      };
    }
  }
  return st;
}

/* ---------- 音频调度（沿用 320 版） ---------- */
const ROOTS  = [110.00, 87.31, 130.81, 98.00];           // Am F C G
const CHORDS = [
  [220.00, 261.63, 329.63],
  [174.61, 220.00, 261.63],
  [261.63, 329.63, 392.00],
  [196.00, 246.94, 293.66],
];

function schedule(){
  if (!Snd || !Snd.isReady() || NO_AUDIO) return;
  const horizon = Snd.now() + 0.20;
  while (startAudioT + (nextEighth * 0.5) * BEAT < horizon){
    const beat = nextEighth * 0.5;
    scheduleBeat(beat, startAudioT + beat * BEAT);
    nextEighth++;
  }
}

function scheduleBeat(beat, at){
  const sec = CHART.sectionAtBeat(beat);
  const bar = Math.floor(beat / 4);
  const inBar = beat - bar * 4;

  if (sec.name === 'manager'){
    if (inBar === 0) Snd.kick(at, 0.28);
    if (beat === MGR_START) Snd.chime(at);
    if (beat >= MGR_START + 2 && beat <= MGR_END - 2 && beat % 2 === 0){
      const k = (beat - MGR_START) / (MGR_END - MGR_START);
      Snd.thud(at, 0.16 + k * 0.34);
    }
    if (beat === MGR_END - 4) Snd.door(at);
    if (beat === MGR_END - 2) Snd.thud(at, 0.5);
    return;
  }

  if (inBar === 0 || inBar === 2) Snd.kick(at, 1);
  if (inBar === 1 || inBar === 3) Snd.snare(at, 0.9);
  Snd.hat(at, (inBar % 1 === 0) ? 0.8 : 0.45, inBar === 3.5);

  if (sec.layer >= 2 && (inBar === 0 || inBar === 2)){
    Snd.bass(at, ROOTS[bar % 4], 0.42, 0.42);
  }
  if (sec.layer >= 3 && (inBar === 1.5 || inBar === 3.5)){
    const ch = CHORDS[bar % 4];
    Snd.pluck(at, ch[(bar + (inBar === 3.5 ? 2 : 1)) % 3], 0.075);
  }

  for (const ev of EVENTS){
    if (ev.sounded) continue;
    if (beat === ev.meowBeat){
      ev.sounded = true;
      Snd.meow(at, ev.signal);
    }
  }
}

/* ---------- 时钟 / 判定 ---------- */
function songBeat(){
  if (!NO_AUDIO && Snd && Snd.isReady()) return (Snd.now() - startAudioT) / BEAT;
  return (performance.now() / 1000 - startPerfT) / BEAT;
}

function onPress(){
  if (state !== 'play') return;
  const beat = songBeat();

  let best = null, bd = Infinity, bdelta = 0;
  for (const t of TARGETS){
    if (t.hit || t.ev.done) continue;
    const d = JUDGE.delta((beat - t.beat) * BEAT);
    const a = Math.abs(d);
    if (a < bd){ bd = a; bdelta = d; best = t; }
  }

  if (best && bd <= HIT_SEC()){
    best.hit = true;
    best.ev.judged++;
    hit(best, bdelta);
  } else {
    whiff();
  }
}

function hit(t, d){
  JUDGE.judge(d || 0);
  combo++;
  bestCombo = Math.max(bestCombo, combo);
  hits++;
  lastHitAt = performance.now() / 1000;
  if (!NO_AUDIO && Snd) Snd.sweep(Snd.now());
  effects.push({ type: 'ring', x: t.pos.x, y: t.pos.y - 36,
                 born: performance.now() / 1000 });
  if (t.ev.signal === 'four' && t.k === 3){
    effects.push({ type: 'ring', x: t.pos.x, y: t.pos.y - 36,
                   born: performance.now() / 1000 });
  }
}

function whiff(){
  combo = 0;
  whiffs++;
  JUDGE.countExtra();
  if (!NO_AUDIO && Snd) Snd.hat(Snd.now(), 0.5);
  flash('bad', 0.12);
}

function missEvent(ev){
  const n = ev.targets.length - ev.judged;
  missedTargets += n;
  for (let i = 0; i < n; i++) JUDGE.countMiss();
  combo = 0;
  if (!NO_AUDIO && Snd){
    if (ev.signal === 'third') Snd.scratch(Snd.now());
    else Snd.thud(Snd.now(), 0.3);
  }
  effects.push({ type: 'miss', x: ev.spot.x, y: ev.spot.y - 36,
                 born: performance.now() / 1000 });
  flash('bad', 0.2);
}

function flash(kind, dur){
  const t = performance.now() / 1000;
  flashColor = kind === 'bad' ? '#e0777f' : '#8fe0cf';
  flashUntil = t + dur;
}

/* ---------- 状态 ---------- */
let state = 'menu';           // menu | play | result
let nextEighth = 0;
let startAudioT = 0, startPerfT = 0;

let effects = [];
let hits = 0, missedTargets = 0, combo = 0, bestCombo = 0, whiffs = 0;
let skipped = 0;
let lastHitAt = -9;
let flashColor = null, flashUntil = 0;
let pressedOnce = false;

/* ---------- 最高评价（中转房间读取） ---------- */
const BEST_KEY = 'neko.best.home960';

/* 困难谱的「坏消息」：菜单 / 结算的难度条下面显示 */
const HARD_NOTE = '困难谱是另一张：隔壁的猫也会叫。听见闷闷的一声「喵」，下一拍别动。';
function saveBest(rank){
  try{
    /* 教学只是练习：不写整体 BEST（中转房间 / 结局读的是它） */
    if (JUDGE.diff !== 'tutorial'){
      const old = localStorage.getItem(BEST_KEY);
      if(!old || 'SABCD'.indexOf(rank) < 'SABCD'.indexOf(old)){
        localStorage.setItem(BEST_KEY, rank);
      }
    }
    // 分难度再单独记一份：困难解锁读的是 '.normal'（见 difficulty.js）
    const dk = BEST_KEY + '.' + JUDGE.diff;
    const od = localStorage.getItem(dk);
    if(!od || 'SABCD'.indexOf(rank) < 'SABCD'.indexOf(od)){
      localStorage.setItem(dk, rank);
    }
  }catch(_){}
}

/* ---------- DOM ---------- */
const screenEl = document.getElementById('screen');
const overlay  = document.getElementById('overlay');
const secEl    = document.getElementById('sec');
const comboEl  = document.getElementById('combo');
const messEl   = document.getElementById('mess');
const barEl    = document.getElementById('barfill');
const dbgEl    = document.getElementById('dbg');

/* ---------- 重置 / 开始 / 结算 ---------- */
function resetAll(){
  for (const ev of EVENTS){
    ev.judged = 0; ev.done = false; ev.missed = false; ev.sounded = false;
  }
  for (const t of TARGETS) t.hit = false;

  effects = [];
  hits = 0; missedTargets = 0; combo = 0; bestCombo = 0; whiffs = 0;
  skipped = 0;
  JUDGE.reset();
  lastHitAt = -9;
  flashColor = null; flashUntil = 0;
  pressedOnce = false;

  const seekBeat = SEEK_BAR * 4;
  for (const ev of EVENTS){
    if (ev.endBeat < seekBeat){
      ev.done = true;
      ev.judged = ev.targets.length;
      ev.sounded = true;
      skipped += ev.targets.length;
    }
  }
}

function start(){
  if (state === 'play') return;

  // 菜单里可能刚换过难度：困难是另一张谱，先把目标和路线重建
  buildLane();

  if (!NO_AUDIO && Snd){
    try {
      Snd.init();
      if (Snd.ctx.state === 'suspended') Snd.ctx.resume();
    } catch (_){}
  }

  resetAll();

  const lead = 0.45;
  const seekBeat = SEEK_BAR * 4;
  const nowA = (!NO_AUDIO && Snd && Snd.isReady()) ? Snd.now() : 0;

  startAudioT = nowA + lead - seekBeat * BEAT;
  startPerfT  = performance.now() / 1000 + lead - seekBeat * BEAT;
  nextEighth  = Math.floor(seekBeat * 2);

  state = 'play';
  overlay.classList.remove('show');
  if (AUTO || FREEZE != null) overlay.style.display = 'none';
  updateHUD(songBeat());
}

function finish(){
  state = 'result';
  if (window.COACH) COACH.hide();
  showResult();
}

function showResult(){
  const s = JUDGE.summary(TARGETS.length - skipped);
  saveBest(s.rank);

  if (s.rank === 'D'){
    if (!NO_AUDIO && Snd) Snd.buzz(Snd.now());
    showCaught(s);
    return;
  }

  overlay.innerHTML = `
    <h1 class="rank rank-${s.rank}">${s.rank}</h1>
    <p class="sub">门关上了</p>
    <div class="stats">
      ${JUDGE.statsHTML(s)}
      <div><span>最多连击</span><b>${bestCombo}</b></div>
      <div><span>判定点</span><b>${TARGETS.length}</b></div>
    </div>
    ${JUDGE.calibrateHTML(s)}
    ${DIFF.panelHTML(BEST_KEY, HARD_NOTE)}
    <button id="btn">再来一次</button>
    <button class="ghost" onclick="location.href='hub.html'">回到房间</button>
  `;
  overlay.style.display = '';
  overlay.classList.add('show');
  document.getElementById('btn').onclick = start;
  DIFF.wire(overlay, BEST_KEY, HARD_NOTE);
}

function showCaught(s){
  saveBest(s.rank);
  overlay.innerHTML = `
    <h1 class="caught">被发现了</h1>
    <p class="sub">脚步声还在的时候，手不能动。</p>
    <div class="stats">
      ${JUDGE.statsHTML(s)}
      <div><span>最多连击</span><b>${bestCombo}</b></div>
      <div><span>判定点</span><b>${TARGETS.length}</b></div>
    </div>
    ${JUDGE.calibrateHTML(s)}
    ${DIFF.panelHTML(BEST_KEY, HARD_NOTE)}
    <button id="btn">再来一次</button>
    <button class="ghost" onclick="location.href='hub.html'">回到房间</button>
  `;
  overlay.style.display = '';
  overlay.classList.add('show');
  document.getElementById('btn').onclick = start;
  DIFF.wire(overlay, BEST_KEY, HARD_NOTE);
}

/* ---------- 每帧 ---------- */
function update(beat){
  for (const ev of EVENTS){
    if (ev.done) continue;
    if (beat > ev.endBeat){
      ev.done = true;
      if (ev.judged < ev.targets.length) missEvent(ev);
    }
  }
  updateHUD(beat);
}

/* ---------- 教学卡（只在「教学」难度出现） ----------
   喵在动作前一整拍；tap / four 是「下一拍就拍」，third 是「数到第 3 拍」。
   正式难度整张卡不出现。 */
const COACH_TAG = {
  tap: '喵 · 追毛',
  four: '喵 · 四连',
  third: '喵 · 拦截',
  mute: '闷喵 · 隔壁的猫',
};
const COACH_ACT = {
  tap: '下一拍 · 拍一下',
  four: '下一拍 · 开始四连',
  third: '听到喵，数到第 3 拍',
};
const COACH_HINT = {
  tap: '空格，只拍一下',
  four: '拍、拍、拍、拍，一拍一下',
  third: '猫跑到墙边，第 3 拍才拍',
};

function updateCoach(beat){
  if (!window.COACH || !COACH.isOn()){
    if (window.COACH) COACH.hide();
    return;
  }

  /* 事件窗口：预告拍 → 第一个判定拍；四连在整段里显示剩余次数 */
  for (const ev of EVENTS){
    if (ev.fake){
      if (beat >= ev.meowBeat && beat < ev.meowBeat + 0.6){
        COACH.show('fake', COACH_TAG.mute, '假动作 · 别拍', '猫自己没动，这一下不算', 0);
        return;
      }
      continue;
    }

    const first = ev.targets.length ? ev.targets[0] : null;
    if (first == null) continue;

    if (beat >= ev.meowBeat && beat < first){
      COACH.show('tap', COACH_TAG[ev.signal], COACH_ACT[ev.signal],
        COACH_HINT[ev.signal],
        (beat - ev.meowBeat) / Math.max(0.001, first - ev.meowBeat));
      return;
    }

    if (ev.signal === 'four' && beat >= first && beat < first + 4){
      let past = 0;
      for (const b of ev.targets) if (b <= beat - 0.02) past++;
      const n = Math.min(4, past + 1);          // 这一下是四连里的第几下
      COACH.show('tap', COACH_TAG.four,
        '四连 · 第 ' + n + ' 下 / 4',
        n === 1 ? '拍、拍、拍、拍，一拍一下' : '接着拍，别停',
        (beat - first) / 4);
      return;
    }

    if ((ev.signal === 'tap' || ev.signal === 'third') &&
        beat >= first && beat < first + 0.3){
      const t = TARGETS.find(x => x.beat === first);
      if (t && t.hit){
        COACH.show('tap', COACH_TAG[ev.signal], '拍！', '', 0);
      } else {
        COACH.hide();
      }
      return;
    }
  }

  /* 前奏：第一声喵之前 */
  const firstMeow = EVENTS.length ? EVENTS[0].meowBeat : 1e9;
  if (beat < firstMeow){
    COACH.show('', '前奏', '先听猫叫', '「喵」之后空一拍再动手', 0);
    return;
  }

  COACH.hide();
}

function updateHUD(beat){
  const sec = CHART.sectionAtBeat(beat);
  const inMgr = beat >= MGR_START && beat < MGR_END;

  secEl.textContent = inMgr ? '别动' : (sec.label || '');
  secEl.classList.toggle('danger', inMgr);
  comboEl.textContent = combo > 1 ? combo : '';
  messEl.textContent = missedTargets ? '漏 ' + missedTargets : '';
  barEl.style.width = clamp(beat / TOTAL, 0, 1) * 100 + '%';
  updateCoach(beat);

  if (DEBUG){
    const ev = eventAt(beat);
    const st = catStateAt(beat);
    const pose = st.pose;
    const poseName = pose.mode === 'move'
      ? (pose.gait === 'air' ? 'air' : 'walk')
      : pose.mode + (pose.sig ? '/' + pose.sig : '');
    dbgEl.style.display = 'block';
    dbgEl.innerHTML =
      `b ${beat.toFixed(2)} · ${ev ? ev.signal + '@' + ev.bar : '-'}<br>` +
      `${ev ? ev.spotName : '-'} · ${poseName}${st.moving ? ' · moving' : ''}<br>` +
      `x ${st.x.toFixed(0)} y ${st.y.toFixed(0)}` +
      (st.air ? ` air ${st.air.toFixed(0)}` : '');
  }
}

function eventAt(beat){
  let ev = null;
  for (const e of EVENTS){
    if (beat >= e.signalStart - 0.0001 && beat < e.endBeat) ev = e;
  }
  return ev;
}

/* ---------- 渲染 ---------- */
const bg = new Image();
let bgReady = false;

/* 参考底图 art/room-gameplay.png 里烤着一只旧猫和一个旧人。
   art/room-gameplay-clean.png 是离线生成的地板补齐版：按人字拼缝相位
   （b=y+0.5x / u=y-0.5x 周期 24.2）整块复制参考图自己的地板像素，
   运行时直接加载，不需要 getImageData。正式清底美术到位后换掉该文件即可。 */
bg.src = QP.get('clean') === '0' ? 'art/room-gameplay.png' : 'art/room-gameplay-clean.png';
bg.onload = () => { bgReady = true; };

/* 正式底图：960×540 正稿，按当前 1.1× 取景 1:1 画，不再走 source-crop。
   文件不在就自动退回上面的清底参考图，所以可以先放代码、后放美术。 */
const formalBg = new Image();
let formalReady = false;
const FORMAL = QP.get('formal') !== '0';
if (FORMAL){
  formalBg.onload = () => { formalReady = true; };
  formalBg.onerror = () => console.warn('art/room-formal.png 未找到，退回清底参考图');
  formalBg.src = 'art/room-formal.png';
}

/* 正式精灵表：文件到位就替换掉代码骨架；?sheets=0 可强制退回代码版做对比。 */
const SHEETS = QP.get('sheets') !== '0';
if (SHEETS && typeof CAT960 !== 'undefined' && CAT960.setSheet){
  const s = new Image();
  s.onload = () => CAT960.setSheet(s);
  s.onerror = () => console.warn('art/cat-sheet.png 未找到，继续用代码猫');
  s.src = 'art/cat-sheet.png';
}
if (SHEETS && typeof HUMAN !== 'undefined' && HUMAN.setSheet){
  const s = new Image();
  s.onload = () => HUMAN.setSheet(s);
  s.onerror = () => console.warn('art/human-sheet.png 未找到，继续用代码人');
  s.src = 'art/human-sheet.png';
}

let blankBg = QP.get('bg') === '0';

function render(t, beat){
  g.imageSmoothingEnabled = false;
  px(0, 0, W, H, '#141220');
  if (formalReady && !blankBg){
    g.drawImage(formalBg, 0, 0, W, H);
  } else if (bgReady && !blankBg){
    g.drawImage(bg,
      cropX, cropY, viewW, viewH, 0, 0, W, H);
  }

  if (ROOM_ONLY) return;

  if (ROUTE) drawRoute(beat);

  const st = catStateAt(beat);
  const sp = screenPt(st);
  const hum = typeof HUMAN !== 'undefined' ? humanDrawState(beat, st) : null;
  const hp = hum ? screenPt(hum) : null;

  const drawCat = () => CAT960.draw(g, sp.x, sp.y, st.air * ZOOM, st.pose, st.dir, t);
  const drawHum = () => HUMAN.draw(g, hp.x, hp.y, hum, t);

  if (hum && hp.y < sp.y){
    drawHum(); drawCat();
  } else {
    drawCat(); if (hum) drawHum();
  }

  drawEffects(t);
  if (window.NEKO_FILM) NEKO_FILM(g);
  drawFlash(t);
  drawPips(beat);
}

/* 只给调试看的路线：同表面青，换表面琥珀 */
function drawRoute(beat){
  g.lineWidth = 1;
  for (const L of LEGS){
    const a = screenPt(L.from), b = screenPt(L.to);
    g.strokeStyle = L.from.s === L.to.s
      ? 'rgba(143,224,207,.35)' : 'rgba(255,217,160,.55)';
    g.setLineDash([5, 6]);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  }
  g.setLineDash([]);
  for (const key in SPOTS){
    const p = screenPt(SPOTS[key]);
    px(p.x - 2, p.y - 2, 5, 5, 'rgba(255,255,255,.35)');
  }
}

function drawEffects(t){
  for (let i = effects.length - 1; i >= 0; i--){
    const e = effects[i];
    const age = t - e.born;
    if (age > 0.5){ effects.splice(i, 1); continue; }
    const k = age / 0.5;
    const p = screenPt({ x: e.x, y: e.y });

    if (e.type === 'ring'){
      const r = 8 + k * 24;
      g.globalAlpha = 1 - k;
      for (let a = 0; a < 12; a++){
        const ang = (a / 12) * Math.PI * 2;
        px(p.x + Math.cos(ang) * r - 1.5, p.y + Math.sin(ang) * r - 1.5,
           3, 3, '#8fe0cf');
      }
      g.globalAlpha = 1;
      if (k < 0.35) px(p.x - 2, p.y - 2, 5, 5, '#ffffff');
    } else if (e.type === 'miss'){
      g.globalAlpha = 1 - k;
      px(p.x - 7, p.y - 1, 15, 3, '#e0777f');
      px(p.x - 1, p.y - 7, 3, 15, '#e0777f');
      g.globalAlpha = 1;
    }
  }
}

function drawFlash(t){
  if (!flashColor || t > flashUntil) return;
  const a = clamp((flashUntil - t) / 0.2, 0, 1) * 0.18;
  g.globalAlpha = a;
  px(0, 0, W, H, flashColor);
  g.globalAlpha = 1;
}

function drawPips(beat){
  const p = ((beat % 4) + 4) % 4;
  const active = Math.floor(p);
  const x = W / 2 - 40, y = H - 26;
  px(x - 6, y - 5, 92, 16, 'rgba(8,8,14,0.55)');
  for (let i = 0; i < 4; i++){
    px(x + i * 20, y, 11, 6, i === active ? '#8fe0cf' : '#555d78');
  }
}

/* ---------- 自动测试 ---------- */
function bot(beat){
  for (const t of TARGETS){
    if (t.hit || t.ev.done) continue;
    if (beat >= t.beat - 0.02){
      t.hit = true;
      t.ev.judged++;
      hit(t);
    }
  }
}

/* ---------- 主循环 ---------- */
let lastT = performance.now() / 1000;

function loop(ts){
  requestAnimationFrame(loop);
  const t = ts / 1000;
  lastT = t;

  if (FREEZE != null){
    if (state !== 'play') start();
    if (state === 'play'){
      updateHUD(FREEZE);
      render(t, FREEZE);
    }
    return;
  }

  if (state === 'play'){
    const beat = songBeat();

    if (PRESS_AT != null && !pressedOnce && beat >= PRESS_AT){
      pressedOnce = true;
      onPress();
    }

    schedule();
    if (BOT) bot(beat);
    update(beat);
    if (beat >= TOTAL) finish();
    render(t, beat);
  } else {
    render(t, (state === 'menu') ? 0 : songBeat());
  }
}

/* ---------- 尺寸 ---------- */
function resize(){
  const pad = 24;
  /* 窗口够大就按整数倍放大（像素不糊）；小窗不跟任意小数缩：
     只取 3/4、2/3、1/2，像素格才不会忽宽忽窄 */
  const fit = Math.min((innerWidth - pad) / W, (innerHeight - pad - 16) / H);
  const k = fit >= 1 ? Math.floor(fit)
          : fit >= 0.75 ? 0.75
          : fit >= 2 / 3 ? 2 / 3
          : 0.5;
  screenEl.style.width = (W * k) + 'px';
  screenEl.style.height = (H * k) + 'px';
  screenEl.style.fontSize = (16 * k) + 'px';
}

addEventListener('resize', resize);
resize();

/* ---------- 输入 ---------- */
addEventListener('keydown', e => {
  if (e.repeat) return;
  if (typeof CALIB !== 'undefined' && CALIB.active()) return;

  if (e.code === 'Space' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD'){
    e.preventDefault();
    if (state === 'play') onPress();
    else if (state === 'menu') start();
  }
});

canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (state === 'play') onPress();
});

/* Esc 暂停 / 失焦保护：时钟按暂停的那一拍钉回去（见 js/pause.js） */
PAUSE.attach({
  overlay,
  canPause: () => state === 'play' && FREEZE == null,
  getBeat: () => songBeat(),
  onPause: () => { state = 'pause'; if (window.COACH) COACH.hide(); },
  onResume: (beat) => {
    state = 'play';
    const nowA = (!NO_AUDIO && Snd.isReady()) ? Snd.now() : 0;
    startAudioT = nowA - beat * BEAT;
    startPerfT  = performance.now() / 1000 - beat * BEAT;
  },
  onRetry: () => start(),
});

document.getElementById('btn').onclick = start;
document.getElementById('cal').onclick = () => CALIB.open();
document.getElementById('cal').textContent = CALIB.label();
DIFF.mount(document.getElementById('diffslot'), BEST_KEY, HARD_NOTE);

/* 菜单背景、?seek= 预览和无头测试都直接读谱面，所以进主循环前先铺一次 */
buildLane();

/* 无头测试 / 演示用 */
if (AUTO || FREEZE != null){
  setTimeout(() => { if (state === 'menu') start(); }, 60);
}

if (QP.get('selftest') === '1'){
  for (const t of TARGETS){
    t.hit = true;
    t.ev.judged++;
    hit(t);
  }
  for (const ev of EVENTS) ev.done = true;
  const s = JUDGE.summary(TARGETS.length);
  document.title = 'SELFTEST hits=' + s.hits + ' missed=' + s.miss +
    ' extra=' + s.extra + ' rank=' + s.rank + ' targets=' + s.total +
    ' events=' + EVENTS.length + ' legs=' + LEGS.length;
} else {
  requestAnimationFrame(loop);
}

})();
