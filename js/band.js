/* ============================================================
   合わせ —— 学校·第 2 关（放課後 · 軽音部）

   你是躲在器材堆后面的管理人，包里的猫不能出声。
   乐队在排练。**要你动的每一拍，前面一定先有一声只属于它的预告**
   —— 口诀还是那一句：听到声音，数一拍，再动手。

     カッカッ stick   鼓手拿鼓棒互击      → 下一拍拍一下包
     ジャッ  strumCue 预告：短促的三弦上扫 → 下一拍按住
     ジャーン strum   落点：低的四弦长和弦 → 按下去的那一下就是按住
     ペタン  damp    手掌闷住弦          → 下一拍松手
     チュン  tuning  他在拧弦（假）      → 下一拍只是闷弦，别动
     スカッ  scrape  闷弦上划一下        → 假动作的落点，不要按

   动作有四类，提示音也刚好四个，各自占一块音区：
   闭着眼睛也应该分得出「点 / 按住 / 松手 / 别动」。
   底鼓是一拍一下的表；提示音不是拍子，是乐手自己的一个动作。

   判定点 = 每一次该按 / 该松。错了只扣分，不会当场结束；
   打完看总分，B 才算合上了。猫要是叫了，就是漏了一下。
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
const NO_AUDIO  = QP.get('noaudio') === '1';
const BOT       = QP.get('bot') === '1';
const AUTO      = QP.get('auto') === '1';
const DEBUG     = QP.get('debug') === '1';
const FREEZE    = QP.has('freeze') ? parseFloat(QP.get('freeze')) : null;
const PRESS_AT  = QP.has('pressat') ? parseFloat(QP.get('pressat')) : null;
const RELEASE_AT= QP.has('releaseat') ? parseFloat(QP.get('releaseat')) : null;
const POSE      = QP.get('pose') || '';          // press / tap / miss，定格手测用
const SEEK_BAR  = Math.max(0, Math.min(CHART_BAND.totalBars,
                    parseInt(QP.get('seek') || '0', 10) || 0));

const BEAT  = CHART_BAND.BEAT;
const TOTAL = CHART_BAND.totalBeats;
const HIT_SEC = () => JUDGE.window;              // 随难度变，每次现取

/* ---------- 配色 ---------- */
const COL = {
  void:'#08060a',
  wall:'#3a2f3e', wallLow:'#302739', side:'#271f30',
  floor:'#241d29', floorSeamA:'#1a1522', floorSeamB:'#2e2737', base:'#191421',
  duskTop:'#221c40', duskMid:'#8b4b5d', duskLow:'#f0a064',
  sun:'#ffdda0', sunCore:'#fff6dc', cloud:'#b65b60', cloudHi:'#f09579',
  frame:'#3a3034', frameHi:'#5a4c50', frameLo:'#241d20',
  foam:'#443a3e', foamHi:'#55484c', foamLo:'#31282c',
  rug:'#682c2d', rugHi:'#95453f', rugLo:'#45191b',
  amp:'#2a2326', ampHi:'#3a3033', ampLo:'#1a1517', cone:'#151113', coneHi:'#3a3234',
  band:'#1a151f', bandHi:'#262030', rim:'#e2a06a', rimHot:'#ffcf96',
  guitar:'#4a2a22', guitarHi:'#7a4632', neck:'#3a2a22',
  kit:'#2f272b', kitHi:'#4b3e43', metal:'#8a7a72', metalHi:'#c9b6a6',
  kitShell:'#452833', kitShellHi:'#67394a',
  head:'#cbb89d', headHi:'#e7d7bd', brass:'#a97e4f', brassHi:'#e8c48c',
  bag:'#5a4838', bagHi:'#6f5a45', bagLo:'#42342a', bagDeep:'#2a2018',
  cat:'#e8e3d8', catShade:'#cfc6b8', catLo:'#3a3040', catPink:'#d3a8a5',
  skin:'#e0b48c', skinLo:'#c99a72',
  you:'#232c3d', youHi:'#2b3346', cuff:'#39425a',
  ok:'#f3c46a', bad:'#e0777f',
};

/* ---------- 版面：房间还是「切开的盒子」，只是这回视线抬到了乐队 ----------
   后墙整面开窗，夕陽从窗里进来，三个人站在窗前的逆光里。
   前景左下是你的包（猫探头），右下留四拍条。 */
const ROOM = { bl: 54, br: 906, bt: -40, bb: 192, fl: -200, fr: 1160, fb: 700, wh: 232 };
const ST = makeStage(ROOM, () => g);

const WIN = { u0: 0.36, u1: 0.88, h0: 0.035, h1: 0.86 };   // 后墙上的大窗
const SUN = { u: 0.685, h: 0.58 };

const AMP = { u0: 0.14, u1: 0.325, v0: 0.16, v1: 0.36, h: 118 };

/* 三个乐手站位（脚底） */
const DRUMMER = { u: 0.72, v: 0.24 };
const BASSIST = { u: 0.57, v: 0.17 };
const GUITAR  = { u: 0.46, v: 0.20 };
const MIC     = { u: 0.615, v: 0.19 };

/* 前景：包 / 猫 / 手（屏幕坐标，不参加透视） */
const BAG = { x: 64, y: 404, w: 156, h: 112 };
const CAT_HEAD = { x: 142, y: 370, rx: 26, ry: 19 };
const HAND_REST  = { x: 94, y: 414 };
const HAND_PRESS = { x: 96, y: 428 };

/* 三个乐手的精灵表：3×3，行 = 吉他 / 贝斯 / 鼓手，列 = 待机 / 抬起 / 落下。
   图没到、没这个文件、或 ?sheets=0 时退回代码画的三个人。 */
const MICRO = QP.get('micro') !== '0';   // ?micro=0 关掉精灵表的待机微动，做对比
const BAND = { img: null, ready: false };
const BSP_W = 240, BSP_H = 280, BSP_AX = 120, BSP_AY = 270;
if (QP.get('sheets') !== '0'){
  const bimg = new Image();
  bimg.onload = () => { BAND.img = bimg; BAND.ready = true; };
  bimg.src = 'art/band-sheet.png';
}

/* 包里探头的猫：和家 / インターホン / 中转同一张白猫精灵表（3×2 表情）。
   ?catbag=0 或图没到就退回原来的代码猫。 */
const CATBAG = { img: null, ready: false };
const CBP_W = 160, CBP_H = 160, CBP_AX = 80, CBP_AY = 158;
if (QP.get('catbag') !== '0'){
  const cimg = new Image();
  cimg.onload = () => { CATBAG.img = cimg; CATBAG.ready = true; };
  cimg.src = 'art/catbag-sheet.png';
}

/* ---------- 运行时 ---------- */
let state = 'menu';            // menu | play | result | pause | sounds
let nextBeat = 0;
let startAudioT = 0, startPerfT = 0;

let keyDown = false;           // 手压在包上
let pressK = 0;                // 压下去的动画 0..1
let tapK = 0;                  // 拍一下的余韵 1→0

let hits = 0, missed = 0, combo = 0, bestCombo = 0, whiffs = 0;
let tapHits = 0, holdHits = 0, releaseHits = 0;
let skipped = 0;               // ?seek= 跳过的判定点，不算进分母

let effects = [];
let flashColor = null, flashUntil = 0;
let catMissAt = -9, catHitAt = -9;
let lastKind = '', lastAt = -9;

let TARGETS = [], BY_BEAT = new Map(), PAIR_OF = new Map();
let EVENTS = [], SPANS = [], FAKES = [];

/* 每一次松开都绑定到同一次按住：没按下去过就直接松，不算命中 */
function buildLane(){
  CHART_BAND.use(JUDGE.chartName);

  PAIR_OF = new Map();
  for (const s of CHART_BAND.holdSpans) PAIR_OF.set(s.to, s.from);

  TARGETS = CHART_BAND.targets.map((e, i) => ({
    beat: e.beat, kind: e.kind, src: e,
    pairBeat: PAIR_OF.get(e.beat),
    hit: false, done: false, i,
  }));
  BY_BEAT = new Map(TARGETS.map(t => [t.beat, t]));
  SPANS = CHART_BAND.holdSpans.map(s => ({
    from: s.from, to: s.to,
    downT: BY_BEAT.get(s.from), upT: BY_BEAT.get(s.to),
  }));
  EVENTS = CHART_BAND.score.slice();     // 含假动作：手势要用
  FAKES  = CHART_BAND.fakes.slice();
}

/* ---------- DOM ---------- */
const screenEl = document.getElementById('screen');
const overlay  = document.getElementById('overlay');
const secEl    = document.getElementById('sec');
const comboEl  = document.getElementById('combo');
const messEl   = document.getElementById('mess');
const barEl    = document.getElementById('barfill');
const beatEl   = document.getElementById('beat');
const cueEl     = document.getElementById('cue');
const cueTagEl  = document.getElementById('cueTag');
const cueActEl  = document.getElementById('cueAct');
const cueHintEl = document.getElementById('cueHint');
const cueFillEl = document.getElementById('cueFill');

/* ---------- 画图小工具 ---------- */
const px = (x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
const quad = (a, b, c, d, col) => {
  g.fillStyle = col; g.beginPath();
  g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
  g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]);
  g.closePath(); g.fill();
};
const ell = (x, y, rx, ry, col) => {
  g.fillStyle = col; g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
};
const hline = (x0, y, x1, col) => {
  g.fillStyle = col;
  g.fillRect(Math.round(x0), Math.round(y), Math.round(x1 - x0), 1);
};
const ellipseFill = (cx, cy, rx, ry, c, step) => {
  step = step || 2;
  g.fillStyle = c;
  const x0 = Math.round(cx), y0 = Math.round(cy);
  for (let y = -ry; y < ry; y += step){
    const yy = y + step / 2;
    const half = rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry)));
    g.fillRect(Math.round(x0 - half), y0 + Math.round(y), Math.round(half * 2), step);
  }
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = p => p * p * (3 - 2 * p);
const nowSec = () => performance.now() / 1000;
const lr = (a, b, t) => a + (b - a) * t;

function line(x0, y0, x1, y1, c, w){
  g.strokeStyle = c; g.lineWidth = w || 1;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}
function rrect(x, y, w, h, r, c){
  g.fillStyle = c; g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath(); g.fill();
}
const lg = (x0, y0, x1, y1, stops) => {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const s of stops) gr.addColorStop(s[0], s[1]);
  return gr;
};
function poly(pts, fill){
  g.fillStyle = fill; g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath(); g.fill();
}
function dashLine(x0, y0, x1, y1, c, w, on, off){
  g.strokeStyle = c; g.lineWidth = w; g.setLineDash([on, off]);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.setLineDash([]);
}
/* 上宽下窄的一片布 */
function taper(cx, y0, y1, w0, w1, c){
  const h = y1 - y0;
  for (let i = 0; i < h; i += 2){
    const w = Math.round(w0 + (w1 - w0) * (i / h));
    px(cx - w / 2, y0 + i, w, 2, c);
  }
}
/* 带子填出来的一根肢体 */
function limb(x0, y0, x1, y1, w, c){
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const hw = Math.max(1, w / 2);
  ST.poly([[x0 + nx * hw, y0 + ny * hw], [x1 + nx * hw, y1 + ny * hw],
           [x1 - nx * hw, y1 - ny * hw], [x0 - nx * hw, y0 - ny * hw]], c);
  if (w >= 4){
    ellipseFill(x0, y0, hw, hw, c, 2);
    ellipseFill(x1, y1, hw, hw, c, 2);
  }
}
/* 有描边的肢体 / 圆：先大一圈深色，再压本体 */
function olimb(x0, y0, x1, y1, w, c, ink){
  limb(x0, y0, x1, y1, w + 3.4, ink || '#3a2c22');
  limb(x0, y0, x1, y1, w, c);
}
function oell(x, y, rx, ry, c, ink){
  ell(x, y, rx + 1.6, ry + 1.6, ink || '#3a2c22');
  ell(x, y, rx, ry, c);
}

/* ============================================================
   音频调度
   ============================================================ */

const ROOTS = [73.42, 110.00, 98.00, 110.00];   // D · A · G · A

function schedule(){
  if (!Snd.isReady() || NO_AUDIO) return;
  const horizon = Snd.now() + 0.22;
  while (startAudioT + nextBeat * BEAT < horizon){
    scheduleBeat(nextBeat, startAudioT + nextBeat * BEAT);
    nextBeat++;
  }
}

function scheduleBeat(beat, at){
  const bar   = Math.floor(beat / 4);
  const inBar = beat - bar * 4;
  const sec   = CHART_BAND.sectionAtBeat(beat);

  /* ---- 提示音：每个动作提前一拍 ---- */
  const cue = CHART_BAND.cueMap.get(beat);
  if (cue){
    if (cue.kind === 'stick')      Snd.stick(at, 0.92);
    else if (cue.kind === 'strum') Snd.strumCue(at, 1.0);
    else if (cue.kind === 'damp')  Snd.damp(at, 0.92);
    else                           Snd.tuning(at, 0.95);
  }

  /* ---- 鼓：底鼓是一拍一下的表（提示音那一拍也留着，拍子不能断）；
     踩镲在提示音那一拍让开——它是宽频噪声，和「ジャッ」的高弦、拨片同区，
     不让开就会把预告盖成「鼓组的一部分」，耳朵里只剩落点那个大和弦。 ---- */
  Snd.kick(at, inBar === 0 ? 0.30 : 0.16);
  Snd.hat(at, cue ? 0.18 : (inBar === 0 ? 0.72 : 0.46));
  if (inBar !== 3) Snd.hat(at + BEAT / 2, 0.30);

  /* ---- 按住的时候才有军鼓的后拍：松开的那一拍军鼓就停 ---- */
  const inHold = SPANS.some(s => beat > s.from && beat < s.to);
  if (inHold && (inBar === 1 || inBar === 3)) Snd.snare(at, 0.46);

  /* ---- 贝斯：一小节一根根音，第 3 拍挑一下五度 ---- */
  if (bar >= 1 && (inBar === 0 || inBar === 2)){
    Snd.bass(at, inBar === 0 ? ROOTS[bar % 4] : ROOTS[bar % 4] * 1.5,
             inBar === 0 ? BEAT * 1.7 : BEAT * 0.8,
             inBar === 0 ? 0.15 : 0.10);
  }

  /* ---- 段落进来的那一下：镲片擦一下（提示音拍上让开） ---- */
  if (!cue && sec.name !== 'intro' && sec.bar === bar && inBar === 0 && bar > 0){
    Snd.hat(at, 1, true);
    Snd.snare(at, 0.36);
  }

  /* ---- 动作拍：乐手真的弹出来的声音 ---- */
  const acts = CHART_BAND.AT.get(beat);
  if (acts){
    for (const e of acts){
      if (e.kind === 'tap'){
        Snd.snare(at, 0.86);
        Snd.kick(at, 0.34);
      } else if (e.kind === 'hold'){
        Snd.strum(at, 1.7);
      } else if (e.kind === 'release'){
        Snd.damp(at, 1.1);
      } else if (e.kind === 'fake'){
        Snd.scrape(at, 1.0);
      }
    }
  }

  /* ---- 收尾：最后一小节留一个大和弦，让房间安静下来 ---- */
  if (bar === 31 && inBar === 1){
    Snd.strum(at, 1.35);
    Snd.hat(at, 1, true);
  }
}

/* ============================================================
   时钟 / 输入 / 判定
   ============================================================ */

function songBeat(){
  if (!NO_AUDIO && Snd.isReady()) return (Snd.now() - startAudioT) / BEAT;
  return (performance.now() / 1000 - startPerfT) / BEAT;
}

function nearest(beat, kinds){
  let best = null, bd = Infinity, bdelta = 0;
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (!kinds.includes(t.kind)) continue;
    const d = JUDGE.delta((beat - t.beat) * BEAT);
    const a = Math.abs(d);
    if (a < bd){ bd = a; bdelta = d; best = t; }
  }
  return (best && bd <= HIT_SEC()) ? { t: best, d: bdelta } : null;
}

function onDown(){
  if (state !== 'play') return;
  keyDown = true;
  const beat = songBeat();
  if (beat < -0.25) return;
  const n = nearest(beat, ['tap', 'hold']);
  if (n) hit(n.t, n.d);
  else whiff();
}

function onUp(){
  if (state !== 'play') return;
  keyDown = false;
  const beat = songBeat();
  if (beat < -0.25) return;
  const n = nearest(beat, ['release']);
  if (n){
    const d = BY_BEAT.get(n.t.pairBeat);
    if (!d || d.hit) hit(n.t, n.d);
  }
}

function hit(t, d){
  JUDGE.judge(d || 0);
  t.hit = true;
  hits++;
  combo++;
  bestCombo = Math.max(bestCombo, combo);
  lastKind = t.kind;
  lastAt = nowSec();
  if (t.kind === 'tap'){ tapHits++; tapK = 1; }
  else if (t.kind === 'hold'){ holdHits++; }
  else { releaseHits++; }
  catHitAt = nowSec();
  if (!NO_AUDIO && Snd.isReady()) Snd.press(Snd.now(), 1);
}

function whiff(){
  combo = 0;
  whiffs++;
  JUDGE.countExtra();
  if (!NO_AUDIO && Snd.isReady()) Snd.swish(Snd.now());
  flash('bad', 0.12);
  catMissAt = nowSec();
}

function miss(t){
  t.done = true;
  missed++;
  JUDGE.countMiss();
  combo = 0;
  flash('bad', 0.16);
  catMissAt = nowSec();
  if (!NO_AUDIO && Snd.isReady()) Snd.meow(Snd.now(), 'struggle');
  effects.push({ x: CAT_HEAD.x, y: CAT_HEAD.y - 4, born: nowSec(), kind: 'notice' });
}

function flash(kind, dur){
  flashColor = kind === 'bad' ? COL.bad : COL.ok;
  flashUntil = nowSec() + dur;
}

/* ============================================================
   开始 / 结算
   ============================================================ */

function resetAll(){
  for (const t of TARGETS){ t.hit = false; t.done = false; }
  hits = missed = combo = bestCombo = whiffs = 0;
  tapHits = holdHits = releaseHits = 0;
  skipped = 0;
  JUDGE.reset();
  keyDown = false;
  pressK = 0;
  tapK = 0;
  effects = [];
  flashColor = null; flashUntil = 0;
  catMissAt = -9; catHitAt = -9;
  lastKind = ''; lastAt = -9;
}

function start(){
  if (state === 'play') return;

  buildLane();

  if (!NO_AUDIO){
    try {
      Snd.init();
      if (Snd.ctx.state === 'suspended') Snd.ctx.resume();
    } catch (_){}
  }

  resetAll();

  const lead = 0.5;
  const seekBeat = SEEK_BAR * 4;
  const nowA = (!NO_AUDIO && Snd.isReady()) ? Snd.now() : 0;

  startAudioT = nowA + lead - seekBeat * BEAT;
  startPerfT  = performance.now() / 1000 + lead - seekBeat * BEAT;
  nextBeat    = Math.floor(seekBeat);

  for (const t of TARGETS){
    if (t.beat < seekBeat){ t.hit = true; t.done = true; skipped++; }
  }

  state = 'play';
  overlay.classList.remove('show');
  if (AUTO || FREEZE != null || PRESS_AT != null) overlay.style.display = 'none';
  updateHUD(songBeat());
}

function result(){
  return JUDGE.summary(TARGETS.length - skipped);
}

const PASS_RANKS = ['S', 'A', 'B'];
const BEST_KEY = 'neko.best.band';

/* 困难谱的「坏消息」：菜单 / 结算的难度条下面显示 */
const HARD_NOTE = '困难谱是另一张：四连多，按住 1～4 拍。松开那一拍偶尔就是下一声预告——先松手，下一拍再按住。';

function saveBest(rank){
  try{
    /* 教学只是练习：不写整体 BEST（中转房间 / 结局读的是它） */
    if (JUDGE.diff !== 'tutorial'){
      const old = localStorage.getItem(BEST_KEY);
      if (!old || 'SABCD'.indexOf(rank) < 'SABCD'.indexOf(old)){
        localStorage.setItem(BEST_KEY, rank);
      }
    }
    const dk = BEST_KEY + '.' + JUDGE.diff;
    const od = localStorage.getItem(dk);
    if (!od || 'SABCD'.indexOf(rank) < 'SABCD'.indexOf(od)){
      localStorage.setItem(dk, rank);
    }
  }catch (_){}
}

function showResult(){
  const s = result();
  saveBest(s.rank);
  const pass = PASS_RANKS.includes(s.rank);

  const stats = `
    <div class="stats">
      ${JUDGE.statsHTML(s)}
      <div><span>判定</span><b>${s.hits} / ${s.total}</b></div>
      <div><span>点按</span><b>${tapHits} 次</b></div>
      <div><span>按住</span><b>${holdHits} 次</b></div>
      <div><span>松开</span><b>${releaseHits} 次</b></div>
      <div><span>最多连击</span><b>${bestCombo}</b></div>
    </div>`;

  if (pass){
    overlay.innerHTML = `
      <h1 class="rank rank-${s.rank}">${s.rank}</h1>
      <p class="sub">合上了 · 乐队没有停</p>
      ${stats}
      ${JUDGE.calibrateHTML(s)}
      ${DIFF.panelHTML(BEST_KEY, HARD_NOTE)}
      <button id="btn">再来一次</button>
      <button class="ghost" onclick="location.href='hub.html'">回到房间</button>
    `;
  } else {
    overlay.innerHTML = `
      <h1 class="caught">猫が飛び出した</h1>
      <p class="sub">包盖没压住 · ${s.rank}</p>
      ${stats}
      ${JUDGE.calibrateHTML(s)}
      ${DIFF.panelHTML(BEST_KEY, HARD_NOTE)}
      <button id="btn">再来一次</button>
      <button class="ghost" onclick="location.href='hub.html'">回到房间</button>
    `;
  }

  overlay.style.display = '';
  overlay.classList.add('show');
  document.getElementById('btn').onclick = start;
  DIFF.wire(overlay, BEST_KEY, HARD_NOTE);
}

function finish(){
  state = 'result';
  hideCue();
  showResult();
}
/* ============================================================
   渲染 · 房间
   ============================================================ */

function drawWindow(now){
  const p = (u, h) => ST.back(u, h);
  const a = p(WIN.u0, WIN.h1), b = p(WIN.u1, WIN.h1);
  const c = p(WIN.u1, WIN.h0), d = p(WIN.u0, WIN.h0);
  const x0 = Math.round(a.x), x1 = Math.round(b.x);
  const y0 = Math.round(a.y), y1 = Math.round(d.y);

  // 窗洞：比玻璃大一圈的深色
  px(x0 - 7, y0 - 7, x1 - x0 + 14, y1 - y0 + 14, COL.frameLo);
  px(x0 - 7, y0 - 7, x1 - x0 + 14, 3, COL.frameHi);

  // 玻璃：紫 → 桃 → 橘，上深下亮的夕陽
  const gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, COL.duskTop);
  gr.addColorStop(0.22, '#4a2f50');
  gr.addColorStop(0.44, COL.duskMid);
  gr.addColorStop(0.70, '#d9785a');
  gr.addColorStop(1, COL.duskLow);
  g.fillStyle = gr;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);

  g.save();
  g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();

  // 太阳：压低，贴着校舍的屋顶，光晕铺开
  const sx = p(SUN.u, 0).x, sy = p(0, SUN.h).y;
  const sg = g.createRadialGradient(sx, sy, 10, sx, sy, 210);
  sg.addColorStop(0, 'rgba(255,244,208,.72)');
  sg.addColorStop(0.30, 'rgba(255,196,124,.30)');
  sg.addColorStop(0.65, 'rgba(255,168,102,.12)');
  sg.addColorStop(1, 'rgba(255,150,90,0)');
  g.fillStyle = sg;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  ell(sx, sy, 38, 34, '#ffd796');
  ell(sx - 2, sy - 2, 31, 28, COL.sunCore);

  // 云：紫红的上缘 + 橘金的底边，横着叠几层
  for (let i = 0; i < 7; i++){
    const yy = y0 + 34 + i * 15;
    const w = 240 + ((i * 73) % 230);
    const xx = x0 - 20 + ((i * 101) % 270);
    g.globalAlpha = 0.16 + (i % 3) * 0.06;
    px(xx, yy, w, 4 + (i % 2) * 3, i % 2 ? COL.cloud : COL.cloudHi);
    g.globalAlpha = 0.20;
    px(xx + 10, yy + 3 + (i % 2) * 3, w - 34, 1, '#ffe6c0');
    g.globalAlpha = 1;
  }
  // 掠过太阳前面的两条低云
  g.globalAlpha = 0.30;
  px(x0 + 96, sy + 4, 330, 8, '#a84f57');
  px(x0 + 130, sy + 11, 280, 2, 'rgba(255,206,150,.40)');
  g.globalAlpha = 0.22;
  px(x0 + 70, sy - 24, 250, 4, '#8f4557');
  g.globalAlpha = 1;

  // 地平线上的暖雾
  const haze = g.createLinearGradient(0, y1 - 78, 0, y1 - 30);
  haze.addColorStop(0, 'rgba(255,178,116,0)');
  haze.addColorStop(1, 'rgba(255,178,116,.16)');
  g.fillStyle = haze;
  g.fillRect(x0, y1 - 78, x1 - x0, 48);

  // 远处校舍的剪影：高矮不一，屋顶上偶有水箱 / 天线，脚下有一道围栏
  const roofY = y1 - 34;

  // 先垫一排更远、更灰紫的楼，把景深拉开
  {
    const DIST = [[70, 18], [52, 26], [84, 14], [60, 30], [78, 20], [48, 26], [92, 16]];
    let dxx = x0 + 2;
    for (let i = 0; i < DIST.length && dxx < x1 - 6; i++){
      const bw = DIST[i][0], bh = DIST[i][1];
      px(dxx, roofY - 16 - bh, bw, bh + 16, '#33273f');
      dxx += bw + 4;
    }
  }
  const BLDS = [
    [52, 18], [38, 30], [60, 12], [46, 24], [56, 34],
    [40, 16], [62, 26], [44, 20],
  ];
  let bx = x0 + 6;
  for (let i = 0; i < BLDS.length; i++){
    const bw = BLDS[i][0], bh = BLDS[i][1];
    px(bx, roofY - bh, bw, bh + 40, '#2a2433');
    px(bx, roofY - bh - 3, bw + 2, 3, '#352c40');
    // 窗：一排小方灯
    const cols = Math.max(2, Math.floor((bw - 10) / 14));
    for (let k = 0; k < cols; k++){
      px(bx + 7 + k * 14, roofY - bh + 6, 7, 5, 'rgba(255,206,140,.38)');
    }
    // 第二层暗窗（有的楼有）
    if (bh > 22){
      const cols2 = Math.max(1, cols - 1);
      for (let k = 0; k < cols2; k++){
        px(bx + 9 + k * 14, roofY - bh + 17, 6, 4, 'rgba(180,150,120,.16)');
      }
    }
    // 屋顶小物
    if (i === 4){                       // 最高那栋：水箱
      px(bx + bw - 20, roofY - bh - 12, 11, 9, '#302837');
      px(bx + bw - 21, roofY - bh - 13, 13, 2, '#3a3040');
      px(bx + bw - 20, roofY - bh - 3, 2, 3, '#241f2c');
      px(bx + bw - 11, roofY - bh - 3, 2, 3, '#241f2c');
    }
    if (i === 1){                       // 天线 + 横杆
      px(bx + bw / 2 - 1, roofY - bh - 24, 2, 24, '#241f2c');
      px(bx + bw / 2 - 8, roofY - bh - 18, 17, 1, '#2c2635');
      px(bx + bw / 2 - 5, roofY - bh - 13, 11, 1, '#2c2635');
    }
    if (i === 6){                       // 旗杆
      px(bx + bw - 10, roofY - bh - 20, 1, 20, '#241f2c');
      px(bx + bw - 9, roofY - bh - 21, 7, 4, '#b5483c');
    }
    bx += bw + 6;
  }
  // 校舍脚下的围栏：比楼更近一点，横杆 + 立柱
  g.globalAlpha = 0.72;
  px(x0 + 2, y1 - 14, x1 - x0 - 4, 2, '#221c26');
  for (let fx = x0 + 4; fx < x1 - 2; fx += 11) px(fx, y1 - 17, 1, 9, '#221c26');
  g.globalAlpha = 1;

  // 玻璃上的反光斜条
  g.globalAlpha = 0.10;
  quad([x0 + 40, y0], [x0 + 140, y0], [x0 + 60, y1], [x0 - 40, y1], '#fff4dc');
  g.globalAlpha = 1;

  g.restore();

  // 窗框：外圈 + 两根竖棂 + 一根横棂
  const fw = 6;
  px(x0 - 3, y0 - 3, x1 - x0 + 6, fw, COL.frame);
  px(x0 - 3, y1 - fw + 3, x1 - x0 + 6, fw, COL.frame);
  px(x0 - 3, y0 - 3, fw, y1 - y0 + 6, COL.frame);
  px(x1 - fw + 3, y0 - 3, fw, y1 - y0 + 6, COL.frame);
  px(x0 - 3, y0 - 3, x1 - x0 + 6, 2, COL.frameHi);
  for (const u of [0.505, 0.655]){
    const m = p(u, 0).x;
    px(m - 2, y0, 4, y1 - y0, COL.frame);
    px(m - 2, y0, 1, y1 - y0, 'rgba(255,220,180,.16)');
  }
  const hm = p(0, (WIN.h0 + WIN.h1) / 2).y;
  px(x0, hm - 2, x1 - x0, 4, COL.frame);
  px(x0, hm - 2, x1 - x0, 1, 'rgba(255,220,180,.18)');
  // 窗台
  px(x0 - 9, y1 + 4, x1 - x0 + 18, 6, COL.frame);
  px(x0 - 9, y1 + 4, x1 - x0 + 18, 2, 'rgba(255,214,170,.24)');
}

function drawFoam(){
  const x0 = 84, x1 = 304, y0 = 4, y1 = 148;
  /* 外框：先一道深色落影，再压木框，最后一道顶光 */
  px(x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 10, 'rgba(8,5,8,.45)');
  px(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6, '#241d20');
  px(x0 - 3, y0 - 3, x1 - x0 + 6, 2, '#3a3034');
  px(x0 - 3, y0 - 3, 2, y1 - y0 + 6, '#3a3034');
  px(x1 + 1, y0 - 3, 2, y1 - y0 + 6, 'rgba(255,180,120,.20)');
  const cols = 7, rows = 5;
  const cw = (x1 - x0) / cols, ch = (y1 - y0) / rows;
  const tones = ['#443a3e', '#41373b', '#473d41', '#3f3539', '#4a3f43'];
  for (let r = 0; r < rows; r++){
    for (let c = 0; c < cols; c++){
      const x = x0 + c * cw, y = y0 + r * ch;
      /* 每格错一点色，整面才不像印刷的墙纸 */
      const base = tones[(r * 3 + c * 2) % tones.length];
      px(x + 1, y + 1, cw - 2, ch - 2, base);
      // 斜切的两面：左上亮、右下暗，一格一格像吸音楔
      poly([[x + 1, y + 1], [x + cw - 1, y + 1], [x + cw / 2, y + ch * 0.62]],
           c % 2 ? COL.foamHi : '#524549');
      poly([[x + 1, y + ch - 1], [x + cw - 1, y + ch - 1], [x + cw / 2, y + ch * 0.38]],
           COL.foamLo);
      px(x + cw / 2 - 1, y + ch * 0.34, 2, ch * 0.32, 'rgba(0,0,0,.22)');
      /* 靠窗那几列被夕陽扫到一点暖 */
      if (c >= cols - 2){
        g.globalAlpha = c === cols - 1 ? 0.07 : 0.035;
        px(x + 1, y + 1, cw - 2, ch - 2, '#ffb878');
        g.globalAlpha = 1;
      }
      /* 格子之间的暗缝 */
      px(x, y, cw, 1, 'rgba(16,12,15,.45)');
      px(x, y, 1, ch, 'rgba(16,12,15,.35)');
      /* 个别楔块磨旧一点 */
      if ((r * 5 + c * 7) % 11 === 0){
        g.globalAlpha = 0.06;
        px(x + 4, y + 4, cw - 8, ch - 8, '#d8c8b4');
        g.globalAlpha = 1;
      }
    }
  }
}

function drawPoster(){
  const x = 818, y = 82, w = 60, h = 88;
  px(x - 2, y - 2, w + 4, h + 4, '#241d20');
  px(x, y, w, h, '#e8d9bd');
  px(x + 4, y + 4, w - 8, 3, '#d3c1a0');
  // 粗糙的乐队名 + 两条日期线
  px(x + 9, y + 14, w - 18, 8, '#b5483c');
  px(x + 9, y + 15, w - 26, 2, '#d4705f');
  for (let i = 0; i < 4; i++){
    px(x + 9, y + 30 + i * 7, w - 18 - (i % 2) * 12, 2, 'rgba(60,46,34,.55)');
  }
  // 一把小吉他剪影
  ell(x + w / 2, y + 62, 10, 8, '#3a2c22');
  px(x + w / 2 + 2, y + 54, 3, 16, '#3a2c22');
  // 图钉
  px(x + 5, y + 3, 4, 4, '#8a827a');
  px(x + w - 9, y + 3, 4, 4, '#8a827a');
}

function drawClock(beat){
  const cx = 330, cy = 162, r = 15;
  ell(cx, cy, r + 3, r + 3, 'rgba(0,0,0,.28)');
  ell(cx, cy, r + 2, r + 2, '#8a8172');
  ell(cx, cy, r, r, '#eee7d6');
  for (let i = 0; i < 12; i++){
    const a = i * Math.PI / 6;
    px(cx + Math.cos(a) * (r - 4) - 1, cy + Math.sin(a) * (r - 4) - 1, 3, 3, '#8a8172');
  }
  // 分针跟着拍走：一小节一圈
  const m = -Math.PI / 2 + (beat % 4) / 4 * Math.PI * 2;
  limb(cx, cy, cx, cy - 9, 4, '#3a3a44');
  limb(cx, cy, cx + Math.cos(m) * 11, cy + Math.sin(m) * 10, 3, '#3a3a44');
  px(cx - 3, cy - 3, 6, 6, '#2a2a33');
}

function drawRug(){
  const q = [
    ST.floor(0.475, 0.13), ST.floor(0.905, 0.13),
    ST.floor(0.955, 0.56), ST.floor(0.43, 0.56),
  ];
  ST.poly(q, COL.rugLo);
  const i = [
    ST.floor(0.495, 0.16), ST.floor(0.885, 0.16),
    ST.floor(0.930, 0.53), ST.floor(0.455, 0.53),
  ];
  ST.poly(i, COL.rug);
  // 两圈浅色包边：压暗一点，别把地毯边画成发光的框
  const a0 = ST.floor(0.505, 0.175), a1 = ST.floor(0.875, 0.175);
  const a2 = ST.floor(0.920, 0.515), a3 = ST.floor(0.465, 0.515);
  g.globalAlpha = 0.55;
  ST.line(a0.x, a0.y, a1.x, a1.y, COL.rugHi);
  ST.line(a2.x, a2.y, a3.x, a3.y, COL.rugHi);
  ST.line(a3.x, a3.y, a0.x, a0.y, COL.rugHi);
  ST.line(a1.x, a1.y, a2.x, a2.y, COL.rugHi);
  g.globalAlpha = 1;
  // 地毯的绒面：几道顺着纵深的短影
  g.globalAlpha = 0.16;
  for (let k = 0; k < 6; k++){
    const v = 0.20 + k * 0.055;
    const p0 = ST.floor(0.52, v), p1 = ST.floor(0.91, v);
    ST.line(p0.x, p0.y, p1.x, p1.y, '#2a1012');
  }
  g.globalAlpha = 1;
  // 前沿的短穗
  for (let i = 0; i <= 18; i++){
    const p = ST.floor(0.43 + i * 0.029, 0.562);
    px(p.x, p.y, 2, 4, i % 2 ? COL.rugHi : COL.rug);
  }
}

/* 三个人朝镜头偏左下拉长的淡影，给脚下一点重量（夕陽在背后） */
/* 地板上用胶带贴的站位叉：排练室的真实痕迹，也让脚底有落点 */
function drawStageFloorMarks(){
  const cross = (u, v, w, h) => {
    const c = ST.floor(u, v);
    g.globalAlpha = 0.20;
    line(c.x - w, c.y - h, c.x + w, c.y + h, '#d8c8a8', 7);
    line(c.x - w, c.y + h, c.x + w, c.y - h, '#d8c8a8', 7);
    g.globalAlpha = 0.28;
    line(c.x - w, c.y - h, c.x + w, c.y + h, 'rgba(255,236,200,.35)', 2);
    g.globalAlpha = 1;
    /* 胶带边缘的碎口 */
    g.globalAlpha = 0.14;
    px(c.x - w * 0.6, c.y - h * 0.6, 4, 2, '#efe2c8');
    px(c.x + w * 0.5, c.y + h * 0.4, 3, 2, '#efe2c8');
    g.globalAlpha = 1;
  };
  cross(0.455, 0.225, 25, 8);
  cross(0.565, 0.205, 23, 7);
  cross(0.725, 0.288, 28, 10);

  /* 窗光落在后墙脚下的一条暖反光，把墙和地的缝化开 */
  const a = ST.floor(0.37, 0.015), b = ST.floor(0.87, 0.015);
  const c = ST.floor(0.90, 0.20), d = ST.floor(0.34, 0.20);
  g.globalAlpha = 0.055;
  ST.poly([[a.x, a.y], [b.x, b.y], [c.x, c.y], [d.x, d.y]], '#ffcf96');
  g.globalAlpha = 1;
}

function drawBandShadows(){
  const cast = (u, v, du, dv, h0, h1) => {
    const a = ST.floor(u, v), b = ST.floor(u - du, Math.min(0.80, v + dv));
    poly([[a.x - h0, a.y], [a.x + h0, a.y],
          [b.x + h1, b.y], [b.x - h1, b.y]], 'rgba(10,6,14,.16)');
  };
  cast(0.46, 0.20, 0.055, 0.16, 14, 30);
  cast(0.57, 0.17, 0.050, 0.15, 14, 30);
  cast(0.72, 0.24, 0.045, 0.13, 16, 32);
}

function drawCables(){
  // 从音箱背后拖到吉他手脚下，再分一根去麦克风架
  g.globalAlpha = 0.62;
  const a = ST.floor(0.27, 0.44), b = ST.floor(0.39, 0.30);
  const c = ST.floor(0.44, 0.22), d = ST.floor(0.50, 0.19);
  const m = ST.floor(MIC.u, MIC.v);
  line(a.x, a.y, b.x, b.y, '#15100f', 3);
  line(b.x, b.y, c.x, c.y, '#15100f', 3);
  line(c.x, c.y, d.x, d.y, '#15100f', 3);
  line(b.x, b.y, m.x, m.y + 2, '#15100f', 2);
  g.globalAlpha = 1;
  // 线上一线很淡的反光
  g.globalAlpha = 0.18;
  line(a.x, a.y - 1, b.x, b.y - 1, '#8a7d70', 1);
  g.globalAlpha = 1;
}

function drawFloorProps(){
  // 音箱前散着的一张谱纸
  const p0 = ST.floor(0.30, 0.47), p1 = ST.floor(0.36, 0.47);
  const p2 = ST.floor(0.365, 0.515), p3 = ST.floor(0.303, 0.515);
  quad([p0.x, p0.y], [p1.x, p1.y], [p2.x, p2.y], [p3.x, p3.y], '#d9cdb8');
  g.globalAlpha = 0.5;
  line(p0.x + 3, p0.y + 2, p1.x - 2, p1.y + 2, '#8a7a63', 1);
  g.globalAlpha = 1;

  // 谱纸旁边又压了一张，边角翘起来
  quad([p0.x + 30, p0.y + 16], [p0.x + 74, p0.y + 12],
       [p0.x + 78, p0.y + 44], [p0.x + 34, p0.y + 50], '#cfc3ab');
  g.globalAlpha = 0.45;
  line(p0.x + 36, p0.y + 22, p0.x + 68, p0.y + 20, '#8a7a63', 1);
  line(p0.x + 37, p0.y + 30, p0.x + 66, p0.y + 28, '#8a7a63', 1);
  g.globalAlpha = 1;

  // 音箱脚边一只水瓶
  px(448, 452, 10, 26, 'rgba(170,205,215,.45)');
  px(450, 454, 6, 22, 'rgba(210,232,236,.32)');
  px(447, 447, 12, 6, '#5a6a70');
  px(448, 447, 10, 2, '#8fa1a6');
  ell(453, 478, 6, 3, 'rgba(10,6,14,.28)');

  // 鼓棒随手搁在 kit 右边的地板上
  line(842, 452, 882, 436, '#b89a6e', 2.5);
  line(842, 449, 880, 461, '#9a7f5c', 2.5);
  px(838, 451, 4, 4, '#e2cfb2');
  px(878, 433, 4, 4, '#e2cfb2');
  // 一条搭在地上的毛巾
  quad([866, 472], [892, 470], [896, 484], [862, 486], '#4e4a52');
  g.globalAlpha = 0.5;
  line(868, 476, 892, 474, '#8a828c', 1);
  g.globalAlpha = 1;
}

/* 右前方一只返听音箱：横向的楔形，斜面对着乐队 */
function drawMonitor(){
  const b = ST.floor(0.845, 0.435);
  const x = Math.round(b.x), y = Math.round(b.y);

  g.globalAlpha = 0.32; ell(x - 2, y + 4, 46, 9, '#000000'); g.globalAlpha = 1;

  // 楔形箱体：右上翘起，网面朝左下
  poly([[x - 46, y], [x + 38, y], [x + 32, y - 22], [x - 34, y - 40]], '#221b1e');
  // 朝乐队的网面
  quad([x - 34, y - 38], [x + 24, y - 19], [x + 20, y - 10], [x - 39, y - 27], '#151013');
  g.globalAlpha = 0.34;
  for (let i = 0; i < 5; i++){
    line(x - 34 + i * 2, y - 35 + i * 2.6, x + 21 + i * 2, y - 16 + i * 2.6, '#4a4042', 1);
  }
  g.globalAlpha = 1;
  // 网框与右缘的暖边
  line(x - 34, y - 38, x + 24, y - 19, 'rgba(255,196,140,.28)', 1);
  line(x + 38, y, x + 32, y - 22, 'rgba(255,196,140,.42)', 2);
  // 电源灯
  px(x + 27, y - 7, 4, 3, '#e0a04e');
  // 拖出来的一截线
  line(x + 38, y + 1, x + 56, y + 13, '#15100f', 2);
  line(x + 56, y + 13, x + 52, y + 26, '#15100f', 2);
}

function drawMusicStand(){
  const b = ST.floor(0.405, 0.32);
  const x = Math.round(b.x), y = Math.round(b.y);
  const dark = '#1e181b', hi = 'rgba(238,198,158,.30)';

  // 落地影 + 三脚架：脚端各有一个小胶套
  g.globalAlpha = 0.24; ell(x + 2, y + 3, 22, 5, '#000000'); g.globalAlpha = 1;
  for (const [dx, dy] of [[-18, 12], [18, 10], [2, 16]]){
    line(x, y - 6, x + dx, y + dy, dark, 2.6);
    line(x + 0.8, y - 6, x + dx + 0.8, y + dy - 0.8, hi, 1);
    ell(x + dx, y + dy, 3, 1.6, '#100c0f');
  }
  // 立杆 + 中间的调节套
  line(x, y - 6, x + 1, y - 96, '#2a2326', 3.4);
  line(x + 1, y - 6, x + 2, y - 96, hi, 1.2);
  px(x - 2, y - 52, 7, 6, '#3a3136');
  px(x - 2, y - 52, 7, 1, 'rgba(235,208,178,.26)');
  // 两根支撑臂
  line(x + 1, y - 96, x - 11, y - 128, '#221c1e', 2.2);
  line(x + 1, y - 96, x + 13, y - 130, '#221c1e', 2.2);
  line(x + 1.8, y - 96, x - 10, y - 128, hi, 1);
  // 谱架板：深色背板 + 纸 + 前沿的挡条
  const sy = y - 130;
  quad([x - 25, sy + 4], [x + 29, sy + 4], [x + 22, sy - 26], [x - 31, sy - 26], '#211a1e');
  g.globalAlpha = 0.35;
  line(x - 25, sy + 4, x - 31, sy - 26, 'rgba(0,0,0,.8)', 3);
  g.globalAlpha = 1;
  quad([x - 22, sy + 1], [x + 26, sy + 1], [x + 19, sy - 23], [x - 28, sy - 23], '#ddcfb6');
  // 纸上的谱表：五条线 + 小节线 + 一枚音符
  g.globalAlpha = 0.52;
  for (let i = 0; i < 5; i++){
    line(x - 20, sy - 5 - i * 3, x + 19, sy - 5 - i * 3, '#7d6d58', 1);
  }
  line(x - 5, sy - 17, x - 5, sy - 5, '#7d6d58', 1);
  line(x + 8, sy - 17, x + 8, sy - 5, '#7d6d58', 1);
  g.globalAlpha = 1;
  ell(x - 8, sy - 9, 2, 1.6, '#4a3c30');
  px(x - 6, sy - 16, 1, 7, '#4a3c30');
  // 右缘的逆光 + 前沿的挡条高光
  line(x + 26, sy + 1, x + 19, sy - 23, 'rgba(255,190,130,.50)', 1);
  line(x - 22, sy + 2, x + 26, sy + 2, 'rgba(30,24,27,.75)', 2);
}

/* 舞台地板：横向的长板，缝里压深，靠窗那条板上带一点暖反光。
   把 shell 的放射状砖缝关掉（seams:0），地板才像木板不像砖。 */
function drawFloorPlanks(){
  const rows = [0.16, 0.30, 0.44, 0.58, 0.72, 0.86];
  for (let r = 0; r < rows.length; r++){
    const v = rows[r];
    const a = ST.floor(0, v), b = ST.floor(1, v);
    // 板缝本身 + 缝下的暗边
    g.globalAlpha = 0.55;
    line(a.x, a.y, b.x, b.y, '#171120', 1);
    g.globalAlpha = 0.16;
    line(a.x, a.y + 1, b.x, b.y + 1, '#0c0813', 2);
    // 窗光扫过靠右的板缝，给一条暖色
    g.globalAlpha = 0.10;
    line(a.x + (b.x - a.x) * 0.42, a.y, b.x, b.y, '#ffcf96', 1);
    g.globalAlpha = 1;
    // 每块板中间错开的短接头
    const n = 5 + r;
    for (let i = 1; i < n; i++){
      const u = i / n + ((r * 3) % 7) / 40;
      if (u <= 0.02 || u >= 0.98) continue;
      const p = ST.floor(u, v - 0.06);
      const q = ST.floor(u, v + 0.06);
      g.globalAlpha = 0.32;
      line(p.x, p.y, q.x, q.y, '#171120', 1);
      g.globalAlpha = 1;
    }
  }
  // 木纹：顺着板走的几道极淡的浅线
  g.globalAlpha = 0.055;
  for (let i = 0; i < 9; i++){
    const v = 0.20 + i * 0.072;
    const a = ST.floor(0.05, v), b = ST.floor(0.95, v + 0.008);
    line(a.x, a.y, b.x, b.y, '#b39a86', 1);
  }
  g.globalAlpha = 1;
}

function drawRoom(now, beat){
  ST.shell({
    void: COL.void,
    wall: COL.wall,
    wallLow: COL.wallLow,
    side: COL.side,
    floor: COL.floor,
    seamA: COL.floorSeamA,
    seamB: COL.floorSeamB,
    base: COL.base,
    seams: 0,
  });
  drawFloorPlanks();
  drawWindow(now);
  drawFoam();
  drawPoster();
  drawClock(beat);
  drawRug();
  drawStageFloorMarks();
  drawBandShadows();
  drawCables();
  drawMonitor();
  drawFloorProps();
}

/* ============================================================
   渲染 · 器材
   ============================================================ */

function speakerCone(cx, cy, r){
  // 外圈 basket → 折环 → 纸盆 → 防尘罩，四层才像一个喇叭
  ell(cx, cy, r + 3, r + 3, '#0c090b');
  ell(cx, cy, r, r, '#5c5049');
  g.strokeStyle = 'rgba(232,210,184,.20)'; g.lineWidth = 1;
  g.beginPath(); g.arc(cx, cy, r - 1.5, 0, Math.PI * 2); g.stroke();
  ell(cx, cy, r - 3.5, r - 3.5, '#171114');
  ellipseFill(cx, cy, r - 4.5, r - 4.5, '#241c1e', 2);
  g.save();
  g.beginPath(); g.arc(cx, cy, r - 5, 0, Math.PI * 2); g.clip();
  g.fillStyle = lg(cx - r, 0, cx + r, 0,
    [[0, 'rgba(0,0,0,.42)'], [0.55, 'rgba(255,196,150,.05)'], [1, 'rgba(255,206,160,.18)']]);
  g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.restore();
  ell(cx, cy, r * 0.34, r * 0.34, '#0b080a');
  ell(cx - 1, cy - 1.5, r * 0.26, r * 0.26, '#1a1416');
  ell(cx - 2, cy - 3, r * 0.10, r * 0.10, 'rgba(226,208,184,.20)');
  // 一圈固定螺丝
  for (let i = 0; i < 4; i++){
    const a = i * Math.PI / 2 + Math.PI / 4;
    px(cx + Math.cos(a) * (r + 1) - 1, cy + Math.sin(a) * (r + 1) - 1, 2, 2, 'rgba(210,190,164,.30)');
  }
}

function drawAmps(){
  const f0 = ST.floor(AMP.u0, AMP.v1);
  const b1 = ST.floor(AMP.u1, AMP.v1);
  const a0 = ST.floor(AMP.u0, AMP.v0);
  const a1 = ST.floor(AMP.u1, AMP.v0);
  const baseY = Math.round(f0.y);
  const x0 = Math.round(f0.x), x1 = Math.round(b1.x);
  const topY = baseY - AMP.h;

  // 只露靠镜头这一侧的侧面（背面对着墙，画出来只会变成一块莫名的黑板）
  quad([a1.x, a1.y - AMP.h], [b1.x, b1.y - AMP.h], [b1.x, b1.y], [a1.x, a1.y], '#201a1d');
  // 箱体在墙上的落影
  g.globalAlpha = 0.22;
  quad([a0.x + 6, a0.y - AMP.h], [a1.x + 6, a1.y - AMP.h], [a1.x + 2, a1.y], [a0.x + 2, a0.y], '#000000');
  g.globalAlpha = 1;

  // 正面箱体：黑色 tolex + 内收的圆角
  g.fillStyle = COL.amp;
  g.beginPath();
  g.moveTo(x0 + 2, topY); g.lineTo(x1 - 2, topY);
  g.lineTo(x1, topY + 3); g.lineTo(x1, baseY - 2);
  g.lineTo(x1 - 2, baseY); g.lineTo(x0 + 2, baseY);
  g.lineTo(x0, baseY - 2); g.lineTo(x0, topY + 3);
  g.closePath(); g.fill();
  px(x0 + 1, topY, x1 - x0 - 2, 2, COL.ampHi);
  px(x0, topY + 3, 2, AMP.h - 5, 'rgba(0,0,0,.42)');
  px(x1 - 2, topY + 3, 2, AMP.h - 5, 'rgba(255,184,126,.30)');
  // tolex 的一点颗粒
  g.globalAlpha = 0.10;
  for (let i = 0; i < 26; i++){
    px(x0 + 4 + (i * 17) % (x1 - x0 - 8), topY + 6 + (i * 23) % (AMP.h - 12), 2, 1, '#b9a898');
  }
  g.globalAlpha = 1;

  // 网布：先铺一层深棕，再压细密的竖向编织
  const gx0 = x0 + 10, gy0 = topY + 8, gw = x1 - x0 - 20, gh = AMP.h - 16;
  px(gx0, gy0, gw, gh, '#1d1518');
  for (let i = 0; i < gw; i += 3){
    px(gx0 + i, gy0, 1, gh, i % 6 === 0 ? 'rgba(120,98,86,.10)' : 'rgba(6,4,6,.22)');
  }
  for (let j = 0; j < gh; j += 3){
    px(gx0, gy0 + j, gw, 1, 'rgba(140,116,100,.055)');
  }
  // 网布的暖边
  px(gx0, gy0, gw, 1, 'rgba(255,196,146,.14)');
  px(gx0 + gw - 1, gy0, 1, gh, 'rgba(255,196,146,.18)');

  // 两只 12 寸喇叭
  speakerCone(x0 + 45, topY + 66, 36);
  speakerCone(x1 - 45, topY + 66, 36);

  // 四角的金属包角
  for (const [cx, cy] of [[x0 + 5, topY + 5], [x1 - 5, topY + 5], [x0 + 5, baseY - 5], [x1 - 5, baseY - 5]]){
    px(cx - 4, cy - 4, 8, 8, '#4a4044');
    px(cx - 4, cy - 4, 8, 1, 'rgba(230,206,180,.28)');
    px(cx - 1, cy - 1, 2, 2, 'rgba(230,206,180,.34)');
  }

  // 箱头：拉丝面板 + 四个旋钮 + 铭牌 + 电源灯
  const hy = topY - 30;
  px(x0 + 2, hy, x1 - x0 - 4, 30, '#211a1e');
  px(x0 + 2, hy, x1 - x0 - 4, 2, '#3c3238');
  px(x0 + 2, hy + 28, x1 - x0 - 4, 2, '#120d10');
  g.fillStyle = lg(x0 + 8, 0, x1 - 8, 0,
    [[0, 'rgba(210,190,166,.05)'], [0.5, 'rgba(210,190,166,.16)'], [1, 'rgba(210,190,166,.04)']]);
  px(x0 + 8, hy + 10, x1 - x0 - 16, 12);
  for (let i = 0; i < 4; i++){
    const kx = x0 + 24 + i * 20;
    ell(kx, hy + 16, 4.2, 4.2, '#151012');
    g.strokeStyle = 'rgba(220,200,176,.24)'; g.lineWidth = 1;
    g.beginPath(); g.arc(kx, hy + 16, 4.2, 0, Math.PI * 2); g.stroke();
    line(kx, hy + 16, kx + 3, hy + 13, 'rgba(230,210,184,.45)', 1);
  }
  // 铭牌：一块奶白的小长条，写不出字也先有个字位
  px(x1 - 62, hy + 11, 34, 10, '#d8c6aa');
  px(x1 - 60, hy + 13, 22, 2, '#5a4a3c');
  px(x1 - 60, hy + 17, 28, 1, 'rgba(90,74,60,.55)');
  // 电源灯
  px(x1 - 20, hy + 12, 6, 6, '#3a1e14');
  px(x1 - 19, hy + 13, 4, 4, '#ff9d4a');
  px(x1 - 18, hy + 14, 2, 2, '#ffe2a8');

  // 箱体落影
  g.globalAlpha = 0.35;
  ell((x0 + x1) / 2, baseY + 5, (x1 - x0) * 0.48, 8, '#000000');
  g.globalAlpha = 1;

  // 靠着的吉他盒：深色软包，拉链和背带各给一道高光
  const cx = x1 + 16, cy = baseY - 4;
  quad([cx + 8, cy - 66], [cx + 30, cy - 58], [cx + 44, cy + 4], [cx + 22, cy + 10], '#241d21');
  quad([cx + 12, cy - 62], [cx + 26, cy - 58], [cx + 38, cy + 2], [cx + 24, cy + 6], '#2d252a');
  line(cx + 12, cy - 62, cx + 26, cy - 58, 'rgba(230,196,160,.26)', 1);
  line(cx + 14, cy - 54, cx + 29, cy - 49, 'rgba(180,160,146,.16)', 1);
  line(cx + 24, cy + 8, cx + 33, cy - 20, '#171114', 2);
  ell(cx + 36, cy + 6, 10, 5, '#201a1e');
}
/* ============================================================
   渲染 · 乐队
   ============================================================ */

/** 当前拍附近乐手的动作：wind 是预告那一拍的手势，strike 是落点。 */
function gesture(beat){
  let wind = 0, strike = 0, kind = '';
  for (const e of EVENTS){
    const d = beat - e.beat;
    if (d >= -1 && d < 0){
      const k = d + 1;
      if (k > wind){ wind = k; kind = e.kind; }
    }
    if (d >= 0 && d < 0.7){
      const k = 1 - d / 0.7;
      if (k > strike){ strike = k; kind = e.kind; }
    }
  }
  return { wind, strike, kind };
}

function spanAt(beat){
  for (const s of SPANS){
    if (beat >= s.from && beat < s.to) return s;
  }
  return null;
}

function rimEdge(x0, y0, x1, y1){
  line(x0, y0, x1, y1, 'rgba(255,198,140,.58)', 2);
  line(x0 + 0.5, y0 + 0.5, x1 + 0.5, y1 + 0.5, 'rgba(255,226,180,.26)', 1);
}

/* 把精灵表的第 row 行第 frame 列贴到脚底 (x, feet)。 */
function bandSprite(row, frame, x, feet){
  if (!BAND.ready) return false;
  g.drawImage(BAND.img,
    frame * BSP_W, row * BSP_H, BSP_W, BSP_H,
    Math.round(x) - BSP_AX, Math.round(feet) - BSP_AY, BSP_W, BSP_H);
  return true;
}

/* 吉他/贝斯：抬手是第 1 格，扫/拨下去是第 2 格；按住时停在 2。 */
function stringFrame(beat, gs){
  if (spanAt(beat)) return 2;
  if (gs.kind && gs.wind > 0.15) return 1;
  if (gs.kind && gs.strike > 0.15) return 2;
  return 0;
}

/* 鼓手：第 0 格鼓棒收在胸前（待机/击下），第 2 格举起来（前摇）。 */
function drummerFrame(gs){
  if (gs.kind === 'tap' && gs.wind > 0.15) return 2;
  return 0;
}

function drawGuitarist(beat, gs){
  const p = ST.floor(GUITAR.u, GUITAR.v);
  const x = Math.round(p.x), feet = Math.round(p.y);
  const bob = Math.sin(beat * Math.PI * 0.55) * 1.6;
  const shY = feet - 140 + bob;
  const hipY = feet - 74;

  g.globalAlpha = 0.30; ell(x, feet + 1, 32, 7, '#000000'); g.globalAlpha = 1;

  if (BAND.ready){
    /* 代码版胸/头按 bob 起伏，精灵版原来把 bob 算出来却没用，待机是钉死的；
       这里把同一个 bob 贴回脚底锚点，和老师/店员的写法一致。 */
    bandSprite(0, stringFrame(beat, gs), x, feet + (MICRO ? Math.round(bob) : 0));
    return;
  }

  // 腿 + 鞋
  limb(x - 9, feet - 2, x - 8, hipY, 15, COL.band);
  limb(x + 9, feet - 2, x + 8, hipY, 15, COL.band);
  px(x - 20, feet - 5, 16, 5, '#100c12');
  px(x + 4, feet - 5, 16, 5, '#100c12');

  // 躯干
  taper(x, shY, hipY + 8, 53, 44, COL.band);
  // 右半边接窗光：躯干里铺一层很淡的暖渐变，别是一块死黑
  quad([x - 24, shY + 3], [x + 24, shY + 3], [x + 20, hipY + 4], [x - 20, hipY + 4],
       lg(x - 24, 0, x + 24, 0,
         [[0, 'rgba(0,0,0,0)'], [0.7, 'rgba(255,170,110,.045)'], [1, 'rgba(255,190,130,.14)']]));
  rimEdge(x + 26, shY + 8, x + 22, hipY + 4);
  rimEdge(x + 9, feet - 4, x + 8, hipY + 2);

  // 外套的领口、门襟、腰带、下摆：剪影里也要读出是「穿衣服的人」
  g.fillStyle = '#2c2636';
  poly([[x - 7, shY + 3], [x + 7, shY + 3], [x, shY + 17]], '#2c2636');
  g.strokeStyle = 'rgba(214,190,170,.18)'; g.lineWidth = 1;
  line(x - 8, shY + 4, x - 1, shY + 18, 'rgba(214,190,170,.18)', 1);
  line(x + 8, shY + 4, x + 1, shY + 18, 'rgba(214,190,170,.18)', 1);
  line(x + 1, shY + 18, x + 2, hipY + 2, 'rgba(20,16,24,.55)', 1);
  line(x - 20, hipY - 3, x + 19, hipY - 3, 'rgba(180,150,120,.20)', 2);
  px(x - 2, hipY - 5, 4, 3, 'rgba(205,170,120,.35)');
  line(x - 23, hipY + 6, x + 21, hipY + 6, 'rgba(12,9,14,.55)', 2);
  line(x - 16, hipY - 1, x - 21, hipY + 6, 'rgba(255,190,130,.14)', 1);

  // 头 + 乱发（头顶几撮，和贝斯手的帽子分开）
  ell(x, feet - 160 + bob, 16, 19, COL.band);
  ell(x - 2, feet - 167 + bob, 12, 8, COL.bandHi);
  g.fillStyle = COL.bandHi;
  for (const [tx, ty, tw] of [[-13, -173, 5], [-7, -177, 6], [0, -178, 5], [7, -176, 6], [12, -172, 4]]){
    g.beginPath();
    g.moveTo(x + tx, feet + ty + bob);
    g.lineTo(x + tx + tw, feet + ty - 7 + bob);
    g.lineTo(x + tx + tw + 3, feet + ty + 2 + bob);
    g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(255,200,140,.55)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(x, feet - 160 + bob, 16, 19, 0, -0.65, 1.15); g.stroke();
  // 脸侧的暖光：只在头形里铺，不糊到外面
  g.save();
  g.beginPath(); g.ellipse(x, feet - 160 + bob, 16, 19, 0, 0, Math.PI * 2); g.clip();
  g.fillStyle = lg(x - 16, 0, x + 16, 0,
    [[0, 'rgba(0,0,0,0)'], [0.62, 'rgba(255,170,110,.05)'], [1, 'rgba(255,198,140,.20)']]);
  g.fillRect(x - 16, feet - 179 + bob, 32, 38);
  g.restore();
  // 背带斜过胸口
  limb(x - 17, shY + 10, x + 15, hipY + 4, 6, '#24202c');
  line(x - 14, shY + 9, x + 12, hipY + 2, 'rgba(255,190,130,.20)', 1);

  // 吉他：双缺角琴身，樱桃渐变 + 黑色护板 + 镀铬硬件
  const gbx = x - 8, gby = feet - 84 + bob;
  // 深色外轮廓：把琴身从外套上剥开
  ell(gbx + 2, gby + 1, 22.5, 16, '#170e10');
  ell(gbx - 7, gby - 3, 14.5, 11, '#170e10');
  ell(gbx + 2, gby + 1, 21.5, 15, '#8a3424');
  ell(gbx - 7, gby - 3, 13.5, 9.8, '#8a3424');
  // 樱桃日光的渐变：靠窗一侧亮，左下压暗
  g.save();
  g.beginPath();
  g.ellipse(gbx + 2, gby + 1, 21.5, 15, 0, 0, Math.PI * 2);
  g.ellipse(gbx - 7, gby - 3, 13.5, 9.8, 0, 0, Math.PI * 2);
  g.clip();
  const gbody = g.createRadialGradient(gbx + 9, gby - 7, 2, gbx + 2, gby + 3, 26);
  gbody.addColorStop(0, '#d9714a');
  gbody.addColorStop(0.42, '#a83f2c');
  gbody.addColorStop(1, '#521a16');
  g.fillStyle = gbody;
  g.fillRect(gbx - 24, gby - 17, 50, 36);
  g.restore();
  // 琴身边缘被窗光扫到的一点亮边 + 底部的暗边
  g.strokeStyle = 'rgba(255,190,140,.42)'; g.lineWidth = 1.4;
  g.beginPath(); g.ellipse(gbx + 2, gby + 1, 20.5, 14, 0, -2.35, -0.15); g.stroke();
  g.strokeStyle = 'rgba(20,8,10,.55)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(gbx + 2, gby + 1, 20.5, 14, 0, 0.35, 1.5); g.stroke();
  // 黑色护板 + 一圈奶白包边
  poly([[gbx + 2, gby - 6], [gbx + 17, gby - 1], [gbx + 15, gby + 11], [gbx + 1, gby + 7]],
       '#1a1216');
  g.strokeStyle = 'rgba(236,220,196,.34)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(gbx + 2, gby - 6); g.lineTo(gbx + 17, gby - 1);
  g.lineTo(gbx + 15, gby + 11); g.lineTo(gbx + 1, gby + 7);
  g.closePath(); g.stroke();
  // 双拾音器：镀铬 + 黑色线圈
  for (const py of [gby - 2, gby + 4]){
    px(gbx - 2, py, 10, 3.4, '#8d7866');
    px(gbx - 2, py, 10, 1, '#e6d2b6');
    px(gbx - 1, py + 1.2, 8, 1.4, '#231a1c');
  }
  // 琴桥 + 两个旋钮
  px(gbx + 12, gby + 6, 6, 2, '#cbb08a');
  px(gbx + 12, gby + 6, 6, 1, '#f6e2c0');
  ell(gbx - 1, gby + 10, 2.4, 2, '#1c1416');
  ell(gbx - 1, gby + 9.4, 2, 1.5, 'rgba(240,214,178,.35)');
  ell(gbx + 4, gby + 11, 2.2, 1.8, '#1c1416');
  // 琴颈：深色指板 + 品丝 + 品记
  poly([[x + 0, feet - 88 + bob], [x + 4, feet - 92 + bob],
        [x + 38, feet - 150 + bob], [x + 34, feet - 146 + bob]], '#2a1915');
  line(x + 4, feet - 93 + bob, x + 37, feet - 150 + bob, 'rgba(255,200,140,.24)', 1);
  for (let i = 1; i <= 4; i++){
    const k = i / 5;
    const fx = lr(x + 3, x + 36, k), fy = lr(feet - 91 + bob, feet - 148 + bob, k);
    line(fx - 2.5, fy - 2, fx + 2.5, fy + 1, 'rgba(214,194,164,.34)', 1);
  }
  px(x + 19, feet - 122 + bob, 2, 2, 'rgba(236,222,196,.55)');
  px(x + 27, feet - 133 + bob, 2, 2, 'rgba(236,222,196,.45)');
  // 琴头：顺着琴颈方向的一块深色木头 + 六颗弦钮
  poly([[x + 35, feet - 149 + bob], [x + 43, feet - 159 + bob],
        [x + 48, feet - 154 + bob], [x + 39, feet - 144 + bob]], '#2f1c17');
  line(x + 35, feet - 149 + bob, x + 43, feet - 159 + bob, 'rgba(240,206,166,.30)', 1);
  for (let i = 0; i < 3; i++){
    px(x + 37 + i * 3, feet - 150 - i * 3 + bob, 2, 2, '#d6bd99');
    px(x + 42 + i * 3, feet - 156 - i * 3 + bob, 2, 2, '#c2a582');
  }
  // 三根弦：从琴桥收向琴头，中间交到品丝上
  g.globalAlpha = 0.66;
  line(x + 5, feet - 91 + bob, x + 36, feet - 148 + bob, '#ecd0a0', 1);
  line(x + 7, feet - 89 + bob, x + 38, feet - 146 + bob, '#b99562', 1);
  line(x + 9, feet - 87 + bob, x + 39, feet - 143 + bob, 'rgba(248,226,180,.78)', 1);
  g.globalAlpha = 1;
  rimEdge(x + 19, gby - 13, x + 21, gby + 8);

  // 按弦的左手：袖口之后露出手
  limb(x - 21, shY + 8, x - 29, shY + 36, 12, COL.band);
  limb(x - 29, shY + 36, x + 18, feet - 138 + bob, 9, COL.band);
  line(x + 13, feet - 134 + bob, x + 17, feet - 129 + bob, 'rgba(255,190,130,.22)', 2);
  ell(x + 22, feet - 139 + bob, 5, 4, '#7a5140');
  px(x + 23, feet - 141 + bob, 2, 1, 'rgba(255,220,180,.35)');

  // 扫弦的右手：按当前动作抬手 / 落手
  let sx = x + 7, sy = feet - 82 + bob;
  if (gs.kind === 'fake' && gs.wind > 0){
    sx = lr(sx, x + 38, gs.wind);
    sy = lr(sy, feet - 146 + bob, gs.wind);
    sx -= gs.strike * 30;
    sy += gs.strike * 18;
  } else {
    sx += gs.wind * 12 - gs.strike * 22;
    sy += -gs.wind * 18 + gs.strike * 8;
  }
  limb(x + 21, shY + 8, x + 27, shY + 40, 12, COL.band);
  limb(x + 27, shY + 40, sx, sy + 4, 10, COL.band);
  line(x + 27, shY + 44, sx + 1, sy + 6, 'rgba(255,190,130,.20)', 2);
  ell(sx, sy, 5.5, 4.5, '#7a5140');
  px(sx + 1, sy - 2, 2, 1, 'rgba(255,220,180,.32)');

  // 按住的时候，琴身有一下下的余音
  const sp = spanAt(beat);
  if (sp){
    g.globalAlpha = 0.18 + 0.12 * Math.abs(Math.sin(beat * Math.PI * 2));
    line(x - 26, gby - 10, x - 16, gby - 14, COL.rimHot, 1);
    line(x - 28, gby - 3, x - 15, gby - 6, COL.rim, 1);
    g.globalAlpha = 1;
  }
}

function drawBassist(beat, gs){
  const p = ST.floor(BASSIST.u, BASSIST.v);
  const x = Math.round(p.x), feet = Math.round(p.y);
  const bob = Math.sin(beat * Math.PI * 0.55 + 1.2) * 1.4;
  const shY = feet - 144 + bob;
  const hipY = feet - 76;

  g.globalAlpha = 0.30; ell(x, feet + 1, 33, 7, '#000000'); g.globalAlpha = 1;

  if (BAND.ready){
    bandSprite(1, stringFrame(beat, gs), x, feet + (MICRO ? Math.round(bob) : 0));
    return;
  }

  limb(x - 9, feet - 2, x - 8, hipY, 15, COL.band);
  limb(x + 9, feet - 2, x + 8, hipY, 15, COL.band);
  px(x - 20, feet - 5, 16, 5, '#100c12');
  px(x + 4, feet - 5, 16, 5, '#100c12');

  taper(x, shY, hipY + 8, 54, 46, COL.band);
  quad([x - 25, shY + 3], [x + 25, shY + 3], [x + 21, hipY + 4], [x - 21, hipY + 4],
       lg(x - 25, 0, x + 25, 0,
         [[0, 'rgba(0,0,0,0)'], [0.7, 'rgba(255,170,110,.04)'], [1, 'rgba(255,190,130,.13)']]));
  rimEdge(x + 27, shY + 8, x + 23, hipY + 4);
  rimEdge(x + 9, feet - 4, x + 8, hipY + 2);

  // 卫衣：帽子堆在颈后，前面一条袋鼠口袋的弧线 + 两根抽绳
  ell(x, shY + 5, 17, 10, '#241e2d');
  g.strokeStyle = 'rgba(255,190,130,.14)'; g.lineWidth = 1;
  g.beginPath(); g.arc(x, shY + 5, 17, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  line(x - 14, hipY - 14, x, hipY - 7, 'rgba(160,140,150,.16)', 1);
  line(x + 14, hipY - 14, x, hipY - 7, 'rgba(160,140,150,.16)', 1);
  px(x - 6, shY + 14, 2, 16, 'rgba(200,180,190,.16)');
  px(x + 4, shY + 14, 2, 18, 'rgba(200,180,190,.12)');
  px(x - 6, shY + 30, 2, 2, 'rgba(230,210,210,.30)');
  px(x + 4, shY + 32, 2, 2, 'rgba(230,210,210,.30)');

  ell(x, feet - 164 + bob, 16, 19, COL.band);
  // 毛线帽：帽顶压住头发，帽檐一道暖边
  g.fillStyle = '#332a3e';
  g.beginPath(); g.ellipse(x, feet - 170 + bob, 17, 11, 0, Math.PI, Math.PI * 2); g.fill();
  ell(x, feet - 176 + bob, 6, 4, '#3a3048');
  px(x - 17, feet - 171 + bob, 34, 4, '#473a52');
  px(x - 17, feet - 171 + bob, 34, 1, 'rgba(255,196,140,.52)');
  g.strokeStyle = 'rgba(255,200,140,.5)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(x, feet - 164 + bob, 16, 19, 0, -0.65, 1.15); g.stroke();
  // 脸侧的暖光
  g.save();
  g.beginPath(); g.ellipse(x, feet - 164 + bob, 16, 19, 0, 0, Math.PI * 2); g.clip();
  g.fillStyle = lg(x - 16, 0, x + 16, 0,
    [[0, 'rgba(0,0,0,0)'], [0.62, 'rgba(255,170,110,.05)'], [1, 'rgba(255,198,140,.18)']]);
  g.fillRect(x - 16, feet - 183 + bob, 32, 38);
  g.restore();

  // 贝斯：墨绿burst 的长琴身，米白护板在逆光里先读出来
  const bbx = x - 9, bby = feet - 78 + bob;
  ell(bbx + 1, bby, 21.5, 15, '#0d1414');
  ell(bbx - 6, bby - 2, 14.5, 11, '#0d1414');
  ell(bbx + 1, bby, 20.5, 14, '#245250');
  ell(bbx - 6, bby - 2, 13.5, 10, '#245250');
  g.save();
  g.beginPath();
  g.ellipse(bbx + 1, bby, 20.5, 14, 0, 0, Math.PI * 2);
  g.ellipse(bbx - 6, bby - 2, 13.5, 10, 0, 0, Math.PI * 2);
  g.clip();
  const bgrad = g.createRadialGradient(bbx + 8, bby - 6, 2, bbx, bby + 2, 25);
  bgrad.addColorStop(0, '#3f7f78');
  bgrad.addColorStop(0.45, '#1d4a48');
  bgrad.addColorStop(1, '#0c2022');
  g.fillStyle = bgrad;
  g.fillRect(bbx - 24, bby - 16, 48, 34);
  g.restore();
  // 靠窗的亮边 + 底部暗边
  g.strokeStyle = 'rgba(255,200,150,.34)'; g.lineWidth = 1.4;
  g.beginPath(); g.ellipse(bbx + 1, bby, 19.5, 13, 0, -2.35, -0.1); g.stroke();
  g.strokeStyle = 'rgba(6,12,14,.6)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(bbx + 1, bby, 19.5, 13, 0, 0.4, 1.5); g.stroke();
  // 米白护板（贝斯偏左下）
  poly([[bbx - 3, bby - 7], [bbx - 16, bby + 1], [bbx - 12, bby + 12], [bbx + 1, bby + 8]],
       '#d9c9ac');
  g.strokeStyle = 'rgba(30,42,42,.5)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(bbx - 3, bby - 7); g.lineTo(bbx - 16, bby + 1);
  g.lineTo(bbx - 12, bby + 12); g.lineTo(bbx + 1, bby + 8);
  g.closePath(); g.stroke();
  // 拾音器 + 琴桥
  px(bbx - 4, bby - 2, 10, 3.2, '#8d7866');
  px(bbx - 4, bby - 2, 10, 1, '#e6d2b6');
  px(bbx - 4, bby + 4, 10, 3.2, '#8d7866');
  px(bbx - 4, bby + 4, 10, 1, '#e6d2b6');
  px(bbx - 11, bby + 7, 7, 2, '#cbb08a');
  px(bbx - 11, bby + 7, 7, 1, '#f6e2c0');
  // 长琴颈：深色指板 + 品丝 + 品记
  poly([[x - 24, feet - 84 + bob], [x - 28, feet - 88 + bob],
        [x - 57, feet - 141 + bob], [x - 53, feet - 137 + bob]], '#2a1915');
  line(x - 27, feet - 89 + bob, x - 55, feet - 141 + bob, 'rgba(255,200,140,.22)', 1);
  for (let i = 1; i <= 4; i++){
    const k = i / 5;
    const fx = lr(x - 27, x - 54, k), fy = lr(feet - 87 + bob, feet - 139 + bob, k);
    line(fx - 2.5, fy - 2, fx + 2.5, fy + 1, 'rgba(214,194,164,.30)', 1);
  }
  px(x - 38, feet - 110 + bob, 2, 2, 'rgba(236,222,196,.5)');
  px(x - 45, feet - 121 + bob, 2, 2, 'rgba(236,222,196,.42)');
  // 琴头 + 四颗弦钮
  poly([[x - 54, feet - 139 + bob], [x - 64, feet - 149 + bob],
        [x - 60, feet - 154 + bob], [x - 50, feet - 144 + bob]], '#2f1c17');
  line(x - 54, feet - 139 + bob, x - 63, feet - 149 + bob, 'rgba(240,206,166,.26)', 1);
  px(x - 60, feet - 147 + bob, 2, 2, '#d6bd99');
  px(x - 56, feet - 149 + bob, 2, 2, '#c2a582');
  px(x - 59, feet - 151 + bob, 2, 2, '#d6bd99');
  px(x - 55, feet - 153 + bob, 2, 2, '#c2a582');
  // 四根弦
  g.globalAlpha = 0.62;
  for (let i = 0; i < 4; i++){
    line(x - 21 + i * 2, feet - 85 + bob + i * 2, x - 55 + i * 2, feet - 138 + bob + i * 2,
         i % 2 ? '#ecd0a0' : '#b99562', 1);
  }
  g.globalAlpha = 1;

  // 左手在琴颈上
  limb(x - 22, shY + 8, x - 33, shY + 34, 12, COL.band);
  limb(x - 33, shY + 34, x - 38, feet - 128 + bob, 9, COL.band);
  line(x - 38, feet - 126 + bob, x - 36, feet - 122 + bob, 'rgba(255,190,130,.20)', 2);
  ell(x - 40, feet - 129 + bob, 5, 4, '#7a5140');
  px(x - 39, feet - 131 + bob, 2, 1, 'rgba(255,220,180,.32)');

  // 右手拨弦：跟着拍轻轻上下
  const pluck = Math.abs(Math.sin(beat * Math.PI)) * 5;
  limb(x + 22, shY + 8, x + 32, shY + 36, 12, COL.band);
  limb(x + 32, shY + 36, bbx + 12, bby - 4 + pluck, 9, COL.band);
  line(x + 32, shY + 40, bbx + 13, bby - 3 + pluck, 'rgba(255,190,130,.18)', 2);
  ell(bbx + 13, bby - 6 + pluck, 5, 4, '#7a5140');
  px(bbx + 14, bby - 8 + pluck, 2, 1, 'rgba(255,220,180,.30)');

  rimEdge(bbx - 16, bby - 10, bbx - 4, bby - 12);

  // 长按的时候的低频余音：琴身下缘一线暖光
  const sp = spanAt(beat);
  if (sp){
    g.globalAlpha = 0.14 + 0.10 * Math.abs(Math.sin(beat * Math.PI * 2 + 0.6));
    line(bbx - 22, bby + 7, bbx - 8, bby + 10, COL.rimHot, 1);
    g.globalAlpha = 1;
  }
}

/* 鼓手：坐姿，身体先画（下半身被 kit 挡住；凳子故意高，头才能留在窗光里） */
/* 鼓凳：座面 + 中柱 + 三条腿。精灵第 0 格（棒收在胸前）没有凳脚，用这层补上。 */
function drawDrummerStool(x, feet){
  line(x - 2, feet - 36, x - 19, feet - 3, '#191316', 3);
  line(x + 2, feet - 36, x + 19, feet - 3, '#191316', 3);
  line(x, feet - 36, x, feet - 2, '#191316', 2);
  px(x - 2, feet - 50, 4, 16, '#191316');
  line(x - 19, feet - 3, x - 19, feet - 1, '#0e0b10', 2);
  ell(x, feet - 42, 28, 6.4, '#171215');
  ell(x, feet - 43, 25, 5, '#2b2230');
  g.strokeStyle = 'rgba(255,206,160,.20)'; g.lineWidth = 1;
  g.beginPath(); g.ellipse(x, feet - 43, 24, 4.2, 0, -2.7, -0.6); g.stroke();
}

function drawDrummerBody(beat){
  const p = ST.floor(DRUMMER.u, DRUMMER.v);
  const x = Math.round(p.x), feet = Math.round(p.y);
  const bob = Math.sin(beat * Math.PI * 0.55 + 2.4) * 1.2;

  g.globalAlpha = 0.30; ell(x, feet + 2, 34, 8, '#000000'); g.globalAlpha = 1;

  if (BAND.ready){
    const fr = drummerFrame(gesture(beat));
    // 第 2 格（举棒）自己带鼓凳；第 0 格没有，凳脚垫在精灵后面
    if (fr !== 2) drawDrummerStool(x, feet);
    bandSprite(2, fr, x, feet + (MICRO ? Math.round(bob) : 0));
    return;
  }
  drawDrummerStool(x, feet);

  // 两条腿：大腿往膝盖张开、小腿收回来踩踏板，坐姿才不散
  limb(x - 9, feet - 44, x - 28, feet - 26, 17, COL.band);
  limb(x - 28, feet - 26, x - 25, feet - 7, 14, COL.band);
  limb(x + 9, feet - 44, x + 28, feet - 26, 17, COL.band);
  limb(x + 28, feet - 26, x + 25, feet - 7, 14, COL.band);
  // 膝盖和裤缝的一点暖反光（只在靠窗一侧）
  line(x + 18, feet - 32, x + 27, feet - 24, 'rgba(255,198,146,.24)', 1);
  line(x + 20, feet - 20, x + 24, feet - 10, 'rgba(255,198,146,.18)', 1);
  px(x - 32, feet - 6, 16, 5, '#110c12');
  px(x + 16, feet - 6, 16, 5, '#110c12');

  // 躯干：肩宽腰窄
  taper(x, feet - 118 + bob, feet - 38, 52, 36, COL.band);
  quad([x - 24, feet - 115 + bob], [x + 24, feet - 115 + bob],
       [x + 18, feet - 42], [x - 18, feet - 42],
       lg(x - 24, 0, x + 24, 0,
         [[0, 'rgba(0,0,0,0)'], [0.72, 'rgba(255,170,110,.03)'], [1, 'rgba(255,190,130,.11)']]));
  // 逆光只在窗那一侧（右），左侧留成暗部
  rimEdge(x + 26, feet - 112 + bob, x + 21, feet - 76);

  // 短袖：袖口比躯干亮半档，胳膊才不会和身体连成一根柱子
  quad([x - 26, feet - 116 + bob], [x - 14, feet - 114 + bob],
       [x - 10, feet - 100], [x - 24, feet - 98],
       '#241e2c');
  quad([x + 14, feet - 114 + bob], [x + 26, feet - 116 + bob],
       [x + 24, feet - 98], [x + 10, feet - 100],
       '#2a2232');
  line(x + 15, feet - 113 + bob, x + 25, feet - 115 + bob, 'rgba(255,198,146,.20)', 1);
  line(x - 24, feet - 99, x - 10, feet - 101, 'rgba(10,8,12,.30)', 1);
  line(x + 10, feet - 101, x + 24, feet - 99, 'rgba(10,8,12,.30)', 1);

  // T 恤的领口 + 下摆：坐姿的身体也要有布料的折
  g.strokeStyle = 'rgba(214,190,170,.16)'; g.lineWidth = 1;
  g.beginPath(); g.arc(x, feet - 118 + bob, 12, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
  line(x - 20, feet - 72, x + 20, feet - 72, 'rgba(160,140,130,.12)', 1);
  line(x - 10, feet - 66, x - 8, feet - 52, 'rgba(10,8,12,.35)', 1);
  line(x + 9, feet - 66, x + 7, feet - 52, 'rgba(10,8,12,.35)', 1);
  // 胸前一枚淡淡的月牙印花 + 两道横条（不抢剪影，只给布料一点内容）
  g.globalAlpha = 0.16;
  ell(x, feet - 98 + bob, 6.5, 6.5, '#e8c9a6');
  ell(x + 2.4, feet - 99 + bob, 5.4, 5.4, COL.band);
  g.globalAlpha = 0.10;
  px(x - 10, feet - 86 + bob, 20, 2, '#d8c0a8');
  px(x - 8, feet - 82 + bob, 16, 1, '#d8c0a8');
  g.globalAlpha = 1;

  // 脖子
  px(x - 5, feet - 128 + bob, 10, 12, COL.band);

  // 头 + 头顶的头发
  ell(x, feet - 150 + bob, 16.5, 19, COL.band);
  ell(x - 1, feet - 157 + bob, 16, 9.5, COL.bandHi);
  // 发带（一道暖色，既是记号也把头顶从窗框上分开）
  px(x - 16, feet - 152 + bob, 32, 3, 'rgba(226,160,106,.30)');
  px(x - 16, feet - 151 + bob, 32, 1, 'rgba(255,214,170,.36)');
  // 耳机：两侧耳罩 + 头顶一道弧，剪影上一眼认出来
  ell(x - 17, feet - 150 + bob, 5.5, 8, '#0f0b13');
  ell(x + 17, feet - 150 + bob, 5.5, 8, '#0f0b13');
  g.strokeStyle = 'rgba(255,206,150,.50)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(x, feet - 150 + bob, 18, 19, 0, Math.PI * 1.02, Math.PI * 1.98); g.stroke();
  g.strokeStyle = 'rgba(255,226,180,.28)'; g.lineWidth = 1;
  g.beginPath(); g.ellipse(x + 2, feet - 150 + bob, 18, 19, 0, Math.PI * 1.1, Math.PI * 1.75); g.stroke();
  // 逆光：头的上缘和右缘
  g.strokeStyle = 'rgba(255,206,150,.55)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(x, feet - 150 + bob, 16.5, 19, 0, -1.15, 0.55); g.stroke();
  // 脸上一点点暖色（不是一块死黑）
  g.save();
  g.beginPath(); g.ellipse(x, feet - 150 + bob, 16.5, 19, 0, 0, Math.PI * 2); g.clip();
  g.fillStyle = lg(x - 16, 0, x + 16, 0,
    [[0, 'rgba(0,0,0,0)'], [0.55, 'rgba(255,180,120,.08)'], [1, 'rgba(255,204,150,.20)']]);
  g.fillRect(x - 17, feet - 169 + bob, 34, 38);
  g.restore();
}

/* 鼓组按精灵鼓手的比例重定：精灵是 1:1 的人（吉他手 180px），鼓也按 1px≈1cm 走——
   军鼓 14"≈35cm、嗵鼓 10"≈25cm、底鼓 22"≈56cm、吊镲 16"≈40cm。
   原来那套是照代码剪影画的「大头鼓」，对精灵来说大了一圈，像摆在脚边的盆。 */
const KIT = {
  kick:  { x: 692, y: 342, rx: 31, ry: 30 },   // 前鼓皮正面朝镜头，近圆
  snare: { x: 660, y: 296, w: 38, h: 20 },
  tom1:  { x: 706, y: 289, w: 31, h: 17 },
  tom2:  { x: 741, y: 295, w: 31, h: 17 },
  hat:   { x: 624, y: 286 },
  crash: { x: 786, y: 279 },
};

function drumHead(cx, cy, w, h, top, body){
  const hw = w / 2;
  const er = Math.max(3.2, hw * 0.30);        // 顶面椭圆的短半轴（低机位，别开成盆口）
  const rim = Math.max(1.5, hw * 0.11);       // 顶箍厚度
  const shell = body || COL.kitShell;

  // 架子底下的一小圈影
  g.globalAlpha = 0.24;
  ell(cx + 1, cy + h + er + 2, hw - 1, 3.2, '#000000');
  g.globalAlpha = 1;

  // 柱面：从顶面椭圆的前缘往下，上下被箍线和顶面盖住
  ell(cx, cy + h, hw + 1.1, er + 1.1, 'rgba(10,7,12,.9)');
  px(cx - hw, cy + 1, w, h, shell);
  ell(cx, cy + h, hw, er, shell);
  quad([cx - hw, cy + 1], [cx + hw, cy + 1], [cx + hw, cy + h], [cx - hw, cy + h],
       lg(cx - hw, 0, cx + hw, 0,
         [[0, 'rgba(255,200,150,.20)'], [0.26, 'rgba(255,196,146,0)'],
          [0.68, 'rgba(0,0,0,.17)'], [1, 'rgba(0,0,0,.46)']]));
  px(cx - hw, cy + 1, 2, h - 1, 'rgba(255,206,158,.22)');
  px(cx + hw - 2, cy + 1, 2, h - 1, 'rgba(8,5,10,.5)');

  // 底箍：一条细铬线，别做成浅色的托盘底
  g.strokeStyle = 'rgba(190,170,148,.40)'; g.lineWidth = 1.2;
  g.beginPath(); g.ellipse(cx, cy + h, hw - 1.4, Math.max(1.8, er - 1.4), 0, 0.15, Math.PI - 0.15); g.stroke();

  // 竖向拉杆 + 镀铬挂耳
  for (let k = -1; k <= 1; k++){
    const rx = cx + k * (hw - Math.max(4, hw * 0.22));
    line(rx, cy + er + 1, rx, cy + h - 2, 'rgba(214,196,174,.38)', 1.3);
    px(rx - 2, cy + er + 1, 4, 4.5, '#564b50');
    px(rx - 2, cy + er + 1, 4, 1, '#8d7d72');
    px(rx - 0.5, cy + er + 3, 1, 2, 'rgba(238,220,196,.5)');
  }

  // 顶箍：细一圈镀铬，鼓皮占满顶面
  ell(cx, cy, hw + 0.3, er + 0.3, '#1a131a');
  ell(cx, cy, hw, er, '#8c7969');
  ell(cx, cy, hw - rim, Math.max(1.6, er - rim * 0.7), '#cbb69e');
  ell(cx, cy, hw - rim - 1, Math.max(1.4, er - rim * 0.7 - 0.7), top || COL.head);
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, hw - rim - 1, Math.max(1.4, er - rim * 0.7 - 0.7), 0, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = lg(cx - hw, 0, cx + hw, 0,
    [[0, 'rgba(40,26,30,.40)'], [0.46, 'rgba(255,190,140,0)'], [1, 'rgba(255,226,184,.30)']]);
  g.fillRect(cx - hw, cy - er - 2, w, (er + 2) * 2);
  // 皮面上一道细窄的反光
  g.globalAlpha = 0.38;
  g.fillStyle = '#fff0d4';
  g.beginPath(); g.ellipse(cx + hw * 0.16, cy - 1, hw * 0.50, Math.max(0.9, er * 0.28), 0, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  g.restore();

  // 固定鼓皮的金属扣（沿顶箍一圈）
  for (const a of [-2.55, -0.6, 1.1, 2.5]){
    px(cx + Math.cos(a) * (hw - rim - 1.2) - 1, cy + Math.sin(a) * Math.max(1.6, er - 1) - 1, 2, 2,
       'rgba(238,220,196,.5)');
  }
}

function cymbal(cx, cy, rx, ry, tilt){
  g.save();
  g.translate(cx, cy);
  g.rotate(tilt || 0);

  // 下缘的厚度 + 落地影
  ell(0, 2.5, rx + 2, ry + 2.2, '#171214');
  ell(0, 2, rx + 1, ry + 1.4, '#3c3236');

  // 盘面：径向渐变，靠窗一侧亮，另一侧暗
  g.save();
  g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.clip();
  const cg = g.createRadialGradient(-rx * 0.22, -ry * 0.45, 1, 0, 0, rx);
  cg.addColorStop(0, '#eed6a6');
  cg.addColorStop(0.32, '#d2ab74');
  cg.addColorStop(0.66, '#a87c4c');
  cg.addColorStop(0.86, '#7c5735');
  cg.addColorStop(1, '#4f3824');
  g.fillStyle = cg;
  g.fillRect(-rx, -ry, rx * 2, ry * 2);
  // 车削的一圈圈纹路
  g.strokeStyle = 'rgba(255,242,206,.16)'; g.lineWidth = 1;
  for (const k of [0.82, 0.62, 0.42]){
    g.beginPath(); g.ellipse(0, 0, rx * k, ry * k, 0, 0, Math.PI * 2); g.stroke();
  }
  // 靠窗一侧的一道暖反光
  g.globalAlpha = 0.26;
  g.fillStyle = '#ffe6b4';
  g.beginPath();
  g.moveTo(-rx * 0.8, -ry * 0.3); g.lineTo(-rx * 0.2, -ry * 0.9);
  g.lineTo(rx * 0.6, -ry * 0.2); g.lineTo(0, ry * 0.5);
  g.closePath(); g.fill();
  g.globalAlpha = 1;
  g.restore();

  // 上缘的一弧亮光 + 内侧一圈淡金
  g.strokeStyle = 'rgba(255,214,166,.75)'; g.lineWidth = 1.8;
  g.beginPath(); g.ellipse(0, 0, rx - 2, ry - 1, 0, -2.7, -0.35); g.stroke();
  g.strokeStyle = 'rgba(255,232,190,.28)'; g.lineWidth = 1;
  g.beginPath(); g.ellipse(0, -0.5, rx * 0.70, ry * 0.58, 0, -2.4, -0.7); g.stroke();

  // 中心的凸起 + 螺栓
  ell(0, -1, 5.2, 2.6, '#7d5c3a');
  ell(0, -1.6, 4.2, 1.9, '#c6a06c');
  px(-2, -2.4, 3, 1, 'rgba(255,238,204,.55)');
  ell(0, -0.5, 1.5, 1, '#1a1418');
  g.restore();
}

/* 一条鼓架：立杆 + 三只脚。深色金属上只点一道暖高光，才不像悬空。 */
function kitStand(x, topY, baseY, spread, footboard){
  const dark = '#1b151c', hi = 'rgba(236,198,160,.34)';
  line(x, topY, x, baseY, dark, 3);
  line(x + 1, topY, x + 1, baseY, hi, 1);
  const feet = [[-spread, spread * 0.44], [spread, spread * 0.38], [0, spread * 0.5]];
  for (const [dx, dy] of feet){
    line(x, baseY, x + dx, baseY + dy, dark, 2.5);
    line(x + 0.7, baseY, x + dx + 0.7, baseY + dy - 0.6, hi, 1);
    ell(x + dx, baseY + dy, 3, 1.6, '#0e0a11');
  }
  if (footboard){
    // 踩镲的踏板：前端翘起，底下压出一道影子
    g.globalAlpha = 0.35;
    quad([x + 9, baseY + spread * 0.3 + 3], [x + 33, baseY + spread * 0.26 + 3],
         [x + 35, baseY + spread * 0.44 + 3], [x + 7, baseY + spread * 0.46 + 3], '#000000');
    g.globalAlpha = 1;
    quad([x + 9, baseY + spread * 0.3], [x + 33, baseY + spread * 0.26],
         [x + 35, baseY + spread * 0.44], [x + 7, baseY + spread * 0.46], '#3a3239');
    line(x + 9, baseY + spread * 0.3, x + 33, baseY + spread * 0.26, 'rgba(236,198,160,.40)', 1);
  }
}

function drawKit(beat){
  const k = KIT.kick;
  const top = k.y - k.ry, bot = k.y + k.ry;

  // 地板的接触影：底鼓 / 三脚架各一小圈
  g.globalAlpha = 0.34; ell(k.x + 4, bot + 7, k.rx + 7, 10, '#000000'); g.globalAlpha = 1;
  g.globalAlpha = 0.24;
  ell(KIT.snare.x + 2, 374, 14, 3, '#000000');
  ell(KIT.hat.x + 2, 377, 12, 2.8, '#000000');
  ell(KIT.crash.x + 4, 375, 13, 2.8, '#000000');
  g.globalAlpha = 1;

  // 架子先画：军鼓架、嗵鼓的架子（被鼓挡住大半，只露出脚）
  kitStand(KIT.snare.x, KIT.snare.y + 14, 372, 11);
  kitStand(KIT.tom1.x + 2, KIT.tom1.y + 12, 368, 9);
  kitStand(KIT.tom2.x + 2, KIT.tom2.y + 12, 368, 9);
  kitStand(KIT.hat.x, KIT.hat.y + 10, 374, 10, true);
  kitStand(KIT.crash.x + 3, KIT.crash.y + 8, 372, 11);

  // ---- 底鼓：鼓身朝鼓手方向躺着。镜头略高，所以正面鼓皮上方还露出一截鼓身弧面，
  //      有了这截月牙，鼓才是一只躺着的桶，而不是一张立在地上的圆盘。
  const KD = 24;                     // 鼓身往后（屏幕上方）的投影深度
  px(k.x - k.rx, k.y - KD, k.rx * 2, KD + 1, COL.kitShell);          // 两端的柱面
  ell(k.x, k.y - KD, k.rx + 1.4, k.ry + 1.4, 'rgba(8,5,10,.92)');     // 远端壳体轮廓
  ell(k.x, k.y - KD, k.rx, k.ry, '#542f3c');
  // 鼓身顶弧的窗光 + 靠近正面鼓皮那一侧的暗面
  g.strokeStyle = 'rgba(255,196,146,.34)'; g.lineWidth = 3.2;
  g.beginPath(); g.ellipse(k.x, k.y - KD, k.rx - 2, k.ry - 2, 0, -2.3, -0.8); g.stroke();
  // 远端的一圈淡铬箍，沿鼓身顶弧露一条边
  g.strokeStyle = 'rgba(196,176,152,.40)'; g.lineWidth = 1.4;
  g.beginPath(); g.ellipse(k.x, k.y - KD, k.rx - 4, k.ry - 4, 0, -2.75, -0.45); g.stroke();
  g.globalAlpha = 0.5; g.fillStyle = '#2a181f';
  g.beginPath(); g.ellipse(k.x, k.y - KD + 2, k.rx - 1, k.ry - 1, 0, 0.2, 1.4); g.fill();
  g.globalAlpha = 1;
  // 柱面两侧的立面：左边缘一道窗光，右边缘压暗
  px(k.x - k.rx, k.y - KD, 2, KD + 1, 'rgba(255,206,158,.18)');
  px(k.x + k.rx - 2, k.y - KD, 2, KD + 1, 'rgba(8,5,10,.45)');
  // ---- 正面鼓皮：深酒红的鼓身、镀铬箍、米色鼓皮
  ell(k.x, k.y + 1, k.rx + 1, k.ry + 1, 'rgba(8,5,10,.92)');
  ell(k.x, k.y + 1, k.rx, k.ry, COL.kitShell);
  // 壳体的暖边与暗部
  g.strokeStyle = 'rgba(255,196,146,.20)'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(k.x, k.y + 1, k.rx - 1.5, k.ry - 1.5, 0, -2.35, -0.7); g.stroke();
  g.strokeStyle = 'rgba(8,5,10,.55)'; g.lineWidth = 4;
  g.beginPath(); g.ellipse(k.x, k.y + 1, k.rx - 1.5, k.ry - 1.5, 0, 0.25, 1.35); g.stroke();
  // 镀铬箍：两圈
  ell(k.x, k.y + 1, k.rx - 3, k.ry - 3, '#1c151c');
  ell(k.x, k.y + 1, k.rx - 4.2, k.ry - 4.2, '#a08b76');
  ell(k.x, k.y + 1, k.rx - 5.6, k.ry - 5.2, '#dcc7ab');
  // 鼓皮
  ell(k.x, k.y + 1, k.rx - 7, k.ry - 6.2, COL.head);
  g.save();
  g.beginPath(); g.ellipse(k.x, k.y + 1, k.rx - 7, k.ry - 6.2, 0, 0, Math.PI * 2); g.clip();
  g.fillStyle = lg(k.x - k.rx, 0, k.x + k.rx, 0,
    [[0, 'rgba(44,28,32,.42)'], [0.42, 'rgba(255,190,140,.02)'],
     [0.78, 'rgba(255,226,184,.16)'], [1, 'rgba(255,238,204,.30)']]);
  g.fillRect(k.x - k.rx, k.y - k.ry, k.rx * 2, k.ry * 2);
  // 皮面靠上的一层薄反光
  g.globalAlpha = 0.32;
  g.fillStyle = '#fff0d4';
  g.beginPath(); g.ellipse(k.x + 2, k.y - 9, k.rx * 0.62, 2.4, 0, Math.PI, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  g.restore();

  // 贴在鼓皮上的 setlist：先一小块落影，再是纸
  g.globalAlpha = 0.30;
  quad([k.x - 13, k.y - 1], [k.x + 3, k.y - 7], [k.x + 6, k.y + 3], [k.x - 10, k.y + 8], '#2b1c1c');
  g.globalAlpha = 1;
  quad([k.x - 14, k.y - 2], [k.x + 2, k.y - 7], [k.x + 5, k.y + 3], [k.x - 11, k.y + 7], '#e2d2b8');
  g.globalAlpha = 0.60;
  line(k.x - 11, k.y + 0.5, k.x + 0, k.y - 3, '#8a7a63', 1);
  line(k.x - 10, k.y + 3, k.x + 1, k.y - 0.5, '#8a7a63', 1);
  line(k.x - 9, k.y + 5.5, k.x + 2, k.y + 2, '#8a7a63', 1);
  g.globalAlpha = 1;
  // 一圈镀铬挂耳
  for (let i = 0; i < 8; i++){
    const a = i / 8 * Math.PI * 2;
    const lx = k.x + Math.cos(a) * (k.rx - 5.2) - 1.5;
    const ly = k.y + 1 + Math.sin(a) * (k.ry - 5.2) - 1.5;
    px(lx, ly, 3, 3, 'rgba(196,176,152,.34)');
    px(lx, ly, 1, 1, 'rgba(246,230,206,.55)');
  }
  // 顶端的一道暖边
  g.strokeStyle = 'rgba(255,214,170,.42)'; g.lineWidth = 1.5;
  g.beginPath(); g.ellipse(k.x, k.y + 1, k.rx - 4, k.ry - 4.2, 0, -2.5, -0.55); g.stroke();

  // 踩槌：踏板 + 弹簧杆
  g.globalAlpha = 0.32;
  quad([k.x + 9, bot + 6], [k.x + 37, bot + 2], [k.x + 41, bot + 8], [k.x + 13, bot + 12], '#000000');
  g.globalAlpha = 1;
  quad([k.x + 9, bot + 3], [k.x + 37, bot - 1], [k.x + 41, bot + 5], [k.x + 13, bot + 9], '#4a3f45');
  line(k.x + 10, bot + 3, k.x + 37, bot - 1, 'rgba(240,204,166,.40)', 1);
  // 踩槌的击槌从观众这一侧看不见（打在鼓的背面皮上），只留鼓前露出的踏板

  // 军鼓 / 嗵鼓：米色鼓皮 + 暗酒红鼓身
  drumHead(KIT.snare.x, KIT.snare.y, KIT.snare.w, KIT.snare.h, COL.head, COL.kitShell);
  drumHead(KIT.tom1.x, KIT.tom1.y, KIT.tom1.w, KIT.tom1.h, COL.head, COL.kitShell);
  drumHead(KIT.tom2.x, KIT.tom2.y, KIT.tom2.w, KIT.tom2.h, COL.head, COL.kitShell);

  // 踩镲：一片厚一点，一片薄一点，中间夹着离合器
  line(KIT.hat.x, KIT.hat.y + 7, KIT.hat.x, KIT.hat.y + 14, '#241d21', 2);
  cymbal(KIT.hat.x, KIT.hat.y + 6, 18, 3.4, -0.03);
  cymbal(KIT.hat.x, KIT.hat.y, 19, 4, 0.04);
  px(KIT.hat.x - 1, KIT.hat.y + 9, 2, 5, 'rgba(220,198,170,.40)');

  // 吊镲：斜着的一片 + 一根短吊臂
  line(KIT.crash.x, KIT.crash.y + 5, KIT.crash.x + 5, KIT.crash.y + 18, '#241d21', 2);
  line(KIT.crash.x + 5, KIT.crash.y + 18, KIT.crash.x + 2, KIT.crash.y + 30, '#1b151c', 2);
  cymbal(KIT.crash.x, KIT.crash.y, 23, 4.6, 0.16);
  line(KIT.crash.x + 2, KIT.crash.y + 1, KIT.crash.x + 4, KIT.crash.y + 8, '#241d21', 2);
}

/* 鼓手的两条胳膊 + 鼓棒：画在 kit 上面，棒尖才落在鼓皮上 */
function drawDrummerArms(beat, gs){
  const p = ST.floor(DRUMMER.u, DRUMMER.v);
  const x = Math.round(p.x), feet = Math.round(p.y);
  const bob = Math.sin(beat * Math.PI * 0.55 + 2.4) * 1.2;

  if (BAND.ready) return;   // 整个精灵（身体+手臂）在 drawDrummerBody 里已贴过，鼓棒在上方不压鼓

  const wind   = gs.kind === 'tap' ? gs.wind : 0;
  const strike = gs.kind === 'tap' ? gs.strike : 0;
  const lift   = -26 * wind + 10 * strike;   // 抬手 / 落下

  // 左手：军鼓
  const lTipX = 660 - 5 * wind, lTipY = 291 + lift;
  const lhx = lTipX + 26, lhy = lTipY - 42 + 6 * wind;
  const lElX = x - 36, lElY = feet - 68 + 4 * wind;
  limb(x - 24, feet - 112 + bob, lElX, lElY, 12, COL.band);
  limb(lElX, lElY, lhx, lhy, 10, COL.band);
  rimEdge(x - 26, feet - 110 + bob, lElX - 5, lElY - 1);
  line(lElX - 3, lElY, lhx - 2, lhy - 1, 'rgba(255,198,140,.26)', 1);
  ell(lhx, lhy, 5.5, 4.5, COL.band);
  line(lhx, lhy + 1, lTipX, lTipY, '#e2cfb2', 2);
  line(lhx, lhy + 2, lTipX, lTipY + 1, 'rgba(255,240,205,.62)', 1.5);
  px(lTipX - 1, lTipY - 1, 3, 3, '#fff2d4');

  // 右手：右嗵鼓
  const rTipX = 741, rTipY = 290 + lift;
  const rhx = rTipX - 26, rhy = rTipY - 42 + 6 * wind;
  const rElX = x + 36, rElY = feet - 70 + 4 * wind;
  limb(x + 24, feet - 112 + bob, rElX, rElY, 12, COL.band);
  limb(rElX, rElY, rhx, rhy, 10, COL.band);
  rimEdge(x + 26, feet - 110 + bob, rElX + 5, rElY - 1);
  line(rElX + 3, rElY, rhx + 2, rhy - 1, 'rgba(255,198,140,.26)', 1);
  ell(rhx, rhy, 5.5, 4.5, COL.band);
  line(rhx, rhy + 1, rTipX, rTipY, '#e2cfb2', 2);
  line(rhx, rhy + 2, rTipX, rTipY + 1, 'rgba(255,240,205,.58)', 1.5);
  px(rTipX - 1, rTipY - 1, 3, 3, '#fff2d4');
}

function drawMic(){
  const b = ST.floor(MIC.u, MIC.v);
  const x = Math.round(b.x), y = Math.round(b.y);

  // 影子 + 三脚架：比之前张得开，脚端有胶套
  g.globalAlpha = 0.28; ell(x + 2, y + 4, 24, 6, '#000000'); g.globalAlpha = 1;
  for (const [dx, dy] of [[-22, 11], [22, 9], [1, 15]]){
    line(x, y - 8, x + dx, y + dy, '#171215', 3);
    line(x + 0.9, y - 8, x + dx + 0.9, y + dy - 0.8, 'rgba(238,198,158,.28)', 1);
    ell(x + dx, y + dy, 3.4, 1.8, '#0e0b10');
  }
  // 立杆（右缘一条暖光，别让它消失在墙里）
  line(x, y - 8, x, 150, '#211a1e', 3.4);
  line(x + 1, y - 8, x + 1, 150, 'rgba(255,196,140,.38)', 1.4);
  px(x - 2, y - 58, 7, 5, '#383035');
  // 鹅颈往左弯，咪头对着贝斯手的嘴
  line(x, 152, x - 4, 143, '#211a1e', 3);
  line(x - 4, 143, x - 7, 137, '#211a1e', 3);
  line(x - 4, 142, x - 7, 136, 'rgba(255,196,140,.26)', 1);
  // 夹子
  px(x - 9, 135, 8, 3, '#151012');
  px(x - 8, 135, 5, 1, 'rgba(230,204,174,.30)');
  // 咪头：浅灰的防风罩 + 网格，在逆光里才看得见
  ell(x - 13, 128, 5.4, 7, '#241d21');
  ell(x - 14, 128, 4.4, 6, '#8a7d70');
  g.strokeStyle = 'rgba(240,222,198,.30)'; g.lineWidth = 1;
  for (let i = 0; i < 3; i++){
    g.beginPath(); g.ellipse(x - 14, 128, 4.2 - i * 1.1, 5.8 - i * 1.3, 0, 0, Math.PI * 2); g.stroke();
  }
  g.globalAlpha = 0.55; ell(x - 16, 125, 2.0, 2.8, '#e4d6c2'); g.globalAlpha = 1;
  // 从咪头拖下来的线
  g.globalAlpha = 0.30;
  line(x - 11, 135, x - 2, 150, '#0e0b10', 1.5);
  line(x - 1, 150, x - 3, 236, '#0e0b10', 1.5);
  g.globalAlpha = 1;
}
/* ============================================================
   渲染 · 前景：包 / 猫 / 手
   ============================================================ */

function bagJolt(){
  const now = nowSec();
  let dx = 0, dy = 0;
  const dm = now - catMissAt;
  if (dm >= 0 && dm < 0.55){
    const k = 1 - dm / 0.55;
    dx += Math.sin(dm * 34) * 4 * k;
    dy += -Math.sin(dm * 22) * 2 * k;
  }
  const dh = now - catHitAt;
  if (dh >= 0 && dh < 0.25){
    const k = 1 - dh / 0.25;
    dy += 2 * k;
  }
  return { dx, dy };
}

function catExpr(beat){
  const ex = { squish: 0, mouth: 0, earsFlat: 0, tilt: 0, squint: 0, perk: 0 };
  const now = nowSec();

  // 手压下去：猫被按在包口里，眼睛闭上
  const press = pressK * 7 + tapK * 3;
  ex.squish = press;
  if (pressK > 0.2 || tapK > 0.3) ex.squint = 1;

  // 漏了一下：猫叫，耳朵压下去，包在抖
  const dm = now - catMissAt;
  if (dm >= 0 && dm < 0.7){
    const k = 1 - dm / 0.7;
    ex.mouth = 1;
    ex.earsFlat = 1;
    ex.tilt = Math.sin(dm * 30) * 5 * k;
    ex.squish = Math.max(ex.squish, 3 * k);
  }

  // 刚拍了一下：眯眼
  const dh = now - catHitAt;
  if (dh >= 0 && dh < 0.22) ex.squint = 1;

  // 「チュン」：猫抬头听——但下一拍什么都不发生
  const gs = gesture(beat);
  if (gs.kind === 'fake' && gs.wind > 0.05) ex.perk = gs.wind;

  return ex;
}

function drawCat(beat){
  const ex = catExpr(beat);
  const { dx } = bagJolt();

  if (CATBAG.ready){
    // 0 平静 / 1 眯眼 / 2 担心 / 3 张嘴喵 / 4 歪头 / 5 惊讶
    const fr = ex.mouth ? 3 : ex.squint ? 1 : ex.earsFlat ? 2 :
               (ex.perk > 0.15) ? 5 : Math.abs(ex.tilt) > 2 ? 4 : 0;
    const s = 0.52;
    // 锚点 = 胸口底边；头部中心在锚点上方 58px（量自精灵表）
    const ax = CAT_HEAD.x + dx * 0.8 + ex.tilt * 0.35;
    const ay = CAT_HEAD.y + 58 * s + ex.squish * 0.22 - ex.perk * 2;
    const sx = (fr % 3) * CBP_W, sy = Math.floor(fr / 3) * CBP_H;
    g.drawImage(CATBAG.img, sx, sy, CBP_W, CBP_H,
      ax - CBP_AX * s, ay - CBP_AY * s, CBP_W * s, CBP_H * s);
    return;
  }

  const hx = CAT_HEAD.x + dx * 0.8 + ex.tilt;
  const hy = CAT_HEAD.y + ex.squish - ex.perk * 3;
  const rx = CAT_HEAD.rx, ry = CAT_HEAD.ry;
  // 耳朵：三角形坐在头顶的弧线上，底边藏进头里，尖端朝上略向外
  // （原来的底边在头最宽处，换出来像两片横着插在脸边的三角）
  const earHk = ex.earsFlat ? 0.42 : 1;
  const earPts = (s) => [
    [hx + s * (19 + 7 * (1 - earHk)), hy - 6 - 30 * earHk],
    [hx + s * 4.5, hy - 18.7],
    [hx + s * 21.3, hy - 10.9],
  ];
  const INK = '#3a2c22';

  // 描边：把轮廓放大一圈铺深色，毛色再压上去，只留外圈
  const grow = (pts, e) => {
    const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3;
    const cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
    return pts.map(([qx, qy]) => {
      const vx = qx - cx, vy = qy - cy, d = Math.hypot(vx, vy) || 1;
      return [cx + vx * (d + e) / d, cy + vy * (d + e) / d];
    });
  };
  const tri = (pts, col) => {
    g.fillStyle = col; g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    g.lineTo(pts[1][0], pts[1][1]);
    g.lineTo(pts[2][0], pts[2][1]);
    g.closePath(); g.fill();
  };

  // 下巴底下的身子 + 头/耳朵的外描边
  ell(hx, hy + 21, rx + 4.2, 15, INK);
  ell(hx, hy, rx + 1.7, ry + 1.7, INK);
  for (const s of [1, -1]){
    tri(grow(earPts(s), 1.7), INK);
  }
  for (const s of [1, -1]){
    tri(grow([[hx + s * 28, hy + 7], [hx + s * 22, hy + 12], [hx + s * 25, hy + 3]], 1.7), INK);
  }

  // 身子（大部分被盖沿挡住）
  ell(hx, hy + 21, rx + 2.6, 13.4, COL.catShade);

  // 耳朵
  const ear = (s) => {
    const P = earPts(s);
    tri(P, COL.cat);
    const cx = (P[0][0] + P[1][0] + P[2][0]) / 3;
    const cy = (P[0][1] + P[1][1] + P[2][1]) / 3;
    tri(P.map(([qx, qy]) => [cx + (qx - cx) * 0.6, cy + (qy - cy) * 0.6]), COL.catPink);
    g.globalAlpha = 0.22;
    line(P[0][0] - s * 2, P[0][1] + 3, cx, cy, '#8f7a76', 2);
    g.globalAlpha = 1;
  };
  ear(1);
  ear(-1);

  // 头：左上受光
  const catGrad = g.createRadialGradient(hx - 10, hy - 10, 3, hx + 2, hy + 5, rx + 13);
  catGrad.addColorStop(0, '#f8f4ea');
  catGrad.addColorStop(0.55, COL.cat);
  catGrad.addColorStop(1, '#bfb3a4');
  ell(hx, hy, rx, ry, catGrad);
  g.globalAlpha = 0.28; ell(hx + 5, hy + 13, rx - 7, 7, COL.catShade); g.globalAlpha = 1;
  g.globalAlpha = 0.20; ell(hx - 10, hy - 10, 13, 8, '#ffffff'); g.globalAlpha = 1;

  // 脸颊绒毛
  tri([[hx - 28, hy + 7], [hx - 22, hy + 12], [hx - 25, hy + 3]], COL.cat);
  tri([[hx + 28, hy + 7], [hx + 22, hy + 12], [hx + 25, hy + 3]], COL.cat);

  // 眼
  if (ex.squint){
    g.strokeStyle = COL.catLo; g.lineWidth = 2.6;
    g.beginPath(); g.arc(hx - 11, hy + 1, 6, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
    g.beginPath(); g.arc(hx + 11, hy + 1, 6, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
  } else {
    g.globalAlpha = 0.16;
    ell(hx - 11, hy - 2, 8, 7, '#a99a86');
    ell(hx + 11, hy - 2, 8, 7, '#a99a86');
    g.globalAlpha = 1;
    ell(hx - 11, hy - 2, 6, 5, '#3b5a63');
    ell(hx + 11, hy - 2, 6, 5, '#3b5a63');
    px(hx - 11, hy - 4, 2, 5, '#20262b');
    px(hx + 9, hy - 4, 2, 5, '#20262b');
    px(hx - 13, hy - 5, 2, 2, '#f4f7f7');
    px(hx + 9, hy - 5, 2, 2, '#f4f7f7');
  }

  // 鼻子 / 嘴
  g.fillStyle = '#cf8d84';
  g.beginPath();
  g.moveTo(hx - 3.5, hy + 7); g.lineTo(hx + 3.5, hy + 7); g.lineTo(hx, hy + 10);
  g.closePath(); g.fill();
  if (ex.mouth){
    ell(hx, hy + 15, 5, 4, '#382a2c');
    ell(hx, hy + 16.5, 3.4, 2.4, '#cf8d84');
    px(hx - 4, hy + 12, 3, 2, '#f4efe4');
    px(hx + 1, hy + 12, 3, 2, '#f4efe4');
  } else {
    g.strokeStyle = '#6a5a58'; g.lineWidth = 1.4;
    g.beginPath(); g.arc(hx - 3.4, hy + 11, 3.4, Math.PI * 0.05, Math.PI * 0.9); g.stroke();
    g.beginPath(); g.arc(hx + 3.4, hy + 11, 3.4, Math.PI * 0.1, Math.PI * 0.95); g.stroke();
  }

  // 胡须
  g.globalAlpha = 0.30; g.strokeStyle = '#f6f2ea'; g.lineWidth = 1;
  for (const s of [-1, 1]){
    for (let i = 0; i < 3; i++){
      g.beginPath();
      g.moveTo(hx + s * 17, hy + 7 + i * 4);
      g.lineTo(hx + s * (36 + i * 3), hy + 4 + i * 6);
      g.stroke();
    }
  }
  g.globalAlpha = 1;

  // 项圈
  px(hx - 18, hy + 18, 36, 4, '#7a2f2f');
  px(hx - 18, hy + 18, 36, 1, '#a8504a');
  ell(hx, hy + 21, 3.4, 3.4, '#c9a45a');
}

function drawBagBody(now){
  const { dx, dy } = bagJolt();
  const x = BAG.x + dx, y = BAG.y + dy;
  const w = BAG.w, h = BAG.h;

  g.globalAlpha = 0.42;
  ell(x + w / 2, y + h + 8, w * 0.44, 12, '#04060a');
  g.globalAlpha = 1;

  // 包口的深处
  rrect(x + 36, y - 24, w - 72, 38, 11, COL.bagDeep);

  // 包身
  rrect(x - 1.8, y - 1.8, w + 3.6, h + 3.6, 25.8, '#3a2c22');
  rrect(x, y, w, h, 24,
        lg(0, y, 0, y + h, [[0, COL.bagHi], [0.35, COL.bag], [1, COL.bagDeep]]));
  g.globalAlpha = 0.32;
  rrect(x + 8, y + 9, 17, h - 24, 8, COL.bagLo);
  rrect(x + w - 25, y + 9, 17, h - 24, 8, COL.bagLo);
  g.globalAlpha = 1;

  // 顶部高光 + 车灯反光
  line(x + 16, y + 2, x + w - 16, y + 2, 'rgba(190,160,118,.55)', 3);
  line(x + 22, y + 7, x + w - 22, y + 7, 'rgba(90,72,54,.35)', 2);

  // 明线
  dashLine(x + 10, y + h - 9, x + w - 10, y + h - 9, 'rgba(170,144,106,.40)', 1.5, 6, 5);
  dashLine(x + 10, y + 24, x + 10, y + h - 12, 'rgba(170,144,106,.30)', 1.5, 6, 5);
  dashLine(x + w - 10, y + 24, x + w - 10, y + h - 12, 'rgba(170,144,106,.30)', 1.5, 6, 5);

  // 前袋
  rrect(x + 32, y + 46, 84, 38, 10,
        lg(0, y + 46, 0, y + 84, [[0, COL.bag], [1, COL.bagLo]]));
  rrect(x + 32, y + 40, 84, 14, 7, COL.bagHi);
  g.globalAlpha = 0.35; line(x + 38, y + 46, x + 112, y + 46, '#241a12', 2); g.globalAlpha = 1;
  ell(x + 74, y + 52, 6, 5, '#2a2018');
  ell(x + 74, y + 51, 3, 2, '#8a7459');
  dashLine(x + 40, y + 56, x + 110, y + 56, 'rgba(170,144,106,.30)', 1, 5, 4);

  // 侧边提环
  g.strokeStyle = COL.bagLo; g.lineWidth = 8;
  g.beginPath(); g.arc(x + 26, y + 18, 13, Math.PI * 0.9, Math.PI * 1.9); g.stroke();
  g.beginPath(); g.arc(x + w - 26, y + 18, 13, Math.PI * 0.1, Math.PI * 1.1); g.stroke();
  g.strokeStyle = 'rgba(170,144,106,.40)'; g.lineWidth = 2;
  g.beginPath(); g.arc(x + 26, y + 15, 13, Math.PI * 1.0, Math.PI * 1.8); g.stroke();

  // 行李牌
  rrect(x + w - 17, y + 56, 15, 24, 4, '#c7b28a');
  px(x + w - 13, y + 60, 8, 8, 'rgba(60,46,32,.55)');
  line(x + w - 15, y + 67, x + w - 6, y + 74, '#6a5740', 1);

  // 窗光打在包的右缘
  g.globalAlpha = 0.36;
  line(x + w - 3, y + 28, x + w - 3, y + h - 14, 'rgba(255,196,140,.60)', 3);
  line(x + w - 6, y + 34, x + w - 6, y + h - 20, 'rgba(255,196,140,.25)', 2);
  g.globalAlpha = 1;

  // 磨损
  g.globalAlpha = 0.26;
  line(x + 14, y + h - 20, x + 6, y + h - 10, '#9a8162', 3);
  line(x + w - 15, y + h - 24, x + w - 7, y + h - 12, '#9a8162', 3);
  g.globalAlpha = 1;
}

function drawLid(now){
  const { dx, dy } = bagJolt();
  const x = BAG.x + dx, y = BAG.y + dy;

  // 折下来的盖沿
  rrect(x + 6.2, y - 14.8, BAG.w - 12.4, 33.6, 15.8, '#3a2c22');
  rrect(x + 8, y - 13, BAG.w - 16, 32, 14,
        lg(0, y - 13, 0, y + 19, [[0, '#77614a'], [0.45, COL.bagHi], [1, COL.bagLo]]));
  px(x + 16, y - 10, BAG.w - 32, 2, 'rgba(190,160,118,.55)');
  px(x + 16, y - 6, BAG.w - 32, 1, 'rgba(60,46,34,.42)');
  dashLine(x + 16, y + 11, x + BAG.w - 16, y + 11, 'rgba(180,152,110,.35)', 1.2, 5, 4);

  // 拉链
  for (let i = 0; i < BAG.w - 40; i += 9){
    px(x + 18 + i, y + 5, 5, 2, 'rgba(160,138,104,.55)');
  }
  px(x + BAG.w - 40, y + 3, 7, 10, COL.bagDeep);
  px(x + BAG.w - 38, y + 5, 3, 6, '#a08a68');

  // 猫爪扒在盖沿上
  const paw = (pxx, pyy) => {
    g.globalAlpha = 0.35; ell(pxx + 1, pyy + 3, 8, 3.6, '#1a120c'); g.globalAlpha = 1;
    ell(pxx, pyy, 7, 5.4, '#3a2c22');                 // 描边
    ell(pxx, pyy, 5.6, 4.2, '#ece5d8');
    g.globalAlpha = 0.26; ell(pxx, pyy + 2.2, 4.6, 1.9, COL.catShade); g.globalAlpha = 1;
    for (let i = -1; i <= 1; i++){
      ell(pxx + i * 2.4, pyy - 1.2, 1.5, 1.4, '#f6f0e4');
      px(pxx + i * 2.4 - 1, pyy - 2.4, 1, 1, '#c9bfae');
    }
    px(pxx - 3.4, pyy - 3.4, 2, 1, '#fbf8f0');
  };
  paw(x + 58, y + 7);
  paw(x + 98, y + 7);
}

function drawHand(now){
  const hop = tapK * 5;
  const hx = lr(HAND_REST.x, HAND_PRESS.x, pressK);
  const hy = lr(HAND_REST.y, HAND_PRESS.y, pressK) - hop;
  const INK = '#171018';

  // 袖子从画面左下伸上来
  olimb(hx - 60, hy + 150, hx - 6, hy + 22, 42, COL.you, INK);
  olimb(hx - 56, hy + 140, hx - 8, hy + 28, 32, COL.youHi, INK);
  olimb(hx - 2, hy + 30, hx - 4, hy + 8, 32, COL.cuff, INK);
  line(hx + 4, hy + 20, hx + 6, hy + 6, 'rgba(255,255,255,.06)', 5);

  // 手背
  ell(hx, hy + 9, 18, 7, 'rgba(0,0,0,0.18)');
  oell(hx, hy, 17, 10, COL.skin);
  // 三根手指铺在盖子上
  for (let i = 0; i < 3; i++){
    olimb(hx + 5, hy + 6 - i * 4, hx + 21, hy + 4 - i * 4, 5, COL.skin);
  }
  // 拇指
  olimb(hx - 10, hy - 2, hx - 1, hy - 8, 7, COL.skinLo);
  // 手背接光
  ell(hx - 4, hy - 4, 8, 4, '#f0c8a2');
  px(hx + 8, hy - 2, 4, 2, 'rgba(255,255,255,.18)');
}

/* ============================================================
   渲染 · 光 / 效果 / HUD
   ============================================================ */

function drawLight(now){
  const sx = ST.back(SUN.u, 0).x;
  const sy = ST.back(0, SUN.h).y;

  const gr = g.createRadialGradient(sx, sy, 12, sx, sy, 720);
  gr.addColorStop(0, 'rgba(255,216,158,.19)');
  gr.addColorStop(0.42, 'rgba(255,176,108,.085)');
  gr.addColorStop(1, 'rgba(255,150,80,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);

  // 地板上的一道光楔
  g.globalAlpha = 0.075;
  poly([[361, 184], [804, 184], [1100, 690], [200, 690]], '#ffd9a0');
  g.globalAlpha = 1;

  // 窗棂切出来的几道光柱：用横向渐变把两侧擦软，别画成硬边梯形
  const beam = (pts, alpha) => {
    const xs = pts.map(p => p[0]);
    const lg = g.createLinearGradient(Math.min(...xs), 0, Math.max(...xs), 0);
    lg.addColorStop(0, 'rgba(255,216,160,0)');
    lg.addColorStop(0.42, 'rgba(255,216,160,' + alpha + ')');
    lg.addColorStop(0.58, 'rgba(255,216,160,' + alpha + ')');
    lg.addColorStop(1, 'rgba(255,216,160,0)');
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath(); g.fill();
  };
  beam([[424, 196], [462, 196], [300, 690], [206, 690]], 0.07);
  beam([[600, 196], [640, 196], [610, 690], [498, 690]], 0.085);
  beam([[822, 196], [868, 196], [1090, 690], [966, 690]], 0.075);

  // 乐队脚下的一圈暖反光
  g.globalAlpha = 0.07;
  ell(700, 420, 250, 90, '#ffc88a');
  g.globalAlpha = 1;

  // 光里的浮尘
  for (let i = 0; i < 34; i++){
    const x = 340 + ((i * 71 + now * 11 + Math.sin(now * 0.5 + i) * 20) % 470);
    const y = 24 + ((i * 53 + now * 6 + Math.sin(now * 0.8 + i * 2) * 14) % 330);
    g.globalAlpha = 0.06 + (i % 4) * 0.030;
    px(x, y, i % 5 === 0 ? 2 : 1, 1, '#ffe2b0');
  }
  g.globalAlpha = 1;

  // 暗角：四角压下去，中间留给夕陽
  const vg = g.createRadialGradient(520, 280, 230, 520, 280, 720);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.62, 'rgba(9,6,16,.14)');
  vg.addColorStop(1, 'rgba(8,5,16,.50)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
}

function drawEffects(now){
  for (const e of effects){
    const k = (now - e.born) / 0.55;
    if (k > 1 || k < 0) continue;
    g.globalAlpha = (1 - k) * 0.85;
    if (e.kind === 'notice'){
      g.strokeStyle = COL.bad;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(e.x, e.y, 14 + k * 46, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}

/* 四拍条：现在这一拍从左往右灌满。
   教学难度才额外标出「下一拍要做什么」（琥珀格 + 点/按/松）；
   正式难度只留拍子本身。 */
function drawBeatStrip(beat){
  const n = 4, cw = 22, ch = 16, gap = 6;
  const x0 = 756, y = 508;
  const w = n * cw + (n - 1) * gap + 24;
  px(x0 - 12, y - 28, w, ch + 40, 'rgba(0,0,0,0.42)');

  const base = Math.floor(beat);
  const frac = Math.max(0, Math.min(1, beat - base));

  for (let i = 0; i < n; i++){
    const x = x0 + i * (cw + gap);
    px(x, y, cw, ch, '#3b3549');
    if (i === 0) px(x, y, Math.max(1, Math.round(cw * frac)), ch, '#e8e2d6');
  }

  if (JUDGE.diff !== 'tutorial') return;

  let next = null;
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (t.beat - beat > 0.02){ next = t; break; }
  }
  if (next && next.beat - beat <= 1.04){
    const slot = Math.floor(next.beat) - base;
    if (slot >= 0 && slot < n){
      const sx = x0 + slot * (cw + gap);
      g.globalAlpha = 0.72 + 0.28 * Math.abs(Math.cos(frac * Math.PI));
      px(sx - 3, y - 3, cw + 6, ch + 6, '#e0c07f');
      g.globalAlpha = 1;

      // 格子里直接写要做什么：点一下 / 按住 / 松手
      const glyph = next.kind === 'tap' ? '点' : next.kind === 'hold' ? '按' : '松';
      g.fillStyle = '#231c1e';
      g.font = 'bold 12px "Microsoft YaHei", "PingFang SC", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(glyph, sx + cw / 2, y + ch / 2 + 0.5);

      // slot 1 以上才是「下一拍」；slot 0 是这一拍，不该再等
      if (slot >= 1){
        g.fillStyle = '#e0c07f';
        g.font = 'bold 10px "Microsoft YaHei", "PingFang SC", sans-serif';
        g.fillText('下一拍', sx + cw / 2, y - 12);
      }
    }
  }
}

function drawFlash(now){
  if (!flashColor || now > flashUntil) return;
  const a = clamp((flashUntil - now) / 0.25, 0, 1) * 0.15;
  g.globalAlpha = a;
  px(0, 0, W, H, flashColor);
  g.globalAlpha = 1;
}

/* ============================================================
   渲染 · 总装
   ============================================================ */

function drawScene(now, beat){
  const gs = gesture(beat);

  drawRoom(now, beat);
  drawAmps();
  drawMusicStand();
  drawBassist(beat, gs);
  drawGuitarist(beat, gs);
  drawDrummerBody(beat);
  drawKit(beat);
  drawDrummerArms(beat, gs);
  drawMic();

  drawBagBody(now);
  drawCat(beat);
  drawLid(now);
  drawHand(now);

  drawEffects(now);
  drawLight(now);
  drawBeatStrip(beat);
  drawFlash(now);
}
/* ============================================================
   每帧更新
   ============================================================ */

function update(beat){
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (beat > t.beat + HIT_SEC() / BEAT) miss(t);
  }

  effects = effects.filter(e => nowSec() - e.born < 0.6);
  updateHUD(beat);
}

function nextTarget(beat){
  for (const t of TARGETS){
    if (!t.hit && !t.done && t.beat >= beat - 0.001) return t;
  }
  return null;
}

const KIND_NAME = { tap: 'カッ', hold: 'ジャ', release: 'ペタ', fake: 'チュン' };

/* ---------- 预告卡 ----------
   声音是给耳朵的，这一张是给眼睛的：提示音一响就写清楚
   「下一拍做什么」，并且用一根条把这一拍走完，防止误以为要马上按。 */
const CUE_TAG  = { stick: '鼓棒互击', strum: '吉他扫弦', damp: '手掌闷弦', tuning: '有人在调弦' };
const CUE_MAIN = {
  tap: '下一拍 · 拍一下', hold: '下一拍 · 按住',
  release: '下一拍 · 松手', fake: '下一拍 · 别动',
};
const CUE_HINT = {
  tap: '空格，只按一下',
  hold: '按住不放，听到「闷弦」再松',
  release: '放开空格',
  fake: '假动作：什么都不要按',
};
const CUE_FLASH = { tap: '拍！', hold: '按住！', release: '松手！', fake: '别动 ✓' };

let cueShown = '';

function showCue(style, tag, act, hint, fill){
  const cls = style ? 'show ' + style : 'show';
  if (cueShown !== cls){ cueEl.className = cls; cueShown = cls; }
  cueTagEl.textContent = tag;
  cueActEl.textContent = act;
  cueHintEl.textContent = hint;
  cueFillEl.style.width = clamp(fill || 0, 0, 1) * 100 + '%';
}

function hideCue(){
  if (cueShown){ cueEl.className = ''; cueShown = ''; }
}

function updateCueCard(beat){
  /* 这张卡是教学框：只在「教学」难度出现，正式难度收起来。
     正式难度听声音、看四拍条就够了。 */
  if (state !== 'play' || JUDGE.diff !== 'tutorial'){ hideCue(); return; }
  const cues = CHART_BAND.cues;

  /* 动作拍刚过：短促地确认一下（「拍！」而不是又一条「下一拍」） */
  for (const c of cues){
    if (beat >= c.at && beat < c.at + 0.3){
      showCue(c.cell, CUE_TAG[c.kind], CUE_FLASH[c.cell], '', 0);
      return;
    }
  }

  /* 提示音这一拍：把这一拍走完就正好是动作 */
  for (const c of cues){
    if (beat >= c.cue && beat < c.at){
      showCue(c.cell, CUE_TAG[c.kind], CUE_MAIN[c.cell], CUE_HINT[c.cell],
              (beat - c.cue) / (c.at - c.cue));
      return;
    }
  }

  /* 长按中：别松，等松手那一声 */
  for (const s of SPANS){
    const d = BY_BEAT.get(s.from);
    if (d && d.hit && beat >= s.from && beat < s.to){
      showCue('hold', '按住中', '别松开',
              '离松手还有 ' + Math.max(0, s.to - beat).toFixed(1) + ' 拍',
              (beat - s.from) / (s.to - s.from));
      return;
    }
  }

  /* 前奏（第 0–1 小节）：先听，不用按 */
  if (beat < 8){
    showCue('', '前奏', '先听乐手的声音', '听到提示音，空一整拍再动手', 0);
    return;
  }

  hideCue();
}

function updateHUD(beat){
  const sec = CHART_BAND.sectionAtBeat(beat);
  const playing = state === 'play' || state === 'result' || state === 'pause';

  secEl.textContent = playing ? (sec.label || '前奏') : '';
  secEl.classList.remove('danger');

  comboEl.textContent = combo > 1 ? combo : '';
  messEl.textContent = playing ? hits + ' / ' + TARGETS.length : '';
  barEl.style.width = clamp(beat / TOTAL, 0, 1) * 100 + '%';
  beatEl.textContent = '';
  updateCueCard(beat);

  if (DEBUG){
    const t = nextTarget(beat);
    secEl.textContent =
      'b ' + beat.toFixed(2) + ' · ' +
      (t ? KIND_NAME[t.kind] + '@' + t.beat : '-') +
      (keyDown ? ' · 压' : ' · 放') +
      ' · 空按 ' + whiffs;
  }
}

/* ============================================================
   渲染：每帧把手压下去的程度算出来，再整屏画一遍
   ============================================================ */

function render(now, beat){
  const live = state === 'play' && FREEZE == null;
  const want = live ? (keyDown ? 1 : 0) : (POSE === 'press' ? 1 : 0);

  if (live) pressK += (want - pressK) * 0.35;
  else pressK = want;

  tapK = lastKind === 'tap' ? Math.max(0, 1 - (nowSec() - lastAt) / 0.3) : 0;

  drawScene(now, beat);
  if (window.NEKO_FILM) NEKO_FILM(g);
}

/* ============================================================
   主循环
   ============================================================ */

let pressedOnce = false, releasedOnce = false;

function bot(beat){
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (beat >= t.beat - 0.02){
      keyDown = (t.kind !== 'release');
      hit(t, 0);
      if (t.kind === 'tap') keyDown = false;      // 点完就松
    }
  }
}

function loop(ts){
  requestAnimationFrame(loop);
  const now = ts / 1000;

  if (FREEZE != null){
    if (state !== 'play') start();
    if (state === 'play'){
      updateHUD(FREEZE);
      render(now, FREEZE);
    }
    return;
  }

  if (state === 'play'){
    const beat = songBeat();

    if (PRESS_AT != null && !pressedOnce && beat >= PRESS_AT){
      pressedOnce = true; onDown();
    }
    if (RELEASE_AT != null && !releasedOnce && beat >= RELEASE_AT){
      releasedOnce = true; onUp();
    }

    schedule();
    if (BOT) bot(beat);
    update(beat);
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
    else if (e.code === 'Space') { e.preventDefault(); window.__soundsDemo(); }
    return;
  }

  if (e.code === 'Space' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD'){
    e.preventDefault();
    if (state === 'play') onDown();
    else if (state === 'menu') start();
  }
});

addEventListener('keyup', e => {
  if (e.code === 'Space' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD'){
    if (state === 'play') onUp();
  }
});

canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (state === 'play') onDown();
});
addEventListener('pointerup', () => {
  if (state === 'play') onUp();
});

/* Esc 暂停 / 失焦保护：时钟按暂停的那一拍钉回去（见 js/pause.js） */
PAUSE.attach({
  overlay,
  canPause: () => state === 'play' && FREEZE == null,
  getBeat: () => songBeat(),
  onPause: () => { state = 'pause'; keyDown = false; hideCue(); },
  onResume: (beat) => {
    state = 'play';
    const nowA = (!NO_AUDIO && Snd.isReady()) ? Snd.now() : 0;
    startAudioT = nowA - beat * BEAT;
    startPerfT  = nowSec() - beat * BEAT;
  },
  onRetry: () => start(),
});

document.getElementById('btn').onclick = start;
document.getElementById('cal').onclick = () => CALIB.open();
document.getElementById('cal').textContent = CALIB.label();
DIFF.mount(document.getElementById('diffslot'), BEST_KEY, HARD_NOTE);

/* 菜单背景、?seek= 预览和无头测试都直接读谱面，进主循环前先把当前谱铺好 */
buildLane();

if (AUTO || BOT || FREEZE != null || PRESS_AT != null){
  setTimeout(() => { if (state === 'menu') start(); }, 60);
}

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
    ['1', '鼓棒',  'カッカッ', 'stick',  '下一拍拍一下包'],
    ['2', '扫弦',  'ジャッ',  'strumCue', '预告：下一拍按住（落点是低的大和弦）'],
    ['3', '闷弦',  'ペタン',   'damp',   '下一拍松手'],
    ['4', '调弦',  'チュン',   'tuning', '假动作：下一拍别动'],
    ['5', '划弦',  'スカッ',   'scrape', '假动作的落点，别按'],
  ];

  overlay.innerHTML = `
    <h1>听音</h1>
    <p class="sub">四个提示音 + 假动作的落点</p>
    <div class="how">
      ${rows.map(r => `<div><i>${r[0]} ${r[1]} ${r[2]}</i><span>${r[4]}</span></div>`).join('')}
    </div>
    <button id="demo">连起来听一遍</button>
    <button class="ghost" onclick="location.href='band.html'">回到关卡</button>
    <p class="key">按 1 2 3 4 5 单听 · 空格 连听</p>
    <p class="note">听到提示音 → 空一整拍 → 再动手。连听时底鼓就是拍子：
    鼓棒响后空一拍才拍包；扫弦后空一拍按住；闷弦后空一拍松手。</p>
  `;
  overlay.style.display = '';
  overlay.classList.add('show');

  const play = i => {
    ensure();
    const t0 = Snd.now() + 0.02;
    Snd[rows[i][2]](t0);
  };

  // 八拍底鼓，然后：点 → 按住 → 松开 → 假动作
  const demo = () => {
    ensure();
    const t0 = Snd.now() + 0.15;
    const B = BEAT;
    const CUE_BEATS = [2, 4, 6, 8];      // 和关卡里一样：提示音那一拍踩镲让开
    for (let k = 0; k <= 12; k++){
      Snd.kick(t0 + k * B, k % 4 === 0 ? 0.30 : 0.16);
      Snd.hat(t0 + k * B, CUE_BEATS.includes(k) ? 0.16 : 0.45);
      Snd.hat(t0 + k * B + B / 2, 0.30);
    }
    Snd.stick(t0 + 2 * B);           // 预告：点
    Snd.snare(t0 + 3 * B, 0.86);     // ── 第 3 拍拍包
    Snd.strumCue(t0 + 4 * B, 1.0);   // 预告：按住（短促上扫）
    Snd.strum(t0 + 5 * B, 1.70);     // ── 第 5 拍按住
    Snd.damp(t0 + 6 * B, 0.92);      // 预告：松开
    Snd.damp(t0 + 7 * B, 1.10);      // ── 第 7 拍松手
    Snd.tuning(t0 + 8 * B, 0.95);    // 预告：假
    Snd.scrape(t0 + 9 * B, 1.00);    // ── 第 9 拍只是闷弦
  };

  document.getElementById('demo').onclick = demo;
  window.__soundsPlay = play;
  window.__soundsDemo = demo;
}

if (QP.get('sounds') === '1'){
  render(performance.now() / 1000, 0);
  soundTest();
} else if (QP.get('selftest') === '1'){
  /* 无头验收：按顺序把每个判定点都打一遍 */
  for (const t of TARGETS){
    keyDown = (t.kind !== 'release');
    hit(t, 0);
    if (t.kind === 'tap') keyDown = false;
  }
  const s = result();
  document.title = 'SELFTEST hits=' + s.hits + ' missed=' + s.miss +
    ' combo=' + bestCombo + ' acc=' + Math.round(s.acc * 100) +
    ' rank=' + s.rank + ' targets=' + s.total +
    ' taps=' + tapHits + ' holds=' + holdHits + ' releases=' + releaseHits +
    ' perfect=' + s.perfect + ' extra=' + s.extra;
} else {
  requestAnimationFrame(loop);
}

})();
