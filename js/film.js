/* ============================================================
   全关卡共用的一层胶片颗粒

   六关的背景画法互不相同：家是一张生成的画，其余是代码画的平涂
   矢量场景，表面干净得发亮。直接重画背景代价太大，也会破坏每关
   自己的时间/天气（黄昏、深夜、日光灯）。

   这里只在所有画面最上面盖一层静态颗粒，让平涂背景也带上和家
   同一张「纸」的表面质感；不动几何、不动颜色、不动各自的光。

   暗角没有加：六关各自已经有手调的暗角（band 2337、exam 1176、
   intercom 1700、bento 1986、train VIGN），再叠一层只会把四角
   压死，不是统一。

   用法：关卡 render 的最后调用 NEKO_FILM(g)。
   ?film=0 关掉（调试对比用）。
   ============================================================ */
(() => {
'use strict';

const W = 960, H = 540;
const ALPHA = 10;          // 10/255 ≈ 4%：1:1 能看见，缩小后消失
let grain = null;

function build(){
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const id = x.createImageData(W, H);
  const d = id.data;
  // xorshift32：够随机、跨浏览器一致、不依赖 Math.random
  let s = 0x9e3779b9;
  for (let i = 0; i < d.length; i += 4){
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    const v = (s & 1) ? 255 : 0;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = ALPHA;
  }
  x.putImageData(id, 0, 0);
  return c;
}

window.NEKO_FILM = function(g){
  if (!g) return;
  if (location.search.indexOf('film=0') >= 0) return;
  if (!grain) grain = build();
  g.save();
  g.drawImage(grain, 0, 0);
  g.restore();
};

})();
