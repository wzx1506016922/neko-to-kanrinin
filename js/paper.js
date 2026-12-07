/* ============================================================
   关卡开始 / 结算画面 —— 三关共用的「纸」样式

   房间里的海报、字幕条是这套纸的语言；关卡自己的菜单原本是
   默认黑底 + 居中的一行行小字，和房间接不上。这里把 #overlay
   的全部子元素包进一张纸卡里，只做样式，不改各关的文案和逻辑。

   #overlay 的字号按屏幕宽度归一化（960 宽时 16px），所以三关
   即使基础 em 不同，纸卡和文字的观感也一致。
   ============================================================ */
(() => {
'use strict';

const CSS = `
/* ---------- 底座 ----------
   终章要让人看见背后的房间，所以遮罩的暗度和模糊可以用页面
   自定义属性覆盖；没设就还是原来的结算画面。 */
#overlay {
  background: var(--paper-dim, rgba(9, 8, 13, .74)) !important;
  backdrop-filter: var(--paper-blur, blur(3px));
  padding: 1.2em !important;
}

.paper {
  position: relative;
  display: block;
  width: 38em;
  max-width: calc(100% - 1em);
  padding: 2em 2.5em 1.9em;
  text-align: center;
  color: #2b211a;
  background:
    linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,0) 46%),
    repeating-linear-gradient(0deg, rgba(120,90,60,.04) 0 1px, transparent 1px 4px),
    #ece0c8;
  box-shadow: inset 0 0 0 1px rgba(80,55,35,.20);
  clip-path: polygon(0 0, 100% 0, 100% 93%, 97% 100%, 93% 95%, 89% 100%,
                     8% 100%, 4% 96%, 0 99%);
  transform: rotate(-.45deg);
  filter: drop-shadow(0 18px 34px rgba(0,0,0,.62));
}

/* 右上角的猫印；结算时让位给评级章 */
.paper::after {
  content: "猫";
  position: absolute; right: 1.5em; top: 1.3em;
  width: 2.4em; height: 2.4em;
  display: flex; align-items: center; justify-content: center;
  background: #b5483c; color: #f7ead7;
  font-family: "Yu Mincho", "MS Mincho", "SimSun", serif;
  font-size: 1em; line-height: 1;
  transform: rotate(6deg);
  box-shadow: 0 .12em .3em rgba(0,0,0,.35), inset 0 0 0 1px rgba(255,240,220,.16);
}
.paper.result::after { display: none; }

/* ---------- 标题 ---------- */
.paper h1 {
  margin: 0;
  font-family: "Yu Mincho", "MS Mincho", "SimSun", serif;
  font-size: 2.2em; font-weight: 700;
  letter-spacing: .14em;
  line-height: 1.15;
  color: #2b211a;
  text-shadow: none;
}

.paper .sub {
  margin: .35em 0 0;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  font-size: .78em;
  letter-spacing: .2em;
  color: #7a654e;
}
.paper > h1 + .sub::after {
  content: ""; display: block;
  width: 2.4em; height: 1px; margin: .7em auto 0;
  background: #b5483c; opacity: .75;
}

/* ---------- 玩法表 ---------- */
.paper .how {
  display: block;
  margin: 1em auto .35em;
  max-width: 27em;
  min-width: 0;
  font-size: .8em;
  text-align: left;
}
.paper .how div {
  display: flex; justify-content: space-between; align-items: baseline;
  gap: 1.6em;
  padding: .38em 0 .3em;
  border-bottom: 1px dashed rgba(122,101,78,.34);
}
.paper .how i {
  font-style: normal; font-weight: 700; letter-spacing: .08em;
  color: #a8443a; white-space: nowrap;
}
.paper .how span { color: #463829; }

/* ---------- 备注 ---------- */
.paper .note,
.paper .warn,
.paper .tiny,
.paper .key {
  margin: .45em 0 0;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  letter-spacing: .05em;
  text-align: center;
}
.paper .note { font-size: .8em; color: #5b4a38; }
.paper .warn { font-size: .8em; color: #a8443a; }
.paper .tiny { font-size: .64em; color: #8a7a63; }
.paper .key  { font-size: .68em; color: #8a7a63; letter-spacing: .12em; }

/* ---------- 结算 ---------- */
.paper h1.rank {
  display: inline-block;
  font-size: 3.1em; line-height: 1;
  padding: .14em .22em .1em;
  margin: .25em 0 .1em;
  background: #b5483c; color: #f7ead7;
  transform: rotate(-4deg);
  box-shadow: 0 .12em 0 rgba(90,30,25,.45), 0 .3em .6em rgba(0,0,0,.28);
  letter-spacing: .04em;
}
.paper h1.caught {
  font-size: 2.1em; color: #9c3f45;
  letter-spacing: .1em;
}

.paper .stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: .3em 1.8em;
  margin: 1.1em auto .6em;
  min-width: 0;
  font-size: .76em;
  text-align: left;
}
.paper .stats div {
  display: flex; justify-content: space-between; gap: 1em;
  padding-bottom: .25em;
  border-bottom: 1px dashed rgba(122,101,78,.34);
}
.paper .stats span { color: #7a654e; }
.paper .stats b { color: #2b211a; }

/* ---------- 按钮 ---------- */
.paper button {
  margin: .55em .28em 0;
  padding: .62em 1.7em;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  font-size: .86em; font-weight: 700;
  letter-spacing: .16em;
  color: #f7ead7; background: #b5483c;
  border: 0; border-radius: 1px;
  box-shadow: 0 .13em 0 rgba(90,30,25,.5), 0 .3em .6em rgba(0,0,0,.22);
  cursor: pointer;
  transition: transform .08s ease, background .12s;
}
.paper button:hover { background: #c4554a; }
.paper button:active { transform: translateY(1px); }
.paper button.ghost {
  background: transparent; color: #7a654e;
  box-shadow: inset 0 0 0 1px rgba(122,101,78,.5);
}
.paper button.ghost:hover { background: rgba(122,101,78,.10); }

/* 校准面板里也有按钮，保持它的原样 */
.cal-panel button.ghost { box-shadow: inset 0 0 0 1px #3a3452; }
`;

function injectStyle(){
  if (document.getElementById('paper-style')) return;
  const st = document.createElement('style');
  st.id = 'paper-style';
  st.textContent = CSS;
  document.head.appendChild(st);
}

function run(){
  injectStyle();

  const overlay = document.getElementById('overlay');
  const screenEl = document.getElementById('screen');
  if (!overlay) return;

  // 字号归一化：960 宽的屏幕用 16px 作基准
  function fit(){
    if (!screenEl) return;
    const w = screenEl.clientWidth || 960;
    overlay.style.fontSize = (w / 60) + 'px';
  }
  addEventListener('resize', fit);
  fit();
  requestAnimationFrame(fit);

  function wrap(){
    const kids = Array.from(overlay.children);
    if (!kids.length) return;
    // 已经是纸卡（或者内容里已经有）就不要再包一层
    if (kids.some(k => k.classList && k.classList.contains('paper'))) return;

    const paper = document.createElement('div');
    paper.className = 'paper';
    kids.forEach(k => paper.appendChild(k));
    overlay.appendChild(paper);
    fit();

    // 结算画面：有评级章 / 被抓住时，右上角的猫印让位
    paper.classList.toggle('result',
      !!paper.querySelector('h1.rank, h1.caught'));
  }

  const mo = new MutationObserver(() => {
    const direct = Array.from(overlay.children)
      .some(k => k.classList && k.classList.contains('paper'));
    if (!direct) wrap();
  });
  mo.observe(overlay, { childList: true });

  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', wrap);
  else wrap();
}

run();
})();
