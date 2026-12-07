/* 第一关 960×540 占位人物：追猫的室友。
   形态是代码色块，锚点=脚底中心；画在离屏缓冲里做 1px 外描边。
   姿势：run / idle / hide；run 时手脚按步态相位摆，reach 时近侧手伸向猫。 */
const HUMAN = (function(){

const OUTLINE = '#3a2c22';
const COL = {
  hair:'#2b211a', hairHi:'#3e3024', hairSh:'#201812',
  skin:'#e8b98e', skinSh:'#d29d72', skinDark:'#b9835e',
  coat:'#c99a6b', coatHi:'#dcb184', coatSh:'#a97b53', coatDark:'#8d6543',
  shirt:'#4b9cd0', stripe:'#dce9f1', scarf:'#5fa9cc', scarfHi:'#d6e8f0',
  jeans:'#3c4a63', jeansSh:'#2c3850', shoes:'#d8d3c5', shoeSh:'#a9a394', sole:'#4a3d35',
  eye:'#20202a', mouth:'#8c5a48',
};

const MICRO = location.search.indexOf('micro=0') < 0;
const BW = 220, BH = 250;
const OX = 110, FOOT = 220;      // 缓冲内锚点
const HUM_H = 205;               // 站立总高（屏幕 px，1:1）

/* ---------- 正式精灵表（可选） ----------
   有 art/human-sheet.png 时直接画 9 帧；没有就继续用代码色块。
   格 240×240，锚点 = 脚底中心 (120,232)，5×2。
   0–4 run / 5 idle / 6 hide / 7 reach（第 9 格留空）。 */
const SHEET_W = 240, SHEET_H = 240, SHEET_COLS = 5;
const SHEET_AX = 120, SHEET_AY = 232;
let sheet = null;

function setSheet(img){
  sheet = (img && img.width) ? img : null;
}

function sheetFrame(st){
  if (st.mode === 'hide') return 6;
  if (st.reach) return 7;
  if (st.mode === 'run'){
    const turn = (st.phase || 0) / (Math.PI * 2);
    const q = ((turn % 1) + 1) % 1;
    return Math.min(4, Math.floor(q * 5));
  }
  return 5;
}

function drawSheetSprite(ctx, cx, groundY, st, t){
  const f = sheetFrame(st);
  const sx = (f % SHEET_COLS) * SHEET_W;
  const sy = Math.floor(f / SHEET_COLS) * SHEET_H;
  /* 精灵表的待机只有一格。代码版待机本来有 1px 呼吸，换成图之后丢了，
     这里补回来；跑步帧自己带起伏，不再叠。?micro=0 可对比原样。 */
  const breathe = (MICRO && st.mode !== 'run')
    ? Math.round(Math.sin((t || 0) * 2.0) * 0.8) : 0;
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(groundY + breathe));
  if ((st.dir || 1) < 0) ctx.scale(-1, 1);
  ctx.drawImage(sheet, sx, sy, SHEET_W, SHEET_H,
    -SHEET_AX, -SHEET_AY, SHEET_W, SHEET_H);
  ctx.restore();
}

const humBuf = document.createElement('canvas');
humBuf.width = BW; humBuf.height = BH;
const humCtx = humBuf.getContext('2d');
humCtx.imageSmoothingEnabled = false;

const maskBuf = document.createElement('canvas');
maskBuf.width = BW; maskBuf.height = BH;
const maskCtx = maskBuf.getContext('2d');
maskCtx.imageSmoothingEnabled = false;

let g = null;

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
function segPx(x0, y0, x1, y1, w, col){
  g.fillStyle = col;
  const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.6));
  const h = Math.floor(w / 2);
  for (let i = 0; i <= n; i++){
    const x = Math.round(x0 + (x1 - x0) * i / n) - h;
    const y = Math.round(y0 + (y1 - y0) * i / n) - h;
    g.fillRect(x, y, w, w);
  }
}

/* ---------- 头 ---------- */
function drawHead(c, cx, bob, dir, mood){
  const hy = 52 + bob;
  // 头发的后脑 / 两侧
  ellipseFill(cx, hy - 10, 25, 28, c.hair);
  px(cx - 26, hy - 10, 7, 24, c.hair);
  px(cx + 19, hy - 10, 7, 24, c.hair);
  // 脸
  ellipseFill(cx, hy + 4, 17, 20, c.skin);
  px(cx - 10, hy + 20, 20, 3, c.skinSh);
  // 刘海：压住额头，留几根碎发
  px(cx - 18, hy - 14, 36, 12, c.hair);
  for (let i = 0; i < 5; i++){
    const x = cx - 16 + i * 8;
    px(x, hy - 4 + (i % 2) * 2, 4, 6 - (i % 2) * 2, c.hair);
  }
  px(cx - 24, hy + 2, 6, 16, c.hair);
  px(cx + 18, hy + 2, 6, 16, c.hair);
  // 头发高光
  px(cx - 12, hy - 24, 9, 2, c.hairHi);
  px(cx + 5, hy - 25, 6, 1, c.hairHi);
  px(cx - 20, hy - 12, 3, 4, c.hairHi);
  // 眼 / 眉 / 鼻 / 嘴
  const look = dir * 1;
  px(cx - 10 + look, hy + 6, 4, 5, c.eye);
  px(cx + 7 + look, hy + 6, 4, 5, c.eye);
  px(cx - 11 + look, hy + 3, 6, 1, c.hairSh);
  px(cx + 6 + look, hy + 3, 6, 1, c.hairSh);
  px(cx - 1, hy + 13, 3, 2, c.skinSh);
  if (mood === 'hide') px(cx - 3, hy + 18, 7, 2, c.mouth);
  else px(cx - 4, hy + 18, 8, 1, c.mouth);
  // 耳
  px(cx - 18, hy + 6, 3, 6, c.skinSh);
  px(cx + 16, hy + 6, 3, 6, c.skinSh);
}

/* ---------- 站姿（run / idle / reach） ---------- */
function drawStand(c, st, t){
  const cx = OX + (st.dir || 1) * (st.mode === 'run' ? 2 : 0);
  const ph = st.phase || 0;
  const run = st.mode === 'run';
  const bob = run ? -Math.round(Math.abs(Math.sin(ph)) * 3)
                  : Math.round(Math.sin(t * 2.0) * 1);
  const shoulderY = 96 + bob, hemY = 176 + bob;
  const hipY = 174 + bob, ankleY = 210;

  /* 腿：远腿先画 */
  const stepA = run ? Math.sin(ph) : 0;
  const stepB = run ? Math.sin(ph + Math.PI) : 0;
  const legs = [
    { side: -1, sw: stepB, far: true },
    { side: 1, sw: stepA, far: false },
  ];
  for (const lg of legs){
    const swing = Math.round(lg.sw * 9);
    const lift = Math.max(0, Math.round(lg.sw * 7));
    const hipX = cx + lg.side * 14;
    const ankX = cx + lg.side * 16 + swing;
    const ankY = ankleY - lift;
    const kneeX = cx + lg.side * 15 + swing * 0.55;
    const kneeY = (hipY + ankY) / 2;
    const jcol = lg.far ? c.jeansSh : c.jeans;
    segPx(hipX, hipY, kneeX, kneeY, 15, jcol);
    segPx(kneeX, kneeY, ankX, ankY, 13, jcol);
    // 裤脚
    px(ankX - 8, ankY - 6, 16, 5, lg.far ? c.jeansSh : c.jeans);
    // 鞋
    const shoeY = ankY - 1;
    px(ankX - 14, shoeY, 28, 9, lg.far ? c.shoeSh : c.shoes);
    px(ankX - 13, shoeY - 2, 22, 3, lg.far ? c.shoeSh : c.shoes);
    px(ankX - 12, shoeY + 5, 24, 3, c.shoeSh);
    px(ankX - 12, shoeY + 8, 24, 2, c.sole);
  }

  /* 躯干：衬衫先，外套两片盖在两侧，中间留缝 */
  const topY = shoulderY + 6;
  px(cx - 15, topY, 30, hemY - topY, c.shirt);
  for (let yy = topY + 9; yy < hemY - 4; yy += 11){
    px(cx - 15, yy, 30, 3, c.stripe);
  }
  px(cx - 16, topY, 2, hemY - topY, c.coatDark);

  ellipseFill(cx, shoulderY + 5, 41, 16, c.coat);
  for (let yy = topY + 6; yy <= hemY; yy += 2){
    const k = (yy - topY) / Math.max(1, hemY - topY);
    const half = Math.round(38 + k * 8);
    // 左右衣片
    px(cx - half, yy, half - 14, 2, c.coat);
    px(cx + 14, yy, half - 14, 2, c.coat);
    // 外缘阴影
    px(cx - half, yy, 3, 2, c.coatSh);
    px(cx + half - 3, yy, 3, 2, c.coatSh);
    // 翻领
    px(cx - 15, yy, 2, 2, c.coatSh);
    px(cx + 13, yy, 2, 2, c.coatSh);
  }
  // 下摆
  px(cx - 46, hemY - 3, 92, 4, c.coatSh);
  px(cx - 46, hemY + 1, 92, 1, c.coatDark);
  // 胸口一道浅折
  px(cx - 33, topY + 16, 14, 1, c.coatHi);
  px(cx + 20, topY + 26, 12, 1, c.coatHi);

  /* 围巾：蓝白格 */
  px(cx - 27, shoulderY - 7, 54, 12, c.scarf);
  px(cx - 27, shoulderY - 7, 54, 2, c.scarfHi);
  for (let xx = cx - 25; xx < cx + 27; xx += 9){
    px(xx, shoulderY - 3, 3, 3, c.scarfHi);
    px(xx + 4, shoulderY + 2, 3, 3, c.scarfHi);
  }
  px(cx - 27, shoulderY + 3, 54, 1, c.coatDark);
  // 围巾结
  px(cx - 5, shoulderY + 2, 10, 13, c.scarf);
  px(cx - 3, shoulderY + 5, 6, 3, c.scarfHi);
  px(cx - 4, shoulderY + 13, 8, 2, c.coatDark);

  /* 头 / 脖子 */
  px(cx - 7, shoulderY - 6, 14, 18, c.skin);
  px(cx - 7, shoulderY - 6, 14, 2, c.skinSh);
  drawHead(c, cx, bob, st.dir || 1, st.mode === 'hide' ? 'hide' : 'stand');

  /* 手臂：远手先 */
  const armSwing = run ? Math.round(Math.sin(ph) * 8) : 0;
  const hands = [
    { side: -1, sw: -armSwing, far: true },
    { side: 1, sw: armSwing, far: false },
  ];
  for (const arm of hands){
    const sx = cx + arm.side * 35;
    const sy = shoulderY + 10;
    const hx = cx + arm.side * 42 + arm.sw;
    const hy = hemY - 16 - Math.abs(arm.sw) / 2;
    const col = arm.far ? c.coatSh : c.coat;
    segPx(sx, sy, hx, hy, 13, col);
    px(hx - 4, hy - 1, 8, 4, c.coatSh);
    ellipseFill(hx, hy + 5, 5, 5, c.skin);
  }

  /* 伸向猫的手：近侧 */
  if (st.reach && st.mode !== 'hide'){
    const tx = st.reach.x, ty = st.reach.y;
    let dx = tx - cx, dy = ty - (shoulderY + 10);
    const side = dx < 0 ? -1 : 1;
    const sx = cx + side * 35, sy = shoulderY + 10;
    const len = Math.hypot(dx, dy);
    const maxLen = 92;
    if (len > maxLen){ dx = dx / len * maxLen; dy = dy / len * maxLen; }
    const hx = sx + dx, hy = sy + dy;
    segPx(sx, sy, hx, hy, 13, c.coat);
    px(hx - 5, hy - 2, 10, 7, c.coatSh);
    ellipseFill(hx, hy - 1, 6, 6, c.skin);
    // 手指
    px(hx + side * 4, hy - 4, 2, 5, c.skinSh);
    px(hx + side * 6, hy - 2, 2, 4, c.skinSh);
  }
}

/* ---------- 躲藏（管理人段落） ---------- */
function drawHide(c, st, t){
  const cx = OX + (st.dir || 1) * 3;
  const bob = Math.round(Math.sin(t * 2.2) * 1);
  const baseY = 212;

  // 腿：蹲下，膝盖分开
  for (const side of [-1, 1]){
    const hipX = cx + side * 16, hipY = baseY - 40;
    const kneeX = cx + side * 27, kneeY = baseY - 20;
    const ankX = cx + side * 21, ankY = baseY - 3;
    segPx(hipX, hipY + bob, kneeX, kneeY + bob, 14, c.jeansSh);
    segPx(kneeX, kneeY + bob, ankX, ankY + bob, 12, c.jeans);
    px(ankX - 11, ankY + bob - 1, 23, 7, c.shoes);
    px(ankX - 10, ankY + bob + 5, 21, 2, c.sole);
  }
  // 衣摆盖住腿根
  ellipseFill(cx, baseY - 57 + bob, 43, 27, c.coat);
  px(cx - 43, baseY - 46 + bob, 86, 5, c.coatSh);
  px(cx - 38, baseY - 76 + bob, 76, 20, c.coat);
  // 衬衫/围巾在胸口
  px(cx - 12, baseY - 85 + bob, 24, 14, c.shirt);
  px(cx - 12, baseY - 80 + bob, 24, 2, c.stripe);
  px(cx - 25, baseY - 92 + bob, 50, 9, c.scarf);
  px(cx - 24, baseY - 90 + bob, 48, 2, c.scarfHi);
  // 头
  px(cx - 6, baseY - 101 + bob, 12, 16, c.skin);
  ellipseFill(cx, baseY - 112 + bob, 25, 27, c.hair);
  ellipseFill(cx, baseY - 107 + bob, 17, 19, c.skin);
  px(cx - 18, baseY - 122 + bob, 36, 10, c.hair);
  px(cx - 24, baseY - 110 + bob, 6, 18, c.hair);
  px(cx + 18, baseY - 110 + bob, 6, 18, c.hair);
  px(cx - 11, baseY - 118 + bob, 8, 2, c.hairHi);
  const look = (st.dir || 1) * 2;
  px(cx - 9 + look, baseY - 105 + bob, 3, 4, c.eye);
  px(cx + 6 + look, baseY - 105 + bob, 3, 4, c.eye);
  px(cx - 2, baseY - 97 + bob, 6, 2, c.mouth);
  // 手：一只捂嘴
  const hx = cx + (st.dir || 1) * 8, hy = baseY - 99 + bob;
  px(hx - 5, hy - 3, 10, 8, c.skin);
  px(hx - 2, hy - 5, 2, 4, c.skinSh);
  px(hx + 2, hy - 5, 2, 4, c.skinSh);
  // 袖子从肩到手
  segPx(cx + (st.dir || 1) * 30, baseY - 76 + bob, hx, hy + 3, 11, c.coatSh);
  // 另一只手抱膝
  segPx(cx - (st.dir || 1) * 30, baseY - 76 + bob, cx - (st.dir || 1) * 14, baseY - 54 + bob, 11, c.coatSh);
  ellipseFill(cx - (st.dir || 1) * 13, baseY - 52 + bob, 5, 4, c.skin);
}

/* ---------- 剪影 + 描边 ---------- */
function renderBody(st, t, ctx){
  maskCtx.clearRect(0, 0, BW, BH);
  g = maskCtx;
  const mono = {};
  for (const k in COL) mono[k] = OUTLINE;
  if (st.mode === 'hide') drawHide(mono, st, t);
  else drawStand(mono, st, t);
  g = null;

  humCtx.clearRect(0, 0, BW, BH);
  humCtx.drawImage(maskBuf, -1, 0);
  humCtx.drawImage(maskBuf, 1, 0);
  humCtx.drawImage(maskBuf, 0, -1);
  humCtx.drawImage(maskBuf, 0, 1);

  g = humCtx;
  if (st.mode === 'hide') drawHide(COL, st, t);
  else drawStand(COL, st, t);
  g = null;
}

/** 屏幕坐标：cx = 脚底中心 x，groundY = 脚底 y。 */
function draw(ctx, cx, groundY, st, t){
  ctx.imageSmoothingEnabled = false;

  // 影子
  const shrink = st.mode === 'hide' ? 0.78 : 1;
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#000000';
  const rx = 36 * shrink, ry = 6 * shrink;
  const x0 = Math.round(cx), y0 = Math.round(groundY + 1);
  for (let y = -ry; y < ry; y++){
    const yy = y + 0.5;
    const half = rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry)));
    ctx.fillRect(Math.round(x0 - half), y0 + Math.round(y), Math.round(half * 2), 1);
  }
  ctx.globalAlpha = 1;

  if (sheet){
    drawSheetSprite(ctx, cx, groundY, st, t);
    return;
  }

  renderBody(st, t, ctx);

  ctx.drawImage(humBuf, 0, 0, BW, BH,
    Math.round(cx - OX), Math.round(groundY - FOOT), BW, BH);
}

return { draw, setSheet, OX, FOOT, HUM_H, OUTLINE };
})();
