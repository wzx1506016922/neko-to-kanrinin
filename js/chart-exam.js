/* ============================================================
   カンニング —— 考试（第三关）· v4

   你不是「按下去抄」，你是**一直在抄**，按下去是为了**停**。

   铁的规则：**提示音永远提前一整拍**（LEAD = 1 拍 = 0.6 秒）。
   听到声音，下一拍才动手。这样才不是反应游戏。

     ガタ knockLow   老师的椅子往后一推   → 下一拍**按住**，一直按到 ペラ
     コン knockHigh  同桌的铅笔敲桌面     → 下一拍**点一下**，松手就完
     ペラ flip       卷子翻回去           → 下一拍松开

   两种障碍是两种**手感**，不是同一个动作按多久：
     同桌瞥一眼 = 单拍，点一下，笔马上回来
     老师盯着你 = 长按，手压住不能动，等她转回去
   所以单拍和好几秒在按下去的那一瞬间就能分开，不用等。

   谱面格子（写的是「动作拍」，不是「提示拍」）：
     G  ガタ → 这一拍按下，按住
     P  ペラ → 这一拍松开（只跟 G 配对）
     K  コン → 这一拍点一下（不判松开）

   ---- 困难谱的坏消息 ----
   按住的时间不再固定 3～5 拍：1 / 2 / 3 / 4 / 5 拍都有。
   更麻烦的是**ペラ 和下一声 ガタ 会压在同一拍**：
   你在松开的那一拍就听见老师又推椅子了，下一拍必须马上再压住。
   中间没有空小节，四连也直接贴着长按。
   （普通谱不允许这种挤压；困难谱的 build() 明确放行。）
   ============================================================ */
const CHART_EXAM = (() => {
  'use strict';

  const BPM  = 100;
  const BEAT = 60 / BPM;      // 0.6 秒
  const BAR  = 4;
  const LEAD = 1;             // 提示音提前几拍：恒定一拍

  const PATTERNS = {
    // —— 老师：木头低音 → 按住 ——
    H1: ['G',    'P',  null, null],   // 按一拍（困难）
    H2: ['G',    null, 'P',  null],   // 按两拍（困难）
    H3: ['G',    null, null, 'P' ],   // 按三拍
    H4: ['G',    null, null, null],   // 按四拍，P 在下一小节
    P1: ['P',    null, null, null],   // 承接 H4
    P2: [null,   'P',  null, null],   // 承接 H4，晚一拍松 → 按五拍

    // —— 同桌：干击高音 → 点一下 ——
    T1: ['K',    null, null, null],   // 一拍一下
    T2: ['K',    null, 'K',  null],   // 两下
    T3: [null,   'K',  null, 'K' ],   // 后半拍的两下
    T4: ['K',    'K',  'K',  'K' ],   // 四连
    T5: [null,   null, 'K',  null],   // 落在第 3 拍
    T6: [null,   'K',  null, null],   // 落在第 2 拍

    // —— 困难专用：把手忙脚乱接起来 ——
    // 按一拍 → 点一下：松开那一拍就是下一次 コン 的提示拍
    X:  ['G',    'P',  'K',  null],
    // 两个一拍长的按住紧挨着：松开 = 下一声 ガタ 的提示拍
    R:  ['G',    'P',  'G',  'P' ],

    F:  [null, null, null, null],
  };

  /* 教学谱：三种动作分开教，每种后面留一整小节空拍。
     先「按住 3 拍」、再「点一下」、再「两下」，然后才教跨小节长按和四连。
     32 小节，和普通谱一样长；难的地方（H1/H2/T4x 挤压）全留给困难谱。 */
  const BARS_TUTORIAL = [
    'F',  'F',                        // 0–1   前奏
    'H3', 'F',                        // 2–3   老师停三拍：按住，数到ペラ
    'T5', 'F',                        // 4–5   同桌：点一下
    'T1', 'F',                        // 6–7
    'T2', 'F',                        // 8–9   两下
    'F',  'F',  'F',  'F',            // 10–13 喘口气
    'H4', 'P1',                       // 14–15 长按跨小节，在下一小节第 1 拍松
    'F',  'F',                        // 16–17
    'T4', 'F',                        // 18–19 四连
    'H3', 'F',                        // 20–21
    'T5', 'F',                        // 22–23
    'F',  'F',                        // 24–25
    'H3', 'F',                        // 26–27
    'F',  'F',                        // 28–29
    'T1', 'F',                        // 30–31 收尾：点一下
  ];

  /* 普通谱：一小节一个字母。改这串就是改关卡。 */
  const BARS_NORMAL = [
    'F',  'F',                                  // 0–1   前奏：笔声和底鼓，先数清一拍
    'H3', 'F',  'T5', 'H3',                     // 2–5   老师停三拍 → 同桌点一下 → 又停
    'T6', 'T1', 'T2', 'T4',                     // 6–9   同桌：单拍 → 两下 → 四连
    'F',  'H3', 'T5', 'F',                      // 10–13 两种混着
    'H4', 'P1', 'T2', 'T4',                     // 14–17 老师下来：按四拍，然后连点
    'F',  'H3', 'T5', 'H3',                     // 18–21
    'T3', 'T2', 'T4', 'F',                      // 22–25
    'H4', 'P2', 'T2', 'T4',                     // 26–29 最后一次长按
    'F',  'F',                                  // 30–31 收尾
  ];

  /* 困难谱：小节数一样，身体里没有空小节。
     长按长度从 1 拍到 5 拍；每次松开都可能正好是下一声 ガタ 的提示拍。
     最后一行仍然收在单拍上，让最后一下是「点」，不是喘气。 */
  const BARS_HARD = [
    'F',  'F',                                  // 0–1   留两小节前奏
    'H2', 'T5', 'H3', 'T4',                     // 2–5   按两拍 → 点 → 按三拍 → 四连
    'T2', 'H1', 'T4', 'T3',                     // 6–9   一拍长按夹在中间
    'H4', 'P1', 'T4', 'T5',                     // 10–13 四拍长按，松手就接四连
    'H2', 'T2', 'H3', 'T2',                     // 14–17
    'H1', 'T2', 'R',  'T2',                     // 18–21 两个一拍按住连打
    'H3', 'X',  'H2', 'T4',                     // 22–25 按 → 松 → 点，贴着来
    'H4', 'P2', 'T4', 'H1',                     // 26–29 五拍长按；松开就四连
    'T4', 'T2',                                 // 30–31 收尾四连 + 两下
  ];

  const sections = [
    { name: 'intro',  bar: 0,  bars: 2, label: '' },
    { name: 'first',  bar: 2,  bars: 4, label: '第一次抄' },
    { name: 'desk',   bar: 6,  bars: 4, label: '同桌' },
    { name: 'mix',    bar: 10, bars: 4, label: '两种都来了' },
    { name: 'walk',   bar: 14, bars: 4, label: '老师下来了' },
    { name: 'final',  bar: 18, bars: 8, label: '最后几题' },
    { name: 'outro',  bar: 26, bars: 6, label: '' },
  ];

  const totalBars  = BARS_NORMAL.length;
  const totalBeats = totalBars * BAR;

  /* ---- 一张谱展开成逐拍「动作」+ 提示音 + 长按段 ---- */
  function build(BARS, opts){
    const allowClash = !!(opts && opts.allowClash);

    const score = [];
    BARS.forEach((p, bar) => {
      const pat = PATTERNS[p];
      if (!pat) throw new Error('未知拍型 ' + p + ' @ bar ' + bar);
      pat.forEach((cell, i) => {
        if (!cell) return;
        const kind = cell === 'P' ? 'up' : 'down';
        const who  = cell === 'K' ? 'mate' : 'teacher';
        score.push({
          beat: bar * BAR + i, kind, cell, who,
          tap: cell === 'K', bar, inBar: i, pattern: p,
        });
      });
    });
    score.sort((a, b) => a.beat - b.beat);

    const targets = score;
    const downs = score.filter(e => e.kind === 'down' && !e.tap);
    const taps  = score.filter(e => e.tap);
    const ups   = score.filter(e => e.kind === 'up');

    /* ---- 提示音：每个动作提前 LEAD 拍 ---- */
    const cues = score.map(e => ({
      cue: e.beat - LEAD,
      at: e.beat,
      kind: e.kind,
      who: e.who,
      cell: e.cell,
      tap: e.tap,
      bar: e.bar,
      inBar: e.inBar,
    }));

    const cueMap = new Map();
    for (const c of cues){
      if (cueMap.has(c.cue)) throw new Error('提示音撞拍：第 ' + c.bar + ' 小节，拍 ' + c.cue);
      cueMap.set(c.cue, c);
    }

    /* ---- 长按的时间段（画面 + 判定配对） ---- */
    const holdSpans = [];
    for (const d of downs){
      const u = ups.find(e => e.beat > d.beat);
      if (!u) throw new Error('第 ' + d.bar + ' 小节的 ガタ 没有对应的 ペラ');
      holdSpans.push({ from: d.beat, to: u.beat, who: d.who, bar: d.bar });
    }
    for (const u of ups){
      const span = holdSpans.find(s => s.to === u.beat);
      if (!span) throw new Error('第 ' + u.bar + ' 小节的 ペラ 前面没有按住');
      // 按住的时候不能再写一个独立的按下 / 点上（单键做不出这个动作）
      const inside = score.find(e =>
        e.beat > span.from && e.beat < span.to && (e.kind === 'down' || e.tap));
      if (inside) throw new Error('第 ' + inside.bar + ' 小节的动作落在长按中间');
      // 普通谱不允许「松开声 = 下一声提示」；困难谱故意要这个挤压
      if (!allowClash){
        const clash = cues.find(c => c.at > span.from && c.cue === u.beat);
        if (clash) throw new Error('第 ' + clash.bar + ' 小节的提示音压在第 ' + u.bar + ' 小节的松开上');
      }
    }
    // 反过来：不能有「按下」被另一段长按包住（上面的 inside 已覆盖 pressing）
    for (const span of holdSpans){
      for (const d of downs){
        if (d.beat > span.from && d.beat < span.to){
          throw new Error('第 ' + d.bar + ' 小节的 ガタ 落在上一段长按中间');
        }
      }
    }

    return { BARS, score, targets, downs, taps, ups, cues, cueMap, holdSpans };
  }

  const VARIANTS = {
    tutorial: build(BARS_TUTORIAL),
    normal:   build(BARS_NORMAL),
    hard:     build(BARS_HARD, { allowClash: true }),
  };

  function sectionAtBeat(b){
    for (const s of sections){
      const start = s.bar * BAR;
      if (b >= start && b < start + s.bars * BAR) return s;
    }
    return sections[sections.length - 1];
  }

  /** 这一拍的手应该压着吗（菜单 / 定格用）：长按整段，单拍按一下的后半拍 */
  function stoppedAt(b){
    for (const s of api.holdSpans){
      if (b >= s.from - 0.02 && b < s.to - 0.02) return true;
    }
    for (const t of api.taps){
      if (b >= t.beat - 0.02 && b < t.beat + 0.75) return true;
    }
    return false;
  }

  let variant = 'normal';
  const api = {
    BPM, BEAT, BAR, LEAD, totalBars, totalBeats,
    PATTERNS, sections, sectionAtBeat, stoppedAt,
    ...VARIANTS.normal,
    get variant(){ return variant; },

    /** 本局用哪张谱。关卡在 start() 前调用，然后重建目标和长按配对。 */
    use(name){
      variant = VARIANTS[name] ? name : 'normal';
      Object.assign(api, VARIANTS[variant]);
      return variant;
    },
  };

  return api;
})();
