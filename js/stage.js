/* ============================================================
   stage.js —— 「切开的盒子房间」投影

   一套房间只要五个屏幕锚点 + 一个墙高：
     bl, br, bt, bb   后墙的左 / 右 / 上 / 下
     fl, fr, fb       地板前沿的左 x / 右 x / y（深度 v = 1）
     wh               墙高（平行投影，前后同高）

   地板是梯形，所有家具和角色都用同一个 floor(u, v) 摆进去，天然对得齐。
   u 左→右，v 后→前（可以 > 1，表示比房间前沿更近，用来让前景家具出画）。

   画线用 Bresenham、填多边形逐行 fillRect —— canvas 的 lineTo/fill 会抗锯齿，
   在 320×180 上会糊成灰边，像素画只能自己填。
   ============================================================ */
function makeStage(room, getCtx){
  'use strict';
  {
    const R = room;
    const C = () => getCtx();

    /** 地板上的点。 */
    function floor(u, v){
      const bx = R.bl + (R.br - R.bl) * u;
      const fx = R.fl + (R.fr - R.fl) * u;
      return { x: bx + (fx - bx) * v, y: R.bb + (R.fb - R.bb) * v };
    }

    /** 后墙上的点。h = 0 地面 → 1 天花。 */
    function back(u, h){
      return { x: R.bl + (R.br - R.bl) * u, y: R.bb - h * R.wh };
    }

    /** 侧墙上的点。side = -1 左 / +1 右；s 后→前，h 0 地面 → 1 天花。 */
    function side(side, s, h){
      const bx = side < 0 ? R.bl : R.br;
      const fx = side < 0 ? R.fl : R.fr;
      return {
        x: bx + (fx - bx) * s,
        y: R.bb + (R.fb - R.bb) * s - h * R.wh,
      };
    }

    /** 抬到 h 高的矩形四角：左上、右上、右下、左下（屏幕顺序）。 */
    function topQuad(u0, u1, v0, v1, h){
      const a = floor(u0, v0), b = floor(u1, v0);
      const c = floor(u1, v1), d = floor(u0, v1);
      return [
        [a.x, a.y - h], [b.x, b.y - h],
        [c.x, c.y - h], [d.x, d.y - h],
      ];
    }

    function line(x0, y0, x1, y1, c){
      const g = C();
      x0 = Math.round(x0); y0 = Math.round(y0);
      x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;
      g.fillStyle = c;
      for (;;){
        g.fillRect(x0, y0, 1, 1);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy){ err -= dy; x0 += sx; }
        if (e2 < dx){ err += dx; y0 += sy; }
      }
    }

    function poly(pts, c){
      const g = C();
      let y0 = Infinity, y1 = -Infinity;
      for (const p of pts){
        if (p[1] < y0) y0 = p[1];
        if (p[1] > y1) y1 = p[1];
      }
      y0 = Math.round(y0); y1 = Math.round(y1);
      g.fillStyle = c;
      for (let y = y0; y <= y1; y++){
        const xs = [];
        for (let i = 0; i < pts.length; i++){
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)){
            xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
          }
        }
        xs.sort((p, q) => p - q);
        for (let i = 0; i + 1 < xs.length; i += 2){
          const xa = Math.round(xs[i]), xb = Math.round(xs[i + 1]);
          if (xb > xa) g.fillRect(xa, y, xb - xa, 1);
        }
      }
    }

    /** 站在地板上的方盒子。侧面、正面、顶面三块就够读。 */
    function box(u0, u1, v0, v1, h, c){
      const a = floor(u0, v0), b = floor(u1, v0);
      const cc = floor(u1, v1), d = floor(u0, v1);
      poly([[a.x, a.y - h], [d.x, d.y - h], [d.x, d.y], [a.x, a.y]], c.side);
      poly([[b.x, b.y - h], [cc.x, cc.y - h], [cc.x, cc.y], [b.x, b.y]], c.side);
      poly([[d.x, d.y - h], [cc.x, cc.y - h], [cc.x, cc.y], [d.x, d.y]], c.front);
      poly([[a.x, a.y - h], [b.x, b.y - h], [cc.x, cc.y - h], [d.x, d.y - h]], c.top);
    }

    /** 地面上的一块软阴影（比盒子大一圈、往身前偏一点）。 */
    function shadow(u0, u1, v0, v1, alpha){
      const g = C();
      const a = floor(u0, v0), b = floor(u1, v0);
      const cc = floor(u1, v1 + 0.05), d = floor(u0, v1 + 0.05);
      g.globalAlpha = alpha == null ? 0.30 : alpha;
      poly([[a.x, a.y], [b.x, b.y], [cc.x, cc.y], [d.x, d.y]], '#000000');
      g.globalAlpha = 1;
    }

    /** 盒子房间的外壳：黑场 + 后墙 + 两侧墙 + 地板 + 地缝。 */
    function shell(c){
      const g = C();
      // 盒子外面是黑的：房间是被切开的
      g.fillStyle = c.void || '#08070d';
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);

      // 后墙
      g.fillStyle = c.wall;
      g.fillRect(R.bl, R.bt, R.br - R.bl, R.bb - R.bt);
      const low = Math.round(R.wh * 0.14);
      if (c.wallLow){
        // 后墙下半截压暗一点，给踢脚线和地面留交界
        g.fillStyle = c.wallLow;
        g.fillRect(R.bl, R.bb - low, R.br - R.bl, low);
      }

      // 左右墙：往后墙上下角收
      const sideTop = R.fb - R.wh;
      poly([[R.bl, R.bt], [R.bl, R.bb], [R.fl, R.fb], [R.fl, sideTop]], c.side);
      poly([[R.br, R.bt], [R.br, R.bb], [R.fr, R.fb], [R.fr, sideTop]], c.side);

      // 地板
      const fa = floor(0, 0), fb = floor(1, 0);
      const fc = floor(1, 1), fd = floor(0, 1);
      poly([[fa.x, fa.y], [fb.x, fb.y], [fc.x, fc.y], [fd.x, fd.y]], c.floor);

      // 地缝：顺着纵深走，近疏远密（透视全靠这几条）
      const n = c.seams || 12;
      for (let i = 0; i <= n; i++){
        const u = i / n;
        const p0 = floor(u, 0), p1 = floor(u, 1);
        line(p0.x, p0.y, p1.x, p1.y, i % 2 ? c.seamA : c.seamB);
      }
      for (const v of [0.25, 0.5, 0.75]){
        const p0 = floor(0, v), p1 = floor(1, v);
        g.fillStyle = c.seamA;
        g.fillRect(Math.round(p0.x), Math.round(p0.y), Math.round(p1.x - p0.x), 1);
      }

      // 踢脚线
      if (c.base){
        g.fillStyle = c.base;
        const bh = Math.round(R.wh * 0.06);
        g.fillRect(R.bl, R.bb - bh, R.br - R.bl, bh + 1);
      }
    }

    return { room: R, floor, back, side, topQuad, line, poly, box, shadow, shell };
  }
}
