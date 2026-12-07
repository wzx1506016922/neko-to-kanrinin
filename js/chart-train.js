/* ============================================================
   終電 —— 社会·第四关（终电 · 猫在通勤包里）

   猫为核心：车晃、猫叫、查票，三种麻烦都落在同一只手上。
   提示音一律提前一整拍（和超市 / 考试同一条规矩）：

     ニャ   meow   猫叫一声            → pat    拍一下包
     ガタン jolt   硬晃一下，包往外滑  → steady 扶住往边上滑的包
     ズドン swayL  车身往左压，包向右荡 → swayL  按 D 撑住右边
     ザザッ swayR  车身往右压，包向左荡 → swayR  按 A 撑住左边
     ピッ   punch  乘务员开始查票      → down   按住包盖
     カタッ door   他走过、门关上      → up     松手
     フーッ roll   猫只是翻了个身（假） → 不动
     カタ   rock   轻晃，包没滑（假）   → 不动

   谱面格子写的是**动作拍**（不是提示拍），提示音在动作前一整拍。
   所以每个格子可以直接画在「手要落下的那一拍」。

   ---- 困难谱的坏消息 ----
   1. 按住变长：4～5 拍，中间猫隔着包布叫（闷喵），松手就错；
   2. 半拍落点：pat / steady 出现在 1.5 拍上（提示音仍在半拍前）；
   3. 16–19 小节钻隧道，轨道底鼓抽掉，只剩你要听的那几个音；
   4. 左右压的车晃更多（12 次），A/D 要连着跟，普通谱只有 10 次。
   ============================================================ */
const CHART_TRAIN = (() => {
  'use strict';

  const BPM  = 104;
  const BEAT = 60 / BPM;          // ≈ 0.577 秒
  const BAR  = 4;
  const LEAD = 1;                 // 提示音提前几拍：恒定一拍

  /* 每个动作对应的预告音 */
  const ACTION_CUE = {
    pat:    'meow',
    steady: 'jolt',
    swayL:  'swayL',
    swayR:  'swayR',
    down:   'punch',
    up:     'door',
  };

  /* 一格可以是：
       'pat'               —— 这一拍拍一下
       ['pat', 0.5]        —— 这一拍再往后半拍（困难专用）
       'roll' / 'rock'     —— 只出声、没有动作的假动作
       null                —— 空 */
  const PATTERNS = {
    F:  [null, null, null, null],
    N:  ['pat', null, null, null],      // 猫叫在前一拍
    N2: [null, 'pat', null, null],
    N3: [null, null, 'pat', null],
    NN: ['pat', null, 'pat', null],
    S:  ['steady', null, null, null],   // 大晃在前一拍
    S3: [null, null, 'steady', null],
    SS: ['steady', null, 'steady', null],
    NS: ['steady', null, 'pat', null],  // 先扶包、再拍猫（相隔两拍）
    SN: ['pat', null, 'steady', null],

    // ---- 方向晃：车身往左压 → 按 D；往右压 → 按 A ----
    L:  ['swayL', null, null, null],
    L3: [null, null, 'swayL', null],
    R:  ['swayR', null, null, null],
    R3: [null, null, 'swayR', null],
    LR: ['swayL', null, 'swayR', null],
    LP: ['swayL', null, 'pat', null],   // 先撑住、再拍猫
    RP: ['swayR', null, 'pat', null],
    PR: ['pat', null, 'swayR', null],   // 先拍猫、再撑住

    M:  ['roll', null, null, null],     // 假：猫翻身
    K:  ['rock', null, null, null],     // 假：轻晃
    MN: ['roll', null, 'pat', null],    // 翻身之后紧接一声真猫叫
    C:  ['down', null, 'up', null],     // 按住两拍（ピッ → カタッ）
    C3: ['down', null, null, 'up'],     // 按住三拍
    C4: ['down', null, null, null],     // 按住四拍（困难；松手在下一小节的 P）
    CX: ['down', null, ['struggle', 0], null], // 长按中间猫在包里抗议（假：不能松）
    P1: ['up', null, null, null],
    P2: [null, 'up', null, null],

    // ---- 困难专用 ----
    NQ: [null, ['pat', 0.5], null, null],      // 半拍落点 1.5
    SQ: [null, ['steady', 0.5], null, null],
  };

  /* 教学谱：一种麻烦教两下，后面留一整小节空拍。
     猫叫 → 车晃（左右各一次）→ 假动作 → 查票（2 拍、3 拍）→ 混段。
     32 小节，和普通谱一样长；半拍落点和长按里的反叫都不在教学里。 */
  const BARS_TUTORIAL = [
    'F',  'F',  'N',  'F',                      // 0–3   前奏；猫叫
    'N',  'F',  'F',  'F',                      // 4–7
    'L',  'F',  'R',  'F',                      // 8–11  车晃：左一次、右一次
    'M',  'F',  'K',  'F',                      // 12–15 假动作：翻身 / 轻晃
    'F',  'F',  'F',  'F',                      // 16–19 喘口气
    'C',  'F',  'C3', 'F',                      // 20–23 查票：按住 2 拍 / 3 拍
    'N',  'F',  'SS', 'F',                      // 24–27 猫叫；连着扶两下
    'C',  'F',  'F',  'F',                      // 28–31 最后一张票
  ];

  /* 普通谱：一小节一个字母。32 小节。 */
  const BARS_NORMAL = [
    'F',  'F',  'N',  'F',                      // 0–3   前奏；第 2 小节第一声猫叫
    'N',  'N3', 'NN', 'N2',                     // 4–7   回话
    'L',  'R3', 'LR', 'L3',                     // 8–11  车晃进门：一左一右先教会
    'M',  'K',  'MN', 'LP',                     // 12–15 两个假动作；先撑再拍
    'PR', 'SS', 'F',  'F',                      // 16–19
    'F',  'F',  'C',  'N',                      // 20–23 第一次查票
    'R',  'C',  'LP', 'PR',                     // 24–27
    'SS', 'C',  'N',  'F',                      // 28–31 最后一次查票
  ];

  /* 困难谱：同样 32 小节，几乎没有空档；方向晃从 8 次加到 12 次。 */
  const BARS_HARD = [
    'F',  'N',  'L',  'R3',                     // 0–3   一小节前奏就进
    'NN', 'LP', 'PR', 'NQ',                     // 4–7
    'CX', 'P2', 'L',  'LP',                     // 8–11 五拍长按，中间猫反叫
    'C3', 'N3', 'R3', 'LP',                     // 12–15
    'SQ', 'NQ', 'CX', 'P2',                     // 16–19 钻隧道：底鼓抽掉，又一记反叫
    'R',  'PR', 'C',  'M',                      // 20–23
    'K',  'LP', 'RP', 'SQ',                     // 24–27
    'NQ', 'C3', 'N3', 'F',                      // 28–31
  ];

  const sectionsNormal = [
    { name: 'intro',   bar: 0,  bars: 4,  label: '' },
    { name: 'call',    bar: 4,  bars: 4,  label: '猫叫' },
    { name: 'sway',    bar: 8,  bars: 4,  label: '车晃' },
    { name: 'fake',    bar: 12, bars: 6,  label: '看包' },
    { name: 'breath',  bar: 18, bars: 4,  label: '' },
    { name: 'conductor', bar: 22, bars: 4, label: '查票' },
    { name: 'final',   bar: 26, bars: 6,  label: '' },
  ];
  const sectionsHard = [
    { name: 'intro',   bar: 0,  bars: 2,  label: '' },
    { name: 'call',    bar: 2,  bars: 4,  label: '猫叫' },
    { name: 'mix',     bar: 6,  bars: 4,  label: '混着来' },
    { name: 'conductor', bar: 10, bars: 4, label: '查票' },
    { name: 'hard',    bar: 14, bars: 2,  label: '半拍' },
    { name: 'tunnel',  bar: 16, bars: 4,  label: '隧道' },   // 底鼓抽掉、窗外全黑
    { name: 'fake',    bar: 20, bars: 4,  label: '看包' },
    { name: 'final',   bar: 24, bars: 8,  label: '' },
  ];

  const totalBars  = BARS_NORMAL.length;
  const totalBeats = totalBars * BAR;

  function build(BARS, sections){
    const actions = [];
    const fakes   = [];
    const cues    = [];

    BARS.forEach((p, bar) => {
      const pat = PATTERNS[p];
      if (!pat) throw new Error('未知拍型 ' + p + ' @ bar ' + bar);
      pat.forEach((cell, i) => {
        if (!cell) return;
        const kind = typeof cell === 'string' ? cell : cell[0];
        const off  = typeof cell === 'string' ? 0 : cell[1];
        const beat = bar * BAR + i + off;

        if (kind === 'roll' || kind === 'rock' || kind === 'struggle'){
          const e = { beat, kind, bar, inBar: i + off, pattern: p };
          fakes.push(e);
          cues.push({ cue: beat, at: beat, cueKind: kind, actionKind: null,
                      fake: true, bar, action: null });
          return;
        }

        const cueKind = ACTION_CUE[kind];
        if (!cueKind) throw new Error('未知动作 ' + kind + ' @ bar ' + bar);
        const e = { beat, kind, bar, inBar: i + off, pattern: p };
        actions.push(e);
        cues.push({ cue: beat - LEAD, at: beat, cueKind, actionKind: kind,
                    fake: false, bar, action: e });
      });
    });

    actions.sort((a, b) => a.beat - b.beat);
    fakes.sort((a, b) => a.beat - b.beat);
    cues.sort((a, b) => a.cue - b.cue);

    /* ---- 提示音：同一拍不能有两声，也不能压在另一个动作上 ---- */
    const cueMap = new Map();
    for (const c of cues){
      if (cueMap.has(c.cue))
        throw new Error('提示音撞拍：bar ' + c.bar + ' beat ' + c.cue);
      cueMap.set(c.cue, c);
    }
    const actMap = new Map();
    for (const a of actions){
      if (actMap.has(a.beat))
        throw new Error('动作撞拍：bar ' + a.bar + ' beat ' + a.beat);
      actMap.set(a.beat, a);
    }
    for (const c of cues){
      if (actMap.has(c.cue))
        throw new Error('提示音压在一个动作上：bar ' + c.bar + ' beat ' + c.cue);
    }

    /* ---- 长按：down / up 按顺序配对，中间不能夹别的动作 ---- */
    const spans = [];
    let open = null;
    for (const a of actions){
      if (a.kind === 'down'){
        if (open) throw new Error('两个 press 连着来，没有松手：bar ' + a.bar);
        open = a;
      } else if (a.kind === 'up'){
        if (!open) throw new Error('松手前面没有按住：bar ' + a.bar);
        spans.push({ from: open.beat, to: a.beat, down: open, up: a, bar: open.bar });
        open = null;
      } else if (open){
        throw new Error('长按中间夹了动作 ' + a.kind + '：bar ' + a.bar);
      }
    }
    if (open) throw new Error('最后一个 press 没有松手：bar ' + open.bar);
    /* 翻身、轻晃这种「手上没事」的假动作不能藏在长按里；
       但「闷喵」正是为了长按中间那一下（放掉就错），要允许 */
    for (const s of spans){
      for (const f of fakes){
        if (f.kind !== 'struggle' && f.beat > s.from && f.beat < s.to)
          throw new Error('假动作落在长按中间：bar ' + f.bar);
      }
    }

    const downs = actions.filter(a => a.kind === 'down');
    const ups   = actions.filter(a => a.kind === 'up');
    const taps  = actions.filter(a => a.kind === 'pat' || a.kind === 'steady' ||
                                          a.kind === 'swayL' || a.kind === 'swayR');

    return { BARS, sections, actions, taps, downs, ups, fakes, cues, cueMap, actMap, spans };
  }

  const VARIANTS = {
    tutorial: build(BARS_TUTORIAL, sectionsNormal),
    normal:   build(BARS_NORMAL,   sectionsNormal),
    hard:     build(BARS_HARD,     sectionsHard),
  };

  function sectionAtBeat(b){
    const secs = api.sections;
    for (const s of secs){
      const start = s.bar * BAR;
      if (b >= start && b < start + s.bars * BAR) return s;
    }
    return secs[secs.length - 1];
  }
  function sectionNameAt(b){ return sectionAtBeat(b) ? sectionAtBeat(b).name : ''; }

  /** 这一拍上，「按住」应该压着吗（画面用） */
  function holdingAt(b){
    for (const s of api.spans){
      if (b >= s.from - 0.02 && b < s.to - 0.02) return s;
    }
    return null;
  }

  let variant = 'normal';
  const api = {
    BPM, BEAT, BAR, LEAD, totalBars, totalBeats,
    PATTERNS, ACTION_CUE,
    sectionAtBeat, sectionNameAt, holdingAt,
    ...VARIANTS.normal,
    get variant(){ return variant; },

    use(name){
      variant = VARIANTS[name] ? name : 'normal';
      Object.assign(api, VARIANTS[variant]);
      return variant;
    },
  };

  return api;
})();
