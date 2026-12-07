/* ============================================================
   判定 —— 各关共用

   一个判定点只结算一次，结果分五档：

     perfect   窗口内，误差 ≤ perfect          1.0
     early     窗口内，抢了                    0.6
     late      窗口内，拖了                    0.6
     miss      该动手没动手                    0
     extra     没有判定点却按了（空按）        -0.5

   精度 = 总得分 / 判定点总数，夹在 [0, 1]。
   窗口和 perfect 都随难度变：?diff=tutorial|normal|hard
   开始画面里能点着换（difficulty.js），地址参数仍然是最高优先级。
   第一次玩（没存过难度）先落在教学，让手跟上拍子再打普通。

   结算会报「整体偏早 / 偏晚多少毫秒」——这是你设备的延迟。
   把这个数填进 ?offset=毫秒，判定就会跟着挪正。
   ============================================================ */
const JUDGE = (() => {
'use strict';

/* 教学是最低档：±300ms，只在教学用，还带「下一拍做什么」的提示卡
   （见 js/coach.js）。窗口宽一点不算偷懒，是让手先跟上拍子。 */
const TIERS = {
  tutorial: { perfect: 0.120, window: 0.300 },
  normal:   { perfect: 0.045, window: 0.140 },
  hard:     { perfect: 0.030, window: 0.105 },
};

/* 得分权重：全 perfect = 1，只会「时机不准」也能拿到六成，空按倒扣 */
const W = { perfect: 1, timing: 0.6, extra: -0.5 };

/* 精度 → 评级。B 是合格线（0.76） */
const RANKS = [
  [0.96, 'S'],
  [0.88, 'A'],
  [0.76, 'B'],
  [0.58, 'C'],
];

const QP = new URLSearchParams(location.search);

/* 难度：?diff= > 上次选过的 > 教学（新存档先教一遍） */
const storedDiff = (() => {
  try{
    const v = localStorage.getItem('nokagi.diff');
    return TIERS[v] ? v : '';
  }catch (_){ return ''; }
})();
const diffFromUrl = !!TIERS[QP.get('diff')];
let diffName = diffFromUrl ? QP.get('diff') : (storedDiff || 'tutorial');
let tier = TIERS[diffName];

const DIFF_NAMES = { tutorial: '教学', normal: '普通', hard: '困难' };

/** 换难度。菜单里点了就立刻生效（不必刷新）；remember 会记到下次 */
function setDiff(name, remember = true){
  if (!TIERS[name]) return false;
  diffName = name;
  tier = TIERS[name];
  if (remember){
    try{ localStorage.setItem('nokagi.diff', name); }catch (_){}
  }
  return true;
}

/* 设备延迟补偿（秒）。正数 = 你按得偏晚，判定点整体往后挪。
   来源优先级：?offset= > 校准界面存下来的值 > 0。
   地址参数优先是为了方便临时试；日常用校准界面存的那个。 */
const storedMs = (() => {
  try {
    const v = parseFloat(localStorage.getItem('nokagi.offset'));
    return Number.isFinite(v) ? v : 0;
  } catch (_){ return 0; }
})();
let offsetMs = QP.has('offset') ? (parseFloat(QP.get('offset')) || 0) : storedMs;
let offset = offsetMs / 1000;

/** 校准界面保存后立刻生效，不用刷新页面 */
function setOffset(ms){
  offsetMs = Number.isFinite(ms) ? ms : 0;
  offset = offsetMs / 1000;
}

let perfect = 0, early = 0, late = 0, miss = 0, extra = 0;
let biasSum = 0, biasN = 0;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 输入时刻与判定拍的差（秒）。调用方传 (beat - t.beat) * BEAT 即可 */
function delta(rawSec){
  return rawSec - offset;
}

/**
 * 命中时调用。d = 秒（已含 offset）。
 * 返回 'perfect' / 'early' / 'late'；超出窗口返回 null（这次输入不算命中）。
 */
function judge(d){
  const a = Math.abs(d);
  if (a > tier.window) return null;
  if (a <= tier.perfect){
    perfect++; biasSum += d; biasN++;
    return 'perfect';
  }
  if (d < 0){ early++; biasSum += d; biasN++; return 'early'; }
  late++; biasSum += d; biasN++;
  return 'late';
}

function countMiss(){ miss++; }
function countExtra(){ extra++; }

function reset(){
  perfect = early = late = miss = extra = 0;
  biasSum = 0; biasN = 0;
}

/** total = 这一关的判定点总数 */
function summary(total){
  const raw = perfect * W.perfect + (early + late) * W.timing + extra * W.extra;
  const acc = total ? clamp(raw / total, 0, 1) : 0;
  let rank = 'D';
  for (const [th, r] of RANKS){
    if (acc >= th){ rank = r; break; }
  }
  const biasMs = biasN ? Math.round((biasSum / biasN) * 1000) : 0;
  return {
    total, perfect, early, late, miss, extra,
    hits: perfect + early + late,
    biasMs, acc, rank,
  };
}

function biasText(ms){
  if (!ms) return '很准';
  return ms < 0 ? '偏早 ' + (-ms) + 'ms' : '偏晚 ' + ms + 'ms';
}

/** 结算里的通用统计块。各关可以再拼自己的项目 */
function statsHTML(s){
  return `
      <div><span>难度</span><b>${DIFF_NAMES[diffName]}</b></div>
      <div><span>精度</span><b>${Math.round(s.acc * 100)}%</b></div>
      <div><span>PERFECT</span><b>${s.perfect}</b></div>
      <div><span>早了</span><b>${s.early}</b></div>
      <div><span>晚了</span><b>${s.late}</b></div>
      <div><span>漏掉</span><b>${s.miss}</b></div>
      <div><span>空按</span><b>${s.extra}</b></div>
      <div><span>节奏</span><b>${biasText(s.biasMs)}</b></div>`;
}

/** 偏得够多才提示校准，省得每局都挂一行 */
function calibrateHTML(s){
  if (Math.abs(s.biasMs) < 15) return '';
  return `<p class="sub">整体${biasText(s.biasMs)} · 回主菜单点「校准延迟」会自动量出来（临时试也可以加 ?offset=${s.biasMs}）</p>`;
}

return {
  get diff(){ return diffName; },
  /* 谱面变体名：教学、困难各有自己的谱；普通用普通谱 */
  get chartName(){
    return diffName === 'tutorial' ? 'tutorial'
         : diffName === 'hard' ? 'hard' : 'normal';
  },
  get window(){ return tier.window; },
  get perfect(){ return tier.perfect; },
  diffNames: DIFF_NAMES,
  diffFromUrl,
  setDiff,
  get offset(){ return offset; },
  get offsetMs(){ return offsetMs; },
  setOffset,
  delta, judge, countMiss, countExtra, reset,
  summary, biasText, statsHTML, calibrateHTML,
};
})();
