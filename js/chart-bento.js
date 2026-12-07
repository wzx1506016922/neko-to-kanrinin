/* ============================================================
   半額 —— 超市（第二关）

   这一关的设计原则比第一关更严格：
   **整张谱就是一份音频谱**。玩家闭着眼睛也应该能 AP。

     嘶  tear   撕贴纸     预告（闷一点的纸声）
     啪  slap   贴纸落下   → 按这一拍
     嗒  tock   空手敲柜台 → 不能按（假动作）
     唰  reach  旁边的人伸手 → 预告，准备（这不是判定拍）
     嘭  shove  她的手拍下来 → 按这一拍，抢回来

   听到 `嘶 啪` 就按，`嘶 嗒` 不按。
   **`唰` 永远在 `嘭` 前一整拍** —— 和 `嘶` 在 `啪` 前一整拍是同一条规矩：
   要你按的那一拍，前面一定有一个只属于它的预告音。
   （旧版是 `啪` 之后半拍直接来 `嘭`，等于没有预告，纯靠反应。）

   视觉（手上有贴纸 / 手是空的 / 谁的手）只是确认，不是信息来源。

   拍型表（一小节 4 拍；偏移写法是 [音, 拍内偏移]）：
     A   嘶 · 啪 ·       慢
     A3  · 嘶 · 啪       落点挪后
     A4  · · 嘶 啪       落点再挪后
     B   嘶 啪 嘶 啪     密
     C   嘶 嗒 · ·       假
     D   嘶 嗒 嘶 啪     先假后真
     E   嘶 嗒 嘶 嗒     整小节都是假的
     P   嘶 · 远 ·       远景练习，不能抢
     V   嘶 啪 唰 嘭     有人伸手：唰 预告一整拍，嘭 按
     F   · · · ·         空

   ---- 困难谱新增拍型（普通谱不用） ----
     M   ·5 嘶 .5 啪 ·5 嘶 .5 啪   半拍落点：按在 1.5 / 3.5 拍
     HD  嘶 嗒 ·5 嘶 .5 啪         同一小节里先假后真，中间没有空档
     V2  嘶 啪 ·5 唰 .5 嘭         半拍伸手：唰 2.5 → 嘭 3.5
   ============================================================ */
const CHART_BENTO = (() => {
  'use strict';

  const BPM  = 120;
  const BEAT = 60 / BPM;      // 0.5 秒
  const BAR  = 4;

  /* 每个格子可以放：
       'tear'                         —— 一个音，就在这一拍
       ['slap', ['shove', 0.5]]       —— 这一拍一个音，再往后半拍一个
       [['tear', 0.5]]                —— 只有半拍偏移的一个音（要包两层）
       null                           —— 空
     「嘶」永远比它对应的落手早一拍。提前量不能变——
     一会长一会短，靠嘶起拍的人会被坑死。
     同一道理：`reach` 永远落在它对应的 `shove` 前一整拍。 */
  const PATTERNS = {
    A:  ['tear', 'slap', null,   null],    // 啪在第 2 拍
    A3: [null,   'tear', 'slap', null],    // 啪在第 3 拍
    A4: [null,   null,   'tear', 'slap'],  // 啪在第 4 拍
    B:  ['tear', 'slap', 'tear', 'slap'],  // 第 2、4 拍
    C:  ['tear', 'tock', null,   null],
    D:  ['tear', 'tock', 'tear', 'slap'],
    E:  ['tear', 'tock', 'tear', 'tock'],
    P:  ['tear', 'far',  null,   null],
    F:  [null,   null,   null,   null],

    // 有人也伸手了：唰 是她的手伸进来（预告），嘭 是拍下去（按）。
    V:  ['tear', 'slap', 'reach', 'shove'],

    // ---- 困难专用 ----
    // 半拍落点：1.5 / 3.5。预告仍然各早一整拍（.5 / 2.5）。
    M:  [[['tear', 0.5]], [['slap', 0.5]], [['tear', 0.5]], [['slap', 0.5]]],
    // 先假后真：闷嘶 → 嗒（别按），紧接亮嘶 → 啪（按）。
    HD: ['tear', 'tock', [['tear', 0.5]], [['slap', 0.5]]],
    // 半拍有人抢：唰 在 2.5，嘭 在 3.5，仍然隔一整拍。
    V2: ['tear', 'slap', [['reach', 0.5]], [['shove', 0.5]]],
  };

  /* 教学谱：每种拍型后面跟一整小节空拍，先让耳朵记住「预告→落手」。
     远景（P）、假动作（C/E）、有人抢（V）都单独教过之后才拼在混段里。
     35 小节，和普通谱一样长，只是密的地方全让出来了。 */
  const BARS_TUTORIAL = [
    'F',  'P',  'F',  'P',            // 0–3   远景：听「唰」，别抢
    'A',  'F',  'A',  'F',            // 4–7   慢：嘶 → 啪
    'A3', 'F',  'C',  'F',            // 8–11  落点靠后；空手的嗒别按
    'D',  'F',  'V',  'F',            // 12–15 先假后真；有人伸手
    'V',  'F',  'D',  'F',            // 16–19
    'E',  'F',  'V',  'F',            // 20–23 整小节都是假动作；再抢
    'V',  'F',  'B',  'F',            // 24–27 一小节两下
    'V',  'F',  'V',  'F',            // 28–31
    'F',  'F',  'F',                  // 32–34 收尾留白
  ];

  /* 普通谱：一小节一个字母。改这串就是改这一关。 */
  const BARS_NORMAL = [
    'P', 'P', 'P', 'P',                          // 0–3   前奏：远远地听
    'A', 'A3', 'A4', 'F', 'A', 'A3', 'F', 'A',   // 4–11  柜台 · 慢
    'B', 'B', 'A4', 'F', 'B', 'B',               // 12–17 加密
    'D', 'B', 'E', 'B',                          // 18–21 假动作
    'A', 'V', 'A', 'V',                          // 22–25 有人抢（教）
    'V', 'B', 'E', 'V',                          // 26–29 混着
    'V', 'B', 'V', 'V',                          // 30–33 最后几份
    'F',                                         // 34    收尾
  ];

  /* 困难谱：小节数一样，空位全填上；半拍、抢、假动作直接挨着。
     坏消息是：预告和落手之间仍然只有**一整拍**，半拍落点也一样——
     所以你没法靠「等两拍」混过去。 */
  const BARS_HARD = [
    'P', 'P', 'A', 'A3',                         // 0–3   两小节前奏就进
    'A', 'M', 'A3', 'HD', 'A', 'M', 'V2', 'A4',   // 4–11  柜台
    'B', 'M', 'B', 'HD', 'B', 'M',               // 12–17 加速
    'E', 'HD', 'D', 'M',                         // 18–21 假动作
    'V2', 'M', 'V', 'B', 'HD', 'V2',             // 22–27 有人抢
    'B', 'V2', 'V2', 'M', 'D', 'V2',             // 28–33 最后几份
    'A',                                          // 34    收尾也有一手
  ];

  const sections = [
    { name: 'intro',   bar: 0,  bars: 4,  layer: 0, label: '' },
    { name: 'counter', bar: 4,  bars: 8,  layer: 1, label: '柜台' },
    { name: 'dense',   bar: 12, bars: 6,  layer: 2, label: '加速' },
    { name: 'fake',    bar: 18, bars: 4,  layer: 2, label: '看手' },
    { name: 'rival',   bar: 22, bars: 12, layer: 3, label: '有人抢' },
    { name: 'outro',   bar: 34, bars: 1,  layer: 1, label: '' },
  ];

  /* ---- 由字母表展开成逐拍音频谱 ---- */
  function build(BARS){
    const score = [];        // { beat, kind, bar, inBar, pattern }
    const tears  = [];
    const strikes = [];      // 会落手的拍：slap / tock / far / shove

    BARS.forEach((p, bar) => {
      const pat = PATTERNS[p];
      if (!pat) throw new Error('未知拍型 ' + p + ' @ bar ' + bar);
      pat.forEach((cell, i) => {
        if (!cell) return;
        // 一个格子可以是单个音，也可以是 [音, [音, 偏移], ...]
        const items = Array.isArray(cell) ? cell : [cell];
        for (const item of items){
          const kind = Array.isArray(item) ? item[0] : item;
          const off  = Array.isArray(item) ? item[1] : 0;
          const e = { beat: bar * BAR + i + off, kind, bar, inBar: i + off, pattern: p };
          score.push(e);
          // tear / reach 都只是预告：撕贴纸的那一下、别人伸手的那一下。
          // 它们不落手，所以不能进 strikes —— 否则会被当成店员的一次取货。
          if (kind === 'tear') tears.push(e);
          else if (kind !== 'reach') strikes.push(e);
        }
      });
    });

    score.sort((a, b) => a.beat - b.beat);
    tears.sort((a, b) => a.beat - b.beat);
    strikes.sort((a, b) => a.beat - b.beat);
    score.forEach((e, i) => { e.index = i; });

    /* 每个落手拍对应一次「嘶」：找它前面最近的一次撕贴纸。
       假动作也一样要先撕 —— 只是撕完手是空的。
       这样「视觉上的抬手」和「听觉上的嘶」永远同时发生。
       困难谱允许半拍落点，但预告仍然必须正好早一整拍：
       谱面写错会在加载时直接报错，不会悄悄带进游戏。 */
    for (const s of strikes){
      let w = null;
      for (const t of tears){
        if (t.beat < s.beat) w = t;
        else break;
      }
      s.windTear = w;                 // 起手的那一拍
    }

    for (const s of strikes){
      if (s.kind === 'shove'){
        // 别人的手：预告是 reach，不是 tear
        const reach = score.find(e => e.kind === 'reach' &&
          Math.abs(e.beat - (s.beat - 1)) < 0.001);
        if (!reach) throw new Error('唰 没有落在 嘭 前一整拍 @ beat ' + s.beat);
      } else {
        if (!s.windTear || Math.abs((s.beat - s.windTear.beat) - 1) > 0.001){
          throw new Error('嘶 没有落在落手前一整拍 @ beat ' + s.beat +
            ' (' + s.kind + ')');
        }
      }
    }

    /* 撕下来的这张纸要么带着贴纸（真动作），要么是空的（假动作）。
       声音必须分开：**有贴纸的「嘶」亮，没贴纸的「嘶」闷**——
       这样在预告那一拍，闭着眼睛就知道这一下要不要按，不用等到啪 / 嗒。
       shove 不负责标记 armed：它的预告是 reach，和嘶的亮/闷无关。 */
    for (const s of strikes){
      if (s.kind !== 'shove' && s.windTear){
        s.windTear.armed = (s.kind !== 'tock');
      }
    }

    /* 落手拍按顺序轮流落在柜台的格子上，店员就这样一路走过去。
       这个数字必须和 bento.js 里的 BENTO_X 长度一致。 */
    const SLOT_COUNT = 5;

    /* 只有店员的手会落到柜台上。shove 是别人伸进来的手：
       它落在同一个便当上（同一格），不推进店员的走位。 */
    const clerkStrikes = [];
    let slotCounter = 0;

    for (const s of strikes){
      if (s.kind === 'shove'){
        const prev = clerkStrikes[clerkStrikes.length - 1];
        s.slot  = prev ? prev.slot : 0;
        s.clerk = false;
        if (prev) prev.contest = true;   // 这份便当后面还有人抢
      } else {
        s.slot  = slotCounter++ % SLOT_COUNT;
        s.clerk = true;
        clerkStrikes.push(s);
      }
    }

    /* 有人抢的那几下轮流是大妈 / 大叔，只影响画面 */
    const shoves = strikes.filter(s => s.kind === 'shove');
    shoves.forEach((s, i) => { s.who = (i % 2) ? 'uncle' : 'aunt'; });

    /* 每一拍 → 这一拍上发生的事（给音频调度用，避免每帧扫数组） */
    const AT = new Map();
    for (const e of score){
      if (!AT.has(e.beat)) AT.set(e.beat, []);
      AT.get(e.beat).push(e);
    }

    /* 要玩家按的拍：店员贴贴纸（slap）+ 别人伸手（shove）。
       tock / far 都不按。 */
    const targets = strikes.filter(s => s.kind === 'slap' || s.kind === 'shove');

    return {
      BARS, score, strikes: clerkStrikes, allStrikes: strikes,
      targets, shoves, tears, AT, SLOT_COUNT,
    };
  }

  const VARIANTS = {
    tutorial: build(BARS_TUTORIAL),
    normal:   build(BARS_NORMAL),
    hard:     build(BARS_HARD),
  };

  function sectionAtBeat(b){
    for (const s of sections){
      const start = s.bar * BAR;
      if (b >= start && b < start + s.bars * BAR) return s;
    }
    return sections[sections.length - 1];
  }

  const totalBars  = BARS_NORMAL.length;
  const totalBeats = totalBars * BAR;

  let variant = 'normal';
  const api = {
    BPM, BEAT, BAR, totalBars, totalBeats,
    PATTERNS, sections, sectionAtBeat,
    ...VARIANTS.normal,
    get variant(){ return variant; },

    /** 本局用哪张谱。关卡在 start() 前调用，然后重建自己的 TARGETS。 */
    use(name){
      variant = VARIANTS[name] ? name : 'normal';
      Object.assign(api, VARIANTS[variant]);
      return variant;
    },
  };

  return api;
})();
