/* ============================================================
   インターホン —— 家·第 2 关 · 夜（视频门铃）

   门不开。整关只隔着门边的对讲机应付门外的人。
   门铃永远只有一种声音；门铃之后 0.22 秒的那个小尾巴才说明是谁：

     ピッ     scan   宅配    → 下一拍点一下空格（応答）
     チャラ   keys   管理人  → 下一拍按住空格（通話），听到ツー再松
     サラサラ paper  訪問販売 → 下一拍什么都别按（假动作）
     mrrp     cat    猫      → 下一拍按 A，把猫按住

   场景是 art/room-frame-960.png 的 1:1 竖切片：
   左边的墙上画一台对讲机，门玻璃上有门外人的剪影，
   右上角是一块 CRT 监视器；猫在门口和床边之间跑。
   所有提示音都在动作的前一拍（和 半額 / 合わせ 同一条规矩）。
   ============================================================ */
(() => {
'use strict';

const canvas = document.getElementById('c');
const g = canvas.getContext('2d');
g.imageSmoothingEnabled = false;

const W = 960, H = 540;

/* ---------- 参数 ---------- */
const QP = new URLSearchParams(location.search);
const NO_AUDIO = QP.get('noaudio') === '1';
const BOT      = QP.get('bot') === '1';
const AUTO     = QP.get('auto') === '1';
const DEBUG    = QP.get('debug') === '1';
const SOUNDS   = QP.get('sounds') === '1';
const FREEZE   = QP.has('freeze') ? parseFloat(QP.get('freeze')) : null;
const PRESS_AT = QP.has('pressat') ? parseFloat(QP.get('pressat')) : null;
const RELEASE_AT = QP.has('releaseat') ? parseFloat(QP.get('releaseat')) : null;
const CAT_AT   = QP.has('catat') ? parseFloat(QP.get('catat')) : null;
const MISS_AT  = QP.has('missat') ? parseFloat(QP.get('missat')) : null;
const HUD_OFF  = QP.get('hud') === '0';
if (HUD_OFF) document.getElementById('hud').style.display = 'none';
const SEEK_BAR = Math.max(0, Math.min(CHART_INTERCOM.totalBars,
                  parseInt(QP.get('seek') || '0', 10) || 0));

const BEAT  = CHART_INTERCOM.BEAT;
const TOTAL = CHART_INTERCOM.totalBeats;
const HIT_SEC = () => JUDGE.window;

/* ---------- 小工具 ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp  = (a, b, k) => a + (b - a) * k;
const easeOut = k => 1 - Math.pow(1 - k, 3);
const easeInOut = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const nowSec = () => performance.now() / 1000;

function px(x, y, w, h, col){
  g.fillStyle = col;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function roundRect(x, y, w, h, r){
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.lineTo(x + w - rr, y);
  g.quadraticCurveTo(x + w, y, x + w, y + rr);
  g.lineTo(x + w, y + h - rr);
  g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  g.lineTo(x + rr, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - rr);
  g.lineTo(x, y + rr);
  g.quadraticCurveTo(x, y, x + rr, y);
  g.closePath();
}

function fillRound(x, y, w, h, r, col){
  g.fillStyle = col;
  roundRect(x, y, w, h, r);
  g.fill();
}

function txt(str, x, y, size, col, align, font){
  g.fillStyle = col;
  g.font = size + 'px ' + (font || '"Microsoft YaHei", "PingFang SC", sans-serif');
  g.textAlign = align || 'left';
  g.textBaseline = 'middle';
  g.fillText(str, x, y);
}

/* ---------- 场景坐标 ---------- */
const IC = { x: 694, y: 226, w: 96, h: 140 };
const IC_SCR = { x: 705, y: 237, w: 48, h: 36 };
const IC_BTN = { x: 725, y: 333, r: 10 };
const IC_LED = { x: 744, y: 243, r: 2.5 };
const IC_HS  = { x: 762, y: 240, w: 20, h: 82 };

const DOOR_GLASS = { x: 815, y: 168, w: 57, h: 132 };
const DOOR_FOOT  = { x: 846, y: 390 };
const CAT_BASE = { x: 646, y: 512 };
const CAT_DOOR = { x: 830, y: 486 };

const MON = { x: 776, y: 40, w: 172, h: 136 };
const MON_SCR = { x: MON.x + 10, y: MON.y + 8, w: MON.w - 20, h: MON.h - 27 };
const MON_LABEL_Y = MON.y + MON.h - 9;

/* ---------- 谱面铺目标 ---------- */
let TARGETS = [], BY_BEAT = new Map(), PAIR_OF = new Map();
let SPANS = [], FAKES = [], CAT_TARGETS = [], VISIT_CUES = [], FAKE_CUES = [], ALL_CUES = [];
let CAT_TARGETS_HARD = [];

function buildLane(){
  CHART_INTERCOM.use(JUDGE.chartName);

  PAIR_OF = new Map();
  for (const s of CHART_INTERCOM.holdSpans) PAIR_OF.set(s.to, s.from);

  ALL_CUES = CHART_INTERCOM.cues.slice().sort((a, b) => a.cue - b.cue);
  VISIT_CUES = ALL_CUES.filter(c => c.kind === 'delivery' || c.kind === 'manager' || c.kind === 'sales');
  FAKE_CUES  = ALL_CUES.filter(c => c.kind === 'sales');

  TARGETS = CHART_INTERCOM.targets.map((e, i) => ({
    beat: e.beat, kind: e.kind, src: e,
    pairBeat: PAIR_OF.get(e.beat),
    hit: false, done: false, broken: false, i,
  }));
  BY_BEAT = new Map(TARGETS.map(t => [t.beat, t]));

  SPANS = CHART_INTERCOM.holdSpans.map(s => ({
    from: s.from, to: s.to,
    downT: BY_BEAT.get(s.from), upT: BY_BEAT.get(s.to),
  }));
  FAKES = CHART_INTERCOM.fakes.slice();
  CAT_TARGETS = TARGETS.filter(t => t.kind === 'cat');
}

/* ---------- 时钟 / 判定 ---------- */
let state = 'menu';           // menu | play | pause | result
let startAudioT = 0, startPerfT = 0;
let nextEighth = 0;

function songBeat(){
  if (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()) {
    return (Snd.now() - startAudioT) / BEAT;
  }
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

function spanAt(beat){
  for (const s of SPANS){
    if (beat > s.from && beat < s.to) return s;
  }
  return null;
}

function activeHold(beat){
  const s = spanAt(beat);
  return !!s && s.downT.hit && !s.upT.hit && !s.upT.done;
}

/* ---------- 局面计数 ---------- */
let hits = 0, missed = 0, combo = 0, bestCombo = 0, whiffs = 0;
let tapHits = 0, holdHits = 0, releaseHits = 0, catHits = 0;
let skipped = 0;
let lastWhiffBeat = null;
let lastMissAt = -9, catHitAt = -9, catMissAt = -9, keyHitAt = -9;
let effects = [];
let flashColor = null, flashUntil = 0;
let spaceDown = false;
let regrab = false;          // 暂停回来时手里还按着长按：第一次按下算「重新握住」
let catKick = 0;

function hit(t, d){
  JUDGE.judge(d || 0);
  t.hit = true;
  hits++;
  combo++;
  bestCombo = Math.max(bestCombo, combo);
  keyHitAt = nowSec();

  if (t.kind === 'tap') tapHits++;
  else if (t.kind === 'hold') holdHits++;
  else if (t.kind === 'release') releaseHits++;
  else catHits++;

  if (t.kind === 'cat'){
    catHitAt = nowSec();
    catKick = 1;
    effects.push({ kind: 'heart', x: CAT_DOOR.x, y: CAT_DOOR.y - 54, born: nowSec() });
  } else {
    effects.push({ kind: 'ok', x: IC_BTN.x, y: IC_BTN.y - 6, born: nowSec() });
  }

  if (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()){
    const at = Snd.now();
    if (t.kind === 'tap'){ Snd.button(at); Snd.parcel(at + 0.035, 0.9); }
    else if (t.kind === 'hold'){ Snd.button(at); }
    else if (t.kind === 'release'){ Snd.clack(at, 0.9); }
    else { Snd.scoop(at, 1); }
  }
}

function whiff(){
  combo = 0;
  whiffs++;
  JUDGE.countExtra();
  lastWhiffBeat = songBeat();
  flash('bad', 0.13);
  effects.push({ kind: 'cross', x: IC_BTN.x, y: IC_BTN.y - 4, born: nowSec() });
  if (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()) Snd.swish(Snd.now());
}

function miss(t){
  if (t.done) return;
  t.done = true;
  missed++;
  JUDGE.countMiss();
  combo = 0;
  lastMissAt = nowSec();
  flash('bad', 0.18);
  if (t.kind === 'cat'){
    catMissAt = nowSec();
    effects.push({ kind: 'cross', x: CAT_DOOR.x, y: CAT_DOOR.y - 44, born: nowSec() });
    if (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()) Snd.meow(Snd.now(), 'yowl');
  } else {
    effects.push({ kind: 'cross', x: IC_BTN.x, y: IC_BTN.y - 4, born: nowSec() });
    if (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()) Snd.buzz(Snd.now());
  }

  /* 长按没按下去，后面的松开也就没有意义了：一起算漏 */
  if (t.kind === 'hold' && t.pairBeat != null){
    const up = BY_BEAT.get(t.pairBeat);
    if (up && !up.done && !up.hit){
      up.done = true; up.broken = true;
      missed++;
      JUDGE.countMiss();
    }
  }
}

function flash(kind, dur){
  const t = nowSec();
  flashColor = kind === 'bad' ? '#e0777f' : '#8fe0cf';
  flashUntil = t + dur;
}

/* ---------- 输入 ---------- */
function onDown(){
  if (state !== 'play') return;
  spaceDown = true;
  const beat = songBeat();
  if (beat < -0.25) return;

  /* 暂停回来时把还按着的长按重新接上，不算空按；
     不在长按里的第一次按下，就按普通判定走 */
  if (regrab){
    regrab = false;
    if (activeHold(beat)) return;
  }

  /* 已经在通話中再按一下：空按，不打断长按 */
  if (activeHold(beat)){ whiff(); return; }

  const n = nearest(beat, ['tap', 'hold']);
  if (n) hit(n.t, n.d);
  else whiff();
}

function onUp(){
  if (state !== 'play') return;
  spaceDown = false;
  const beat = songBeat();
  if (beat < -0.25) return;

  const n = nearest(beat, ['release']);
  if (n){
    const d = BY_BEAT.get(n.t.pairBeat);
    if (d && d.hit) hit(n.t, n.d);
    return;
  }

  /* 提前松手：后面的松开判定作废，算一个漏 */
  const s = spanAt(beat);
  if (s && s.downT.hit && !s.upT.hit && !s.upT.done){
    /* 暂停回来时手指已经不在空格上了，第一次松手不算提前松 */
    if (regrab){ regrab = false; return; }
    s.upT.done = true; s.upT.broken = true;
    missed++;
    JUDGE.countMiss();
    combo = 0;
    flash('bad', 0.2);
    effects.push({ kind: 'cross', x: IC_BTN.x, y: IC_BTN.y - 4, born: nowSec() });
    if (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()) Snd.lineOff(Snd.now(), 0.9);
  }
}

function onCat(){
  if (state !== 'play') return;
  const beat = songBeat();
  if (beat < -0.25) return;
  const n = nearest(beat, ['cat']);
  if (n) hit(n.t, n.d);
  else whiff();
}

/* ---------- 音频调度 ---------- */
const ROOTS = [110.00, 87.31, 130.81, 98.00];      // Am F C G
const DRONE = [196.00, 174.61, 261.63, 196.00];

function schedule(){
  if (NO_AUDIO || typeof Snd === 'undefined' || !Snd.isReady()) return;
  const horizon = Snd.now() + 0.20;
  while (startAudioT + (nextEighth * 0.5) * BEAT < horizon){
    const beat = nextEighth * 0.5;
    scheduleBeat(beat, startAudioT + beat * BEAT);
    nextEighth++;
  }
}

function scheduleBeat(beat, at){
  const sec = CHART_INTERCOM.sectionAtBeat(beat);
  const bar = Math.floor(beat / 4);
  const inBar = beat - bar * 4;

  /* 夜的铺底：很轻的底鼓、踩镲、一小节一根贝斯 */
  if (inBar === 0){
    Snd.kick(at, 0.30);
    Snd.bass(at, ROOTS[bar % 4], BEAT * 2.4, 0.11);
    if (bar === 31) Snd.bass(at, 98, BEAT * 2.6, 0.13);
  }
  if (inBar === 2) Snd.kick(at, 0.20);
  if (inBar === 1 || inBar === 3) Snd.hat(at, 0.20);
  if (inBar === 0 && sec.name !== 'intro' && sec.bar === bar){
    Snd.hat(at, 0.8, true);
  }

  /* 门铃 / 那一个人的小尾巴 / 猫 */
  const c = CHART_INTERCOM.cueMap.get(beat);
  if (c){
    if (c.kind === 'delivery' || c.kind === 'manager' || c.kind === 'sales'){
      Snd.visit(at, c.kind, 1);
      Snd.crt(at, 0.8);
    } else if (c.kind === 'lineoff'){
      Snd.lineOff(at, 0.9);
    } else if (c.kind === 'cat'){
      /* 猫没有门铃：项圈铃落在 cue 这一拍上，后面才是 mrrp。
         不再叠一下底鼓，否则这一声会被埋掉。 */
      Snd.mrrp(at, 0.95);
    }
  }

  /* 动作拍上的环境声：就算漏了，也该听见门外那一下 */
  const acts = CHART_INTERCOM.AT.get(beat);
  if (acts){
    for (const e of acts){
      if (e.kind === 'tap') Snd.rustle(at, 0.22);
      else if (e.kind === 'hold') Snd.tock(at, 0.16);
      else if (e.kind === 'release') Snd.clack(at, 0.55);
      else if (e.kind === 'fake') Snd.rustle(at, 0.26);
      else if (e.kind === 'cat') Snd.rustle(at, 0.30);
    }
  }

  /* 通話的长音：按住那一刻起，线一直通着 */
  if (inBar === 0){
    for (const s of SPANS){
      if (s.from === beat){
        Snd.drone(at, DRONE[bar % 4], (s.to - s.from) * BEAT, 0.028);
      }
    }
  }
}

/* ---------- 重置 / 开始 / 结算 ---------- */
function resetAll(){
  for (const t of TARGETS){
    t.hit = false; t.done = false; t.broken = false;
  }
  effects = [];
  hits = 0; missed = 0; combo = 0; bestCombo = 0; whiffs = 0;
  tapHits = holdHits = releaseHits = catHits = 0;
  skipped = 0;
  lastWhiffBeat = null;
  lastMissAt = catHitAt = catMissAt = keyHitAt = -9;
  flashColor = null; flashUntil = 0;
  spaceDown = false; regrab = false;
  catKick = 0;
  JUDGE.reset();

  const seekBeat = SEEK_BAR * 4;
  for (const t of TARGETS){
    if (t.beat < seekBeat){
      t.hit = true; t.done = true;
      skipped++;
    }
  }
}

function start(){
  if (state === 'play') return;
  buildLane();

  if (!NO_AUDIO && typeof Snd !== 'undefined' && Snd){
    try{
      Snd.init();
      if (Snd.ctx.state === 'suspended') Snd.ctx.resume();
    }catch (_){}
  }

  resetAll();

  const lead = 0.5;
  const seekBeat = SEEK_BAR * 4;
  const nowA = (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()) ? Snd.now() : 0;

  startAudioT = nowA + lead - seekBeat * BEAT;
  startPerfT  = performance.now() / 1000 + lead - seekBeat * BEAT;
  nextEighth  = Math.floor(seekBeat * 2);

  state = 'play';
  hideCue();
  overlay.classList.remove('show');
  if (AUTO || FREEZE != null || PRESS_AT != null || CAT_AT != null || SOUNDS){
    overlay.style.display = 'none';
  }
  updateHUD(songBeat());
}

function finish(){
  state = 'result';
  hideCue();
  showResult();
}

const BEST_KEY = 'neko.best.intercom';
const HARD_NOTE = '困难谱是另一张：长按里也要按猫（空格别松，另一只手按 A），门铃一声接一声。';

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

function statsExtra(){
  return `
      <div><span>宅配 応答</span><b>${tapHits} 次</b></div>
      <div><span>管理人 通話</span><b>${holdHits} 次</b></div>
      <div><span>猫 抓住</span><b>${catHits} 次</b></div>
      <div><span>最多连击</span><b>${bestCombo}</b></div>
      <div><span>判定点</span><b>${TARGETS.length - skipped}</b></div>`;
}

function showResult(){
  const s = JUDGE.summary(TARGETS.length - skipped);
  saveBest(s.rank);

  if (s.rank === 'D'){
    if (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()) Snd.buzz(Snd.now());
    overlay.innerHTML = `
      <h1 class="caught">応接不能</h1>
      <p class="sub">门外的人还在等。下一次先听清是谁，再伸手。</p>
      <div class="stats">
        ${JUDGE.statsHTML(s)}
        ${statsExtra()}
      </div>
      ${JUDGE.calibrateHTML(s)}
      ${DIFF.panelHTML(BEST_KEY, HARD_NOTE)}
      <button id="btn">再来一次</button>
      <button class="ghost" onclick="location.href='hub.html'">回到房间</button>
    `;
  } else {
    overlay.innerHTML = `
      <h1 class="rank rank-${s.rank}">${s.rank}</h1>
      <p class="sub">門の向こうは、静かになった</p>
      <div class="stats">
        ${JUDGE.statsHTML(s)}
        ${statsExtra()}
      </div>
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

/* ---------- DOM ---------- */
const screenEl = document.getElementById('screen');
const overlay  = document.getElementById('overlay');
const secEl    = document.getElementById('sec');
const comboEl  = document.getElementById('combo');
const messEl   = document.getElementById('mess');
const barEl    = document.getElementById('barfill');
const dbgEl    = document.getElementById('dbg');
const cueEl    = document.getElementById('cue');
const cueTagEl = document.getElementById('cueTag');
const cueActEl = document.getElementById('cueAct');
const cueHintEl= document.getElementById('cueHint');
const cueFillEl= document.getElementById('cueFill');

/* ---------- 提示卡 ----------
   动作之前**不显示**这张卡：门外是谁、该怎么做，全靠听门铃后面的小声音
   和看监视器剪影。卡片只在事后说话——
   漏了 / 按错了才写清「是谁 + 该做什么」，当教学，不提前给答案；
   长按中显示「通話中」，那是状态而不是答案。
   否则四个交互会退化成同一道「照卡按」的题。 */
const CUE_TAG = {
  delivery: '宅配',
  manager:  '管理人',
  sales:    '訪問販売',
  lineoff:  '管理人 · ツー',
  cat:      '猫',
};
const CUE_MISS_HINT = {
  tap: '该点一下空格', hold: '该按住空格',
  release: '听到ツー再松', fake: '推销的人：别按', cat: '该按 A 抓住',
};
const CUE_RESULT = {
  tap: '点一下 ✓', hold: '按住 ✓', release: '松手 ✓', fake: '别动 ✓', cat: '抓住 ✓',
};
/* 教学难度才提前给答案：正式难度照旧只靠声音和剪影，
   这张卡只在事后说「该做什么」。 */
const CUE_MAIN = {
  tap: '下一拍 · 点一下', hold: '下一拍 · 按住通话',
  release: '下一拍 · 松手', fake: '下一拍 · 别动',
  cat: '下一拍 · 按 A 抓住',
};
const CUE_TEACH_HINT = {
  tap: '空格，点一下',
  hold: '按住空格，听到「ツー」再松',
  release: '放开空格',
  fake: '这次什么都别按',
  cat: '按 A 把猫按住',
};

let cueShown = '';

function showCue(cls, tag, act, hint, fill){
  if (cueShown !== cls){
    cueEl.className = 'show ' + cls;
    cueShown = cls;
  } else {
    cueEl.className = 'show ' + cls;
  }
  cueTagEl.textContent = tag;
  cueActEl.textContent = act;
  cueHintEl.textContent = hint;
  cueFillEl.style.width = Math.round(clamp(fill, 0, 1) * 100) + '%';
}

function hideCue(){
  if (cueShown === '') return;
  cueEl.className = '';
  cueShown = '';
}

function activeCueAt(beat){
  /* 刚做完、还没过 0.5 拍的那一下优先：事后诊断不能被下一条预告顶掉
     （谱里常有隔一拍就连着来的 cue，比如 C12）。没有正在收尾的，才取最后一条预告。 */
  let young = null;
  for (const q of ALL_CUES){
    if (beat >= q.at && beat < q.at + 0.5) return q;
    if (q.cue <= beat && beat < q.at) young = q;
    if (q.cue > beat) break;
  }
  return young;
}

/* 这一下空按是不是冲着推销的假铃去的（提示音到动作后一点都算） */
function wrongOnFake(c){
  return lastWhiffBeat != null &&
         lastWhiffBeat >= c.cue - 0.15 &&
         lastWhiffBeat <= c.at + 0.35;
}

function cueMissedText(c){
  const t = BY_BEAT.get(c.at);
  if (!t) return null;
  if (t.done && !t.hit) return '漏了 ✕';
  if (t.broken) return '断了 ✕';
  return null;
}

function updateCueCard(beat){
  if (state !== 'play'){ hideCue(); return; }

  const c = activeCueAt(beat);
  const hold = activeHold(beat);

  if (c){
    const cell = c.cell;               // tap/hold/release/fake/cat
    const young = beat < c.at;

    if (!young && beat < c.at + 0.5){
      /* 动作那一拍：成功由画面自己说话，只有失败才写字。
         这是事后教学，只在「教学」难度出现；正式难度要保持
         「门外是谁全靠听」的题面，失败也只用声音和画面告诉你。 */
      if (JUDGE.diff !== 'tutorial'){
        hideCue();
      } else if (c.kind === 'sales'){
        const wrong = wrongOnFake(c);
        if (wrong) showCue('bad', CUE_TAG[c.kind], '按错了 ✕', CUE_MISS_HINT.fake, 1);
        else       showCue('fake', CUE_TAG[c.kind], CUE_RESULT.fake, '', 1);
        return;
      } else {
        const missedTxt = cueMissedText(c);
        if (missedTxt){
          showCue('bad', CUE_TAG[c.kind], missedTxt, CUE_MISS_HINT[cell], 1);
          return;
        }
        /* 没失败就不写字，而且不能把长按中的「通話中」卡顶掉
           （困难谱的长按里会塞猫，猫的判定拍正好落在按住中间）。 */
        hideCue();
      }
    }

    if (young){
      /* 正式难度：动作之前不写字，门外是谁靠门铃后面的小声音和监视器剪影去认。
         教学难度：这里提前写清这一拍按什么，让手先跟上。 */
      if (JUDGE.diff === 'tutorial'){
        showCue(cell, CUE_TAG[c.kind], CUE_MAIN[cell], CUE_TEACH_HINT[cell],
          (beat - c.cue) / Math.max(0.001, c.at - c.cue));
        return;
      }
      hideCue();
    }
  }

  if (hold){
    const s = SPANS.find(x => x.from <= beat && beat < x.to && x.downT.hit);
    if (s){
      const left = Math.max(0, s.to - beat);
      showCue('hold', '通話中', '别松开',
        '听到「ツー」再松 · 还有 ' + left.toFixed(1) + ' 拍',
        (beat - s.from) / (s.to - s.from));
      return;
    }
  }

  if (beat < 4){
    if (JUDGE.diff === 'tutorial'){
      showCue('fake', '前奏', '先听门铃',
        '门铃之后的小声音才是「是谁」', clamp(beat / 4, 0, 1));
      return;
    }
    hideCue();
    return;
  }

  hideCue();
}

/* ---------- 监视器状态 ---------- */
function latestVisitCue(beat){
  let c = null;
  for (const q of VISIT_CUES){
    if (q.cue <= beat) c = q;
    else break;
  }
  return c;
}

function monitorState(beat){
  const c = latestVisitCue(beat);
  if (!c) return { on: false, type: null };

  const tgt = BY_BEAT.get(c.at);
  const span = c.kind === 'manager' ? SPANS.find(s => s.from === c.at) : null;
  let status = 'wait';
  let end = c.at + 1.0;

  if (c.kind === 'delivery'){
    if (tgt && tgt.hit) status = 'ok';
    else if (tgt && tgt.done) status = 'miss';
    end = c.at + 1.15;
  } else if (c.kind === 'manager'){
    end = c.at + 1.2;
    if (span){
      if (span.downT.hit && !span.upT.hit && !span.upT.done){
        status = 'call';
        end = span.upT.beat + 0.55;
      } else if (span.downT.hit && span.upT.hit){
        status = 'done';
        end = span.upT.beat + 0.7;
      } else if (span.downT.hit && span.upT.done && !span.upT.hit){
        status = 'miss';
        end = span.upT.beat + 0.6;
      } else if (tgt && tgt.done){
        status = 'miss';
      }
    }
  } else {                                   // sales
    if (beat >= c.at){
      const wrong = wrongOnFake(c);
      status = wrong ? 'wrong' : 'ignored';
      end = c.at + (wrong ? 1.25 : 1.7);
    }
  }

  /* 下一个人/猫已经在门外了，就别再把上一个人的画面留在屏上：
     cue 一到就收。通話中（长按）除外 —— 那通线还连着，屏幕得亮着。 */
  if (status !== 'call'){
    for (const q of ALL_CUES){
      if (q.kind === 'lineoff') continue;              // 同一次通話的「ツー」，不是新人
      if (q.cue > c.cue && q.cue < end){ end = q.cue; break; }
    }
  }

  if (beat < c.cue || beat > end) return { on: false, type: null };

  const onK = clamp((beat - c.cue) / 0.16, 0, 1);
  const leave = clamp((end - beat) / 0.45, 0, 1);
  return {
    on: true, type: c.kind, c, status, tgt, span,
    phase: beat < c.at ? 'ring' : 'live',
    onK, leave,
    young: beat - c.cue,
  };
}

/* ---------- 猫 ---------- */
function catNeighbors(beat){
  let prev = null, next = null;
  for (const t of CAT_TARGETS){
    if (t.beat <= beat) prev = t;
    else { next = t; break; }
  }
  return { prev, next };
}

const GRAB_DUR = 0.55;     // 抓住之后提着挣扎一下的拍数
const YOWL_DUR = 0.95;     // 漏掉后在门口叫的拍数
const STAY_GAP = 4;        // 下一次猫叫在这个拍数内：抓完就守在门口，不来回跑

function catAnim(beat, t){
  const { prev, next } = catNeighbors(beat);

  /* 1) 抓住了：一只手从右下角伸过来，按在猫后颈上；猫抬爪挣两下、被按稳
     （不缩成一团、不消失，也不把猫整个提走——它还在门口，只是被按住） */
  if (prev && prev.hit){
    const age = beat - prev.beat;
    if (age >= 0 && age < GRAB_DUR){
      const k = age / GRAB_DUR;
      const lift = Math.sin(Math.PI * clamp(k * 1.4, 0, 1)) * 6;
      return {
        x: CAT_DOOR.x + Math.sin(age * 30) * 1.5, y: CAT_DOOR.y, air: lift,
        alpha: 1, visible: true, dir: 1,
        pose: { mode: 'action', sig: 'third', phase: clamp(k * 1.6, 0, 1) },
        atDoor: true,
        grab: Math.min(1, age * 9) * (1 - clamp((k - 0.72) / 0.28, 0, 1)),
      };
    }
  }

  /* 2) 叫过、还没判定的那一小段：先在门口站住，别在判定窗口里跳回床边 */
  if (prev && !prev.done && !prev.hit && beat >= prev.beat && beat - prev.beat < 0.9){
    return {
      x: CAT_DOOR.x, y: CAT_DOOR.y, air: 0, alpha: 1, visible: true, dir: 1,
      pose: { mode: 'signal', sig: 'tap', phase: 0.75 },
      atDoor: true, grab: 0,
    };
  }

  /* 3) 漏掉了：在门口大声叫，尾巴炸开（叫完再走） */
  if (prev && prev.done && !prev.hit){
    const age = beat - prev.beat;
    if (age >= 0 && age < YOWL_DUR){
      return {
        x: CAT_DOOR.x + Math.sin(age * 24) * 1.5, y: CAT_DOOR.y, air: 0,
        alpha: 1, visible: true, dir: 1,
        pose: { mode: 'action', sig: 'third', phase: (age * 2.2) % 1 },
        atDoor: true, grab: 0,
      };
    }
  }

  /* 4) 下一次猫叫：提前两拍走过去；刚抓完且下一次很近，就守在门口等 */
  if (next){
    const recent = prev && (prev.hit || prev.done) &&
                   (next.beat - prev.beat) <= STAY_GAP;
    const startMove = next.beat - 2;
    const arrive = next.beat - 1;
    if (!recent && beat >= startMove && beat < arrive){
      const k = easeInOut(clamp((beat - startMove) / (arrive - startMove), 0, 1));
      return {
        x: lerp(CAT_BASE.x, CAT_DOOR.x, k), y: lerp(CAT_BASE.y, CAT_DOOR.y, k),
        air: 0, alpha: 1, visible: true, dir: 1,
        pose: { mode: 'move', gait: 'walk', phase: ((beat - startMove) * 1.6) % 1 },
        atDoor: false, grab: 0,
      };
    }
    if (beat >= arrive && beat < next.beat){
      return {
        x: CAT_DOOR.x, y: CAT_DOOR.y, air: 0, alpha: 1, visible: true, dir: 1,
        pose: { mode: 'signal', sig: 'tap', phase: clamp((beat - arrive) / (next.beat - arrive), 0, 1) },
        atDoor: true, grab: 0,
      };
    }
  }

  /* 5) 抓完 / 叫完：走回床边；下一次太近就留在门口 */
  if (prev && (prev.hit || (prev.done && !prev.hit))){
    const from = prev.beat + (prev.hit ? GRAB_DUR : YOWL_DUR);
    if (beat >= from){
      if (next && next.beat - prev.beat <= STAY_GAP){
        return {
          x: CAT_DOOR.x, y: CAT_DOOR.y, air: 0, alpha: 1, visible: true, dir: 1,
          pose: { mode: 'signal', sig: 'tap', phase: 0.5 }, atDoor: true, grab: 0,
        };
      }
      if (!next || beat < next.beat - 2){
        const k = clamp((beat - from) / 1.1, 0, 1);
        return {
          x: lerp(CAT_DOOR.x, CAT_BASE.x, easeInOut(k)),
          y: lerp(CAT_DOOR.y, CAT_BASE.y, easeInOut(k)),
          air: 0, alpha: 1, visible: true, dir: -1,
          pose: { mode: 'move', gait: 'walk', phase: ((beat - from) * 1.6) % 1 },
          atDoor: false, grab: 0,
        };
      }
    }
  }

  return {
    x: CAT_BASE.x, y: CAT_BASE.y, air: 0, alpha: 1,
    visible: true, dir: -1, pose: { mode: 'idle' }, atDoor: false, grab: 0,
  };
}

/* 抓猫的手：从画面下缘伸进来，袖子 + 袖口 + 一只手，落在猫后颈上。
   grab 是 catAnim 给的透明度，松手时淡出。
   手比猫头略小一点，指头朝猫的前侧弯过去 —— 是按住，不是把猫提走。 */
function limbPx(x0, y0, x1, y1, w, col){
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) * 1.6));
  const h = Math.floor(w / 2);
  g.fillStyle = col;
  for (let i = 0; i <= n; i++){
    const x = Math.round(x0 + (x1 - x0) * i / n) - h;
    const y = Math.round(y0 + (y1 - y0) * i / n) - h;
    g.fillRect(x, y, w, w);
  }
}

function ellipsePx(cx, cy, rx, ry, col){
  g.fillStyle = col;
  for (let y = -ry; y <= ry; y++){
    const k = Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)));
    const half = Math.round(rx * k);
    g.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
  }
}

function drawGrabHand(cat){
  const k = clamp(cat.grab || 0, 0, 1);
  if (k <= 0.01) return;

  const hx = cat.x + 19;                 // 后颈靠背的一侧，不挡脸
  const hy = cat.y - cat.air - 47;
  const sx = 928, sy = 538;              // 画面下缘偏右
  const mx = (sx + hx) / 2 + 9;          // 肘：往外顶一点，手臂才不是一根棍
  const my = (sy + hy) / 2 - 6;

  g.save();
  g.globalAlpha = k;

  /* 上臂 / 前臂（深色家居服） */
  limbPx(sx, sy, mx, my, 21, '#2f2b3c');
  limbPx(mx, my, hx, hy, 13, '#38344a');

  /* 袖口 */
  const wx = lerp(mx, hx, 0.87), wy = lerp(my, hy, 0.87);
  ellipsePx(wx, wy, 7, 6, '#57506a');

  /* 手：深色描边 + 肤色 */
  ellipsePx(hx, hy, 12, 9, '#33261f');
  ellipsePx(hx, hy, 10, 8, '#e0b78f');
  ellipsePx(hx - 1, hy - 2, 7, 4, '#efc79d');       // 手背受光

  /* 三根手指，朝猫的前侧（左）弯下去，露在掌外 */
  for (let i = 0; i < 3; i++){
    const fx = hx - 16 + i * 1;
    const fy = hy - 2 + i * 4;
    fillRound(fx, fy, 9, 4, 2, '#33261f');
    fillRound(fx + 0.5, fy, 8, 3, 1.5, '#dcb08a');
  }

  g.restore();
}

/* ---------- 底图 / 精灵 ---------- */
const plate = new Image();
let plateReady = false;
let plateTried = false;
plate.onload = () => { plateReady = true; };
plate.onerror = () => {
  if (!plateTried){ plateTried = true; plate.src = 'art/room-formal.png'; }
};
plate.src = 'art/room-frame-960.png';

const SHEETS = QP.get('sheets') !== '0';
if (SHEETS && typeof CAT960 !== 'undefined' && CAT960.setSheet){
  const s = new Image();
  s.onload = () => CAT960.setSheet(s);
  s.onerror = () => console.warn('art/cat-sheet.png 未找到，继续用代码猫');
  s.src = 'art/cat-sheet.png';
}

/* ---------- 访客胸像精灵表（art/intercom-visitor-sheet.png） ----------
   3 列 × 2 行：宅配 / 管理人 / 訪問販売 × 睁眼 / 眨眼；单格 200×260。
   图没到或 ?sheets=0 时，退回 drawBust 里代码画的胸像。 */
const VISITORS = { img: null, ready: false };
const VIS_CELL = { w: 200, h: 260 };
const VIS_COL = { delivery: 0, manager: 1, sales: 2 };
if (SHEETS){
  const vi = new Image();
  vi.onload = () => { VISITORS.img = vi; VISITORS.ready = true; };
  vi.onerror = () => console.warn('art/intercom-visitor-sheet.png 未找到，继续用代码胸像');
  vi.src = 'art/intercom-visitor-sheet.png';
}

/** 画一格胸像：cx = 中心 x，bottomY = 底边，dh = 高度 */
function drawVisitor(type, frame, cx, bottomY, dh, alpha){
  const col = VIS_COL[type];
  if (!VISITORS.ready || col === undefined) return false;
  const sw = VIS_CELL.w, sh = VIS_CELL.h;
  const dw = dh * sw / sh;
  g.save();
  if (alpha !== undefined) g.globalAlpha = alpha;
  g.drawImage(VISITORS.img,
              col * sw, frame * sh, sw, sh,
              Math.round(cx - dw / 2), Math.round(bottomY - dh),
              Math.round(dw), Math.round(dh));
  g.restore();
  return true;
}

/** 摄像头顶光 + 暗角：精灵和代码胸像共用 */
function cameraFinish(x, y, w, h){
  const top = g.createLinearGradient(x, y, x, y + h * 0.45);
  top.addColorStop(0, 'rgba(210,230,240,.12)');
  top.addColorStop(1, 'rgba(210,230,240,0)');
  g.fillStyle = top;
  g.fillRect(x, y, w, h * 0.45);

  const vig = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.25,
                                     x + w / 2, y + h / 2, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.42)');
  g.fillStyle = vig;
  g.fillRect(x, y, w, h);
}

/* ---------- 门外人的剪影 ---------- */
function drawDoorSilhouette(mon){
  if (!mon.on) return;
  const k = mon.onK * mon.leave;
  const a = 0.72 * k;
  if (a <= 0.01) return;

  g.save();
  g.beginPath();
  g.rect(DOOR_GLASS.x, DOOR_GLASS.y, DOOR_GLASS.w, DOOR_GLASS.h);
  g.clip();

  const cx = 843.5, headY = 222;

  /* 门外楼道的灯：先让玻璃亮一点，人影才立得住 */
  const glow = g.createRadialGradient(cx, headY + 18, 3, cx, headY + 18, 56);
  glow.addColorStop(0, 'rgba(206,226,240,' + (0.30 * k) + ')');
  glow.addColorStop(0.55, 'rgba(186,208,226,' + (0.13 * k) + ')');
  glow.addColorStop(1, 'rgba(186,208,226,0)');
  g.fillStyle = glow;
  g.fillRect(DOOR_GLASS.x, DOOR_GLASS.y, DOOR_GLASS.w, DOOR_GLASS.h);

  /* 门玻璃上的影子仍是手画的剪影：玻璃只有 57px 宽，把胸像涂黑塞进去
     会变成一块顶满玻璃的方板；这里要的是「帽檐 / 箱子 / 传单」的轮廓，
     不是把监视器的画再贴一遍。精灵版留给监视器和小屏。 */
  const col = 'rgba(18,21,31,' + a + ')';
  const col2 = 'rgba(18,21,31,' + (a * 0.3) + ')';

  /* 两层错位，假装磨砂玻璃后面的软边 */
  for (const [ox, cc] of [[-2, col2], [0.5, col]]){
    g.fillStyle = cc;

    /* 肩膀：斜下去的一块，不是方盒子 */
    g.beginPath();
    g.moveTo(cx + ox - 27, headY + 82);
    g.quadraticCurveTo(cx + ox - 25, headY + 32, cx + ox - 13, headY + 17);
    g.lineTo(cx + ox + 13, headY + 17);
    g.quadraticCurveTo(cx + ox + 25, headY + 32, cx + ox + 27, headY + 82);
    g.closePath();
    g.fill();

    /* 头 + 脖子 */
    g.beginPath();
    g.ellipse(cx + ox, headY, 13, 15, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(cx + ox - 5, headY + 12, 10, 8);

    if (mon.type === 'delivery'){
      g.fillRect(cx + ox - 17, headY - 15, 34, 6);      // 帽子
      g.fillRect(cx + ox - 23, headY - 9, 46, 3);       // 帽檐
      g.fillRect(cx + ox - 6, headY - 22, 13, 4);       // 帽顶
      g.fillRect(cx + ox + 13, headY + 46, 20, 36);     // 箱子
      g.fillRect(cx + ox + 17, headY + 42, 12, 6);
    } else if (mon.type === 'manager'){
      g.fillRect(cx + ox - 14, headY - 13, 29, 4);      // 分头
      g.fillRect(cx + ox - 17, headY - 15, 37, 2);
      g.fillRect(cx + ox - 2, headY + 44, 4, 30);       // 领带
      for (let i = 0; i < 3; i++){
        g.fillRect(cx + ox - 19 + i * 5, headY + 56, 3, 3);  // 钥匙
      }
      g.fillRect(cx + ox + 25, headY + 48, 3, 14);      // 手垂着
    } else {
      g.fillRect(cx + ox - 25, headY - 19, 50, 4);      // 帽檐
      g.fillRect(cx + ox - 14, headY - 29, 28, 11);     // 帽顶
      g.fillRect(cx + ox + 19, headY + 34, 17, 40);     // 包
      g.fillRect(cx + ox + 21, headY + 28, 14, 9);      // 传单
      g.fillRect(cx + ox + 4, headY + 52, 6, 16);       // 抬手在敲门
    }
  }

  /* 楼道灯从背后打过来：给影子留一道 1px 亮边。
     只描两侧和头，不描肩顶——那条线会横过下巴。 */
  g.strokeStyle = 'rgba(202,222,236,' + (0.20 * k) + ')';
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(cx, headY, 13, 15, 0, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(cx - 27, headY + 82);
  g.quadraticCurveTo(cx - 25, headY + 32, cx - 13, headY + 17);
  g.moveTo(cx + 13, headY + 17);
  g.quadraticCurveTo(cx + 25, headY + 32, cx + 27, headY + 82);
  g.stroke();

  /* 磨砂的一层雾 + 玻璃竖缝 */
  g.fillStyle = 'rgba(210,226,238,' + (0.05 * k) + ')';
  g.fillRect(DOOR_GLASS.x, DOOR_GLASS.y, DOOR_GLASS.w, DOOR_GLASS.h);
  g.fillStyle = 'rgba(255,255,255,' + (0.05 * k) + ')';
  g.fillRect(DOOR_GLASS.x + 8, DOOR_GLASS.y, 2, DOOR_GLASS.h);
  g.restore();
}

/* ---------- 传单从门缝塞进来 ---------- */
function drawSlip(beat){
  let c = null;
  for (const q of FAKE_CUES){
    if (q.at <= beat) c = q;
    else break;
  }
  if (!c) return;
  const age = beat - c.at;
  if (age < 0 || age > 1.9) return;

  const slide = easeOut(clamp(age / 0.30, 0, 1));
  const fade = 1 - clamp((age - 1.25) / 0.65, 0, 1);
  if (fade <= 0) return;

  const x = DOOR_FOOT.x - 12;
  const y = DOOR_FOOT.y + 2 + slide * 8;

  g.save();
  g.globalAlpha = fade;
  px(x + 2, y + 3, 25, 31, 'rgba(0,0,0,.28)');
  g.save();
  g.translate(x, y);
  g.rotate(0.12);
  px(0, 0, 24, 30, '#ece2ca');
  px(0, 0, 24, 5, '#b5483c');
  for (let i = 0; i < 3; i++) px(3, 10 + i * 6, 18 - i * 3, 1, '#8a7a63');
  px(3, 23, 9, 2, '#b5483c');
  g.restore();

  if (wrongOnFake(c)){
    g.strokeStyle = '#e0777f';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x + 4, y + 6); g.lineTo(x + 22, y + 26);
    g.moveTo(x + 22, y + 6); g.lineTo(x + 4, y + 26);
    g.stroke();
  }
  g.restore();
}

/* ---------- 对讲机 ---------- */
function drawPanel(beat, t, mon){
  const hold = activeHold(beat);
  const ring = mon.on && mon.phase === 'ring';
  const call = mon.on && mon.status === 'call';
  const pressed = spaceDown || (mon.on && mon.status === 'ok' && nowSec() - keyHitAt < 0.25);

  /* 墙上的暖光 */
  if (mon.on){
    const gr = g.createRadialGradient(IC.x + IC.w / 2, IC.y + 40, 4,
                                      IC.x + IC.w / 2, IC.y + 40, 120);
    const col = call ? '143,224,207' : ring ? '232,201,138' : '224,168,106';
    gr.addColorStop(0, 'rgba(' + col + ',.15)');
    gr.addColorStop(1, 'rgba(' + col + ',0)');
    g.fillStyle = gr;
    g.fillRect(IC.x - 120, IC.y - 90, IC.w + 240, IC.h + 180);
  }

  /* 影子 */
  px(IC.x + 6, IC.y + 7, IC.w, IC.h, 'rgba(20,12,10,.28)');

  /* 机身：比墙亮一档的旧米色，左缘接灯、右缘接门的冷光 */
  px(IC.x, IC.y, IC.w, IC.h, '#c5b7a0');
  const bodyShade = g.createLinearGradient(IC.x, IC.y, IC.x + IC.w, IC.y + IC.h);
  bodyShade.addColorStop(0, 'rgba(255,222,174,.16)');
  bodyShade.addColorStop(0.42, 'rgba(255,214,164,.02)');
  bodyShade.addColorStop(1, 'rgba(110,138,170,.10)');
  g.fillStyle = bodyShade;
  g.fillRect(IC.x, IC.y, IC.w, IC.h);
  px(IC.x, IC.y, IC.w, 2, '#ddcfba');
  px(IC.x, IC.y, 2, IC.h, '#d8cab5');
  px(IC.x, IC.y + IC.h - 2, IC.w, 2, '#9d8f7c');
  px(IC.x + IC.w - 2, IC.y, 2, IC.h, '#ab9c86');
  px(IC.x + IC.w - 6, IC.y + 2, 4, IC.h - 4, 'rgba(120,100,78,.14)');
  /* 面板四角的固定螺丝 */
  for (const [sx, sy] of [[IC.x + 5, IC.y + 5], [IC.x + IC.w - 6, IC.y + 5],
                          [IC.x + 5, IC.y + IC.h - 6], [IC.x + IC.w - 6, IC.y + IC.h - 6]]){
    px(sx - 2, sy - 2, 4, 4, 'rgba(70,58,46,.35)');
    px(sx - 1, sy - 1, 2, 2, '#8f806c');
    px(sx - 1, sy - 1, 1, 1, 'rgba(236,222,196,.45)');
  }

  /* 屏幕的黑边 + 上缘的一道倒角高光 */
  px(IC_SCR.x - 3, IC_SCR.y - 3, IC_SCR.w + 6, IC_SCR.h + 6, '#241f1a');
  px(IC_SCR.x - 2, IC_SCR.y - 2, IC_SCR.w + 4, IC_SCR.h + 4, '#322c25');
  px(IC_SCR.x - 2, IC_SCR.y - 2, IC_SCR.w + 4, 1, 'rgba(224,206,176,.32)');
  px(IC_SCR.x, IC_SCR.y, IC_SCR.w, IC_SCR.h, '#0c1214');

  /* 小屏内容：门外人的剪影 / 状态 */
  if (mon.on){
    drawBust(IC_SCR.x + 2, IC_SCR.y + 2, IC_SCR.w - 4, IC_SCR.h - 4, mon.type, t, true);
    drawScreenScan(IC_SCR.x, IC_SCR.y, IC_SCR.w, IC_SCR.h, 0.18);

    if (mon.status === 'ok'){
      drawCheck(IC_SCR.x + IC_SCR.w - 9, IC_SCR.y + IC_SCR.h - 7, 7, '#8fe0cf');
    } else if (mon.status === 'call'){
      g.strokeStyle = '#8fe0cf'; g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i <= 24; i++){
        const xx = IC_SCR.x + 4 + i;
        const yy = IC_SCR.y + IC_SCR.h - 6 + Math.sin(i * 0.7 + t * 8) * 2.2;
        if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
      }
      g.stroke();
    } else if (mon.status === 'wrong' || mon.status === 'miss'){
      drawCross(IC_SCR.x + IC_SCR.w - 9, IC_SCR.y + IC_SCR.h - 7, 6, '#e0777f');
    }
  } else {
    /* 待机：一个很淡的红点 */
    px(IC_SCR.x + 4, IC_SCR.y + IC_SCR.h - 7, 2, 2, 'rgba(176,70,70,.55)');
    drawScreenScan(IC_SCR.x, IC_SCR.y, IC_SCR.w, IC_SCR.h, 0.10);
  }

  /* 屏幕玻璃上的一道斜反光：任何状态下都有一点，才有「玻璃」的质感 */
  g.save();
  g.beginPath(); g.rect(IC_SCR.x, IC_SCR.y, IC_SCR.w, IC_SCR.h); g.clip();
  g.globalAlpha = 0.10;
  g.fillStyle = '#dfeef6';
  g.beginPath();
  g.moveTo(IC_SCR.x + 3, IC_SCR.y + 1);
  g.lineTo(IC_SCR.x + 15, IC_SCR.y + 1);
  g.lineTo(IC_SCR.x + 6, IC_SCR.y + IC_SCR.h - 1);
  g.lineTo(IC_SCR.x - 4, IC_SCR.y + IC_SCR.h - 1);
  g.closePath(); g.fill();
  g.globalAlpha = 1;
  g.restore();

  /* 喇叭孔 */
  for (let row = 0; row < 4; row++){
    for (let col = 0; col < 7; col++){
      px(IC.x + 12 + col * 4, IC.y + 58 + row * 4, 1, 1, 'rgba(60,48,38,.42)');
    }
  }

  /* 应答按钮 */
  const bx = IC_BTN.x, by = IC_BTN.y, br = IC_BTN.r - (pressed ? 1 : 0);
  if (ring){
    const pulse = 0.5 + 0.5 * Math.sin(t * 9);
    g.strokeStyle = 'rgba(232,201,138,' + (0.25 + 0.45 * pulse) + ')';
    g.lineWidth = 2;
    g.beginPath(); g.arc(bx, by, br + 5 + pulse * 3, 0, Math.PI * 2); g.stroke();
  }
  g.fillStyle = call ? '#3f8f7e' : ring ? '#b5483c' : pressed ? '#a89a83' : '#d8ccb8';
  g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)';
  g.beginPath(); g.arc(bx - 2, by - 2, br * 0.55, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(60,46,36,.4)';
  g.lineWidth = 1;
  g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.stroke();

  /* LED */
  const led = mon.on ? (ring ? '#e8a04a' : '#8fe0cf') : '#5b4a3c';
  px(IC_LED.x - 2, IC_LED.y - 2, 5, 4, '#3a3028');
  px(IC_LED.x - 1, IC_LED.y - 1, 3, 2, led);
  if (mon.on){
    g.globalAlpha = 0.25 + 0.2 * Math.sin(t * 7);
    px(IC_LED.x - 4, IC_LED.y - 3, 9, 6, led);
    g.globalAlpha = 1;
  }

  /* 听筒 */
  drawHandset(hold, t);
}

function drawHandset(hold, t){
  const x = IC_HS.x, y = IC_HS.y, w = IC_HS.w, h = IC_HS.h;

  /* 听筒挂着的底座 / 挂钩 */
  px(x - 2, y + h - 10, w + 4, 6, '#b3a58e');
  px(x + 1, y + 12, w - 2, h - 24, 'rgba(70,54,42,.18)');

  g.save();
  if (hold){
    g.translate(x + 4, y - 15);
    g.rotate(-0.26);
  } else {
    g.translate(x, y);
  }

  /* 听筒本体：上下两块厚，中间一条细；先垫一层落影，别让它贴死在面板上 */
  fillRound(2, 3, w, 15, 6, 'rgba(24,14,10,.20)');
  fillRound(2, h - 13, w, 15, 6, 'rgba(24,14,10,.20)');
  fillRound(0, 0, w, 15, 6, '#d8cab4');
  fillRound(0, h - 15, w, 15, 6, '#d8cab4');
  px(6, 12, w - 12, h - 24, '#c9bba4');
  px(1, 2, w - 2, 2, '#e9ddc9');
  px(1, 3, w - 2, 1, 'rgba(255,238,210,.55)');
  px(1, h - 16, w - 2, 2, '#e9ddc9');
  px(0, 0, 2, 15, '#ab9d88');
  px(0, h - 15, 2, 15, '#ab9d88');
  px(0, 0, 1, 15, 'rgba(255,228,190,.35)');

  /* 送话口 / 受话口的细缝 */
  for (let i = 0; i < 3; i++){
    px(4 + i * 4, 5, 3, 1, 'rgba(60,48,38,.45)');
    px(4 + i * 4, h - 7, 3, 1, 'rgba(60,48,38,.45)');
  }
  g.restore();

  /* 电话线：从听筒底到机身底 */
  g.strokeStyle = '#6b5a48';
  g.lineWidth = 1;
  g.beginPath();
  if (hold){
    g.moveTo(x + 6, y + h - 12);
    g.bezierCurveTo(x - 12, y + h + 4, x - 18, IC.y + IC.h - 10, IC.x + IC.w - 12, IC.y + IC.h - 8);
  } else {
    g.moveTo(x + w / 2, y + h);
    g.bezierCurveTo(x + 4, y + h + 16, x + 20, IC.y + IC.h - 6, IC.x + IC.w - 10, IC.y + IC.h - 6);
  }
  g.stroke();

  /* 通話时听筒旁边亮一下 */
  if (hold){
    g.globalAlpha = 0.20 + 0.12 * Math.sin(t * 5);
    px(x + 4, y - 18, w, h, '#8fe0cf');
    g.globalAlpha = 1;
  }
}

/* ---------- 监视器 ---------- */
function drawMonitor(beat, t, mon){
  const M = MON;

  px(M.x + 5, M.y + 6, M.w, M.h, 'rgba(0,0,0,.38)');
  px(M.x, M.y, M.w, M.h, '#10121a');
  px(M.x, M.y, M.w, 2, '#2a2d3a');
  px(M.x, M.y + M.h - 2, M.w, 2, '#080a10');
  px(M.x, M.y, 2, M.h, '#22252f');
  px(M.x + M.w - 2, M.y, 2, M.h, '#080a10');

  /* 内屏 */
  px(MON_SCR.x - 3, MON_SCR.y - 3, MON_SCR.w + 6, MON_SCR.h + 6, '#05070a');
  px(MON_SCR.x, MON_SCR.y, MON_SCR.w, MON_SCR.h, '#0a1014');

  if (mon.on){
    const age = mon.young;
    if (age < 0.14){
      /* 开机：几条横条滚一下，别用随机数，freeze 截图要稳定 */
      for (let i = 0; i < 6; i++){
        const yy = MON_SCR.y + 6 + i * 17;
        px(MON_SCR.x, yy, MON_SCR.w, 5 + (i % 2) * 4,
           'rgba(190,210,220,' + (0.18 - i * 0.02) + ')');
      }
    } else {
      drawBust(MON_SCR.x, MON_SCR.y, MON_SCR.w, MON_SCR.h, mon.type, t, false);
      drawMonitorStatus(mon, t);
      drawScreenScan(MON_SCR.x, MON_SCR.y, MON_SCR.w, MON_SCR.h, 0.13);
    }

    /* 玻璃反光 */
    g.globalAlpha = 0.07;
    g.fillStyle = '#dce8f2';
    g.beginPath();
    g.moveTo(MON_SCR.x + 10, MON_SCR.y);
    g.lineTo(MON_SCR.x + 54, MON_SCR.y);
    g.lineTo(MON_SCR.x + 22, MON_SCR.y + MON_SCR.h);
    g.lineTo(MON_SCR.x, MON_SCR.y + MON_SCR.h);
    g.closePath(); g.fill();
    g.globalAlpha = 1;
  } else {
    /* 待机：暗屏、很淡的红点、扫描线 */
    px(MON_SCR.x + MON_SCR.w - 12, MON_SCR.y + MON_SCR.h - 12, 3, 3, 'rgba(176,70,70,.5)');
    drawScreenScan(MON_SCR.x, MON_SCR.y, MON_SCR.w, MON_SCR.h, 0.08);
    txt('no signal', MON_SCR.x + 8, MON_SCR.y + MON_SCR.h - 12, 8,
        'rgba(150,160,175,.22)', 'left', '"Consolas", monospace');
  }

  /* 底部标签条 */
  px(M.x, M.y + M.h - 16, M.w, 16, '#15161f');
  px(M.x, M.y + M.h - 16, M.w, 1, '#2a2d3a');
  txt('MONITOR', M.x + 12, MON_LABEL_Y, 8, '#7d8496', 'left', '"Consolas", monospace');
  txt('23:48', M.x + M.w - 12, MON_LABEL_Y, 8, '#7d8496', 'right', '"Consolas", monospace');
  px(M.x + 4, MON_LABEL_Y - 2, 3, 3, mon.on ? '#8fe0cf' : '#3b3a44');

  /* 屏外右上角的一点点信号灯 */
  if (mon.on && mon.phase === 'ring'){
    const pulse = 0.5 + 0.5 * Math.sin(t * 10);
    px(M.x + M.w - 6, M.y + 4, 2, 2, 'rgba(232,201,138,' + (0.3 + 0.6 * pulse) + ')');
  }
}

function drawMonitorStatus(mon, t){
  const sx = MON_SCR.x, sy = MON_SCR.y, sw = MON_SCR.w, sh = MON_SCR.h;
  const barY = sy + sh - 22;

  /* 时间戳 */
  txt('23:48', sx + 6, sy + 8, 8, 'rgba(190,205,215,.55)', 'left', '"Consolas", monospace');
  if (Math.floor(t * 2) % 2 === 0){
    px(sx + 38, sy + 5, 3, 3, 'rgba(200,70,70,.8)');
  }

  const labels = {
    wait:    ['呼び出し中', '#e8c98a'],
    ok:      ['置き配 OK', '#8fe0cf'],
    call:    ['通話中', '#8fe0cf'],
    done:    ['通話終了', '#9f97b8'],
    ignored: ['応答なし', '#9f97b8'],
    wrong:   ['違う！', '#e0777f'],
    miss:    ['応答なし', '#e0777f'],
  };
  const [base, col] = labels[mon.status] || labels.wait;

  /* 动作之后才把「是谁」写出来：这是学习通道，不是答案。
     cue 到动作之间（wait）只显示「呼び出し中」，门外是谁得靠听和看剪影。 */
  const NAMES = { delivery: '宅配', manager: '管理人', sales: '訪問販売' };
  const label = (mon.status === 'wait' || !NAMES[mon.type])
    ? base : NAMES[mon.type] + ' · ' + base;

  /* 通話的声纹：放在状态条上方，别和字挤在一起 */
  if (mon.status === 'call'){
    g.globalAlpha = 0.55;
    g.strokeStyle = '#8fe0cf'; g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i < sw - 16; i++){
      const xx = sx + 8 + i;
      const env = Math.sin(i / (sw - 16) * Math.PI);
      const yy = barY - 5 + Math.sin(i * 0.55 + t * 7) * 2.6 * env;
      if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  px(sx, barY, sw, 18, 'rgba(4,7,10,.72)');
  txt(label, sx + sw / 2, barY + 11, 10, col, 'center',
      '"Microsoft YaHei", "PingFang SC", sans-serif');

  /* 门铃还在响：按钮旁边画一个很小的铃 */
  if (mon.phase === 'ring'){
    const pulse = 0.5 + 0.5 * Math.sin(t * 9);
    g.strokeStyle = 'rgba(232,201,138,' + (0.4 + 0.5 * pulse) + ')';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(sx + 14, sy + 20, 6 + pulse, -Math.PI * 0.8, Math.PI * 0.8);
    g.stroke();
  }
}

/* ---------- 门外人的上半身 ---------- */
function drawBust(x, y, w, h, type, t, mini){
  if (!type) return;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();

  /* 摄像头画面：冷色底 + 上亮下暗 */
  const bg = g.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, mini ? '#18222c' : '#141d27');
  bg.addColorStop(0.55, '#202c3a');
  bg.addColorStop(1, '#111820');
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);

  /* 有精灵表就贴胸像（闭眼帧和代码版同一个眨眼节奏）。
     按「宽度占 80%、头顶留 5%」贴：摄像头是胸像特写，
     胸以下被画面底和状态条裁掉，脸才看得清。 */
  if (VISITORS.ready && VIS_COL[type] !== undefined){
    const closed = (Math.floor(t * 1.4) % 7 === 0);
    const dh = (w * 0.80) * VIS_CELL.h / VIS_CELL.w;
    drawVisitor(type, closed ? 1 : 0, x + w / 2, y + h * 0.05 + dh, dh);
    cameraFinish(x, y, w, h);
    g.restore();
    return;
  }

  const sx = w / 100, sy = h / 100;
  const R = (ux, uy, uw, uh, col) => {
    g.fillStyle = col;
    g.fillRect(Math.round(x + ux * sx), Math.round(y + uy * sy),
               Math.max(1, Math.round(uw * sx)), Math.max(1, Math.round(uh * sy)));
  };
  const E = (cx, cy, rx, ry, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(x + cx * sx, y + cy * sy, rx * sx, ry * sy, 0, 0, Math.PI * 2);
    g.fill();
  };

  const blink = (Math.floor(t * 1.4) % 7 === 0) ? 1 : 3;
  const skin = type === 'delivery' ? '#c89b76'
             : type === 'manager' ? '#ddb795' : '#cca27e';
  const skinDark = type === 'delivery' ? '#a87f60'
             : type === 'manager' ? '#bd9678' : '#aa8164';

  /* 肩膀 */
  const jacket = type === 'delivery' ? '#2c3a51'
               : type === 'manager' ? '#34323c' : '#5c513f';
  R(12, 76, 76, 30, jacket);
  R(16, 76, 68, 4, type === 'manager' ? '#45434f' : jacket);

  /* 脖子 */
  R(44, 58, 12, 18, skinDark);

  /* 头 */
  E(50, 38, 15, 17, skin);
  E(50, 38, 15, 17, skin);

  /* 耳朵 */
  E(34, 40, 3, 5, skinDark);
  E(66, 40, 3, 5, skinDark);

  if (type === 'delivery'){
    /* 帽子和口罩 */
    R(35, 14, 30, 10, '#26374f');
    R(30, 23, 40, 4, '#1d2c40');
    R(43, 12, 14, 3, '#3a5273');
    R(40, 44, 20, 9, '#e7e2d5');
    R(42, 46, 16, 2, '#c9c3b5');
    /* 眼睛 */
    R(43, 36, 3, blink, '#20202a');
    R(55, 36, 3, blink, '#20202a');
    /* 反光条 */
    R(20, 82, 60, 3, '#c9c4a2');
    R(20, 89, 60, 2, '#8d8a72');
    /* 手里的箱子 */
    R(26, 88, 32, 14, '#b58a55');
    R(26, 88, 32, 2, '#d1a86f');
    R(38, 88, 5, 14, '#d9c18e');
    /* 扫描枪 */
    R(70, 64, 9, 15, '#30343c');
    R(72, 64, 5, 4, '#20242a');
    R(76, 66, 2, 2, '#e0777f');
    g.strokeStyle = 'rgba(224,119,127,.45)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x + 76 * sx, y + 70 * sy);
    g.lineTo(x + 56 * sx, y + 88 * sy);
    g.stroke();
  } else if (type === 'manager'){
    /* 分头、眼镜、领带、钥匙 */
    R(35, 21, 30, 5, '#3a3332');
    R(40, 18, 18, 5, '#2e2828');
    R(44, 24, 12, 6, '#4a4140');
    /* 眼镜 */
    g.strokeStyle = '#c9c4b8';
    g.lineWidth = 1;
    g.strokeRect(x + 42 * sx, y + 34 * sy, 7 * sx, 5 * sy);
    g.strokeRect(x + 53 * sx, y + 34 * sy, 7 * sx, 5 * sy);
    g.beginPath();
    g.moveTo(x + 49 * sx, y + 36 * sy);
    g.lineTo(x + 53 * sx, y + 36 * sy);
    g.stroke();
    R(45, 37, 2, blink, '#20202a');
    R(56, 37, 2, blink, '#20202a');
    /* 白衬衫 + 领带 */
    R(43, 74, 14, 24, '#e4ddce');
    R(47, 74, 6, 20, '#8e3b39');
    R(48, 86, 4, 6, '#6f2c2b');
    /* 钥匙串 */
    g.strokeStyle = '#b7b3a8'; g.lineWidth = 1;
    g.beginPath();
    g.arc(x + 30 * sx, y + 86 * sy, 7 * sx, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 3; i++){
      E(27 + i * 4, 90 + (i % 2) * 2, 2, 3, '#cfcabd');
    }
    /* 胸牌 */
    R(60, 80, 11, 7, '#ddd7c8');
    R(62, 82, 7, 3, '#6b7a88');
  } else {
    /* 渔夫帽、挂绳、包和传单 */
    R(28, 21, 44, 4, '#6e5c45');
    R(35, 10, 30, 12, '#7b684e');
    R(36, 20, 28, 3, '#5b4a37');
    /* 笑脸 */
    R(43, 35, 3, blink, '#20202a');
    R(54, 35, 3, blink, '#20202a');
    R(46, 48, 9, 2, '#7d4f45');
    /* 挂绳 + 牌子 */
    g.strokeStyle = '#b5483c'; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x + 42 * sx, y + 74 * sy);
    g.lineTo(x + 49 * sx, y + 88 * sy);
    g.lineTo(x + 58 * sx, y + 74 * sy);
    g.stroke();
    R(45, 86, 9, 8, '#e6ddc8');
    R(47, 88, 5, 4, '#8a7a63');
    /* 包 */
    R(68, 80, 22, 24, '#5a4a38');
    R(68, 80, 22, 3, '#7a654b');
    R(72, 72, 16, 10, '#e9dfc7');
    R(74, 74, 12, 1, '#a99d86');
    R(74, 77, 9, 1, '#a99d86');
    /* 外套领子 */
    R(35, 72, 12, 10, '#4b422f');
    R(53, 72, 12, 10, '#4b422f');
  }

  /* 摄像头顶光 + 暗角 */
  cameraFinish(x, y, w, h);

  g.restore();
}

function drawScreenScan(x, y, w, h, a){
  g.globalAlpha = a;
  for (let yy = y + 2; yy < y + h; yy += 3){
    px(x, yy, w, 1, '#000000');
  }
  g.globalAlpha = 1;
}

function drawCheck(x, y, s, col){
  g.strokeStyle = col;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - s * 0.45, y);
  g.lineTo(x - s * 0.1, y + s * 0.45);
  g.lineTo(x + s * 0.55, y - s * 0.5);
  g.stroke();
}

function drawCross(x, y, s, col){
  g.strokeStyle = col;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - s * 0.5, y - s * 0.5);
  g.lineTo(x + s * 0.5, y + s * 0.5);
  g.moveTo(x + s * 0.5, y - s * 0.5);
  g.lineTo(x - s * 0.5, y + s * 0.5);
  g.stroke();
}

/* ---------- 效果 ---------- */
function drawEffects(t){
  for (let i = effects.length - 1; i >= 0; i--){
    const e = effects[i];
    const age = t - e.born;
    if (age > 0.65){ effects.splice(i, 1); continue; }
    const k = age / 0.65;

    if (e.kind === 'ok'){
      g.globalAlpha = 1 - k;
      g.strokeStyle = '#8fe0cf';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(e.x, e.y, 6 + k * 20, 0, Math.PI * 2);
      g.stroke();
      drawCheck(e.x, e.y - 2, 9, '#8fe0cf');
      g.globalAlpha = 1;
    } else if (e.kind === 'cross'){
      g.globalAlpha = 1 - k;
      drawCross(e.x, e.y, 12 + k * 6, '#e0777f');
      g.globalAlpha = 1;
    } else if (e.kind === 'heart'){
      g.globalAlpha = (1 - k) * 0.9;
      for (let j = 0; j < 3; j++){
        const hx = e.x - 12 + j * 12 + Math.sin(age * 6 + j) * 3;
        const hy = e.y - k * 26 - j * 4;
        px(hx, hy, 3, 3, '#e6a0b8');
        px(hx - 1, hy + 1, 5, 2, '#e6a0b8');
      }
      g.globalAlpha = 1;
    }
  }
}

function drawFlash(t){
  if (!flashColor || t > flashUntil) return;
  const a = clamp((flashUntil - t) / 0.2, 0, 1) * 0.16;
  g.globalAlpha = a;
  px(0, 0, W, H, flashColor);
  g.globalAlpha = 1;
}

/* ---------- 双轨预告条 ---------- */
function drawStrip(beat){
  /* 只报「哪一拍有声音」，不报那一拍该按什么。
     圆点＝门铃 / 猫叫的预告拍；动作在它的下一拍。 */
  const x0 = 26, y0 = 474, cw = 27, ch = 18;
  const cols = 8;
  const panelW = 8 + cols * cw;
  const panelH = ch + 22;

  px(x0, y0, panelW, panelH, 'rgba(7,8,14,.56)');
  px(x0, y0, panelW, 1, 'rgba(255,255,255,.08)');

  const startBeat = Math.floor(beat);
  const frac = beat - startBeat;
  const laneX = x0 + 6;
  const laneY = y0 + 8;

  g.save();
  g.beginPath();
  g.rect(laneX, laneY - 4, cols * cw, ch + 8);
  g.clip();

  for (let k = 0; k < cols; k++){
    const b = startBeat + k;
    const x = laneX + k * cw - frac * cw;

    px(x + 1, laneY, cw - 2, ch, b === startBeat
      ? 'rgba(232,201,138,.09)' : 'rgba(255,255,255,.035)');
    px(x + 1, laneY, cw - 2, 1, 'rgba(255,255,255,.07)');

    if (CHART_INTERCOM.cueMap.has(b)){
      const cx = x + cw / 2, cy = laneY + ch / 2;
      px(cx - 4, cy - 4, 8, 8, 'rgba(232,201,138,.16)');
      px(cx - 2, cy - 2, 4, 4, '#e8c98a');
    }
  }
  g.restore();

  /* 现在线 */
  const nowX = laneX - frac * cw;
  px(nowX, y0 + 6, 1, panelH - 12, 'rgba(232,201,138,.8)');

  txt('次の 8 拍', x0 + panelW - 4, y0 - 6, 8, 'rgba(180,172,200,.5)', 'right');
}

/* ---------- 场景 ---------- */
function drawMotes(t){
  for (let i = 0; i < 9; i++){
    const x = 120 + ((i * 113 + t * 3.2) % 760);
    const y = 150 + ((i * 71) % 280) + Math.sin(t * 0.4 + i) * 8;
    const a = 0.05 + ((i * 7) % 5) * 0.012;
    px(x, y, 1, 1, 'rgba(255,240,210,' + a + ')');
  }
}

/* 门右边的墙上：一张猫日历，顺便盖住底图里那台旧壁挂电话 */
function drawCalendar(){
  /* 门框右边只剩一条 48px 的墙。日历缩到墙里去，不压门框。 */
  const x = 916, y = 208, w = 40, h = 80;

  px(x + 2, y + 3, w, h, 'rgba(18,10,8,.30)');
  px(x, y, w, h, '#efe4cd');
  px(x, y, w, 1, '#f8eed9');
  px(x, y + h - 1, w, 1, 'rgba(140,110,85,.35)');

  /* 挂历的装订条 */
  px(x, y, w, 6, '#8e3b39');
  px(x, y + 5, w, 1, '#6f2c2b');
  for (let i = 0; i < 4; i++){
    px(x + 5 + i * 8, y + 2, 2, 3, '#f1e6d0');
    px(x + 5 + i * 8, y + 3, 2, 1, 'rgba(90,45,36,.4)');
  }

  /* 月份 */
  txt('11', x + 5, y + 14, 8, '#a8443a');
  txt('猫', x + w - 5, y + 14, 6, 'rgba(140,110,85,.8)', 'right');

  /* 一只三花猫的脸 */
  const cx = x + 21, cy = y + 38;
  px(cx - 9, cy - 7, 4, 7, '#d8ad7c');
  px(cx + 5, cy - 7, 4, 7, '#d8ad7c');
  px(cx - 8, cy - 6, 2, 4, 'rgba(190,120,120,.65)');
  px(cx + 6, cy - 6, 2, 4, 'rgba(120,110,100,.55)');
  px(cx - 9, cy, 18, 13, '#e8c79b');
  px(cx - 9, cy + 9, 18, 3, '#d8ad7c');
  px(cx - 5, cy + 2, 2, 3, '#3b2e26');
  px(cx + 3, cy + 2, 2, 3, '#3b2e26');
  px(cx - 1, cy + 5, 3, 2, '#c47c7c');
  px(cx - 7, cy + 5, 3, 1, 'rgba(80,60,45,.45)');
  px(cx + 4, cy + 5, 3, 1, 'rgba(80,60,45,.45)');
  px(cx - 3, cy - 4, 6, 2, '#8b5a3c');       // 额头上的花纹

  /* 11 月 29 日，红圈 */
  px(x + 4, y + h - 16, w - 8, 1, 'rgba(140,110,85,.28)');
  g.strokeStyle = '#b5483c';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(x + w - 11, y + h - 9, 6, 0, Math.PI * 2);
  g.stroke();
  txt('29', x + w - 11, y + h - 9, 6, '#a8443a', 'center', '"Consolas", monospace');
}

function drawNight(){
  g.fillStyle = 'rgba(32,48,92,.06)';
  g.fillRect(0, 0, W, H);

  const vig = g.createRadialGradient(W / 2, H / 2, 150, W / 2, H / 2, 580);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,6,14,.38)');
  g.fillStyle = vig;
  g.fillRect(0, 0, W, H);
}

/* ============================================================
   玄关底图（代码画）
   这一关站在门口，看的不是卧室，是「玄关 + 门」这半边屋子。
   不再直接贴 home 的 room-frame-960 底图：构图改成正面玄关（下駄箱 /
   镜子 / 衣帽钩 / 伞架 / 门口地垫），门在右、光从门外进来。
   面板、门玻璃、监视器的坐标不动 —— 谱面、猫的路线、判定都不受影响。
   `?plate=1` 可以临时退回旧底图做对比。
   ============================================================ */
const USE_PLATE = QP.get('plate') === '1';

function drawGenkanWall(){
  const wall = g.createLinearGradient(0, 0, 0, 386);
  wall.addColorStop(0, '#1e1829');
  wall.addColorStop(0.18, '#2b232b');
  wall.addColorStop(0.5, '#3b2d2c');
  wall.addColorStop(0.82, '#352723');
  wall.addColorStop(1, '#2a1e1b');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, 386);

  /* 极淡的竖条壁纸：远看是墙，近看有一点织纹 */
  g.globalAlpha = 0.035;
  for (let x = 0; x < W; x += 14){
    px(x, 24, 1, 330, '#c7a88c');
  }
  for (let x = 7; x < W; x += 14){
    px(x, 24, 1, 330, '#160f16');
  }
  g.globalAlpha = 1;

  /* 腰壁：下段换一块稍亮的墙裙，顶上一道木压条 */
  const low = g.createLinearGradient(0, 340, 0, 386);
  low.addColorStop(0, '#3d2f2c');
  low.addColorStop(1, '#332622');
  g.fillStyle = low;
  g.fillRect(0, 340, W, 46);
  px(0, 338, W, 3, '#5a3f2c');
  px(0, 338, W, 1, '#7d5c40');
  px(0, 341, W, 1, 'rgba(12,7,6,.45)');
  /* 墙裙分格：竖缝 + 每格一道浅浅的凹槽，远看才不是一条平布 */
  for (let x = 18; x < W; x += 58){
    px(x, 344, 1, 40, 'rgba(18,11,9,.55)');
    px(x + 1, 344, 1, 40, 'rgba(150,116,86,.10)');
    // 每格中间的内凹面板：上/左暗，下/右亮（灯在左上）
    px(x + 7, 348, 44, 1, 'rgba(12,7,6,.30)');
    px(x + 7, 348, 1, 30, 'rgba(12,7,6,.28)');
    px(x + 8, 377, 43, 1, 'rgba(190,156,120,.08)');
    px(x + 50, 349, 1, 29, 'rgba(190,156,120,.06)');
  }
  px(0, 362, W, 1, 'rgba(12,7,6,.30)');
  px(0, 363, W, 1, 'rgba(190,156,120,.06)');

  /* 天花板压边 + 踢脚线/上がり框（玄关地面比屋里低一级） */
  px(0, 0, W, 10, '#191318');
  px(0, 10, W, 2, 'rgba(0,0,0,.45)');
  px(0, 378, W, 3, 'rgba(10,6,5,.55)');
  px(0, 381, W, 7, '#4a3527');
  px(0, 381, W, 2, '#6b4a33');
  px(0, 387, W, 5, '#241a15');
  px(0, 387, W, 1, '#3a2a1e');
  px(0, 392, W, 3, '#6b4a33');
  px(0, 392, W, 1, '#8a6749');
}

function drawGenkanWindow(){
  const x = 46, y = 56, w = 148, h = 96;

  px(x - 5, y - 5, w + 10, h + 10, 'rgba(0,0,0,.28)');
  px(x - 4, y - 4, w + 8, h + 8, '#4a3527');
  px(x - 2, y - 2, w + 4, h + 4, '#24160f');

  const sky = g.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#1b2c4f');
  sky.addColorStop(0.5, '#122039');
  sky.addColorStop(1, '#0a1220');
  g.fillStyle = sky;
  g.fillRect(x, y, w, h);

  /* 半个月亮 */
  g.fillStyle = '#e3dcc0';
  g.beginPath(); g.arc(x + w - 28, y + 18, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1e3050';
  g.beginPath(); g.arc(x + w - 25, y + 17, 7, 0, Math.PI * 2); g.fill();
  px(x + w - 31, y + 14, 1, 1, 'rgba(255,255,230,.7)');

  /* 地平线上的一层雾：楼脚别一刀切在窗台上 */
  const haze = g.createLinearGradient(0, y + 36, 0, y + h);
  haze.addColorStop(0, 'rgba(56,80,116,0)');
  haze.addColorStop(0.55, 'rgba(46,66,100,.16)');
  haze.addColorStop(1, 'rgba(30,42,66,.34)');
  g.fillStyle = haze;
  g.fillRect(x, y + 36, w, h - 36);

  /* 远排：矮一点的楼，只留轮廓 */
  g.globalAlpha = 0.8;
  for (const [dx, top, bw] of [[4, 62, 16], [24, 58, 14], [48, 64, 20], [76, 56, 18], [100, 62, 16], [122, 54, 22], [146, 60, 10]]){
    px(x + dx, y + top, bw, h - top, '#0d1726');
  }
  g.globalAlpha = 1;

  /* 近排：四栋主楼 + 一条天线，楼顶压一道冷边 */
  const blds = [
    [6, 48, 26, '#0a111c'], [34, 36, 22, '#0b131f'],
    [58, 54, 30, '#090f19'], [90, 28, 20, '#0b121e'],
    [112, 46, 26, '#0a101b'], [140, 58, 16, '#0d1521'],
  ];
  for (const [dx, top, bw, col] of blds){
    px(x + dx, y + top, bw, h - top, col);
    px(x + dx, y + top, bw, 1, 'rgba(118,144,178,.22)');
    px(x + dx, y + top, 1, h - top, 'rgba(120,146,180,.10)');
  }
  /* 天线 + 顶上的航空灯 */
  px(x + 97, y + 18, 1, 11, '#080d16');
  px(x + 96, y + 17, 3, 1, '#080d16');
  g.globalAlpha = 0.8;
  px(x + 97, y + 17, 1, 1, '#b45454');
  g.globalAlpha = 1;
  /* 一栋楼顶的储水罐 */
  px(x + 60, y + 49, 7, 5, '#0a111c');
  px(x + 60, y + 49, 7, 1, 'rgba(118,144,178,.16)');

  /* 窗：按楼排小格，亮的不多，颜色也不统一 */
  g.globalAlpha = 0.85;
  for (const [dx, top, bw] of blds){
    for (let wy = y + top + 5; wy < y + h - 4; wy += 6){
      for (let wx = x + dx + 4; wx < x + dx + bw - 3; wx += 6){
        const k = ((wx * 7 + wy * 13) % 17);
        if (k < 5) continue;                       // 大部分窗是暗的
        const col = k < 8 ? '#cfa864' : k < 12 ? '#7fa3ce' : '#182741';
        px(wx, wy, 2, 2, col);
      }
    }
  }
  g.globalAlpha = 1;

  /* 窗格 + 一点点反光 */
  px(x + w / 2 - 1, y, 2, h, '#4a3527');
  px(x, y + h / 2 - 1, w, 2, '#4a3527');
  g.globalAlpha = 0.08;
  g.fillStyle = '#cfe0f2';
  g.beginPath();
  g.moveTo(x + 8, y + 4); g.lineTo(x + 40, y + 4);
  g.lineTo(x + 22, y + h - 4); g.lineTo(x, y + h - 4);
  g.closePath(); g.fill();
  g.globalAlpha = 1;
}

function drawGenkanLamp(t){
  const cx = 238, cy = 30;

  px(cx - 1, 0, 2, 16, '#171110');
  px(cx - 3, 0, 6, 3, '#241a16');
  px(cx, 2, 1, 14, 'rgba(150,120,90,.30)');
  const glow = g.createRadialGradient(cx, cy + 16, 6, cx, cy + 16, 280);
  glow.addColorStop(0, 'rgba(255,200,134,.34)');
  glow.addColorStop(0.35, 'rgba(255,180,108,.15)');
  glow.addColorStop(1, 'rgba(255,160,90,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, 430);

  /* 纸罩：上窄下宽的圆台。左亮右暗，才不是一块白纸 */
  const shade = g.createLinearGradient(cx - 30, 16, cx + 30, 48);
  shade.addColorStop(0, '#f5e6c2');
  shade.addColorStop(0.45, '#e8d3aa');
  shade.addColorStop(1, '#c9ae83');
  g.fillStyle = shade;
  g.beginPath();
  g.moveTo(cx - 12, 16);
  g.quadraticCurveTo(cx - 30, 22, cx - 29, 48);
  g.quadraticCurveTo(cx, 60, cx + 29, 48);
  g.quadraticCurveTo(cx + 30, 22, cx + 12, 16);
  g.closePath(); g.fill();

  g.fillStyle = 'rgba(255,220,160,.55)';
  g.beginPath(); g.ellipse(cx, 52, 22, 6, 0, 0, Math.PI * 2); g.fill();
  px(cx - 12, 14, 24, 3, '#8a6b45');

  /* 罩子上的暖光渐变 */
  const sh = g.createLinearGradient(0, 18, 0, 58);
  sh.addColorStop(0, 'rgba(255,236,196,.25)');
  sh.addColorStop(1, 'rgba(190,140,86,.18)');
  g.fillStyle = sh;
  g.beginPath();
  g.moveTo(cx - 10, 20);
  g.quadraticCurveTo(cx - 26, 26, cx - 25, 46);
  g.quadraticCurveTo(cx, 56, cx + 25, 46);
  g.quadraticCurveTo(cx + 26, 26, cx + 10, 20);
  g.closePath(); g.fill();

  /* 罩底一圈亮边 + 纸罩的织纹 */
  g.strokeStyle = 'rgba(255,226,176,.28)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(cx - 27, 47);
  g.quadraticCurveTo(cx, 59, cx + 27, 47);
  g.stroke();
  g.globalAlpha = 0.18;
  for (let i = -3; i <= 3; i++){
    px(cx + i * 7, 22 + Math.abs(i) * 2, 1, 28 - Math.abs(i) * 3, '#fff0cc');
  }
  g.globalAlpha = 1;

  /* 空气里的一道淡淡光锥：往下放宽，落到家具/地面前就被它们挡住 */
  const cone = g.createLinearGradient(0, 54, 0, 394);
  cone.addColorStop(0, 'rgba(255,214,158,.13)');
  cone.addColorStop(0.55, 'rgba(255,198,132,.065)');
  cone.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = cone;
  g.beginPath();
  g.moveTo(cx - 27, 54);
  g.lineTo(cx + 27, 54);
  g.lineTo(cx + 142, 394);
  g.lineTo(cx - 142, 394);
  g.closePath(); g.fill();

  /* 地板上的一滩暖光 */
  const pool = g.createRadialGradient(cx, 448, 8, cx, 448, 250);
  pool.addColorStop(0, 'rgba(255,190,120,.19)');
  pool.addColorStop(0.5, 'rgba(255,182,112,.07)');
  pool.addColorStop(1, 'rgba(255,170,100,0)');
  g.fillStyle = pool;
  g.fillRect(0, 380, W, 160);
}

function drawShoeCabinet(){
  const x = 34, y = 298, w = 306, h = 94;

  px(x + 6, y + 8, w, h, 'rgba(0,0,0,.30)');

  /* 落地的一圈沉影，别让它像浮在墙上 */
  px(x - 4, y + h - 2, w + 8, 10, 'rgba(10,6,4,.38)');
  px(x + 2, y + h - 4, w - 4, 3, '#1e1511');

  /* 台面：左端被灯照到一点暖，右端收进暗里 */
  px(x, y, w, 9, '#7a563c');
  px(x, y, w, 2, '#a07a55');
  const topWarm = g.createLinearGradient(x, 0, x + w, 0);
  topWarm.addColorStop(0, 'rgba(255,206,150,.20)');
  topWarm.addColorStop(0.55, 'rgba(255,196,136,.06)');
  topWarm.addColorStop(1, 'rgba(255,180,120,0)');
  g.fillStyle = topWarm;
  g.fillRect(x, y, w, 9);
  px(x, y + 8, w, 1, '#3a281d');

  /* 箱体 */
  px(x, y + 9, w, h - 9, '#624634');
  px(x, y + 9, 1, h - 9, '#3a281d');
  px(x + w - 1, y + 9, 1, h - 9, '#2a1c15');
  px(x, y + h - 4, w, 4, '#241a14');
  /* 台面挑出来的那一圈暗影 */
  const overhang = g.createLinearGradient(0, y + 9, 0, y + 20);
  overhang.addColorStop(0, 'rgba(14,8,5,.45)');
  overhang.addColorStop(1, 'rgba(14,8,5,0)');
  g.fillStyle = overhang;
  g.fillRect(x, y + 9, w, 11);

  /* 两扇推拉门：木纹 + 细缝 + 黄铜拉手 */
  for (const dx of [6, 154]){
    const dw = 146;
    px(x + dx, y + 14, dw, h - 22, '#6e4f39');
    px(x + dx, y + 14, dw, 2, '#8a6647');
    px(x + dx, y + 16, 1, h - 24, 'rgba(180,140,100,.18)');
    for (let i = 0; i < 5; i++){
      px(x + dx + 8 + i * 28, y + 18, 1, h - 30, 'rgba(38,24,16,.5)');
    }
    /* 拉手：底影 + 铜色 + 高光 */
    px(x + dx + dw / 2 - 10, y + 30, 20, 4, 'rgba(20,12,8,.30)');
    px(x + dx + dw / 2 - 10, y + 28, 20, 5, '#b08a55');
    px(x + dx + dw / 2 - 10, y + 28, 20, 1, '#d8b67a');
    px(x + dx + dw / 2 - 9, y + 30, 2, 2, 'rgba(255,232,186,.35)');
  }

  /* 台面上的钥匙托盘 + 信件 + 小盆栽 */
  px(x + 22, y - 4, 62, 5, '#3a2a20');
  px(x + 22, y - 4, 62, 2, '#523a2a');
  px(x + 34, y - 6, 9, 2, '#c9a44e');
  px(x + 47, y - 5, 6, 2, '#c9a44e');
  px(x + 100, y - 5, 30, 6, '#a89a83');
  px(x + 102, y - 6, 26, 2, '#cdbfa5');

  /* 小盆栽：陶盆 + 几片橄榄绿的叶子，别用荧光绿。
     放在台面中间偏左：右端会被挂着的绿外套挡住。 */
  const px0 = x + 172, py0 = y - 13;
  px(px0, py0, 24, 13, '#8a7460');
  px(px0, py0, 24, 3, '#a48c74');
  px(px0, py0, 24, 1, 'rgba(225,204,176,.35)');
  px(px0 + 2, py0 + 6, 20, 6, 'rgba(40,26,18,.22)');
  px(px0 + 1, py0 + 12, 22, 1, 'rgba(30,20,14,.4)');
  const leaves = [
    [-7, 0, -40, 9, '#5f7048'], [-2, 0, -16, 10, '#72855a'],
    [3, 0, 8, 10, '#66794e'], [8, 0, 34, 9, '#546540'],
    [-5, 0, -22, 7, '#6d8054'], [5, 0, 20, 7, '#5a6b45']
  ];
  for (const [dx, dy, ang, len, col] of leaves){
    g.save();
    g.translate(px0 + 12 + dx, py0 + 1 + dy);
    g.rotate(ang * Math.PI / 180);
    g.fillStyle = col;
    g.beginPath(); g.ellipse(0, -len * 0.55, 3.4, len * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  g.strokeStyle = 'rgba(190,210,160,.25)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(px0 + 10, py0); g.quadraticCurveTo(px0 + 6, py0 - 16, px0 + 3, py0 - 24); g.stroke();
}

function drawWallMirror(){
  const cx = 114, cy = 212, rx = 54, ry = 58;

  g.fillStyle = 'rgba(0,0,0,.24)';
  g.beginPath(); g.ellipse(cx + 3, cy + 5, rx + 7, ry + 7, 0, 0, Math.PI * 2); g.fill();

  /* 木框：比墙亮一档，才看得出是镜子 */
  g.fillStyle = '#6b4a33';
  g.beginPath(); g.ellipse(cx, cy, rx + 7, ry + 7, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3a261a'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(cx, cy, rx + 7, ry + 7, 0, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#8f6a48'; g.lineWidth = 1;
  g.beginPath(); g.ellipse(cx, cy, rx + 4, ry + 4, 0, 0, Math.PI * 2); g.stroke();

  /* 镜面：映着灯，也映着窗，不要一整块死黑 */
  const mir = g.createLinearGradient(cx - rx, cy + ry, cx + rx, cy - ry);
  mir.addColorStop(0, '#4b3d33');
  mir.addColorStop(0.4, '#3a322f');
  mir.addColorStop(0.75, '#26252a');
  mir.addColorStop(1, '#1b1f2a');
  g.fillStyle = mir;
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();

  /* 倒影：窗的冷方块、灯的一点暖、底下地板的一条暗。
     别把灯倒影画成一团大暖斑，否则像镜子里糊了个鸡蛋。 */
  g.save();
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.clip();

  /* 墙面与地板的分界，压在镜面下三分之一 */
  const mirLow = g.createLinearGradient(0, cy + 8, 0, cy + ry);
  mirLow.addColorStop(0, 'rgba(20,16,18,0)');
  mirLow.addColorStop(1, 'rgba(14,11,14,.55)');
  g.fillStyle = mirLow;
  g.fillRect(cx - rx, cy + 8, rx * 2, ry);
  g.globalAlpha = 0.18;
  px(cx - rx, cy + 24, rx * 2, 1, 'rgba(190,170,140,.55)');

  /* 窗：一小块冷蓝，带窗格的十字 */
  const wx = cx - 36, wy = cy - 38;
  g.fillStyle = 'rgba(120,158,205,.22)';
  g.fillRect(wx, wy, 20, 34);
  px(wx, wy, 20, 1, 'rgba(200,225,245,.30)');
  px(wx + 9, wy, 1, 34, 'rgba(20,28,40,.55)');
  px(wx, wy + 16, 20, 1, 'rgba(20,28,40,.45)');

  /* 灯：小小的暖点 + 一圈柔光，不铺满镜面 */
  const refl = g.createRadialGradient(cx + 24, cy - 24, 1, cx + 24, cy - 24, 16);
  refl.addColorStop(0, 'rgba(255,208,150,.30)');
  refl.addColorStop(0.35, 'rgba(255,198,136,.12)');
  refl.addColorStop(1, 'rgba(255,198,136,0)');
  g.fillStyle = refl;
  g.beginPath(); g.ellipse(cx + 24, cy - 24, 16, 18, 0, 0, Math.PI * 2); g.fill();
  px(cx + 23, cy - 26, 3, 3, 'rgba(255,224,172,.45)');

  /* 一道很淡的竖光，撑住镜面的“玻璃感” */
  g.globalAlpha = 0.18;
  g.fillStyle = '#cfe0f2';
  g.beginPath();
  g.moveTo(cx - 46, cy + 20); g.lineTo(cx - 32, cy + 20);
  g.lineTo(cx - 24, cy - 40); g.lineTo(cx - 38, cy - 40);
  g.closePath(); g.fill();
  g.globalAlpha = 1;
  g.restore();

  /* 镜面高光弧 */
  g.strokeStyle = 'rgba(235,225,205,.18)';
  g.lineWidth = 2;
  g.beginPath(); g.ellipse(cx, cy, rx - 6, ry - 8, -0.4, Math.PI * 1.05, Math.PI * 1.5); g.stroke();
}

function drawWallClock(){
  /* 中间这面墙太空了。挂一只木框钟，夜里也读得出「几点了」。 */
  const cx = 514, cy = 150, R = 28;

  g.fillStyle = 'rgba(8,5,4,.30)';
  g.beginPath(); g.ellipse(cx + 3, cy + 4, R + 2, R + 2, 0, 0, Math.PI * 2); g.fill();

  /* 木框：外深内浅，边缘压一道暗线 */
  g.fillStyle = '#5b3f2b';
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2e1d13'; g.lineWidth = 1;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(196,148,100,.45)'; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, R - 3, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#4a3324';
  g.beginPath(); g.arc(cx, cy, R - 5, 0, Math.PI * 2); g.fill();

  /* 表盘：夜里是灰米色，不是纯白 */
  const face = g.createRadialGradient(cx - 7, cy - 8, 3, cx, cy, R - 6);
  face.addColorStop(0, '#ddd2b8');
  face.addColorStop(0.7, '#c4b79c');
  face.addColorStop(1, '#a89a80');
  g.fillStyle = face;
  g.beginPath(); g.arc(cx, cy, R - 6, 0, Math.PI * 2); g.fill();

  /* 刻度 */
  g.strokeStyle = 'rgba(64,48,34,.55)';
  g.lineWidth = 1;
  for (let i = 0; i < 12; i++){
    const a = i * Math.PI / 6;
    const r0 = R - 12, r1 = i % 3 === 0 ? R - 8 : R - 9.5;
    g.beginPath();
    g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0);
    g.lineTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
    g.stroke();
  }

  /* 10:10，两根针 + 细秒针 */
  const hand = (a, len, w, col) => {
    g.strokeStyle = col; g.lineWidth = w;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len);
    g.stroke();
  };
  hand((10 + 10 / 60) * Math.PI / 6, R - 13, 2.4, '#33251c');
  hand(10 * Math.PI / 30, R - 8, 1.6, '#33251c');
  hand(20 * Math.PI / 30, R - 9, 1, 'rgba(150,64,52,.8)');
  px(cx - 1, cy - 1, 3, 3, '#3a2c20');

  /* 表盘左上的一抹玻璃反光 */
  g.strokeStyle = 'rgba(255,244,220,.18)'; g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, cy, R - 10, Math.PI * 1.02, Math.PI * 1.42);
  g.stroke();
}

function drawCoatRack(){
  const x0 = 236, x1 = 370, y = 196;

  px(x0, y, x1 - x0, 3, '#4a3527');
  px(x0, y, x1 - x0, 1, '#6b4a33');
  for (const hx of [250, 296, 342]){
    px(hx, y + 2, 3, 7, '#8c6a46');
    px(hx - 3, y + 8, 9, 2, '#a9855c');
  }

  /* 衣架：一根横杆 + 两道斜肩，别让外套凭空挂在钩上 */
  px(283, y + 8, 24, 2, '#5a3f2a');
  g.strokeStyle = '#6b4a33'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(292, y + 12); g.lineTo(280, y + 21);
  g.moveTo(292, y + 12); g.lineTo(306, y + 21);
  g.stroke();

  /* 外套：肩、身、下摆分开画，别只是一团绿 */
  g.fillStyle = '#3f4436';
  g.beginPath();
  g.moveTo(292, y + 12);
  g.quadraticCurveTo(274, y + 14, 264, y + 28);
  g.quadraticCurveTo(258, y + 48, 256, y + 60);
  g.lineTo(254, y + 86);
  g.quadraticCurveTo(288, y + 95, 322, y + 86);
  g.lineTo(319, y + 58);
  g.quadraticCurveTo(318, y + 32, 312, y + 23);
  g.quadraticCurveTo(304, y + 13, 292, y + 12);
  g.closePath(); g.fill();

  /* 门襟里的暗色内衬，再压两片翻领 */
  g.fillStyle = '#2a2e26';
  g.beginPath();
  g.moveTo(292, y + 14); g.lineTo(286, y + 86);
  g.lineTo(306, y + 86); g.lineTo(296, y + 14);
  g.closePath(); g.fill();
  g.fillStyle = '#4a5140';
  g.beginPath();
  g.moveTo(292, y + 13); g.lineTo(279, y + 28);
  g.lineTo(286, y + 54); g.lineTo(291, y + 45);
  g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(292, y + 13); g.lineTo(305, y + 28);
  g.lineTo(299, y + 54); g.lineTo(294, y + 45);
  g.closePath(); g.fill();

  /* 腰带 + 铜扣：整件衣服有了腰线 */
  px(256, y + 50, 66, 5, '#343a2e');
  px(256, y + 50, 66, 1, 'rgba(160,170,140,.20)');
  px(288, y + 48, 12, 9, '#7d6845');
  px(288, y + 48, 12, 1, '#b39a6c');
  px(291, y + 50, 6, 5, 'rgba(30,26,20,.55)');

  /* 口袋、扣子、下摆的褶 */
  g.strokeStyle = 'rgba(22,28,18,.45)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(262, y + 64); g.lineTo(278, y + 64);
  g.moveTo(302, y + 64); g.lineTo(316, y + 64);
  g.stroke();
  px(284, y + 38, 3, 3, '#b9a077');
  g.globalAlpha = 0.30;
  g.beginPath();
  g.moveTo(274, y + 70); g.lineTo(280, y + 86);
  g.moveTo(310, y + 72); g.lineTo(306, y + 86);
  g.stroke();
  g.globalAlpha = 1;

  /* 灯在左边：左肩/左袖一条暖边；下摆压一道影 */
  px(255, y + 30, 1, 56, 'rgba(255,198,138,.22)');
  px(256, y + 36, 1, 46, 'rgba(255,214,160,.10)');
  px(258, y + 86, 62, 3, 'rgba(12,16,10,.35)');

  /* 两只袖子：一只垂在身侧，一只略向外弯 */
  g.fillStyle = '#383d30';
  g.beginPath();
  g.moveTo(264, y + 26);
  g.quadraticCurveTo(252, y + 52, 256, y + 72);
  g.lineTo(264, y + 78);
  g.quadraticCurveTo(263, y + 56, 272, y + 34);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(20,26,16,.35)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(255, y + 70); g.lineTo(264, y + 74); g.stroke();

  g.fillStyle = '#353a2d';
  g.beginPath();
  g.moveTo(311, y + 24);
  g.quadraticCurveTo(326, y + 50, 324, y + 74);
  g.lineTo(315, y + 79);
  g.quadraticCurveTo(318, y + 54, 306, y + 32);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(190,200,170,.18)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(315, y + 70); g.lineTo(323, y + 73); g.stroke();

  /* 左边钩子上挂一条格子围巾：和外套区分开 */
  const sq = y + 12;
  g.fillStyle = 'rgba(0,0,0,.18)';
  g.beginPath(); g.ellipse(250, sq + 54, 9, 4, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#6f4438';
  g.beginPath();
  g.moveTo(244, sq); g.quadraticCurveTo(241, sq + 30, 243, sq + 54);
  g.lineTo(255, sq + 55); g.quadraticCurveTo(256, sq + 28, 253, sq);
  g.closePath(); g.fill();
  g.fillStyle = '#5d372e';
  g.beginPath();
  g.moveTo(253, sq + 2); g.quadraticCurveTo(257, sq + 24, 255, sq + 42);
  g.lineTo(261, sq + 41); g.quadraticCurveTo(262, sq + 22, 259, sq + 2);
  g.closePath(); g.fill();
  g.globalAlpha = 0.45;
  for (let i = 0; i < 4; i++){
    px(243, sq + 10 + i * 10, 12, 1, '#b7977a');
    px(255, sq + 8 + i * 10, 6, 1, '#a8866c');
  }
  px(247, sq + 8, 1, 46, 'rgba(200,170,140,.35)');
  g.globalAlpha = 1;
  for (let i = 0; i < 4; i++){
    px(244 + i * 3, sq + 55, 1, 4, '#5a362c');
  }

  /* 旁边一只帆布包 */
  g.fillStyle = '#6a5a42';
  g.beginPath();
  g.moveTo(344, y + 44);
  g.lineTo(368, y + 44);
  g.lineTo(371, y + 88);
  g.quadraticCurveTo(356, y + 94, 341, y + 88);
  g.closePath(); g.fill();
  g.strokeStyle = '#4a3d2c'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(348, y + 46);
  g.quadraticCurveTo(356, y + 24, 364, y + 46);
  g.stroke();
  px(348, y + 60, 18, 1, 'rgba(230,210,180,.25)');
}

function drawUmbrellaStand(){
  const x = 386, y = 318, w = 42, h = 74;

  px(x + 3, y + 3, w, h, 'rgba(0,0,0,.26)');
  px(x, y, w, h, '#3a3230');
  px(x, y, 4, h, '#4c423e');
  px(x + w - 3, y, 3, h, '#241f1e');
  px(x, y, w, 3, '#5a4e48');
  px(x + 2, y + 4, w - 6, 1, 'rgba(20,16,14,.55)');
  /* 筒身的竖纹和一点高光，让它是个圆筒而不是一块黑板 */
  for (let i = 0; i < 3; i++) px(x + 9 + i * 10, y + 6, 1, h - 10, 'rgba(18,14,13,.35)');
  px(x + 5, y + 6, 1, h - 10, 'rgba(120,106,96,.22)');

  /* 两把收起来的伞：伞身立在筒里，柄露在最上面 */
  const shaft = (cx, top, botCol, hiCol) => {
    g.fillStyle = botCol;
    g.beginPath();
    g.moveTo(cx - 5, y + 6);
    g.lineTo(cx + 5, y + 6);
    g.lineTo(cx + 2, top + 6);
    g.lineTo(cx - 2, top + 6);
    g.closePath(); g.fill();
    px(cx - 3, top + 10, 1, y - top - 10, hiCol);
    px(cx - 1, top, 2, 7, '#8c8370');
    /* 收伞的褶：两三道短斜线 */
    g.globalAlpha = 0.35;
    for (let i = 0; i < 3; i++){
      px(cx - 4, top + 18 + i * 14, 8, 1, '#14100e');
    }
    g.globalAlpha = 1;
    /* 筒口的暗洞 */
    g.fillStyle = 'rgba(8,6,5,.7)';
    g.beginPath(); g.ellipse(cx, y + 5, 6, 2, 0, 0, Math.PI * 2); g.fill();
  };
  shaft(x + 13, y - 52, '#4b4038', 'rgba(196,166,128,.30)');
  shaft(x + 29, y - 84, '#33414d', 'rgba(150,178,204,.30)');

  /* 两把都是木弯把：弯钩一出来，才立刻读成「伞」而不是笔 */
  g.strokeStyle = '#8c6a46'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x + 13, y - 52);
  g.quadraticCurveTo(x + 19, y - 58, x + 21, y - 53);
  g.stroke();
  g.strokeStyle = 'rgba(208,176,128,.55)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x + 13, y - 53);
  g.quadraticCurveTo(x + 18, y - 58, x + 20, y - 55);
  g.stroke();

  g.strokeStyle = '#6b4a33'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x + 29, y - 84);
  g.quadraticCurveTo(x + 36, y - 90, x + 37, y - 84);
  g.stroke();
  g.strokeStyle = 'rgba(198,166,122,.55)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x + 29, y - 85);
  g.quadraticCurveTo(x + 35, y - 90, x + 36, y - 86);
  g.stroke();
}

/* 钥匙挂板：玄关中间那面墙空得太久，给它一件真正会用的东西。
   木板 + 三只黄铜钩 + 两串钥匙，尺寸很小，不抢门和对讲机。 */
function drawKeyRack(){
  const x = 570, y = 248, w = 68, h = 38;

  /* 落影 + 木板 */
  px(x + 4, y + 5, w, h, 'rgba(8,5,4,.32)');
  px(x, y, w, h, '#3a261a');
  px(x + 1, y + 1, w - 2, h - 2, '#5a3f2c');
  const board = g.createLinearGradient(x, 0, x + w, 0);
  board.addColorStop(0, 'rgba(255,204,148,.20)');
  board.addColorStop(0.6, 'rgba(255,196,136,.05)');
  board.addColorStop(1, 'rgba(120,80,50,0)');
  g.fillStyle = board;
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  px(x + 1, y + 1, w - 2, 1, '#8a6647');
  px(x + 1, y + h - 2, w - 2, 1, 'rgba(20,12,8,.55)');

  /* 板内的细木纹 */
  g.globalAlpha = 0.16;
  for (let i = 0; i < 4; i++){
    px(x + 5, y + 5 + i * 8, w - 10, 1, '#2a1a12');
  }
  g.globalAlpha = 1;

  /* 三只黄铜钩：底座 + 弯钩 + 高光 */
  for (let i = 0; i < 3; i++){
    const hx = x + 15 + i * 19;
    px(hx - 3, y + 10, 7, 3, '#8a6a3e');
    px(hx - 3, y + 10, 7, 1, '#c9a25e');
    g.strokeStyle = '#b08a55'; g.lineWidth = 2;
    g.beginPath(); g.arc(hx, y + 14.5, 3.5, 0.15 * Math.PI, 1.1 * Math.PI); g.stroke();
    g.strokeStyle = 'rgba(255,226,180,.45)'; g.lineWidth = 1;
    g.beginPath(); g.arc(hx, y + 14.5, 3.5, 0.3 * Math.PI, 0.95 * Math.PI); g.stroke();
  }

  /* 左边一串家门钥匙：圆环 + 两把钥匙 */
  g.strokeStyle = '#9a8666'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(x + 15, y + 22, 4.5, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(236,214,178,.45)'; g.lineWidth = 1;
  g.beginPath(); g.arc(x + 14.4, y + 21.4, 4.5, 1.0, 2.6); g.stroke();
  g.save();
  g.translate(x + 15, y + 24);
  g.rotate(0.12);
  px(-1.5, 0, 3, 12, '#c9a44e');
  px(-1.5, 0, 1, 12, '#e6c77c');
  px(-3.5, 10, 7, 2, '#c9a44e');
  px(-3.5, 10, 7, 1, '#e6c77c');
  px(-3.5, 13, 3, 1, '#b8913f');
  g.restore();
  g.save();
  g.translate(x + 17, y + 25);
  g.rotate(-0.18);
  px(-1.5, 0, 3, 9, '#b18d43');
  px(-1.5, 0, 1, 9, '#d9b96e');
  px(-3, 7, 6, 2, '#b18d43');
  g.restore();

  /* 中间一把自行车钥匙，系着一段深蓝挂绳 */
  g.strokeStyle = '#2f3a5a'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x + 34, y + 16); g.quadraticCurveTo(x + 32, y + 26, x + 35, y + 34); g.stroke();
  px(x + 33, y + 34, 5, 2, '#b08a55');
  px(x + 36, y + 35, 2, 7, '#9a8666');
  px(x + 36, y + 35, 1, 7, 'rgba(236,214,178,.35)');

  /* 右边一个小钥匙圈的备用钥匙 */
  g.strokeStyle = '#8f7d62'; g.lineWidth = 1.4;
  g.beginPath(); g.arc(x + 53, y + 21, 3.6, 0, Math.PI * 2); g.stroke();
  px(x + 52, y + 24, 2, 8, '#c9a44e');
  px(x + 52, y + 24, 1, 8, '#e6c77c');
  px(x + 51, y + 30, 4, 1.5, '#c9a44e');

  /* 板角的一点点旧痕 */
  g.globalAlpha = 0.12;
  px(x + w - 9, y + h - 7, 5, 2, '#d8c0a8');
  g.globalAlpha = 1;
}

function drawGenkanFloor(t){
  const floor = g.createLinearGradient(0, 396, 0, H);
  floor.addColorStop(0, '#3a2a22');
  floor.addColorStop(0.5, '#2e211b');
  floor.addColorStop(1, '#1e1512');
  g.fillStyle = floor;
  g.fillRect(0, 398, W, H - 398);

  /* 横铺的木地板：板缝 + 错开的竖缝 */
  const rows = [398, 422, 448, 476, 506, 538];
  for (let r = 0; r < rows.length; r++){
    const y = rows[r];
    px(0, y, W, 2, 'rgba(10,6,4,.55)');
    px(0, y, W, 1, 'rgba(120,88,62,.18)');
    if (r < rows.length - 1){
      px(0, y + 2, W, rows[r + 1] - y - 2, r % 2 ? '#33251e' : '#2c201a');
      for (let x = (r % 3) * 90 - 40; x < W; x += 220){
        px(x, y + 2, 1, rows[r + 1] - y - 2, 'rgba(12,8,6,.5)');
      }
    }
  }

  /* 靠墙的一圈暗角：地板不是一刀切平的 */
  const ao = g.createLinearGradient(0, 398, 0, 448);
  ao.addColorStop(0, 'rgba(8,5,4,.42)');
  ao.addColorStop(1, 'rgba(8,5,4,0)');
  g.fillStyle = ao;
  g.fillRect(0, 398, W, 50);

  /* 木纹：顺着板子走，别撒胡椒面 */
  g.globalAlpha = 0.10;
  for (let i = 0; i < 14; i++){
    const y = 402 + (i * 37) % 130;
    const x = (i * 131) % 900;
    px(x, y, 34 + (i * 17) % 60, 1, i % 2 ? '#8a6a4c' : '#160f0c');
  }
  g.globalAlpha = 1;

  /* 窗的冷光落在地上：靠左墙一块，颜色压得很低 */
  const cold = g.createRadialGradient(120, 412, 4, 120, 412, 150);
  cold.addColorStop(0, 'rgba(120,160,210,.08)');
  cold.addColorStop(1, 'rgba(120,160,210,0)');
  g.fillStyle = cold;
  g.fillRect(0, 398, 360, 140);

  /* 门玻璃透进来的一小块冷光，落在门口的地上 */
  const doorCold = g.createRadialGradient(842, 438, 6, 842, 438, 130);
  doorCold.addColorStop(0, 'rgba(120,158,205,.075)');
  doorCold.addColorStop(0.55, 'rgba(110,146,192,.035)');
  doorCold.addColorStop(1, 'rgba(100,136,182,0)');
  g.fillStyle = doorCold;
  g.fillRect(700, 398, 260, 142);

  /* 地板反光：暖灯一滩，门外一盏冷光 */
  const warm = g.createRadialGradient(262, 452, 20, 262, 452, 190);
  warm.addColorStop(0, 'rgba(255,196,130,.16)');
  warm.addColorStop(0.45, 'rgba(255,186,122,.07)');
  warm.addColorStop(1, 'rgba(255,180,110,0)');
  g.fillStyle = warm;
  g.fillRect(0, 398, W, H - 398);

  /* 灯罩正下方那一小滩最亮的反光 */
  const hot = g.createRadialGradient(238, 470, 2, 238, 470, 60);
  hot.addColorStop(0, 'rgba(255,220,168,.20)');
  hot.addColorStop(1, 'rgba(255,210,150,0)');
  g.fillStyle = hot;
  g.fillRect(150, 420, 180, 120);
}

function drawGenkanDoor(t){
  const x = 782, y = 102, w = 124, h = 292;

  /* 门框 + 门缝的影 */
  px(x - 8, y - 8, w + 16, h + 16, 'rgba(0,0,0,.38)');
  px(x - 6, y - 6, w + 12, h + 12, '#4e3524');
  px(x - 6, y - 6, w + 12, 2, '#6e4c34');
  px(x - 6, y + h - 4, w + 12, 1, 'rgba(20,12,8,.5)');
  /* 门框内侧的深度：左缝一条暗，顶部一条亮 */
  px(x - 1, y, 1, h, 'rgba(28,17,11,.55)');
  px(x, y, w, 1, 'rgba(180,140,100,.22)');

  /* 门板 */
  const body = g.createLinearGradient(x, 0, x + w, 0);
  body.addColorStop(0, '#6a4c36');
  body.addColorStop(0.5, '#76543c');
  body.addColorStop(1, '#5a3e2e');
  g.fillStyle = body;
  g.fillRect(x, y, w, h);
  px(x, y, 2, h, 'rgba(160,120,82,.35)');
  px(x + w - 2, y, 2, h, 'rgba(120,155,195,.18)');

  /* 木纹 */
  g.globalAlpha = 0.16;
  for (let i = 0; i < 6; i++){
    px(x + 10 + i * 18, y + 8, 1, h - 16, '#2a1a12');
  }
  g.globalAlpha = 1;

  /* 合页：在门轴那一边（左），别跟执手同边 */
  for (const hy of [150, 372]){
    px(x + 1, hy, 7, 3, '#8a6a44');
    px(x + 1, hy, 7, 1, '#c4a06a');
    px(x + 1, hy + 2, 7, 1, 'rgba(30,18,12,.55)');
  }

  /* 玻璃窗：门外走廊，冷光 */
  const gx = DOOR_GLASS.x, gy = DOOR_GLASS.y, gw = DOOR_GLASS.w, gh = DOOR_GLASS.h;
  px(gx - 5, gy - 5, gw + 10, gh + 10, '#3a281d');
  px(gx - 4, gy - 4, gw + 8, gh + 8, '#523a28');
  const out = g.createLinearGradient(0, gy, 0, gy + gh);
  out.addColorStop(0, '#1a2a45');
  out.addColorStop(0.45, '#20314d');
  out.addColorStop(1, '#111b2c');
  g.fillStyle = out;
  g.fillRect(gx, gy, gw, gh);

  /* 门外走廊：对面墙上一盏冷白壁灯，加一条地面反光 */
  const lamp = g.createRadialGradient(gx + 30, gy + 46, 2, gx + 30, gy + 46, 46);
  lamp.addColorStop(0, 'rgba(190,214,240,.42)');
  lamp.addColorStop(0.4, 'rgba(150,180,220,.14)');
  lamp.addColorStop(1, 'rgba(140,170,210,0)');
  g.fillStyle = lamp;
  g.fillRect(gx, gy, gw, gh);
  g.fillStyle = 'rgba(150,175,210,.10)';
  g.fillRect(gx + 4, gy + gh - 26, gw - 8, 26);
  px(gx + 29, gy + 42, 3, 6, '#d6e4f2');

  /* 走廊本身：地面线、对面的门、脚边一盆植物。
     不用画满，只给眼睛几个「这是外面」的钩子。 */
  const floorY = gy + gh - 17;
  px(gx + 2, floorY, gw - 4, 1, 'rgba(130,160,200,.28)');
  g.fillStyle = 'rgba(10,18,30,.55)';
  g.fillRect(gx + 3, floorY + 1, gw - 6, gh - (floorY + 1 - gy));
  g.fillStyle = 'rgba(38,55,78,.55)';
  g.fillRect(gx + gw - 18, gy + 46, 15, floorY - gy - 46);
  px(gx + gw - 18, gy + 46, 15, 1, 'rgba(120,150,190,.22)');
  px(gx + gw - 18, gy + 46, 1, floorY - gy - 46, 'rgba(120,150,190,.18)');
  px(gx + 13, gy + 22, 1, floorY - gy - 22, 'rgba(110,140,180,.16)');

  /* 对面门口一盆快枯的绿植 */
  g.fillStyle = '#232f28';
  g.beginPath(); g.moveTo(gx + 5, floorY); g.lineTo(gx + 12, floorY);
  g.lineTo(gx + 11, floorY - 7); g.lineTo(gx + 6, floorY - 7); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(96,120,86,.65)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(gx + 8, floorY - 7);
  g.quadraticCurveTo(gx + 4, floorY - 16, gx + 3, floorY - 22);
  g.moveTo(gx + 8, floorY - 7);
  g.quadraticCurveTo(gx + 13, floorY - 15, gx + 15, floorY - 20);
  g.stroke();

  /* 玻璃上的反光斜条 */
  g.globalAlpha = 0.10;
  g.fillStyle = '#cfe0f2';
  g.beginPath();
  g.moveTo(gx + 6, gy + 2); g.lineTo(gx + 22, gy + 2);
  g.lineTo(gx + 8, gy + gh - 2); g.lineTo(gx, gy + gh - 2);
  g.closePath(); g.fill();
  g.globalAlpha = 1;

  /* 玻璃压条：细木条，别太抢戏 */
  px(gx, gy + gh / 2 - 1, gw, 2, 'rgba(58,40,29,.9)');
  px(gx + gw / 2 - 1, gy, 2, gh, 'rgba(58,40,29,.55)');

  /* 下半截的两块嵌板：一圈凸边，别只剩两块平色块 */
  for (const py of [312, 352]){
    px(x + 16, py, w - 32, 31, '#67482f');
    px(x + 16, py, w - 32, 2, '#8f6a4b');
    px(x + 16, py, 2, 31, 'rgba(160,120,82,.30)');
    px(x + w - 18, py, 2, 31, 'rgba(40,24,16,.35)');
    px(x + 18, py + 2, w - 36, 2, 'rgba(30,18,12,.5)');
    px(x + 18, py + 3, w - 38, 1, 'rgba(150,110,76,.18)');
    px(x + 18, py + 26, w - 36, 2, 'rgba(20,12,8,.55)');
    px(x + 18, py + 28, w - 38, 1, 'rgba(160,120,84,.16)');
    g.globalAlpha = 0.13;
    for (let i = 0; i < 4; i++) px(x + 22 + i * 22, py + 5, 1, 22, '#2a1a12');
    g.globalAlpha = 1;
  }

  /* 黄铜执手：底下一层影，上面一道高光 */
  px(877, 324, 24, 6, 'rgba(20,12,8,.40)');
  px(878, 322, 22, 4, '#a9854f');
  px(878, 322, 22, 1, '#d8b67a');
  px(878, 325, 22, 1, '#7a5a34');
  px(895, 314, 9, 20, '#8f6b3d');
  px(898, 315, 1, 18, 'rgba(236,205,150,.55)');
  px(897, 316, 4, 16, '#b8904f');
  px(893, 309, 7, 7, 'rgba(20,12,8,.35)');
  px(893, 310, 6, 6, '#a9854f');
  px(894, 311, 4, 2, '#dcb87c');
  px(900, 330, 3, 1, 'rgba(40,24,14,.5)');

  /* 玻璃下面那截门板被冷光扫到一点，给木头上留一层冷余晖 */
  const coolSheen = g.createLinearGradient(0, gy + gh, 0, gy + gh + 56);
  coolSheen.addColorStop(0, 'rgba(130,165,205,.10)');
  coolSheen.addColorStop(1, 'rgba(130,165,205,0)');
  g.fillStyle = coolSheen;
  g.fillRect(x + 1, gy + gh, w - 2, 56);

  /* 门下缝隙透进来的冷光 + 落在地上的光斑 */
  px(x + 4, y + h + 2, w - 8, 3, 'rgba(160,190,224,.5)');
  const spill = g.createLinearGradient(0, y + h, 0, H);
  spill.addColorStop(0, 'rgba(148,178,214,.12)');
  spill.addColorStop(0.5, 'rgba(140,170,210,.05)');
  spill.addColorStop(1, 'rgba(140,170,210,0)');
  g.fillStyle = spill;
  g.beginPath();
  g.moveTo(x + 6, y + h + 4);
  g.lineTo(x + w - 6, y + h + 4);
  g.lineTo(x + w + 26, H);
  g.lineTo(x - 26, H);
  g.closePath(); g.fill();
}

function drawGenkanProps(){
  /* 地板铺完之后再补接触影：下駄箱/伞架/门框落地的那一圈，
     否则会被地板的填充盖掉，家具就浮起来了。 */
  const cabSh = g.createLinearGradient(0, 392, 0, 424);
  cabSh.addColorStop(0, 'rgba(8,5,4,.5)');
  cabSh.addColorStop(1, 'rgba(8,5,4,0)');
  g.fillStyle = cabSh;
  g.fillRect(24, 392, 328, 32);
  const usSh = g.createLinearGradient(0, 390, 0, 412);
  usSh.addColorStop(0, 'rgba(8,5,4,.42)');
  usSh.addColorStop(1, 'rgba(8,5,4,0)');
  g.fillStyle = usSh;
  g.fillRect(380, 390, 56, 22);
  g.fillStyle = 'rgba(8,5,4,.28)';
  g.fillRect(776, 394, 136, 9);

  /* 门口地垫：正面看是梯形，猫站的那一格 */
  g.fillStyle = 'rgba(0,0,0,.22)';
  g.beginPath();
  g.moveTo(778, 434); g.lineTo(892, 434); g.lineTo(916, 524); g.lineTo(748, 524);
  g.closePath(); g.fill();

  g.fillStyle = '#5e4b39';
  g.beginPath();
  g.moveTo(776, 430); g.lineTo(890, 430); g.lineTo(914, 518); g.lineTo(752, 518);
  g.closePath(); g.fill();
  g.strokeStyle = '#3e3125'; g.lineWidth = 4;
  g.beginPath();
  g.moveTo(782, 437); g.lineTo(884, 437); g.lineTo(906, 512); g.lineTo(760, 512);
  g.closePath(); g.stroke();
  /* 边框里再压一道细线，读得出「这是块编的垫子」 */
  g.strokeStyle = 'rgba(214,194,164,.28)'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(786, 441); g.lineTo(880, 441); g.lineTo(900, 508); g.lineTo(766, 508);
  g.closePath(); g.stroke();

  /* 垫子的编纹：横线为主，再点几针竖线 */
  g.globalAlpha = 0.14;
  for (let i = 0; i < 6; i++){
    const y = 444 + i * 12;
    px(774 + i * 3, y, 132 - i * 5, 1, '#cbb494');
  }
  for (let i = 0; i < 9; i++){
    const x = 780 + i * 14;
    px(x, 444, 1, 66 - Math.abs(i - 4) * 3, 'rgba(60,46,32,.5)');
  }
  g.globalAlpha = 1;

  /* 垫子边角一点磨旧的灰，不画花纹，免得像污渍 */
  g.fillStyle = 'rgba(214,194,164,.08)';
  g.beginPath(); g.ellipse(858, 500, 20, 6, 0.28, 0, Math.PI * 2); g.fill();

  /* 猫自己的坐垫：在玄关角落，和门垫分开 */
  g.fillStyle = 'rgba(0,0,0,.25)';
  g.beginPath(); g.ellipse(646, 522, 64, 17, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#6b5847';
  g.beginPath(); g.ellipse(646, 516, 62, 17, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7d6753';
  g.beginPath(); g.ellipse(646, 514, 48, 11, 0, 0, Math.PI * 2); g.fill();
  /* 内圈坐下去的那点凹陷 */
  g.fillStyle = 'rgba(52,40,30,.22)';
  g.beginPath(); g.ellipse(646, 518, 42, 8, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(210,188,158,.35)';
  g.lineWidth = 1;
  g.beginPath(); g.ellipse(646, 515, 54, 13, 0, 0, Math.PI * 2); g.stroke();
  /* 缝线：一圈短针脚 */
  g.strokeStyle = 'rgba(226,206,178,.32)';
  g.setLineDash([3, 4]);
  g.beginPath(); g.ellipse(646, 515, 50, 12, 0, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  g.strokeStyle = 'rgba(255,228,190,.14)'; g.lineWidth = 2;
  g.beginPath(); g.ellipse(646, 512, 46, 10, 0, Math.PI * 1.05, Math.PI * 1.55); g.stroke();

  /* 坐垫左边：猫的小鱼玩具（别放在猫身后面，看不见） */
  g.fillStyle = '#8b6a4e';
  g.beginPath(); g.ellipse(556, 518, 16, 6, -0.12, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#a37d5c';
  g.beginPath(); g.ellipse(555, 516, 12, 3, -0.12, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7a5b40';
  g.beginPath(); g.moveTo(570, 516); g.lineTo(580, 509); g.lineTo(578, 523); g.closePath(); g.fill();
  px(546, 515, 2, 2, '#2e2620');
  px(551, 513, 2, 1, '#c9a878');

  /* 拖鞋：放在门垫边上，鞋头朝门口。做成有鞋底、鞋垫、鞋带的鞋型 */
  for (const [sx, sy, rot] of [[732, 463, -0.05], [764, 474, -0.10]]){
    g.save();
    g.translate(sx, sy);
    g.rotate(rot);

    /* 落地的影 */
    g.fillStyle = 'rgba(0,0,0,.30)';
    g.beginPath(); g.ellipse(1, 12, 23, 5.5, 0, 0, Math.PI * 2); g.fill();

    /* 鞋底：比鞋面宽一圈，深色；鞋头略收 */
    g.fillStyle = '#3c2c20';
    g.beginPath(); g.roundRect(-20, 3, 40, 11, 4.5); g.fill();
    px(-19, 12, 38, 1, 'rgba(16,10,8,.55)');
    px(-19, 3, 38, 1, 'rgba(120,96,70,.30)');

    /* 鞋垫：暖棕，前掌压一点脚形的暗 */
    g.fillStyle = '#b8976e';
    g.beginPath(); g.roundRect(-18, 4, 36, 9, 3.5); g.fill();
    px(-17, 4, 34, 1, '#cfa97d');
    g.fillStyle = 'rgba(74,54,36,.28)';
    g.beginPath(); g.ellipse(-8, 8.5, 8, 3.2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(90,68,46,.18)';
    g.beginPath(); g.ellipse(9, 8, 5, 2.6, 0, 0, Math.PI * 2); g.fill();

    /* 鞋头那道包边 */
    g.strokeStyle = 'rgba(90,68,48,.60)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(12, 4); g.quadraticCurveTo(17, 8, 12, 12); g.stroke();

    /* 鞋带：一条横过脚背的深色窄带，底下压影，上缘留一道缝线高光 */
    g.fillStyle = 'rgba(30,20,14,.34)';
    g.beginPath();
    g.moveTo(1, 3); g.quadraticCurveTo(6, 1.2, 12, 3.4);
    g.lineTo(11, 8.2); g.quadraticCurveTo(5, 6.2, 0, 7.6);
    g.closePath(); g.fill();
    g.fillStyle = '#63492f';
    g.beginPath();
    g.moveTo(0.5, 2.6); g.quadraticCurveTo(5.5, 0.8, 11.5, 3.0);
    g.lineTo(10.5, 6.8); g.quadraticCurveTo(5, 5.0, 0, 6.3);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(228,198,158,.46)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0.6, 3.2); g.quadraticCurveTo(5.5, 1.5, 11.3, 3.6); g.stroke();
    g.strokeStyle = 'rgba(28,18,12,.35)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0.4, 6.4); g.quadraticCurveTo(5, 5.1, 10.6, 6.9); g.stroke();

    g.restore();
  }

  /* 门口还没拆的宅配纸箱：本关的主题道具，也把左下角的地板填一填 */
  const bx = 468, by = 470, bw = 54, bh = 30;
  const boxSh = g.createRadialGradient(bx + 30, by + bh + 6, 4, bx + 30, by + bh + 6, 42);
  boxSh.addColorStop(0, 'rgba(8,5,4,.40)');
  boxSh.addColorStop(1, 'rgba(8,5,4,0)');
  g.fillStyle = boxSh;
  g.fillRect(bx - 14, by + bh - 6, 100, 44);

  /* 正面 */
  px(bx, by + 8, bw, bh - 4, '#7a5b3d');
  px(bx, by + 8, bw, 1, '#9a7852');
  px(bx, by + bh + 2, bw, 2, 'rgba(40,24,14,.35)');
  /* 顶面：一点点斜上去 */
  g.fillStyle = '#946f4a';
  g.beginPath();
  g.moveTo(bx, by + 8); g.lineTo(bx + bw, by + 8);
  g.lineTo(bx + bw + 7, by + 2); g.lineTo(bx + 7, by + 2);
  g.closePath(); g.fill();
  /* 右侧面 */
  g.fillStyle = '#5f4530';
  g.beginPath();
  g.moveTo(bx + bw, by + 8); g.lineTo(bx + bw + 7, by + 2);
  g.lineTo(bx + bw + 7, by + bh - 2); g.lineTo(bx + bw, by + bh + 2);
  g.closePath(); g.fill();

  /* 胶带：顶面一条、正面一条竖的 */
  g.globalAlpha = 0.55;
  px(bx + 22, by + 2, 6, 7, '#c4ac86');
  px(bx + 24, by + 8, 6, bh - 4, '#c4ac86');
  px(bx + 24, by + 10, 2, bh - 8, '#dccaa8');
  g.globalAlpha = 1;

  /* 运单：白纸 + 两道条码 + 一点红章 */
  px(bx + 6, by + 16, 24, 14, '#e6ddc8');
  px(bx + 6, by + 16, 24, 1, '#f3ecd9');
  g.globalAlpha = 0.7;
  for (let i = 0; i < 7; i++) px(bx + 8 + i * 3, by + 20, i % 2 ? 2 : 1, 6, '#3a3630');
  g.globalAlpha = 1;
  px(bx + 20, by + 27, 6, 2, 'rgba(160,64,52,.65)');
  /* 箱角的一道高光 */
  g.strokeStyle = 'rgba(230,206,170,.25)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(bx + 1, by + 9); g.lineTo(bx + 1, by + 8 + bh - 5); g.stroke();

  /* 箱边靠着一封拆开的信 */
  g.save();
  g.translate(bx - 14, by + 36);
  g.rotate(0.14);
  px(-16, -7, 34, 15, '#cfc3aa');
  px(-16, -7, 34, 1, '#e4dac2');
  px(-16, 6, 34, 1, 'rgba(90,70,50,.35)');
  g.strokeStyle = 'rgba(90,70,50,.45)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(-16, -7); g.lineTo(0, 2); g.lineTo(18, -7); g.stroke();
  g.restore();

  /* 下駄箱底下的两双鞋：提亮一点，别全黑 */
  g.fillStyle = '#3a332e';
  g.beginPath(); g.ellipse(132, 508, 15, 6, 0.05, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(166, 512, 15, 6, -0.04, 0, Math.PI * 2); g.fill();
  px(122, 496, 9, 12, '#302a27'); px(128, 492, 8, 12, '#3f3833');
  px(158, 500, 9, 12, '#302a27'); px(164, 496, 8, 12, '#3f3833');
  px(122, 496, 9, 1, '#6a5d52'); px(158, 500, 9, 1, '#6a5d52');
}

function drawGenkan(t){
  px(0, 0, W, H, '#141220');

  /* 天花板压一条暗边，把墙顶读出来 */
  px(0, 0, W, 12, '#191214');
  px(0, 12, W, 2, 'rgba(0,0,0,.35)');

  drawGenkanWall();
  drawGenkanWindow();
  drawGenkanLamp(t);

  drawWallClock();
  drawWallMirror();
  drawKeyRack();
  drawShoeCabinet();
  drawCoatRack();
  drawUmbrellaStand();
  drawGenkanFloor(t);
  drawGenkanDoor(t);

  /* 面板到监视器之间那根明装线 */
  px(741, 198, 2, 30, '#241c18');
  px(741, 226, 2, 1, '#4a3a30');
  g.strokeStyle = '#241c18'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(741, 200); g.quadraticCurveTo(760, 180, 780, 178);
  g.stroke();

  drawGenkanProps();

  /* 门边的电灯开关：玄关的小细节，也让中间这面墙不空 */
  g.fillStyle = 'rgba(0,0,0,.32)';
  g.beginPath(); g.roundRect(664, 303, 26, 34, 4); g.fill();
  g.fillStyle = '#c9bda6';
  g.beginPath(); g.roundRect(662, 300, 24, 32, 3); g.fill();
  g.strokeStyle = 'rgba(60,45,32,.55)'; g.lineWidth = 1;
  g.beginPath(); g.roundRect(662, 300, 24, 32, 3); g.stroke();
  g.fillStyle = '#b6a98f';
  g.beginPath(); g.roundRect(664, 302, 20, 28, 2); g.fill();
  px(662, 300, 24, 2, 'rgba(236,226,204,.55)');
  px(668, 308, 12, 8, '#e6dcc6');
  px(668, 308, 12, 3, '#93846a');
  px(673, 317, 2, 2, '#a8703c');       // 夜里亮着的小指示灯
  px(673, 317, 1, 1, '#e6b86a');
  px(662, 331, 24, 1, 'rgba(60,45,32,.4)');

  /* 室外冷光在墙面上的余晖（门缝附近） */
  const rim = g.createLinearGradient(770, 0, 960, 0);
  rim.addColorStop(0, 'rgba(130,165,205,0)');
  rim.addColorStop(1, 'rgba(130,165,205,.07)');
  g.fillStyle = rim;
  g.fillRect(740, 90, 220, 320);
}

function render(t, beat){
  g.imageSmoothingEnabled = false;

  if (USE_PLATE && plateReady){
    px(0, 0, W, H, '#141220');
    g.drawImage(plate, 0, 0, W, H);
  } else {
    drawGenkan(t);
  }

  drawNight();

  drawMotes(t);
  drawCalendar();

  const mon = monitorState(beat);
  drawDoorSilhouette(mon);
  drawSlip(beat);

  const cat = catAnim(beat, t);
  if (cat.visible && cat.alpha > 0.01){
    g.globalAlpha = cat.alpha;
    CAT960.draw(g, cat.x, cat.y, cat.air, cat.pose, cat.dir, t);
    g.globalAlpha = 1;
  }
  if (cat.grab > 0.01) drawGrabHand(cat);

  drawPanel(beat, t, mon);
  drawMonitor(beat, t, mon);

  drawEffects(t);
  if (window.NEKO_FILM) NEKO_FILM(g);
  drawFlash(t);
  drawStrip(beat);
}

/* ---------- HUD ---------- */
function updateHUD(beat){
  const sec = CHART_INTERCOM.sectionAtBeat(beat);
  const hold = activeHold(beat);
  const mon = monitorState(beat);

  if (hold){
    secEl.textContent = '通話中';
    secEl.classList.remove('danger');
    secEl.style.color = '#8fe0cf';
  } else {
    secEl.textContent = sec.label || '';
    secEl.classList.remove('danger');
    secEl.style.color = '';
  }

  comboEl.textContent = combo > 1 ? combo : '';
  messEl.textContent = missed ? '漏 ' + missed : '';
  barEl.style.width = clamp(beat / TOTAL, 0, 1) * 100 + '%';

  updateCueCard(beat);

  if (DEBUG){
    const c = activeCueAt(beat);
    const cat = catAnim(beat, nowSec());
    dbgEl.style.display = 'block';
    dbgEl.innerHTML =
      `b ${beat.toFixed(2)} · ${sec.name} · ${CHART_INTERCOM.variant}<br>` +
      `cue ${c ? c.kind + '@' + c.at : '-'} · mon ${mon.on ? mon.type + '/' + mon.status : '-'}<br>` +
      `cat ${cat.atDoor ? 'door' : 'base'}${cat.visible ? '' : ' hidden'} · air ${cat.air.toFixed(0)}<br>` +
      `hits ${hits} miss ${missed} extra ${whiffs}${hold ? ' · hold' : ''}`;
  }
}

/* ---------- 自动测试 ---------- */
function bot(beat){
  for (const t of TARGETS){
    if (t.hit || t.done) continue;
    if (beat >= t.beat - 0.02){
      if (t.kind === 'release'){
        const d = BY_BEAT.get(t.pairBeat);
        if (!d || !d.hit){ t.done = true; continue; }
      }
      t.hit = true;
      t.done = true;
      hit(t, 0);
      if (t.kind === 'hold') spaceDown = true;
      if (t.kind === 'release') spaceDown = false;
    }
  }
}

/* ---------- 主循环 ---------- */
let lastT = nowSec();
let pressedOnce = false, releasedOnce = false, catOnce = false, missedOnce = false;

function loop(ts){
  requestAnimationFrame(loop);
  const t = ts / 1000;
  lastT = t;

  if (FREEZE != null){
    if (state !== 'play') start();
    if (state === 'play'){
      /* 截图用：freeze 时按 pressat / releaseat / catat 给出的拍直接判中，
         这样能看见长按、通話中、猫被按住的画面。 */
      if (PRESS_AT != null && !pressedOnce && FREEZE >= PRESS_AT){
        pressedOnce = true;
        const tg = BY_BEAT.get(PRESS_AT);
        if (tg && (tg.kind === 'tap' || tg.kind === 'hold')) hit(tg, 0);
      }
      if (RELEASE_AT != null && !releasedOnce && FREEZE >= RELEASE_AT){
        releasedOnce = true;
        const tg = BY_BEAT.get(RELEASE_AT);
        if (tg && tg.kind === 'release' && tg.pairBeat != null &&
            BY_BEAT.get(tg.pairBeat).hit) hit(tg, 0);
      }
      if (CAT_AT != null && !catOnce && FREEZE >= CAT_AT){
        catOnce = true;
        const tg = BY_BEAT.get(CAT_AT);
        if (tg && tg.kind === 'cat') hit(tg, 0);
      }
      if (MISS_AT != null && !missedOnce && FREEZE >= MISS_AT){
        missedOnce = true;
        const tg = BY_BEAT.get(MISS_AT);
        if (tg && !tg.hit && !tg.done) miss(tg);
      }
      updateHUD(FREEZE);
      render(t, FREEZE);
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
    if (CAT_AT != null && !catOnce && beat >= CAT_AT){
      catOnce = true; onCat();
    }

    schedule();
    if (BOT || AUTO) bot(beat);

    for (const tg of TARGETS){
      if (tg.hit || tg.done) continue;
      if (beat > tg.beat + HIT_SEC() / BEAT) miss(tg);
    }

    updateHUD(beat);
    if (beat >= TOTAL) finish();
    render(t, beat);
  } else {
    render(t, state === 'menu' ? 0 : songBeat());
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

  if (e.code === 'Space'){
    e.preventDefault();
    if (state === 'play') onDown();
    else if (state === 'menu' && !SOUNDS) start();
  } else if (e.code === 'KeyA'){
    e.preventDefault();
    if (state === 'play') onCat();
  }
});

addEventListener('keyup', e => {
  if (e.code === 'Space' && state === 'play') onUp();
});

canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (state === 'play') onDown();
});
canvas.addEventListener('pointerup', e => {
  e.preventDefault();
  if (state === 'play') onUp();
});

/* Esc 暂停 / 失焦保护 */
PAUSE.attach({
  overlay,
  canPause: () => state === 'play' && FREEZE == null,
  getBeat: () => songBeat(),
  onPause: () => { state = 'pause'; spaceDown = false; regrab = false; hideCue(); },
  onResume: (beat) => {
    state = 'play';
    regrab = activeHold(beat);
    const nowA = (!NO_AUDIO && typeof Snd !== 'undefined' && Snd.isReady()) ? Snd.now() : 0;
    startAudioT = nowA - beat * BEAT;
    startPerfT  = performance.now() / 1000 - beat * BEAT;
  },
  onRetry: () => start(),
});

/* ---------- 声音试听 ---------- */
function playDemo(what){
  if (typeof Snd === 'undefined') return;
  let at = 0;
  try{
    Snd.init();
    if (Snd.ctx.state === 'suspended') Snd.ctx.resume();
    at = Snd.now() + 0.06;
  }catch (_){ return; }
  if (what === 'bell') Snd.visit(at, '', 1);
  else if (what === 'delivery') Snd.visit(at, 'delivery', 1);
  else if (what === 'manager') Snd.visit(at, 'manager', 1);
  else if (what === 'sales') Snd.visit(at, 'sales', 1);
  else if (what === 'lineoff') Snd.lineOff(at, 1);
  else if (what === 'cat'){ Snd.mrrp(at, 1); }
  else if (what === 'tour'){
    Snd.visit(at, 'delivery', 1);
    Snd.visit(at + 1.15, 'manager', 1);
    Snd.visit(at + 2.30, 'sales', 1);
  }
}

function buildSoundsPage(){
  overlay.innerHTML = `
    <h1>四种声音</h1>
    <p class="sub">门铃之后，那一下小声音才是「是谁」</p>
    <div class="sounds">
      <button class="ghost" data-s="bell">门铃（纯）</button>
      <button class="ghost" data-s="delivery">宅配（ピッ）</button>
      <button class="ghost" data-s="manager">管理人（チャラ）</button>
      <button class="ghost" data-s="sales">訪問販売（サラサラ）</button>
      <button class="ghost" data-s="lineoff">管理人（ツー）</button>
      <button class="ghost" data-s="cat">猫（mrrp）</button>
      <button class="ghost" data-s="tour">依次听三个访客</button>
    </div>
    <div class="how">
      <div><i>宅配</i><span>ピッ · 一声、平的电子音 · 下一拍点一下</span></div>
      <div><i>管理人</i><span>チャラ · 一串钥匙的金属声 · 按住，ツー再松</span></div>
      <div><i>訪問販売</i><span>サラサラ · 又长又软的纸声 · 下一拍别动</span></div>
      <div><i>猫</i><span>项铃 + 低低的 mrrp（没有门铃）· 下一拍按 A</span></div>
    </div>
    <p class="note">连听时底鼓就是拍子：门铃响后空一整拍，才动手。<br>门铃本身不说明是谁，门铃后面的小尾巴才说明。</p>
    <button class="ghost" onclick="location.href='intercom.html'">回到关卡</button>
    <p class="key">空格＝开始　Esc＝暂停</p>
  `;
  overlay.style.display = '';
  overlay.classList.add('show');
  overlay.querySelectorAll('.sounds button').forEach(b => {
    b.onclick = () => playDemo(b.getAttribute('data-s'));
  });
}

/* ---------- 初始化 ---------- */
buildLane();

if (SOUNDS){
  buildSoundsPage();
} else {
  document.getElementById('btn').onclick = start;
  document.getElementById('cal').onclick = () => CALIB.open();
  document.getElementById('cal').textContent = CALIB.label();
  DIFF.mount(document.getElementById('diffslot'), BEST_KEY, HARD_NOTE);
}

if (AUTO || BOT || FREEZE != null || PRESS_AT != null || CAT_AT != null){
  setTimeout(() => { if (state === 'menu') start(); }, 60);
}

if (QP.get('selftest') === '1'){
  for (const t of TARGETS){
    t.hit = true; t.done = true;
    JUDGE.judge(0);
    hits++;
    if (t.kind === 'tap') tapHits++;
    else if (t.kind === 'hold') holdHits++;
    else if (t.kind === 'release') releaseHits++;
    else catHits++;
  }
  const s = JUDGE.summary(TARGETS.length);
  document.title = 'SELFTEST hits=' + s.hits + ' missed=' + s.miss +
    ' extra=' + s.extra + ' rank=' + s.rank + ' targets=' + s.total +
    ' cues=' + CHART_INTERCOM.cues.length + ' fakes=' + FAKES.length +
    ' holds=' + SPANS.length + ' cats=' + CAT_TARGETS.length +
    ' variant=' + CHART_INTERCOM.variant;
  console.log(document.title);
} else {
  requestAnimationFrame(loop);
}

})();
