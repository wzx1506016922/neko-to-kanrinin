/* ============================================================
   半額 —— 第二关切片（超市 · 抢便当）

   判定只看一件事：你有没有在「啪」的那一拍出手。
   假动作「嗒」是另一种声音，不按就对了。

   视觉只是确认：店员手上有贴纸 = 真的，手是空的 = 假的。
   闭着眼睛应该也能打，这是这一关的验收标准。
   ============================================================ */
(() => {
'use strict';

/* ---------- 画布 ---------- */
const canvas = document.getElementById('c');
const mainG = canvas.getContext('2d');
mainG.imageSmoothingEnabled = false;
let g = mainG;

const W = 960, H = 540;

/* ---------- 参数 ---------- */
const QP = new URLSearchParams(location.search);
const NO_AUDIO = QP.get('noaudio') === '1';
const BOT      = QP.get('bot') === '1';
const AUTO     = QP.get('auto') === '1';
const DEBUG    = QP.get('debug') === '1';
const FREEZE   = QP.has('freeze') ? parseFloat(QP.get('freeze')) : null;
const PRESS_AT = QP.has('pressat') ? parseFloat(QP.get('pressat')) : null;
const GRAB_DEMO = QP.get('grab') === '1';   // 配合 freeze 看伸手的版面
const SEEK_BAR = Math.max(0, Math.min(CHART_BENTO.totalBars,
                  parseInt(QP.get('seek') || '0', 10) || 0));

const BEAT  = CHART_BENTO.BEAT;        // 0.5 秒
const TOTAL = CHART_BENTO.totalBeats;
const HIT_SEC = () => JUDGE.window;    // 随难度变（菜单里能换），所以每次现取

/* 「有人抢」：唰（她的手伸进来）比 嘭（拍下去）早一整拍，
   和 嘶 → 啪 是同一条规矩。伸手的动作就在 唰 那一下起步，缩回用 0.42 拍。 */
const RIVAL_IN  = 1.00;      // 提前一整拍伸手 —— 和「唰」同一下开始动
const RIVAL_OUT = 0.42;

/* ---------- 版面：横版侧视 ----------
   960×540 原生像素画（和第一关同分辨率，因此细节可以画到 1px）。
   后墙货架平铺，商品正面朝观众；
   柜台前摆一块**斜置展台**（像熟食柜 / 珠宝柜那样朝顾客斜下来），
   五份货摆在斜面上，顶面几乎全朝观众，盒里装什么一眼看得见。
   店员站在柜台后面，顾客从前面伸手进来。 */
const WALL_TOP    = 60;         // 后墙顶，上面是天花的黑
const COUNTER_Y   = 324;        // 台面线：全画面唯一的一条横线
const COUNTER_BOT = 456;        // 柜台正面的下沿

/* 五个便当格：沿台面线等距排开，宽度一致，不用缩放 */
const BENTO_U = [0.19, 0.345, 0.5, 0.655, 0.81];
const BENTO_W = 72;
const BENTO_H = 45;
const BENTO_X = BENTO_U.map(u => Math.round(u * W) - BENTO_W / 2);
const BENTO_SURFACE = COUNTER_Y;          // 便当底边落在台面线上
const BENTO_Y = BENTO_SURFACE - BENTO_H;  // 便当顶

/* 五个格子各摆一样货：全是便当太齐整，也不像打折台。
   货色固定在格子上（不随机）——玩家一局里能记住哪一格是什么，
   而贴纸永远落在同一个位置，所以换了货也认得出该抢哪一格。 */
const GOODS = ['bento', 'veg', 'meat', 'fish', 'fry'];

/* 抢到手的那份货：缩成一个方块，但颜色还是它自己的颜色 */
const GOODS_LOOK = {
  bento: { box: '#241c16', top: '#e6e2d4', a: '#c25a3a', b: '#e8c25a' },
  veg:   { box: '#20261f', top: '#5f8a5a', a: '#7fae73', b: '#4a7344' },
  meat:  { box: '#3a1c1a', top: '#e9dfd2', a: '#c0453f', b: '#e06a5f' },
  fish:  { box: '#1e2a33', top: '#a9bccb', a: '#7f96ae', b: '#93a9bd' },
  fry:   { box: '#2a2118', top: '#e0b862', a: '#c99544', b: '#f0d68a' },
};

const CLERK_FEET = COUNTER_Y + 12;        // 柜台后面的地板；膝盖以下被柜台挡住
const CLERK_DY = CLERK_FEET - 336;        // 店员脚在 336 处

let FIRST_TARGET = 1e9;     // 换谱后重算：困难谱的第一手来得更早

if (BENTO_X.length !== CHART_BENTO.SLOT_COUNT){
  throw new Error('BENTO_X 和 CHART_BENTO.SLOT_COUNT 不一致：' +
    BENTO_X.length + ' vs ' + CHART_BENTO.SLOT_COUNT);
}

/* ---------- 配色 ---------- */
const COL = {
  wall:'#2a2f39', ceil:'#1a1d24', floor:'#191c23',
  light:'#eaf6ea', glow:'#cfe8d0',
  shelf:'#333a46', shelfIn:'#272d38', shelfEdge:'#3a4050',
  shelfTop:'#434b5a', shelfLip:'#566070', shelfGap:'#151b24',
  table:'#877253', tableHi:'#b9a47a', tableFront:'#4b3f33', tableSeam:'#42372d',
  box:'#241c16', boxIn:'#3a2a1e',
  rice:'#e6e2d4', riceShade:'#c2bdad',
  food:'#c25a3a', egg:'#e8c25a', green:'#5f8a5a',
  sticker:'#f7f7f7', stickerRed:'#e8384f',
  shirt:'#2f3d5c', apron:'#dfe3e8', apronShade:'#bfc5cd', sleeve:'#98a2b3',
  skin:'#e8b98e', cap:'#33405e', ink:'#20202a',
  you:'#12141c', youHi:'#1d2230',
  ok:'#8fe0cf', bad:'#e0777f',
};
/* 来抢的人：靠衣服和头发的颜色区分，反正手上的活都一样 */
const RIVAL = {
  aunt:  { sleeve: '#7a3f5c', arm: '#8f4f69', cuff: '#b98aa2',
           hair: '#4e3d48', hand: '#e6b189' },
  uncle: { sleeve: '#4c5747', arm: '#5d6b57', cuff: '#7d8a71',
           hair: '#2f3630', hand: '#d9a97f' },
};

/* ---------- 精灵表（nanoimg 生成，和考试关同一套）----------
   图没加载完就继续走下面代码画的旧版本，判定和 HUD 都不依赖图。 */
function loadSheet(src){
  const im = new Image();
  const o = { img: im, ready: false };
  im.onload = () => { o.ready = true; };
  im.src = src;
  return o;
}
const CLERK_SHEET = loadSheet('art/clerk-sheet.png');
const AUNT_SHEET  = loadSheet('art/aunt-sheet.png');
const UNCLE_SHEET = loadSheet('art/uncle-sheet.png');

/* 店员 3×2（格 200×190）：脸中心对齐 (100,65)，头顶就是 136、台面线 324。
   每格「手」的坐标在格内 —— 抬手时贴纸画在这只手上。 */
const CLERK_CELL = { w: 200, h: 190, x: -100, y: 136 };
const CLERK_HAND = [
  [139.3, 169.8],   // 0 垂手
  [44.8, 81.7],     // 1 抬到胸口
  [41.0, 47.9],     // 2 举到耳边
  [108.4, 125.2],   // 3 横过腰拍下
  [137.8, 153.3],   // 4 垂手（备用）
  [38.9, 46.6],     // 5 举着（备用）
];

/* 顾客 2~3 帧横排（格子已经是游戏尺寸）。anchor = 伸手帧的手：
   游戏里把这一格画在 (tx-anchor, 297-hy) 上，手就正好压在便当上。
   两帧的身体位置都按 anchor 钉死（不随帧跳），换帧时动的只有手和货。 */
const RIVAL_SHEET = {
  /* 收手（抢到了）：大妈换成攥拳那一帧（手离得近，货正好被拳头收住）；
     大叔的拳头贴在胸口，离伸手位太远，换成攥拳就要看见整只人往右一跳，
     所以他收手还是用张开的手 —— 货压在手心，和代码画版一样。
     被你抢了（recoil）：两个人都是攥拳的空手往胸前一缩。 */
  aunt:  { sheet: AUNT_SHEET, w: 387, h: 378, anchor: 335,
           reach: { f: 0, hx: 335, hy: 154 },
           take:  { f: 1, hx: 306, hy: 158 },
           fist:  { f: 1, hx: 306, hy: 158 } },
  uncle: { sheet: UNCLE_SHEET, w: 352, h: 400, anchor: 275,
           reach: { f: 0, hx: 275, hy: 186 },
           take:  { f: 0, hx: 275, hy: 186 },
           fist:  { f: 1, hx: 185, hy: 207 } },
};

/* ---------- 运行时 ---------- */
let state = 'menu';            // menu | play | result
let nextEighth = 0;
let startAudioT = 0, startPerfT = 0;

let hits = 0, missed = 0, combo = 0, bestCombo = 0, whiffs = 0, grabbed = 0;
let stolen = 0;                // 被别人抢走的份数
let skipped = 0;               // ?seek= 跳过的判定点，不算进分母
let flashColor = null, flashUntil = 0;

let grabAt = -9, grabX = 0;    // 出手动画
let glanceAt = -9;             // 店员抬头看你
let effects = [];

/* 五个格子的状态：full / empty / stuck / marked / taken
     full   货在，没贴纸
     marked 贴纸拍下去了，但这份还有人要抢 —— 胜负在「嘭」那一拍才分
     stuck  你没抢到，贴纸留在货上
     empty  你抢到了
     taken  被大妈 / 大叔抢走了，台面剩半张撕下来的红贴纸 */
const slots = BENTO_X.map((_, i) => ({
  state: 'full', until: 0, kind: GOODS[i % GOODS.length],
}));

let TARGETS = [];
let FIRST_STRIKE = null;

/* 按当前难度换谱：CHART_BENTO.use() 之后重建本关的目标表和第一手。
   菜单里换难度、结算里点「再来一次」都会经过 start() → buildLane()，
   不需要刷新页面。拍长和总小节数两张谱一样，TOTAL / 段落都不用动。 */
function buildLane(){
  CHART_BENTO.use(JUDGE.chartName);
  TARGETS = CHART_BENTO.targets.map((s, i) => {
    const t = {
      beat: s.beat, kind: s.kind, strike: s, slot: s.slot,
      hit: false, done: false, i,
    };
    s.rt = t;                 // 反向指回去，画别人的手时要用
    return t;
  });
  FIRST_TARGET = CHART_BENTO.targets.length
    ? CHART_BENTO.targets[0].beat : 1e9;
  FIRST_STRIKE = CHART_BENTO.strikes[0];
}

/* ---------- DOM ---------- */
const screenEl = document.getElementById('screen');
const overlay  = document.getElementById('overlay');
const secEl    = document.getElementById('sec');
const comboEl  = document.getElementById('combo');
const messEl   = document.getElementById('mess');
const barEl    = document.getElementById('barfill');
const beatEl   = document.getElementById('beat');

/* ---------- 画图小工具 ---------- */
function px(x, y, w, h, c){
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function ellipseFill(cx, cy, rx, ry, c, step){
  step = step || 2;
  g.fillStyle = c;
  const x0 = Math.round(cx), y0 = Math.round(cy);
  for (let y = -ry; y < ry; y += step){
    const yy = y + step / 2;
    const half = rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry)));
    g.fillRect(Math.round(x0 - half), y0 + Math.round(y), Math.round(half * 2), step);
  }
}
/* 胳膊 / 腿：沿线段堆 1px 横条，收一点锥度。960 分辨率下边缘是圆的，
   不再是 320 时代一串方块。 */
function limb(x0, y0, x1, y1, w, c){
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const n = Math.max(2, Math.round(len / 2));
  g.fillStyle = c;
  for (let i = 0; i <= n; i++){
    const p = i / n;
    const r = Math.max(1, (w / 2) * (1 - p * 0.24));
    const cx = x0 + (x1 - x0) * p, cy = y0 + (y1 - y0) * p;
    for (let dy = -r; dy <= r; dy += 1){
      const half = Math.sqrt(Math.max(0, r * r - dy * dy));
      g.fillRect(Math.round(cx - half), Math.round(cy + dy), Math.round(half * 2), 1);
    }
  }
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = p => p * p * (3 - 2 * p);

/* 上宽下窄的一片布 / 一块身子：一行 2px 地收，边缘才是软的，
   不是一摞宽度不同的矩形。 */
function taper(cx, y0, y1, w0, w1, c, insetBot){
  g.fillStyle = c;
  const h = y1 - y0;
  for (let i = 0; i < h; i += 2){
    const t = i / h;
    let w = Math.round(w0 + (w1 - w0) * t);
    if (insetBot && i > h - insetBot){
      const q = (i - (h - insetBot)) / insetBot;
      w -= Math.round(q * q * 10);
    }
    g.fillRect(Math.round(cx - w / 2), y0 + i, w, 2);
  }
}

/* 用圆片叠出软一点的边，代替硬直角（只用在不太大的地方） */
function shadeEdge(x, y, w, h, c){
  g.globalAlpha = 1;
  px(x, y, w, 1, c);
  px(x, y + h - 1, w, 1, c);
}

/* ============================================================
   音频调度
   ============================================================ */

const ROOTS  = [87.31, 73.42, 98.00, 65.41];           // Fmaj7 Dm7 Gm7 C7
const CHORDS = [
  [174.61, 220.00, 261.63],
  [146.83, 174.61, 220.00],
  [196.00, 233.08, 293.66],
  [130.81, 164.81, 196.00],
];

function schedule(){
  if (!Snd.isReady() || NO_AUDIO) return;
  const horizon = Snd.now() + 0.20;
  while (startAudioT + (nextEighth * 0.5) * BEAT < horizon){
    const beat = nextEighth * 0.5;
    scheduleBeat(beat, startAudioT + beat * BEAT);
    nextEighth++;
  }
}

function scheduleBeat(beat, at){
  const bar = Math.floor(beat / 4);
  const inBar = beat - bar * 4;
  const sec = CHART_BENTO.sectionAtBeat(beat);

  /* ---- 谱面本体：嘶 / 啪 / 嗒 ---- */
  const evs = CHART_BENTO.AT.get(beat);
  let cueBeat = false;          // 这一拍上有「别人伸手 / 她拍下去」
  if (evs){
    for (const e of evs){
      // 撕纸的亮 / 闷 = 手上有 / 没有贴纸 —— 预告那一拍就分得出真假
      if (e.kind === 'tear')       e.armed ? Snd.tear(at, 0.95) : Snd.tearEmpty(at, 1);
      else if (e.kind === 'slap')  Snd.slap(at, 1);
      else if (e.kind === 'tock')  Snd.tock(at, 1);
      else if (e.kind === 'far')   Snd.slap(at, 0.85, 1);   // 远处，闷
      else if (e.kind === 'reach') { Snd.reach(at, 1); cueBeat = true; }  // 别人的手伸进来
      else if (e.kind === 'shove') { Snd.shove(at, 0.90); cueBeat = true; } // 她的手拍下去
    }
  }

  /* ---- 音乐层 ----
     提示音那一拍要让开：底鼓 / 收银机 和唰、嘭 落在同一瞬间，
     它们一响，提示音就被编进鼓组里了 —— 听得见，但不像「有件事要发生」。 */
  // 底鼓：荧光灯下的一点点心跳
  if (!cueBeat && (inBar === 0 || inBar === 2)) Snd.kick(at, 0.34);

  // 贝斯（第 4 小节进门）
  if (sec.layer >= 1){
    if (inBar === 0) Snd.bass(at, ROOTS[bar % 4], 0.5, 0.34);
    if (inBar === 2) Snd.bass(at, ROOTS[bar % 4] * 1.5, 0.3, 0.24);
  }

  // 吉他在反拍上，和你的正拍错开
  if (sec.layer >= 1 && (inBar === 1.5 || inBar === 3.5)){
    const ch = CHORDS[bar % 4];
    Snd.pluck(at, ch[(bar + (inBar === 3.5 ? 2 : 1)) % 3], 0.055);
  }

  // 收银机当踩镲
  if (!cueBeat && sec.layer >= 2 && inBar === 3) Snd.beep(at, 0.6);

  // 沙锤：反拍八分
  if (inBar === 1.5 || inBar === 3.5) Snd.hat(at, 0.10);
}

/* ============================================================
   时钟 / 输入 / 判定
   ============================================================ */

function songBeat(){
  if (!NO_AUDIO && Snd.isReady()) return (Snd.now() - startAudioT) / BEAT;
  return (performance.now() / 1000 - startPerfT) / BEAT;
}

function onPress(){
  if (state !== 'play') return;
  const beat = songBeat();

  // 前奏里随便按不算数——还没轮到你
  if (beat < FIRST_TARGET - 1.2) return;

  let best = null, bd = Infinity, bdelta = 0;
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    const d = JUDGE.delta((beat - t.beat) * BEAT);
    const a = Math.abs(d);
    if (a < bd){ bd = a; bdelta = d; best = t; }
  }

  if (best && bd <= HIT_SEC()) hit(best, bdelta);
  else whiff();
}

function hit(t, d){
  JUDGE.judge(d || 0);
  t.hit = true;
  hits++;
  combo++;
  bestCombo = Math.max(bestCombo, combo);

  const now = performance.now() / 1000;
  grabAt = now;
  grabX = BENTO_X[t.slot] + BENTO_W / 2;

  // 抢：别人先伸手，你得在她前面拍下去
  if (t.kind === 'shove'){
    grabbed++;
    if (!NO_AUDIO) Snd.shove(Snd.now(), 1.05);
    slots[t.slot].state = 'empty';
    slots[t.slot].until = now + 0.8;
    effects.push({ x: grabX, y: BENTO_Y + 18, born: now, kind: 'grab' });
    return;
  }

  if (!NO_AUDIO) Snd.slap(Snd.now(), 1.05);

  // 后面还有人抢的这份，先别收走 —— 胜负在 嘭 那一拍才分。
  // 但贴纸要留在货上（marked）：从店员拍下去到她伸手，中间隔着两拍，
  // 台面得看得出「这一份被标了」，不然贴着贴纸的一份在画面上是隐形的。
  if (t.strike.contest){
    slots[t.slot].state = 'marked';
    slots[t.slot].until = now + 4;
    return;
  }

  grabbed++;
  slots[t.slot].state = 'empty';
  slots[t.slot].until = now + 0.8;

  effects.push({ x: grabX, y: BENTO_Y + 18, born: now, kind: 'grab' });
}

function whiff(){
  combo = 0;
  whiffs++;
  JUDGE.countExtra();
  glanceAt = performance.now() / 1000;
  if (!NO_AUDIO) Snd.swish(Snd.now());
  flash('bad', 0.10);
}

function miss(t){
  t.done = true;
  missed++;
  JUDGE.countMiss();
  combo = 0;

  const now = performance.now() / 1000;

  if (t.kind === 'shove'){
    // 没抢到：这份归大妈 / 大叔了
    stolen++;
    slots[t.slot].state = 'taken';
    slots[t.slot].until = now + 3;
  } else {
    slots[t.slot].state = 'stuck';
    slots[t.slot].until = now + 4;
  }

  effects.push({ x: BENTO_X[t.slot] + 27, y: BENTO_Y + 12, born: now, kind: 'miss' });
  flash('bad', 0.16);
}

function flash(kind, dur){
  flashColor = kind === 'bad' ? COL.bad : COL.ok;
  flashUntil = performance.now() / 1000 + dur;
}

/* ============================================================
   开始 / 结算
   ============================================================ */

function resetAll(){
  for (const t of TARGETS){ t.hit = false; t.done = false; }

  hits = 0; missed = 0; combo = 0; bestCombo = 0; whiffs = 0; grabbed = 0; stolen = 0;
  skipped = 0;
  JUDGE.reset();
  grabAt = -9; glanceAt = -9;
  effects = [];
  flashColor = null; flashUntil = 0;
  slots.forEach(s => { s.state = 'full'; s.until = 0; });

  const seekBeat = SEEK_BAR * 4;
  for (const t of TARGETS){
    if (t.beat < seekBeat){ t.hit = true; t.done = true; skipped++; }
  }
}

function start(){
  if (state === 'play') return;

  // 菜单里可能刚换过难度：困难是另一张谱
  buildLane();

  if (!NO_AUDIO){
    try {
      Snd.init();
      if (Snd.ctx.state === 'suspended') Snd.ctx.resume();
    } catch (_){}
  }

  resetAll();

  const lead = 0.45;
  const seekBeat = SEEK_BAR * 4;
  const nowA = (!NO_AUDIO && Snd.isReady()) ? Snd.now() : 0;

  startAudioT = nowA + lead - seekBeat * BEAT;
  startPerfT  = performance.now() / 1000 + lead - seekBeat * BEAT;
  nextEighth  = Math.floor(seekBeat * 2);

  state = 'play';
  overlay.classList.remove('show');
  if (AUTO || FREEZE != null) overlay.style.display = 'none';
  updateHUD(songBeat());
}

function result(){
  return JUDGE.summary(TARGETS.length - skipped);
}

function finish(){
  state = 'result';
  if (window.COACH) COACH.hide();
  showResult();
}

/* 最高评价（中转房间读取） */
const BEST_KEY = 'neko.best.bento';

/* 困难谱的「坏消息」：菜单 / 结算的难度条下面显示 */
const HARD_NOTE = '困难谱是另一张：落手也会在半拍上。预告仍然只早一整拍——数准那一拍，别等两拍。';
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

function showResult(){
  const s = result();
  saveBest(s.rank);
  overlay.innerHTML = `
    <h1 class="rank rank-${s.rank}">${s.rank}</h1>
    <p class="sub">打烊前 · 抢到的都在这儿了</p>
    <div class="stats">
      ${JUDGE.statsHTML(s)}
      <div><span>抢到</span><b>${grabbed} 份</b></div>
      <div><span>被抢走</span><b>${stolen} 份</b></div>
      <div><span>最多连击</span><b>${bestCombo}</b></div>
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

/* ============================================================
   每帧更新
   ============================================================ */

function update(beat, dt){
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (beat > t.beat + HIT_SEC() / BEAT) miss(t);
  }

  const now = performance.now() / 1000;
  for (const s of slots){
    if (s.state !== 'full' && now > s.until) s.state = 'full';
  }
  // 兜底：台面上一个便当都不剩了就直接补货，别让柜台空着
  if (slots.every(s => s.state === 'empty')){
    for (const s of slots){ s.state = 'full'; s.until = 0; }
  }

  effects = effects.filter(e => now - e.born < 0.5);
  updateHUD(beat);
}

/* ---------- 教学卡（只在「教学」难度出现） ----------
   预告音（嘶 / 唰）永远在落手前一整拍，所以卡片有完整一拍可读；
   正式的落手是 slap/shove，假的是 tock/far。
   正式难度整张卡不出现。 */
const COACH_TAG = {
  slap: '嘶 · 亮（有贴纸）',
  tock: '嘶 · 闷（手是空的）',
  far: '嘶 · 远',
  shove: '唰 · 有人伸手',
};
const COACH_ACT = {
  slap: '下一拍 · 按（啪）',
  tock: '下一拍 · 别按（嗒）',
  far: '下一拍 · 别抢（远景）',
  shove: '下一拍 · 按（嘭）',
};
const COACH_HINT = {
  slap: '空格，抢这一下',
  tock: '她手上没有贴纸',
  far: '这一下太远，抢不到',
  shove: '空格，把这份抢回来',
};
const COACH_STYLE = {
  slap: 'tap', tock: 'fake', far: 'fake', shove: 'tap',
};
const COACH_FLASH = {
  slap: '抢到！', tock: '别按 ✓', far: '别抢 ✓', shove: '抢回来！',
};

function updateCoach(beat){
  if (!window.COACH || !COACH.isOn()){
    if (window.COACH) COACH.hide();
    return;
  }

  const strikes = CHART_BENTO.allStrikes;

  /* 落手拍刚过：确认一下。没抢到也能看见「别按 ✓」。 */
  for (const s of strikes){
    if (beat >= s.beat && beat < s.beat + 0.3){
      const kind = s.kind;
      if (kind === 'slap' || kind === 'shove'){
        if (s.rt && s.rt.hit){
          COACH.show('tap', COACH_TAG[kind], COACH_FLASH[kind], '', 0);
        } else {
          COACH.hide();
        }
      } else {
        COACH.show('fake', COACH_TAG[kind], COACH_FLASH[kind], '', 0);
      }
      return;
    }
  }

  /* 预告这一拍：条走完就是落手 */
  let w = null;
  for (const s of strikes){
    if (s.beat - 1 <= beat) w = s;
    else break;
  }
  if (w && beat < w.beat){
    const kind = w.kind;
    COACH.show(COACH_STYLE[kind], COACH_TAG[kind], COACH_ACT[kind], COACH_HINT[kind],
      (beat - (w.beat - 1)) / Math.max(0.001, 1));
    return;
  }

  COACH.hide();
}

function updateHUD(beat){
  const sec = CHART_BENTO.sectionAtBeat(beat);
  const inFake = sec.name === 'fake';

  secEl.textContent = inFake ? '看手' : (sec.label || '');

  comboEl.textContent = combo > 1 ? combo : '';
  messEl.textContent = grabbed ? '抢到 ' + grabbed : '';
  barEl.style.width = clamp(beat / TOTAL, 0, 1) * 100 + '%';

  beatEl.textContent = '';
  beatEl.dataset.beat = Math.floor(((beat % 4) + 4) % 4);
  updateCoach(beat);

  if (DEBUG){
    const e = nextStrike(beat);
    secEl.textContent =
      'b ' + beat.toFixed(2) +
      ' · ' + (e ? e.kind + '@' + e.beat : '-') +
      ' · 空抢 ' + whiffs;
    secEl.classList.remove('danger');
  }
}

/* ============================================================
   舞台状态（店员 / 手）
   ============================================================ */

function nextStrike(beat){
  for (const s of CHART_BENTO.strikes){
    if (s.beat >= beat - 0.001) return s;
  }
  return null;
}
function prevStrike(beat){
  let p = null;
  for (const s of CHART_BENTO.strikes){
    if (s.beat <= beat + 0.001) p = s;
    else break;
  }
  return p;
}

function nextShove(beat){
  for (const s of CHART_BENTO.shoves){
    if (s.beat >= beat - 0.001) return s;
  }
  return null;
}
function prevShove(beat){
  let p = null;
  for (const s of CHART_BENTO.shoves){
    if (s.beat <= beat + 0.001) p = s;
    else break;
  }
  return p;
}

/** 店员此刻的姿态 */
function clerkPose(beat){
  const nx = nextStrike(beat);
  const pv = prevStrike(beat);

  // ---- 位置：从上一格走向下一格 ----
  let slotF = nx ? nx.slot : (pv ? pv.slot : 0);
  if (nx && pv && nx.beat > pv.beat){
    const t = clamp((beat - pv.beat) / (nx.beat - pv.beat), 0, 1);
    slotF = pv.slot + (nx.slot - pv.slot) * Math.sin(t * Math.PI / 2);
  }
  const cx = sceneX(slotF);

  // ---- 抬手：从「嘶」开始，到落手为止 ----
  const restX = cx + 42, restY = BENTO_SURFACE - 8;
  let handX = restX, handY = restY;
  let sticker = false;
  let raise = 0;                             // 抬手进度：精灵表用它挑帧

  if (nx && nx.windTear && beat >= nx.windTear.beat){
    const span = nx.beat - nx.windTear.beat;
    // 前半程抬起，后半程举着不动——要留出能看清的时间
    const up = span > 0
      ? smooth(clamp((beat - nx.windTear.beat) / span * 2, 0, 1))
      : 1;
    handX = restX + 18 * up;
    handY = restY - 168 * up;
    raise = up;
    // 真动作手上捏着贴纸；假动作手是空的
    sticker = (nx.kind === 'slap');
  }

  // ---- 落手：真动作拍在便当上，假动作拍在便当旁边的台面上 ----
  let empty = false;
  let slam = false;
  if (pv && beat - pv.beat < 0.16){
    const k = 1 - (beat - pv.beat) / 0.16;
    empty = (pv.kind === 'tock');
    slam = true;
    const tx = empty ? sceneX(pv.slot) + 45 : sceneX(pv.slot);
    const ty = empty ? BENTO_SURFACE - 6 : BENTO_Y + 18;
    handX = restX + (tx - restX) * k;
    handY = restY + (ty - restY) * k;
    sticker = false;
  }

  const bob = Math.round(Math.sin(beat * Math.PI) * 2);
  return { cx, handX, handY, sticker, empty, raise, slam, bob, strike: nx, prev: pv };
}

/** 店员现在该用精灵表的哪一格 */
function clerkFrame(pose){
  if (pose.slam && !pose.empty) return 3;   // 真动作：横过腰拍在便当上
  if (pose.raise >= 0.45) return 2;        // 举到耳边（捏着贴纸那一下）
  if (pose.raise > 0) return 1;            // 抬到胸口
  return 0;                                 // 垂手（假动作也落回这一帧）
}

function sceneX(slotF){
  const a = BENTO_X[0] + BENTO_W / 2;
  const b = BENTO_X[BENTO_X.length - 1] + BENTO_W / 2;
  return a + (b - a) * (slotF / (BENTO_X.length - 1));
}

/* ============================================================
   渲染
   ============================================================ */

/* ---------- 后墙货架 ----------
   平铺的三层货架。商品站在架沿上、正面朝观众：纸盒 / 罐子 / 瓶子 / 纸箱
   四种轮廓 + 正标 + 顶面接光 + 侧面暗面 + 空档。
   （斜面是柜台上那块展台的事，后墙保持水平，台面才跳出来。） */
const SHELF_X0 = 24, SHELF_X1 = W - 24;
const SHELF_BASE = [138, 204, 270];       // 三层架沿

/* 每层怎么摆：同一种货连着排几个，组与组之间留空。
   整排一模一样的小方块最假 —— 分组之后，眼睛先看到「一组一组」，
   再顺着组标签读到品类，才会有逛货架的感觉。 */
const SHELF_GROUPS = [
  [['can',4], ['box',4], ['bottle',5], ['small',4], ['carton',3], ['can',4]],
  [['box',3], ['carton',3], ['can',5], ['bottle',4], ['small',3], ['box',3]],
  [['bottle',4], ['box',4], ['can',5], ['small',4], ['carton',3], ['box',3]],
];

function drawShelves(){
  const top = WALL_TOP + 6;               // 66 柜顶
  const plinthTop = SHELF_BASE[2] + 9;    // 279 最下层架沿的下沿

  // ---- 柜体：背板、左右立柱、顶檐 ----
  px(SHELF_X0, top, SHELF_X1 - SHELF_X0, plinthTop - top, COL.shelf);
  px(SHELF_X0 - 3, top - 3, SHELF_X1 - SHELF_X0 + 6, 3, '#3a4150');
  px(SHELF_X0 - 3, top - 3, SHELF_X1 - SHELF_X0 + 6, 1, '#59627a');   // 顶檐接光
  px(SHELF_X0, top, 12, plinthTop - top, '#333947');                  // 左立柱
  px(SHELF_X1 - 12, top, 12, plinthTop - top, '#333947');
  px(SHELF_X0, top, 3, plinthTop - top, 'rgba(255,255,255,.06)');
  px(SHELF_X1 - 3, top, 3, plinthTop - top, 'rgba(0,0,0,.30)');
  px(SHELF_X0 + 9, top, 3, plinthTop - top, 'rgba(0,0,0,.35)');
  px(SHELF_X1 - 12, top, 3, plinthTop - top, 'rgba(0,0,0,.35)');

  // ---- 底座：最下层货架到台面之间的踢脚 ----
  px(SHELF_X0, plinthTop, SHELF_X1 - SHELF_X0, COUNTER_Y - plinthTop, '#20242d');
  px(SHELF_X0, plinthTop, SHELF_X1 - SHELF_X0, 3, '#2c313d');
  for (let x = SHELF_X0 + 90; x < SHELF_X1 - 12; x += 132){
    px(x, plinthTop + 3, 3, COUNTER_Y - plinthTop - 3, 'rgba(0,0,0,.22)');
  }
  px(SHELF_X0, COUNTER_Y - 3, SHELF_X1 - SHELF_X0, 3, 'rgba(0,0,0,.35)');

  // ---- 每层腔体：上沿接灯、近底板压暗、背光 ----
  for (let r = 0; r < 3; r++){
    const base = SHELF_BASE[r];
    const cavTop = r === 0 ? top + 3 : SHELF_BASE[r - 1] + 9;
    const cavH = base - 12 - cavTop;
    px(SHELF_X0 + 12, cavTop, SHELF_X1 - SHELF_X0 - 24, cavH, COL.shelfIn);
    px(SHELF_X0 + 12, cavTop, SHELF_X1 - SHELF_X0 - 24, 6, 'rgba(214,228,226,.05)');
    px(SHELF_X0 + 12, cavTop + 6, SHELF_X1 - SHELF_X0 - 24, 3, 'rgba(214,228,226,.02)');
    px(SHELF_X0 + 12, base - 21, SHELF_X1 - SHELF_X0 - 24, 9, 'rgba(0,0,0,.22)');

    // 灯管正下方的背光：一层层窄到宽的暗光，商品才像被灯照着
    for (const lx of [288, 672]){
      for (let i = 0; i < 12; i++){
        const w = 26 + i * 6;
        g.globalAlpha = 0.012;
        px(lx - w / 2, cavTop + 1, w, cavH - 2, COL.glow);
      }
      g.globalAlpha = 1;
    }

    // 竖向拼板缝（只留在腔体里，被架板挡住上下两头）
    for (let x = SHELF_X0 + 90; x < SHELF_X1 - 12; x += 132){
      px(x, cavTop, 3, cavH, 'rgba(0,0,0,.10)');
      px(x + 3, cavTop, 1, cavH, 'rgba(255,255,255,.03)');
    }
  }

  // ---- 架板：浅色顶面 + 前棱 + 板下暗面（后墙货架始终是平的）----
  for (let r = 0; r < 3; r++){
    const base = SHELF_BASE[r];
    px(SHELF_X0 + 9, base - 12, SHELF_X1 - SHELF_X0 - 18, 12, COL.shelfTop);
    px(SHELF_X0 + 9, base - 12, SHELF_X1 - SHELF_X0 - 18, 1, 'rgba(255,255,255,.12)');
    px(SHELF_X0 + 9, base - 9, SHELF_X1 - SHELF_X0 - 18, 3, 'rgba(255,255,255,.03)');
    px(SHELF_X0 + 6, base, SHELF_X1 - SHELF_X0 - 12, 9, COL.shelfLip);
    px(SHELF_X0 + 6, base + 1, SHELF_X1 - SHELF_X0 - 12, 3, '#5c6474');
    px(SHELF_X0 + 9, base + 3, SHELF_X1 - SHELF_X0 - 18, 1, 'rgba(20,24,30,.55)');
    px(SHELF_X0 + 6, base + 9, SHELF_X1 - SHELF_X0 - 12, 6, COL.shelfGap);
    px(SHELF_X0 + 9, base + 9, SHELF_X1 - SHELF_X0 - 18, 1, 'rgba(255,242,214,.18)');

    // 灯管落在架板上的暖光：商品之间露出来的那几段板面
    g.globalAlpha = .10;
    for (const lx of [288, 672]) ellipseFill(lx, base - 7, 140, 4, '#fff6e4');
    g.globalAlpha = 1;

    // 架沿的小价签：小白条，偶尔一条黄的促销签
    for (let i = 0; i < 14; i++){
      const x = SHELF_X0 + 42 + i * 66;
      const promo = (r * 5 + i) % 6 === 4;
      px(x, base + 4, 21, 3, promo ? '#d8b85e' : '#c4cad6');
      px(x + 3, base + 5, 12 + (i % 3) * 3, 1, 'rgba(60,60,70,.60)');
      if (promo) px(x + 15, base + 4, 3, 3, '#8a5a1e');
    }
  }

  for (let r = 0; r < 3; r++) drawShelfGoods(SHELF_BASE[r], r);
}

/* 货架上的商品：底部踩在架沿上，正面 / 顶面 / 侧面都画出来。
   同组货以 4px 间距挨着摆，组尾留 20 多像素的空档。 */
function drawShelfGoods(base, r){
  let x = SHELF_X0 + 30;
  const groups = SHELF_GROUPS[r];
  for (let gi = 0; gi < groups.length; gi++){
    const kind = groups[gi][0], n = groups[gi][1];
    const groupX0 = x;
    for (let i = 0; i < n; i++){
      const v = (r * 7 + gi * 5 + i * 3) % 6;
      if (kind === 'box'){
        const w = 27 + (i % 2) * 3;
        const h = 36 + (i % 3) * 3 + (v === 0 ? 6 : 0);
        const pal = [
          ['#5a4a6c', '#cfc6b0', '#6d5c81'],
          ['#5c4a36', '#e6dcc4', '#705c42'],
          ['#4d5b6e', '#c6d0dc', '#5d6c80'],
          ['#5e5a40', '#ddd6b6', '#77704c'],
        ][(gi + i * 2 + r) % 4];
        drawPackBox(x, base, w, h, pal[0], pal[1], pal[2], (gi * 2 + i + r) % 4);
        x += w + 4;
      } else if (kind === 'can'){
        const w = 24 + (i % 2) * 3;
        const h = 27 + (i % 3) * 2;
        const pal = [
          ['#46556b', '#9db0c6', '#d2d9dc'], ['#6b4a44', '#d8b9a8', '#e8dcc8'],
          ['#4e5b48', '#c8d3b0', '#dfe2c8'], ['#54465e', '#b1a3bd', '#d8cfd8'],
        ][(gi + i + r) % 4];
        drawPackCan(x, base, w, h, pal[0], pal[1], pal[2], (gi + r) % 2);
        x += w + 4;
      } else if (kind === 'bottle'){
        const body = ['#3a4a3d', '#4a3f2e', '#33414a'][(gi + i + r) % 3];
        drawPackBottle(x, base, body, '#d6cdb0', (gi + i + r) % 2);
        x += 21;
      } else if (kind === 'carton'){
        drawPackCarton(x, base, 30, 33, '#8a6a48', (gi + r) % 2);
        x += 34;
      } else {                                  // small：窄一点的纸盒
        drawPackBox(x, base, 24, 30, '#44505e', '#b9c2cc', '#55647a', (gi + i + r) % 4);
        x += 28;
      }
      if (x > SHELF_X1 - 36) return;
    }
    // 组尾的价签
    const tw = Math.min(27, Math.max(15, x - groupX0 - 8));
    px(groupX0 + 3, base + 4, tw, 3, gi % 4 === 2 ? '#d8b85e' : '#cfd4de');
    px(groupX0 + 6, base + 5, tw - 6, 1, 'rgba(60,60,70,.55)');
    x += 20 + (gi % 2) * 6;
  }
}

/** 纸盒：正面标签分四种版式（色带 / 大标 / 横条 / 条码），
    标签用包装的顶面颜色当主色，一眼能分出不同品类。 */
function drawPackBox(x, y, w, h, body, label, top, style){
  const ty = y - h;
  px(x, ty, w, h, body);
  px(x, ty, w, 4, top || 'rgba(255,255,255,.06)');            // 顶面
  px(x, ty, w, 1, 'rgba(255,255,255,.20)');
  px(x, ty + 4, w, 1, 'rgba(0,0,0,.14)');
  px(x, ty, 2, h, 'rgba(255,255,255,.07)');                   // 左棱
  px(x + w - 3, ty, 3, h, 'rgba(0,0,0,.28)');                 // 右棱
  px(x + w - 4, ty + 1, 1, h - 2, 'rgba(255,255,255,.08)');
  // 正面的标签
  const ly = ty + 9;
  const bc = top || 'rgba(80,70,60,.55)';
  if (style === 0){
    px(x + 3, ly, w - 6, 15, label);
    px(x + 3, ly, w - 6, 3, bc);
    px(x + 6, ly + 5, w - 12, 2, 'rgba(40,36,46,.62)');
    px(x + 6, ly + 10, Math.round((w - 12) * 0.7), 2, 'rgba(40,36,46,.36)');
  } else if (style === 1){
    px(x + 2, ly, w - 4, 18, label);
    px(x + 2, ly, w - 4, 1, 'rgba(255,255,255,.42)');
    px(x + 4, ly + 3, 7, 7, bc);
    px(x + 13, ly + 4, w - 17, 2, 'rgba(40,36,46,.62)');
    px(x + 4, ly + 12, w - 8, 2, 'rgba(40,36,46,.32)');
  } else if (style === 2){
    px(x, ly, w, 5, bc);
    px(x, ly + 1, w, 1, 'rgba(255,255,255,.18)');
    px(x + 3, ly + 8, w - 6, 8, label);
    px(x + 5, ly + 10, w - 10, 2, 'rgba(40,36,46,.55)');
    px(x + 5, ly + 14, w - 14, 1, 'rgba(40,36,46,.30)');
  } else {
    px(x + 3, ly, w - 6, 15, label);
    px(x + 5, ly + 2, w - 10, 2, 'rgba(40,36,46,.55)');
    for (let i = 0; i < 5; i++) px(x + 5 + i * 3, ly + 10, 1, 3, 'rgba(40,36,46,.55)');
    px(x + 5, ly + 6, Math.round((w - 10) * 0.5), 1, 'rgba(40,36,46,.28)');
  }
  // 底部的接触阴影
  px(x + 2, y - 3, w - 4, 3, 'rgba(0,0,0,.28)');
  px(x + 4, y - 4, w - 8, 1, 'rgba(0,0,0,.15)');
}

/** 罐子：短圆柱。顶面亮一圈，罐身一道高光，标签带 + 小回收标 */
function drawPackCan(x, y, w, h, body, rim, label, style){
  px(x, y - h, w, h, body);
  // 圆柱的两侧
  px(x + 2, y - h + 4, 4, h - 6, 'rgba(255,255,255,.10)');
  px(x + w - 6, y - h + 3, 4, h - 5, 'rgba(0,0,0,.24)');
  // 顶/底金属边
  ellipseFill(x + w / 2, y - h + 3, Math.max(3, w / 2 - 1), 3, rim);
  ellipseFill(x + w / 2, y - h + 3, Math.max(2, w / 2 - 4), 2, 'rgba(0,0,0,.16)');
  px(x + 2, y - h + 1, w - 4, 1, 'rgba(255,255,255,.24)');
  ellipseFill(x + w / 2, y - 3, Math.max(3, w / 2 - 1), 3, 'rgba(0,0,0,.20)');
  // 标签带
  const ly = y - h + Math.round(h * 0.42);
  const lh = Math.round(h * 0.34);
  px(x + 1, ly, w - 2, lh, label);
  px(x + 1, ly, w - 2, 1, 'rgba(255,255,255,.40)');
  px(x + 2, ly + Math.round(lh * 0.3), Math.round(w * 0.34), 2,
     style ? 'rgba(40,36,46,.55)' : rim);
  px(x + 2, ly + Math.round(lh * 0.62), w - 8, 1, 'rgba(40,36,46,.35)');
  // 回收小三角
  px(x + w - 8, ly + lh - 4, 1, 2, 'rgba(40,36,46,.30)');
  px(x + w - 7, ly + lh - 2, 3, 1, 'rgba(40,36,46,.30)');
  // 罐身的高光
  px(x + 4, y - h + 8, 3, Math.round(h * 0.26), 'rgba(255,255,255,.16)');
}

/** 瓶子：窄身、细颈、浅色盖；瓶身里有一道液面的亮 */
function drawPackBottle(x, y, body, label, style){
  const ty = y - 39;
  px(x + 3, y - 27, 15, 27, body);
  px(x + 6, ty, 9, 9, body);                       // 颈
  px(x + 6, ty, 9, 3, style ? '#3a4250' : '#d8d2c0');   // 盖
  px(x + 6, ty, 9, 1, 'rgba(255,255,255,.30)');
  // 液面 / 玻璃高光
  px(x + 5, y - 23, 3, 20, 'rgba(255,255,255,.10)');
  px(x + 8, y - 20, 2, 14, 'rgba(255,255,255,.06)');
  px(x + 15, y - 27, 3, 27, 'rgba(0,0,0,.28)');
  // 瓶身标签
  px(x + 5, y - 20, 11, 9, label);
  px(x + 5, y - 20, 11, 1, 'rgba(255,255,255,.38)');
  px(x + 7, y - 18, 7, 2, 'rgba(60,52,40,.45)');
  px(x + 7, y - 15, 5, 1, 'rgba(60,52,40,.28)');
  px(x + 6, y - 3, 9, 3, 'rgba(0,0,0,.22)');
}

/** 纸箱：盖缝 + 封箱带 + 侧面印字，和可辨认的包装混着卖 */
function drawPackCarton(x, y, w, h, color, style){
  const ty = y - h;
  px(x, ty, w, h, color);
  px(x, ty, w, 6, 'rgba(255,255,255,.10)');
  px(x + 3, ty + 6, w - 6, 2, 'rgba(0,0,0,.15)');        // 盖缝
  px(x + w / 2 - 3, ty + 2, 6, h - 3, 'rgba(255,255,255,.16)'); // 封箱带
  px(x + w / 2 - 1, ty + 2, 2, h - 3, 'rgba(0,0,0,.10)');
  px(x + w - 3, ty, 3, h, 'rgba(0,0,0,.22)');
  px(x + 3, ty, 2, h, 'rgba(255,255,255,.05)');
  // 印字 / 品牌块
  px(x + 3, ty + 14, w - 12, 11, 'rgba(60,45,30,.50)');
  px(x + 5, ty + 16, 9, 4, style ? 'rgba(40,100,95,.55)' : 'rgba(150,70,45,.50)');
  px(x + 5, ty + 21, 12, 2, 'rgba(230,220,200,.45)');
  px(x + 3, y - 3, w - 6, 3, 'rgba(0,0,0,.25)');
}

/* 天花灯：超市的白光，均匀、没方向——和家的侧窗光故意不一样。
   这层在货架之前画：货架和商品是不透光的，光只能落在它们后面/上面，
   所以不能用半透明矩形直接盖在商品上。 */
function drawCeilingLights(){
  for (const cx of [288, 672]){
    // 吊线 + 灯架
    px(cx - 96, 0, 3, 12, '#2a303b');
    px(cx + 93, 0, 3, 12, '#2a303b');
    px(cx - 138, 12, 276, 9, '#22262f');
    px(cx - 138, 12, 276, 1, '#3d4452');
    px(cx - 138, 18, 276, 3, '#0d1015');
    px(cx - 132, 12, 264, 1, '#3a4150');
    // 灯管 + 灯罩
    px(cx - 126, 24, 252, 9, COL.light);
    px(cx - 126, 24, 252, 1, '#ffffff');
    px(cx - 126, 31, 252, 2, 'rgba(234,246,234,0.35)');
    px(cx - 132, 33, 264, 3, 'rgba(234,246,234,0.28)');

    // 往下张开的光：用一条条 6px 高的软带叠出来，边缘再补一点抖动，
    // 不会出现一块硬邦邦的亮矩形。
    for (let i = 0; i < 46; i++){
      const t = i / 46;
      const y = 36 + i * 6;
      const wide = 264 + t * 168;
      g.globalAlpha = 0.016 * (1 - t) * (1 - t);
      px(cx - wide / 2, y, wide, 8, COL.glow);
    }
    g.globalAlpha = 0.05;
    for (let i = 0; i < 46; i++){
      const t = i / 46;
      const wide = 264 + t * 168;
      const y = 36 + i * 6;
      if (i % 2) continue;
      px(cx - wide / 2 - 2, y, 3, 1, COL.glow);
      px(cx + wide / 2, y, 3, 1, COL.glow);
    }
    g.globalAlpha = 1;
  }
}

/* 后墙、货架、天花灯、地面都不会动：只在开场时画一次，之后每帧贴图 */
let backdrop = null;
function buildBackdrop(){
  backdrop = document.createElement('canvas');
  backdrop.width = W; backdrop.height = H;
  const prev = g;
  g = backdrop.getContext('2d');
  g.imageSmoothingEnabled = false;

  px(0, 0, W, H, '#05060a');
  px(0, 0, W, WALL_TOP, '#15181f');                    // 天花
  // 天花的板缝：每 160 一条，光靠边往里压暗
  for (let x = 80; x < W; x += 160) px(x, 0, 2, WALL_TOP, 'rgba(0,0,0,.22)');
  // 通风格栅 + 烟感：天花才不是一块纯黑
  px(66, 9, 58, 24, '#10131a');
  for (let i = 0; i < 5; i++) px(70, 12 + i * 4, 50, 2, '#1d222c');
  ellipseFill(916, 26, 8, 5, '#262b34');
  px(915, 24, 2, 2, '#4a525f');
  px(0, 0, W, 6, 'rgba(0,0,0,.35)');
  px(0, WALL_TOP - 3, W, 3, '#0f1117');
  px(0, WALL_TOP, W, COUNTER_Y - WALL_TOP, COL.wall);  // 后墙
  drawCeilingLights();
  drawShelves();

  // 柜体两端压暗 + 货架底部落在柜台上的接触暗影
  px(0, WALL_TOP, 12, COUNTER_Y - WALL_TOP, 'rgba(0,0,0,.26)');
  px(W - 12, WALL_TOP, 12, COUNTER_Y - WALL_TOP, 'rgba(0,0,0,.26)');
  px(0, COUNTER_Y - 33, W, 33, 'rgba(0,0,0,.26)');
  px(0, WALL_TOP, W, 3, 'rgba(0,0,0,.30)');            // 柜顶上面的墙檐

  // 柜台前面的地面：横版里就是画面最下面的一条
  px(0, COUNTER_BOT, W, H - COUNTER_BOT, COL.floor);
  px(0, COUNTER_BOT, W, 6, '#232732');
  px(0, COUNTER_BOT + 42, W, 3, '#141821');
  px(0, COUNTER_BOT + 45, W, 12, '#141821');           // 越往下越黑
  px(0, COUNTER_BOT + 57, W, H - COUNTER_BOT - 57, '#0f1218');
  // 地砖缝：往前越浅，只留一点点
  for (let x = 48; x < W; x += 96) px(x, COUNTER_BOT + 8, 1, H - COUNTER_BOT - 8, 'rgba(0,0,0,.13)');
  for (let y = COUNTER_BOT + 24; y < H; y += 26) px(0, y, W, 1, 'rgba(255,255,255,.018)');
  px(0, COUNTER_BOT, W, 8, 'rgba(0,0,0,.30)');          // 柜台落在地上的影子

  g = prev;
}

/* 斜置展台：柜台上一块朝顾客斜下来的展面（珠宝柜 / 熟食柜的做法）。
   上沿窄、下沿宽 —— 这是「面朝观众」的透视；钢面上有斜向的反光。
   五份货摆在上面，顶面几乎全朝观众。 */
const CASE_X0 = 90, CASE_X1 = 870;         // 展台比柜台窄：两边露出木台板
const CASE_TOP = 300, CASE_FRONT = 339;

function drawDisplayTray(){
  // 上窄下宽的一叠钢面横条：透视上就是「面向顾客斜下来」
  for (let y = CASE_TOP; y < CASE_FRONT; y++){
    const k = (y - CASE_TOP) / (CASE_FRONT - CASE_TOP);
    const inset = Math.round((1 - k) * 36);
    const tone = k < 0.28 ? '#6d767d' : (k < 0.6 ? '#7e878f' : '#8e979e');
    px(CASE_X0 + inset, y, CASE_X1 - CASE_X0 - inset * 2, 1, tone);
  }
  // 钢面的拉丝：很轻的横纹，柜面才不是一块塑料
  for (let y = CASE_TOP + 2; y < CASE_FRONT; y += 3){
    const k = (y - CASE_TOP) / (CASE_FRONT - CASE_TOP);
    const inset = Math.round((1 - k) * 36);
    px(CASE_X0 + inset + 6, y, CASE_X1 - CASE_X0 - inset * 2 - 12, 1,
       'rgba(255,255,255,.045)');
  }
  // 钢面层次：后段压暗、前段提亮
  px(CASE_X0 + 30, CASE_TOP + 6, CASE_X1 - CASE_X0 - 60, 3, 'rgba(255,255,255,.06)');
  px(CASE_X0 + 15, CASE_TOP + 24, CASE_X1 - CASE_X0 - 30, 3, 'rgba(0,0,0,.10)');

  // 后沿挡条 / 前沿折边
  px(CASE_X0 + 36, CASE_TOP, CASE_X1 - CASE_X0 - 72, 3, '#454d54');
  px(CASE_X0 + 36, CASE_TOP - 3,
     CASE_X1 - CASE_X0 - 72, 3, 'rgba(200,225,235,.20)');  // 玻璃柜口反光
  px(CASE_X0, CASE_FRONT, CASE_X1 - CASE_X0, 6, '#4c555c');
  px(CASE_X0, CASE_FRONT, CASE_X1 - CASE_X0, 3, '#8d96a0');
  for (let x = CASE_X0 + 24; x < CASE_X1 - 12; x += 130){  // 前沿的铆钉
    px(x, CASE_FRONT + 1, 3, 3, '#3a424a');
    px(x, CASE_FRONT + 1, 1, 1, 'rgba(230,244,250,.45)');
  }

  // 每两格之间一道玻璃立柱：柜子被分成五格，五份货各有各的位置
  for (let i = 0; i < BENTO_X.length - 1; i++){
    const mx = BENTO_X[i] + BENTO_W + Math.round((BENTO_X[i + 1] - BENTO_X[i] - BENTO_W) / 2);
    px(mx - 2, CASE_TOP - 2, 5, CASE_FRONT - CASE_TOP + 4, '#39424a');
    px(mx - 2, CASE_TOP - 2, 1, CASE_FRONT - CASE_TOP + 4, 'rgba(224,238,242,.16)');
    px(mx + 2, CASE_TOP - 2, 1, CASE_FRONT - CASE_TOP + 4, 'rgba(0,0,0,.15)');
  }

  // 斜着扫过柜面的玻璃反光：宽而软的一条亮带 + 一条细的反光
  g.globalAlpha = .075;
  for (let i = 0; i < 96; i++){
    px(CASE_X0 + 54 + i, CASE_TOP + 3 + Math.round(i * .4), 36, 1, '#e6f0f4');
  }
  g.globalAlpha = .16;
  for (let i = 0; i < 40; i++){
    px(CASE_X0 + 210 + i, CASE_TOP + 21 + Math.round(i * .35), 9, 1, '#eef8fc');
  }
  g.globalAlpha = 1;
  // 前沿的玻璃高光
  px(CASE_X0, CASE_FRONT - 3, CASE_X1 - CASE_X0, 3, 'rgba(230,244,250,.28)');

  // 柜灯在展台上的暖光：落在每格货的四周，货底才有「灯下」的感觉
  g.globalAlpha = .14;
  for (let i = 0; i < BENTO_X.length; i++){
    ellipseFill(BENTO_X[i] + BENTO_W / 2, BENTO_Y + 44, 52, 11, '#ffe2b0');
  }
  g.globalAlpha = 1;

  // 展台两侧的挡板：给斜边一点厚度，柜子才立得住
  for (let y = CASE_TOP + 3; y < CASE_FRONT; y++){
    const k = (y - CASE_TOP) / (CASE_FRONT - CASE_TOP);
    const ins = Math.round((1 - k) * 36);
    px(CASE_X0 + ins - 6, y, 6, 1, '#3f474e');
    px(CASE_X1 - ins, y, 6, 1, '#3f474e');
    px(CASE_X0 + ins - 6, y, 3, 1, 'rgba(224,238,242,.10)');
  }
}

/* 柜沿前的一排价牌：白卡 + 两行墨字（不用红 —— 红只留给贴纸）。
   夹在前沿的槽里，最后画，所以不会被柜面盖住。 */
function drawCasePriceTags(){
  for (let i = 0; i < BENTO_X.length; i++){
    const c = BENTO_X[i] + BENTO_W / 2;
    px(c - 16, 335, 32, 12, 'rgba(0,0,0,.35)');   // 卡托的投影
    px(c - 16, 334, 32, 2, '#4a535b');            // 卡槽
    px(c - 15, 336, 30, 12, '#e7e1d2');
    px(c - 15, 336, 30, 2, '#f6f2e6');
    px(c - 15, 346, 30, 2, 'rgba(0,0,0,.30)');
    px(c - 12, 338, 18, 3, '#6f6250');            // 品名
    px(c - 12, 343, 24, 3, '#3f3629');            // 价格条
    if (i === 2) px(c + 6, 343, 6, 3, '#b8892c'); // 一块黄价签
    px(c - 15, 336, 1, 12, 'rgba(0,0,0,.12)');
    px(c + 14, 336, 1, 12, 'rgba(0,0,0,.12)');
  }
}

/* 柜台：木台板 + 上面那块斜置展台。货站在展台后沿（324）。 */
function drawCounter(){
  // 台面
  px(0, COUNTER_Y, W, 18, COL.table);
  px(0, COUNTER_Y, W, 3, COL.tableHi);          // 后沿：接货的边
  px(0, COUNTER_Y + 3, W, 3, '#9a855f');
  px(0, COUNTER_Y + 6, W, 6, '#756248');        // 往前压暗
  px(0, COUNTER_Y + 12, W, 3, '#5b4a38');
  px(0, COUNTER_Y + 15, W, 3, '#2e241a');       // 前棱投影

  // 天花灯在台面上的反光
  g.globalAlpha = 0.10;
  px(168, COUNTER_Y + 3, 240, 9, '#fff6e4');
  px(552, COUNTER_Y + 3, 240, 9, '#fff6e4');
  g.globalAlpha = 1;

  drawDisplayTray();                            // 斜置展台压在台面上

  // 正面
  px(0, COUNTER_Y + 21, W, COUNTER_BOT - COUNTER_Y - 21, COL.tableFront);
  px(0, COUNTER_Y + 21, W, 2, '#6a5a44');        // 台面转正面的转角高光
  px(0, COUNTER_Y + 23, W, 3, '#4a3d30');

  // 展台前沿压在柜面上的投影
  px(CASE_X0, COUNTER_Y + 26, CASE_X1 - CASE_X0, 5, 'rgba(0,0,0,.24)');

  // 木板拼缝 + 每条板自己的明暗（避免一整块平褐色）
  const PI = 138;
  for (let x = 0; x < W; x += PI){
    const pi = Math.floor(x / PI);
    px(x, COUNTER_Y + 27, 3, COUNTER_BOT - COUNTER_Y - 27, 'rgba(0,0,0,.20)');
    px(x + 3, COUNTER_Y + 27, 2, COUNTER_BOT - COUNTER_Y - 27, 'rgba(255,255,255,.045)');
    // 板心亮、两侧暗：一条窄的竖向渐变
    g.globalAlpha = (pi % 2 ? .05 : .08);
    px(x + 60, COUNTER_Y + 27, 26, COUNTER_BOT - COUNTER_Y - 27, '#ffe6c6');
    g.globalAlpha = 1;
    px(x + PI - 12, COUNTER_Y + 27, 9, COUNTER_BOT - COUNTER_Y - 27, 'rgba(0,0,0,.06)');
    // 木纹：几条起伏的细线
    for (let k = 0; k < 5; k++){
      const gx = x + 14 + k * 22 + (pi % 3) * 3;
      let y0 = COUNTER_Y + 30 + (pi * 7 + k * 13) % 28;
      for (let yy = y0; yy < COUNTER_BOT - 6; yy += 4){
        px(gx + (Math.round(Math.sin(yy / 17 + pi) * 2)), yy, 1, 3,
           k % 2 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.028)');
      }
    }
    // 木节：每条板的位置不一样，别排成一条线
    const knx = x + 44 + ((pi * 37) % 62);
    const kny = COUNTER_Y + 44 + ((pi * 53) % 34);
    ellipseFill(knx, kny, 7, 3, 'rgba(0,0,0,.10)');
    ellipseFill(knx, kny, 3, 1, 'rgba(0,0,0,.14)');
    px(knx - 1, kny - 2, 3, 1, 'rgba(255,240,220,.06)');
  }

  // 下半段压暗，正面才不是一整块褐色
  const seamY = COUNTER_Y + 78;
  g.globalAlpha = 0.38;
  px(0, seamY, W, COUNTER_BOT - seamY, '#191310');
  g.globalAlpha = 1;
  px(0, seamY, W, 3, '#3a302a');

  // 贴着缝的一排价签：宽窄、颜色、字排略有区别，才不像统一贴图
  for (let i = 0; i < 10; i++){
    const w = 26 + (i % 3) * 5;
    const promo = i % 3 === 2;
    const tx = 30 + i * 93;
    px(tx, seamY + 9, w, 12, 'rgba(0,0,0,.22)');
    px(tx - 1, seamY + 8, w + 2, 12, promo ? '#e0b84f' : '#d7d0bf');
    px(tx - 1, seamY + 8, w + 2, 2, promo ? '#f0d68a' : '#ece6d6');
    px(tx + 2, seamY + 12, Math.round(w * .55), 3, 'rgba(70,60,50,.55)');
    px(tx + 2, seamY + 16, w - 5, 2, 'rgba(70,60,50,.32)');
    px(tx - 1, seamY + 18, w + 2, 2, 'rgba(0,0,0,.18)');
    if (promo) px(tx + w - 6, seamY + 10, 4, 3, '#8a5a1e');   // 促销印戳
  }

  // 左边一块红色特价牌（全画面仅有的饱和红之一，另一块是贴纸）
  px(66, COUNTER_Y + 30, 78, 36, '#8c1f2c');
  px(69, COUNTER_Y + 33, 72, 30, COL.stickerRed);
  px(69, COUNTER_Y + 33, 72, 3, '#f2687a');
  px(69, COUNTER_Y + 33, 2, 30, 'rgba(255,255,255,.10)');
  px(139, COUNTER_Y + 33, 2, 30, 'rgba(0,0,0,.18)');
  drawHanbaku(76, COUNTER_Y + 37);

  // 展台灯漏到柜面上的暖光：贴着展台前沿往下淡出去
  for (let i = 0; i < 7; i++){
    g.globalAlpha = 0.055 - i * 0.007;
    px(CASE_X0 + 6, COUNTER_Y + 21 + i * 4, CASE_X1 - CASE_X0 - 12, 4, '#ffe2b0');
  }
  g.globalAlpha = 1;

  drawCasePriceTags();                          // 压在最上面，柜沿的价牌才完整
}

/* 柜面大价牌上的「半額」：像素笔画。
   20px 高才写得下两个字；贴纸太小，还是用两块白条示意。 */
function drawHanbaku(x, y){
  const c = '#fff0f2';
  // 半：丷 + 两横 + 一竖
  px(x + 6, y + 2, 2, 1, c);
  px(x + 7, y + 3, 1, 1, c);
  px(x + 15, y + 2, 2, 1, c);
  px(x + 15, y + 3, 1, 1, c);
  px(x + 3, y + 6, 16, 1, c);
  px(x + 2, y + 13, 18, 1, c);
  px(x + 10, y + 2, 2, 16, c);
  px(x + 11, y + 18, 2, 1, c);                  // 竖尾略收
  // 額（左「客」右「頁」）
  const ex = x + 34;
  // 客：宀 + 夂 + 口
  px(ex + 5, y, 2, 1, c);
  px(ex + 1, y + 1, 10, 1, c);
  px(ex + 1, y + 2, 1, 2, c);
  px(ex + 10, y + 2, 1, 2, c);
  px(ex + 3, y + 4, 7, 1, c);
  px(ex + 6, y + 5, 1, 2, c);
  px(ex + 9, y + 4, 1, 3, c);
  px(ex + 2, y + 8, 8, 1, c);
  px(ex + 2, y + 8, 1, 6, c);
  px(ex + 9, y + 8, 1, 6, c);
  px(ex + 2, y + 13, 8, 1, c);
  // 頁：顶横 + 外框 + 内两横 + 两腿
  px(ex + 14, y + 1, 8, 1, c);
  px(ex + 14, y + 3, 8, 1, c);
  px(ex + 14, y + 3, 1, 10, c);
  px(ex + 21, y + 3, 1, 10, c);
  px(ex + 14, y + 12, 8, 1, c);
  px(ex + 15, y + 6, 6, 1, c);
  px(ex + 15, y + 9, 6, 1, c);
  px(ex + 15, y + 13, 1, 4, c);
  px(ex + 20, y + 13, 1, 4, c);
}

/* 半額贴纸：红底白字，四周一圈比里面更深的红边。
   它必须在什么上面都跳出来 —— 店员的浅色围裙、浅色的鱼和肉包装、
   深色的便当盒；所以它是全画面唯一一块饱和红，面积 24×21。
   手上有它 = 真动作；手上没有 = 假动作；贴在货上 = 你没抢到。 */
function drawSticker(x, y, w = 24, h = 21){
  px(x, y, w, h, '#4a0c1a');
  px(x + 3, y + 3, w - 6, h - 6, COL.stickerRed);
  px(x + 3, y + 3, w - 6, 3, '#f2687a');         // 上沿接光
  px(x + 6, y + 6, w - 12, 3, '#fff2f4');
  px(x + 6, y + 12, Math.round((w - 12) * 0.82), 3, '#fff2f4');
  px(x + 3, y + h - 6, w - 6, 3, 'rgba(90,10,25,.35)');
}

/* 五种货：包装（托盘）一样宽，轮廓高度和内容都不一样——
   不看贴纸，只扫一眼台面也知道这五格不是同一个东西。 */
function drawBento(x, y, s, kind){
  if (s === 'empty') return;

  // 被别人拿走了：货没了，台面上剩半张撕下来的红贴纸
  if (s === 'taken'){
    px(x + 15, y + 33, 42, 12, '#4a0c1a');
    px(x + 18, y + 36, 36, 6, COL.stickerRed);
    px(x + 24, y + 36, 18, 3, '#fff2f4');
    return;
  }

  // 落在台面上的影子，把货和店员的身体分开
  px(x + 3, y + 48, BENTO_W, 6, 'rgba(0,0,0,0.30)');

  if (kind === 'veg')       drawGoodsVeg(x, y);
  else if (kind === 'meat') drawGoodsMeat(x, y);
  else if (kind === 'fish') drawGoodsFish(x, y);
  else if (kind === 'fry')  drawGoodsFry(x, y);
  else                      drawGoodsBento(x, y);

  // 保鲜膜 / 玻璃的反光：一条斜的软亮带 + 几块小高光
  g.globalAlpha = .13;
  for (let i = 0; i < 26; i++){
    px(x + 10 + i, y + 8 + Math.round(i * .35), 5, 1, '#eef8ff');
  }
  g.globalAlpha = 1;
  px(x + 50, y + 7, 8, 1, 'rgba(255,255,255,.32)');
  px(x + 12, y + 29, 10, 1, 'rgba(255,255,255,.20)');
  px(x + 41, y + 29, 6, 1, 'rgba(255,255,255,.14)');

  // stuck：你没抢到，贴纸留在货上；marked：贴好了，但还有人来抢，胜负未分
  if (s === 'stuck' || s === 'marked') drawSticker(x + 24, y + 24);
}

/* 托盘：顶面占三十行、正面只剩九行 —— 货是「斜摆在展台上」的，
   正面只是包装朝下的一条边；顶面才是给玩家看的那一面。 */
function drawTrayFace(x, y, top, front){
  // 顶面：后沿窄、前沿宽 —— 这块面也是斜着朝下对着观众的
  for (let r = 0; r < 30; r++){
    const ins = r < 15 ? 3 : 0;
    px(x + 3 + ins, y + 3 + r, BENTO_W - 6 - ins * 2, 1, top);
  }
  px(x + 6, y + 3, BENTO_W - 12, 3, 'rgba(255,255,255,.10)');
  px(x + 3, y + 3, 3, 30, 'rgba(0,0,0,.16)');             // 左右边
  px(x + BENTO_W - 6, y + 3, 3, 30, 'rgba(0,0,0,.16)');
  px(x + 3, y + 33, BENTO_W - 6, 3, '#8a6f54');           // 盒沿

  px(x, y + 36, BENTO_W, 9, front);                       // 正面
  px(x, y + 36, BENTO_W, 3, '#120d09');
  px(x + 6, y + 39, 24, 3, 'rgba(255,255,255,.10)');      // 木纹
  px(x + 39, y + 39, 21, 3, 'rgba(255,255,255,.07)');
  px(x, y + 42, BENTO_W, 3, 'rgba(0,0,0,.35)');
  // 盒前的小价签：贴在正面，五份货都能一眼认出是哪一格
  px(x + 8, y + 37, 14, 5, '#dcd6c8');
  px(x + 9, y + 38, 10, 1, 'rgba(70,60,50,.55)');
  px(x + 9, y + 40, 7, 1, 'rgba(70,60,50,.40)');
}

/** 便当：顶面上左边一格饭（带腌梅子），右边红烧、玉子、青菜 */
function drawGoodsBento(x, y){
  drawTrayFace(x, y, '#4a3624', '#241c16');

  // 饭格：先留一圈暗的内壁，再铺带暖影的米饭
  px(x + 5, y + 5, 32, 26, '#2b211a');
  px(x + 6, y + 6, 30, 24, COL.rice);
  px(x + 6, y + 6, 30, 2, 'rgba(255,255,255,.30)');
  px(x + 6, y + 27, 30, 3, COL.riceShade);
  px(x + 6, y + 6, 2, 24, 'rgba(255,255,255,.16)');
  px(x + 34, y + 6, 2, 24, 'rgba(120,112,96,.28)');
  // 饭粒：短笔触，亮粒和暖影粒混着，不铺成纯白面
  const grains = [[8,9],[14,8],[20,9],[26,7],[31,10],[11,12],[23,13],[29,14],
                  [8,16],[17,15],[26,17],[13,19],[30,19],[9,22],[16,23],[21,24],
                  [27,23],[12,25],[24,21],[31,26]];
  for (let i = 0; i < grains.length; i++){
    const gx = x + grains[i][0], gy = y + grains[i][1];
    px(gx, gy, (i % 3 === 0) ? 2 : 3, 1,
       i % 3 === 0 ? 'rgba(255,255,255,.60)'
     : i % 3 === 1 ? 'rgba(188,181,163,.42)'
                   : 'rgba(218,211,194,.48)');
  }
  // 腌梅子：小一点、偏左上，压出阴影和一点反光
  px(x + 11, y + 15, 7, 1, 'rgba(90,82,68,.35)');
  ellipseFill(x + 14, y + 13, 4, 3, '#a8323c');
  ellipseFill(x + 13, y + 12, 2, 1, '#c9575f');
  px(x + 15, y + 14, 2, 1, '#701f28');
  px(x + 12, y + 12, 1, 1, 'rgba(255,230,225,.55)');

  // 菜格的分缝（内壁 + 底影）
  px(x + 36, y + 5, 3, 26, '#1c130d');
  px(x + 36, y + 5, 1, 26, 'rgba(255,240,220,.10)');
  px(x + 39, y + 6, 27, 24, '#33241a');
  px(x + 39, y + 6, 27, 2, 'rgba(0,0,0,.35)');

  // 红烧肉：三块带亮油的小方肉，不是一整片红
  const pork = [[40,8],[48,7],[56,10]];
  for (let i = 0; i < pork.length; i++){
    const qx = x + pork[i][0], qy = y + pork[i][1];
    px(qx, qy, 8, 6, '#a63c36');
    px(qx, qy, 8, 2, '#c25a4a');
    px(qx, qy + 4, 8, 2, '#7e2a26');
    px(qx + 1, qy + 1, 4, 1, 'rgba(255,225,205,.42)');
    px(qx + 6, qy + 2, 1, 2, '#6e2420');
  }
  px(x + 62, y + 9, 3, 3, '#5f8a5a');            // 葱圈
  px(x + 63, y + 10, 1, 1, '#3f6639');

  // 玉子烧：三层卷，边上带焦
  px(x + 39, y + 18, 13, 12, '#e8c25a');
  px(x + 39, y + 18, 13, 2, '#f4dc90');
  px(x + 39, y + 18, 2, 12, 'rgba(255,240,190,.30)');
  px(x + 40, y + 22, 11, 1, 'rgba(170,115,35,.42)');
  px(x + 40, y + 26, 11, 1, 'rgba(170,115,35,.30)');
  px(x + 50, y + 18, 2, 12, 'rgba(150,95,25,.30)');
  px(x + 39, y + 29, 13, 1, 'rgba(110,70,20,.35)');

  // 青菜：两片叶子和一小段梗
  px(x + 52, y + 18, 14, 12, 'rgba(40,36,26,.30)');
  for (let i = 0; i < 3; i++){
    const lx = x + 54 + i * 4;
    px(lx, y + 19 + (i % 2), 3, 9 - i, '#4f8449');
    px(lx, y + 19 + (i % 2), 1, 6 - i, '#6fa766');
  }
  px(x + 55, y + 24, 9, 2, '#3d6a38');
  px(x + 57, y + 27, 5, 1, '#2f552c');

  // 酱汁：底边一层，接缝处压一点亮
  px(x + 39, y + 30, 27, 3, 'rgba(126,63,44,.55)');
  px(x + 40, y + 30, 23, 1, 'rgba(210,130,100,.22)');
}

/** 蔬菜：半颗包菜，外层叶圈 + 浅色芯，中腰一道绑带 */
function drawGoodsVeg(x, y){
  drawTrayFace(x, y, '#3c4c34', '#243021');

  // 外层叶
  ellipseFill(x + 36, y + 17, 30, 14, '#4a7a44');
  ellipseFill(x + 36, y + 16, 27, 12, '#5f9a58');
  // 叶片缝隙：几条深色弧
  px(x + 12, y + 10, 15, 2, '#3d6a38');
  px(x + 42, y + 9, 15, 2, '#3d6a38');
  px(x + 9, y + 21, 12, 2, '#3d6a38');
  px(x + 47, y + 21, 12, 2, '#3d6a38');
  // 浅色芯
  ellipseFill(x + 36, y + 16, 16, 9, '#8cc47f');
  ellipseFill(x + 36, y + 15, 12, 6, '#a8d89a');
  px(x + 28, y + 13, 9, 2, 'rgba(230,245,214,.45)');
  px(x + 40, y + 17, 3, 9, 'rgba(60,100,50,.35)');    // 叶脉
  px(x + 31, y + 17, 3, 9, 'rgba(60,100,50,.28)');
  // 叶尖冒出盒沿
  px(x + 21, y, 9, 4, '#6fa766');
  px(x + 44, y + 1, 7, 3, '#5f9a58');

  // 绑带
  px(x + 12, y + 26, 48, 3, '#c9b98a');
  px(x + 14, y + 25, 44, 1, '#e2d3a8');
  px(x + 33, y + 24, 6, 6, '#8a6f54');               // 结
}

/** 肉：一整块圆角的红肉压在白色吸水垫上，脂肪纹在肉里，不是一圈白框 */
function drawGoodsMeat(x, y){
  drawTrayFace(x, y, '#3a211c', '#2f1714');

  // 吸水垫：只从肉下面露出来
  for (let r = 0; r < 20; r++){
    const ins = r < 3 ? 4 : (r > 16 ? 3 : 0);
    px(x + 8 + ins, y + 8 + r, 56 - ins * 2, 1, '#e9dfd2');
  }
  px(x + 12, y + 8, 48, 2, '#f6efe6');

  // 肉块：圆的，带一点不规则边缘
  ellipseFill(x + 37, y + 23, 26, 8, '#d8c8b8');          // 垫子上的湿影
  ellipseFill(x + 37, y + 21, 25, 9, '#7d2a26');          // 底下的暗面
  ellipseFill(x + 36, y + 19, 24, 9, '#a63c36');
  ellipseFill(x + 35, y + 17, 21, 7, '#b5483e');
  ellipseFill(x + 33, y + 15, 14, 4, '#c4554a');          // 上面的接光
  // 左侧的脂肪帽
  ellipseFill(x + 17, y + 15, 7, 3, '#e8d2c2');
  ellipseFill(x + 17, y + 14, 5, 2, '#f2e2d6');
  // 雪花纹：斜着几条细纹
  px(x + 22, y + 16, 12, 1, '#f0d8cc');
  px(x + 34, y + 20, 14, 1, '#e8c8bc');
  px(x + 26, y + 23, 10, 1, '#e0b8a8');
  px(x + 45, y + 14, 8, 1, '#f0d8cc');
  px(x + 16, y + 20, 8, 1, '#d8a8a0');
  // 血水
  px(x + 40, y + 25, 14, 1, 'rgba(200,60,55,.50)');
  // 塑料膜反光：一道斜的软亮带
  g.globalAlpha = .16;
  for (let i = 0; i < 20; i++){
    px(x + 26 + i, y + 9 + Math.round(i * .4), 6, 1, '#ffffff');
  }
  g.globalAlpha = 1;
}

/** 鱼：一整条躺着的青鱼，头朝右，压在几块碎冰上，角上一块柠檬 */
function drawGoodsFish(x, y){
  drawTrayFace(x, y, '#8fa6b6', '#1e2a33');

  // 碎冰：小块，散在四角
  const ice = [[7,9,9,4],[19,7,11,4],[42,7,10,4],[53,10,7,3],
               [7,24,10,4],[23,26,12,4],[42,25,9,4]];
  for (let i = 0; i < ice.length; i++){
    px(x + ice[i][0], y + ice[i][1], ice[i][2], ice[i][3],
       i % 2 ? '#b6c8d6' : '#a7bcca');
    px(x + ice[i][0] + 1, y + ice[i][1], ice[i][2] - 2, 1, '#e6f2f8');
    px(x + ice[i][0], y + ice[i][1] + ice[i][3] - 1, ice[i][2] - 2, 1, '#8fa6b6');
  }

  // 尾巴（左边）
  px(x + 9, y + 15, 7, 6, '#45607a');
  px(x + 7, y + 16, 3, 4, '#3d566e');
  px(x + 11, y + 13, 4, 2, '#5f7c96');
  // 身体：背深腹浅的一条
  ellipseFill(x + 35, y + 17, 19, 7, '#557089');
  ellipseFill(x + 35, y + 17, 17, 5, '#6d89a0');
  ellipseFill(x + 35, y + 20, 16, 4, '#a9c0d2');          // 腹部亮面
  ellipseFill(x + 37, y + 12, 14, 3, '#3d566e');          // 背线
  // 鳞：几道浅弧
  for (let i = 0; i < 3; i++){
    px(x + 24 + i * 7, y + 15, 5, 1, '#82a0b6');
    px(x + 22 + i * 7, y + 19, 6, 1, '#93aac0');
    px(x + 26 + i * 7, y + 22, 4, 1, '#c2d3df');
  }
  // 头（右边）：比身体厚，眼睛在前
  ellipseFill(x + 52, y + 17, 7, 6, '#7a93a9');
  ellipseFill(x + 52, y + 15, 6, 3, '#93aac0');
  px(x + 49, y + 15, 2, 5, '#3d566e');                    // 鳃
  px(x + 56, y + 15, 3, 3, '#20262f');                    // 眼
  px(x + 57, y + 16, 1, 1, '#cfe0ec');
  px(x + 58, y + 19, 3, 1, '#3d566e');                    // 嘴
  // 背鳍 / 腹鳍
  px(x + 30, y + 10, 8, 3, '#45607a');
  px(x + 31, y + 9, 5, 2, '#557089');
  px(x + 32, y + 23, 6, 2, '#7a93a9');
  // 柠檬角
  ellipseFill(x + 11, y + 25, 6, 3, '#d8b84a');
  ellipseFill(x + 11, y + 25, 3, 2, '#f2dc96');
  px(x + 11, y + 23, 1, 5, 'rgba(255,255,255,.35)');
}

/** 炸物：两块可乐饼垫在油纸上，外壳深、糠粒亮 */
function drawGoodsFry(x, y){
  drawTrayFace(x, y, '#3a2e20', '#2a2118');

  // 油纸
  px(x + 6, y + 8, 60, 20, '#e8dcc0');
  px(x + 6, y + 8, 60, 3, '#f4ead2');
  px(x + 6, y + 25, 60, 3, '#cfc3a8');
  px(x + 10, y + 14, 18, 1, 'rgba(160,145,115,.35)');
  px(x + 40, y + 22, 20, 1, 'rgba(160,145,115,.28)');

  // 可乐饼（大）
  ellipseFill(x + 24, y + 17, 16, 8, '#8f5d20');
  ellipseFill(x + 24, y + 16, 14, 6, '#c99544');
  ellipseFill(x + 21, y + 13, 9, 3, '#e2b65e');
  px(x + 14, y + 19, 3, 1, '#7a4a1a');       // 深色壳边
  px(x + 30, y + 20, 4, 1, '#7a4a1a');

  // 可乐饼（小）
  ellipseFill(x + 50, y + 20, 12, 6, '#8f5d20');
  ellipseFill(x + 50, y + 19, 10, 4, '#d8a94e');
  ellipseFill(x + 48, y + 16, 6, 2, '#f0d68a');
  px(x + 43, y + 22, 3, 1, '#7a4a1a');

  // 糠粒
  px(x + 18, y + 12, 2, 1, '#f2dc96');
  px(x + 27, y + 15, 2, 1, '#f2dc96');
  px(x + 12, y + 20, 2, 1, '#a8742f');
  px(x + 33, y + 18, 2, 1, '#a8742f');
  px(x + 55, y + 17, 2, 1, '#f2dc96');
  px(x + 8, y + 24, 2, 1, '#8f5d20');
  px(x + 60, y + 24, 2, 1, '#8f5d20');
}

/** hidden：已经被别人攥在手里、不要再画的那一格（-1 = 不隐藏） */
function drawBentos(hidden){
  for (let i = 0; i < BENTO_X.length; i++){
    if (i === hidden) continue;
    drawBento(BENTO_X[i], BENTO_Y, slots[i].state, slots[i].kind);
  }
}

function drawClerkBody(pose, beat, now){
  const cx = Math.round(pose.cx);
  const y0 = CLERK_DY;

  // ---- 精灵表版本：整张图一帧，格子已经是游戏尺寸 ----
  if (CLERK_SHEET.ready){
    const f = clerkFrame(pose);
    g.drawImage(CLERK_SHEET.img,
                (f % 3) * CLERK_CELL.w, Math.floor(f / 3) * CLERK_CELL.h,
                CLERK_CELL.w, CLERK_CELL.h,
                cx + CLERK_CELL.x, CLERK_CELL.y + pose.bob,
                CLERK_CELL.w, CLERK_CELL.h);
    return;
  }

  const bob = Math.round(Math.sin(beat * Math.PI) * 2);

  // ---- 深色剪影：货架很花，人物必须有一圈暗边才立得住 ----
  // 描边跟着身形走（肩线也要有椭圆垫住），别让黑边在肩头戳出方块
  const rim = '#101218';
  ellipseFill(cx, y0 + 168 + bob, 29, 29, rim);
  ellipseFill(cx, y0 + 212 + bob, 38, 16, rim);
  taper(cx, y0 + 208 + bob, y0 + 348 + bob, 68, 58, rim);
  taper(cx, y0 + 238 + bob, y0 + 352 + bob, 44, 58, rim);

  // ---- 脖子 ----
  px(cx - 7, y0 + 188 + bob, 14, 18, '#d8a87d');
  px(cx - 7, y0 + 192 + bob, 14, 6, 'rgba(120,80,50,.35)');

  // ---- 衬衫：圆肩 + 侧光 + 衣领 ----
  ellipseFill(cx, y0 + 212 + bob, 36, 14, COL.shirt);
  taper(cx, y0 + 208 + bob, y0 + 260 + bob, 66, 54, COL.shirt);
  px(cx - 33, y0 + 208 + bob, 66, 3, '#3a4a6c');                 // 肩线
  for (let i = 0; i < 18; i++){                                  // 左肩接光 / 右肩压暗
    px(cx - 33 + i, y0 + 211 + i + bob, 3, 6, 'rgba(255,255,255,.05)');
    px(cx + 30 - i, y0 + 211 + i + bob, 3, 6, 'rgba(0,0,0,.12)');
  }
  px(cx - 18, y0 + 220 + bob, 36, 3, 'rgba(255,255,255,.08)');   // 领口接光
  px(cx + 30, y0 + 208 + bob, 3, 52, 'rgba(255,235,205,.10)');   // 右肩的暖轮廓光

  // 衣领：白 / 浅灰的两片
  px(cx - 13, y0 + 206 + bob, 12, 16, '#c9d2dc');
  px(cx + 1, y0 + 206 + bob, 12, 16, '#c9d2dc');
  px(cx - 13, y0 + 206 + bob, 12, 3, '#e8eef4');
  px(cx + 1, y0 + 206 + bob, 12, 3, '#e8eef4');
  px(cx - 3, y0 + 218 + bob, 6, 8, 'rgba(20,25,40,.30)');
  px(cx - 1, y0 + 209 + bob, 3, 7, 'rgba(40,50,75,.50)');        // 领带窄条
  px(cx + 2, y0 + 214 + bob, 1, 5, 'rgba(40,50,75,.30)');

  // ---- 围裙：圆角、带褶、口袋、工牌 ----
  taper(cx, y0 + 238 + bob, y0 + 258 + bob, 40, 48, COL.apron);  // 胸兜
  px(cx - 20, y0 + 238 + bob, 40, 3, '#f2f4f6');
  taper(cx, y0 + 252 + bob, y0 + 348 + bob, 54, 54, COL.apron, 18);
  px(cx - 27, y0 + 252 + bob, 54, 3, '#f6f8fa');                 // 上沿接光
  px(cx - 25, y0 + 255 + bob, 3, 88, 'rgba(255,255,255,.30)');   // 左侧亮
  px(cx + 18, y0 + 255 + bob, 7, 84, 'rgba(90,100,115,.15)');    // 右半暗面
  // 围裙带
  px(cx - 20, y0 + 208 + bob, 4, 46, '#dfe3e8');
  px(cx + 16, y0 + 208 + bob, 4, 46, '#cfd5dd');
  px(cx - 20, y0 + 208 + bob, 1, 46, 'rgba(255,255,255,.45)');
  px(cx - 2, y0 + 249 + bob, 6, 6, 'rgba(120,132,148,.35)');     // 腰带结
  // 口袋 + 笔
  px(cx - 14, y0 + 272 + bob, 20, 14, 'rgba(120,132,148,.26)');
  px(cx - 14, y0 + 272 + bob, 20, 2, 'rgba(90,100,115,.40)');
  px(cx - 13, y0 + 280 + bob, 18, 1, 'rgba(255,255,255,.30)');
  px(cx - 10, y0 + 266 + bob, 3, 11, '#2f3d5c');
  px(cx - 9, y0 + 266 + bob, 1, 6, '#4a5f88');
  // 褶
  px(cx - 10, y0 + 288 + bob, 3, 46, 'rgba(120,132,148,.16)');
  px(cx + 7, y0 + 292 + bob, 3, 44, 'rgba(120,132,148,.14)');
  px(cx - 18, y0 + 306 + bob, 36, 2, 'rgba(120,132,148,.18)');
  // 工牌：金底（红只留给贴纸）
  px(cx - 23, y0 + 258 + bob, 13, 10, '#151820');
  px(cx - 22, y0 + 259 + bob, 11, 8, '#d8b85e');
  px(cx - 20, y0 + 261 + bob, 7, 2, 'rgba(60,45,20,.65)');
  px(cx - 20, y0 + 264 + bob, 5, 1, 'rgba(60,45,20,.45)');
  taper(cx, y0 + 338 + bob, y0 + 350 + bob, 54, 40, COL.apronShade);  // 下摆圆角压暗

  // ---- 左臂：垂在身侧，前臂到展台就被挡住 ----
  limb(cx - 25, y0 + 218 + bob, cx - 35, y0 + 266 + bob, 20, COL.shirt);
  px(cx - 45, y0 + 264 + bob, 21, 3, '#39496a');                 // 袖口
  px(cx - 45, y0 + 264 + bob, 21, 1, 'rgba(255,255,255,.16)');
  limb(cx - 35, y0 + 266 + bob, cx - 33, y0 + 316 + bob, 15, COL.skin);
  px(cx - 40, y0 + 270 + bob, 3, 30, 'rgba(255,255,255,.06)');
  px(cx - 29, y0 + 272 + bob, 2, 28, 'rgba(120,80,50,.20)');

  // ---- 头：耳朵、脸、短发、帽子 ----
  ellipseFill(cx - 26, y0 + 166 + bob, 5, 9, '#d3a077');         // 耳朵（被头盖掉一半）
  ellipseFill(cx + 26, y0 + 166 + bob, 5, 9, '#d3a077');
  ellipseFill(cx, y0 + 168 + bob, 27, 27, COL.skin);
  ellipseFill(cx + 3, y0 + 166 + bob, 22, 23, 'rgba(120,80,50,.09)');  // 右脸暗面
  px(cx - 27, y0 + 150 + bob, 3, 24, 'rgba(120,80,50,.10)');
  px(cx - 28, y0 + 165 + bob, 2, 5, 'rgba(120,80,50,.35)');      // 耳窝
  px(cx + 26, y0 + 165 + bob, 2, 5, 'rgba(120,80,50,.35)');
  px(cx - 8, y0 + 188 + bob, 16, 3, 'rgba(190,130,95,.18)');     // 腮的软阴影
  ellipseFill(cx, y0 + 193 + bob, 19, 2, 'rgba(150,95,70,.16)'); // 下颌暗
  px(cx - 8, y0 + 192 + bob, 15, 1, 'rgba(255,232,205,.10)');    // 下巴接光

  // 帽下露出的短发：刘海有高低，不是一条直线
  const fringe = [3, 6, 4, 7, 5, 8, 4, 6, 3, 5];
  for (let i = 0; i < 10; i++){
    px(cx - 27 + i * 6, y0 + 156 + bob, 6, fringe[i], '#2a2220');
  }
  px(cx - 26, y0 + 162 + bob, 4, 12, '#2a2220');                 // 鬓角
  px(cx + 22, y0 + 162 + bob, 4, 12, '#2a2220');

  // 帽子：帽顶 + 帽墙 + 帽檐 + 白边
  taper(cx, y0 + 136 + bob, y0 + 150 + bob, 38, 48, COL.cap);
  px(cx - 19, y0 + 136 + bob, 38, 1, '#40506f');
  px(cx - 27, y0 + 150 + bob, 54, 8, COL.cap);
  px(cx - 27, y0 + 150 + bob, 54, 2, 'rgba(255,255,255,.14)');
  px(cx - 27, y0 + 158 + bob, 60, 5, '#2a3550');                 // 帽檐
  px(cx - 27, y0 + 158 + bob, 60, 1, '#46587a');
  px(cx - 27, y0 + 162 + bob, 60, 1, 'rgba(0,0,0,.30)');
  px(cx - 6, y0 + 149 + bob, 12, 1, '#e8eef4');                  // 白边
  px(cx + 8, y0 + 142 + bob, 9, 7, 'rgba(255,255,255,.16)');     // 帽徽
  px(cx + 10, y0 + 143 + bob, 5, 2, '#dfe3e8');
  px(cx + 10, y0 + 146 + bob, 5, 1, '#dfe3e8');
  px(cx - 22, y0 + 163 + bob, 44, 2, 'rgba(90,55,40,.18)');      // 帽檐下的阴影

  // ---- 脸：眉、眼、鼻、嘴 ----
  const glance = (now - glanceAt) < 0.5;
  const ex = glance ? 5 : 0;
  px(cx - 15, y0 + 164 + bob, 8, 2, '#4a3a30');                  // 眉毛
  px(cx + 7, y0 + 164 + bob, 8, 2, '#4a3a30');
  px(cx - 16, y0 + 165 + bob, 3, 1, 'rgba(74,58,48,.45)');        // 眉尾淡一点
  px(cx + 13, y0 + 165 + bob, 3, 1, 'rgba(74,58,48,.45)');
  ellipseFill(cx - 10 + ex, y0 + 172 + bob, 4, 4, '#2a2430', 1);  // 眼（圆角）
  ellipseFill(cx + 10 + ex, y0 + 172 + bob, 4, 4, '#2a2430', 1);
  px(cx - 12 + ex, y0 + 170 + bob, 2, 2, '#ffffff');             // 眼里的光
  px(cx + 8 + ex, y0 + 170 + bob, 2, 2, '#ffffff');
  px(cx - 13 + ex, y0 + 174 + bob, 2, 1, 'rgba(255,255,255,.28)');
  px(cx + 7 + ex, y0 + 174 + bob, 2, 1, 'rgba(255,255,255,.28)');
  px(cx - 1, y0 + 176 + bob, 1, 3, 'rgba(190,130,95,.30)');      // 鼻梁
  px(cx - 2, y0 + 179 + bob, 4, 2, 'rgba(190,130,95,.34)');      // 鼻头
  px(cx - 2, y0 + 179 + bob, 2, 1, 'rgba(240,203,164,.70)');
  px(cx + 1, y0 + 180 + bob, 1, 1, 'rgba(120,70,50,.32)');
  px(cx - 5, y0 + 185 + bob, 10, 2, '#7a4a40');                  // 嘴
  px(cx - 4, y0 + 186 + bob, 8, 1, '#a9625a');                   // 下唇
  px(cx - 3, y0 + 184 + bob, 4, 1, 'rgba(255,255,255,.22)');     // 上唇高光
  px(cx + 4, y0 + 187 + bob, 1, 1, 'rgba(120,80,60,.30)');       // 嘴角影
}

/** 手要画在便当之后，落手才压得住便当。
    两截手臂（上臂 + 前臂），肘部靠解三角形算出来 —— 抬手、落手都自然弯肘，
    不会是一根从肩膀戳到台面的直棍。 */
function drawClerkArm(pose){
  const cx = Math.round(pose.cx);

  // 精灵表版本：手臂已经长在身体那一格里了，这里只补一张贴纸
  if (CLERK_SHEET.ready){
    if (pose.sticker){
      const h = CLERK_HAND[clerkFrame(pose)];
      drawSticker(cx + CLERK_CELL.x + Math.round(h[0] - 12),
                  CLERK_CELL.y + pose.bob + Math.round(h[1] - 36));
    }
    return;
  }

  const hx = Math.round(pose.handX), hy = Math.round(pose.handY);

  const sx = cx + 25, sy = CLERK_DY + 216;          // 肩关节
  const dx = hx - sx, dy = hy - sy;
  const d0 = Math.hypot(dx, dy) || 1;
  const d = clamp(d0, 30, 150);
  const ux = dx / d0, uy = dy / d0;
  const L1 = 58, L2 = 58;
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  let nx = -uy, ny = ux;                            // 垂直方向里取朝画面右侧的
  if (nx < 0){ nx = -nx; ny = -ny; }
  const ex = sx + ux * a + nx * hh;
  const ey = sy + uy * a + ny * hh;

  // 上臂：短袖衬衫；肘下一道浅色袖口，前臂露出皮肤
  limb(sx, sy, ex, ey, 21, COL.shirt);
  limb(ex, ey, hx, hy, 16, COL.skin);
  const vx = (hx - ex) / (Math.hypot(hx - ex, hy - ey) || 1);
  const vy = (hy - ey) / (Math.hypot(hx - ex, hy - ey) || 1);
  ellipseFill(ex + vx * 3, ey + vy * 3, 12, 10, COL.sleeve);
  ellipseFill(ex + vx * 3, ey + vy * 3, 9, 8, '#8c96a6');
  px(ex - 2, ey - 8, 3, 6, 'rgba(255,255,255,.20)');   // 袖子接光
  // 手腕的暗面
  ellipseFill(hx - vx * 13, hy - vy * 13, 7, 6, 'rgba(160,100,75,.30)');
  // 手：掌 + 拇指 + 指缝
  ellipseFill(hx, hy, 13, 11, COL.skin);
  px(hx - 4, hy - 7, 8, 3, '#f0cba4');
  px(hx + 5, hy + 1, 6, 5, COL.skin);
  px(hx + 8, hy + 2, 3, 3, '#d8a87d');
  px(hx - 1, hy + 4, 1, 4, 'rgba(180,120,95,.35)');
  px(hx + 3, hy + 4, 1, 4, 'rgba(180,120,95,.30)');

  // 手上的贴纸：只有真动作才有。它是 24×21 的一块饱和红 ——
  // 假动作（嗒）的时候手里什么都没有，两个姿态一眼就能分开。
  if (pose.sticker) drawSticker(hx - 12, hy - 36);
}

/* 别人的手：从画面左边伸进来，落在便当上。
   提前**一整拍**开始动 —— 和声音里的「唰」同一下起步，所以警告声和动作是同一件事；
   真正该按的那一拍是下一拍的「嘭」，画面只是确认。 */
function rivalPose(beat){
  const ns = nextShove(beat);
  const pv = prevShove(beat);
  let ev = null, p = 0, mode = 'reach';

  if (pv && beat >= pv.beat - 0.001 && beat - pv.beat < RIVAL_OUT){
    const k = clamp((beat - pv.beat) / RIVAL_OUT, 0, 1);
    ev = pv;
    if (pv.rt && pv.rt.hit){
      p = 1 - smooth(k);        // 被你抢先，缩回去
      mode = 'recoil';
    } else {
      p = 1 - smooth(k) * 0.72; // 拿到了，往回收
      mode = 'take';
    }
  } else if (ns && beat >= ns.beat - RIVAL_IN && beat < ns.beat){
    ev = ns;
    /* 「唰」响的**那一瞬间**她就得已经出现在画面上了。
       原来的曲线在这一拍是 p=0 —— 声音响了，屏幕上还没有这个人，
       于是那个预告音听起来就是「空放」：有声音，没有人。
       所以起手给一个 0.16 的起跳，再三次方加速扑过来：
       声音落下的同一帧，她的手臂已经在柜台上了。 */
    const k = clamp((beat - (ns.beat - RIVAL_IN)) / RIVAL_IN, 0, 1);
    p = 0.16 + 0.84 * (1 - (1 - k) * (1 - k) * (1 - k));
    mode = 'reach';
  }

  if (!ev || p <= 0.005) return null;

  // 她站在柜台前面，就在要抢的那一格旁边；侧身，所以只有窄窄一条。
  const tx = sceneX(ev.slot);
  const ty = BENTO_Y + 18;
  const bx = Math.max(60, Math.min(tx - 225, W - 90));  // 站在目标左边两格的空档里，别挡住便当
  const sx = bx + 38, sy = 272;

  return {
    who: ev.who || 'aunt',
    mode, p, slot: ev.slot,
    bodyX: bx + p * 18,
    shoulderX: sx, shoulderY: sy,
    handX: sx + (tx - sx) * p,
    handY: sy + (ty - sy) * p,
  };
}

/** 顾客的精灵表版本：身体钉在「伸手那一帧的手压着便当」的位置上，
    换帧只动手 —— 伸手 / 攥拳（收手或被你抢了之后的空拳）。 */
function drawRivalSprite(r){
  const S = RIVAL_SHEET[r.who];
  if (!S || !S.sheet.ready) return false;

  const tx = sceneX(r.slot);
  let fr, off;
  if (r.mode === 'take'){ fr = S.take; off = (1 - r.p) * 110; }
  else if (r.mode === 'recoil'){ fr = S.fist; off = (1 - r.p) * 110; }
  else { fr = S.reach; off = (1 - r.p) * 70; }

  const cx = Math.round(tx - S.anchor - off);
  const cy = Math.round(297 - S.reach.hy);
  g.drawImage(S.sheet.img, fr.f * S.w, 0, S.w, S.h, cx, cy, S.w, S.h);

  if (r.mode === 'take'){
    const K = GOODS_LOOK[slots[r.slot] && slots[r.slot].kind] || GOODS_LOOK.bento;
    const hx = Math.round(cx + fr.hx), hy = Math.round(cy + fr.hy);
    // 货就攥在她那只手上，跟着收回去 —— 台面那一份已经藏起来了
    px(hx - 33, hy - 33, 66, 33, K.box);
    px(hx - 27, hy - 30, 54, 18, K.top);
    px(hx - 18, hy - 27, 12, 9, K.a);
    px(hx + 9, hy - 27, 9, 9, K.b);
    px(hx - 27, hy - 30, 54, 3, 'rgba(255,255,255,.12)');
  }
  return true;
}

function drawRival(r){
  if (!r) return;
  window.__rival = r;   // 调试用：截图工具可以读当前抢的人的坐标
  if (drawRivalSprite(r)) return;

  const c = RIVAL[r.who] || RIVAL.aunt;
  const bx = Math.round(r.bodyX);
  const hx = Math.round(r.handX), hy = Math.round(r.handY);
  const rim = '#140f16';

  // 肩 -> 手：肘往下垂一点，手臂不是一根直棍
  const sx = r.shoulderX, sy = r.shoulderY;
  const ex = sx + (hx - sx) * 0.52;
  const ey = (sy + hy) / 2 + 26;

  // ---- 剪影：她也得从花花的货架前跳出来 ----
  // 只比身子大 1~2px，露出的是描边，不是黑块 —— 剪影别再比身子宽一截
  ellipseFill(bx, 268, 32, 19, rim);
  taper(bx, 262, H, 60, 78, rim);
  ellipseFill(bx + 6, 201, 29, 29, rim);

  // ---- 身子：侧身的顾客，被画面下沿切掉 ----
  ellipseFill(bx, 268, 31, 18, c.sleeve);              // 肩
  taper(bx, 262, H, 58, 78, c.sleeve);                 // 身子
  px(bx + 12, 268, 18, H - 268, 'rgba(0,0,0,.20)');    // 侧身暗面
  px(bx - 29, 268, 3, H - 268, 'rgba(255,255,255,.05)');
  for (let y = 276; y < H; y += 5){                    // 针织纹
    px(bx - 24, y, 48, 1, 'rgba(255,255,255,.025)');
  }
  px(bx + 20, 268, 3, H - 268, 'rgba(0,0,0,.16)');     // 开衫前襟
  for (let y = 300; y < H; y += 34){                   // 扣子
    px(bx + 21, y, 3, 3, '#d8b85e');
    px(bx + 21, y, 1, 1, 'rgba(255,255,255,.35)');
  }

  // 脖子：窄一点，左边接光、右边压暗，下颌下压一层影（下缘藏在围巾里）
  px(bx - 4, 220, 18, 32, '#d8a87d');
  px(bx - 4, 222, 4, 26, 'rgba(255,235,205,.10)');
  px(bx + 9, 224, 5, 24, 'rgba(150,90,60,.20)');
  px(bx - 4, 228, 18, 10, 'rgba(120,70,50,.35)');
  px(bx - 4, 242, 18, 6, 'rgba(120,70,50,.18)');
  // 围巾：一圈 + 垂下的一个角（压到肩线，别露出脖子根）
  px(bx - 17, 248, 36, 12, c.cuff);
  px(bx - 17, 248, 36, 2, 'rgba(255,255,255,.18)');
  px(bx - 17, 258, 36, 2, 'rgba(0,0,0,.12)');
  px(bx + 8, 256, 9, 14, c.cuff);
  px(bx + 8, 266, 9, 2, 'rgba(0,0,0,.15)');

  // ---- 头：侧脸朝右 ----
  // 后脑的头发先铺底（大妈是长发，大叔是短发）
  ellipseFill(bx - 4, 184, 32, 21, c.hair);
  if (r.who === 'aunt'){
    // 长发：往后脑下面垂、收成楔形，别一块 22×50 的硬矩形挂在脖子边
    ellipseFill(bx - 22, 196, 12, 26, c.hair);
    taper(bx - 22, 200, 246, 20, 10, c.hair);
  } else {
    // 大叔短发：沿着耳后收圆
    ellipseFill(bx - 24, 194, 10, 12, c.hair);
    ellipseFill(bx - 24, 208, 7, 7, c.hair);
  }
  // 脸
  ellipseFill(bx + 6, 201, 27, 27, c.hand);
  ellipseFill(bx + 9, 199, 20, 22, 'rgba(120,70,50,.06)');  // 侧脸暗面
  // 刘海：压在额头上，不盖到眼睛
  ellipseFill(bx + 12, 179, 18, 8, c.hair);
  // 脸缘的鬓发：沿轮廓收成一条楔形，不切进脸颊（大叔的短一点）
  const lockLen = r.who === 'aunt' ? 22 : 12;
  for (let i = 0; i < lockLen; i++){
    const hw = Math.max(1, 7 - Math.floor(i / 4));
    px(bx - 20, 183 + i, hw, 1, c.hair);
  }
  // 发丝高光
  px(bx - 22, 178, 16, 2, 'rgba(255,255,255,.16)');
  px(bx + 6, 176, 14, 2, 'rgba(255,255,255,.12)');
  // 耳朵 + 耳环（侧脸时耳朵在后半张脸）
  ellipseFill(bx - 9, 204, 4, 6, '#d8a87d');
  ellipseFill(bx - 9, 204, 2, 4, 'rgba(120,70,50,.18)');
  if (r.who === 'aunt'){
    px(bx - 10, 214, 3, 3, '#e8c25a');
    px(bx - 10, 214, 1, 1, '#fff0b8');
  }
  // 眼 + 眉 + 睫毛
  px(bx + 16, 188, 7, 5, '#2a2430');
  px(bx + 20, 189, 2, 2, '#ffffff');
  px(bx + 14, 186, 9, 2, 'rgba(60,40,40,.55)');
  px(bx + 23, 187, 3, 1, '#2a2430');
  // 侧脸的鼻子：鼻梁 -> 鼻头 -> 鼻底
  px(bx + 29, 197, 4, 3, 'rgba(160,100,70,.25)');
  px(bx + 31, 200, 4, 6, c.hand);
  px(bx + 33, 204, 4, 3, c.hand);
  px(bx + 34, 206, 3, 2, '#c98f68');
  // 嘴 + 下唇（收在脸缘里面，别戳出去）
  px(bx + 20, 214, 7, 2, '#8a4a4a');
  px(bx + 21, 213, 4, 1, 'rgba(255,255,255,.20)');
  px(bx + 20, 216, 7, 1, 'rgba(90,40,40,.30)');
  // 腮红
  px(bx + 14, 209, 8, 3, 'rgba(210,110,90,.14)');

  if (r.who === 'aunt'){
    // 后脑的圆发髻 + 金簪
    ellipseFill(bx - 28, 171, 13, 12, c.hair);
    ellipseFill(bx - 30, 169, 6, 5, 'rgba(255,255,255,.14)');
    px(bx - 35, 167, 9, 2, '#e8c25a');
    px(bx - 27, 164, 12, 2, '#e8c25a');
  } else {
    // 大叔：短头发 + 一顶粗呢鸭舌帽（帽色要比头发亮，才分得开）
    ellipseFill(bx + 1, 176, 27, 9, '#5a5244');
    px(bx - 16, 168, 36, 2, 'rgba(255,255,255,.12)');
    px(bx - 22, 181, 52, 4, '#494338');            // 帽檐
    px(bx - 22, 181, 52, 1, 'rgba(255,255,255,.16)');
    px(bx + 26, 182, 6, 3, '#3e382e');             // 前檐尖
    px(bx - 20, 185, 48, 2, 'rgba(0,0,0,.18)');    // 帽檐投影
  }

  // ---- 胳膊：上臂 + 前臂，肘下垂 ----
  limb(sx, sy, ex, ey, 30, c.sleeve);
  limb(ex, ey, hx, hy, 26, c.arm);
  ellipseFill(ex, ey, 15, 13, c.sleeve);
  // 袖口
  const dx = hx - ex, dy = hy - ey;
  const len = Math.hypot(dx, dy) || 1;
  const wx = hx - (dx / len) * 16, wy = hy - (dy / len) * 16;
  ellipseFill(wx, wy, 14, 11, c.cuff);
  // 手镯（大妈）
  if (r.who === 'aunt'){
    ellipseFill(wx - (dx / len) * 10, wy - (dy / len) * 10, 9, 6, '#e8c25a');
    px(wx - (dx / len) * 10, wy - (dy / len) * 10 - 4, 3, 1, '#fff0b8');
  }
  // 手：掌压在便当上，手指朝前
  ellipseFill(hx, hy, 20, 16, c.hand);
  px(hx + 8, hy - 8, 10, 4, c.hand);
  px(hx + 10, hy - 3, 10, 4, c.hand);
  px(hx + 9, hy + 2, 10, 4, c.hand);
  px(hx + 8, hy + 6, 9, 3, '#d8a87d');
  px(hx + 9, hy - 7, 8, 1, 'rgba(255,255,255,.18)');
  px(hx - 4, hy - 12, 10, 4, c.hand);      // 拇指
  px(hx - 3, hy - 12, 7, 1, 'rgba(255,255,255,.15)');

  // 抢到了：攥着便当往回收。便当跟在手背上，别举太高。
  if (r.mode === 'take' && r.p > 0.5){
    const K = GOODS_LOOK[slots[r.slot] && slots[r.slot].kind] || GOODS_LOOK.bento;
    px(hx - 33, hy - 33, 66, 33, K.box);
    px(hx - 27, hy - 30, 54, 18, K.top);
    px(hx - 18, hy - 27, 12, 9, K.a);
    px(hx + 9, hy - 27, 9, 9, K.b);
    px(hx - 27, hy - 30, 54, 3, 'rgba(255,255,255,.12)');
  }
}

function drawPlayer(now){
  // 横版里你就是镜头：不画身体，只有一只手从画面下沿伸上来。
  // 起点跟着目标走，每一格的胳膊长度都一样，不会横贯整个柜台。
  const ext = (now - grabAt);
  const k = clamp(ext / 0.17, 0, 1);
  if (k > 0 && k < 1){
    const arc = Math.sin(k * Math.PI);
    const handX = grabX + 78 * (1 - arc);
    const handY = 594 + (BENTO_Y + 18 - 594) * arc;
    // 两截：上臂从画面外伸进来，肘部在小臂一半的地方，别画成一根直棍
    limb(grabX + 132, 624, grabX + 90, 468, 36, '#232c3d');
    limb(grabX + 90, 468, handX, handY, 27, '#2b3346');
    // 袖口 + 手
    const dx = handX - (grabX + 90), dy = handY - 468;
    const len = Math.hypot(dx, dy) || 1;
    ellipseFill(handX - (dx / len) * 15, handY - (dy / len) * 15, 18, 15, '#1b2230');
    ellipseFill(handX, handY, 18, 15, '#3a4560');
    px(handX - 9, handY - 9, 18, 3, '#4a5878');       // 指节
    px(handX - 9, handY - 3, 18, 3, 'rgba(255,255,255,.08)');
    px(handX + 12, handY - 3, 6, 6, '#3a4560');
  }
}

/** 冷白灯下的暗角：超市的光是平的，靠四周压暗撑出空间 */
function drawLight(){
  const vg = g.createRadialGradient(480, 252, 156, 480, 288, 600);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.40)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
}

function drawEffects(now){
  for (const e of effects){
    const k = (now - e.born) / 0.5;
    if (k > 1) continue;
    const r = 12 + k * 54;
    g.globalAlpha = (1 - k) * 0.8;
    if (e.kind === 'grab'){
      g.strokeStyle = COL.ok;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(e.x, e.y, r, 0, Math.PI * 2);
      g.stroke();
    } else {
      g.strokeStyle = COL.bad;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(e.x - 15, e.y - 15); g.lineTo(e.x + 15, e.y + 15);
      g.moveTo(e.x + 15, e.y - 15); g.lineTo(e.x - 15, e.y + 15);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}

function drawFlash(now){
  if (!flashColor || now > flashUntil) return;
  const a = clamp((flashUntil - now) / 0.2, 0, 1) * 0.16;
  g.globalAlpha = a;
  px(0, 0, W, H, flashColor);
  g.globalAlpha = 1;
}

function render(now, beat){
  const pose  = clerkPose(beat);
  const rival = rivalPose(beat);

  g.drawImage(backdrop, 0, 0);
  drawClerkBody(pose, beat, now);   // 站在柜台后面，先画
  drawCounter();                    // 柜台挡住他的下半身
  // 人家已经把这份攥走了，台上就别再画一份
  drawBentos(rival && rival.mode === 'take' ? rival.slot : -1);
  drawClerkArm(pose);               // 手要压在便当上
  drawRival(rival);
  drawPlayer(now);
  drawLight();
  drawEffects(now);
  if (window.NEKO_FILM) NEKO_FILM(g);
  drawFlash(now);
}

/* ============================================================
   主循环
   ============================================================ */

let lastT = performance.now() / 1000;
let pressedOnce = false;

function bot(beat){
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (beat >= t.beat - 0.02) hit(t);
  }
}

function loop(ts){
  requestAnimationFrame(loop);
  const now = ts / 1000;
  const dt = Math.min(0.05, Math.max(0.001, now - lastT));
  lastT = now;

  if (FREEZE != null){
    if (state !== 'play') start();
    if (state === 'play'){
      if (GRAB_DEMO){ grabAt = now - 0.085; grabX = BENTO_X[2] + BENTO_W / 2; }
      updateHUD(FREEZE);
      render(now, FREEZE);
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
    update(beat, dt);
    if (beat >= TOTAL) finish();
    render(now, beat);
  } else {
    render(now, state === 'menu' ? 0 : songBeat());
  }
}

/* ============================================================
   尺寸 / 事件
   ============================================================ */

function resize(){
  const pad = 24;
  /* 窗口够大就按整数倍放大（像素不糊）；小窗不跟任意小数缩：
     只取 3/4、2/3、1/2，像素格才不会忽宽忽窄 */
  const fit = Math.min((innerWidth - pad) / W, (innerHeight - pad - 16) / H);
  const s = fit >= 1 ? Math.floor(fit)
          : fit >= 0.75 ? 0.75
          : fit >= 2 / 3 ? 2 / 3
          : 0.5;
  screenEl.style.width  = (W * s) + 'px';
  screenEl.style.height = (H * s) + 'px';
  screenEl.style.fontSize = (16 * s) + 'px';
}

addEventListener('resize', resize);
resize();

addEventListener('keydown', e => {
  if (e.repeat) return;
  if (CALIB.active()) return;   // 校准面板自己收空格

  if (state === 'sounds'){
    if (e.code === 'Digit1') { e.preventDefault(); window.__soundsPlay(0); }
    else if (e.code === 'Digit2') { e.preventDefault(); window.__soundsPlay(1); }
    else if (e.code === 'Digit3') { e.preventDefault(); window.__soundsPlay(2); }
    else if (e.code === 'Digit4') { e.preventDefault(); window.__soundsPlay(3); }
    else if (e.code === 'Digit5') { e.preventDefault(); window.__soundsPlay(4); }
    else if (e.code === 'Digit6') { e.preventDefault(); window.__soundsPlay(5); }
    else if (e.code === 'Space') { e.preventDefault(); window.__soundsDemo(); }
    return;
  }

  if (e.code === 'Space' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD'){
    e.preventDefault();
    if (state === 'play') onPress();
    else if (state === 'menu') start();
  }
});

/* ============================================================
   ?sounds=1 —— 只听声音。调音色时用，不跑关卡。
   ============================================================ */

function soundTest(){
  state = 'sounds';

  const ensure = () => {
    if (NO_AUDIO) return;
    try {
      Snd.init();
      if (Snd.ctx.state === 'suspended') Snd.ctx.resume();
    } catch (_){}
  };

  const rows = [
    ['1', '嘶', 'tear',      '手上有贴纸 · 预告（亮）→ 接着按'],
    ['2', '嘶', 'tearEmpty', '手上没贴纸 · 预告（闷）→ 别按'],
    ['3', '啪', 'slap',      '贴纸落下 · 按'],
    ['4', '嗒', 'tock',      '空手敲柜台 · 别按'],
    ['5', '唰', 'reach',     '别人的手伸进来 · 预告'],
    ['6', '嘭', 'shove',     '她的手拍下去 · 按'],
  ];

  overlay.innerHTML = `
    <h1>听音</h1>
    <p class="sub">亮嘶 → 按，闷嘶 → 别按 · 唰 → 嘭</p>
    <div class="how">
      ${rows.map(r => `<div><i>${r[0]} ${r[1]}</i><span>${r[3]}</span></div>`).join('')}
    </div>
    <button id="demo">连起来听一遍</button>
    <p class="key">按 1–6 单听 · 空格 连听</p>
  `;
  overlay.style.display = '';
  overlay.classList.add('show');

  const play = i => {
    ensure();
    Snd[rows[i][2]](Snd.now() + 0.02);
  };

  // 三组：亮嘶 → 啪 | 闷嘶 → 嗒 | 嘶 啪 唰 嘭
  const demo = () => {
    ensure();
    const t0 = Snd.now() + 0.15;
    const B = BEAT;
    Snd.tear(t0 + 0 * B);
    Snd.slap(t0 + 1 * B);
    Snd.tearEmpty(t0 + 2 * B);
    Snd.tock(t0 + 3 * B);
    Snd.tear(t0 + 4 * B);
    Snd.slap(t0 + 5 * B);
    Snd.reach(t0 + 6 * B);
    Snd.shove(t0 + 7 * B);
  };

  document.getElementById('demo').onclick = demo;
  window.__soundsPlay = play;
  window.__soundsDemo = demo;
}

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

/* 菜单背景、?seek= 预览和无头测试都直接读谱面，进主循环前先把当前谱铺好 */
buildLane();

if (AUTO || FREEZE != null){
  setTimeout(() => { if (state === 'menu') start(); }, 60);
}

buildBackdrop();

/* 无头验收：?selftest=1 不起渲染，直接把整张谱跑完，结果写进标题。
   用来确认「每个目标都打得中、结算数字对得上」，不依赖 rAF 的时序。 */
if (QP.get('sounds') === '1'){
  render(performance.now() / 1000, 0);
  soundTest();
} else if (QP.get('selftest') === '1'){
  const step = 0.02;
  for (let b = 0; b <= TOTAL + 0.5; b += step){
    for (const t of TARGETS){
      if (!t.hit && !t.done && b >= t.beat - 0.02) hit(t);
    }
    for (const t of TARGETS){
      if (!t.hit && !t.done && b > t.beat + HIT_SEC() / BEAT) miss(t);
    }
  }
  const s = result();
  document.title = 'SELFTEST hits=' + s.hits + ' missed=' + s.miss +
    ' grabbed=' + grabbed + ' combo=' + bestCombo +
    ' acc=' + Math.round(s.acc * 100) +
    ' rank=' + s.rank + ' targets=' + s.total +
    ' perfect=' + s.perfect + ' early=' + s.early + ' late=' + s.late +
    ' extra=' + s.extra;
} else {
  requestAnimationFrame(loop);
}

})();
