/* ============================================================
   終電 —— 第四关（社会·深夜 · 正面过道）
   画面按 960×540 原生坐标画（早期的 320×180 三倍放大已经换掉），
   所有动态都按「拍」算，不按秒 —— 方便定格检查。
   ============================================================ */
(function(){
  'use strict';

  const canvas = document.getElementById('c');
  const mainG  = canvas.getContext('2d');
  let g = mainG;

  const W = 960, H = 540;
  const CW = W, CH = H;                           // 原生坐标

  const QP = new URLSearchParams(location.search);
  const NO_AUDIO = QP.get('noaudio') === '1';
  const BOT      = QP.get('bot') === '1';
  const AUTO     = QP.get('auto') === '1';
  const DEBUG    = QP.get('debug') === '1';
  const FREEZE   = QP.has('freeze') ? parseFloat(QP.get('freeze')) : null;
  const PRESS_AT = QP.has('pressat') ? parseFloat(QP.get('pressat')) : null;
  const POSE     = QP.get('pose') || '';          // 定格时强行摆一个姿势
  const SEEK_BAR = Math.max(0, Math.min(CHART_TRAIN.totalBars,
                            QP.has('seek') ? parseInt(QP.get('seek'), 10) : 0));

  const BEAT  = CHART_TRAIN.BEAT;                 // 60 / 104 ≈ 0.577 秒
  const TOTAL = CHART_TRAIN.totalBeats;           // 128 拍 ≈ 74 秒
  const HIT_SEC = () => JUDGE.window;

  /* ---------- 配色 ---------- */
  const T = {
    void:'#07080e',
    panel:'#202634', panelHi:'#2e3646',
    glassTop:'#0a1120', glassLo:'#1b2a44', glassHorizon:'#16233c',
    bldFar:'#142033', bldNear:'#1d2b47',
    cityA:'#f7cd8a', cityB:'#ff9d63', cityC:'#7fd8ff',
    mull:'#3a4352', mullHi:'#4a5566',
    sill:'#242b38', sillHi:'#333c4c',
    lap:'#262c38', lapHi:'#333b4a', lapLo:'#1c212b',
    bag:'#5a4838', bagHi:'#6f5a45', bagLo:'#42342a', bagDeep:'#2a2018',
    cat:'#e8e3d8', catLo:'#3a3040', catShade:'#cfc6b8',
    skin:'#e0b48c', skinLo:'#c99a72',
    sleeve:'#39404f', cuff:'#2e3442',
    uniform:'#2b3244', cap:'#20263a', badge:'#d8b25a',
    tunnel:'#05060a',
  };
  const COL = { ok:'#f3c46a', bad:'#e0777f' };

  /* ---------- 状态 ---------- */
  let state = 'menu';                 // menu | play | result
  let nextStep = 0;                   // 按八分音符排 audio
  let startAudioT = 0, startPerfT = 0;
  let keyDown = false;

  let hits = 0, missed = 0, combo = 0, bestCombo = 0, whiffs = 0;
  let tapsHit = 0, holdsHit = 0, swaysHit = 0, earlyReleases = 0;
  let skipped = 0;
  let flashColor = null, flashUntil = 0;
  let effects = [];
  let lastHitKind = '', lastHitAt = -9;

  let TARGETS = [], BY_BEAT = new Map(), PAIR_OF = new Map(), SPANS = [];
  let SWAYS = [];
  let FIRST_TARGET = 1e9;

  function buildLane(){
    CHART_TRAIN.use(JUDGE.chartName);

    PAIR_OF = new Map();
    for (const s of CHART_TRAIN.spans) PAIR_OF.set(s.to, s.from);

    TARGETS = CHART_TRAIN.actions.map((e, i) => ({
      beat: e.beat, kind: e.kind, src: e,
      pairBeat: PAIR_OF.get(e.beat),
      hit: false, done: false, i,
    }));
    BY_BEAT = new Map(TARGETS.map(t => [t.beat, t]));
    SPANS = CHART_TRAIN.spans.map(s => ({
      from: s.from, to: s.to,
      downT: BY_BEAT.get(s.from), upT: BY_BEAT.get(s.to),
    }));
    SWAYS = TARGETS.filter(t => t.kind === 'swayL' || t.kind === 'swayR')
                   .map(t => ({ beat: t.beat, dir: t.kind === 'swayL' ? -1 : 1 }));
    FIRST_TARGET = TARGETS.length ? TARGETS[0].beat : 1e9;
  }

  /* ---------- DOM ---------- */
  const screenEl = document.getElementById('screen');
  const overlay  = document.getElementById('overlay');
  const secEl    = document.getElementById('sec');
  const comboEl  = document.getElementById('combo');
  const messEl   = document.getElementById('mess');
  const barEl    = document.getElementById('barfill');
  const beatEl   = document.getElementById('beat');

  /* ---------- 画图小工具（原生坐标） ---------- */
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
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = p => p * p * (3 - 2 * p);
  const hash = n => {
    const x = Math.sin(n * 91.7 + 13.1) * 43758.5453;
    return x - Math.floor(x);
  };
  const nowSec = () => performance.now() / 1000;

  /** 圆角的横带：一行 2px，四角收进去，别用硬直角 */
  function roundedBand(x, y, w, h, c, r){
    g.fillStyle = c;
    for (let i = 0; i < h; i += 2){
      let ins = 0;
      if (i < r) ins = r - Math.sqrt(Math.max(0, r * r - (r - i) * (r - i)));
      if (i > h - r){
        const q = i - (h - r);
        ins = Math.max(ins, r - Math.sqrt(Math.max(0, r * r - q * q)));
      }
      g.fillRect(Math.round(x + ins), Math.round(y + i),
                 Math.round(w - ins * 2), 2);
    }
  }

  /* ============================================================
     场景：正面过道 · 主角居中，左右长椅，站着坐着的人
     （960×540 原生坐标；所有动态都按拍算，?freeze= 能定死）
     ============================================================ */
  const IX = {
    ceil:'#1a1f29', ceilHi:'#262e3b', ceilLo:'#121720', ceilSeam:'#0d1118',
    lamp:'#e8cd97', lampHi:'#fff0c9', lampLo:'#b8934f', lampGlow:'#f3c46a',
    wall:'#242c3a', wallHi:'#2b3444', wallLo:'#1b2230', wallSeam:'#171d27',
    frame:'#3a4352', frameHi:'#5d6a7d', frameLo:'#252c38', rubber:'#121720',
    sill:'#1d232e', sillHi:'#3a4556',
    floor:'#141922', floorHi:'#1e2532', floorLo:'#0d1117', floorSeam:'#0f141c',
    bench:'#2e4a51', benchHi:'#436a71', benchLo:'#1d353b', benchDeep:'#122327',
    metal:'#5c6675', metalHi:'#93a1b3', metalLo:'#333c48',
    strap:'#8f9cb0', strapHi:'#c2cede', strapLo:'#5c6879',
    coat:'#3a465d', coatHi:'#56647f', coatLo:'#2a3244', coatShadow:'#1e2532',
    scarf:'#8e7047', scarfHi:'#b09163', scarfLo:'#6a5031',
    uni:'#2a3450', uniHi:'#42527a', uniLo:'#1b2233', cap:'#161d2c', capBand:'#c9a45a',
    badge:'#d8b25a',
    skin:'#dcb08a', skinHi:'#efcaa4', skinLo:'#b68a64', skinShade:'#9a7354',
    hair:'#22232b', hairHi:'#3a3b48',
  };
  const PT = {
    a:{ coat:'#3d4350', coatHi:'#4e5564', coatLo:'#2e3440', pant:'#2b313b', pantLo:'#222730',
        shoe:'#15181e', hair:'#23232c', skin:'#d7ab84', scarf:'#6f5a40', scarfHi:'#a89070', accent:'#8a949f' },
    b:{ coat:'#484238', coatHi:'#5a5346', coatLo:'#35302a', pant:'#302d27', pantLo:'#26241f',
        shoe:'#191612', hair:'#2a231c', skin:'#cda07b', scarf:'#5d4a35', scarfHi:'#967d5c', accent:'#a8865c' },
    c:{ coat:'#3a3b4a', coatHi:'#4a4c5e', coatLo:'#2c2d39', pant:'#2a2b35', pantLo:'#212229',
        shoe:'#15161d', hair:'#2c2732', skin:'#d8ac86', scarf:'#7d4a44', scarfHi:'#b0746b', accent:'#b0736c' },
    d:{ coat:'#36424a', coatHi:'#45545e', coatLo:'#28323a', pant:'#252e35', pantLo:'#1d252b',
        shoe:'#14181c', hair:'#22262b', skin:'#d4a781', scarf:'#49707a', scarfHi:'#7aa2ac', accent:'#6f9aa5' },
    e:{ coat:'#433a48', coatHi:'#554a5c', coatLo:'#332c38', pant:'#2c2732', pantLo:'#24202a',
        shoe:'#171419', hair:'#2b2430', skin:'#d9ad88', scarf:'#6d5a6e', scarfHi:'#a08aa0', accent:'#a88ba8' },
    f:{ coat:'#3b3f3a', coatHi:'#4b504a', coatLo:'#2d312c', pant:'#282c28', pantLo:'#1f231f',
        shoe:'#141614', hair:'#24261f', skin:'#cfa27c', scarf:'#5f6b4a', scarfHi:'#93a175', accent:'#8fa06a' },
  };

  /* ---------- 主角 / 包 / 手 的位置（原生） ---------- */
  const BAG   = { x: 394, y: 414, w: 172, h: 104 };
  const HEAD  = { x: 480, y: 372, rx: 32, ry: 25 };
  const HAND_REST   = { x: 567, y: 444 };
  const PAT_POSE    = { x: 498, y: 344 };
  const SPAN_POSE   = { x: 480, y: 420 };
  const STEADY_POSE = { x: 597, y: 453 };
  const SH_L = { x: 408, y: 314 };
  const SH_R = { x: 552, y: 314 };
  const CON_IDLE = { x: 474, footY: 409.5, h: 120 };
  const CON_NEAR = { x: 306, footY: 538, h: 286 };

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

  function strokePoly(pts, c, w){
    g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'miter';
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath(); g.stroke();
  }

  function dashLine(x0, y0, x1, y1, c, w, on, off){
    g.strokeStyle = c; g.lineWidth = w; g.setLineDash([on, off]);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.setLineDash([]);
  }

  function ik2(sx, sy, hx, hy, l1, l2, side){
    const dx = hx - sx, dy = hy - sy;
    const d0 = Math.hypot(dx, dy) || 0.001;
    const d = clamp(d0, Math.abs(l1 - l2) + 1, l1 + l2 - 1);
    const ux = dx / d0, uy = dy / d0;
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    return [sx + ux * a - uy * h * side, sy + uy * a + ux * h * side];
  }

  /* ============================================================
     背景乘客精灵表（art/train-crowd-sheet.png）
     3×2 格，格 240×280，锚点 = 脚底正中 (120, 274)。
     图没到、没这个文件、或者 ?crowd=0 时，全部退回代码画的版本。
     ============================================================ */
  const MICRO = QP.get('micro') !== '0';   // ?micro=0 关掉乘客的待机微动
  const CROWD = { img: null, ready: false };
  const COND  = { img: null, ready: false };
  if (QP.get('crowd') !== '0'){
    const ciw = new Image();
    ciw.onload = () => { CROWD.img = ciw; CROWD.ready = true; };
    ciw.src = 'art/train-crowd-sheet.png';
    const cco = new Image();
    cco.onload = () => { COND.img = cco; COND.ready = true; };
    cco.src = 'art/train-conductor-sheet.png';
  }

  /* 包里探头的猫：和合わせ / 家 / インターホン共用的 3×2 表情表。
     ?catbag=0 或图没到就退回代码猫。 */
  const CATBAG = { img: null, ready: false };
  const CBP_W = 160, CBP_H = 160, CBP_AX = 80, CBP_AY = 158;
  if (QP.get('catbag') !== '0'){
    const cimg = new Image();
    cimg.onload = () => { CATBAG.img = cimg; CATBAG.ready = true; };
    cimg.src = 'art/catbag-sheet.png';
  }

  /** 把第 i 格贴到 (x, footY)，sc 是倍数，flip 时左右镜像。没贴图返回 false */
  function crowdFrame(i, x, footY, sc, flip){
    if (!CROWD.ready) return false;
    const cw = 240, ch = 280, ax = 120, ay = 274;
    /* 乘客只换表情/姿态帧，待机是钉死的；按 x 错开相位补 1px 呼吸 */
    const br = MICRO
      ? Math.round(Math.sin(nowSec() * 1.6 + x * 0.06) * 0.8) : 0;
    g.save();
    g.translate(x, footY + br);
    if (flip) g.scale(-1, 1);
    if (sc !== 1) g.scale(sc, sc);
    g.drawImage(CROWD.img, (i % 3) * cw, (i / 3 | 0) * ch, cw, ch,
                -ax, -ay, cw, ch);
    g.restore();
    return true;
  }

  /** 查票员精灵：格 260×360，锚点脚底正中 (130, 352)，人物 318 高 */
  function condFrame(i, x, footY, k){
    const cw = 260, ch = 360, ax = 130, ay = 352;
    g.drawImage(COND.img, (i % 3) * cw, (i / 3 | 0) * ch, cw, ch,
                x - ax * k, footY - ay * k, cw * k, ch * k);
  }

  /* ============================================================
     车身的动态
     ============================================================ */

  /** 包往边上滑了几像素。只由库里的「大晃」决定，假动作不滑 */
  function bagShiftAt(beat){
    let sh = 0;
    for (const t of TARGETS){
      if (t.kind !== 'steady') continue;
      const cue = t.beat - 1;
      if (beat < cue) continue;
      const slip = 18 * smooth(clamp((beat - cue) / 1, 0, 1));
      if (t.hit && beat >= t.beat){
        sh = Math.max(sh, slip * clamp(1 - (beat - t.beat) * 3, 0, 1));
      } else if (t.done && !t.hit && beat >= t.beat){
        sh = Math.max(sh, Math.min(33, slip + 9));      // 没扶住，包贴到边上了
      } else {
        sh = Math.max(sh, slip);
      }
    }
    if (POSE === 'jolt') sh = Math.max(sh, 18);
    return sh;
  }

  /** 方向晃的视觉：车身往 dir 压过去。提示拍开始起势、动作拍到顶，再落回去。
      提示音在动作前一拍，所以这一拍也已经能看到车身在压。 */
  function swayLeanAt(beat){
    let lean = 0;
    for (const s of SWAYS){
      const q = beat - s.beat;
      if (q < -1 || q > 1.6) continue;
      const a = q < 0 ? smooth(clamp(q + 1, 0, 1))
                      : 1 - smooth(clamp(q / 1.2, 0, 1));
      lean += s.dir * a;
    }
    return clamp(lean, -1.4, 1.4);
  }

  /** 包相对胸口的位置：大晃会滑，左右压时包被惯性甩向反侧 */
  function bagDxAt(beat){
    return bagShiftAt(beat) - swayLeanAt(beat) * 21;
  }

  /** 整节车厢的横向晃动：平时一点点，大晃那一下是几拍的衰减摆动 */
  function carSway(beat){
    let dx = Math.sin(beat * Math.PI * 0.55) * 3.0;
    for (const t of TARGETS){
      if (t.kind === 'steady' && beat >= t.beat - 1 && beat < t.beat + 2){
        const q = beat - (t.beat - 1);
        dx += 10.2 * Math.exp(-q * 3.2) * Math.cos(q * 8.0);
      }
    }
    for (const f of CHART_TRAIN.fakes) if (f.kind === 'rock'){
      const q = beat - f.beat;
      if (q >= 0 && q < 1.2) dx += 3.6 * Math.exp(-q * 4) * Math.cos(q * 9);
    }
    return { x: Math.round(dx), y: Math.round(Math.sin(beat * Math.PI * 0.27) * 2.4) };
  }

  /* ============================================================
     静态车厢：天花板 / 侧墙 / 车窗框 / 地面 / 长椅 / 坐着的乘客
     这些东西只跟坐标有关，和拍无关 —— 先画进一张带出血的画布，
     每帧整张贴回去，既稳又省。窗洞是抠空的，城市每帧画在后面。
     ============================================================ */
  const PAD = 48;
  const SHELL = document.createElement('canvas');
  SHELL.width = W + PAD * 2; SHELL.height = H + PAD * 2;
  const shellG = SHELL.getContext('2d');
  let shellReady = false;
  let shellCrowd = false;      // 这张壳是用贴图版乘客画的吗（贴图晚到时重画一次）

  function winPts(side){
    return side === 'L'
      ? [[-40, 108], [336, 190], [336, 254], [-40, 324]]
      : [[W + 40, 108], [624, 190], [624, 254], [W + 40, 324]];
  }

  const WIN = {
    L: { x0: -40, x1: 336, yt0: 108, yb0: 324, yt1: 190, yb1: 254 },
    R: { x0: W + 40, x1: 624, yt0: 108, yb0: 324, yt1: 190, yb1: 254 },
  };

  function bpOf(m, u, v){
    const x  = lr(m.x0, m.x1, u);
    const yt = lr(m.yt0, m.yt1, u);
    const yb = lr(m.yb0, m.yb1, u);
    return [x, lr(yt, yb, v)];
  }

  function buildShell(){
    const prev = g;
    g = shellG;
    g.setTransform(1, 0, 0, 1, PAD, PAD);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    // 墙先铺满整块出血区，晃车时不会露边
    g.fillStyle = lg(0, -PAD, 0, H + PAD, [
      [0, '#2b3342'], [0.24, '#252d3b'], [0.62, '#1e2531'], [1, '#171d26']
    ]);
    g.fillRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2);

    paintWallSeams();
    punchGlass();
    paintCeiling();
    paintFloor();
    paintEndWall();
    paintWindowFrames();
    paintBenches();
    paintSeated();
    paintShellAir();

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g = prev;
    shellReady = true;
    shellCrowd = CROWD.ready;
  }

  /* ---------- 墙板：窗上下那两条窄墙的拼缝 ---------- */
  function paintWallSeams(){
    for (const side of ['L', 'R']){
      const m = WIN[side];
      for (const u of [0.06, 0.22, 0.38, 0.54, 0.70, 0.86]){
        const x = lr(m.x0, m.x1, u);
        const xl = Math.min(x, W - x);
        const yTop = lr(m.yt0, m.yt1, u);
        const yBot = lr(m.yb0, m.yb1, u);
        const ceilY = 78 + (xl + 40) * 120 / 520;
        const benchY = 359 - (xl + 40) * 107 / 376;

        if (ceilY + 2 < yTop - 2){
          line(x, ceilY + 2, x, yTop - 2, '#151b25', 2);
          line(x + 2, ceilY + 2, x + 2, yTop - 2, 'rgba(78,92,112,.28)', 1);
        }
        if (yBot + 3 < benchY - 2){
          line(x, yBot + 3, x, benchY - 2, '#151b25', 2);
          line(x + 2, yBot + 3, x + 2, benchY - 2, 'rgba(78,92,112,.24)', 1);
        }
      }
    }
  }

  /* ---------- 窗洞：把玻璃那块从墙里抠掉 ---------- */
  function punchGlass(){
    g.globalCompositeOperation = 'destination-out';
    for (const side of ['L', 'R']) poly(winPts(side), '#000');
    g.globalCompositeOperation = 'source-over';
  }

  /* ---------- 天花板：两块顶板、两条灯带、拼缝 ---------- */
  function paintCeiling(){
    const pts = [[-PAD, -PAD], [W + PAD, -PAD], [W + PAD, 78], [480, 198], [-PAD, 78]];
    poly(pts, lg(480, -PAD, 480, 198, [
      [0, '#2b3442'], [0.45, '#232b37'], [1, '#171d26']
    ]));

    // 拼缝只画到中段就淡掉，别在灭点上汇成一团放射线
    g.globalAlpha = 0.26;
    const tEnd = (120 + PAD) / (198 + PAD);
    for (const x of [-20, 120, 260, 700, 840, 980]){
      line(x, -PAD, Math.round(x + (480 - x) * tEnd), 120, IX.ceilSeam, 2);
    }
    g.globalAlpha = 0.16;
    for (const y of [24, 84]){
      const half = 480 + (y + PAD) * 1.9;
      line(480 - half, y, 480 + half, y, IX.ceilSeam, 2);
    }
    g.globalAlpha = 1;

    // 两条灯带，从画面上方一直收进灭点
    for (const s of [-1, 1]){
      const c0 = 480 + s * 180, c1 = 480 + s * 6;
      const w0 = 52, w1 = 14;
      poly([[c0 - w0, -PAD], [c0 + w0, -PAD], [c1 + w1, 194], [c1 - w1, 194]], '#222a37');
      poly([[c0 - w0 + 9, -PAD], [c0 + w0 - 9, -PAD], [c1 + w1 - 4, 194], [c1 - w1 + 4, 194]], '#121722');
      poly([[c0 - w0 + 18, -PAD], [c0 + w0 - 18, -PAD], [c1 + w1 - 6, 194], [c1 - w1 + 6, 194]],
           lg(0, -PAD, 0, 194, [
             [0, 'rgba(228,205,160,.84)'], [0.5, 'rgba(206,176,124,.62)'],
             [0.84, 'rgba(190,158,104,.30)'], [1, 'rgba(180,146,92,0)']
           ]));
      poly([[c0 - 16, -PAD], [c0 + 16, -PAD], [c1 + 4, 194], [c1 - 4, 194]],
           lg(0, -PAD, 0, 194, [
             [0, '#f0dfbd'], [0.5, '#dfc899'], [0.82, '#b89765'], [1, 'rgba(150,118,70,0)']
           ]));
    }

    // 灯管的接缝（横档），让灯带读起来是一节一节的
    for (const s of [-1, 1]){
      const c0 = 480 + s * 180, c1 = 480 + s * 6;
      for (const y of [-6, 44, 92, 138, 176]){
        const t = (y + PAD) / (194 + PAD);
        const cx = c0 + (c1 - c0) * t;
        const hw = (52 + (14 - 52) * t) - 5;
        g.globalAlpha = 0.35;
        line(cx - hw, y, cx + hw, y, '#6d5837', 1.5);
      }
    }
    g.globalAlpha = 1;

    // 灯带的暖光，只落在天花板上
    g.save();
    g.beginPath();
    g.moveTo(-PAD, -PAD); g.lineTo(W + PAD, -PAD); g.lineTo(W + PAD, 78);
    g.lineTo(480, 198); g.lineTo(-PAD, 78); g.closePath(); g.clip();
    g.globalCompositeOperation = 'lighter';
    for (const cx of [300, 660]){
      const rd = g.createRadialGradient(cx, 18, 8, cx, 18, 230);
      rd.addColorStop(0, 'rgba(243,196,106,.13)');
      rd.addColorStop(0.55, 'rgba(243,196,106,.05)');
      rd.addColorStop(1, 'rgba(243,196,106,0)');
      g.fillStyle = rd; g.fillRect(cx - 240, -PAD, 480, 300);
    }
    g.globalCompositeOperation = 'source-over';
    g.restore();

    // 顶棚和墙交界的一线暖光
    g.globalAlpha = 0.35;
    line(-PAD, 78, 480, 198, '#f0d8a8', 3);
    line(W + PAD, 78, 480, 198, '#f0d8a8', 3);
    g.globalAlpha = 0.12;
    line(-PAD, 84, 480, 202, '#000000', 8);
    line(W + PAD, 84, 480, 202, '#000000', 8);
    g.globalAlpha = 1;
  }

  /* ---------- 地面：往 (480,276) 收的过道 ---------- */
  function paintFloor(){
    const pts = [[-PAD, H + PAD], [-PAD, 468], [336, 300], [480, 276], [624, 300],
                 [W + PAD, 468], [W + PAD, H + PAD]];
    poly(pts, lg(0, 276, 0, H + PAD, [
      [0, '#232c3c'], [0.30, '#1a2230'], [1, '#10151e']
    ]));

    g.save();
    poly(pts, 'rgba(0,0,0,0)');
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath(); g.clip();

    // 中缝和板缝
    g.globalAlpha = 0.35;
    for (const x of [-20, 110, 250, 390, 570, 710, 850, 990]){
      line(x, H + PAD, 480, 276, '#0d1118', 2);
    }
    g.globalAlpha = 0.10;
    for (const x of [110, 390, 710, 990]){
      line(x + 3, H + PAD, 483, 276, '#3b4657', 1);
    }
    g.globalAlpha = 0.14;
    for (const y of [374, 446, 520]){
      line(0, y, W, y, '#0c1017', 2);
      line(0, y + 2, W, y + 2, 'rgba(84,100,124,.18)', 1);
    }
    g.globalAlpha = 1;

    // 地面的细碎反光
    for (let i = 0; i < 190; i++){
      const x = hash(i * 2.3) * (W + 80) - 40;
      const y = 306 + hash(i * 5.1) * 260;
      const a = 0.05 + hash(i * 8.7) * 0.08;
      g.globalAlpha = a;
      g.fillStyle = i % 3 ? '#37424f' : '#5a4a38';
      const s = hash(i * 11.1) > 0.7 ? 2 : 1;
      g.fillRect(Math.round(x), Math.round(y), s, s);
    }
    g.globalAlpha = 1;

    // 过道中间一点更亮、偏冷
    g.globalAlpha = 0.05;
    poly([[360, H + PAD], [336, 300], [480, 276], [624, 300], [600, H + PAD]], '#7895bb');
    g.globalAlpha = 1;

    // 顶灯落在地上的一圈暖光
    const rd = g.createRadialGradient(480, 548, 20, 480, 548, 330);
    rd.addColorStop(0, 'rgba(243,196,106,.12)');
    rd.addColorStop(0.6, 'rgba(243,196,106,.05)');
    rd.addColorStop(1, 'rgba(243,196,106,0)');
    g.fillStyle = rd;
    g.fillRect(140, 300, 680, 260);

    // 两条顶灯带在地面上的长条倒影：越远越亮（掠射角），近处几乎散掉
    for (const cx of [300, 660]){
      const rx1 = 480 + (cx - 480) * 0.12;
      const strip = (halfWNear, halfWFar, col, aFar, aNear) => {
        const gr = g.createLinearGradient(0, 300, 0, H + PAD);
        gr.addColorStop(0, col.replace('ALPHA', aFar));
        gr.addColorStop(0.55, col.replace('ALPHA', aNear * 0.55));
        gr.addColorStop(1, col.replace('ALPHA', 0));
        poly([[cx - halfWNear, H + PAD], [cx + halfWNear, H + PAD],
              [rx1 + halfWFar, 300], [rx1 - halfWFar, 300]], gr);
      };
      strip(58, 9, 'rgba(240,180,110,ALPHA)', 0.20, 0.10);
      strip(26, 4.5, 'rgba(255,240,205,ALPHA)', 0.13, 0.05);
    }
    g.globalAlpha = 1;

    g.restore();
  }

  /* ---------- 车尾正中的墙（大半被主角挡住） ---------- */
  function paintEndWall(){
    g.fillStyle = lg(0, 192, 0, 300, [[0, '#202836'], [1, '#181e29']]);
    g.fillRect(336, 192, 288, 108);

    // 顶部一条暖色灯槽，露在肩膀上面
    px(352, 195, 256, 3, 'rgba(240,210,150,.10)');
    px(352, 197, 256, 1, 'rgba(250,230,190,.35)');

    // 分板
    line(372, 200, 372, 300, '#161c26', 2);
    line(588, 200, 588, 300, '#161c26', 2);
    line(374, 224, 586, 224, 'rgba(40,49,62,.5)', 2);
    line(374, 226, 586, 226, 'rgba(92,108,130,.12)', 1);

    // 踢脚板
    g.fillStyle = lg(0, 286, 0, 300, [[0, '#2b3341'], [1, '#1b222c']]);
    g.fillRect(336, 286, 288, 14);
    line(336, 286, 624, 286, 'rgba(110,126,148,.30)', 1);

    // 一个不起眼的紧急把手（被身体挡得只剩一点）
    px(598, 246, 10, 26, '#2a2c32');
    px(600, 254, 6, 10, '#b23a3a');
    px(600, 258, 6, 2, '#e0e4e8');
  }

  /* ---------- 窗框 / 竖档 / 横挡 / 窗台 / 优先席贴纸 ---------- */
  function paintWindowFrames(){
    for (const side of ['L', 'R']){
      const m = WIN[side];
      const pts = winPts(side);

      // 橡胶槽 + 铝合金外框
      strokePoly(pts, '#0b1017', 22);
      strokePoly(pts, IX.frameLo, 18);
      strokePoly(pts, IX.frame, 12);
      g.globalAlpha = 0.75;
      line(pts[0][0], pts[0][1] + 4, pts[1][0], pts[1][1] + 4, IX.frameHi, 2);
      g.globalAlpha = 1;
      line(pts[0][0], pts[0][1] + 9, pts[1][0], pts[1][1] + 9, 'rgba(30,38,48,.55)', 3);

      // 竖档
      for (const u of [0.32, 0.62, 0.86]){
        const a = bpOf(m, u, 0), b = bpOf(m, u, 1);
        line(a[0], a[1], b[0], b[1], IX.frameLo, 13);
        line(a[0], a[1], b[0], b[1], IX.frame, 9);
        line(a[0] - 2, a[1], b[0] - 2, b[1], 'rgba(93,106,125,.45)', 2);
      }

      // 横挡
      const q0 = bpOf(m, 0, 0.56), q1 = bpOf(m, 1, 0.56);
      line(q0[0], q0[1], q1[0], q1[1], IX.frameLo, 12);
      line(q0[0], q0[1], q1[0], q1[1], IX.frame, 8);
      line(q0[0], q0[1] - 2, q1[0], q1[1] - 2, 'rgba(93,106,125,.55)', 2);

      // 窗台：屋外光从下面透进来的一条亮边
      const near = pts[3], far = pts[2];
      poly([[near[0], near[1]], [far[0], far[1]],
            [far[0], far[1] + 12], [near[0], near[1] + 12]], IX.sill);
      line(near[0], near[1], far[0], far[1], IX.sillHi, 3);
      line(near[0], near[1] + 9, far[0], far[1] + 9, 'rgba(10,14,20,.65)', 3);
      g.globalAlpha = 0.16;
      line(near[0], near[1] + 3, far[0], far[1] + 3, '#f3c46a', 2);
      g.globalAlpha = 1;

      // 优先席贴纸（半透明地贴在玻璃内侧，别做成一块悬浮的 UI 面板）
      const st = bpOf(m, 0.38, 0.34);
      g.globalAlpha = 0.50;
      rrect(st[0] - 15, st[1] - 6, 30, 13, 2, '#1d3a58');
      g.globalAlpha = 0.26;
      rrect(st[0] - 13, st[1] - 4, 26, 9, 2, '#6d9ac6');
      g.globalAlpha = 0.55;
      px(st[0] - 10, st[1] - 1, 11, 2, '#dcebf7');             // 坐着的人
      px(st[0] - 10, st[1] - 4, 2, 3, '#dcebf7');
      px(st[0] + 3, st[1] - 3, 2, 3, '#dcebf7');               // 拄拐
      px(st[0] + 5, st[1] - 1, 4, 3, '#dcebf7');
      px(st[0] + 5, st[1] - 4, 2, 2, '#dcebf7');
      g.globalAlpha = 1;
    }
  }

  /* ---------- 长椅 ---------- */
  function paintBenchSide(){
    const x0 = -40, x1 = 336;
    const yBack0 = 359, yBack1 = 252;   // 靠背顶
    const ySeat0 = 403, ySeat1 = 270;   // 坐垫后沿
    const yFront0 = 446, yFront1 = 282; // 坐垫前沿
    const yBot0 = 478, yBot1 = 294;     // 座下沿
    const X = u => lr(x0, x1, u);
    const Y = (u, a, b) => lr(a, b, u);

    // ---- 靠背：软垫，比墙暗一档，才不是一块墙板 ----
    poly([[x0, yBack0], [x1, yBack1], [x1, ySeat1], [x0, ySeat0]],
         lg(0, yBack0, 0, ySeat0, [[0, '#1b2532'], [0.45, '#212c3b'], [1, '#131b26']]));
    // 顶部软包的一点亮
    g.globalAlpha = 0.22;
    line(x0, yBack0 + 5, x1, yBack1 + 5, '#8aa0b8', 7);
    g.globalAlpha = 1;
    // 横缝
    const seamY = (u, t) => lr(lr(yBack0, yBack1, u), lr(ySeat0, ySeat1, u), t);
    poly([[X(0), seamY(0, 0.58)], [X(1), seamY(1, 0.58)],
          [X(1), seamY(1, 0.58) + 3], [X(0), seamY(0, 0.58) + 3]], '#0c131c');
    g.globalAlpha = 0.18;
    line(X(0), seamY(0, 0.58) + 4, X(1), seamY(1, 0.58) + 4, '#7e93ad', 1);
    g.globalAlpha = 1;
    // 竖褶
    for (const u of [0.12, 0.30, 0.48, 0.66, 0.84]){
      line(X(u), Y(u, yBack0, yBack1), X(u), Y(u, ySeat0, ySeat1), '#0c131c', 3);
      line(X(u) + 2, Y(u, yBack0, yBack1), X(u) + 2, Y(u, ySeat0, ySeat1),
           'rgba(122,146,174,.22)', 1);
    }

    // ---- 靠背顶的不锈钢横杆 ----
    line(x0, yBack0 + 8, x1, yBack1 + 8, '#0b151f', 4);
    line(x0, yBack0, x1, yBack1, IX.metalLo, 11);
    line(x0, yBack0 - 3, x1, yBack1 - 3, IX.metal, 5);
    line(x0, yBack0 - 5, x1, yBack1 - 5, IX.metalHi, 2);

    // ---- 坐垫：靠背一侧压暗（有靠背挡光），前缘才受顶灯 ----
    poly([[x0, ySeat0], [x1, ySeat1], [x1, yFront1], [x0, yFront0]],
         lg(0, ySeat0, 0, yFront0, [[0, '#212c38'], [0.42, '#2b3948'],
                                     [0.80, '#33465a'], [1, '#26323f']]));
    // 靠背在坐垫后沿落下的一道硬影
    g.globalAlpha = 0.34;
    poly([[x0, ySeat0], [x1, ySeat1], [x1, ySeat1 + 7], [x0, ySeat0 + 7]], '#070c12');
    g.globalAlpha = 1;
    // 坐垫分格：每一格之间是缝
    for (const u of [0.10, 0.26, 0.42, 0.58, 0.74, 0.90]){
      const ys = Y(u, ySeat0, ySeat1), yf = Y(u, yFront0, yFront1);
      line(X(u), ys + 2, X(u), yf, '#0a111a', 4);
      g.globalAlpha = 0.28;
      line(X(u) + 3, ys + 3, X(u) + 3, yf, 'rgba(168,190,216,.6)', 1.5);
      g.globalAlpha = 1;
    }
    // 坐垫前沿的厚度
    poly([[x0, yFront0], [x1, yFront1], [x1, yFront1 + 9], [x0, yFront0 + 9]], '#202c3c');
    line(x0, yFront0, x1, yFront1, '#43556a', 2.5);
    line(x0, yFront0 + 8, x1, yFront1 + 8, '#151f2c', 3);
    // 坐垫上的一点布纹
    g.globalAlpha = 0.10;
    for (let i = 0; i < 7; i++){
      const u = 0.08 + i * 0.135;
      line(X(u), Y(u, ySeat0, ySeat1) + 4, X(u) + 9, Y(u, yFront0, yFront1) - 4,
           '#a9bdd4', 1);
    }
    g.globalAlpha = 1;

    // ---- 座前面板 + 加热器格栅 ----
    poly([[x0, yFront0 + 9], [x1, yFront1 + 9], [x1, yBot1], [x0, yBot0]],
         lg(0, yFront0, 0, yBot0, [[0, '#1f2d3c'], [1, '#0e161f']]));
    for (const t of [0.25, 0.45, 0.65]){
      const ya = yFront0 + 9 + (yBot0 - yFront0 - 9) * t;
      const yb = yFront1 + 9 + (yBot1 - yFront1 - 9) * t;
      line(x0 + 22, ya, x1 - 22, yb, 'rgba(214,164,96,.14)', 2);
    }
    line(x0, yBot0 - 3, x1, yBot1 - 3, IX.metalLo, 7);
    line(x0, yBot0 - 5, x1, yBot1 - 5, 'rgba(150,166,188,.30)', 2);

    // ---- 座下阴影 + 地面上的暖烘烘一小片 ----
    poly([[x0, yBot0], [x1, yBot1], [x1, yBot1 + 9], [x0, yBot0 + 13]],
         'rgba(3,6,9,.5)');
    const heater = g.createRadialGradient(X(0.55), Y(0.55, yBot0, yBot1), 4,
                                          X(0.55), Y(0.55, yBot0, yBot1), 90);
    heater.addColorStop(0, 'rgba(201,154,90,.11)');
    heater.addColorStop(1, 'rgba(201,154,90,0)');
    g.fillStyle = heater;
    g.fillRect(X(0.35), Y(0.35, yBot0, yBot1), 240, 120);
  }

  function paintBenches(){
    paintBenchSide();
    g.save();
    g.translate(W, 0); g.scale(-1, 1);
    paintBenchSide();
    g.restore();
  }

  /** 坐着的乘客（贴图版）：锚点是鞋底，所以画在 seatY + 54*s
      坐进坐垫的接触阴影要单独补 —— 贴图自带的那层阴影会跟着人一起被裁掉 */
  function crowdSeated(x, seatY, s, flip, frame){
    g.globalAlpha = 0.42;
    ell(x - 4 * s, seatY + 2, 20 * s, 5.5 * s, '#03060a');
    ell(x + 8 * s, seatY + 8, 14 * s, 4.5 * s, '#03060a');
    g.globalAlpha = 0.28;
    ell(x - 2 * s, seatY - 2, 24 * s, 6 * s, '#03060a');
    g.globalAlpha = 1;
    // 坐着的精灵本身画得比代码版大，按 0.78 折算，脚落在同一个位置
    crowdFrame(frame, x, seatY + 54 * s, s * 0.78, flip);
  }

  /* ---------- 坐着的乘客 ---------- */
  function seatedPerson(x, seatY, dir, tone, s, variant){
    const sleeping = variant === 2;
    g.save();
    g.translate(x, seatY);
    g.scale(dir * s, s);

    // 人挡住顶灯，椅背上落一片影
    g.globalAlpha = 0.28;
    ell(-16, -42, 22, 30, '#0a0e15');
    g.globalAlpha = 1;

    // 坐进坐垫的接触阴影
    g.globalAlpha = 0.42;
    ell(-6, 2, 18, 5, '#03060a');
    ell(6, 6, 12, 4, '#03060a');
    g.globalAlpha = 1;

    // ---- 远侧腿：先画，被近腿压住；大腿横着伸向过道，小腿垂直落下 ----
    quad([-4, -10], [12, -10], [28, 0], [18, 10], tone.pantLo);
    quad([18, -2], [28, -2], [23, 44], [13, 44], tone.pantLo);
    quad([11, 42], [27, 42], [28, 51], [9, 51], tone.shoe);
    g.globalAlpha = 0.3; px(12, 43, 14, 2, '#4b515c'); g.globalAlpha = 1;

    // ---- 近侧腿：大腿摊在座面上，膝盖顶出坐垫前沿，小腿垂直收回 ----
    quad([4, -13], [22, -13], [40, -3], [29, 9], tone.pant);
    g.globalAlpha = 0.26; line(10, -7, 30, 1, tone.pantLo, 2); g.globalAlpha = 1;
    g.globalAlpha = 0.20; ell(40, 2, 8, 6, tone.coatHi); g.globalAlpha = 1;
    quad([29, -1], [40, -1], [34, 47], [22, 47], tone.pant);
    g.globalAlpha = 0.34; line(31, 4, 26, 42, tone.coatHi, 4); g.globalAlpha = 1;
    g.globalAlpha = 0.30; line(38, 6, 33, 44, '#0e1219', 2); g.globalAlpha = 1;
    quad([17, 45], [35, 45], [36, 54], [15, 54], tone.shoe);
    g.globalAlpha = 0.3; px(18, 46, 15, 2, '#5a606c'); g.globalAlpha = 1;

    // ---- 远侧手臂 ----
    line(3, -52, 9, -30, tone.coatLo, 9);
    line(9, -30, 12, -12, tone.coatLo, 8);
    ell(12, -10, 5, 4, tone.skin);

    // ---- 大衣：靠着椅背，下摆盖住胯 ----
    g.beginPath();
    g.moveTo(-17, -6);
    g.quadraticCurveTo(-21, -32, -15, -52);
    g.quadraticCurveTo(-12, -62, 2, -63);
    g.quadraticCurveTo(14, -55, 17, -16);
    g.quadraticCurveTo(10, -2, -17, -6);
    g.closePath();
    g.fillStyle = lg(0, -64, 0, -2, [[0, tone.coatHi], [0.4, tone.coat], [1, tone.coatLo]]);
    g.fill();
    g.globalAlpha = 0.3;
    quad([-17, -52], [-8, -54], [-2, -4], [-16, -8], tone.coatLo);
    g.globalAlpha = 1;
    g.globalAlpha = 0.35;
    line(-2, -60, 2, -6, tone.coatLo, 1.5);
    px(-3, -30, 5, 2, tone.coatHi);
    px(-3, -18, 5, 2, tone.coatHi);
    g.globalAlpha = 1;

    // 大腿压在衣摆上面 —— 这是“坐着”最重要的一条线
    quad([4, -13], [22, -13], [40, -3], [29, 9], tone.pant);
    // 顶灯照在大腿的上沿，下沿压暗：圆筒才有分量
    g.globalAlpha = 0.42;
    quad([5, -13], [21, -13], [38, -4], [30, -5], tone.coatHi);
    g.globalAlpha = 1;
    g.globalAlpha = 0.40;
    line(8, 6, 34, 6, '#0e1219', 3);
    g.globalAlpha = 1;
    g.globalAlpha = 0.26; line(10, -6, 31, 1, tone.pantLo, 2); g.globalAlpha = 1;
    g.globalAlpha = 0.20; ell(40, 2, 8, 6, tone.coatHi); g.globalAlpha = 1;
    g.globalAlpha = 0.30; line(9, -9, 24, -3, '#0c1118', 2); g.globalAlpha = 1;

    // 鞋落在地上的一小片影
    g.globalAlpha = 0.38;
    ell(27, 55, 19, 4.5, '#03060a');
    g.globalAlpha = 1;

    // ---- 近侧手臂 + 搭在大腿上的手 ----
    line(15, -50, 25, -28, tone.coatHi, 10);
    line(25, -28, 30, -9, tone.coatHi, 8);
    g.globalAlpha = 0.45;
    line(21, -47, 30, -27, '#0d1118', 2);
    line(29, -30, 34, -11, '#0d1118', 2);
    g.globalAlpha = 1;
    g.globalAlpha = 0.3; line(16, -50, 26, -29, '#ffffff', 2); g.globalAlpha = 1;
    ell(31, -7, 5, 4.5, tone.skin);

    // ---- 随身物 ----
    if (variant === 1){
      rrect(29, -22, 10, 16, 2, '#121820');
      px(31, -20, 6, 10, '#8fbfe0');
      g.globalAlpha = 0.10; ell(34, -14, 12, 8, '#8fd0ff'); g.globalAlpha = 1;
    } else if (variant === 4){
      rrect(10, -18, 25, 12, 1, '#d8d2c0');
      for (let i = 0; i < 4; i++) px(13, -16 + i * 3, 18, 1, '#8c8578');
      px(12, -18, 21, 1, '#b3aa96');
    } else if (variant === 0){
      rrect(21, -16, 12, 14, 3, tone.scarfLo);
      g.globalAlpha = 0.3; px(23, -13, 8, 1, tone.scarf); g.globalAlpha = 1;
    }

    // ---- 围巾 / 领口 ----
    if (variant === 0 || variant === 1 || variant === 2 || variant === 3 || variant === 5){
      rrect(-13, -64, 25, 10, 5, tone.scarf);
      g.globalAlpha = 0.4; px(-9, -61, 16, 2, '#d8c2a0'); g.globalAlpha = 1;
      poly([[-12, -57], [-4, -57], [-8, -38], [-15, -43]], tone.scarf);
    }
    if (variant === 4) px(-11, -60, 21, 4, tone.accent);

    // ---- 后发 / 头 / 耳 ----
    const hx = sleeping ? -6 : -5;
    const hy = -75;
    if (variant === 3) ell(hx, -74, 17, 18, tone.coatHi);
    ell(hx, hy, 14, 14.5, tone.hair);
    ell(hx, hy - 1, 12, 12.5, tone.skin);
    ell(hx - 12, hy - 1, 3, 4.5, tone.skin);
    ell(hx + 12, hy - 1, 3, 4.5, tone.skin);

    // 发型
    if (variant === 1 || variant === 5){
      g.fillStyle = tone.hair;
      g.beginPath();
      g.ellipse(hx, hy - 3, 14, 12, 0, Math.PI, Math.PI * 2.15);
      g.fill();
      px(hx - 14, hy - 6, 4, 16, tone.hair);
      px(hx + 10, hy - 6, 4, 16, tone.hair);
    } else if (variant === 2){
      ell(hx - 11, hy - 13, 6, 6, tone.hair);
      g.fillStyle = tone.hair;
      g.beginPath();
      g.ellipse(hx, hy - 4, 14, 11, 0, Math.PI, Math.PI * 1.1);
      g.fill();
    } else if (variant === 3){
      g.fillStyle = tone.hair;
      g.beginPath();
      g.ellipse(hx, hy - 4, 13, 9, 0, Math.PI, Math.PI * 2);
      g.fill();
      g.strokeStyle = tone.accent; g.lineWidth = 3;
      g.beginPath(); g.ellipse(hx, hy + 3, 18, 18, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      ell(hx - 16, hy - 1, 4, 7, tone.accent);
      ell(hx + 16, hy - 1, 4, 7, tone.accent);
    } else if (variant === 4){
      rrect(hx - 14, hy - 13, 28, 10, 5, tone.accent);
      rrect(hx - 15, hy - 7, 30, 5, 3, tone.coatLo);
    } else {
      g.fillStyle = tone.hair;
      g.beginPath();
      g.ellipse(hx, hy - 4, 13.5, 10, 0, Math.PI, Math.PI * 2);
      g.fill();
      px(hx - 12, hy - 3, 4, 10, tone.hair);
    }

    // 脸
    if (sleeping){
      g.globalAlpha = 0.8;
      line(hx - 7, hy - 3, hx - 2, hy - 3, '#3a2c28', 1.5);
      line(hx + 2, hy - 3, hx + 7, hy - 3, '#3a2c28', 1.5);
      g.globalAlpha = 1;
    } else {
      px(hx - 7, hy - 4, 4, 2, '#2a2228');
      px(hx + 4, hy - 4, 4, 2, '#2a2228');
      g.globalAlpha = 0.6; px(hx - 8, hy - 5, 5, 1, tone.hair); px(hx + 3, hy - 5, 5, 1, tone.hair);
      g.globalAlpha = 1;
    }
    px(hx + 6, hy + 2, 2, 3, tone.skin);
    if (variant === 0 || variant === 2 || variant === 4){
      px(hx - 1, hy + 6, 8, 1.5, '#a26e62');
    }
    g.globalAlpha = 0.18; ell(hx + 7, hy + 2, 4, 3, '#b77a6a'); g.globalAlpha = 1;

    if (variant === 5){
      rrect(hx - 9, hy, 19, 10, 3, '#e8edf0');
      g.globalAlpha = 0.35; px(hx - 8, hy + 2, 17, 1, '#aab6c0'); g.globalAlpha = 1;
    }

    g.restore();
  }

  function paintSeated(){
    // 有贴图就用贴图：鞋底落在 seatY + 54*s 上（和代码版同一条线）
    if (CROWD.ready){
      crowdSeated(216, 323, 0.86,  1, 3);    // 看手机
      crowdSeated(84,  376, 1.30,  1, 5);    // 看报
      crowdSeated(744, 323, 0.86, -1, 4);    // 打盹
      crowdSeated(876, 376, 1.30, -1, 3);    // 看手机
      return;
    }
    // 左边：深夜的车厢，只有两个坐着的人
    seatedPerson(216, 323, 1, PT.b, 0.86, 1);
    seatedPerson(84, 376, 1, PT.a, 1.30, 0);
    // 右边
    seatedPerson(744, 323, -1, PT.e, 0.86, 4);
    seatedPerson(876, 376, -1, PT.f, 1.30, 3);
  }

  /* ---------- 车厢里的一层空气（暖雾 / 反光） ---------- */
  function paintShellAir(){
    const warm = g.createRadialGradient(480, 20, 30, 480, 120, 460);
    warm.addColorStop(0, 'rgba(243,196,106,.10)');
    warm.addColorStop(0.55, 'rgba(243,196,106,.035)');
    warm.addColorStop(1, 'rgba(243,196,106,0)');
    g.fillStyle = warm;
    g.fillRect(0, 0, W, H);

    g.globalAlpha = 0.07;
    line(-40, 350, 336, 252, '#f3d9a2', 2);
    line(W + 40, 350, 624, 252, '#f3d9a2', 2);
    g.globalAlpha = 1;
  }

  /* ---------- 窗外：城市 / 隧道 ---------- */
  function makeCity(seed){
    const far = [], near = [];
    for (let i = 0; i < 30; i++){
      far.push({
        u: (i / 30 + hash(i * 3.1 + seed) * 0.03) % 1,
        h: 20 + 84 * hash(i * 5.7 + seed),
        w: 10 + 26 * hash(i * 9.3 + seed),
        tone: i % 3,
        lit: hash(i * 11.3 + seed),
      });
    }
    for (let i = 0; i < 16; i++){
      near.push({
        u: (i / 16 + hash(i * 4.3 + seed) * 0.04) % 1,
        h: 60 + 150 * hash(i * 6.1 + seed),
        w: 16 + 40 * hash(i * 8.7 + seed),
        tone: i % 4,
        rows: 2 + (hash(i * 12.7 + seed) > 0.55 ? 1 : 0),
        cols: 2 + Math.floor(hash(i * 14.1 + seed) * 3),
        neon: hash(i * 17.3 + seed) > 0.80,
      });
    }
    return { far, near };
  }
  const CITY_L = makeCity(1), CITY_R = makeCity(7);

  // 贴着地平线的一排低矮屋顶，把远楼的空隙填满
  function makeLowCity(seed){
    const a = [];
    for (let i = 0; i < 44; i++){
      a.push({
        u: (i / 44 + hash(i * 3.7 + seed) * 0.02) % 1,
        h: 7 + 24 * hash(i * 5.3 + seed),
        w: 9 + 20 * hash(i * 7.9 + seed),
        tone: i % 3,
      });
    }
    return a;
  }
  const LOW_L = makeLowCity(3), LOW_R = makeLowCity(11);

  function drawLowSkyline(side, beat){
    const m = WIN[side];
    const list = side === 'L' ? LOW_L : LOW_R;
    const tones = ['#152538', '#1a2e46', '#12202f'];
    for (let i = 0; i < list.length; i++){
      const b = list[i];
      let u = b.u - beat * 0.006; u -= Math.floor(u);
      const ground = bpOf(m, u, 0.742);
      const ext = (bpOf(m, u, 1)[1] - bpOf(m, u, 0)[1]) / 216;
      const w = b.w * ext * 1.25, h = b.h * ext;
      g.globalAlpha = 0.88;
      g.fillStyle = tones[b.tone];
      g.fillRect(Math.round(ground[0] - w / 2), Math.round(ground[1] - h),
                 Math.round(w), Math.round(h + 3));
      // 零星亮窗
      if (hash(i * 13.1 + (side === 'L' ? 0 : 4)) > 0.55 && w > 9){
        g.globalAlpha = 0.55;
        g.fillStyle = 'rgba(246,200,132,.75)';
        g.fillRect(Math.round(ground[0] - 1), Math.round(ground[1] - h * 0.55), 2, 2);
      }
      g.globalAlpha = 1;
    }
  }

  function drawCityLayer(side, beat, isNear){
    const city = side === 'L' ? CITY_L : CITY_R;
    const m = WIN[side];
    const list = isNear ? city.near : city.far;
    const drift = isNear ? 0.019 : 0.011;

    for (let i = 0; i < list.length; i++){
      const b = list[i];
      let u = b.u - beat * drift; u -= Math.floor(u);
      const ground = bpOf(m, u, 0.76);
      const top = bpOf(m, u, 0)[1], bot = bpOf(m, u, 1)[1];
      const ext = (bot - top) / 216;                 // 近处 1 → 远处 ≈ .30
      const x = ground[0], base = ground[1];
      const w = b.w * ext, h = b.h * ext;

      g.globalAlpha = isNear ? 0.96 : 0.74;
      g.fillStyle = isNear
        ? ['#0f1d2f', '#13263d', '#0d1a2a', '#172b41'][b.tone]
        : ['#091320', '#0c1828', '#07101c'][b.tone];
      g.fillRect(Math.round(x - w / 2), Math.round(base - h), Math.round(w), Math.round(h + 2));
      g.globalAlpha = 1;

      if (isNear){
        g.globalAlpha = 0.28;
        g.fillStyle = '#31506f';
        g.fillRect(Math.round(x - w / 2), Math.round(base - h), 2, Math.round(h));
        // 街面上的暖光打在楼脚上
        g.globalAlpha = 0.20;
        g.fillStyle = '#e8a25e';
        g.fillRect(Math.round(x - w / 2), Math.round(base - 3), Math.round(w), 2);
        g.globalAlpha = 1;
      }

      // 楼顶天线 / 红色航障灯
      if (isNear && hash(i * 21.3) > 0.55){
        line(x, base - h, x, base - h - 14 * ext, 'rgba(90,104,124,.5)', 1);
        const blink = 0.25 + 0.25 * Math.sin(beat * Math.PI * 0.5 + i);
        g.globalAlpha = blink;
        ell(x, base - h - 15 * ext, 2, 2, '#e05c5c');
        g.globalAlpha = 1;
      }

      // 亮着的窗
      if (ext > 0.40 && b.w * ext > 7){
        const cols = isNear ? b.cols : 2;
        const rows = isNear ? b.rows : 3;
        const size = Math.max(1.4, (isNear ? 4.6 : 3.4) * ext);
        const gapX = Math.max(3, (isNear ? 10 : 7) * ext);
        const gapY = Math.max(3.5, (isNear ? 12 : 9) * ext);
        const startX = x - (cols - 1) * gapX / 2;
        const startY = base - h + (isNear ? 10 : 7) * ext;
        for (let r = 0; r < rows; r++){
          for (let c = 0; c < cols; c++){
            const hsh = hash(i * 31.7 + r * 7.3 + c * 3.1 + (isNear ? 2 : 9) + (side === 'L' ? 0 : 5));
            if (hsh < 0.28) continue;
            g.fillStyle = hsh < 0.68 ? 'rgba(247,205,138,.82)' : 'rgba(146,208,240,.68)';
            g.fillRect(Math.round(startX + c * gapX - size / 2),
                       Math.round(startY + r * gapY), Math.round(size), Math.round(size * 1.4));
            // 亮着的窗往外透一点光
            if (hsh > 0.60){
              g.globalAlpha = 0.10;
              g.fillStyle = hsh < 0.68 ? '#f7cd8a' : '#8cd0f0';
              g.fillRect(Math.round(startX + c * gapX - size / 2) - 1,
                         Math.round(startY + r * gapY) - 1,
                         Math.round(size) + 2, Math.round(size * 1.4) + 2);
              g.globalAlpha = 1;
            }
          }
        }
      }

      // 霓虹竖招牌
      if (isNear && b.neon && ext > 0.62){
        const nx = Math.round(x + w * 0.28);
        const ny = Math.round(base - h * 0.55);
        const nw = Math.max(2, Math.round(4 * ext));
        const nh = Math.round(h * 0.32);
        g.globalAlpha = 0.16;
        g.fillStyle = i % 2 ? '#ff7a9a' : '#6fd7ff';
        g.fillRect(nx - nw, ny - 4, nw * 2, nh + 8);
        g.globalAlpha = 0.7;
        g.fillRect(nx, ny, nw, nh);
        g.globalAlpha = 1;
      }
    }
  }

  function drawNightBand(beat, sec, side){
    const m = WIN[side];
    const tunnel = !!(sec && sec.name === 'tunnel');
    const xmin = Math.min(m.x0, m.x1), xmax = Math.max(m.x0, m.x1);

    g.save();
    g.beginPath();
    g.moveTo(m.x0, m.yt0); g.lineTo(m.x1, m.yt1);
    g.lineTo(m.x1, m.yb1); g.lineTo(m.x0, m.yb0);
    g.closePath(); g.clip();

    g.fillStyle = tunnel
      ? lg(0, 100, 0, 330, [[0, '#03050a'], [1, '#07090e']])
      : lg(0, 100, 0, 330, [[0, '#03070e'], [0.42, '#060f1c'],
                           [0.70, '#0b1828'], [1, '#1a2a3d']]);
    g.fillRect(xmin - 12, 96, xmax - xmin + 24, 240);

    if (tunnel){
      // 隧道壁灯：被速度拉长的竖线
      for (let k = 0; k < 11; k++){
        let u = (k / 11 - beat * 0.07) % 1; if (u < 0) u += 1;
        const p0 = bpOf(m, u, 0), p1 = bpOf(m, u, 1);
        const x = p0[0], yt = p0[1] + 4, yb = p1[1] - 4;
        g.globalAlpha = 0.12; px(x, yt, 2, yb - yt, '#8ea4c4');
        g.globalAlpha = 0.04; px(x - 4, yt, 10, yb - yt, '#8ea4c4');
        if (k % 4 === 0){ g.globalAlpha = 0.10; px(x - 1, yt, 4, 10, '#f0d29a'); }
      }
      g.globalAlpha = 0.07;
      const a0 = bpOf(m, 0, 0.86), a1 = bpOf(m, 1, 0.86);
      const b0 = bpOf(m, 0, 1), b1 = bpOf(m, 1, 1);
      poly([a0, a1, b1, b0], '#e0b878');
      g.globalAlpha = 1;
    } else {
      drawLowSkyline(side, beat);
      drawCityLayer(side, beat, false);
      drawCityLayer(side, beat, true);

      // 地平线上的暖霾：下面亮、上面淡
      g.globalAlpha = 0.08;
      poly([bpOf(m, 0, 0.640), bpOf(m, 1, 0.640),
            bpOf(m, 1, 0.725), bpOf(m, 0, 0.725)], '#f5b06a');
      g.globalAlpha = 0.18;
      poly([bpOf(m, 0, 0.715), bpOf(m, 1, 0.715),
            bpOf(m, 1, 0.762), bpOf(m, 0, 0.762)], '#f0a15e');
      g.globalAlpha = 1;

      // 楼脚以下的街面压暗
      g.globalAlpha = 0.30;
      poly([bpOf(m, 0, 0.756), bpOf(m, 1, 0.756),
            bpOf(m, 1, 1), bpOf(m, 0, 1)], '#050a12');
      g.globalAlpha = 1;

      // 街灯：灯头 + 柔光 + 在地面上的短反光
      for (let k = 0; k < 9; k++){
        let u = (k / 9 - beat * 0.012) % 1; if (u < 0) u += 1;
        const p = bpOf(m, u, 0.80);
        g.globalAlpha = 0.10;
        ell(p[0], p[1], 6, 5, '#ffd79a');
        g.globalAlpha = 0.12;
        px(p[0] - 1, p[1] + 2, 2, 7, '#ffd79a');
        g.globalAlpha = 0.55;
        ell(p[0], p[1], 2, 2, '#ffe1ab');
        g.globalAlpha = 1;
      }

      // 对面掠过去的一列车窗
      const off = (beat * 0.020 + (side === 'L' ? 0.15 : 0.55)) % 1;
      for (let k = 0; k < 9; k++){
        let u = off + k * 0.018; if (u > 1) u -= 1;
        const p = bpOf(m, u, 0.585);
        g.globalAlpha = 0.35;
        px(p[0] - 3, p[1] - 2, 6, 4, '#cfe5f5');
        g.globalAlpha = 1;
      }
    }

    // 玻璃上的水汽 / 反光
    g.globalAlpha = 0.07;
    for (let i = 0; i < 30; i++){
      const u = 0.05 + hash(i * 3.9 + (side === 'L' ? 1 : 7)) * 0.9;
      const v = 0.72 + hash(i * 7.1) * 0.26;
      const p = bpOf(m, u, v);
      ell(p[0], p[1], 1 + hash(i * 5.3) * 2, 1 + hash(i * 2.7) * 2, '#cfe0ee');
    }
    // 车内顶灯在玻璃上的倒影：斜着的暖带 + 一条冷带
    g.globalAlpha = 0.11;
    poly([bpOf(m, 0.08, 0), bpOf(m, 0.17, 0),
          bpOf(m, 0.36, 1), bpOf(m, 0.27, 1)], '#f6d9a0');
    g.globalAlpha = 0.075;
    poly([bpOf(m, 0.34, 0), bpOf(m, 0.41, 0),
          bpOf(m, 0.58, 1), bpOf(m, 0.51, 1)], '#f6d9a0');
    g.globalAlpha = 0.05;
    poly([bpOf(m, 0.18, 0), bpOf(m, 0.30, 0),
          bpOf(m, 0.55, 1), bpOf(m, 0.43, 1)], '#dfe9f4');
    g.globalAlpha = 1;

    // 玻璃上沿压暗、下沿一点暖反光
    const shade = g.createLinearGradient(0, 96, 0, 330);
    shade.addColorStop(0, 'rgba(0,0,0,.34)');
    shade.addColorStop(0.28, 'rgba(0,0,0,0)');
    shade.addColorStop(0.82, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,.18)');
    g.fillStyle = shade;
    g.fillRect(xmin - 12, 96, xmax - xmin + 24, 240);

    g.globalAlpha = 0.06;
    poly([bpOf(m, 0, 0.90), bpOf(m, 1, 0.90),
          bpOf(m, 1, 1), bpOf(m, 0, 1)], '#f3c46a');
    g.globalAlpha = 1;

    g.restore();
  }

  /* ---------- 吊环 ---------- */
  function drawStraps(beat, swayX){
    const topY = 126, ringY = 204;

    // 横向扶手（吊带都挂在这根杆上）
    g.globalAlpha = 0.45;
    line(24, topY + 3, 936, topY + 3, '#080d14', 7);
    g.globalAlpha = 1;
    line(24, topY, 936, topY, '#39434f', 5);
    line(24, topY - 1.5, 936, topY - 1.5, 'rgba(130,146,166,.35)', 1.5);

    const draw = (x, phase) => {
      const sw = Math.sin(beat * 1.35 + phase) * 5 + swayX * 0.35;
      const rx = x + sw;
      // 布带（上窄下宽一点）：深色布，只有靠窗那侧的一线光
      poly([[x - 5, topY + 3], [x + 5, topY + 3], [rx + 7, ringY - 22], [rx - 7, ringY - 22]],
           '#2f3946');
      poly([[x + 1, topY + 3], [x + 4, topY + 3], [rx + 4, ringY - 22], [rx + 1, ringY - 22]],
           '#1a222b');
      poly([[x - 4, topY + 3], [x - 2, topY + 3], [rx - 3, ringY - 22], [rx - 5, ringY - 22]],
           'rgba(140,156,176,.30)');
      // 塑料扣
      rrect(rx - 8, ringY - 25, 16, 17, 4, '#2b3541');
      rrect(rx - 6, ringY - 23, 12, 13, 3, '#4c5a6c');
      px(rx - 2, ringY - 20, 4, 6, '#8794a4');
      // 吊环
      g.strokeStyle = '#8b98a8'; g.lineWidth = 4;
      g.beginPath(); g.ellipse(rx, ringY, 15, 9, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(14,20,27,.65)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(rx, ringY + 2, 14, 8, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(220,232,244,.35)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(rx, ringY - 2, 14, 8, 0, Math.PI * 1.08, Math.PI * 1.6); g.stroke();
      return rx;
    };
    return [draw(150, 0.4), draw(288, 1.1), draw(672, 1.8), draw(810, 2.5)];
  }

  /* ---------- 乘务员：从远处走近，查完退回 ---------- */
  function conductorState(beat){
    for (const sp of SPANS){
      if (beat < sp.from - 6 || beat > sp.to + 3) continue;
      let q;
      if (beat < sp.from)      q = smooth(clamp((beat - (sp.from - 6)) / 6, 0, 1));
      else if (beat <= sp.to)  q = 1;
      else                     q = 1 - smooth(clamp((beat - sp.to) / 3, 0, 1));
      const armUp = beat >= sp.from - 1 && beat <= sp.to + 0.5;
      return {
        x: lr(CON_IDLE.x, CON_NEAR.x, q),
        footY: lr(CON_IDLE.footY, CON_NEAR.footY, q),
        h: lr(CON_IDLE.h, CON_NEAR.h, q),
        q, armUp, walking: q > 0 && q < 1,
      };
    }
    return null;                                   // 没有查票时他藏在主角身后
  }

  function drawConductor(beat){
    const c = conductorState(beat);
    if (!c) return;
    // 有贴图就用贴图：站直 / 走路两帧 / 举着票查票两帧
    if (COND.ready){
      const k = c.h / 318;
      let f = 0;
      if (c.armUp) f = 3 + (beat % 2 < 1 ? 0 : 1);
      else if (c.walking) f = 1 + (Math.sin(beat * Math.PI * 1.6) > 0 ? 0 : 1);
      g.globalAlpha = 0.32;
      ell(c.x, c.footY + 2 * k, 44 * k, 7 * k, '#03050a');
      g.globalAlpha = 1;
      condFrame(f, c.x, c.footY, k);
      return;
    }
    const x = Math.round(c.x), footY = Math.round(c.footY);
    const k = c.h / 318;
    const st = c.walking ? (Math.sin(beat * Math.PI * 2) > 0 ? 7 : -7) : 0;

    g.save();
    g.translate(x, footY);
    g.scale(k, k);
    g.lineCap = 'round';

    g.globalAlpha = 0.32; ell(0, -3, 44, 7, '#03050a'); g.globalAlpha = 1;

    // 裤腿：从大衣下摆里面接出来。比大衣更暗，两腿之间只留一道窄缝
    const lf = st * 0.55, rf = -st * 0.55;
    quad([-28, -112], [-4, -112], [-6 + lf, -12], [-30 + lf, -12], '#1d2537');
    quad([4, -112], [28, -112], [30 + rf, -12], [6 + rf, -12], '#252f45');
    g.globalAlpha = 0.45;
    line(-17, -100, -19 + lf, -20, '#0d131e', 2.5);
    line(17, -100, 18 + rf, -20, '#101724', 2.5);
    g.globalAlpha = 1;
    g.globalAlpha = 0.20; line(25, -100, 27 + rf, -20, '#7286a6', 2); g.globalAlpha = 1;
    // 鞋
    quad([-31 + lf, -12], [-4 + lf, -12], [-2 + lf, -1], [-34 + lf, -1], '#0e121c');
    quad([4 + rf, -12], [31 + rf, -12], [34 + rf, -1], [2 + rf, -1], '#121620');
    g.globalAlpha = 0.22;
    px(-31 + lf, -7, 23, 2, '#485771');
    px(6 + rf, -7, 22, 2, '#485771');
    g.globalAlpha = 1;

    // 制服大衣：过膝，下摆略带弧，不是一块方板
    g.beginPath();
    g.moveTo(-36, -284);
    g.quadraticCurveTo(-45, -240, -44, -196);
    g.quadraticCurveTo(-45, -150, -39, -110);
    g.quadraticCurveTo(0, -101, 39, -110);
    g.quadraticCurveTo(45, -150, 44, -196);
    g.quadraticCurveTo(45, -240, 36, -284);
    g.quadraticCurveTo(0, -294, -36, -284);
    g.closePath();
    g.fillStyle = lg(0, -296, 0, -104, [
      [0, '#3a4770'], [0.34, IX.uni], [0.80, '#222b44'], [1, '#161c2b']
    ]);
    g.fill();
    // 侧向的一点明暗，别让大衣成一块平板
    const sideG = g.createLinearGradient(-44, 0, 44, 0);
    sideG.addColorStop(0, 'rgba(126,146,188,.11)');
    sideG.addColorStop(0.42, 'rgba(0,0,0,0)');
    sideG.addColorStop(1, 'rgba(0,0,0,.17)');
    g.fillStyle = sideG; g.fill();
    // 下摆的一道暗边 + 下面的落影
    g.globalAlpha = 0.55;
    g.strokeStyle = '#0d1320'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(-39, -111);
    g.quadraticCurveTo(0, -102, 39, -111); g.stroke();
    g.globalAlpha = 1;
    g.globalAlpha = 0.30;
    line(-34, -278, -40, -118, '#141b2b', 4);
    line(34, -278, 40, -118, '#141b2b', 4);
    g.globalAlpha = 1;
    // 靠窗那一侧的一点反光
    g.globalAlpha = 0.10; line(39, -268, 42, -124, '#9fb2d6', 4); g.globalAlpha = 1;

    // 脖子（先画，领子压在上面），下巴下面一道影
    px(-7, -292, 14, 28, IX.skin);
    g.globalAlpha = 0.28; ell(0, -270, 12, 6, IX.skinLo); g.globalAlpha = 1;

    // 白衬衫 / 领带 / 立领
    poly([[-8, -288], [8, -288], [0, -269]], '#d9dde6');
    poly([[0, -285], [4.5, -271], [-4.5, -271]], '#1d2438');
    poly([[-13, -294], [-2, -288], [-5, -279], [-15, -285]], IX.uniHi);
    poly([[13, -294], [2, -288], [5, -279], [15, -285]], IX.uniHi);

    // 前襟压线
    line(0, -278, 0, -108, '#151c2c', 2);
    g.globalAlpha = 0.30; line(1.5, -274, 1.5, -110, '#7c8db0', 1); g.globalAlpha = 1;

    // 腰带 / 扣 / 纽扣 / 胸章 / 肩章
    px(-46, -202, 92, 12, '#131928');
    px(-47, -204, 94, 2, 'rgba(96,110,138,.32)');
    px(-12, -204, 24, 16, IX.badge);
    px(-8, -201, 16, 10, '#ab8a3e');
    for (const y of [-248, -230]){
      g.globalAlpha = 0.9; ell(0, y, 3, 3, IX.badge); g.globalAlpha = 1;
    }
    poly([[17, -262], [29, -259], [29, -249], [22, -244], [16, -249]], IX.badge);
    g.globalAlpha = 0.5; line(22, -260, 22, -247, '#8a6a2a', 2); g.globalAlpha = 1;
    // 肩章顺着肩线斜下去
    quad([-34, -283], [-15, -289], [-13, -294], [-31, -289], IX.uniHi);
    quad([15, -289], [34, -283], [31, -289], [13, -294], IX.uniHi);
    g.globalAlpha = 0.65;
    line(-33, -282, -14, -288, IX.capBand, 1.5);
    line(14, -288, 33, -282, IX.capBand, 1.5);
    g.globalAlpha = 1;

    // 手臂
    if (c.armUp){
      // 查票的那只手：肘贴在大衣边，小臂往外一拐，检票夹在胸口偏右。
      // 夹子整体要落在大衣轮廓外面，不然会像长在身上
      const hx = 55, hy = -232;
      line(35, -280, 56, -240, IX.uni, 21);
      // 拳头先画，检票夹压在拳头上（手是握住夹子的）
      ell(hx, hy, 9.5, 8, IX.skin);
      px(hx - 6, hy - 2, 4, 9, IX.skinLo);
      px(hx - 1, hy - 3, 4, 10, IX.skinLo);
      px(hx + 4, hy - 2, 4, 9, IX.skinLo);
      const gl = g.createRadialGradient(63, -246, 2, 63, -246, 26);
      gl.addColorStop(0, 'rgba(132,214,163,.20)');
      gl.addColorStop(0.55, 'rgba(132,214,163,.08)');
      gl.addColorStop(1, 'rgba(132,214,163,0)');
      g.fillStyle = gl; g.beginPath();
      g.ellipse(63, -246, 26, 20, 0, 0, Math.PI * 2); g.fill();
      // 检票夹
      rrect(50, -260, 26, 30, 4, '#161c2a');
      rrect(52, -258, 22, 26, 3, '#202944');
      px(55, -253, 15, 9, '#84d6a3');
      px(57, -236, 3, 3, '#e0777f');
      // 手里夹着的票
      rrect(60, -230, 18, 26, 2, '#e8ecf2');
      px(63, -226, 12, 2, '#9aa6b8');
      px(63, -222, 12, 2, '#9aa6b8');
      px(63, -218, 9, 2, '#9aa6b8');
      px(71, -212, 4, 4, '#5a6377');
    } else {
      line(33, -282, 45, -236, IX.uniLo, 21);
      line(45, -236, 42, -198, IX.uni, 18);
      px(34, -203, 15, 5, '#cfd6e1');
      ell(42, -192, 9, 8, IX.skin);
      line(-33, -282, -43, -236, IX.uniLo, 20);
      line(-43, -236, -40, -198, IX.uni, 17);
      px(-47, -203, 14, 5, '#cfd6e1');
      ell(-40, -192, 9, 8, IX.skin);
    }

    // 头 / 脸 / 帽：有下颌的脸型，不是一颗圆蛋
    g.fillStyle = IX.skin; g.beginPath();
    g.moveTo(-19, -296); g.quadraticCurveTo(-20, -283, -15.5, -275);
    g.quadraticCurveTo(-10, -265, 0, -263); g.quadraticCurveTo(10, -265, 15.5, -275);
    g.quadraticCurveTo(20, -283, 19, -296);
    g.quadraticCurveTo(16, -309, 0, -311); g.quadraticCurveTo(-16, -309, -19, -296);
    g.closePath(); g.fill();
    ell(-19, -288, 4.5, 7, IX.skin);
    ell(19, -288, 4.5, 7, IX.skin);
    g.globalAlpha = 0.22; ell(0, -272, 15, 6, IX.skinShade); g.globalAlpha = 1;
    // 眉 + 眼 + 鼻 + 嘴
    g.globalAlpha = 0.5;
    line(-13, -297, -5, -296, '#2a2a33', 2);
    line(5, -296, 13, -297, '#2a2a33', 2);
    g.globalAlpha = 1;
    ell(-8.5, -292, 4.2, 2.5, '#2c2f3a');
    ell(8.5, -292, 4.2, 2.5, '#2c2f3a');
    px(-10.5, -293, 1.8, 1.2, '#dfe6ee');
    px(6.5, -293, 1.8, 1.2, '#dfe6ee');
    px(-1, -287, 2.6, 6, IX.skinLo);
    px(-5, -277, 10, 2, '#9a6e5c');
    g.globalAlpha = 0.35; px(-4, -274, 8, 1, '#c99a7e'); g.globalAlpha = 1;
    g.globalAlpha = 0.15; ell(-13, -283, 4, 5, '#b77a6a'); ell(13, -283, 4, 5, '#b77a6a');
    g.globalAlpha = 1;
    // 两鬓的短毛 + 一点白
    g.globalAlpha = 0.40;
    ell(-17, -291, 3.2, 5.5, '#4b4e5a');
    ell(17, -291, 3.2, 5.5, '#4b4e5a');
    g.globalAlpha = 0.26;
    ell(-16.5, -296, 2.4, 3, '#a3a9b5');
    ell(16.5, -296, 2.4, 3, '#a3a9b5');
    g.globalAlpha = 1;

    // 制帽：圆顶 + 帽箍 + 正面一道向下弯的帽檐（别做得太高，会像顶着一口锅）
    rrect(-24.5, -336, 49, 14, 7, '#2f3e63');
    rrect(-25.5, -326, 51, 16, 6, IX.cap);
    px(-20, -321, 40, 2.5, IX.capBand);
    px(-3, -328, 7, 6, IX.badge);
    g.globalAlpha = 0.28; px(-22, -315, 44, 2, '#46536f'); g.globalAlpha = 1;
    g.fillStyle = '#0b101c'; g.beginPath();
    g.moveTo(-27, -315); g.quadraticCurveTo(0, -308, 27, -315);
    g.lineTo(27, -309); g.quadraticCurveTo(0, -302, -27, -309);
    g.closePath(); g.fill();
    g.globalAlpha = 0.45; line(-25, -307, 25, -307, '#39476a', 1.5); g.globalAlpha = 1;

    g.restore();
  }

  /* ============================================================
     猫 / 包 / 手
     ============================================================ */

  function catExpr(beat){
    const ex = { rise: 0, squish: 0, mouth: 0, earsFlat: 0, tilt: 0, squint: 0 };

    for (const t of TARGETS){
      if (t.kind !== 'pat') continue;
      const q = beat - (t.beat - 1);              // 预告那一拍开始抬头
      if (!t.hit && !t.done && q >= 0 && q < 1){
        ex.rise = 9 * smooth(q);
        ex.mouth = 1;
      }
      if (t.hit && beat >= t.beat && beat < t.beat + 0.45){
        ex.squish += 6;                            // 被拍下去
        ex.squint = 1;
      }
      if (t.done && !t.hit && beat >= t.beat && beat < t.beat + 0.6){
        ex.earsFlat = 1;                           // 没拍到，猫耳压下来
      }
    }

    // 长按中间猫的抗议
    for (const f of CHART_TRAIN.fakes){
      if (f.kind !== 'struggle') continue;
      const q = beat - f.beat;
      if (q >= 0 && q < 0.6){
        ex.tilt = Math.sin(q * 20) * 6;
        ex.mouth = 1;
      }
    }
    if (POSE === 'struggle'){ ex.tilt = 6; ex.mouth = 1; }

    // 查票：手压着包盖，猫被按下去
    const sp = activeSpan(beat);
    const holding = sp && ((sp.downT.hit && keyDown) ||
                           POSE === 'press' || POSE === 'struggle');
    if (holding){
      ex.squish = Math.max(ex.squish, 6);
      ex.squint = 1;
    }

    return ex;
  }

  function drawCat(beat, dx){
    const ex = catExpr(beat);

    if (CATBAG.ready){
      // 0 平静 / 1 眯眼 / 2 担心 / 3 张嘴喵 / 4 歪头 / 5 惊讶
      const fr = ex.mouth ? 3 : ex.squint ? 1 : ex.earsFlat ? 2 :
                 Math.abs(ex.tilt) > 2 ? 4 : 0;
      const s = 0.58;
      const ax = HEAD.x + dx + (POSE === 'struggle' ? 6 : 0) + ex.tilt * 0.35;
      const ay = HEAD.y + 58 * s + ex.squish * 0.24 - ex.rise * 0.5;
      const sx = (fr % 3) * CBP_W, sy = Math.floor(fr / 3) * CBP_H;
      g.drawImage(CATBAG.img, sx, sy, CBP_W, CBP_H,
                  ax - CBP_AX * s, ay - CBP_AY * s, CBP_W * s, CBP_H * s);
      return;
    }

    const hx = HEAD.x + dx + (POSE === 'struggle' ? 6 : 0);
    const hy = HEAD.y + ex.squish - ex.rise;
    const tilt = ex.tilt;

    // 耳朵
    const earY = hy - 8;
    const flat = ex.earsFlat;
    const earH = flat ? 12 : 28;

    // 描边：白猫精灵带 #3a2c22 外描边，这只代码猫原来一条边都没有 ——
    // 白毛压在深色包上还行，可头顶和耳朵会探到浅色的围巾/顶灯光里，就糊了。
    // 先把放大的并集轮廓铺一层深色，后面的毛色会盖住内部，只留外圈 ~1.7px。
    const INK = '#3a2c22';
    const grow = (pts, e) => {
      const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3;
      const cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
      return pts.map(([qx, qy]) => {
        const vx = qx - cx, vy = qy - cy, d = Math.hypot(vx, vy) || 1;
        return [cx + vx * (d + e) / d, cy + vy * (d + e) / d];
      });
    };
    g.fillStyle = INK;
    g.beginPath(); g.ellipse(hx, hy + 26, 34.6, 21.6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(hx, hy, HEAD.rx + 1.7, HEAD.ry + 1.7, 0, 0, Math.PI * 2); g.fill();
    for (const s of [1, -1]){
      const ex0 = s === 1 ? hx - 32 + tilt : hx + 32 + tilt;
      const p = grow([[ex0, earY + 4], [ex0 + s * 16, earY - earH], [ex0 + s * 30, earY + 6]], 1.7);
      g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.lineTo(p[1][0], p[1][1]);
      g.lineTo(p[2][0], p[2][1]); g.closePath(); g.fill();
    }
    // 脸颊的小绒毛也带边，不然它们会从轮廓里伸出两撮没边的白
    for (const s of [1, -1]){
      const p = grow([[hx + s * 34, hy + 9], [hx + s * 27, hy + 15], [hx + s * 31, hy + 4]], 1.7);
      g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.lineTo(p[1][0], p[1][1]);
      g.lineTo(p[2][0], p[2][1]); g.closePath(); g.fill();
    }

    const ear = (x, s) => {
      const h = earH;
      g.fillStyle = T.cat; g.beginPath();
      g.moveTo(x, earY + 4);
      g.lineTo(x + s * 16, earY - h);
      g.lineTo(x + s * 30, earY + 6);
      g.closePath(); g.fill();
      g.fillStyle = '#d3a8a5';
      g.beginPath();
      g.moveTo(x + s * 5, earY + 1);
      g.lineTo(x + s * 15, earY - h + 8);
      g.lineTo(x + s * 23, earY + 2);
      g.closePath(); g.fill();
      g.globalAlpha = 0.25;
      line(x + s * 5, earY, x + s * 14, earY - h + 7, '#8f7a76', 2);
      g.globalAlpha = 1;
    };
    ear(hx - 32 + tilt, 1);
    ear(hx + 32 + tilt, -1);

    // 身子从包口探出来，大部分被包盖压住
    ell(hx, hy + 26, 33, 20, T.catShade);

    // 头：左上受光，右下压一层阴影
    const catGrad = g.createRadialGradient(hx - 12, hy - 12, 4, hx + 2, hy + 6, HEAD.rx + 16);
    catGrad.addColorStop(0, '#f8f4ea');
    catGrad.addColorStop(0.55, T.cat);
    catGrad.addColorStop(1, '#bfb3a4');
    ell(hx, hy, HEAD.rx, HEAD.ry, catGrad);
    g.globalAlpha = 0.30;
    ell(hx + 6, hy + 17, HEAD.rx - 8, 9, T.catShade);
    g.globalAlpha = 1;
    g.globalAlpha = 0.20;
    ell(hx - 12, hy - 12, 17, 10, '#ffffff');
    g.globalAlpha = 1;
    // 脸颊的小绒毛
    g.fillStyle = T.cat;
    g.beginPath();
    g.moveTo(hx - 34, hy + 9); g.lineTo(hx - 27, hy + 15); g.lineTo(hx - 31, hy + 4);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(hx + 34, hy + 9); g.lineTo(hx + 27, hy + 15); g.lineTo(hx + 31, hy + 4);
    g.closePath(); g.fill();
    g.globalAlpha = 0.22;
    line(hx - 14, hy - 22, hx - 6, hy - 27, '#b9b0a4', 2);
    line(hx + 4, hy - 27, hx + 12, hy - 22, '#b9b0a4', 2);
    g.globalAlpha = 1;

    // 眼
    if (ex.squint){
      g.strokeStyle = T.catLo; g.lineWidth = 3;
      g.beginPath(); g.arc(hx - 13, hy + 1 + tilt, 7, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
      g.beginPath(); g.arc(hx + 13, hy + 1 + tilt, 7, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
    } else {
      g.globalAlpha = 0.16; ell(hx - 13, hy - 2 + tilt, 9, 8, '#a99a86');
      ell(hx + 13, hy - 2 + tilt, 9, 8, '#a99a86'); g.globalAlpha = 1;
      ell(hx - 13, hy - 2 + tilt, 7, 6, '#3b5a63');
      ell(hx + 13, hy - 2 + tilt, 7, 6, '#3b5a63');
      px(hx - 13, hy - 4 + tilt, 2, 6, '#20262b');
      px(hx + 11, hy - 4 + tilt, 2, 6, '#20262b');
      px(hx - 15, hy - 5 + tilt, 2, 2, '#f4f7f7');
      px(hx + 11, hy - 5 + tilt, 2, 2, '#f4f7f7');
    }
    // 鼻子 / 嘴
    g.fillStyle = '#cf8d84';
    g.beginPath();
    g.moveTo(hx - 4, hy + 8 + tilt); g.lineTo(hx + 4, hy + 8 + tilt); g.lineTo(hx, hy + 12 + tilt);
    g.closePath(); g.fill();
    if (ex.mouth){
      ell(hx, hy + 18 + tilt, 6, 5, '#382a2c');
      ell(hx, hy + 20 + tilt, 4, 3, '#cf8d84');
      px(hx - 5, hy + 14 + tilt, 4, 2, '#f4efe4');
      px(hx + 2, hy + 14 + tilt, 4, 2, '#f4efe4');
    } else {
      g.strokeStyle = '#6a5a58'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(hx - 4, hy + 13 + tilt, 4, Math.PI * 0.05, Math.PI * 0.9); g.stroke();
      g.beginPath(); g.arc(hx + 4, hy + 13 + tilt, 4, Math.PI * 0.1, Math.PI * 0.95); g.stroke();
    }
    // 胡须
    g.globalAlpha = 0.30; g.strokeStyle = '#f6f2ea'; g.lineWidth = 1;
    for (const s of [-1, 1]){
      for (let i = 0; i < 3; i++){
        g.beginPath();
        g.moveTo(hx + s * 20, hy + 9 + i * 5);
        g.lineTo(hx + s * (44 + i * 4), hy + 5 + i * 8);
        g.stroke();
      }
    }
    g.globalAlpha = 1;

    // 项圈（和结局那只红项圈是同一只）
    px(hx - 22, hy + 23, 44, 4, '#7a2f2f');
    px(hx - 22, hy + 23, 44, 1, '#a8504a');
    ell(hx, hy + 27, 4, 4, '#c9a45a');
    px(hx - 1, hy + 26, 2, 2, '#8a6a2a');
  }

  function drawBagBody(beat){
    const dx = bagDxAt(beat);
    const x = BAG.x + dx, y = BAG.y;

    // 包底下的影子
    g.globalAlpha = 0.42;
    ell(x + BAG.w / 2, y + BAG.h + 9, BAG.w * 0.43, 15, '#04060a');
    g.globalAlpha = 1;

    // 包里开口的深处
    rrect(x + 46, y - 27, BAG.w - 92, 42, 13, T.bagDeep);

    // 包身（先压一圈和猫/手同一套的深色描边，白色猫和浅褐包才一起站在同一种画法里）
    rrect(x - 1.8, y - 1.8, BAG.w + 3.6, BAG.h + 3.6, 27.8, '#3a2c22');
    rrect(x, y, BAG.w, BAG.h, 26,
          lg(0, y, 0, y + BAG.h, [[0, T.bagHi], [0.35, T.bag], [1, T.bagDeep]]));
    g.globalAlpha = 0.35;
    rrect(x + 9, y + 10, 19, BAG.h - 26, 9, T.bagLo);
    rrect(x + BAG.w - 30, y + 10, 19, BAG.h - 26, 9, T.bagLo);
    g.globalAlpha = 1;

    // 顶部高光 / 车灯反光
    line(x + 18, y + 2, x + BAG.w - 18, y + 2, 'rgba(160,132,98,.55)', 3);
    line(x + 24, y + 7, x + BAG.w - 24, y + 7, 'rgba(90,72,54,.35)', 2);

    // 明线
    dashLine(x + 12, y + BAG.h - 10, x + BAG.w - 12, y + BAG.h - 10,
             'rgba(170,144,106,.40)', 1.5, 6, 5);
    dashLine(x + 12, y + 26, x + 12, y + BAG.h - 14, 'rgba(170,144,106,.30)', 1.5, 6, 5);
    dashLine(x + BAG.w - 12, y + 26, x + BAG.w - 12, y + BAG.h - 14,
             'rgba(170,144,106,.30)', 1.5, 6, 5);

    // 前袋
    rrect(x + 38, y + 48, 96, 42, 11,
          lg(0, y + 48, 0, y + 90, [[0, T.bag], [1, T.bagLo]]));
    rrect(x + 38, y + 42, 96, 15, 7, T.bagHi);
    g.globalAlpha = 0.35; line(x + 44, y + 48, x + 132, y + 48, '#241a12', 2); g.globalAlpha = 1;
    ell(x + 86, y + 54, 6, 5, '#2a2018');
    ell(x + 86, y + 53, 3, 2, '#8a7459');
    dashLine(x + 46, y + 58, x + 126, y + 58, 'rgba(170,144,106,.30)', 1, 5, 4);
    dashLine(x + 44, y + 84, x + 132, y + 84, 'rgba(170,144,106,.30)', 1, 5, 4);

    // 侧边的小提环
    g.strokeStyle = T.bagLo; g.lineWidth = 9;
    g.beginPath(); g.arc(x + 30, y + 20, 15, Math.PI * 0.9, Math.PI * 1.9); g.stroke();
    g.beginPath(); g.arc(x + BAG.w - 30, y + 20, 15, Math.PI * 0.1, Math.PI * 1.1); g.stroke();
    g.strokeStyle = 'rgba(170,144,106,.40)'; g.lineWidth = 2;
    g.beginPath(); g.arc(x + 30, y + 17, 15, Math.PI * 1.0, Math.PI * 1.8); g.stroke();

    // 行李牌
    rrect(x + BAG.w - 20, y + 60, 17, 26, 5, '#c7b28a');
    px(x + BAG.w - 16, y + 64, 9, 9, 'rgba(60,46,32,.55)');
    line(x + BAG.w - 18, y + 72, x + BAG.w - 8, y + 79, '#6a5740', 1);
    g.globalAlpha = 0.55; px(x + BAG.w - 17, y + 78, 12, 1, '#6a5740'); g.globalAlpha = 1;

    // 边角的磨损
    g.globalAlpha = 0.28;
    line(x + 16, y + BAG.h - 22, x + 6, y + BAG.h - 10, '#9a8162', 3);
    line(x + BAG.w - 18, y + BAG.h - 26, x + BAG.w - 7, y + BAG.h - 12, '#9a8162', 3);
    g.globalAlpha = 1;

    return dx;
  }

  function drawLid(dx){
    const x = BAG.x + dx, y = BAG.y;

    // 折下来的盖沿（同样压一圈深色，盖沿的轮廓才立得住）
    rrect(x + 6.2, y - 14.8, BAG.w - 12.4, 33.6, 15.8, '#3a2c22');
    rrect(x + 8, y - 13, BAG.w - 16, 32, 14,
          lg(0, y - 13, 0, y + 19, [[0, '#77614a'], [0.45, T.bagHi], [1, T.bagLo]]));
    px(x + 16, y - 10, BAG.w - 32, 2, 'rgba(190,160,118,.55)');
    px(x + 16, y - 6, BAG.w - 32, 1, 'rgba(60,46,34,.42)');
    dashLine(x + 16, y + 11, x + BAG.w - 16, y + 11, 'rgba(180,152,110,.35)', 1.2, 5, 4);

    // 拉链
    for (let i = 0; i < BAG.w - 40; i += 9){
      px(x + 20 + i, y + 5, 5, 2, 'rgba(160,138,104,.55)');
    }
    px(x + BAG.w - 42, y + 3, 7, 10, T.bagDeep);
    px(x + BAG.w - 40, y + 5, 3, 6, '#a08a68');

    // 猫爪扒在盖沿上
    const paw = (pxx, pyy) => {
      g.globalAlpha = 0.35; ell(pxx + 1, pyy + 3, 9, 4, '#1a120c'); g.globalAlpha = 1;
      ell(pxx, pyy, 7, 5.5, '#ece5d8');
      g.globalAlpha = 0.30; ell(pxx, pyy + 3, 6, 2.5, T.catShade); g.globalAlpha = 1;
      for (let i = -1; i <= 1; i++){
        line(pxx + i * 3, pyy - 1, pxx + i * 3, pyy + 5, '#bdb2a2', 1);
      }
      px(pxx - 4, pyy - 4, 2, 1, '#f8f4ea');
    };
    paw(x + 50, y + 8);
    paw(x + 110, y + 8);
  }

  /** 猫尾巴：从包的右后侧探出来，向右下垂再翘起。
      沿一条二次曲线摆一串逐渐变细的圆 —— 根粗尖细，才不会读成一根白香蕉。 */
  function drawTail(beat, dx){
    const bx = BAG.x + dx + BAG.w - 6;
    const by = 502;
    const wag = Math.sin(beat * Math.PI * 0.6) * 5;
    const p0 = [bx - 20, by + 2];
    const p1 = [bx + 20, by + 8 + wag * 0.35];
    const p2 = [bx + 48, by - 20 + wag];
    const at = t => {
      const u = 1 - t;
      return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
              u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
    };
    // 暗面先铺一遍：比亮面大半像素，露出来的是下缘的毛
    for (let i = 0; i <= 12; i++){
      const [x, y] = at(i / 12);
      const r = 9.8 - (i / 12) * 5.6;
      ell(x, y + 1.6, r, r, T.catShade);
    }
    for (let i = 0; i <= 12; i++){
      const [x, y] = at(i / 12);
      const r = 8.4 - (i / 12) * 5.6;
      ell(x, y, r, r, T.cat);
    }
    // 顶灯顺着尾巴上沿的一线毛光
    g.globalAlpha = 0.5;
    for (let i = 2; i <= 9; i++){
      const [x, y] = at(i / 12);
      const r = 8.4 - (i / 12) * 5.6;
      ell(x - 1, y - 2.4, r * 0.52, r * 0.36, '#ffffff');
    }
    g.globalAlpha = 1;
  }

  /* ---------- 手 ---------- */
  function activeSpan(beat){
    for (const sp of SPANS){
      if (beat >= sp.from - 0.02 && beat < sp.to - 0.02) return sp;
    }
    return null;
  }

  function handPose(beat){
    const dx = bagDxAt(beat);
    let x = HAND_REST.x + dx, y = HAND_REST.y, press = 0;
    let ready = false;

    // 预告那一拍：手抬起来一点
    for (const t of TARGETS){
      if (!t.hit && !t.done && beat >= t.beat - 1 && beat < t.beat){
        ready = true;
        break;
      }
    }
    if (ready) y -= 9;

    // 长按：压着包盖
    const sp = activeSpan(beat);
    const holding = sp && ((sp.downT.hit && keyDown) ||
                           POSE === 'press' || POSE === 'struggle');
    if (holding){
      x = SPAN_POSE.x + dx * 0.5;
      y = SPAN_POSE.y;
      press = 1;
    }

    // 拍包：落在猫头上，再弹起来
    for (const t of TARGETS){
      if (t.kind !== 'pat' || !t.hit) continue;
      const q = (beat - t.beat) / 0.42;
      if (q >= 0 && q < 1){
        x = PAT_POSE.x + dx * 0.5;
        y = PAT_POSE.y - 24 * Math.sin(Math.PI * q);
        press = Math.max(press, 0.6);
      }
    }
    if (POSE === 'pat'){
      x = PAT_POSE.x;
      y = PAT_POSE.y;
      press = 0.6;
    }

    // 扶包：压在包的右边
    for (const t of TARGETS){
      if (t.kind !== 'steady' || !t.hit) continue;
      const q = (beat - t.beat) / 0.38;
      if (q >= 0 && q < 1){
        x = Math.max(STEADY_POSE.x, BAG.x + BAG.w + 15 + dx);
        y = STEADY_POSE.y;
        press = Math.max(press, 0.6);
      }
    }
    if (POSE === 'jolt'){
      x = BAG.x + BAG.w + 33;
      y = STEADY_POSE.y;
      press = 0.6;
    }

    // 撑住方向晃：D 用右手压包的右边；A 由左边那只手撑（见 drawProtagonist）
    for (const t of TARGETS){
      if (t.kind !== 'swayL' || !t.hit) continue;
      const q = (beat - t.beat) / 0.42;
      if (q >= 0 && q < 1){
        x = BAG.x + BAG.w / 2 + 54 + dx * 0.6;
        y = 456;
        press = Math.max(press, 0.7);
      }
    }

    if (POSE === 'swayL'){
      x = BAG.x + BAG.w / 2 + 54 + dx * 0.6;
      y = 456;
      press = 0.7;
    }

    return { x, y, press, ready };
  }

  function cuffAt(wx, wy, ax, ay, c){
    const ang = Math.atan2(wy - ay, wx - ax);
    g.save();
    g.translate(wx, wy); g.rotate(ang);
    g.fillStyle = c; g.fillRect(-5, -13, 10, 26);
    g.globalAlpha = 0.25; g.fillStyle = '#5a6478'; g.fillRect(-5, -13, 2, 26);
    g.globalAlpha = 1;
    g.restore();
  }

  function drawHand(h){
    const hx = Math.round(h.x), hy = Math.round(h.y);
    const pat = hy < 384;
    if (pat){
      // 手背的影子落在猫毛上
      g.globalAlpha = 0.16; ell(hx + 2, hy + 15, 20, 9, '#8a7358'); g.globalAlpha = 1;
      // 描边：和精灵的手一样压一圈深色，不然桃色的手贴在白猫毛上会融进去
      g.fillStyle = '#3a2c22';
      g.beginPath(); g.ellipse(hx + 2, hy - 1, 20.4, 13.4, -0.16, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 4; i++){
        const xx = hx - 15 + i * 9.4;
        const len = 15 - Math.abs(i - 1.5) * 2.2;
        rrect(xx - 5.4, hy + 1.6, 10.8, len + 2.4, 5.4, '#3a2c22');
      }
      ell(hx + 17, hy + 5, 10, 8, '#3a2c22');
      // 手背：从右上方压下来
      g.fillStyle = IX.skin;
      g.beginPath(); g.ellipse(hx + 2, hy - 1, 19, 12, -0.16, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(126,84,68,.42)'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(hx + 2, hy - 1, 19, 12, -0.16, 0, Math.PI * 2); g.stroke();
      // 四根手指顺着猫头的弧线垂下来：指缝留出来，露出猫毛
      for (let i = 0; i < 4; i++){
        const xx = hx - 15 + i * 9.4;
        const len = 15 - Math.abs(i - 1.5) * 2.2;
        rrect(xx - 4.2, hy + 3, 8.4, len, 4.2, IX.skin);
      }
      // 拇指
      ell(hx + 17, hy + 5, 8.5, 6.5, IX.skin);
      g.globalAlpha = 0.30;
      g.strokeStyle = '#fbe6cf'; g.lineWidth = 2;
      g.beginPath();
      g.ellipse(hx + 2, hy - 1, 18, 11, -0.16, Math.PI * 1.02, Math.PI * 1.55);
      g.stroke();
      g.globalAlpha = 1;
      if (h.press > 0.9){
        g.globalAlpha = 0.5;
        px(hx - 16, hy - 16, 20, 3, COL.ok);
        px(hx + 8, hy + 12, 16, 3, COL.ok);
        g.globalAlpha = 1;
      }
      return;
    }
    g.save();

    // 手背 + 并拢的四根手指，指尖朝左
    const path = () => {
      g.beginPath();
      g.moveTo(hx + 14, hy - 11);
      g.quadraticCurveTo(hx, hy - 14, hx - 11, hy - 9);
      g.quadraticCurveTo(hx - 20, hy - 6, hx - 22, hy + 1);
      g.quadraticCurveTo(hx - 21, hy + 9, hx - 6, hy + 12);
      g.quadraticCurveTo(hx + 6, hy + 14, hx + 13, hy + 6);
      g.closePath();
    };
    // 手指之间的两处小凹口：不像一块板
    // 描边：先沿整只手的外轮廓压一圈深色（精灵手的画法），再盖肤色
    g.strokeStyle = '#3a2c22'; g.lineWidth = 3.2; path(); g.stroke();
    g.fillStyle = IX.skin; path(); g.fill();
    g.strokeStyle = 'rgba(126,84,68,.45)'; g.lineWidth = 2; path(); g.stroke();
    // 指缝
    g.globalAlpha = 0.30;
    line(hx - 19, hy - 4, hx - 7, hy - 4, IX.skinLo, 1.5);
    line(hx - 20, hy + 2, hx - 8, hy + 3, IX.skinLo, 1.5);
    line(hx - 11, hy + 8, hx - 2, hy + 9, IX.skinLo, 1.5);
    g.globalAlpha = 1;
    // 拇指 / 手腕
    ell(hx + 7, hy + 8, 8, 6, IX.skin);
    g.globalAlpha = 0.22; ell(hx + 9, hy + 11, 6, 3, IX.skinLo); g.globalAlpha = 1;
    g.globalAlpha = 0.30;
    g.strokeStyle = '#fbe6cf'; g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(hx + 10, hy - 11);
    g.quadraticCurveTo(hx - 2, hy - 15, hx - 11, hy - 10);
    g.stroke();
    g.globalAlpha = 1;

    // 真正按住时手背上的两道力线（拍一下不画）
    if (h.press > 0.9){
      g.globalAlpha = 0.5;
      px(hx - 14, hy - 17, 16, 3, COL.ok);
      px(hx + 6, hy + 10, 14, 3, COL.ok);
      g.globalAlpha = 1;
    }
    g.restore();
  }

  function drawFist(hx, hy, dir, press){
    const x = Math.round(hx), y = Math.round(hy);
    // 握住包边的拳头：一个圆润的块，带指节
    // 描边：五团都先放大一圈深色，肤色盖上去以后只留并集的外缘
    ell(x, y, 16.6, 14.6, '#3a2c22');
    for (let i = -1; i <= 1; i++) ell(x + dir * 8, y + i * 6, 8.4, 6.2, '#3a2c22');
    ell(x - dir * 3, y - 12, 10.2, 6.2, '#3a2c22');
    ell(x, y, 15, 13, IX.skin);
    for (let i = -1; i <= 1; i++){
      ell(x + dir * 8, y + i * 6, 7, 5, IX.skin);
      g.globalAlpha = 0.26;
      line(x + dir * 2, y + i * 6 + 4, x + dir * 12, y + i * 6 + 4, IX.skinLo, 1.2);
      g.globalAlpha = 1;
    }
    // 拇指压在拳头上
    ell(x - dir * 3, y - 12, 9, 5, IX.skin);
    g.globalAlpha = 0.30; ell(x, y + 8, 10, 4, IX.skinLo); g.globalAlpha = 1;
    g.globalAlpha = 0.18; ell(x - dir * 7, y - 3, 6, 8, IX.skinHi); g.globalAlpha = 1;
    if (press > 0.9){
      g.globalAlpha = 0.5;
      px(x - dir * 16, y - 16, 15, 3, COL.ok);
      g.globalAlpha = 1;
    }
  }

  /* ============================================================
     主角
     ============================================================ */
  /* 主角和猫是代码画的，没有精灵那种压边的描边，放在一起会显得「薄」。
     先把整个人（外套/围巾/头/包/猫/手/尾巴）画进离屏缓冲，再把并集轮廓
     向外扩 1px 填深色，最后按原顺序压回主画面 —— 位置逐像素不变，
     只是多了一圈和乘客精灵同色的边。?edge=0 可关掉对照。 */
  const HERO_OUT = { ox: 350, oy: 158, w: 300, h: 396, c: null, l: null };
  const HERO_EDGE = QP.get('edge') !== '0';

  function drawProtagonist(beat){
    if (!HERO_EDGE){ drawHeroBody(beat); return; }
    const o = HERO_OUT;
    if (!o.c){
      o.c = document.createElement('canvas'); o.c.width = o.w; o.c.height = o.h;
      o.l = document.createElement('canvas'); o.l.width = o.w; o.l.height = o.h;
    }
    const bc = o.c.getContext('2d');
    bc.setTransform(1, 0, 0, 1, 0, 0);
    bc.clearRect(0, 0, o.w, o.h);
    bc.translate(-o.ox, -o.oy);
    const main = g;
    g = bc;
    g.save();
    drawHeroBody(beat);
    g.restore();
    g = main;

    const lc = o.l.getContext('2d');
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, o.w, o.h);
    lc.drawImage(o.c, -2, 0);
    lc.drawImage(o.c, 2, 0);
    lc.drawImage(o.c, 0, -2);
    lc.drawImage(o.c, 0, 2);
    lc.drawImage(o.c, -1, -1);
    lc.drawImage(o.c, 1, -1);
    lc.drawImage(o.c, -1, 1);
    lc.drawImage(o.c, 1, 1);
    lc.globalCompositeOperation = 'source-in';
    lc.fillStyle = '#241c17';
    lc.fillRect(0, 0, o.w, o.h);
    lc.globalCompositeOperation = 'source-over';

    g.drawImage(o.l, o.ox, o.oy);
    g.drawImage(o.c, o.ox, o.oy);
  }

  function drawHeroBody(beat){
    // 车身往左压（lean<0）时，上半身被惯性甩向右；脚底不动
    const bl = Math.round(-swayLeanAt(beat) * 6);
    const sx = 480 + bl;

    // ---- 外套：肩线往下收，腰腹略微收窄，下摆再放开 ----
    g.beginPath();
    g.moveTo(448 + bl, 298);
    g.quadraticCurveTo(418 + bl, 302, 406 + bl, 320);
    g.quadraticCurveTo(392 + bl, 336, 389 + bl, 362);
    g.lineTo(385 + bl, 430);
    g.quadraticCurveTo(379, 490, 375, 540);
    g.lineTo(585, 540);
    g.quadraticCurveTo(580, 490, 574 + bl, 430);
    g.lineTo(571 + bl, 362);
    g.quadraticCurveTo(568 + bl, 336, 554 + bl, 320);
    g.quadraticCurveTo(542 + bl, 302, 512 + bl, 298);
    g.quadraticCurveTo(480 + bl, 306, 448 + bl, 298);
    g.closePath();
    g.fillStyle = lg(480, 300, 480, 540, [
      [0, '#44506a'], [0.22, '#333c50'], [0.55, '#283045'], [1, '#1c2231']
    ]);
    g.fill();

    // 胸口受光：顶灯从正上方压下来的一团
    const chest = g.createRadialGradient(468 + bl, 316, 6, 468 + bl, 330, 118);
    chest.addColorStop(0, 'rgba(150,168,198,.18)');
    chest.addColorStop(0.55, 'rgba(150,168,198,.05)');
    chest.addColorStop(1, 'rgba(150,168,198,0)');
    g.fillStyle = chest;
    g.fillRect(386 + bl, 298, 188, 120);

    // 左肩的窗光
    g.globalAlpha = 0.60;
    g.strokeStyle = '#7d90b0'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(406 + bl, 321);
    g.quadraticCurveTo(392 + bl, 337, 389 + bl, 363);
    g.stroke();
    g.globalAlpha = 0.16;
    g.strokeStyle = '#8fa2c2'; g.lineWidth = 5;
    g.beginPath();
    g.moveTo(394 + bl, 330);
    g.lineTo(391 + bl, 424);
    g.stroke();
    g.globalAlpha = 1;

    // 右侧暗面
    g.globalAlpha = 0.26;
    g.fillStyle = '#1a2130';
    g.beginPath();
    g.moveTo(572 + bl, 322);
    g.quadraticCurveTo(580, 412, 585, 528);
    g.lineTo(570, 540);
    g.lineTo(566 + bl, 356);
    g.closePath(); g.fill();
    g.globalAlpha = 1;

    // 腰腹的体积：往下沉，下摆最暗
    g.globalAlpha = 0.22;
    g.fillStyle = lg(0, 396, 0, 540, [
      [0, 'rgba(9,13,21,0)'], [0.45, 'rgba(9,13,21,1)'], [1, 'rgba(7,10,17,1)']
    ]);
    g.fillRect(366, 396, 228, 146);
    g.globalAlpha = 1;

    // 大褶皱 / 中缝
    g.globalAlpha = 0.62;
    line(480 + bl, 384, 480, 540, IX.coatShadow, 3);
    g.globalAlpha = 1;
    g.globalAlpha = 0.24;
    line(438 + bl, 366, 428, 492, IX.coatLo, 8);
    line(522 + bl, 366, 532, 492, IX.coatLo, 8);
    g.globalAlpha = 1;
    g.globalAlpha = 0.16;
    line(435 + bl, 368, 429, 480, IX.coatHi, 3);
    line(525 + bl, 368, 529 + bl, 470, '#6a7793', 3);
    g.globalAlpha = 1;

    // 肩背的一圈拼接
    g.globalAlpha = 0.20;
    g.strokeStyle = '#101620'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(416 + bl, 338);
    g.quadraticCurveTo(480 + bl, 322, 544 + bl, 338);
    g.stroke();
    g.globalAlpha = 0.12;
    g.strokeStyle = '#8b9ab6'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(416 + bl, 336);
    g.quadraticCurveTo(480 + bl, 320, 544 + bl, 336);
    g.stroke();
    g.globalAlpha = 1;

    // 腋下的几道褶
    g.globalAlpha = 0.16;
    line(416 + bl, 352, 406 + bl, 404, '#161d29', 5);
    line(542 + bl, 352, 552 + bl, 404, '#161d29', 5);
    g.globalAlpha = 1;

    // 外套前襟：从围巾下面一路关到底，两侧是立起来的领边
    g.globalAlpha = 0.55;
    line(480 + bl, 298, 479, 400, '#151c28', 2);
    g.globalAlpha = 0.13;
    line(483 + bl, 300, 482, 398, '#9fb2d2', 2);
    g.globalAlpha = 1;
    g.globalAlpha = 0.30;
    line(466 + bl, 300, 470 + bl, 344, '#6d7c96', 2);   // 左领边
    line(494 + bl, 300, 490 + bl, 344, '#59677e', 2);   // 右领边
    g.globalAlpha = 1;

    // 扣子
    ell(480, 400, 5, 5, '#232c3b');
    ell(480, 430, 5, 5, '#232c3b');
    g.globalAlpha = 0.5; ell(478, 398, 2, 2, '#8b9ab6'); ell(478, 428, 2, 2, '#8b9ab6');
    g.globalAlpha = 1;

    // 敞开线继续往下，到包口为止
    g.globalAlpha = 0.30;
    line(471 + bl, 368, 477 + bl, 414, '#1d2534', 2);
    line(489 + bl, 368, 483 + bl, 414, '#1d2534', 2);
    g.globalAlpha = 1;

    // 肩头的一点结构
    g.globalAlpha = 0.16;
    ell(410 + bl, 324, 13, 11, '#6c7b98');
    ell(550 + bl, 324, 13, 11, '#4a5670');
    g.globalAlpha = 1;
    // 肩缝
    g.globalAlpha = 0.20;
    g.strokeStyle = IX.coatShadow; g.lineWidth = 2;
    g.beginPath(); g.arc(406 + bl, 324, 16, Math.PI * 1.05, Math.PI * 1.55); g.stroke();
    g.beginPath(); g.arc(554 + bl, 324, 16, Math.PI * 1.45, Math.PI * 1.95); g.stroke();
    g.globalAlpha = 1;
    // 顶灯打在肩头的一点暖光
    g.globalAlpha = 0.10;
    g.strokeStyle = '#e8c27a'; g.lineWidth = 9;
    g.beginPath();
    g.moveTo(406 + bl, 303);
    g.quadraticCurveTo(480 + bl, 294, 554 + bl, 304);
    g.stroke();
    g.globalAlpha = 1;

    // ---- 脖子 / 领子 / 围巾 ----
    // 脖子基本被围巾包住了，只留下巴底下一线
    px(471 + bl, 258, 18, 30, IX.skin);
    g.globalAlpha = 0.32; ell(sx, 260, 11, 4, IX.skinLo); g.globalAlpha = 1;
    g.globalAlpha = 0.34;
    px(471 + bl, 272, 18, 8, IX.skinLo);
    g.globalAlpha = 1;

    // 立起来的衣领
    poly([[452 + bl, 296], [480 + bl, 282], [464 + bl, 314]], '#4b5875');
    poly([[508 + bl, 296], [480 + bl, 282], [496 + bl, 314]], '#4b5875');
    g.globalAlpha = 0.35;
    line(454 + bl, 292, 478 + bl, 285, '#26303f', 2);
    line(506 + bl, 292, 482 + bl, 285, '#26303f', 2);
    g.globalAlpha = 1;
    // 围巾在衣领上的落影
    g.globalAlpha = 0.28;
    ell(sx, 297, 24, 7, '#141a24');
    g.globalAlpha = 1;

    // 围巾：一直绕到下巴底下，把脖子整个盖住 + 左边垂下来的一段
    g.globalAlpha = 0.34;
    ell(sx, 256, 23, 9, '#1b2230');
    g.globalAlpha = 1;
    g.beginPath();
    g.moveTo(sx - 24, 271);
    g.quadraticCurveTo(sx - 18, 257, sx, 257);
    g.quadraticCurveTo(sx + 18, 257, sx + 24, 272);
    g.lineTo(sx + 22, 294);
    g.quadraticCurveTo(sx + 6, 297, sx - 8, 293);
    g.quadraticCurveTo(sx - 19, 289, sx - 25, 284);
    g.closePath();
    g.fillStyle = lg(sx - 21, 270, sx + 21, 297, [
      [0, '#42301c'], [0.35, '#5a4629'], [0.68, '#705735'], [1, '#3d2c19']
    ]);
    g.fill();
    // 下巴压在围巾上的影（围巾画完了再落影）
    g.globalAlpha = 0.22;
    ell(sx, 266, 18, 6, '#1b2230');
    g.globalAlpha = 1;
    // 围巾最上面那圈卷边：上亮、下沿一道暗，不然就是一坨平色
    g.globalAlpha = 0.42;
    poly([[sx - 21, 263], [sx - 17, 257.5], [sx + 17, 257.5], [sx + 21, 264],
          [sx + 16, 268], [sx - 16, 268]], '#9c7a49');
    g.globalAlpha = 1;
    g.globalAlpha = 0.30;
    line(sx - 16, 269, sx + 16, 270, '#2c1e10', 2);
    g.globalAlpha = 1;
    // 布褶
    g.globalAlpha = 0.38;
    line(sx - 19, 277, sx - 3, 281, IX.scarfHi, 2);
    line(sx + 3, 271, sx + 19, 277, IX.scarfHi, 2);
    line(sx - 9, 292, sx + 14, 293, '#4e3b24', 2);
    line(sx - 22, 270, sx - 17, 282, '#4e3b24', 1.5);
    g.globalAlpha = 1;
    // 结
    ell(sx - 14, 290, 7, 6, IX.scarf);
    g.globalAlpha = 0.5; ell(sx - 17, 287, 3.5, 2.6, IX.scarfHi); g.globalAlpha = 1;
    // 垂下来的一段 + 流苏
    poly([[sx - 24, 290], [sx - 12, 288], [sx - 18, 322], [sx - 29, 316]], IX.scarf);
    g.globalAlpha = 0.35;
    line(sx - 22, 293, sx - 24, 316, IX.scarfLo, 2);
    line(sx - 17, 291, sx - 20, 320, IX.scarfHi, 2);
    g.globalAlpha = 1;
    for (let i = 0; i < 4; i++){
      line(sx - 28 + i * 4, 316 + (i % 2) * 2, sx - 29 + i * 4, 325 + (i % 2) * 2,
           IX.scarfLo, 1.5);
    }

    // ---- 头 ----
    // 头往下坐一点，脖子就不显得长
    g.save();
    g.translate(0, 6);
    // 后发
    ell(sx, 204, 39, 39, IX.hair);
    g.globalAlpha = 0.25; ell(sx - 10, 196, 24, 18, IX.hairHi); g.globalAlpha = 1;
    // 脸
    ell(sx, 218, 29, 32, IX.skin);
    // 耳朵
    ell(sx - 30, 222, 6, 10, IX.skin);
    ell(sx + 30, 222, 6, 10, IX.skin);
    g.globalAlpha = 0.3;
    ell(sx - 30, 222, 3, 6, IX.skinLo);
    ell(sx + 30, 222, 3, 6, IX.skinLo);
    g.globalAlpha = 1;
    // 下巴 / 颧骨阴影
    g.globalAlpha = 0.16; ell(sx, 234, 26, 15, IX.skinLo); g.globalAlpha = 1;

    // 额发（几缕不齐的刘海）
    g.beginPath();
    g.moveTo(sx - 33, 214);
    g.quadraticCurveTo(sx - 32, 181, sx, 177);
    g.quadraticCurveTo(sx + 33, 181, sx + 33, 214);
    g.lineTo(sx + 26, 203);
    g.quadraticCurveTo(sx + 18, 217, sx + 12, 199);
    g.quadraticCurveTo(sx + 4, 216, sx - 4, 199);
    g.quadraticCurveTo(sx - 12, 217, sx - 19, 200);
    g.quadraticCurveTo(sx - 26, 214, sx - 33, 214);
    g.closePath();
    g.fillStyle = IX.hair; g.fill();
    // 鬓角只留一点点，别把耳朵挡住
    g.globalAlpha = 0.9;
    px(sx - 36, 206, 5, 20, IX.hair);
    px(sx + 31, 206, 5, 20, IX.hair);
    g.globalAlpha = 1;
    g.globalAlpha = 0.25;
    line(sx - 26, 188, sx - 16, 180, IX.hairHi, 3);
    line(sx + 4, 180, sx + 16, 188, IX.hairHi, 2);
    g.globalAlpha = 1;
    // 头发边缘的光：左边窗的冷光、右边顶灯的暖光
    g.globalAlpha = 0.30;
    g.strokeStyle = '#93a6c4'; g.lineWidth = 2;
    g.beginPath(); g.arc(sx, 204, 38, Math.PI * 0.92, Math.PI * 1.42); g.stroke();
    g.globalAlpha = 0.20;
    g.strokeStyle = '#c8a86e'; g.lineWidth = 2;
    g.beginPath(); g.arc(sx, 203, 36, Math.PI * 1.60, Math.PI * 2.02); g.stroke();
    g.globalAlpha = 1;

    // 眉（外端略沉，别凶）
    g.globalAlpha = 0.5;
    line(sx - 21, 209, sx - 6, 210, '#292a33', 3);
    line(sx + 6, 210, sx + 21, 209, '#292a33', 3);
    g.globalAlpha = 1;
    // 眼窝
    g.globalAlpha = 0.14; ell(sx - 14, 219, 11, 7, '#6a4d3e'); ell(sx + 14, 219, 11, 7, '#6a4d3e');
    g.globalAlpha = 1;
    // 眼睛：眼白 / 虹膜 / 高光 / 上下眼睑
    for (const s of [-1, 1]){
      const ex = sx + s * 14;
      ell(ex, 221, 7.5, 5.5, '#f4ece4');
      ell(ex, 222, 5.5, 5, '#3b3d49');
      ell(ex, 223, 3, 2.5, '#26262f');
      px(ex - 3, 219, 2, 2, '#dfe6ee');
      g.strokeStyle = '#2a2730'; g.lineWidth = 2;
      g.beginPath(); g.arc(ex, 221, 8.5, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
      g.globalAlpha = 0.30;
      g.strokeStyle = '#b98a76'; g.lineWidth = 1;
      g.beginPath(); g.arc(ex, 223, 7, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
      g.globalAlpha = 1;
    }
    // 熬夜的一点眼袋
    g.globalAlpha = 0.18;
    line(sx - 20, 227, sx - 9, 228, '#6d4b45', 1);
    line(sx + 9, 228, sx + 20, 227, '#6d4b45', 1);
    g.globalAlpha = 1;

    // 鼻子 / 嘴 / 脸颊
    line(sx, 226, sx - 2, 232, IX.skinLo, 2);
    g.globalAlpha = 0.35; ell(sx, 234, 4, 2, IX.skinShade); g.globalAlpha = 1;
    line(sx - 8, 242, sx + 8, 242, '#b77c72', 2);
    g.globalAlpha = 0.4; line(sx - 5, 245, sx + 5, 245, '#d49a90', 1); g.globalAlpha = 1;
    g.globalAlpha = 0.14;
    ell(sx - 20, 234, 6, 4, '#b77a6a');
    ell(sx + 20, 234, 6, 4, '#b77a6a');
    g.globalAlpha = 1;

    g.restore();

    // ---- 尾巴：压在包底下画，根被包挡住，只露出探出来的那段 ----
    drawTail(beat, bagDxAt(beat));

    // ---- 包 + 猫 + 盖 ----
    const bdx = drawBagBody(beat);
    drawCat(beat, bdx);
    drawLid(bdx);

    // ---- 左臂兜着包；swayR（按 A）时左手抬到包的左边撑住 ----
    let leftBrace = (POSE === 'swayR');
    for (const t of TARGETS){
      if (t.kind !== 'swayR' || !t.hit) continue;
      const q = beat - t.beat;
      if (q >= 0 && q < 0.42) leftBrace = true;
    }
    const shLx = SH_L.x + bl, shRx = SH_R.x + bl;
    const lhx = Math.round((leftBrace ? BAG.x + 39 : 405) + bdx * (leftBrace ? 0.7 : 0.6));
    const lhy = leftBrace ? 453 : 474;
    const sleeve = '#333e52';
    g.lineCap = 'round';
    const [lelx, lely] = ik2(shLx, SH_L.y + 6, lhx, lhy, 80, 84, 1);
    // 袖子压在身上的投影：先落影，再画袖子
    g.globalAlpha = 0.22;
    line(shLx + 12, SH_L.y + 14, lelx + 12, lely + 4, '#070b12', 13);
    line(lelx + 11, lely + 4, lhx + 11, lhy + 2, '#070b12', 10);
    g.globalAlpha = 1;
    ell(shLx, SH_L.y + 4, 12, 12, sleeve);
    line(shLx, SH_L.y + 6, lelx, lely, sleeve, 21);
    line(lelx, lely, lhx, lhy, sleeve, 18);
    g.globalAlpha = 0.80;
    line(shLx + 11, SH_L.y + 8, lelx + 11, lely, '#131926', 2.5);
    line(lelx + 10, lely, lhx + 9, lhy, '#131926', 2.5);
    g.globalAlpha = 1;
    g.globalAlpha = 0.30;
    line(shLx - 3, SH_L.y + 4, lelx - 3, lely - 2, IX.coatHi, 5);
    line(lelx - 3, lely - 2, lhx - 3, lhy, IX.coatHi, 4);
    g.globalAlpha = 1;
    // 窗光贴着袖子的外缘
    g.globalAlpha = 0.34;
    line(shLx - 7, SH_L.y + 4, lelx - 8, lely - 2, '#8ba0c4', 3);
    line(lelx - 8, lely - 2, lhx - 7, lhy, '#8ba0c4', 2);
    g.globalAlpha = 1;
    cuffAt(lhx, lhy, lelx, lely, '#252d3c');
    drawFist(lhx, lhy, 1, leftBrace ? 0.75 : 0);

    // ---- 右臂 + 手 ----
    const h = handPose(beat);
    const [relx, rely] = ik2(shRx, SH_R.y + 6, h.x, h.y, 68, 70, -1);
    g.globalAlpha = 0.22;
    line(shRx - 11, SH_R.y + 14, relx - 11, rely + 4, '#070b12', 13);
    line(relx - 10, rely + 4, h.x - 10, h.y + 2, '#070b12', 10);
    g.globalAlpha = 1;
    ell(shRx, SH_R.y + 4, 12, 12, sleeve);
    line(shRx, SH_R.y + 6, relx, rely, sleeve, 20);
    line(relx, rely, h.x, h.y, sleeve, 17);
    g.globalAlpha = 0.80;
    line(shRx - 10, SH_R.y + 8, relx - 10, rely, '#131926', 2.5);
    line(relx - 9, rely, h.x - 8, h.y, '#131926', 2.5);
    g.globalAlpha = 1;
    g.globalAlpha = 0.30;
    line(shRx + 3, SH_R.y + 5, relx + 3, rely, IX.coatHi, 4);
    line(relx + 3, rely, h.x + 3, h.y, IX.coatHi, 3);
    g.globalAlpha = 1;
    // 顶灯的一线暖光也在右袖外侧
    g.globalAlpha = 0.20;
    line(shRx + 7, SH_R.y + 5, relx + 7, rely, '#d9b579', 3);
    g.globalAlpha = 1;
    cuffAt(h.x, h.y, relx, rely, '#252d3c');
    drawHand(h);
    g.lineCap = 'butt';
  }

  /* ============================================================
     站着的乘客：一只手抓吊环，另一只手拿手机
     ============================================================ */
  function stander(x, footY, h, tone, holdX, holdY, lean, variant){
    const s = h / 240;
    const bx = x + lean;
    g.save();
    g.translate(bx, footY);
    g.scale(s, s);
    g.lineCap = 'round';
    const hlx = (holdX - bx) / s;
    const hly = (holdY - footY) / s;

    // 脚底影子
    g.globalAlpha = 0.35; ell(0, 2, 34, 6, '#03050a'); g.globalAlpha = 1;

    // 腿
    quad([-16, -104], [-4, -104], [-4, -8], [-16, -8], tone.pantLo);
    quad([4, -104], [16, -104], [16, -8], [4, -8], tone.pant);
    g.globalAlpha = 0.28;
    line(-11, -54, -11, -18, tone.pantLo, 3);
    line(10, -58, 10, -18, tone.pant, 3);
    g.globalAlpha = 1;
    // 鞋
    quad([-21, -10], [-3, -10], [-1, 1], [-23, 1], tone.shoe);
    quad([3, -10], [21, -10], [23, 1], [1, 1], tone.shoe);
    g.globalAlpha = 0.3;
    px(-19, -4, 14, 2, '#4d5360');
    px(3, -4, 14, 2, '#5a606c');
    g.globalAlpha = 1;

    // 大衣
    g.beginPath();
    g.moveTo(-26, -104);
    g.quadraticCurveTo(-32, -150, -32, -176);
    g.quadraticCurveTo(-28, -192, -10, -197);
    g.quadraticCurveTo(12, -200, 28, -192);
    g.quadraticCurveTo(34, -168, 28, -104);
    g.quadraticCurveTo(4, -98, -26, -104);
    g.closePath();
    g.fillStyle = lg(0, -198, 0, -100, [
      [0, tone.coatHi], [0.45, tone.coat], [1, tone.coatLo]
    ]);
    g.fill();
    g.globalAlpha = 0.3;
    quad([-24, -100], [26, -100], [28, -90], [-24, -90], tone.coatLo);
    line(2, -192, 2, -104, tone.coatLo, 2);
    g.globalAlpha = 1;
    px(0, -160, 4, 2, tone.coatHi);
    px(0, -140, 4, 2, tone.coatHi);

    // 斜挎包的带子
    line(-18, -186, 20, -118, '#3b3027', 7);
    g.globalAlpha = 0.3; line(-18, -183, 20, -115, '#7a6552', 2); g.globalAlpha = 1;
    px(-1, -154, 9, 7, '#6a5740');

    // 围巾：贴脖子绕一圈圆润的带子，颜色比大衣亮一档才读得出来
    const scHi = tone.scarfHi || tone.scarf;
    g.fillStyle = scHi; g.beginPath();
    g.moveTo(-13, -193);
    g.quadraticCurveTo(0, -190, 13, -193);
    g.quadraticCurveTo(17, -184, 13, -179);
    g.quadraticCurveTo(0, -175, -13, -179);
    g.quadraticCurveTo(-17, -184, -13, -193);
    g.closePath(); g.fill();
    // 下沿压暗、下巴底下落一道接触影
    g.globalAlpha = 0.42; line(-11, -178.5, 11, -178.5, tone.scarf, 3); g.globalAlpha = 1;
    g.globalAlpha = 0.22; ell(0, -192, 11, 3.5, '#1b2230'); g.globalAlpha = 1;
    // 打结 + 垂下来的一小角（短，别拖成领带）
    ell(11, -179, 5.5, 5, scHi);
    g.globalAlpha = 0.30; ell(11, -177, 4, 2, tone.scarf); g.globalAlpha = 1;
    poly([[10, -176], [17, -173], [15, -159], [8, -162]], scHi);
    g.globalAlpha = 0.34; line(13, -174, 11, -161, tone.scarf, 2); g.globalAlpha = 1;

    // 后发 / 脸 / 耳
    ell(0, -216, 19, 21, tone.hair);
    ell(0, -214, 17, 18, tone.skin);
    ell(-17, -214, 4, 6, tone.skin);
    ell(17, -214, 4, 6, tone.skin);

    // 发型
    g.fillStyle = tone.hair;
    g.beginPath();
    g.ellipse(0, -218, 18, 13, 0, Math.PI, Math.PI * 2);
    g.fill();
    if (variant === 1){
      px(-18, -220, 4, 18, tone.hair);
      px(14, -220, 4, 18, tone.hair);
      g.strokeStyle = tone.accent; g.lineWidth = 4;
      g.beginPath(); g.ellipse(0, -214, 22, 22, 0, Math.PI * 1.02, Math.PI * 1.98); g.stroke();
      ell(-19, -213, 5, 9, tone.accent);
      ell(19, -213, 5, 9, tone.accent);
    } else if (variant === 2){
      g.globalAlpha = 0.25; px(-16, -222, 32, 3, '#9aa0a8'); g.globalAlpha = 1;
    }

    // 脸
    g.globalAlpha = 0.9;
    px(-9, -217, 4, 2, '#2a2228');
    px(5, -217, 4, 2, '#2a2228');
    g.globalAlpha = 1;
    g.globalAlpha = 0.6;
    px(-10, -219, 6, 1, tone.hair); px(4, -219, 6, 1, tone.hair);
    g.globalAlpha = 1;
    px(-1, -211, 2, 4, tone.skin);
    px(-5, -206, 9, 2, '#9a6a60');
    if (variant === 2){
      rrect(-10, -212, 21, 11, 3, '#e8edf0');
      g.globalAlpha = 0.3; px(-9, -209, 19, 1, '#aab6c0'); g.globalAlpha = 1;
    }

    // 抓吊环的手臂（肘往外拐，但别拐成一截折线）
    const [elx, ely] = ik2(28, -174, hlx, hly + 8, 62, 68, 1);
    line(28, -174, elx, ely, tone.coatLo, 17);
    line(elx, ely, hlx, hly + 8, tone.coat, 14);
    g.globalAlpha = 0.3;
    line(28, -178, elx, ely - 2, tone.coatHi, 3);
    line(elx, ely - 2, hlx, hly + 6, tone.coatHi, 2);
    g.globalAlpha = 1;
    cuffAt(hlx, hly + 14, elx, ely, tone.coatLo);
    // 手掌攥着吊环下缘，四根手指绕上去
    for (let i = 0; i < 4; i++){
      const fx = hlx - 5.5 + i * 3.7;
      px(fx, hly + 2 + ((i === 0 || i === 3) ? 2 : 0), 3, 7, tone.skin);
    }
    ell(hlx, hly + 9, 7.5, 6.5, tone.skin);
    g.globalAlpha = 0.35;
    line(hlx - 5, hly + 11, hlx + 5, hly + 11, tone.skinLo, 1.5);
    g.globalAlpha = 1;

    // 另一只手 + 手机
    line(-28, -174, -38, -136, tone.coatLo, 16);
    line(-38, -136, -30, -110, tone.coat, 13);
    g.globalAlpha = 0.3;
    line(-28, -178, -38, -138, tone.coatHi, 3);
    line(-38, -138, -30, -112, tone.coatHi, 2);
    g.globalAlpha = 1;
    cuffAt(-30, -110, -38, -136, tone.coatLo);
    if (variant !== 2){
      rrect(-37, -116, 14, 23, 2, '#121820');
      px(-35, -114, 10, 16, '#8fbfe0');
      g.globalAlpha = 0.25; px(-34, -112, 8, 1, '#dfeef9'); g.globalAlpha = 1;
    } else {
      rrect(-38, -120, 20, 17, 2, '#c9b48c');
      px(-34, -116, 12, 9, '#806a4a');
    }
    ell(-30, -108, 7, 6, tone.skin);
    g.globalAlpha = 0.08; ell(-31, -104, 14, 9, '#8fd0ff'); g.globalAlpha = 1;

    g.restore();
  }

  /** 站着的乘客（贴图版）：脚底影子照样画，身体换成表里的第 frame 格 */
  function crowdStander(x, footY, h, lean, frame){
    if (!CROWD.ready) return false;
    const s = h / 234;                       // 表里站姿身高就是 234
    const bx = x + lean;
    g.globalAlpha = 0.35;
    ell(bx, footY + 2, 34 * s, 6 * s, '#03050a');
    g.globalAlpha = 1;
    crowdFrame(frame, bx, footY, s, 0);
    return true;
  }

  /* ---------- 打击反馈 ---------- */
  function effectPos(kind){
    if (kind === 'pat')    return { x: HEAD.x, y: HEAD.y - 6 };
    if (kind === 'steady') return { x: BAG.x + BAG.w + 21, y: 453 };
    // 撑住的圈画在包上、偏向要撑的那一侧
    if (kind === 'swayL')  return { x: BAG.x + BAG.w / 2 + 27, y: BAG.y + 6 };
    if (kind === 'swayR')  return { x: BAG.x + BAG.w / 2 - 27, y: BAG.y + 6 };
    return { x: SPAN_POSE.x, y: SPAN_POSE.y - 6 };
  }

  function drawEffects(beat){
    for (const e of effects){
      const age = beat - e.born;
      if (age < 0 || age > 0.5) continue;
      const k = age / 0.5;
      if (e.kind === 'miss'){
        g.globalAlpha = 1 - k;
        px(e.x - 12, e.y - 3, 27, 6, COL.bad);
        px(e.x - 3, e.y - 12, 6, 27, COL.bad);
        g.globalAlpha = 1;
      } else {
        g.globalAlpha = 0.55 * (1 - k);
        g.strokeStyle = COL.ok; g.lineWidth = 3;
        g.beginPath();
        g.ellipse(e.x, e.y, 12 + k * 42, 6 + k * 18, 0, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 0.20 * (1 - k);
        g.strokeStyle = COL.ok; g.lineWidth = 8;
        g.beginPath();
        g.ellipse(e.x, e.y, 12 + k * 42, 6 + k * 18, 0, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      }
    }
  }

  function drawFlash(now){
    if (!flashColor) return;
    const a = clamp((flashUntil - now) / 0.2, 0, 1) * 0.12;
    g.globalAlpha = a;
    g.fillStyle = flashColor;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }

  /* ---------- 暗角 ---------- */
  const VIGN = document.createElement('canvas');
  VIGN.width = W; VIGN.height = H;
  (function(){
    const v = VIGN.getContext('2d');
    const rd = v.createRadialGradient(480, 250, 150, 480, 280, 620);
    rd.addColorStop(0, 'rgba(3,5,9,0)');
    rd.addColorStop(0.60, 'rgba(3,5,9,.10)');
    rd.addColorStop(1, 'rgba(2,4,8,.52)');
    v.fillStyle = rd; v.fillRect(0, 0, W, H);
    const td = v.createLinearGradient(0, 0, 0, 110);
    td.addColorStop(0, 'rgba(1,2,5,.28)');
    td.addColorStop(1, 'rgba(1,2,5,0)');
    v.fillStyle = td; v.fillRect(0, 0, W, 110);
  })();

  /* ============================================================
     整帧
     ============================================================ */
  function drawScene(beat, now){
    if (!shellReady || (!shellCrowd && CROWD.ready)) buildShell();

    const sec = CHART_TRAIN.sectionAtBeat(beat);
    const sway = carSway(beat);
    const leanX = Math.round(swayLeanAt(beat) * 12);

    g.setTransform(1, 0, 0, 1, 0, 0);
    px(0, 0, W, H, T.void);

    g.save();
    g.translate(sway.x + leanX, sway.y);

    // 先画窗外的城市，再从抠了窗洞的车厢上盖过去
    drawNightBand(beat, sec, 'L');
    drawNightBand(beat, sec, 'R');
    g.drawImage(SHELL, -PAD, -PAD);

    const rings = drawStraps(beat, sway.x + leanX * 0.7);
    const leanL = Math.round((rings[1] - 288) * 0.5);
    const leanR = Math.round((rings[2] - 672) * 0.5);
    // 有贴图就贴图（左：看手机，右：口罩耳机），没有就退回代码画
    if (!crowdStander(288, 504, 234, leanL, 1)) stander(288, 504, 234, PT.b, rings[1], 204, leanL, 0);
    if (!crowdStander(672, 504, 240, leanR, 2)) stander(672, 504, 240, PT.a, rings[2], 204, leanR, 1);

    drawConductor(beat);
    drawProtagonist(beat);
    drawEffects(beat);

    g.restore();

    // 车厢里的一团暖光：把视线压在中间，两侧沉下去
    g.globalCompositeOperation = 'lighter';
    const warm = g.createRadialGradient(480, 300, 40, 480, 330, 430);
    warm.addColorStop(0, 'rgba(255,196,124,.10)');
    warm.addColorStop(0.5, 'rgba(255,176,102,.045)');
    warm.addColorStop(1, 'rgba(255,164,88,0)');
    g.fillStyle = warm;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';

    if (sec && sec.name === 'tunnel'){
      g.globalAlpha = 0.20;
      px(0, 0, W, H, '#04060a');
      g.globalAlpha = 1;
    }

    g.drawImage(VIGN, 0, 0);
    if (window.NEKO_FILM) NEKO_FILM(g);
    drawFlash(now);
  }

  /* ============================================================
     音频
     ============================================================ */

  const ROOTS = [110.00, 98.00, 87.31, 82.41];    // Am · G · F · E

  function schedule(){
    if (!Snd.isReady() || NO_AUDIO) return;
    const horizon = Snd.now() + 0.20;
    while (startAudioT + (nextStep * 0.5) * BEAT < horizon){
      const beat = nextStep * 0.5;
      scheduleBeat(beat, startAudioT + beat * BEAT);
      nextStep++;
    }
  }

  function scheduleBeat(beat, at){
    const bar   = Math.floor(beat / 4);
    const inBar = beat - bar * 4;
    const onBeat = Number.isInteger(beat);
    const sec   = CHART_TRAIN.sectionAtBeat(beat);

    /* ---- 提示音：动作拍的前一拍 ---- */
    const cue = CHART_TRAIN.cueMap.get(beat);
    let cueBeat = false;
    if (cue){
      cueBeat = true;
      switch (cue.cueKind){
        case 'meow':     Snd.meow(at, 'tap'); break;
        case 'struggle': Snd.meow(at, 'struggle'); break;
        case 'jolt':     Snd.jolt(at, 1); break;
        case 'swayL':    Snd.swayL(at, 1); break;
        case 'swayR':    Snd.swayR(at, 1); break;
        case 'punch':    Snd.punch(at, 1); break;
        case 'door':     Snd.latch(at, 1); break;
        case 'roll':     Snd.rustle(at, 1); break;
        case 'rock':     Snd.clack(at, 1); break;
      }
    }

    /* ---- 隧道：底鼓和轨道全部抽掉，只剩一条低音 ---- */
    if (sec.name === 'tunnel'){
      if (onBeat && inBar === 0) Snd.drone(at, 55, BEAT * 4, 0.05);
      return;
    }

    /* ---- 机身：轨道接缝铺底；提示音那一拍让开 ---- */
    if (onBeat && !cueBeat){
      Snd.rail(at, inBar === 0 ? 1 : (inBar === 2 ? 0.8 : 0.6));
      if (inBar === 0 || inBar === 2){
        Snd.kick(at, inBar === 0 ? 0.30 : 0.20);
      }
    }

    if (onBeat && inBar === 0){
      Snd.bass(at, ROOTS[bar % 4], BEAT * 2.5, sec.name === 'intro' ? 0.10 : 0.16);
    }

    if (!cueBeat && sec.name !== 'intro' && onBeat === false && (inBar === 1.5 || inBar === 3.5)){
      Snd.pluck(at, ROOTS[(bar + 1) % 4] * 2, 0.05);
    }

    if (!cueBeat && sec.name === 'conductor' && onBeat && inBar === 1){
      Snd.tick(at, 0.8);
    }
  }

  /* ============================================================
     时钟 / 输入 / 判定
     ============================================================ */

  function songBeat(){
    if (!NO_AUDIO && Snd.isReady()) return (Snd.now() - startAudioT) / BEAT;
    return (nowSec() - startPerfT) / BEAT;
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
    if (keyDown) return;
    keyDown = true;
    const beat = songBeat();
    if (beat < -0.25) return;

    const n = nearest(beat, ['pat', 'steady', 'down']);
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
      const d = BY_BEAT.get(n.t.pairBeat);
      if (d && d.hit) hit(n.t, n.d);
    } else {
      const sp = activeSpan(beat);
      if (sp && sp.downT.hit && !sp.upT.hit) earlyReleases++;
    }
  }

  /** A / D：车往哪边压，就往反侧撑。D 撑右边（swayL），A 撑左边（swayR）。 */
  function onSwayKey(code){
    if (state !== 'play') return;
    const beat = songBeat();
    if (beat < -0.25) return;

    const want = code === 'KeyD' ? 'swayL' : 'swayR';
    const n = nearest(beat, [want]);
    if (n){ hit(n.t, n.d); return; }

    // 按反了：那一拍直接算没撑住，不再叠一次空按
    const wrong = nearest(beat, [want === 'swayL' ? 'swayR' : 'swayL']);
    if (wrong){ miss(wrong.t); return; }

    whiff();
  }

  function hit(t, d){
    JUDGE.judge(d || 0);
    t.hit = true;
    hits++;
    combo++;
    bestCombo = Math.max(bestCombo, combo);
    lastHitKind = t.kind;
    lastHitAt = nowSec();

    /* 撑住的手落在包的一侧：D 撑右边声像偏右，A 撑左边偏左。
       这样按完的那一声本身就告诉你「按对的那只手是哪边」。 */
    if (!NO_AUDIO) Snd.press(Snd.now(), t.kind === 'up' ? 0.7 : 0.9,
        t.kind === 'swayL' ? 0.5 : (t.kind === 'swayR' ? -0.5 : 0));

    if (t.kind === 'pat'){
      tapsHit++;
      effects.push({ ...effectPos('pat'), born: songBeat(), kind: 'hit' });
    } else if (t.kind === 'steady'){
      effects.push({ ...effectPos('steady'), born: songBeat(), kind: 'hit' });
    } else if (t.kind === 'swayL' || t.kind === 'swayR'){
      swaysHit++;
      effects.push({ ...effectPos(t.kind), born: songBeat(), kind: 'hit' });
    } else if (t.kind === 'up'){
      holdsHit++;
      effects.push({ ...effectPos('up'), born: songBeat(), kind: 'hit' });
    }
  }

  function whiff(){
    combo = 0;
    whiffs++;
    JUDGE.countExtra();
    const beat = songBeat();
    const e = effectPos('pat');
    effects.push({ x: e.x, y: e.y, born: beat, kind: 'miss' });
    if (!NO_AUDIO) Snd.swish(Snd.now());
    flash('bad', 0.10);
  }

  function miss(t){
    t.done = true;
    missed++;
    JUDGE.countMiss();
    combo = 0;
    const pos = effectPos(t.kind);
    effects.push({ x: pos.x, y: pos.y, born: songBeat(), kind: 'miss' });
    flash('bad', 0.16);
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
    tapsHit = holdsHit = swaysHit = earlyReleases = 0;
    skipped = 0;
    JUDGE.reset();
    keyDown = false;
    lastHitKind = ''; lastHitAt = -9;
    effects = [];
    flashColor = null; flashUntil = 0;

    const seekBeat = SEEK_BAR * 4;
    for (const t of TARGETS){
      if (t.beat < seekBeat){ t.hit = true; t.done = true; skipped++; }
    }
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
    startPerfT  = nowSec() + lead - seekBeat * BEAT;
    nextStep    = Math.floor(seekBeat * 2);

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

  const BEST_KEY = 'neko.best.train';
  const HARD_NOTE = '困难谱是另一张：按住更长，猫会在你手底下叫——那一声不能松；左右压的车晃也更多（12 次），还有半拍落点和一段全黑的隧道。';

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
    } catch (_){}
  }

  function showResult(){
    const s = result();
    saveBest(s.rank);
    overlay.innerHTML = `
      <h1 class="rank rank-${s.rank}">${s.rank}</h1>
      <p class="sub">终点站到了 · 猫还在包里</p>
      <div class="stats">
        ${JUDGE.statsHTML(s)}
        <div><span>拍到</span><b>${tapsHit} 下</b></div>
        <div><span>撑住</span><b>${swaysHit} 次</b></div>
        <div><span>按完</span><b>${holdsHit} 次</b></div>
        <div><span>松早了</span><b>${earlyReleases} 次</b></div>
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
     每帧 / HUD
     ============================================================ */

  function update(beat){
    for (const t of TARGETS){
      if (t.hit || t.done) continue;
      if (beat > t.beat + HIT_SEC() / BEAT) miss(t);
    }
    effects = effects.filter(e => beat - e.born < 0.6);
    updateHUD(beat);
  }

  /** 方向晃的提示拍（动作前一拍）上，闪一下要按的键 */
  function swayHintAt(beat){
    for (const t of TARGETS){
      if (t.kind !== 'swayL' && t.kind !== 'swayR') continue;
      if (t.hit || t.done) continue;
      if (beat >= t.beat - 1 && beat < t.beat) return t;
    }
    return null;
  }

  /* ---------- 教学卡（只在「教学」难度出现） ----------
     提示音（ニャ / ガタン / ズドン / ザザッ / ピッ / カタッ）永远早一拍，
     卡片写清下一拍按什么键；正式难度整张卡不出现。 */
  const COACH_TAG = {
    meow: 'ニャ · 猫叫',
    jolt: 'ガタン · 硬晃',
    swayL: 'ズドン · 车身往左压',
    swayR: 'ザザッ · 车身往右压',
    punch: 'ピッ · 乘务员查票',
    door: 'カタッ · 他走开了',
    roll: 'フーッ · 猫翻了个身',
    rock: 'カタ · 轻晃',
    struggle: '包里在动 · 反叫',
  };
  const COACH_ACT = {
    pat: '下一拍 · 拍一下包',
    steady: '下一拍 · 扶住包',
    swayL: '下一拍 · 按 D 撑住',
    swayR: '下一拍 · 按 A 撑住',
    down: '下一拍 · 按住包盖',
    up: '下一拍 · 松手',
  };
  const COACH_HINT = {
    pat: '空格，按一下',
    steady: '空格，扶一下（包往边上滑）',
    swayL: 'D 键，包往右荡',
    swayR: 'A 键，包往左荡',
    down: '按住空格，听到「カタッ」再松',
    up: '放开空格',
  };
  const COACH_STYLE = {
    pat: 'tap', steady: 'tap', swayL: 'tap', swayR: 'tap',
    down: 'hold', up: 'release',
  };
  const COACH_FLASH = {
    pat: '拍！', steady: '扶住！', swayL: '撑住！', swayR: '撑住！',
    down: '按住！', up: '松手！',
  };
  const FAKE_ACT = {
    roll: '假动作 · 别动', rock: '假动作 · 别动', struggle: '别松手',
  };
  const FAKE_HINT = {
    roll: '猫只是翻了个身', rock: '包没有滑，手也别动', struggle: '猫的反叫：一松就错',
  };

  function updateCoach(beat){
    if (!window.COACH || !COACH.isOn()){
      if (window.COACH) COACH.hide();
      return;
    }

    const cues = CHART_TRAIN.cues;
    const active = activeSpan(beat);

    /* 假动作（翻身的假喵 / 轻晃 / 长按里猫反叫）：当场只说「别动」 */
    for (const c of cues){
      if (c.fake && beat >= c.at && beat < c.at + 0.4){
        const kind = c.cueKind;
        COACH.show(kind === 'struggle' ? 'hold' : 'fake',
          COACH_TAG[kind], FAKE_ACT[kind], FAKE_HINT[kind], 0);
        return;
      }
    }

    /* 动作拍刚过：打中了才短促确认 */
    for (const c of cues){
      if (c.fake || beat < c.at || beat >= c.at + 0.3) continue;
      const t = BY_BEAT.get(c.at);
      if (t && t.hit){
        COACH.show(COACH_STYLE[c.actionKind], COACH_TAG[c.cueKind],
          COACH_FLASH[c.actionKind], '', 0);
      } else {
        COACH.hide();
      }
      return;
    }

    /* 提示音这一拍：条走完就是动作 */
    let c = null;
    for (const q of cues){
      if (q.fake) continue;
      if (q.cue <= beat) c = q;
      else break;
    }
    if (c && beat < c.at){
      COACH.show(COACH_STYLE[c.actionKind], COACH_TAG[c.cueKind],
        COACH_ACT[c.actionKind], COACH_HINT[c.actionKind],
        (beat - c.cue) / Math.max(0.001, c.at - c.cue));
      return;
    }

    /* 长按中：别松 */
    if (active && active.downT && active.downT.hit && !active.upT.hit){
      COACH.show('hold', '按住中', '别松开',
        '听到「カタッ」再松 · 还有 ' + Math.max(0, active.to - beat).toFixed(1) + ' 拍',
        (beat - active.from) / Math.max(0.001, active.to - active.from));
      return;
    }

    /* 前奏 */
    if (!c && cues.length && beat < cues[0].cue){
      COACH.show('', '前奏', '先听猫叫与车晃',
        'ニャ=拍包 · ガタン=扶包 · ズドン/ザザッ=按 D/A', 0);
      return;
    }

    COACH.hide();
  }

  function updateHUD(beat){
    const sec = CHART_TRAIN.sectionAtBeat(beat);
    secEl.textContent = sec.label || '';
    secEl.classList.toggle('danger', !!activeSpan(beat));

    comboEl.textContent = combo > 1 ? combo : '';
    updateCoach(beat);

    const sp = activeSpan(beat);
    const hint = swayHintAt(beat);
    if (sp && sp.downT.hit && !sp.upT.hit){
      const left = sp.to - beat;
      messEl.textContent = left <= 1 ? '要松手了' : '按住';
    } else if (sp && !sp.downT.hit){
      messEl.textContent = '';
    } else if (hint){
      messEl.textContent = hint.kind === 'swayL' ? '按 D' : '按 A';
    } else {
      messEl.textContent = tapsHit ? '拍到 ' + tapsHit : '';
    }

    barEl.style.width = clamp(beat / TOTAL, 0, 1) * 100 + '%';
    beatEl.textContent = '';
    beatEl.dataset.beat = Math.floor(((beat % 4) + 4) % 4);

    if (DEBUG){
      const n = (() => { for (const t of TARGETS) if (!t.hit && !t.done && t.beat >= beat - 0.001) return t; return null; })();
      secEl.textContent = 'b ' + beat.toFixed(2) + (n ? ' · ' + n.kind + '@' + n.beat : ' · -') + ' · 空 ' + whiffs;
      secEl.classList.remove('danger');
    }
  }

  /* ============================================================
     主循环
     ============================================================ */

  let lastT = nowSec();
  let pressedOnce = false;
  let botReleaseBeat = -1;

  function bot(beat){
    for (const t of TARGETS){
      if (t.hit || t.done) continue;
      if (t.kind === 'swayL' || t.kind === 'swayR'){
        if (beat >= t.beat - 0.02) onSwayKey(t.kind === 'swayL' ? 'KeyD' : 'KeyA');
        continue;
      }
      if (t.kind === 'up'){
        if (keyDown && beat >= t.beat - 0.02){
          const d = BY_BEAT.get(t.pairBeat);
          if (d && d.hit) { onUp(); return; }
        }
      } else if (!keyDown && beat >= t.beat - 0.02){
        onDown();
        botReleaseBeat = t.kind === 'down' ? 1e9 : beat + 0.12;
        return;
      }
    }
    if (keyDown && !activeSpan(beat) && beat > botReleaseBeat) onUp();
  }

  function loop(ts){
    requestAnimationFrame(loop);
    const now = ts / 1000;
    lastT = now;

    if (FREEZE != null){
      if (state !== 'play') start();
      if (state === 'play'){
        updateHUD(FREEZE);
        drawScene(FREEZE, now);
      }
      return;
    }

    if (state === 'play'){
      const beat = songBeat();

      if (PRESS_AT != null && !pressedOnce && beat >= PRESS_AT){
        pressedOnce = true;
        onDown();
      }

      schedule();
      if (BOT) bot(beat);
      update(beat);
      if (beat >= TOTAL) finish();
      drawScene(beat, now);
    } else if (state === 'menu'){
      drawScene(0, now);
    } else {
      drawScene(Math.max(0, songBeat()), now);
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

  /* 空格 = 包（拍 / 扶 / 按住）；A / D = 左右撑住。
     两套键不再共用 keyDown：不然按一下 D 再松手，会把查票的长按判成提前松。 */
  const SWAY_KEYS = ['KeyA', 'KeyD'];

  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (CALIB.active()) return;

    if (e.code === 'Space'){
      e.preventDefault();
      if (state === 'play') onDown();
      else if (state === 'menu') start();
      return;
    }
    if (SWAY_KEYS.includes(e.code)){
      e.preventDefault();
      if (state === 'play') onSwayKey(e.code);
    }
  });

  addEventListener('keyup', e => {
    if (CALIB.active()) return;
    if (e.code === 'Space'){
      e.preventDefault();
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
      lastT = nowSec();
    },
    onRetry: () => start(),
  });

  document.getElementById('btn').onclick = start;
  document.getElementById('cal').onclick = () => CALIB.open();
  document.getElementById('cal').textContent = CALIB.label();
  DIFF.mount(document.getElementById('diffslot'), BEST_KEY, HARD_NOTE);

  buildLane();
  drawScene(0, nowSec());
  updateHUD(0);

  if (AUTO || FREEZE != null){
    setTimeout(() => { if (state === 'menu') start(); }, 60);
  }

  /* 无头验收：整张谱跑完，按住也按谱配对，结果写进标题 */
  if (QP.get('selftest') === '1'){
    const step = 0.02;
    for (let b = 0; b <= TOTAL + 0.5; b += step){
      for (const t of TARGETS){
        if (t.hit || t.done || b < t.beat - 0.02) continue;
        if (t.kind === 'up'){
          const d = BY_BEAT.get(t.pairBeat);
          if (d && d.hit) hit(t, 0);
        } else {
          hit(t, 0);
        }
      }
      for (const t of TARGETS){
        if (!t.hit && !t.done && b > t.beat + HIT_SEC() / BEAT) miss(t);
      }
    }
    const s = result();
    document.title = 'SELFTEST hits=' + s.hits + ' missed=' + s.miss +
      ' taps=' + tapsHit + ' holds=' + holdsHit + ' sways=' + swaysHit +
      ' combo=' + bestCombo + ' acc=' + Math.round(s.acc * 100) +
      ' rank=' + s.rank + ' targets=' + s.total +
      ' perfect=' + s.perfect + ' early=' + s.early + ' late=' + s.late +
      ' extra=' + s.extra;
  } else {
    requestAnimationFrame(loop);
  }
})();
