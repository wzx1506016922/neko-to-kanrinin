/* ============================================================
   カンニング —— 第三关（学校 · 考试）· v4

   你不是「按下去抄」，你是**一直在抄**，按下去是为了**停**。

   所有提示音提前整整一拍：听到声音，数一拍，再动手。

     ガタ  老师转身      → 下一拍按住，按到 ペラ（长按）
     ペラ  她转回去      → 下一拍松开
     コン  同桌抬头      → 下一拍点一下（单拍，不判松开）

   单拍和长按是两种手感，不是同一个动作等不同时间。

   判定点 = 每一次该按 / 该松。错了只扣分，不会当场结束；
   打完看总分，合格 / 不合格写在结局里。

   笔声就是你自己的状态：手压着 = 没声音，松开 = 沙沙响。
   所以打对打错，闭着眼睛也听得见。
   ============================================================ */
(() => {
'use strict';

/* ---------- 画布 ---------- */
const canvas = document.getElementById('c');
const mainG = canvas.getContext('2d');
mainG.imageSmoothingEnabled = false;
let g = mainG;
let handBuf = null, handLine = null;   // 手部描边用的离屏缓冲（第一次画手时建）

const W = 960, H = 540;
const BAR = 4;

/* ---------- 参数 ---------- */
const QP = new URLSearchParams(location.search);
const MICRO    = QP.get('micro') !== '0';   // ?micro=0 关掉精灵表的待机微动
const NO_AUDIO  = QP.get('noaudio') === '1';
const BOT       = QP.get('bot') === '1';
const AUTO      = QP.get('auto') === '1';
const DEBUG     = QP.get('debug') === '1';
const FREEZE    = QP.has('freeze') ? parseFloat(QP.get('freeze')) : null;
const PRESS_AT  = QP.has('pressat') ? parseFloat(QP.get('pressat')) : null;
const RELEASE_AT= QP.has('releaseat') ? parseFloat(QP.get('releaseat')) : null;
const SEEK_BAR  = Math.max(0, Math.min(CHART_EXAM.totalBars,
                    parseInt(QP.get('seek') || '0', 10) || 0));

const BEAT  = CHART_EXAM.BEAT;
const TOTAL = CHART_EXAM.totalBeats;
const HIT_SEC = () => JUDGE.window;    // 随难度变（菜单里能换），所以每次现取

/* ---------- 配色 ---------- */
const COL = {
  void:'#07070c',
  wall:'#34363f', wallLow:'#2b2d36', wallPanel:'#3b3d47',
  side:'#262a35', floor:'#23252c', floorSeamA:'#1a1c23', floorSeamB:'#282a32',
  base:'#1c1e25',
  glass:'#6b7793', glassLit:'#ad895f', glow:'#f0c48a',
  frame:'#6f5c44', frameHi:'#8d7756',
  board:'#2c463b', boardTop:'#3c5c4d',
  chalk:'#dbe5d6', chalkDim:'#a9b8a6', chalkFaint:'rgba(219,229,214,.30)',
  trouser:'#3b4052', teacher:'#565d72', teacherHi:'#68708a', teacherLight:'#7b8398',
  skin:'#e2b68f', skinShade:'#cb9a74', hair:'#2a2730', hairHi:'#413c49',
  ink:'#20202a',
  deskTop:'#8a745a', deskFace:'#544536', deskEdge:'#a68e6d', deskGrain:'#7d6950',
  paper:'#f3ecda', paperShade:'#ddd2ba', paperLine:'#cdc2ab', penMark:'#3a3a4c',
  sheet:'#eadcba', sheetLine:'#96876a', sheetInk:'#5d5340',
  mate:'#574a6b', mateHi:'#6a5b83', mateHair:'#2e2735', mateHairHi:'#453a50',
  you:'#232c3d', youHi:'#2b3346', cuff:'#39425a',
  ok:'#8fe0cf', bad:'#e0777f',
};

/* ---------- 版面：贴身第一人称，视线落在自己的卷子上 ----------
   镜头压到自己桌前：后墙只剩头顶一条，桌子占满画面下半，
   老师站在画面上沿（只到胸口，转身时脸才进来），同桌在右边缘只剩侧脸。
   和家（俯视切口盒子）、超市（横版侧视）拉开成三根不同的镜头轴。 */
const ROOM = { bl: 78, br: 882, bt: -36, bb: 174, fl: -138, fr: 1098, fb: 642, wh: 210 };
const ST = makeStage(ROOM, () => g);

const BOARD = { x: 96, y: -44, w: 624, h: 216 };            // 后墙上的黑板，上半截出画
const TEACH_UV = { u: 0.52, v: 0.20 };                      // 老师站的位置
const TEACH_H  = 214;                                       // 老师身高（漏拍红圈定位用）

/* 两张前台课桌。v1 故意超过 1，桌子前沿出画，卷子才能铺满下半屏。 */
const MY_DESK   = { u0: -0.02, u1: 0.74, v0: 0.36, v1: 1.55, h: 120 };
const MATE_DESK = { u0: 0.80, u1: 1.14, v0: 0.44, v1: 1.55, h: 114 };
const MY_PAPER  = { u0: 0.10, u1: 0.72, v0: 0.46, v1: 1.02, h: 123 };
const SHEET     = { u0: 0.10, u1: 0.34, v0: 0.70, v1: 1.00, h: 124.2 };  // 小抄：压在卷子左下
const MATE_PAPER= { u0: 0.84, u1: 1.12, v0: 0.52, v1: 0.98, h: 117 };
const MATE_UV   = { u: 0.86, v: 0.38 };                     // 同桌坐得比你靠右一点

/* ---------- 运行时 ---------- */
let state = 'menu';            // menu | play | result | sounds
let nextBeat = 0;
let startAudioT = 0, startPerfT = 0;
let penNextT = 0;

let keyDown = false;           // 手压着 = 停笔
let stopK = 0;                 // 手放开 / 压住的动画 0..1

let hits = 0, missed = 0, combo = 0, bestCombo = 0, whiffs = 0;
let downHits = 0, tapHits = 0, upHits = 0;
let skipped = 0;               // ?seek= 跳过的判定点，不算进分母

let penAt = -9;                // 落笔动画
let penSu = 0.30;              // 手现在停在卷面的哪一栏（0..1，纸面参数坐标）
let effects = [];
let flashColor = null, flashUntil = 0;

const marks = [];              // 卷子上已经抄到的答案

/* 每一个「松开」都绑定到同一次按住的那个「按下」：
   没按下去过就直接松，不算命中（否则可以在不按的情况下白捡一半判定点）。
   这两张谱的配对都不同，所以跟着本局用的谱一起重建。 */
let PAIR_OF = new Map();
let TARGETS = [];
let BY_BEAT = new Map();

function buildLane(){
  CHART_EXAM.use(JUDGE.chartName);
  PAIR_OF = new Map();
  for (const s of CHART_EXAM.holdSpans) PAIR_OF.set(s.to, s.from);
  TARGETS = CHART_EXAM.targets.map((e, i) => ({
    beat: e.beat, kind: e.kind, who: e.who, src: e,
    pairBeat: PAIR_OF.get(e.beat),
    hit: false, done: false, i,
  }));
  BY_BEAT = new Map();
  for (const t of TARGETS) BY_BEAT.set(t.beat, t);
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
/* 上宽下窄的一片布：一行 2px 地收，边缘才是软的 */
function taper(cx, y0, y1, w0, w1, c){
  const h = y1 - y0;
  for (let i = 0; i < h; i += 2){
    const w = Math.round(w0 + (w1 - w0) * (i / h));
    px(cx - w / 2, y0 + i, w, 2, c);
  }
}
/* 960 下 1px 的 Bresenham 太细，胳膊和粉笔线用带子填，两端再收个圆头 */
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
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nowSec = () => performance.now() / 1000;

/* ============================================================
   音频调度
   ============================================================ */

const ROOTS = [110.00, 87.31, 110.00, 82.41];   // Am · F · Am · E

function schedule(){
  if (!Snd.isReady() || NO_AUDIO) return;
  const horizon = Snd.now() + 0.22;
  while (startAudioT + nextBeat * BEAT < horizon){
    scheduleBeat(nextBeat, startAudioT + nextBeat * BEAT);
    nextBeat++;
  }
}

function scheduleBeat(beat, at){
  const bar   = Math.floor(beat / BAR);
  const inBar = beat - bar * BAR;
  const sec   = CHART_EXAM.sectionAtBeat(beat);

  /* ---- 提示音：谱面里的动作拍往前挪一拍（LEAD），这里按提示拍发声 ---- */
  const cue = CHART_EXAM.cueMap.get(beat);
  if (cue){
    if (cue.cell === 'G')       Snd.knockLow(at, 1);
    else if (cue.cell === 'K')  Snd.knockHigh(at, 1);
    else                        Snd.flip(at, 1);
  }

  /* ---- 底鼓就是节拍器：一拍一下，不能停 ---- */
  Snd.kick(at, inBar === 0 ? 0.30 : 0.16);

  /* ---- 老师走下讲台：脚步压上来 ---- */
  if (sec.name === 'walk' && (inBar === 0 || inBar === 2)) Snd.thud(at, 0.42);

  /* ---- 低音铺底：两小节换一次 ---- */
  if (sec.name !== 'intro' && inBar === 0 && bar % 2 === 0){
    Snd.drone(at, ROOTS[bar % 4], BEAT * 8, 0.075);
  }
}

/** 你自己的笔声：八分音符一颗，手压着就不响 */
function penClock(){
  if (!Snd.isReady() || NO_AUDIO) return;
  const step = BEAT / 2;
  const horizon = Snd.now() + 0.12;
  if (penNextT < startAudioT) penNextT = startAudioT;
  while (penNextT < horizon){
    if (!keyDown) Snd.pen(penNextT, 1);
    penNextT += step;
  }
}

/* ============================================================
   时钟 / 输入 / 判定
   ============================================================ */

function songBeat(){
  if (!NO_AUDIO && Snd.isReady()) return (Snd.now() - startAudioT) / BEAT;
  return (performance.now() / 1000 - startPerfT) / BEAT;
}

/** 离这一拍最近的、还没判的某种判定点（在窗口内才返回） */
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
  const n = nearest(beat, ['down']);
  if (n) hit(n.t, n.d);
  else whiff();
}

function onUp(){
  if (state !== 'play') return;
  keyDown = false;
  const beat = songBeat();
  if (beat < -0.25) return;
  const n = nearest(beat, ['up']);
  if (n){
    /* 这一次按住真的按下去了吗？没按过就不算命中，那个判定点会自己变成漏掉 */
    const d = BY_BEAT.get(n.t.pairBeat);
    if (!d || d.hit) hit(n.t, n.d);
  }
  /* 松早了不额外罚一次：ペラ 那个判定点会自己变成漏掉 */
}

function hit(t, d){
  JUDGE.judge(d || 0);
  t.hit = true;
  hits++;
  combo++;
  bestCombo = Math.max(bestCombo, combo);
  if (t.kind === 'up'){ upHits++; penAt = nowSec(); addMark(t); }
  else {
    if (t.src.tap) tapHits++; else downHits++;
    if (!NO_AUDIO) Snd.press(Snd.now(), 1);
  }
}

function addMark(t){
  const cols = 5, rows = 4;
  const slot = marks.length % (cols * rows);
  const su = 0.20 + (slot % cols) * 0.15;
  const sv = 0.16 + Math.floor(slot / cols) * 0.21;
  marks.push({ su, sv, w: 0.05 + (t.i % 3) * 0.015, born: nowSec() });
  penSu = clamp(su + 0.07, 0.16, 0.50);
}

function whiff(){
  combo = 0;
  whiffs++;
  JUDGE.countExtra();
  if (!NO_AUDIO) Snd.swish(Snd.now());
  flash('bad', 0.10);
}

function miss(t){
  t.done = true;
  missed++;
  JUDGE.countMiss();
  combo = 0;
  flash('bad', 0.16);
  const m = ST.floor(MATE_UV.u, MATE_UV.v);
  const tch = ST.floor(TEACH_UV.u, TEACH_UV.v);
  const p = (t.who === 'mate')
    ? { x: m.x, y: m.y - 44 }
    : { x: tch.x, y: tch.y - TEACH_H - 4 };
  effects.push({ x: p.x, y: p.y, born: nowSec(), kind: 'notice' });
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
  downHits = tapHits = upHits = 0;
  skipped = 0;
  JUDGE.reset();
  keyDown = false;
  stopK = 0;
  penAt = -9;
  penSu = 0.30;
  effects = [];
  marks.length = 0;
  flashColor = null; flashUntil = 0;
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

  const lead = 0.5;
  const seekBeat = SEEK_BAR * 4;
  const nowA = (!NO_AUDIO && Snd.isReady()) ? Snd.now() : 0;

  startAudioT = nowA + lead - seekBeat * BEAT;
  startPerfT  = performance.now() / 1000 + lead - seekBeat * BEAT;
  nextBeat    = Math.floor(seekBeat);
  penNextT    = startAudioT + Math.ceil(seekBeat * 2) * (BEAT / 2);

  /* 从中间开始的时候，把已经过去的判定点直接标记掉 */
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

/* B 及以上才交得了卷 */
const PASS_RANKS = ['S', 'A', 'B'];

/* 最高评价（中转房间读取） */
const BEST_KEY = 'neko.best.exam';

/* 困难谱的「坏消息」：菜单 / 结算的难度条下面显示 */
const HARD_NOTE = '困难谱是另一张：按住 1～5 拍不等。ペラ 会和下一声 ガタ 压在同一拍——先松手，下一拍再压住。';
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
  const pass = PASS_RANKS.includes(s.rank);

  const stats = `
    <div class="stats">
      ${JUDGE.statsHTML(s)}
      <div><span>判定</span><b>${s.hits} / ${s.total}</b></div>
      <div><span>长按</span><b>${downHits} 次</b></div>
      <div><span>松开</span><b>${upHits} 次</b></div>
      <div><span>点按</span><b>${tapHits} 次</b></div>
      <div><span>最多连击</span><b>${bestCombo}</b></div>
    </div>`;

  if (pass){
    overlay.innerHTML = `
      <h1 class="rank rank-${s.rank}">${s.rank}</h1>
      <p class="sub">交卷 · 没被发现</p>
      ${stats}
      ${JUDGE.calibrateHTML(s)}
      ${DIFF.panelHTML(BEST_KEY, HARD_NOTE)}
      <button id="btn">再来一次</button>
      <button class="ghost" onclick="location.href='hub.html'">回到房间</button>
    `;
  } else {
    overlay.innerHTML = `
      <h1 class="caught">被发现了</h1>
      <p class="sub">卷子被抽走了 · ${s.rank}</p>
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
  if (window.COACH) COACH.hide();
  showResult();
}

/* ============================================================
   每帧更新
   ============================================================ */

function update(beat){
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (beat > t.beat + HIT_SEC() / BEAT) miss(t);
  }

  effects = effects.filter(e => nowSec() - e.born < 0.5);
  updateHUD(beat);
}

/* ---------- 教学卡（只在「教学」难度出现） ----------
   和 band 的预告卡同一条规矩：提示音一响就写清「下一拍做什么」，
   条走完正好是动作。正式难度整张卡不出现。 */
const COACH_TAG = {
  G: 'ガタ · 老师转身',
  K: 'コン · 同桌抬头',
  P: 'ペラ · 她转回去',
};
const COACH_ACT = {
  G: '下一拍 · 按住空格', K: '下一拍 · 点一下空格', P: '下一拍 · 松手',
};
const COACH_HINT = {
  G: '按住，等她转回去（ペラ）再松',
  K: '按一下就松，笔马上回来',
  P: '放开空格',
};
const COACH_FLASH = { G: '按住！', K: '点！', P: '松手！' };

function updateCoach(beat){
  if (!window.COACH || !COACH.isOn()){
    if (window.COACH) COACH.hide();
    return;
  }

  const cues = CHART_EXAM.cues;

  /* 长按中：别松，等 ペラ */
  for (const s of CHART_EXAM.holdSpans){
    const d = BY_BEAT.get(s.from);
    if (d && d.hit && beat >= s.from && beat < s.to){
      COACH.show('hold', 'カンニング中', '别松手',
        '等「ペラ」· 还有 ' + Math.max(0, s.to - beat).toFixed(1) + ' 拍',
        (beat - s.from) / Math.max(0.001, s.to - s.from));
      return;
    }
  }

  /* 动作拍刚过：打中了才短促确认，没打中就收起来等下一声 */
  for (const c of cues){
    if (beat >= c.at && beat < c.at + 0.3){
      const t = BY_BEAT.get(c.at);
      if (t && t.hit){
        COACH.show(c.cell === 'G' ? 'hold' : c.cell === 'P' ? 'release' : 'tap',
          COACH_TAG[c.cell], COACH_FLASH[c.cell], '', 0);
      } else {
        COACH.hide();
      }
      return;
    }
  }

  /* 提示音这一拍：把这一拍走完就正好是动作 */
  let c = null;
  for (const q of cues){
    if (q.cue <= beat) c = q;
    else break;
  }
  if (c && beat < c.at){
    COACH.show(c.cell === 'G' ? 'hold' : c.cell === 'P' ? 'release' : 'tap',
      COACH_TAG[c.cell], COACH_ACT[c.cell], COACH_HINT[c.cell],
      (beat - c.cue) / Math.max(0.001, c.at - c.cue));
    return;
  }

  /* 前奏：第一声之前先认识三种声音 */
  if (!c && cues.length && beat < cues[0].cue){
    COACH.show('', '前奏', '先听三种声音',
      'ガタ=按住 · コン=点一下 · ペラ=松手', 0);
    return;
  }

  COACH.hide();
}

function updateHUD(beat){
  const sec = CHART_EXAM.sectionAtBeat(beat);

  /* 教学谱的 mix 段是刻意留的喘气拍（谱里 10–13 小节全空），
     别把普通谱的段名「两种都来了」挂上去，看着像漏了一串动作。 */
  const quiet = CHART_EXAM.variant === 'tutorial' && sec.name === 'mix';
  secEl.textContent = quiet ? '喘口气' : sec.label;
  secEl.classList.toggle('danger', sec.name === 'walk');

  comboEl.textContent = combo > 1 ? combo : '';
  messEl.textContent = hits ? hits + ' / ' + TARGETS.length : '';
  barEl.style.width = clamp(beat / TOTAL, 0, 1) * 100 + '%';
  beatEl.textContent = '';
  updateCoach(beat);

  if (DEBUG){
    const t = nextTarget(beat);
    secEl.textContent =
      'b ' + beat.toFixed(2) + ' · ' +
      (t ? (t.src.cell === 'P' ? 'ペラ' : t.src.cell === 'K' ? 'コン' : 'ガタ') + '@' + t.beat : '-') +
      (keyDown ? ' · 停' : ' · 抄') +
      ' · 空按 ' + whiffs;
  }
}

function nextTarget(beat){
  for (const t of TARGETS){
    if (!t.hit && !t.done && t.beat >= beat - 0.001) return t;
  }
  return null;
}

/* ============================================================
   舞台状态
   ============================================================ */

/* 画面上的「抬头/转身」也提前一拍开始，和提示音同时起步：
   声音响 → 她正在转过来 → 下一拍转满，这时候手必须已经压住。
   视觉只是把音频那一拍「看得见」，不是新的信息。 */
function spanPhase(beat, who){
  const LEAD = CHART_EXAM.LEAD;
  for (const s of CHART_EXAM.holdSpans){
    if (s.who !== who) continue;
    if (beat >= s.from - LEAD && beat < s.to + 0.1){
      // 提示音响（from-1）→ 拍满时（from）转过来
      const a = clamp((beat - (s.from - LEAD)) / LEAD, 0, 1);
      // ペラ 响（to-1）→ 松开那一拍（to）已经转回去
      const b = clamp((beat - (s.to - LEAD)) / LEAD, 0, 1);
      return Math.min(a, 1 - b);
    }
  }
  return 0;
}

/** 老师转过身来的程度 0..1 */
function teacherTurn(beat){ return spanPhase(beat, 'teacher'); }

/** 同桌抬头看你的程度 0..1：提示音那一拍开始抬头，点完之后再盯一拍才低下去 */
function mateLook(beat){
  const LEAD = CHART_EXAM.LEAD;
  for (const t of CHART_EXAM.taps){
    if (beat >= t.beat - LEAD && beat < t.beat + 1.25){
      const a = clamp((beat - (t.beat - LEAD)) / LEAD, 0, 1);
      const b = clamp((t.beat + 1.25 - beat) / 0.45, 0, 1);
      return Math.min(a, b);
    }
  }
  return 0;
}

/* ============================================================
   渲染
   ============================================================ */

/* ---------- 卷面坐标：纸是梯形，字和格子都按 (su, sv) 摆 ---------- */
const PAPER_Q = ST.topQuad(MY_PAPER.u0, MY_PAPER.u1, MY_PAPER.v0, MY_PAPER.v1, MY_PAPER.h);
const SHEET_Q = ST.topQuad(SHEET.u0, SHEET.u1, SHEET.v0, SHEET.v1, SHEET.h);
const MATE_Q  = ST.topQuad(MATE_PAPER.u0, MATE_PAPER.u1, MATE_PAPER.v0, MATE_PAPER.v1, MATE_PAPER.h);

/** 四边形里的参数点：su 左→右、sv 上→下，都是 0..1。 */
function quadPt(q, su, sv){
  const tx = q[0][0] + (q[1][0] - q[0][0]) * su;
  const ty = q[0][1] + (q[1][1] - q[0][1]) * su;
  const bx = q[3][0] + (q[2][0] - q[3][0]) * su;
  const by = q[3][1] + (q[2][1] - q[3][1]) * su;
  return { x: tx + (bx - tx) * sv, y: ty + (by - ty) * sv };
}
const paperPt = (su, sv) => quadPt(PAPER_Q, su, sv);
const sheetPt = (su, sv) => quadPt(SHEET_Q, su, sv);
const matePt  = (su, sv) => quadPt(MATE_Q, su, sv);

/* ---------- 房间 ---------- */

const WIN = { s0: 0.02, s1: 0.54, h0: 0.28, h1: 0.96 };   // 右墙上的窗：下午的太阳从这儿进来

/* 右墙上的窗。侧墙被压得很扁，窗框 + 暖色玻璃 + 一道窗棂就够读出「外面是下午」。 */
function drawWindows(){
  const p = (s, h) => ST.side(1, s, h);

  const a = p(WIN.s0, WIN.h0), b = p(WIN.s1, WIN.h0);
  const c = p(WIN.s1, WIN.h1), d = p(WIN.s0, WIN.h1);
  ST.poly([[a.x, a.y], [b.x, b.y], [c.x, c.y], [d.x, d.y]], '#15171f');

  const ia = p(WIN.s0 + 0.016, WIN.h0 + 0.04), ib = p(WIN.s1 - 0.012, WIN.h0 + 0.04);
  const ic = p(WIN.s1 - 0.012, WIN.h1 - 0.03), id = p(WIN.s0 + 0.016, WIN.h1 - 0.03);
  ST.poly([[ia.x, ia.y], [ib.x, ib.y], [ic.x, ic.y], [id.x, id.y]], COL.glass);

  // 下半截被太阳晒暖，再压一道远处楼顶的剪影
  const fa = p(WIN.s0 + 0.016, 0.56), fb = p(WIN.s1 - 0.012, 0.56);
  ST.poly([[fa.x, fa.y], [fb.x, fb.y], [ic.x, ic.y], [id.x, id.y]], COL.glassLit);
  const ka = p(WIN.s0 + 0.016, 0.60), kb = p(WIN.s1 - 0.012, 0.60);
  const kc = p(WIN.s1 - 0.012, 0.73), kd = p(WIN.s0 + 0.016, 0.73);
  ST.poly([[ka.x, ka.y], [kb.x, kb.y], [kc.x, kc.y], [kd.x, kd.y]], 'rgba(112,80,58,.38)');

  // 窗棂：两根竖的、一根横的，把大窗分成几格
  for (const s of [0.20, 0.38]){
    const m0 = p(WIN.s0 + s, WIN.h0 + 0.04), m1 = p(WIN.s0 + s, WIN.h1 - 0.03);
    ST.poly([[m0.x - 3, m0.y], [m0.x + 3, m0.y], [m1.x + 3, m1.y], [m1.x - 3, m1.y]], '#20232c');
  }
  const n0 = p(WIN.s0 + 0.016, 0.56), n1 = p(WIN.s1 - 0.012, 0.56);
  ST.poly([[n0.x, n0.y - 3], [n1.x, n1.y - 3], [n1.x, n1.y + 3], [n0.x, n0.y + 3]], '#20232c');
}

function drawRoom(){
  ST.shell({
    void: COL.void,
    wall: COL.wall,
    wallLow: COL.wallLow,
    side: COL.side,
    floor: COL.floor,
    seamA: COL.floorSeamA,
    seamB: COL.floorSeamB,
    base: COL.base,
    seams: 18,
  });
  drawWindows();

  // 后墙的分板线：教室的墙是拼板，不是一块纯色
  for (let i = 1; i < 6; i++){
    const x = Math.round(ROOM.bl + (ROOM.br - ROOM.bl) * (i / 6));
    px(x, ROOM.bt, 2, ROOM.bb - ROOM.bt, 'rgba(0,0,0,.10)');
    px(x + 2, ROOM.bt, 2, ROOM.bb - ROOM.bt, 'rgba(255,255,255,.03)');
  }
}

function drawClock(beat){
  const cx = 778, cy = 22, r = 16;   // 别挪到右上角：HUD 的连击数就挂在那儿
  ellipseFill(cx, cy, r + 4, r + 4, 'rgba(0,0,0,.30)', 2);   // 影子
  ellipseFill(cx, cy, r + 2, r + 2, '#8a8172', 2);           // 外框
  ellipseFill(cx, cy, r, r, '#eee7d6', 2);                   // 表盘
  for (let i = 0; i < 12; i++){
    const a = i * Math.PI / 6;
    px(cx + Math.cos(a) * (r - 4) - 1, cy + Math.sin(a) * (r - 4) - 1, 3, 3, '#8a8172');
  }
  const m = -Math.PI / 2 + (beat % 4) / 4 * Math.PI * 2;
  limb(cx, cy, cx, cy - 10, 4, '#3a3a44');                  // 时针
  limb(cx, cy, cx + Math.cos(m) * 12, cy + Math.sin(m) * 11, 3, '#3a3a44'); // 分针
  px(cx - 3, cy - 3, 6, 6, '#2a2a33');
}

function drawBoard(){
  // 木框 + 黑板
  px(BOARD.x - 8, BOARD.y - 8, BOARD.w + 16, BOARD.h + 12, COL.frame);
  px(BOARD.x - 8, BOARD.y - 8, BOARD.w + 16, 3, COL.frameHi);
  px(BOARD.x, BOARD.y, BOARD.w, BOARD.h, COL.board);
  px(BOARD.x, BOARD.y, BOARD.w, 4, COL.boardTop);
  // 右下角被擦过的痕迹
  for (let i = 0; i < 4; i++){
    px(BOARD.x + BOARD.w - 210 + i * 40, BOARD.y + 70 + i * 26, 150, 14,
       'rgba(219,229,214,.045)');
  }

  // 左边五行粉笔字：一行是一串短横，像写了一半的板书
  for (let i = 0; i < 5; i++){
    const y = BOARD.y + 26 + i * 30;
    for (let x = BOARD.x + 22; x < BOARD.x + 300; x += 26){
      const w = ((x / 26) % 3 === 0) ? 17 : 13;
      px(x, y, w, 3, i < 2 ? COL.chalk : COL.chalkDim);
    }
  }

  // 右边画到一半的几何：三角形 + 圆
  const gx = BOARD.x + 372, gy = BOARD.y + 128;
  limb(gx, gy, gx + 60, gy - 78, 3, 'rgba(219,229,214,.6)');
  limb(gx + 60, gy - 78, gx + 122, gy, 3, 'rgba(219,229,214,.6)');
  limb(gx, gy, gx + 122, gy, 3, 'rgba(219,229,214,.6)');
  limb(gx + 60, gy, gx + 32, gy - 44, 2, COL.chalkFaint);
  // 圆：两层椭圆套一个环
  ellipseFill(gx + 168, gy - 30, 30, 30, 'rgba(219,229,214,.55)', 2);
  ellipseFill(gx + 168, gy - 30, 26, 26, COL.board, 2);
  const ra = -Math.PI / 2 + 0.4;
  limb(gx + 168 + Math.cos(ra) * 28, gy - 30 + Math.sin(ra) * 28,
       gx + 168 + Math.cos(ra) * 44, gy - 30 + Math.sin(ra) * 44,
       2, COL.chalkFaint);

  // 粉笔槽 + 粉笔 + 板擦
  px(BOARD.x - 12, BOARD.y + BOARD.h - 2, BOARD.w + 24, 12, COL.frame);
  px(BOARD.x - 12, BOARD.y + BOARD.h - 2, BOARD.w + 24, 3, COL.frameHi);
  px(BOARD.x + 60, BOARD.y + BOARD.h, 22, 5, COL.chalk);
  px(BOARD.x + 88, BOARD.y + BOARD.h, 18, 5, '#cdd6c6');
  px(BOARD.x + BOARD.w - 150, BOARD.y + BOARD.h - 10, 56, 12, '#4a4034');
  px(BOARD.x + BOARD.w - 150, BOARD.y + BOARD.h - 10, 56, 4, '#5c5042');
}

/* ---- 老师的精灵表（和家关同一套 240×240 / 脚底锚点）----
   3×3：0–2 背面（0/1 站立、2 抬手写字），3–5 正面（3 垂手、4 拇指朝上（不用）、
   5 两手微抬），6–8 侧身（6 背侧写字、7 正侧回头、8 正面张开）。
   没加载完成时下面仍走代码画的旧老师，判定和 HUD 都不依赖图。 */
const TEACHER_IMG = new Image();
let teacherSheetReady = false;
TEACHER_IMG.onload = () => { teacherSheetReady = true; };
TEACHER_IMG.src = 'art/teacher-sheet.png';

/* ---- 同桌的精灵表（同样 240 格 / 底部锚点）----
   3×2：0 侧脸写字、1/2 头转了一半，3–5 正脸（3 平静、4 眼睛睁大、5 微笑）。
   精灵里自带的课桌和纸在打包时切掉了，切在纸的上沿——手正好停在游戏桌沿后面。
   锚点行 232 对的是「桌沿线」：调用处 y-86 就是代码画版手的高度。 */
const MATE_IMG = new Image();
let mateSheetReady = false;
MATE_IMG.onload = () => { mateSheetReady = true; };
MATE_IMG.src = 'art/mate-sheet.png';

/* 老师站在黑板前。**平时背对着全班写黑板**，turn = 1 是转过身来抓人。
   转过来的那一拍就是必须停住的那拍，所以两个姿态要一眼分得开：
   背面 = 整颗头发 + 抬手到黑板；正脸 = 两只眼睛直勾勾看过来。 */
function drawTeacher(beat){
  const turn = teacherTurn(beat);
  const p = ST.floor(TEACH_UV.u, TEACH_UV.v);
  const x = Math.round(p.x), feet = Math.round(p.y);   // x≈496, feet≈268
  const bob = Math.round(Math.sin(beat * Math.PI) * 2);
  const yb = bob;

  // 地上的影子
  g.globalAlpha = 0.30;
  ellipseFill(x, feet + 1, 44, 9, '#000000');
  g.globalAlpha = 1;

  if (teacherSheetReady){
    /* 背对时用 2 / 6 两帧交替，手腕像在黑板上来回写；
       转身过程用侧身帧，转满后用正面垂手的那一帧（帧 4 是竖大拇指，看着像在夸你）。 */
    let frame;
    if (turn <= 0.15) frame = Math.sin(beat * Math.PI * 1.5) > 0 ? 2 : 6;
    else if (turn < 0.55) frame = 7;
    else frame = 3;
    const sx = (frame % 3) * 240, sy = Math.floor(frame / 3) * 240;
    g.drawImage(TEACHER_IMG, sx, sy, 240, 240,
                x - 120, feet - 232 + yb, 240, 240);
    return;
  }

  // 鞋 + 腿
  px(x - 30, feet - 12, 26, 12, '#26262e');
  px(x + 5, feet - 12, 26, 12, '#26262e');
  px(x - 26, feet - 56, 19, 46, COL.trouser);
  px(x + 7, feet - 56, 19, 46, COL.trouser);
  px(x + 7, feet - 56, 19, 46, 'rgba(0,0,0,.14)');

  // 裙子（下摆有一点波纹，不是一块直板）
  taper(x, feet - 54, feet - 8, 74, 96, '#3f4357');
  taper(x, feet - 54, feet - 8, 60, 82, '#484c62');
  for (let i = 0; i < 4; i++) px(x - 44 + i * 22, feet - 16, 3, 10, 'rgba(0,0,0,.12)');

  // 上身：针织开衫 + 里头的衬衫（衬衫只露中间一条，开衫是敞开的）
  taper(x, feet - 132 + yb, feet - 50, 86, 70, COL.teacher);
  ellipseFill(x, feet - 128 + yb, 45, 13, COL.teacher);
  px(x - 42, feet - 126 + yb, 5, 72, 'rgba(255,255,255,.05)');   // 左肩接光
  px(x + 28, feet - 126 + yb, 12, 72, 'rgba(0,0,0,.14)');        // 右半压暗

  if (turn > 0.5){
    // ---- 转过身来抓人 ----
    const hx = x, hy = feet - 174 + yb;
    // 敞开开衫里露出的衬衫 + V 领
    taper(x, feet - 126 + yb, feet - 58, 36, 26, COL.teacherHi);
    px(x - 11, feet - 126 + yb, 22, 3, '#dbe2ea');
    limb(x - 11, feet - 125 + yb, x - 1, feet - 104 + yb, 4, '#cfd7e0');
    limb(x + 11, feet - 125 + yb, x + 1, feet - 104 + yb, 4, '#cfd7e0');
    px(x - 19, feet - 122 + yb, 6, 72, 'rgba(0,0,0,.22)');
    px(x + 13, feet - 122 + yb, 6, 72, 'rgba(0,0,0,.22)');
    // 脖子（窄一点，下巴下面压一道影）
    px(x - 6, feet - 148 + yb, 12, 26, COL.skin);
    px(x - 6, feet - 144 + yb, 12, 6, 'rgba(120,70,50,.26)');
    px(x + 3, feet - 148 + yb, 3, 26, 'rgba(120,70,50,.18)');

    // 头发先铺一整块（比脸大一圈）：头顶和两边都是它，脸再压上去
    ellipseFill(hx, hy - 8, 30, 31, COL.hair);
    px(hx - 31, hy - 12, 9, 56, COL.hair);          // 左鬓垂到肩
    px(hx + 22, hy - 12, 9, 56, COL.hair);          // 右鬓
    // 脸（比头发小一圈、略往下）
    ellipseFill(hx, hy + 1, 22, 24, COL.skin);
    ellipseFill(hx + 4, hy + 3, 16, 19, 'rgba(120,70,50,.06)');
    // 刘海：从发顶一直压到额头（上沿要盖住脸的最高点，不然会露出一条头皮）
    px(hx - 22, hy - 25, 44, 10, COL.hair);
    px(hx - 15, hy - 18, 30, 6, COL.hair);
    px(hx - 14, hy - 23, 18, 2, 'rgba(255,255,255,.10)');
    // 眉 + 眼
    px(hx - 14, hy - 5, 9, 2, '#4a3a36');
    px(hx + 6, hy - 5, 9, 2, '#4a3a36');
    px(hx - 13, hy + 1, 7, 6, COL.ink);
    px(hx + 6, hy + 1, 7, 6, COL.ink);
    px(hx - 11, hy + 2, 2, 2, '#ffffff');
    px(hx + 8, hy + 2, 2, 2, '#ffffff');
    // 鼻 + 嘴
    px(hx - 2, hy + 9, 4, 4, COL.skinShade);
    px(hx - 5, hy + 15, 10, 3, '#a8765c');
    px(hx - 4, hy + 18, 8, 2, '#8c6050');
    // 腮红
    px(hx - 17, hy + 11, 6, 4, 'rgba(210,110,90,.16)');
    px(hx + 11, hy + 11, 6, 4, 'rgba(210,110,90,.16)');

    // 两只手都垂下来，右手还捏着粉笔
    const w = Math.round(Math.sin(beat * Math.PI * 0.7) * 4);
    limb(x - 34, feet - 118 + yb, x - 50 + w, feet - 58, 16, COL.teacherHi);
    ellipseFill(x - 50 + w, feet - 58, 9, 8, COL.skin);
    limb(x + 34, feet - 118 + yb, x + 52 - w, feet - 56, 16, COL.teacher);
    ellipseFill(x + 52 - w, feet - 56, 9, 8, COL.skin);
    px(x + 42 - w, feet - 55, 18, 5, '#e9eee6');
    px(x + 42 - w, feet - 55, 18, 2, '#ffffff');
  } else {
    // ---- 背对着你，在黑板上写 ----
    const hx = x, hy = feet - 174 + yb;
    // 开衫后背的中缝
    px(x - 2, feet - 118 + yb, 4, 62, 'rgba(0,0,0,.10)');
    // 后脑：头发团 + 垂到肩的发尾（圆底，不是一刀切）+ 发髻
    ellipseFill(hx, hy, 32, 33, COL.hair);
    ellipseFill(hx, hy + 20, 30, 20, COL.hair);
    ellipseFill(hx - 2, hy - 4, 23, 23, 'rgba(255,255,255,.05)');
    ellipseFill(hx, hy - 30, 11, 10, COL.hair);
    px(hx - 1, hy - 39, 3, 3, COL.hairHi);
    for (let i = 0; i < 4; i++) px(hx - 25 + i * 14, hy - 24 + i * 2, 3, 16, 'rgba(0,0,0,.18)');
    // 发绳
    px(hx - 14, hy - 38, 28, 4, '#5a4a72');

    // 左手垂着
    limb(x - 34, feet - 118 + yb, x - 50, feet - 56, 16, COL.teacher);
    ellipseFill(x - 50, feet - 56, 9, 8, COL.skin);

    // 右手抬到黑板上写字，胳膊来回动
    const w = Math.round(Math.sin(beat * Math.PI * 1.5) * 7);
    limb(x + 30, feet - 118 + yb, x + 62, feet - 164 + yb, 16, COL.teacher);
    limb(x + 62, feet - 164 + yb, x + 46 + w, feet - 186 + yb, 13, COL.teacherHi);
    ellipseFill(x + 46 + w, feet - 186 + yb, 9, 8, COL.skin);
    // 粉笔：随手腕轻轻一顿一顿
    limb(x + 40 + w, feet - 190 + yb, x + 58 + w, feet - 198 + yb, 6, '#e9eee6');
    px(x + 50 + w, feet - 200 + yb, 6, 2, '#ffffff');
  }
}

/* 中间一排空座：给纵深，也把老师的腿挡住，房间才有前中后三层 */
function drawDistant(){
  const slots = [[0.06, 0.24], [0.29, 0.47], [0.52, 0.70]];
  for (const [u0, u1] of slots){
    const s = ST.floor((u0 + u1) / 2, 0.26);
    ellipseFill(s.x, s.y - 24, 9, 10, '#23252e');
    ellipseFill(s.x, s.y - 35, 7, 7, '#1e2028');
    ST.box(u0, u1, 0.30, 0.44, 18, { top: COL.deskTop, front: COL.deskFace, side: '#3d3328' });
  }
}

/* 前台两张课桌：v1 过 1，前沿出画，桌面才能铺满屏幕下半 */
/* 桌面上散着的东西：摆一个小盒子。H 是盒顶离地的高度（桌面是 120），
   drop 只是往屏幕下方倒的小厚度，不按透视算——这么小的东西够读了 */
function deskBox(u0, u1, v0, v1, H, drop, c){
  const a = ST.floor(u0, v0), b = ST.floor(u1, v0);
  const cc = ST.floor(u1, v1), d = ST.floor(u0, v1);
  ST.poly([[a.x, a.y - H], [a.x, a.y - H + drop], [d.x, d.y - H + drop], [d.x, d.y - H]], c.side);
  ST.poly([[b.x, b.y - H], [b.x, b.y - H + drop], [cc.x, cc.y - H + drop], [cc.x, cc.y - H]], c.side);
  ST.poly([[d.x, d.y - H], [cc.x, cc.y - H], [cc.x, cc.y - H + drop], [d.x, d.y - H + drop]], c.front);
  ST.poly([[a.x, a.y - H], [b.x, b.y - H], [cc.x, cc.y - H], [d.x, d.y - H]], c.top);
}

/* 桌面上散着的东西：笔袋、橡皮、一支横放的笔。空桌面太干净，不像教室 */
function drawDeskProps(){
  // 笔袋：在卷子左后方
  deskBox(0.14, 0.30, 0.40, 0.455, 130, 10,
          { top: '#5a4f78', front: '#433b5c', side: '#4b4268' });
  const z0 = ST.floor(0.15, 0.428), z1 = ST.floor(0.29, 0.428);
  limb(z0.x, z0.y - 130, z1.x, z1.y - 130, 2, '#8a7fa8');    // 拉链
  // 橡皮
  deskBox(0.66, 0.70, 0.405, 0.455, 125, 5,
          { top: '#e6dbc2', front: '#b0a183', side: '#cbbda0' });
  // 一支横放的笔，笔尖朝右
  const p0 = ST.floor(0.34, 0.43), p1 = ST.floor(0.47, 0.43);
  limb(p0.x, p0.y - 122, p1.x, p1.y - 122, 5, '#c9a55e');
  px(p1.x - 3, p1.y - 124, 7, 4, '#2a2a33');
}

function drawDesks(){
  for (const d of [MY_DESK, MATE_DESK]){
    ST.box(d.u0, d.u1, d.v0, d.v1, d.h, {
      top: COL.deskTop, front: COL.deskFace, side: '#453a2d',
    });
    // 桌面木纹：顺着 u 方向几条淡淡的深线
    for (let i = 1; i <= 5; i++){
      const v = d.v0 + (d.v1 - d.v0) * (i / 6);
      const a = ST.floor(d.u0, v), b = ST.floor(d.u1, v);
      ST.poly([[a.x, a.y - d.h], [b.x, b.y - d.h],
               [b.x, b.y - d.h + 3], [a.x, a.y - d.h + 3]], 'rgba(0,0,0,.055)');
    }
    // 后沿一条亮边：桌面才像一块板，不像一块地板
    const a = ST.floor(d.u0, d.v0), b = ST.floor(d.u1, d.v0);
    limb(a.x, a.y - d.h, b.x, b.y - d.h, 5, COL.deskEdge);
  }
}

function drawMyPaper(now){
  const q = PAPER_Q;
  // 纸压在桌面上的影子
  g.globalAlpha = 0.22;
  ST.poly([[q[0][0] + 7, q[0][1] + 12], [q[1][0] + 7, q[1][1] + 12],
           [q[2][0] + 7, q[2][1] + 12], [q[3][0] + 7, q[3][1] + 12]], '#000000');
  g.globalAlpha = 1;

  ST.poly(q, COL.paper);
  // 上沿亮边 + 下沿压暗：白纸才有厚度
  ST.poly([[q[0][0], q[0][1]], [q[1][0], q[1][1]],
           [q[1][0], q[1][1] + 5], [q[0][0], q[0][1] + 5]], '#fbf6e8');
  ST.poly([[q[3][0], q[3][1] - 8], [q[2][0], q[2][1] - 8],
           [q[2][0], q[2][1]], [q[3][0], q[3][1]]], 'rgba(0,0,0,.06)');

  // 页眉：姓名 / 考号的位置用两串小短横带过
  for (let i = 0; i < 3; i++){
    const a = paperPt(0.16, 0.055 + i * 0.018);
    limb(a.x, a.y, a.x + 46 - i * 8, a.y - 2, 2, 'rgba(90,90,110,.5)');
  }
  const hd = paperPt(0.42, 0.05), hd2 = paperPt(0.56, 0.05);
  limb(hd.x, hd.y, hd2.x, hd2.y, 3, 'rgba(90,90,110,.45)');

  // 装订线 / 页边：卷子的左边一条红线
  const ma = paperPt(0.09, 0.02), mb = paperPt(0.09, 0.98);
  limb(ma.x, ma.y, mb.x, mb.y, 2, 'rgba(160,80,70,.35)');

  // 横线五道
  for (let i = 0; i < 5; i++){
    const sv = 0.155 + i * 0.165;
    const a = paperPt(0.13, sv), b = paperPt(0.92, sv);
    limb(a.x, a.y, b.x, b.y, 3, COL.paperLine);
  }

  // 已经抄到的答案：一笔一划，不是一根直棍
  for (const m of marks){
    const k = clamp((now - m.born) / 0.18, 0, 1);
    const a = paperPt(m.su, m.sv);
    const b = paperPt(m.su + m.w * k, m.sv);
    limb(a.x, a.y, b.x, b.y, 3, COL.penMark);
    limb(a.x, a.y + 2, a.x + (b.x - a.x) * 0.6, a.y + 3, 2, COL.penMark);
  }
}

/** 小抄：压在卷子上、藏手底下的一条 */
function drawSheet(){
  const q = SHEET_Q;
  g.globalAlpha = 0.24;
  ST.poly([[q[0][0] + 4, q[0][1] + 7], [q[1][0] + 4, q[1][1] + 7],
           [q[2][0] + 4, q[2][1] + 7], [q[3][0] + 4, q[3][1] + 7]], '#000000');
  g.globalAlpha = 1;

  ST.poly(q, COL.sheet);
  ST.poly([[q[0][0], q[0][1]], [q[1][0], q[1][1]],
           [q[1][0], q[1][1] + 4], [q[0][0], q[0][1] + 4]], '#f4ecd6');

  // 折痕：中间一道竖的浅影
  const fa = sheetPt(0.52, 0.03), fb = sheetPt(0.52, 0.97);
  limb(fa.x, fa.y, fb.x, fb.y, 3, 'rgba(0,0,0,.07)');

  for (let i = 0; i < 4; i++){
    const sv = 0.18 + i * 0.22;
    const a = sheetPt(0.08, sv), b = sheetPt(0.70 - (i % 2) * 0.18, sv);
    limb(a.x, a.y, b.x, b.y, 2, COL.sheetLine);
    // 抄的答案：一小段一小段的墨
    for (let j = 0; j < 3; j++){
      const s = 0.12 + j * 0.16 + (i % 2) * 0.05;
      const p = sheetPt(s, sv - 0.035);
      limb(p.x, p.y, p.x + 12, p.y - 2, 2, COL.sheetInk);
    }
  }
}

function drawMatePaper(){
  const q = MATE_Q;
  g.globalAlpha = 0.20;
  ST.poly([[q[0][0] + 5, q[0][1] + 9], [q[1][0] + 5, q[1][1] + 9],
           [q[2][0] + 5, q[2][1] + 9], [q[3][0] + 5, q[3][1] + 9]], '#000000');
  g.globalAlpha = 1;

  ST.poly(q, COL.paper);
  ST.poly([[q[0][0], q[0][1]], [q[1][0], q[1][1]],
           [q[1][0], q[1][1] + 4], [q[0][0], q[0][1] + 4]], '#f7f2e4');

  for (let i = 0; i < 4; i++){
    const sv = 0.20 + i * 0.21;
    const a = matePt(0.08, sv), b = matePt(0.90, sv);
    limb(a.x, a.y, b.x, b.y, 2, COL.paperLine);
    // 她已经写了几笔
    const c = matePt(0.42, sv - 0.04), d = matePt(0.80 + (i % 2) * 0.06, sv - 0.04);
    limb(c.x, c.y, d.x, d.y, 3, '#4a4a5c');
    const e = matePt(0.46, sv - 0.02), f = matePt(0.62, sv - 0.06);
    limb(e.x, e.y, f.x, f.y, 2, '#4a4a5c');
  }
}

/* 同桌：平时是**侧脸**（朝黑板，只有一个眼点，鼻子朝左），
   抬头看你的时候才把脸转过来。两个姿态一眼分得开，
   和「コン」是同一件事：先听到声音，再看见她转过头。 */
function drawMate(now, beat){
  const look = mateLook(beat);
  const lean = Math.round(look * 14);
  const base = ST.floor(MATE_UV.u, MATE_UV.v);
  const x = Math.round(base.x) - lean;     // x≈769
  const y = Math.round(base.y);            // 坐在椅子上的髋部高度

  if (mateSheetReady){
    // 侧脸写字 / 正脸看你；眼睛睁大那一帧留给「她注意到你了」
    let frame = 0;
    if (look > 0.5) frame = look > 0.72 ? 4 : 3;
    /* 同桌是坐着的，但精灵表只有姿态帧；补 1px 慢呼吸，别像一张贴纸 */
    const br = MICRO ? Math.round(Math.sin(now * 2.0) * 0.8) : 0;
    const sx = (frame % 3) * 240, sy = Math.floor(frame / 3) * 240;
    g.drawImage(MATE_IMG, sx, sy, 240, 240,
                x - 120, y - 86 - 232 + br, 240, 240);
    if (look > 0.55){
      g.globalAlpha = Math.min(1, (look - 0.55) / 0.25);
      const ex = x - 72, ey = y - 208 + br;
      px(ex, ey - 20, 6, 12, '#e0b46a');
      px(ex, ey - 5, 6, 5, '#e0b46a');
      g.globalAlpha = 1;
    }
    return;
  }

  // 坐着的上半身（桌子挡住下半截）：开衫 + 里头的衬衫
  // 肩要窄、要往上抬：肩一宽、脖子一长，人就变成「衣架」了
  ellipseFill(x, y - 150, 33, 13, COL.mate);             // 肩
  taper(x, y - 150, y + 6, 62, 78, COL.mate);            // 躯干
  px(x - 26, y - 153, 8, 48, 'rgba(255,255,255,.05)');   // 左肩接光
  px(x + 19, y - 153, 10, 48, 'rgba(0,0,0,.15)');        // 右半压暗
  // 衬衫：中间一条浅紫，领口是贴着脖子的白 V（不要挂在胸前当围兜）
  taper(x, y - 154, y - 64, 24, 18, COL.mateHi);
  px(x - 9, y - 155, 18, 3, '#dde0ea');
  limb(x - 8, y - 154, x, y - 137, 4, '#dde0ea');
  limb(x + 8, y - 154, x, y - 137, 4, '#dde0ea');
  // 开衫两条前襟
  px(x - 15, y - 152, 4, 50, 'rgba(0,0,0,.18)');
  px(x + 12, y - 152, 4, 50, 'rgba(0,0,0,.18)');

  // 脖子（下巴下压一道影，右边压暗）
  px(x - 6, y - 180, 12, 30, COL.skin);
  px(x - 6, y - 176, 12, 8, 'rgba(120,70,50,.26)');
  px(x + 3, y - 180, 3, 30, 'rgba(120,70,50,.18)');

  // 左臂搭在桌上（手被桌沿挡住一点，正好）
  limb(x - 22, y - 144, x - 46, y - 104, 15, COL.mate);
  limb(x - 46, y - 104, x - 38, y - 90, 13, COL.mateHi);
  ellipseFill(x - 36, y - 88, 10, 8, COL.skin);

  // 右臂在写：上臂 → 前臂 → 手 → 铅笔
  limb(x + 22, y - 144, x + 52, y - 104, 15, COL.mate);
  limb(x + 52, y - 104, x + 66, y - 92, 13, COL.mateHi);
  ellipseFill(x + 68, y - 90, 10, 8, COL.skin);
  limb(x + 72, y - 97, x + 84, y - 116, 4, COL.ink);
  px(x + 83, y - 119, 5, 5, '#d9d2c4');

  const hx = x, hy = y - 196;              // 头（坐姿：头离肩近一点，脖子才不会像根杆）

  if (look > 0.5){
    // 转过来了：正脸、两只眼睛
    // 头发先铺满（比脸大一圈），脸压上去，刘海最后盖额头
    ellipseFill(hx, hy - 8, 30, 31, COL.mateHair);
    px(hx - 31, hy - 12, 8, 56, COL.mateHair);     // 左鬓
    px(hx + 23, hy - 12, 8, 56, COL.mateHair);     // 右鬓
    ellipseFill(hx, hy + 1, 22, 24, COL.skin);
    ellipseFill(hx + 4, hy + 3, 16, 19, 'rgba(120,70,50,.06)');
    px(hx - 22, hy - 25, 44, 10, COL.mateHair);    // 刘海：盖住脸的最高点
    px(hx - 15, hy - 18, 30, 6, COL.mateHair);
    px(hx - 14, hy - 23, 18, 2, 'rgba(255,255,255,.09)');
    px(hx - 14, hy - 4, 9, 2, '#4a3a36');
    px(hx + 6, hy - 4, 9, 2, '#4a3a36');
    px(hx - 13, hy + 2, 7, 6, COL.ink);
    px(hx + 6, hy + 2, 7, 6, COL.ink);
    px(hx - 11, hy + 3, 2, 2, '#ffffff');
    px(hx + 8, hy + 3, 2, 2, '#ffffff');
    px(hx - 2, hy + 10, 4, 4, COL.skinShade);
    px(hx - 5, hy + 16, 10, 3, '#b07a62');
    px(hx - 17, hy + 12, 6, 4, 'rgba(210,110,90,.15)');
    px(hx + 11, hy + 12, 6, 4, 'rgba(210,110,90,.15)');

    // 她注意到你了：脸旁边一个叹号（放头顶会被画面上沿切掉）
    if (look > 0.55){
      g.globalAlpha = Math.min(1, (look - 0.55) / 0.25);
      const ex = hx - 42, ey = hy - 12;
      px(ex, ey - 20, 6, 12, '#e0b46a');
      px(ex, ey - 5, 6, 5, '#e0b46a');
      g.globalAlpha = 1;
    }
  } else {
    // 侧脸：后脑厚、脸从前面探出来，鼻子朝左——一眼看出朝向
    ellipseFill(hx + 10, hy - 4, 21, 28, COL.mateHair);   // 后脑
    px(hx + 2, hy + 16, 26, 40, COL.mateHair);            // 发尾垂到肩上
    ellipseFill(hx - 9, hy + 3, 20, 23, COL.skin);        // 脸
    ellipseFill(hx - 3, hy + 5, 16, 19, 'rgba(120,70,50,.05)');
    // 头发要盖住脸的最高点：留一道肤色在上面会被读成「发带」
    px(hx - 29, hy - 22, 34, 11, COL.mateHair);
    px(hx - 23, hy - 14, 26, 5, COL.mateHair);
    px(hx - 25, hy - 22, 18, 2, 'rgba(255,255,255,.09)');
    px(hx - 32, hy - 1, 8, 9, COL.skin);                  // 鼻尖朝左
    px(hx - 31, hy + 7, 6, 3, '#cf9f7a');                 // 鼻底阴影
    px(hx - 13, hy + 1, 7, 6, COL.ink);                   // 一只眼
    px(hx - 12, hy + 2, 2, 2, '#ffffff');
    px(hx - 21, hy + 15, 9, 4, '#b07a62');                // 嘴
    px(hx - 13, hy + 11, 8, 4, 'rgba(210,110,90,.14)');   // 腮红
  }
}

function drawMyHand(now){
  const k = stopK;
  const penP = paperPt(penSu, 0.84);
  const pressP = sheetPt(0.5, 0.5);
  const hop = Math.sin(clamp((now - penAt) / 0.16, 0, 1) * Math.PI) * 6 * (1 - k);
  const hx = penP.x + (pressP.x - penP.x) * k;
  const hy = penP.y + (pressP.y - penP.y) * k + hop;

  // 袖子从画面下方伸上来（深色卫衣，和另外两关的「你」是同一件）
  limb(hx + 92, 640, hx + 30, hy + 30, 44, COL.you);
  limb(hx + 108, 620, hx + 26, hy + 24, 30, COL.youHi);
  limb(hx + 80, 620, hx + 44, hy + 40, 8, 'rgba(255,255,255,.06)');  // 袖管接光
  // 袖口：正好接在手腕上，手和胳膊之间不能留缝
  limb(hx + 36, hy + 42, hx + 24, hy + 16, 40, COL.cuff);
  limb(hx + 40, hy + 34, hx + 30, hy + 16, 6, '#4a5570');

  ellipseFill(hx + 10, hy + 18, 32, 10, 'rgba(0,0,0,0.16)');

  /* 手和笔先画到离屏缓冲，给整只手描 1px 深棕边再贴回来——
     老师 / 同桌的精灵表都带这圈描边，代码画的手不描边会像贴纸。 */
  const BW = 240, BH = 180;
  if (!handBuf){
    handBuf = document.createElement('canvas');
    handBuf.width = BW; handBuf.height = BH;
    handLine = document.createElement('canvas');
    handLine.width = BW; handLine.height = BH;
  }
  const ox = Math.round(hx - 140), oy = Math.round(hy - 110);
  const bctx = handBuf.getContext('2d');
  bctx.clearRect(0, 0, BW, BH);
  const savedG = g;
  g = bctx;
  g.save();
  g.translate(-ox, -oy);

  if (k < 0.5){
    // 笔从掌心里穿过去：笔尖朝左下落在卷子上，笔帽朝右上
    limb(hx - 38, hy + 28, hx + 28, hy - 26, 9, '#d8c07a');
    limb(hx - 36, hy + 24, hx + 26, hy - 28, 3, '#efd89a');
    limb(hx - 46, hy + 34, hx - 32, hy + 22, 8, '#2a2a33');   // 笔尖
    limb(hx + 26, hy - 28, hx + 38, hy - 38, 8, '#b8554c');   // 笔帽
    px(hx + 34, hy - 38, 6, 4, '#d9756a');
    // 拳头
    ellipseFill(hx + 2, hy + 1, 19, 14, COL.skin);
    ellipseFill(hx + 5, hy - 3, 14, 9, '#f0c8a2');
    // 手指顺着手背压下来：三条短折痕，垂直于笔杆
    px(hx - 3, hy - 10, 9, 3, '#c99a72');
    px(hx + 6, hy - 6, 9, 3, '#c99a72');
    px(hx + 14, hy - 1, 7, 3, '#c99a72');
    // 拇指从下面扣住笔杆
    ellipseFill(hx - 12, hy + 10, 11, 7, '#e0b28a');
    px(hx - 8, hy + 13, 8, 2, '#c99a72');
  } else {
    // 手掌压平：笔横在手边，手指张开盖住小抄
    limb(hx - 60, hy - 18, hx - 82, hy + 6, 9, '#d8c07a');
    px(hx - 92, hy + 2, 12, 10, '#2a2a33');
    // 手掌
    ellipseFill(hx + 2, hy + 2, 23, 16, COL.skin);
    // 四根手指朝左上铺开：这是「摊开的手」，不是又一颗拳头
    limb(hx - 4, hy - 8, hx - 34, hy - 14, 9, COL.skin);
    limb(hx - 4, hy - 2, hx - 38, hy - 4, 9, COL.skin);
    limb(hx - 3, hy + 4, hx - 36, hy + 6, 9, COL.skin);
    limb(hx - 1, hy + 10, hx - 30, hy + 16, 9, COL.skin);
    // 指缝
    limb(hx - 12, hy - 5, hx - 30, hy - 9, 2, '#c99a72');
    limb(hx - 12, hy + 1, hx - 34, hy + 1, 2, '#c99a72');
    limb(hx - 11, hy + 7, hx - 32, hy + 11, 2, '#c99a72');
    // 手背接光 + 拇指
    ellipseFill(hx + 4, hy - 4, 16, 9, '#f0c8a2');
    limb(hx + 8, hy + 10, hx + 20, hy + 2, 11, '#e0b28a');
  }

  g.restore();
  g = savedG;

  // 1px 描边：把手的剪影往四个方向错 1px，取并集后染成深棕
  const lctx = handLine.getContext('2d');
  lctx.clearRect(0, 0, BW, BH);
  lctx.globalCompositeOperation = 'source-over';
  lctx.drawImage(handBuf, -1, 0);
  lctx.drawImage(handBuf, 1, 0);
  lctx.drawImage(handBuf, 0, -1);
  lctx.drawImage(handBuf, 0, 1);
  lctx.globalCompositeOperation = 'source-in';
  lctx.fillStyle = '#3a2c22';
  lctx.fillRect(0, 0, BW, BH);
  lctx.globalCompositeOperation = 'source-over';

  g.drawImage(handLine, ox, oy);
  g.drawImage(handBuf, ox, oy);
}

/** 窗光 + 暗角。放在所有东西之后、四拍条之前。 */
function drawLight(){
  const a = ST.side(1, WIN.s0, WIN.h0), b = ST.side(1, WIN.s1, WIN.h0);
  // 下午的窗光斜着铺到桌面上：两道，一道宽一道窄
  g.globalAlpha = 0.10;
  ST.poly([[a.x, a.y], [b.x, b.y], [b.x - 470, 540], [a.x - 470, 500]], '#ffd9a0');
  g.globalAlpha = 0.07;
  ST.poly([[a.x + 4, a.y + 30], [b.x - 6, b.y + 30],
           [b.x - 300, 420], [a.x - 280, 390]], '#fff0cc');
  g.globalAlpha = 1;

  const vg = g.createRadialGradient(456, 330, 172, 456, 330, 620);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
}

function drawEffects(now){
  for (const e of effects){
    const k = (now - e.born) / 0.5;
    if (k > 1 || k < 0) continue;
    g.globalAlpha = (1 - k) * 0.85;
    if (e.kind === 'notice'){
      g.strokeStyle = COL.bad;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(e.x, e.y, 14 + k * 42, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}

/* 四拍条：当前拍白点灌满。
   教学难度才把「下一拍要动手」的格子点成琥珀色；正式难度只留拍子。 */
function drawBeatStrip(beat){
  const n = 4, cw = 21, ch = 15, gap = 6;
  const x0 = 48, y = 510;
  px(x0 - 12, y - 12, n * cw + (n - 1) * gap + 24, ch + 24, 'rgba(0,0,0,0.36)');

  const base = Math.floor(beat);
  const frac = Math.max(0, Math.min(1, beat - base));

  /* 第一个格子是「现在这一拍」，每拍从左往右重新灌满一次 */
  for (let i = 0; i < n; i++){
    const x = x0 + i * (cw + gap);
    px(x, y, cw, ch, '#3b3549');
    if (i === 0) px(x, y, Math.max(1, Math.round(cw * frac)), ch, '#e8e2d6');
  }

  if (JUDGE.diff !== 'tutorial') return;

  /* 这一拍之内就要动手 → 右边那一格整块琥珀色，随拍闪 */
  let next = null;
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (t.beat - beat > 0.02){ next = t; break; }
  }
  if (next && next.beat - beat <= 1.04){
    const slot = Math.floor(next.beat) - base;
    if (slot >= 1 && slot < n){
      g.globalAlpha = 0.72 + 0.28 * Math.abs(Math.cos(frac * Math.PI));
      px(x0 + slot * (cw + gap) - 3, y - 3, cw + 6, ch + 6, '#e0c07f');
      g.globalAlpha = 1;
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

function render(now, beat){
  const live = (state === 'play' && FREEZE == null);
  const want = live
    ? (keyDown ? 1 : 0)
    : (CHART_EXAM.stoppedAt(beat) ? 1 : 0);
  if (live) stopK += (want - stopK) * 0.45;
  else stopK = want;

  drawRoom();
  drawBoard(beat);
  drawClock(beat);
  drawTeacher(beat);
  // 中间那排空座不画了：视线压到桌前之后，它们全在桌子背后，只剩几个浮空的头。
  drawMate(now, beat);    // 同桌坐得比桌子远，先画
  drawDesks();            // 两张前台课桌，挡住同桌的下半身
  drawDeskProps();        // 卷子后面散着的笔袋、橡皮、笔
  drawMyPaper(now);
  drawSheet();
  drawMatePaper();
  drawMyHand(now);
  drawEffects(now);
  drawLight();            // 窗光 + 暗角，盖在所有东西上
  drawBeatStrip(beat);    // 四拍条固定在屏幕空间，不参与光照
  if (window.NEKO_FILM) NEKO_FILM(g);
  drawFlash(now);
}

/* ============================================================
   主循环
   ============================================================ */

let pressedOnce = false, releasedOnce = false;

function bot(beat){
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (beat >= t.beat - 0.02){
      keyDown = (t.kind !== 'up');
      hit(t);
      if (t.src && t.src.tap) keyDown = false;   // 单拍：点完就松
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
    penClock();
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
  onPause: () => { state = 'pause'; keyDown = false; if (window.COACH) COACH.hide(); },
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
    ['1', 'ガタ', 'knockLow',  '老师转身 · 下一拍按住（按到 ペラ）'],
    ['2', 'コン', 'knockHigh', '同桌抬头 · 下一拍点一下'],
    ['3', 'ペラ', 'flip',      '她转回去 · 下一拍松开'],
    ['4', 'カリ', 'pen',       '你自己的笔 · 一直在响'],
  ];

  overlay.innerHTML = `
    <h1>听音</h1>
    <p class="sub">三个提示音 + 你自己的笔</p>
    <div class="how">
      ${rows.map(r => `<div><i>${r[0]} ${r[1]}</i><span>${r[3]}</span></div>`).join('')}
    </div>
    <button id="demo">连起来听一遍</button>
    <p class="key">按 1 2 3 4 单听 · 空格 连听</p>
    <p class="note">所有提示音都提前一拍。连听时底鼓是拍子，听到「ガタ」数一下再按。</p>
  `;
  overlay.style.display = '';
  overlay.classList.add('show');

  const play = i => {
    ensure();
    const t0 = Snd.now() + 0.02;
    if (rows[i][2] === 'pen'){
      for (let k = 0; k < 4; k++) Snd.pen(t0 + k * (BEAT / 2));
    } else {
      Snd[rows[i][2]](t0);
    }
  };

  // 先给四拍底鼓，然后：提示 → 下一拍压住 → 笔停 → 提示 → 下一拍松开
  const demo = () => {
    ensure();
    const t0 = Snd.now() + 0.15;
    const B = BEAT, step = B / 2;
    const pen = (fromBeat, toBeat) => {
      for (let k = Math.ceil(fromBeat * 2); k < toBeat * 2; k++) Snd.pen(t0 + k * step);
    };

    for (let k = 0; k <= 8; k++) Snd.kick(t0 + k * B, k % 4 === 0 ? 0.30 : 0.16);

    pen(0, 3);                    // 一直在抄
    Snd.knockLow(t0 + 2 * B);     // 提示落在第 2 拍
    Snd.press(t0 + 3 * B);        // ── 第 3 拍才按（下一拍）
    Snd.flip(t0 + 4 * B);         // 提示：可以松了
    pen(5, 6);                    // ── 第 5 拍笔声回来（下一拍）
    Snd.knockHigh(t0 + 6 * B);    // 提示：同桌
    Snd.press(t0 + 7 * B);        // ── 第 7 拍才按
    pen(8, 9);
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
    if (t.kind === 'up') keyDown = false;
    else keyDown = true;
    hit(t);
  }
  const s = result();
  document.title = 'SELFTEST hits=' + s.hits + ' missed=' + s.miss +
    ' combo=' + bestCombo + ' acc=' + Math.round(s.acc * 100) +
    ' rank=' + s.rank + ' targets=' + s.total +
    ' downs=' + downHits + ' taps=' + tapHits + ' ups=' + upHits +
    ' perfect=' + s.perfect + ' early=' + s.early + ' late=' + s.late +
    ' extra=' + s.extra;
} else {
  requestAnimationFrame(loop);
}

})();
