/* ============================================================
   谱面层 —— 一关的全部内容都在这里
   改关卡只改这个文件：段落、事件、每种信号的判定位置。

   时间单位：拍。1 小节 = 4 拍，110 BPM → 1 拍 0.545 秒。

   一个事件的固定结构：
     第 N 小节第 2~3 拍   猫做前置动作（2 拍）
     第 N 小节第 4 拍     「喵」
     第 N+1 小节第 1 拍   玩家开始执行

   占位长度：
     tap   1 小节（打一下就结束）
     four  2 小节（四连占满整个 N+1 小节）
     third 2 小节（判定在第 N+1 小节第 3 拍，结束得晚）

   所以 tap 可以一小节一个，four / third 必须隔两小节。

   ---- 教学 / 普通 / 困难是三张谱 ----
   拍长、总小节数、段落完全一样。教学不是「普通谱换个宽窗口」，
   它自己有一张谱：每种信号先单独出现，中间留一整小节空拍；
   普通谱是正式的第一张，困难谱再加密，外加一个只属于这一关的坏消息：
     困难的家：隔壁的猫也会叫（闷喵 / mute）。声音是闷的、低的，
               猫自己不动——听到闷声，下一拍别按。
   ============================================================ */
const CHART = (() => {
  'use strict';

  const BPM  = 110;
  const BEAT = 60 / BPM;
  const BAR  = 4;

  const SIGNALS = {
    tap:   { name: '追毛', targets: [0] },
    four:  { name: '四连', targets: [0, 1, 2, 3] },
    third: { name: '拦截', targets: [2] },
    // 假信号：只有一声闷喵，没有判定点。猫不摆姿势（见 chartPoseAt 跳过 fake）
    mute:  { name: '闷喵', targets: [], fake: true },
  };

  const sections = [
    { name: 'intro',   bar: 0,  bars: 2, layer: 1, label: '' },
    { name: 'fur',     bar: 2,  bars: 4, layer: 2, label: '追毛' },
    { name: 'four',    bar: 6,  bars: 6, layer: 3, label: '四连' },
    { name: 'wall',    bar: 12, bars: 8, layer: 3, label: '拦截' },
    { name: 'mix',     bar: 20, bars: 6, layer: 4, label: '混在一起' },
    { name: 'manager', bar: 26, bars: 4, layer: 0, label: '有人上楼' },
    { name: 'finale',  bar: 30, bars: 4, layer: 4, label: '关门了' },
  ];

  /* ---- 教学谱 ----
     每种信号先各来两下，中间空一小节；等手跟上了，才在混段把三样拼一次。
     闷喵是困难谱的坏消息，教学不教它——教学谱里没有假信号。 12 个事件。 */
  const TUTORIAL = [
    { bar: 2,  signal: 'tap' },
    { bar: 4,  signal: 'tap' },
    { bar: 6,  signal: 'four' },
    { bar: 8,  signal: 'four' },
    { bar: 12, signal: 'third' },
    { bar: 14, signal: 'third' },
    { bar: 20, signal: 'four' },
    { bar: 22, signal: 'third' },
    { bar: 24, signal: 'tap' },
    { bar: 30, signal: 'tap' },
    { bar: 31, signal: 'tap' },
    { bar: 32, signal: 'tap' },
  ];

  /* ---- 普通谱 ---- */
  const NORMAL = [
    /***** 追毛：一小节一次 *****/
    { bar: 2,  signal: 'tap' },
    { bar: 3,  signal: 'tap' },
    { bar: 4,  signal: 'tap' },
    { bar: 5,  signal: 'tap' },

    /***** 四连：每次占两小节 *****/
    { bar: 6,  signal: 'four' },
    { bar: 8,  signal: 'four' },
    { bar: 10, signal: 'four' },

    /***** 拦截：猫跑到墙边，等到第 3 拍才出手；每次占两小节 *****/
    { bar: 12, signal: 'third' },
    { bar: 14, signal: 'third' },
    { bar: 16, signal: 'third' },
    { bar: 18, signal: 'third' },

    /***** 混在一起 *****/
    { bar: 20, signal: 'four' },
    { bar: 22, signal: 'third' },
    { bar: 24, signal: 'tap' },

    /***** 26~29 小节：管理人上楼，没有任何事件，任何输入都算出声 *****/

    /***** 收尾：门关上了 *****/
    { bar: 30, signal: 'tap' },
    { bar: 31, signal: 'tap' },
    { bar: 32, signal: 'tap' },
  ];

  /* ---- 困难谱 ---- *
     · 前奏不留空：第 1 小节就有追毛，第 2 小节接着追
     · 追毛段里插一声闷喵（第 4 小节），猫待在原地不动
     · 四连照旧，但落在每一段的开始，没有喘息
     · 拦截：四个「压低」后面各跟一声闷喵——你刚拍完墙，隔壁叫了，
       下一拍不能动。每一次都是同一个坏消息，位置固定在 action 那一拍。
     · 混在一起：四连 / 拦截 / 闷喵 / 追毛，一拍不歇
     · 收尾保持三下追毛，让最后的手感是干净的
     事件总数 24（普通 17），PLAN_HARD 必须一一对应。 */
  const HARD = [
    { bar: 0,  signal: 'tap' },
    { bar: 1,  signal: 'tap' },
    { bar: 2,  signal: 'tap' },
    { bar: 3,  signal: 'tap' },
    { bar: 4,  signal: 'mute' },
    { bar: 5,  signal: 'tap' },

    { bar: 6,  signal: 'four' },
    { bar: 8,  signal: 'four' },
    { bar: 10, signal: 'four' },

    { bar: 12, signal: 'third' },
    { bar: 13, signal: 'mute' },
    { bar: 14, signal: 'third' },
    { bar: 15, signal: 'mute' },
    { bar: 16, signal: 'third' },
    { bar: 17, signal: 'mute' },
    { bar: 18, signal: 'third' },
    { bar: 19, signal: 'mute' },

    { bar: 20, signal: 'four' },
    { bar: 22, signal: 'third' },
    { bar: 23, signal: 'mute' },
    { bar: 24, signal: 'tap' },

    { bar: 30, signal: 'tap' },
    { bar: 31, signal: 'tap' },
    { bar: 32, signal: 'tap' },
  ];

  const totalBars  = 34;
  const totalBeats = totalBars * BAR;

  /* ---- 把事件铺成运行时结构（状态字段每局 resetAll 再清） ---- */
  function build(specs){
    return specs.map((e, i) => {
      const s = e.bar * BAR;
      const def = SIGNALS[e.signal];
      const last = def.targets.length ? def.targets[def.targets.length - 1] : -1;
      const actionBeat = (e.bar + 1) * BAR;
      return {
        i,
        signal: e.signal,
        bar: e.bar,
        signalStart: s + 1,
        meowBeat:    s + 3,
        actionBeat,
        targets: def.targets.map(d => actionBeat + d),
        // fake 没有判定拍，但保留一拍，让「该动手的那一拍」仍然是它的位置
        endBeat: actionBeat + (def.targets.length ? last + 1 : 1),
        fake: !!def.fake,
        judged: 0,
        done: false,
        missed: false,
        sounded: false,
      };
    });
  }

  const VARIANTS = {
    tutorial: build(TUTORIAL),
    normal:   build(NORMAL),
    hard:     build(HARD),
  };

  function sectionAtBeat(b){
    for (const s of sections){
      const start = s.bar * BAR;
      if (b >= start && b < start + s.bars * BAR) return s;
    }
    return sections[sections.length - 1];
  }

  const mgr = sections.find(s => s.name === 'manager');

  let variant = 'normal';

  const api = {
    BPM, BEAT, BAR, totalBars, totalBeats,
    SIGNALS, sections, sectionAtBeat,
    events: VARIANTS.normal,
    managerStart: mgr.bar * BAR,
    managerEnd: (mgr.bar + mgr.bars) * BAR,

    /** 本局用哪张谱。关卡在 start() 前调用，然后重建自己的目标/路线。 */
    use(name){
      variant = VARIANTS[name] ? name : 'normal';
      api.events = VARIANTS[variant];
      return variant;
    },
    get variant(){ return variant; },
  };

  return api;
})();
