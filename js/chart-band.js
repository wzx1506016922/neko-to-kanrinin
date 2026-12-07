/* ============================================================
   合わせ —— 学校·第 2 关 · 放課後（軽音部）

   这一关的「背景音乐」就是谱：乐队排练的重音落在动作拍上，提示音是
   乐手自己的一个动作，永远提前一整拍。闭着眼也应该能打。

     カッカッ stick   鼓手用鼓棒互击（起拍）      → 下一拍拍一下包（空格）
     ジャーン strum   吉他扫一个和弦（进副歌）    → 下一拍按住，直到 ペタ
     ペタン  damp    手掌闷住弦（副歌收）         → 下一拍松手
     チュン  tuning  调弦（一根弦，没和弦）       → 下一拍只是拨一下闷弦（假），别动
     スカッ  scrape  闷弦上划一下（假动作的落点） → 不要按

   所以这一关的规矩和 半額 是同一条：
   **要你按的那一拍，前面一定有一个只属于它的预告音。**
   预告是哪种音，就决定下一拍是「点 / 按住 / 松开 / 别动」。

   拍型表（一小节 4 拍，写的是**动作拍**）：
     T1    T · · ·          点一下
     T2    · T · ·
     T3    · · T ·
     T4    · · · T
     T12   T T · ·
     T34   · · T T
     T24   · T · T          反拍两下
     T4x   T T T T          四连（困难）
     H1    G P · ·          按住 1 拍
     H2    G · P ·          按住 2 拍
     H3    G · · P          按住 3 拍
     H4    G · · ·          按住，跨到下一小节
     P1    P · · ·          承接 H4，在第 1 拍松
     P2    · P · ·          承接 H4，在第 2 拍松
     H1T3  G P · T          松手后再点一下
     H2T   G · P T          松手那一拍就听见下一次预告（困难）
     P1T3  P · T ·          跨小节长按松手后再点
     P2T4  · P · T
     X2    · · X ·          假动作（调弦 → 闷弦）
     XT3   X · T ·          先假后真
     F     · · · ·          空

   动作拍的提示音统一在 beat - 1：
     T → stick / G → strum / P → damp / X → tuning
   两个提示音撞在同一拍会在加载时直接报错。
   ============================================================ */
const CHART_BAND = (() => {
  'use strict';

  const BPM  = 110;
  const BEAT = 60 / BPM;      // 0.545 秒
  const BAR  = 4;
  const LEAD = 1;             // 提示音恒定提前一整拍

  const PATTERNS = {
    T1:  ['T', null, null, null],
    T2:  [null, 'T', null, null],
    T3:  [null, null, 'T', null],
    T4:  [null, null, null, 'T'],
    T12: ['T', 'T', null, null],
    T34: [null, null, 'T', 'T'],
    T24: [null, 'T', null, 'T'],
    T4x: ['T', 'T', 'T', 'T'],

    H1:  ['G', 'P', null, null],
    H2:  ['G', null, 'P', null],
    H3:  ['G', null, null, 'P'],
    H4:  ['G', null, null, null],
    P1:  ['P', null, null, null],
    P2:  [null, 'P', null, null],
    H1T3:['G', 'P', null, 'T'],
    H2T: ['G', null, 'P', 'T'],
    P1T3:['P', null, 'T', null],
    P2T4:[null, 'P', null, 'T'],

    X2:  [null, null, 'X', null],
    XT3: ['X', null, 'T', null],

    F:   [null, null, null, null],
  };

  /* 教学谱：点 / 按 / 松 / 假 四种动作各教一遍，每种后面留一整小节空拍。
     长按先教 3 拍，再教跨小节的 4 拍；最后才给两下和四连。
     32 小节，和普通谱一样长，只是把密的地方让出来。 */
  const BARS_TUTORIAL = [
    'F',  'X2',                                // 0–1   前奏：调弦（假），别动
    'T2', 'F',                                 // 2–3   点一下
    'T3', 'F',                                 // 4–5
    'H3', 'F',                                 // 6–7   按住 3 拍，听到ペタン再松
    'F',  'F',                                 // 8–9
    'H4', 'P1',                                // 10–11 长按跨小节
    'F',  'F',                                 // 12–13
    'XT3','F',                                  // 14–15 先假后真
    'T24','F',                                  // 16–17 两下
    'H2', 'F',                                  // 18–19
    'T34','F',                                  // 20–21
    'F',  'F',                                  // 22–23
    'H3', 'F',                                  // 24–25
    'F',  'F',                                  // 26–27
    'T24','F',                                  // 28–29
    'T1', 'F',                                  // 30–31 收尾：点一下
  ];

  /* 普通谱：一小节一个字母。改这串就是改这一关。 */
  const BARS_NORMAL = [
    'F',  'X2',                                 // 0–1   前奏：调弦，别动
    'T2', 'T24', 'H3', 'T24',                    // 2–5   合わせ
    'T34', 'H2', 'T12', 'XT3',                   // 6–9   先假后真
    'T24', 'H3', 'T34', 'H4',                    // 10–13 副歌：长按跨小节
    'P2T4', 'T24', 'H2', 'T34',                  // 14–17 松手，接回来
    'XT3', 'T12', 'H3', 'T24',                   // 18–21
    'H4', 'P1T3', 'T24', 'H2',                   // 22–25 最后一段副歌
    'T12', 'XT3', 'H3', 'T24',                    // 26–29
    'T24', 'T1',                                 // 30–31 收尾
  ];

  /* 困难谱：四连多了，长按 1 拍也有；松开的那一拍常常就是下一声预告。
     「先松手，下一拍马上再按住」—— 中间不给你喘气的小节。 */
  const BARS_HARD = [
    'F',  'T24',                                 // 0–1
    'T4x', 'H1T3', 'H3', 'T4x',                  // 2–5
    'H2T', 'T4x', 'H1T3', 'XT3',                 // 6–9
    'T4x', 'H2', 'T4x', 'H4',                    // 10–13
    'P2T4', 'T4x', 'H1T3', 'XT3',                // 14–17
    'T24', 'H3', 'T4x', 'H1T3',                  // 18–21
    'H4', 'P1T3', 'T4x', 'H2T',                  // 22–25
    'T4x', 'XT3', 'H1T3', 'H4',                  // 26–29
    'P1T3', 'T1',                                // 30–31
  ];

  const sections = [
    { name: 'intro',  bar: 0,  bars: 2,  label: '' },
    { name: 'first',  bar: 2,  bars: 8,  label: '合わせ' },
    { name: 'chorus', bar: 10, bars: 4,  label: 'サビ' },
    { name: 'break',  bar: 14, bars: 4,  label: '間奏' },
    { name: 'again',  bar: 18, bars: 8,  label: 'もう一回' },
    { name: 'final',  bar: 26, bars: 6,  label: '最後' },
  ];

  const totalBars  = BARS_NORMAL.length;
  const totalBeats = totalBars * BAR;

  function cueKindOf(kind){
    return kind === 'tap' ? 'stick'
         : kind === 'hold' ? 'strum'
         : kind === 'release' ? 'damp'
         : 'tuning';
  }

  /* ---- 由字母表展开成逐拍谱 ---- */
  function build(BARS, opts){
    const allowClash = !!(opts && opts.allowClash);
    const minHold = allowClash ? 1 : 2;

    const score = [];
    BARS.forEach((p, bar) => {
      const pat = PATTERNS[p];
      if (!pat) throw new Error('未知拍型 ' + p + ' @ bar ' + bar);
      pat.forEach((cell, i) => {
        if (!cell) return;
        const kind = cell === 'T' ? 'tap'
                   : cell === 'G' ? 'hold'
                   : cell === 'P' ? 'release'
                   : cell === 'X' ? 'fake'
                   : null;
        if (!kind) throw new Error('未知格子 ' + cell + ' @ bar ' + bar);
        score.push({
          beat: bar * BAR + i, kind, cell, bar, inBar: i, pattern: p,
        });
      });
    });
    score.sort((a, b) => a.beat - b.beat);

    const taps     = score.filter(e => e.kind === 'tap');
    const holds    = score.filter(e => e.kind === 'hold');
    const releases = score.filter(e => e.kind === 'release');
    const fakes    = score.filter(e => e.kind === 'fake');

    /* ---- 提示音：每个动作提前 LEAD 拍，四类音各管一种动作 ---- */
    const cues = score.map(e => ({
      cue: e.beat - LEAD,
      at: e.beat,
      kind: cueKindOf(e.kind),
      cell: e.kind,
      bar: e.bar,
      inBar: e.inBar,
    }));

    const cueMap = new Map();
    for (const c of cues){
      if (cueMap.has(c.cue)){
        const prev = cueMap.get(c.cue);
        throw new Error('提示音撞拍：第 ' + c.bar + ' 小节，拍 ' + c.cue +
          '（' + prev.kind + ' / ' + c.kind + '）');
      }
      cueMap.set(c.cue, c);
    }

    /* ---- 长按配对：G 开、P 合；中间不许有别的动作 ---- */
    const holdSpans = [];
    let pending = null;
    for (const e of score){
      if (e.kind === 'hold'){
        if (pending) throw new Error('连续两个按住 @ beat ' + e.beat);
        pending = e;
      } else if (e.kind === 'release'){
        if (!pending) throw new Error('松开没有对应的按住 @ beat ' + e.beat);
        if (e.beat - pending.beat < minHold){
          throw new Error('第 ' + pending.bar + ' 小节的按住只有 ' +
            (e.beat - pending.beat) + ' 拍（下限 ' + minHold + '）');
        }
        holdSpans.push({
          from: pending.beat, to: e.beat,
          bar: pending.bar, endBar: e.bar,
        });
        pending = null;
      } else if (pending && e.beat > pending.beat){
        throw new Error('第 ' + e.bar + ' 小节的动作落在长按中间');
      }
    }
    if (pending) throw new Error('第 ' + pending.bar + ' 小节的按住没有对应松开');

    if (allowClash){
      // 困难谱允许「松开那一拍就是下一声预告」，普通谱不许
    } else {
      for (const span of holdSpans){
        const clash = cues.find(c => c.at > span.from && c.cue === span.to);
        if (clash){
          throw new Error('第 ' + clash.bar + ' 小节的提示音压在第 ' +
            span.endBar + ' 小节的松开上');
        }
      }
    }

    /* 长按中间的动作检查已覆盖 score 的 tap/fake；这里再保险一次 */
    for (const span of holdSpans){
      for (const e of score){
        if (e.beat > span.from && e.beat < span.to && e.kind !== 'release'){
          throw new Error('第 ' + e.bar + ' 小节的动作落在长按中间');
        }
      }
    }

    /* 每一拍 → 这一拍上发生的事（给音频调度用） */
    const AT = new Map();
    for (const e of score){
      if (!AT.has(e.beat)) AT.set(e.beat, []);
      AT.get(e.beat).push(e);
    }

    /* 真正的判定点：点 / 按住 / 松开。假动作不入 targets。 */
    const targets = score.filter(e => e.kind !== 'fake');

    return {
      BARS, score, taps, holds, releases, fakes,
      cues, cueMap, holdSpans, AT, targets,
    };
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

  let variant = 'normal';
  const api = {
    BPM, BEAT, BAR, LEAD, totalBars, totalBeats,
    PATTERNS, sections, sectionAtBeat,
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
