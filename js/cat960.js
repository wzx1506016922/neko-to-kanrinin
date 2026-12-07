/* ============================================================
   Ａ′ 猫的代码占位骨架 —— 960 版通用

   从 roam.html 里抽出来，让关卡页和实验页共用同一套姿势。
   坐标沿用 320 关的猫：本地 160×130 缓冲，脚底 y=146，面朝右。
   1px 外描边是白床单上不糊的硬要求，见 art/SPRITE-SPEC.md。

   画布是 960×540 屏幕空间：调用方把世界坐标换成屏幕坐标再传进来。
   猫的屏幕高固定 74px（0.945× 本地 78px），不跟镜头缩放。
   ============================================================ */
const CAT960 = (() => {
'use strict';

const MICRO = location.search.indexOf('micro=0') < 0;
const CAT_OX = 80, CAT_OY = 30;
const CAT_FLOOR = 133;        // 本地参考落地线
const CAT_FOOT  = 146;        // 腿底（真正的脚底）

/* ---------- 正式精灵表（可选） ----------
   有 art/cat-sheet.png 时直接画 25 帧；没有就继续用下面的代码骨架。
   格 136×88，锚点 = 脚底中心 (68,80)，5×5；帧序见 art/ART-BRIEF.md。 */
const SHEET_W = 136, SHEET_H = 88, SHEET_COLS = 5;
const SHEET_AX = 68, SHEET_AY = 80;
let sheet = null;

function setSheet(img){
  sheet = (img && img.width) ? img : null;
}

function clamp01(v){ return Math.max(0, Math.min(1, v)); }

function sheetFrame(pose){
  if (pose.mode === 'move'){
    if (pose.gait === 'walk'){
      const p = pose.phase || 0;
      const q = ((p % 1) + 1) % 1;
      return Math.min(3, Math.floor(q * 4));
    }
    const u = clamp01(pose.phase || 0);
    if (u < 0.12) return 6;          // 起跳蓄力
    if (u > 0.88) return 7;          // 落地
    return u < 0.55 ? 4 : 5;         // 腾空两帧
  }
  if (pose.mode === 'idle') return 8;
  if (pose.mode === 'hide') return 24;
  const ph = clamp01(pose.phase || 0);
  if (pose.mode === 'signal'){
    if (pose.sig === 'tap')   return 9  + Math.min(2, Math.floor(ph * 3));
    if (pose.sig === 'third') return 12 + Math.min(1, Math.floor(ph * 2));
    return 14 + Math.min(2, Math.floor(ph * 3));       // four
  }
  if (pose.mode === 'action'){
    if (pose.sig === 'tap')   return 17 + Math.min(1, Math.floor(ph * 2));
    if (pose.sig === 'third') return 19 + Math.min(1, Math.floor(ph * 2));
    return 21 + Math.min(2, Math.floor(ph * 3));       // four
  }
  return 8;
}

function drawSheetSprite(ctx, cx, groundY, air, pose, dir, t){
  const f = sheetFrame(pose);
  const sx = (f % SHEET_COLS) * SHEET_W;
  const sy = Math.floor(f / SHEET_COLS) * SHEET_H;
  /* 精灵表的待机只有一格。代码版待机有尾巴/呼吸的小起伏，换图后丢了，
     这里补 1px 呼吸；走、跳、动作帧自己带起伏，不再叠。?micro=0 可对比。 */
  const breathe = (MICRO && pose.mode === 'idle')
    ? Math.round(Math.sin((t || 0) * 2.2) * 0.9) : 0;
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(groundY - air + breathe));
  if (dir < 0) ctx.scale(-1, 1);
  ctx.drawImage(sheet, sx, sy, SHEET_W, SHEET_H,
    -SHEET_AX, -SHEET_AY, SHEET_W, SHEET_H);
  ctx.restore();
}

const COL = {
  cat:'#e3d9c6', catShade:'#c8bda6', catDark:'#b0a58c',
  ear:'#c98b8b', eye:'#20202a', nose:'#d98b8b',
};
const OUTLINE = '#3a2c22';

/* 姿势画在离屏缓冲里；g 会在「剪影」和「正稿」之间切换 */
let g = null;

const catBuf = document.createElement('canvas');
catBuf.width = 160; catBuf.height = 130;
const catCtx = catBuf.getContext('2d');
catCtx.imageSmoothingEnabled = false;

const maskBuf = document.createElement('canvas');
maskBuf.width = 160; maskBuf.height = 130;
const maskCtx = maskBuf.getContext('2d');
maskCtx.imageSmoothingEnabled = false;

/* ---------- 像素工具 ---------- */
function px(x, y, w, h, col){
  g.fillStyle = col;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function ellipseFill(cx, cy, rx, ry, col, step){
  step = step || 2;
  g.fillStyle = col;
  const x0 = Math.round(cx), y0 = Math.round(cy);
  for (let y = -ry; y < ry; y += step){
    const yy = y + step / 2;
    const half = rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry)));
    g.fillRect(Math.round(x0 - half), y0 + Math.round(y), Math.round(half * 2), step);
  }
}
/* 粗像素斜线：给腾空时的伸展腿用 */
function segPx(x0, y0, x1, y1, w, col){
  g.fillStyle = col;
  const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2));
  const h = Math.floor(w / 2);
  for (let i = 0; i <= n; i++){
    const x = Math.round(x0 + (x1 - x0) * i / n) - h;
    const y = Math.round(y0 + (y1 - y0) * i / n) - h;
    g.fillRect(x, y, w, w);
  }
}

/* ---------- 头 ---------- */
function drawEar(cx, baseY, w, h, tilt){
  const rows = Math.max(3, Math.round(h / 2));
  for (let i = 0; i < rows; i++){
    const p = 1 - i / rows;
    const rw = Math.max(2, Math.round(w * p));
    const x = cx - rw / 2 + (tilt || 0) * (i / rows) * 3;
    px(x, baseY - h + i * 2, rw, 2, COL.cat);
  }
  for (let i = 2; i < rows - 1; i++){
    const p = 1 - i / rows;
    const rw = Math.max(1, Math.round(w * p * 0.4));
    const x = cx - rw / 2 + (tilt || 0) * (i / rows) * 3;
    px(x, baseY - h + i * 2, rw, 2, COL.ear);
  }
}

function drawHead(hx, hy, eyeShift, earBack, mouthOpen){
  drawEar(hx - 9 - earBack * 3, hy - 10, 13, 14, -earBack * 1.4);
  drawEar(hx + 7 + earBack * 1, hy - 10, 13, 14, earBack * 0.6);

  ellipseFill(hx, hy, 18, 16, COL.cat);
  ellipseFill(hx, hy + 9, 15, 6, COL.catShade);

  px(hx - 4 + eyeShift, hy - 5, 3, 5, COL.eye);
  px(hx + 6 + eyeShift, hy - 5, 3, 5, COL.eye);
  px(hx - 3 + eyeShift, hy - 5, 1, 1, '#ffffff');
  px(hx + 7 + eyeShift, hy - 5, 1, 1, '#ffffff');

  px(hx + 14, hy + 2, 3, 2, COL.nose);
  px(hx + 15, hy + 4, 1, 3, COL.catDark);

  px(hx + 16, hy + 1, 9, 1, COL.catDark);
  px(hx + 16, hy + 5, 9, 1, COL.catDark);

  if (mouthOpen) px(hx + 13, hy + 7, 5, 2, '#d98b8b');
}

/* ---------- 坐姿 / 信号 / 动作 ---------- */
function drawCatBody(t, pose){
  if (pose.mode === 'move'){
    drawCatMoving(t, pose);
    return;
  }

  const breathe = Math.sin(t * 2.2) * 1;

  let hipDx = 0, dy = breathe, headDx = 0, headDy = 0;
  let tailAmp = 1, earBack = 0, eyeShift = 0;
  let lift = 0, pawUp = 0;
  let leg1x = 167, leg2x = 175, legTuck = 0;

  const sig = pose.sig, ph = pose.phase;

  if (pose.mode === 'signal'){
    if (sig === 'tap'){
      // 不旋转：旋转会让像素头出现抗锯齿杂点，位移 + 耳朵 + 眼神已经够读
      const k = 1 - Math.pow(1 - Math.min(1, ph * 1.85), 3);
      headDx = 11 * k; headDy = -4 * k;
      earBack = k; eyeShift = 4 * k; tailAmp = 1.8;
    } else if (sig === 'four'){
      hipDx = Math.sin(ph * Math.PI * 8) * 10;
      tailAmp = 2.8;
    } else if (sig === 'third'){
      // 忍两拍：压低身体盯住门，不是起跳。
      const k = Math.min(1, ph / 0.30);
      dy += 3 * k;
      headDy = 10 * k;
      headDx = 3 * k;
      earBack = 1.4 * k;
      eyeShift = 3 * k;
      tailAmp = 0.25;
    }
  } else if (pose.mode === 'action'){
    if (sig === 'tap'){
      const k = Math.abs(Math.sin(ph * Math.PI * 3));
      headDy = 10 + k * 6; headDx = 4; eyeShift = 2;
      tailAmp = 1.4;
    } else if (sig === 'four'){
      hipDx = Math.sin(ph * Math.PI * 8) * 14;
      tailAmp = 3.2;
    } else if (sig === 'third'){
      lift = Math.min(1, ph * 4) * 9;
      pawUp = Math.min(1, ph * 4);
      tailAmp = 2.4;
    }
  } else if (pose.mode === 'hide'){
    dy += 7; earBack = 1; tailAmp = 0.2; headDy = 6; headDx = -2;
  }

  const F = CAT_FLOOR - lift;

  /* 尾巴 */
  for (let i = 0; i <= 24; i++){
    const p = i / 24;
    const sway = Math.sin(t * 2.6 + p * 2.0) * 1.6 * tailAmp * p;
    const tx = 124 - Math.sin(p * Math.PI * 0.85) * 32 + sway + hipDx * 0.4;
    const ty = F - 10 - p * 36 + dy * 0.5;
    px(tx - 2, ty - 2, 5, 5, (i > 18 ? COL.catDark : COL.catShade));
  }

  /* 臀部 */
  ellipseFill(132 + hipDx, 124 + dy - lift, 29, 23, COL.cat);
  ellipseFill(132 + hipDx, 130 + dy - lift, 26, 15, COL.catShade);

  /* 上身 */
  ellipseFill(160, 112 + dy - lift, 19, 26, COL.cat);

  /* 前腿 */
  if (pawUp <= 0){
    px(leg1x, 130 + dy - lift, 8, 16 - legTuck, COL.catShade);
    px(leg2x, 128 + dy - lift, 8, 18 - legTuck, COL.cat);
    ellipseFill(leg1x + 3, F - 3 + dy, 8, 4, COL.catShade);
    ellipseFill(leg2x + 4, F - 3 + dy, 8, 4, COL.cat);
  } else {
    // 伸向墙的爪子
    for (let i = 0; i < 14; i++){
      px(170 + i * 2.6, 106 + dy - lift - i * 1.9, 5, 4, COL.cat);
    }
    ellipseFill(205, 78 + dy - lift, 5, 5, COL.cat);
    px(175, 126 + dy - lift, 8, 18, COL.catShade);
  }

  /* 头 */
  const hx = 164 + headDx;
  const hy = 82 + dy + headDy - lift;
  drawHead(hx, hy, eyeShift, earBack, pose.mode === 'action' && sig === 'tap');
}

/* ---------------------------------------------------------
   四足姿势：walk / air（含 crouch & land）
   坐标跟坐姿共用：脚底 y=146，面朝右。
   pose.wiggle 0..1：四连时边跑边扭，给「中喵」一个跑动中的读法。
   --------------------------------------------------------- */
function drawCatMoving(t, pose){
  const walk = pose.gait === 'walk';
  const p = pose.phase || 0;

  if (walk){
    const th = p * Math.PI * 2;
    const dy = -Math.round(Math.abs(Math.sin(th)));
    const amp = 4;
    const wig = pose.wiggle || 0;
    const hip = wig ? Math.round(Math.sin(t * 18) * 3 * wig) : 0;

    /* 对角步态：近前 + 远后 同相，远前 + 近后 反相；
       脚往前摆时抬 3px，往后蹬时贴地 */
    const leg = (base, off) => {
      const x = base + Math.round(Math.sin(th + off) * amp);
      const low = 146 - Math.max(0, Math.cos(th + off)) * 3;
      return { x, low };
    };
    const fh = leg(106, 0), nh = leg(118, Math.PI);
    const ff = leg(160, Math.PI), nf = leg(174, 0);

    const drawLeg = (l, col) => {
      px(l.x, 124 + dy, 7, l.low - (124 + dy), col);
      ellipseFill(l.x + 3.5, l.low - 3, 5, 3, col, 1);
    };

    /* 尾巴翘起，尖轻摆；四连时整条尾巴跟着臀甩 */
    for (let i = 0; i <= 18; i++){
      const q = i / 18;
      const sway = Math.sin(t * 2.6 + q * 2.0) * 1.8 * q * (1 + wig);
      const tx = 106 + hip - 22 * Math.sin(q * 1.25) + sway;
      const ty = 110 - q * 36;
      px(tx - 2, ty - 2, 5, 5, i > 14 ? COL.catDark : COL.catShade);
    }

    /* 远侧腿 → 身体 → 近侧腿 */
    drawLeg(fh, COL.catDark);
    drawLeg(ff, COL.catDark);

    ellipseFill(136 + hip * 0.5, 116 + dy, 38, 17, COL.cat);
    ellipseFill(166 + hip * 0.3, 114 + dy, 18, 16, COL.cat);
    ellipseFill(108 + hip, 114 + dy, 17, 15, COL.cat);
    ellipseFill(138 + hip * 0.5, 127 + dy, 30, 7, COL.catShade);

    drawLeg(nh, COL.catShade);
    drawLeg(nf, COL.catShade);

    drawHead(184 - hip * 0.4, 96 + dy, 0, 0, false);
    return;
  }

  if (p < 0.12){
    /* 起跳前：团起来，四肢收在身下，尾巴压低 */
    for (let i = 0; i <= 16; i++){
      const q = i / 16;
      px(104 - q * 16 - 2, 114 + q * 10 - 2, 5, 5,
         i > 12 ? COL.catDark : COL.catShade);
    }
    segPx(120, 120, 115, 140, 6, COL.catDark);
    segPx(160, 118, 165, 138, 6, COL.catDark);
    ellipseFill(114, 141, 5, 3, COL.catDark, 1);
    ellipseFill(166, 139, 5, 3, COL.catDark, 1);
    ellipseFill(136, 118, 34, 13, COL.cat);
    ellipseFill(160, 116, 15, 12, COL.cat);
    ellipseFill(136, 126, 26, 5, COL.catShade);
    segPx(118, 122, 109, 143, 7, COL.catShade);
    segPx(158, 120, 167, 143, 7, COL.catShade);
    ellipseFill(108, 143, 6, 3, COL.catShade, 1);
    ellipseFill(168, 143, 6, 3, COL.catShade, 1);
    drawHead(176, 106, 0, 0.8, false);
    return;
  }

  if (p > 0.88){
    /* 落地：压低、四肢撑开，尾巴向后平甩 */
    for (let i = 0; i <= 18; i++){
      const q = i / 18;
      px(104 - q * 20 - 2, 110 - q * 12 - 2, 5, 5,
         i > 14 ? COL.catDark : COL.catShade);
    }
    segPx(114, 124, 103, 140, 6, COL.catDark);
    segPx(168, 122, 182, 140, 6, COL.catDark);
    ellipseFill(102, 141, 5, 3, COL.catDark, 1);
    ellipseFill(183, 141, 5, 3, COL.catDark, 1);
    ellipseFill(136, 120, 38, 12, COL.cat);
    ellipseFill(166, 118, 16, 13, COL.cat);
    ellipseFill(136, 129, 30, 5, COL.catShade);
    segPx(112, 126, 99, 143, 7, COL.catShade);
    segPx(170, 124, 185, 143, 7, COL.catShade);
    ellipseFill(98, 143, 6, 3, COL.catShade, 1);
    ellipseFill(186, 143, 6, 3, COL.catShade, 1);
    drawHead(184, 104, 2, 0.6, false);
    return;
  }

  /* 腾空：身体拉长，前爪向前伸、后腿向后蹬，尾巴甩在背上方 */
  for (let i = 0; i <= 18; i++){
    const q = i / 18;
    const sway = Math.sin(t * 3.2 + q * 2.0) * 1.2 * q;
    px(104 - q * 20 + sway - 2, 104 - q * 20 - 2, 5, 5,
       i > 14 ? COL.catDark : COL.catShade);
  }
  /* 远侧腿 */
  segPx(112, 116, 94, 126, 6, COL.catDark);
  segPx(172, 112, 194, 122, 6, COL.catDark);
  ellipseFill(93, 125, 5, 3, COL.catDark, 1);
  ellipseFill(195, 121, 5, 3, COL.catDark, 1);
  /* 身体 */
  ellipseFill(136, 108, 42, 14, COL.cat);
  ellipseFill(170, 106, 16, 14, COL.cat);
  ellipseFill(136, 118, 32, 5, COL.catShade);
  /* 近侧腿 */
  segPx(112, 120, 94, 132, 7, COL.catShade);
  segPx(172, 116, 194, 128, 7, COL.catShade);
  ellipseFill(93, 131, 6, 3, COL.catShade, 1);
  ellipseFill(195, 127, 6, 3, COL.catShade, 1);
  drawHead(186, 90, 2, 1.2, false);
}

/* 1) 全深色剪影 → 2) 四向错 1px → 3) 正常猫盖上去 = 1px 外描边 */
function renderBody(t, pose, ctx){
  maskCtx.clearRect(0, 0, maskBuf.width, maskBuf.height);
  maskCtx.save();
  maskCtx.translate(-CAT_OX, -CAT_OY);

  const old = { cat: COL.cat, catShade: COL.catShade, catDark: COL.catDark,
                ear: COL.ear, eye: COL.eye, nose: COL.nose };
  COL.cat = COL.catShade = COL.catDark = OUTLINE;
  COL.ear = COL.eye = COL.nose = OUTLINE;

  g = maskCtx;
  drawCatBody(t, pose);
  g = null;
  Object.assign(COL, old);
  maskCtx.restore();

  catCtx.clearRect(0, 0, catBuf.width, catBuf.height);
  catCtx.drawImage(maskBuf, -1, 0);
  catCtx.drawImage(maskBuf, 1, 0);
  catCtx.drawImage(maskBuf, 0, -1);
  catCtx.drawImage(maskBuf, 0, 1);

  catCtx.save();
  catCtx.translate(-CAT_OX, -CAT_OY);
  g = catCtx;
  drawCatBody(t, pose);
  g = null;
  catCtx.restore();
}

/** 贴到屏幕：cx/groundY 是屏幕坐标，air 是离地高度（屏幕 px）。 */
function draw(ctx, cx, groundY, air, pose, dir, t){
  const s = 0.945;
  const shrink = Math.max(0.45, 1 - air / 120);

  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#000000';
  // 影子用逐行椭圆，跟场景像素对齐
  const rx = 42 * s * shrink, ry = 5 * s * shrink;
  const x0 = Math.round(cx), y0 = Math.round(groundY + 1);
  for (let y = -ry; y < ry; y++){
    const yy = y + 0.5;
    const half = rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry)));
    ctx.fillRect(Math.round(x0 - half), y0 + Math.round(y), Math.round(half * 2), 1);
  }
  ctx.globalAlpha = 1;

  if (sheet){
    drawSheetSprite(ctx, cx, groundY, air, pose, dir, t);
    return;
  }

  renderBody(t, pose, ctx);

  const bx = 150 - CAT_OX;
  const by = (pose.lowest || CAT_FOOT) - CAT_OY;
  const bw = catBuf.width * s, bh = catBuf.height * s;

  if (dir < 0){
    ctx.save();
    ctx.translate(Math.round(cx), 0);
    ctx.scale(-1, 1);
    ctx.drawImage(catBuf, 0, 0, catBuf.width, catBuf.height,
      Math.round(-bx * s), Math.round(groundY - air - by * s),
      Math.round(bw), Math.round(bh));
    ctx.restore();
  } else {
    ctx.drawImage(catBuf, 0, 0, catBuf.width, catBuf.height,
      Math.round(cx - bx * s), Math.round(groundY - air - by * s),
      Math.round(bw), Math.round(bh));
  }
}

return { draw, setSheet, CAT_FOOT, CAT_FLOOR, OUTLINE };
})();
