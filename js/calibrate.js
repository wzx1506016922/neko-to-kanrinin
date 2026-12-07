/* ============================================================
   延迟校准 —— 三关共用

   关卡里读输入时刻用的是 Snd.now()（AudioContext 的时钟）。
   这里也用同一个时钟量：玩家敲下的瞬间 - 咔哒被调度的瞬间，
   所以量出来的数就是结算里「偏早 / 偏晚」的那个数，不用换算。

   敲 8 下，取中位数（比平均数抗一次手抖）。存进 localStorage，
   judge.js 启动时读它；地址里的 ?offset= 仍然优先，方便临时试。

   建议写在 localStorage 而不是地址里：换了页面就不用再加参数。
   ============================================================ */
const CALIB = (() => {
'use strict';

const KEY    = 'nokagi.offset';
const LEAD   = 1.4;          // 第一下之前留出准备时间（秒）
const STEP   = 0.5;          // 120 BPM，一拍一下
const NEED   = 8;            // 至少要敲满几下才结算
const CLICKS = 10;           // 总共给几下
const TOL    = STEP * 0.5;   // 离最近的咔哒超过半拍就不算

const CSS = `
.cal-panel {
  position: absolute; inset: 0; z-index: 20;
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  gap: .55em; padding: 1.4em; text-align: center;
  background: #0b0a10;
  color: #cfc8e0;
  font-family: inherit;
}
.cal-panel h1 {
  margin: 0; font-size: 1.8em; letter-spacing: .1em;
  color: #efe6d6; text-shadow: 0 2px 0 #000;
}
.cal-panel .sub {
  margin: 0; font-size: .95em; color: #9f97b8; letter-spacing: .14em;
}
.cal-big {
  font-size: 2.1em; font-weight: 800; letter-spacing: .06em;
  color: #8fe0cf; text-shadow: 0 2px 0 #000;
}
.cal-big.warn { color: #d9b98f; }
.cal-dots { display: flex; gap: .45em; margin: .6em 0 .2em; }
.cal-dots i {
  width: .7em; height: .7em; border-radius: 50%;
  background: #2f2a44; box-shadow: inset 0 0 0 1px #46405f;
}
.cal-dots i.on { background: #8fe0cf; box-shadow: 0 0 7px #8fe0cf; }
.cal-msg { margin: 0; min-height: 1.4em; font-size: .95em; color: #b9b2cc; }
.cal-row { display: flex; gap: .7em; align-items: center; margin-top: .35em; }
button.ghost {
  background: transparent; color: #8fe0cf;
  box-shadow: inset 0 0 0 1px #3a3452;
}
button.ghost:hover { background: rgba(143, 224, 207, .10); }
`;

let active = false;
let root = null;
let clicks = [];
let used = null;
let deltas = [];
let timer = 0;
let finished = false;

/* ---------- 存 / 取 ---------- */

function saved(){
  try {
    const v = parseFloat(localStorage.getItem(KEY));
    return Number.isFinite(v) ? v : 0;
  } catch (_){ return 0; }
}

function save(ms){
  try {
    if (ms == null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(Math.round(ms)));
  } catch (_){}
  // 本局立刻生效，不用刷新。
  // judge.js 里的 JUDGE 是 const，不会挂到 window 上，所以用 typeof 探。
  if (typeof JUDGE !== 'undefined' && JUDGE.setOffset) JUDGE.setOffset(ms | 0);
}

function median(a){
  const s = a.slice().sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function fmt(ms){
  const v = Math.round(ms);
  if (Math.abs(v) < 5) return '很准';
  return v > 0 ? '偏晚 ' + v + 'ms' : '偏早 ' + (-v) + 'ms';
}

/** 菜单按钮上的字：没校准过就只写「校准延迟」 */
function label(){
  const ms = saved();
  return ms ? '校准延迟 · ' + fmt(ms) : '校准延迟';
}

/* ---------- 样式（脚本一加载就注入，菜单上的按钮立刻是 ghost 样式） ---------- */

(function injectStyle(){
  if (document.getElementById('cal-style')) return;
  const st = document.createElement('style');
  st.id = 'cal-style';
  st.textContent = CSS;
  document.head.appendChild(st);
})();

/* ---------- 面板 ---------- */

function mount(){
  if (root) return root;
  const host = document.getElementById('screen') || document.body;
  root = document.createElement('div');
  root.className = 'cal-panel';
  root.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    e.preventDefault();
    tap();
  });
  host.appendChild(root);
  return root;
}

function setMsg(t){
  const el = root && root.querySelector('.cal-msg');
  if (el) el.textContent = t;
}

function paintDots(){
  if (!root) return;
  const dots = root.querySelectorAll('.cal-dots i');
  dots.forEach((d, i) => d.classList.toggle('on', i < deltas.length));
}

function renderListen(){
  finished = false;
  deltas = [];
  used = new Set();
  clicks = [];

  mount();
  root.innerHTML = `
    <h1>校准</h1>
    <p class="sub">跟着咔哒声敲空格 · 敲 ${NEED} 下</p>
    <div class="cal-dots">${'<i></i>'.repeat(NEED)}</div>
    <p class="cal-msg">先听两下，找到拍子再开始敲。</p>
    <div class="cal-row">
      <button class="ghost" data-a="cancel">取消</button>
    </div>
    <p class="sub" style="font-size:.8em;margin-top:.4em">当前：${fmt(saved())}</p>
  `;
  wire();
  return true;
}

function renderResult(ms, n){
  finished = true;
  mount();
  const ok = n >= 3;
  root.innerHTML = `
    <h1>校准</h1>
    <div class="cal-big ${ok ? '' : 'warn'}">${ok ? fmt(ms) : '没跟上'}</div>
    <p class="cal-msg">${ok
      ? `${n} 下的中位数 · 保存后这一台设备就不用再调`
      : '听到的咔哒声太少——检查一下音量和设备，再试一次。'}</p>
    <div class="cal-row">
      ${ok ? '<button data-a="save">保存</button>' : ''}
      <button class="ghost" data-a="again">重来</button>
      <button class="ghost" data-a="cancel">取消</button>
    </div>
    <p class="sub" style="font-size:.8em;margin-top:.4em">当前：${fmt(saved())}</p>
  `;
  wire();
}

function wire(){
  root.querySelectorAll('button').forEach(b => {
    b.onclick = ev => {
      ev.stopPropagation();
      const a = b.dataset.a;
      if (a === 'cancel') close();
      else if (a === 'again') listen();
      else if (a === 'save') {
        if (lastMs != null){
          save(lastMs);
          close();
        }
      }
    };
    b.blur();
  });
}

/* ---------- 测量 ---------- */

let lastMs = null;

function listen(){
  if (!renderListen()) return;
  clearTimeout(timer);

  let ac = null;
  try {
    ac = Snd.init();
    if (ac.state === 'suspended') ac.resume();
  } catch (_){}

  if (!ac || !Snd.isReady()){
    setMsg('音频没起来——先点一下画面，再点「重来」。');
    return;
  }

  const t0 = Snd.now() + LEAD;
  for (let i = 0; i < CLICKS; i++){
    const at = t0 + i * STEP;
    clicks.push(at);
    Snd.knockLow(at, 0.7);
  }

  // 兜底：咔哒放完还没敲够，就用已有数据结算
  timer = setTimeout(() => {
    if (finished) return;
    if (deltas.length >= 3) finish();
    else renderResult(0, deltas.length);
  }, (LEAD + CLICKS * STEP + 0.9) * 1000);
}

function tap(){
  if (!active || finished || !clicks.length || !Snd.isReady()) return;

  const t = Snd.now();
  let bi = -1, bd = Infinity;
  for (let i = 0; i < clicks.length; i++){
    const d = t - clicks[i];
    if (Math.abs(d) < Math.abs(bd)){ bd = d; bi = i; }
  }
  if (bi < 0) return;

  if (Math.abs(bd) > TOL){
    setMsg('再跟紧一点：贴着咔哒声敲。');
    return;
  }
  if (used.has(bi)) return;   // 同一下敲两遍只算一次

  used.add(bi);
  deltas.push(bd);
  paintDots();

  if (deltas.length >= NEED) finish();
}

function finish(){
  clearTimeout(timer);
  if (!deltas.length){ renderResult(0, 0); return; }
  lastMs = Math.round(median(deltas) * 1000);
  renderResult(lastMs, deltas.length);
}

/* ---------- 开关 ---------- */

function onKey(e){
  if (!active) return;
  if (e.code === 'Space'){
    e.preventDefault();
    tap();
  } else if (e.code === 'Escape'){
    e.preventDefault();
    close();
  }
}

function open(){
  if (active) return;
  active = true;
  lastMs = null;
  mount();
  root.style.display = '';
  addEventListener('keydown', onKey);
  listen();
}

function close(){
  if (!active) return;
  active = false;
  finished = true;
  clearTimeout(timer);
  removeEventListener('keydown', onKey);
  if (root) root.remove();
  root = null;
  clicks = [];
  deltas = [];

  const b = document.getElementById('cal');
  if (b) b.textContent = label();
}

/* 调试 / 截图用：地址后加 ?calib=1 直接从校准面板开始 */
const QP = new URLSearchParams(location.search);
if (QP.get('calib') === '1') setTimeout(open, 60);

return {
  open, close,
  active: () => active,
  saved,
  fmt,
  label,
  KEY,
  /* 自动化测试用：读当前排好的咔哒时刻和已收的偏差（秒） */
  _debug: () => ({ clicks: clicks.slice(), deltas: deltas.slice() }),
};
})();
