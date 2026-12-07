/* ============================================================
   インターホン —— 家·第 2 关 · 夜（视频门铃）

   门不开。整关只隔着墙，用门边的对讲机应付门外的人。
   每个人按铃之后都会有一个「只有这一种人会有」的小声音：

     ピッ    宅配     扫描枪扫条码      → 下一拍点一下「応答」（空格）
     チャラ  管理人   钥匙串晃了一下    → 下一拍按住「通話」，听到「ツー」再松
     サラサラ 訪問販売 传单在包上蹭      → 下一拍什么都别按（假动作）
     mrrp    猫       项圈铃 + 低低一声  → 下一拍按 A，把猫按住

   本关的核心：**门铃是最响的一声，但门铃不告诉你该做什么。**
   门铃之后的那个小声音才是「是谁」。显示器同时给一张剪影确认。

   拍型表（一小节 4 拍，写的是动作拍）：
     T1    T · · ·          点一下（宅配）
     T2    · T · ·
     T3    · · T ·
     T4    · · · T
     T12   T T · ·
     T24   · T · T
     T34   · · T T
     T4x   T T T T          四连（困难）
     C1    C · · ·          按猫（A）
     C2    · C · ·
     C3    · · C ·
     C4    · · · C
     C12   C C · ·
     C24   · C · C
     H2    G · P ·          按住两拍（管理人）
     H3    G · · P          按住三拍
     H4    G · · ·          按住，跨到下一小节
     P1    P · · ·          承接 H4，在第 1 拍松
     S1    X · · ·          假动作（訪問販売）
     S2    · X · ·
     S12   X X · ·
     H2C4  G · P C          松手后一拍按猫
     H3C2  G C · P          长按中间按猫（困难；两只手）
     H4C2  G C · ·          跨小节长按 + 按猫
     P1C4  P · · C          跨小节松手后再按猫
     T2C4  · T · C
     C2T4  · C · T
     C2S4  · C · X
     S2C4  · X · C
     T12C4 T T · C
     C1T4  C · · T
     H2T4  G · P T          松手后再点
     F     · · · ·

   所有动作的提示音都在 beat - 1。松开的那一声「ツー」也在 beat - 1，
   所以听到「ツー」就松手。两个提示音撞在同一拍会在加载时报错。
   ============================================================ */
const CHART_INTERCOM = (() => {
  'use strict';

  const BPM  = 104;
  const BEAT = 60 / BPM;      // 0.577 秒
  const BAR  = 4;
  const LEAD = 1;

  const PATTERNS = {
    F:     [null, null, null, null],

    T1:    ['T', null, null, null],
    T2:    [null, 'T', null, null],
    T3:    [null, null, 'T', null],
    T4:    [null, null, null, 'T'],
    T12:   ['T', 'T', null, null],
    T24:   [null, 'T', null, 'T'],
    T34:   [null, null, 'T', 'T'],
    T4x:   ['T', 'T', 'T', 'T'],

    C1:    ['C', null, null, null],
    C2:    [null, 'C', null, null],
    C3:    [null, null, 'C', null],
    C4:    [null, null, null, 'C'],
    C12:   ['C', 'C', null, null],
    C24:   [null, 'C', null, 'C'],

    H2:    ['G', null, 'P', null],
    H3:    ['G', null, null, 'P'],
    H4:    ['G', null, null, null],
    P1:    ['P', null, null, null],

    S1:    ['X', null, null, null],
    S2:    [null, 'X', null, null],
    S12:   ['X', 'X', null, null],

    H2C4:  ['G', null, 'P', 'C'],
    H3C2:  ['G', 'C', null, 'P'],
    H4C2:  ['G', 'C', null, null],
    P1C4:  ['P', null, null, 'C'],
    T2C4:  [null, 'T', null, 'C'],
    C2T4:  [null, 'C', null, 'T'],
    C2S4:  [null, 'C', null, 'X'],
    S2C4:  [null, 'X', null, 'C'],
    T12C4: ['T', 'T', null, 'C'],
    C1T4:  ['C', null, null, 'T'],
    H2T4:  ['G', null, 'P', 'T'],
  };

  /* 教学谱：宅配 → 猫 → 管理人 → 推销，每种人先教两遍，后面空一整小节。
     跨小节长按和混段放在后半段；假铃的位置和普通谱一样离真判定点很远。
     32 小节，和普通谱一样长。 */
  const BARS_TUTORIAL = [
    'F',  'F',                                // 0–1   前奏
    'T2', 'F',                                // 2–3   宅配：点一下
    'C1', 'F',                                // 4–5   猫：按 A
    'T3', 'F',                                // 6–7
    'H2', 'F',                                // 8–9   管理人：按住
    'C2', 'F',                                // 10–11
    'S2', 'F',                                // 12–13 推销：别按
    'H4', 'P1',                               // 14–15 长按跨小节
    'F',  'F',                                // 16–17
    'S1', 'F',                                // 18–19 假铃
    'T24','F',                                // 20–21 两下
    'C3', 'F',                                // 22–23
    'T2', 'F',                                // 24–25
    'H2', 'F',                                // 26–27
    'C12','F',                                // 28–29 两只手一起按猫
    'T3', 'F',                                // 30–31 收尾
  ];

  /* 普通谱：先宅配、再管理人、再推销，最后混在一起。
     猫一直只是门口那一下，不跟长按抢手。 */
  const BARS_NORMAL = [
    'F',  'T2',                                 // 0–1   门铃第一次响
    'C1', 'T24',                                // 2–3   猫 + 宅配
    'C1', 'T3',                                 // 4–5
    'H2', 'T12',                                // 6–7   第一个管理人
    'C2', 'H3',                                 // 8–9
    'C1', 'T34',                                // 10–11
    'S2', 'S1',                                 // 12–13 推销：别按
    'H4', 'P1',                                 // 14–15 跨小节长按
    'T24', 'C3',                                // 16–17
    'S12', 'T2',                                // 18–19
    'H2', 'C4',                                 // 20–21
    'T2', 'H3',                                 // 22–23
    'S2', 'C12',                                // 24–25
    'T12', 'H2',                                // 26–27
    'T24', 'C2',                                // 28–29
    'T24', 'T3',                                // 30–31 收尾
  ];

  /* 困难谱：长按里塞猫（两只手）；松手那一拍就听见下一次门铃；
     推销的假铃和猫叠在同一小节，先不按、再按。 */
  const BARS_HARD = [
    'F',  'T2',                                 // 0–1
    'T24', 'C1',                                // 2–3
    'T4x', 'H3C2',                              // 4–5   长按里按猫
    'C2T4', 'T12C4',                            // 6–7
    'S2C4', 'T24',                              // 8–9
    'H4C2', 'P1C4',                             // 10–11 跨小节长按 + 猫
    'T4x', 'S12',                               // 12–13
    'T2C4', 'H2C4',                             // 14–15
    'T24', 'C2S4',                              // 16–17
    'H4C2', 'P1C4',                             // 18–19
    'C12', 'T4x',                               // 20–21
    'S2C4', 'T24',                              // 22–23
    'H3C2', 'T12C4',                            // 24–25
    'C1T4', 'T24',                              // 26–27
    'H2T4', 'C24',                              // 28–29
    'T4x', 'T3',                                // 30–31
  ];

  const sections = [
    { name: 'intro',    bar: 0,  bars: 4, label: '' },
    { name: 'delivery', bar: 4,  bars: 4, label: '門の外' },
    { name: 'manager',  bar: 8,  bars: 4, label: '門の外' },
    { name: 'sales',    bar: 12, bars: 4, label: '門の外' },
    { name: 'mixed',    bar: 16, bars: 8, label: '次々と' },
    { name: 'final',    bar: 24, bars: 8, label: '最後' },
  ];

  const totalBars  = BARS_NORMAL.length;
  const totalBeats = totalBars * BAR;

  /* 动作 → 预告音的种类。bell 那三种都带门铃，cat 不带。 */
  function cueKindOf(kind){
    return kind === 'tap' ? 'delivery'
         : kind === 'hold' ? 'manager'
         : kind === 'release' ? 'lineoff'
         : kind === 'fake' ? 'sales'
         : 'cat';
  }

  function build(BARS, opts){
    const allowCatInHold = !!(opts && opts.allowCatInHold);
    const minHold = 2;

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
                   : cell === 'C' ? 'cat'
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
    const cats     = score.filter(e => e.kind === 'cat');
    const fakes    = score.filter(e => e.kind === 'fake');

    /* ---- 预告音：每个动作提前一整拍 ---- */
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
        throw new Error('预告音撞拍：第 ' + c.bar + ' 小节，拍 ' + c.cue +
          '（' + prev.kind + ' / ' + c.kind + '）');
      }
      cueMap.set(c.cue, c);
    }

    /* ---- 按住配对 ---- */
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
      }
    }
    if (pending) throw new Error('第 ' + pending.bar + ' 小节的按住没有对应松开');

    /* 长按中间：除了松开，只允许（困难谱的）猫。空格和假铃都不许。 */
    for (const span of holdSpans){
      for (const e of score){
        if (e.beat > span.from && e.beat < span.to){
          if (e.kind === 'release') continue;
          if (e.kind === 'cat' && allowCatInHold) continue;
          throw new Error('第 ' + e.bar + ' 小节的 ' + e.kind +
            ' 落在第 ' + span.bar + ' 小节的长按中间');
        }
      }
    }

    /* 假铃附近不能有真的空格判定点：按下去会误伤到隔壁。 */
    for (const f of fakes){
      for (const e of score){
        if (e.kind === 'fake' || e.kind === 'cat') continue;
        if (Math.abs(e.beat - f.beat) < 1){
          throw new Error('第 ' + f.bar + ' 小节的假铃离 ' + e.kind +
            ' 太近（' + Math.abs(e.beat - f.beat) + ' 拍）');
        }
      }
    }

    /* 每一拍 → 这一拍上发生的事（音频调度用） */
    const AT = new Map();
    for (const e of score){
      if (!AT.has(e.beat)) AT.set(e.beat, []);
      AT.get(e.beat).push(e);
    }

    /* 真正的判定点：点 / 按住 / 松开 / 猫。假动作不入 targets。 */
    const targets = score.filter(e => e.kind !== 'fake');

    return {
      BARS, score, taps, holds, releases, cats, fakes,
      cues, cueMap, holdSpans, AT, targets,
    };
  }

  const VARIANTS = {
    tutorial: build(BARS_TUTORIAL),
    normal:   build(BARS_NORMAL),
    hard:     build(BARS_HARD, { allowCatInHold: true }),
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
