/* ============================================================
   pause.js —— 局内暂停 / 失焦保护（四关共用）

   接入：关卡脚本里调一次 PAUSE.attach({...})

     overlay   菜单/结算那块覆盖层（暂停面板复用它）
     canPause  现在能暂停吗（一般 state === 'play' 且不在 freeze / 演示模式）
     getBeat   当前拍（暂停时记下，回来按这一拍把时钟钉回去）
     onPause   把关卡状态切到暂停（停判定、清按键）
     onResume  切回 play，并按传入的拍重算 startAudioT / startPerfT
     onRetry   重开这一局（和结算页的「再来一次」同一个入口）

   行为：
   - Esc：暂停 / 继续
   - 窗口失焦、切到别的标签：自动暂停；回来要手动点「继续」
   - 暂停时 AudioContext.suspend()，音频时钟一起停；
     继续时先按暂停时记下的拍重算 startAudioT/startPerfT，再 resume()。
     这样不管浏览器在 suspend 期间把 currentTime 冻住还是继续走，
     拍子都从暂停的那一下接上，不会跳。
   - 暂停时把长按状态清掉：alt-tab 时 keyup 可能丢在别的窗口里，
     不清的话回来会一直判「手还压着」。
   - 暂停面板里可以「重来 / 回到房间」，不用硬打完这一局。
   ============================================================ */
window.PAUSE = (() => {
'use strict';

let api = null;
let paused = false;
let autoPaused = false;
let pausedBeat = 0;

function sndOk(){
  /* audio.js 是顶层 const，不在 window 上 —— 用 typeof 查 */
  try{ return typeof Snd !== 'undefined' && !!Snd && Snd.isReady() && !!Snd.ctx; }
  catch (_){ return false; }
}

function suspendAudio(){
  if (!sndOk()) return;
  try{
    if (Snd.ctx.state === 'running') Snd.ctx.suspend();
  }catch (_){}
}

function resumeAudio(){
  if (!sndOk()) return;
  try{
    if (Snd.ctx.state === 'suspended'){
      const p = Snd.ctx.resume();
      if (p && p.catch) p.catch(() => {});
    }
  }catch (_){}
}

function panel(){
  const o = api.overlay;
  const sub = autoPaused
    ? '窗口切走了 · 已经替你停住'
    : '按 Esc 继续';
  o.innerHTML =
    '<h1>暂停</h1>' +
    '<p class="sub">' + sub + '</p>' +
    '<div style="display:flex;gap:.55em;flex-wrap:wrap;justify-content:center;margin-top:.4em">' +
      '<button id="pause-go">继续</button>' +
      '<button id="pause-retry">重来</button>' +
      '<button id="pause-quit">回到房间</button>' +
    '</div>' +
    '<p class="sub" style="margin-top:.15em;font-size:.82em;opacity:.6">拍子停在这一下，回来接着走。</p>';
  o.style.display = '';
  o.classList.add('show');

  document.getElementById('pause-go').onclick = resume;
  document.getElementById('pause-retry').onclick = retry;
  document.getElementById('pause-quit').onclick = () => { location.href = 'hub.html'; };
}

function pause(reason){
  if (!api || paused) return;
  if (!api.canPause || !api.canPause()) return;

  paused = true;
  autoPaused = reason === 'auto';
  try{ pausedBeat = api.getBeat ? api.getBeat() : 0; }catch (_){ pausedBeat = 0; }

  suspendAudio();
  try{ api.onPause && api.onPause(); }catch (_){}
  panel();
}

function resume(){
  if (!paused) return;
  paused = false;

  // 先在音频时钟还冻着的时候把拍钉回去，再放音频
  try{ api.onResume && api.onResume(pausedBeat); }catch (_){}
  resumeAudio();
  api.overlay.classList.remove('show');
}

function retry(){
  if (!paused) return;
  paused = false;
  resumeAudio();
  api.overlay.classList.remove('show');
  try{ api.onRetry && api.onRetry(); }catch (_){}
}

function attach(o){
  api = o;
  paused = false;
}

function onKey(ev){
  if (ev.code !== 'Escape' && ev.key !== 'Escape') return;
  if (window.CALIB && CALIB.active && CALIB.active()) return;   // 校准面板自己收 Esc
  if (paused){
    ev.preventDefault();
    resume();
    return;
  }
  if (api && api.canPause && api.canPause()){
    ev.preventDefault();
    pause('esc');
  }
}

addEventListener('keydown', onKey);

/* 失焦 / 切标签：只在「正在打」的时候停，菜单和结算不受影响 */
addEventListener('blur', () => pause('auto'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause('auto');
});

return {
  attach,
  pause: () => pause('esc'),
  resume,
  isPaused: () => paused,
};
})();
