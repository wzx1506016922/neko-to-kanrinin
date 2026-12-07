/* ============================================================
   coach.js —— 教学难度的「下一拍做什么」提示卡（各关共用）

   合わせ 的预告卡原来是画在那张 HTML 里的；这里把它抽成一层，
   给没有自己提示卡的关（追毛 / 半額 / カンニング / 終電）用。
   band / intercom 自己已经有同款卡片，不重复加。

   只在 JUDGE.diff === 'tutorial' 时显示；正式难度调用 show() 也会
   立刻收起。各关每帧调 update 的时候照常调 show/hide 就行。

   样式和 band.html 的 #cue 保持一致（字距、颜色、四种描边）。
   卡片挂在 #screen 里，跟着画面的缩放走。
   ============================================================ */
(() => {
'use strict';

if (window.COACH) return;

const CSS = `
#coach {
  position: absolute; left: 50%; bottom: 3.2em;
  transform: translateX(-50%) translateY(.35em);
  min-width: 16em; max-width: 28em;
  padding: .42em 1em .5em;
  background: rgba(10, 8, 14, .82);
  border-radius: 2px;
  box-shadow: 0 0 0 1px rgba(255,255,255,.10), 0 8px 22px rgba(0,0,0,.45);
  text-align: center;
  opacity: 0; pointer-events: none;
  transition: opacity .12s ease, transform .12s ease;
  font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
}
#coach.show { opacity: 1; transform: translateX(-50%) translateY(0); }
#coach .tag {
  font-size: .7em; letter-spacing: .2em;
  color: #b9b2cc;
}
#coach .act {
  margin-top: .1em;
  font-size: 1.12em; font-weight: 700; letter-spacing: .08em;
  color: #efe6d6;
}
#coach .hint {
  margin-top: .12em;
  font-size: .7em; letter-spacing: .06em;
  color: #9f97b8;
}
#coach .fill {
  height: 3px; margin: .38em .2em 0;
  background: rgba(255,255,255,.12);
  overflow: hidden;
}
#coach .fill i {
  display: block; height: 100%; width: 0%;
  background: #e8c98a;
}
#coach.tap     { box-shadow: 0 0 0 1px rgba(232,201,138,.60), 0 8px 22px rgba(0,0,0,.45); }
#coach.tap     .fill i { background: #e8c98a; }
#coach.hold    { box-shadow: 0 0 0 1px rgba(143,224,207,.60), 0 8px 22px rgba(0,0,0,.45); }
#coach.hold    .fill i { background: #8fe0cf; }
#coach.hold    .act { color: #b8efe2; }
#coach.release { box-shadow: 0 0 0 1px rgba(224,168,106,.60), 0 8px 22px rgba(0,0,0,.45); }
#coach.release .fill i { background: #e0a86a; }
#coach.release .act { color: #f0cfa5; }
#coach.fake    { box-shadow: 0 0 0 1px rgba(159,151,184,.45), 0 8px 22px rgba(0,0,0,.45); }
#coach.fake    .fill i { background: #8d86a3; }
#coach.fake    .act { color: #b9b2cc; }
`;

const el = document.createElement('div');
el.id = 'coach';
el.innerHTML =
  '<div class="tag"></div>' +
  '<div class="act"></div>' +
  '<div class="hint"></div>' +
  '<div class="fill"><i></i></div>';

const tagEl  = el.querySelector('.tag');
const actEl  = el.querySelector('.act');
const hintEl = el.querySelector('.hint');
const fillEl = el.querySelector('.fill i');

let shownCls = '';

function install(){
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  const screen = document.getElementById('screen') || document.body;
  screen.appendChild(el);
}

if (document.readyState === 'loading'){
  addEventListener('DOMContentLoaded', install, { once: true });
} else {
  install();
}

function isOn(){
  return typeof JUDGE !== 'undefined' && JUDGE.diff === 'tutorial';
}

/** style: tap / hold / release / fake；fill: 0..1 */
function show(style, tag, act, hint, fill){
  if (!isOn()){ hide(); return; }
  const cls = 'show' + (style ? ' ' + style : '');
  if (shownCls !== cls){
    el.className = cls;
    shownCls = cls;
  }
  if (tagEl.textContent !== tag) tagEl.textContent = tag;
  if (actEl.textContent !== act) actEl.textContent = act;
  if (hintEl.textContent !== hint) hintEl.textContent = hint;
  fillEl.style.width = Math.round(Math.max(0, Math.min(1, fill || 0)) * 100) + '%';
}

function hide(){
  if (shownCls){
    el.className = '';
    shownCls = '';
  }
}

window.COACH = { show, hide, isOn };
})();
