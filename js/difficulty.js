/* ============================================================
   difficulty.js —— 难度选择条（各关共用）

   判定窗口按档位收紧（见 judge.js）：
     教学 ±300ms / PERFECT ±120  ← 带「下一拍做什么」的提示卡，不计成绩
     普通 ±140ms / PERFECT ±45
     困难 ±105ms / PERFECT ±30
   困难同时**换一张谱**（各关 chart 里另有一份困难事件表），
   拍长和总长度不变，密度和结构上的坏消息变了。
   教学有自己的谱：每种信号先单独出现、中间留空拍，再放宽窗口和加提示卡。

   开局画面里点一下就换，选择会记住（存 nokagi.diff）；
   还没存过时默认教学（第一次玩先跟拍子）。
   结算的「再来一次」里也能换。关卡在 start() 时读 JUDGE.diff，
   重建自己的目标 / 路线，不需要刷新页面。
   教学结算会额外给一个「用普通再来一次」，省得玩家在难度条里找。

   困难要**这一关的普通难度拿到 B** 才解锁：
   各关 saveBest() 会把每个难度的最高评价另存到
   saveKey + '.normal' / '.hard' / '.tutorial'，这里只读 '.normal'。
   选中困难时，难度条下面显示各关传入的 hardNote（这张谱的坏消息）。

   地址参数 ?diff=hard 仍然盖过一切（开发和手测用），也不受锁限制。
   ============================================================ */
const DIFF = (() => {
'use strict';

function bestOf(key){
  try{ return localStorage.getItem(key) || ''; }catch (_){ return ''; }
}

/** 这一关的普通难度有没有拿到 B（S/A/B 都算） */
function normalCleared(bestKey){
  const r = bestOf(bestKey + '.normal');
  return !!r && 'SAB'.indexOf(r) >= 0;
}

function panelHTML(bestKey, hardNote){
  const locked = !normalCleared(bestKey);
  const cur = JUDGE.diff;
  const chip = (d, label) => {
    const on = d === cur ? ' on' : '';
    const lock = d === 'hard' && locked ? ' lock' : '';
    return `<button data-diff="${d}" class="${(on + lock).trim()}">${label}</button>`;
  };
  return `
    <div class="diffs">
      <span>难度</span>
      ${chip('tutorial', '教学')}${chip('normal', '普通')}${chip('hard', '困难')}
    </div>
    <p class="diffnote" data-hardnote hidden></p>`;
}

/** 绑定按钮。root 可以是元素，也可以是元素 id。
    hardNote：选中困难时显示在难度条下面的一行提示（各关的「坏消息」）。 */
function wire(root, bestKey, hardNote){
  const host = typeof root === 'string' ? document.getElementById(root) : root;
  if (!host) return;
  const box = host.classList.contains('diffs') ? host : host.querySelector('.diffs');
  if (!box) return;

  const locked = !normalCleared(bestKey);
  const noteEl = host.querySelector('[data-hardnote]') ||
    (host.parentNode && host.parentNode.querySelector('[data-hardnote]'));

  /* 上次记的是困难、但这关还没解锁，且不是地址参数硬指定：退回普通 */
  if (JUDGE.diff === 'hard' && locked && !JUDGE.diffFromUrl) JUDGE.setDiff('normal', false);

  /* 教学结算：多给一个一键切普通的按钮。
     只加在结算页（host 里有「再来一次」），开始画面只留难度条。
     教学不计 BEST，不给这一步的话，新玩家容易一直在教学里刷、房间永远没印章。 */
  let toNormal = null;
  const again = host.querySelector('#btn');
  if (again && !host.querySelector('.to-normal')){
    toNormal = document.createElement('button');
    toNormal.className = 'ghost to-normal';
    toNormal.textContent = '用普通再来一次';
    toNormal.onclick = () => {
      JUDGE.setDiff('normal');
      sync();
      again.click();
    };
    again.parentNode.insertBefore(toNormal, again.nextSibling);
  }

  const btns = box.querySelectorAll('button');
  const sync = () => {
    for (const b of btns) b.classList.toggle('on', b.dataset.diff === JUDGE.diff);
    if (toNormal){
      const tut = JUDGE.diff === 'tutorial';
      toNormal.hidden = !tut;
      /* 教学结算时把它抬成主按钮，「再来一次」退成次按钮：
         新玩家最该做的是切普通拿成绩，而不是再刷一遍练习。 */
      toNormal.classList.toggle('ghost', !tut);
      if (again) again.classList.toggle('ghost', tut);
    }
    if (!noteEl) return;
    if (JUDGE.diff === 'hard'){
      noteEl.hidden = !hardNote;
      noteEl.textContent = hardNote || '';
    } else if (JUDGE.diff === 'tutorial'){
      noteEl.hidden = false;
      noteEl.textContent = '教学 · 专门的教学谱，判定更宽，画面会写「下一拍做什么」；成绩不计入 BEST，想留成绩点「普通」再打一次';
    } else if (locked){
      noteEl.hidden = false;
      noteEl.textContent = '困难 · 这一关的普通难度拿到 B 才解锁';
    } else {
      noteEl.hidden = true;
      noteEl.textContent = '';
    }
  };
  for (const b of btns){
    b.onclick = ev => {
      ev.stopPropagation();
      if (b.classList.contains('lock')) return;
      JUDGE.setDiff(b.dataset.diff);
      sync();
    };
  }
  sync();
}

/** 静态菜单里的空槽：填进面板并绑好 */
function mount(el, bestKey, hardNote){
  if (!el) return;
  el.innerHTML = panelHTML(bestKey);
  wire(el, bestKey, hardNote);
}

return { normalCleared, panelHTML, wire, mount };
})();
