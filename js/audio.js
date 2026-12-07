/* ============================================================
   音频层 —— 全部程序化合成，没有素材文件
   ============================================================ */
const Snd = (() => {
  'use strict';

  let ac = null, master = null, noiseBuf = null;

  /* 静音开关（hub 的「音」按钮写这里，四关开局时读同一份记录）。
     没初始化的 AudioContext 时也要能记住，所以 muted 独立于 ac。 */
  let muted = false;
  try{ muted = localStorage.getItem('neko.mute') === '1'; }catch (_){}

  function init(){
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    ac = new AC();

    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ac.destination);

    const len = Math.floor(ac.sampleRate * 0.5);
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return ac;
  }

  const now = () => (ac ? ac.currentTime : 0);
  const isReady = () => !!ac;

  function setMuted(on, persist = true){
    muted = !!on;
    if (master) master.gain.value = muted ? 0 : 0.7;
    if (persist){
      try{ localStorage.setItem('neko.mute', muted ? '1' : '0'); }catch (_){}
    }
  }
  const isMuted = () => muted;

  /** 指数衰减包络。返回值可以直接 .connect() */
  function env(v, t, dec){
    const gn = ac.createGain();
    gn.gain.setValueAtTime(Math.max(v, 0.0001), t);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    return gn;
  }

  function noiseSrc(t, dur){
    const n = ac.createBufferSource();
    n.buffer = noiseBuf;
    n.start(t);
    n.stop(t + dur + 0.05);
    return n;
  }

  // ---------- 鼓 ----------
  function kick(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(env(v, t, 0.18)).connect(master);
    o.start(t); o.stop(t + 0.2);
  }

  function snare(t, v = 1){
    const n = noiseSrc(t, 0.16);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1300;
    n.connect(hp).connect(env(v * 0.6, t, 0.13)).connect(master);

    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.1);
    o.connect(env(v * 0.32, t, 0.11)).connect(master);
    o.start(t); o.stop(t + 0.12);
  }

  function hat(t, v = 1, open = false){
    const dur = open ? 0.14 : 0.04;
    const n = noiseSrc(t, dur);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 7200;
    n.connect(hp).connect(env(v * 0.16, t, dur)).connect(master);
  }

  // ---------- 贝斯 / 铺底 ----------
  function bass(t, freq, dur = 0.42, v = 0.5){
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    o.connect(lp).connect(env(v, t, dur)).connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function pluck(t, freq, v = 0.14){
    const o = ac.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(freq, t);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(600, t + 0.12);
    o.connect(lp).connect(env(v, t, 0.13)).connect(master);
    o.start(t); o.stop(t + 0.15);
  }

  // ---------- 音效 ----------
  /* 「喵」有三种叫法 —— 这是第一关能不能闭眼打的关键。
     三种动作不能共用同一个音，否则不看画面就分不出这一小节要做什么。
     区分只用两个维度：**音高 + 长度**，不靠叫几声。

       追毛  高、短、亮     点一下
       四连  中、平、圆     连打四下
       拦截  低、长、暗     忍两拍，第三拍才出手

     音高 820 / 590 / 420 Hz 排成三级台阶，相邻差 5~6 个半音；
     长度 0.20 / 0.30 / 0.46 秒，拦截接近一整拍（110 BPM 一拍 0.545 秒）。
     混在鼓、贝斯和琶音里也分得开。 */
  /* 「にゃ」是两个字：
       に  —— 三声都一样，稳稳地在中音，只负责「叫了」
       や  —— 这里才分高 / 平 / 低，才是动作的信息
     所以分辨靠的是**走向**（上扬 / 平 / 下坠），不是绝对音高。
     走向比音高好认得多，混在音乐里也不会丢。 */
  const MEOW = {
    //       に      や      尾巴    长度    亮度
    tap:   { ni: 540, ya: 900, tail: 1.12, len: 0.20, lp: 3000, q: 5, v: 0.24 },  // 上扬
    four:  { ni: 540, ya: 560, tail: 1.00, len: 0.30, lp: 2200, q: 5, v: 0.26 },  // 中平
    // 拦截：整声都低，平平地拖着。不下坠 —— 下坠听起来像「完了」，
    // 这一声要的是「忍着等你」。
    third: { ni: 380, ya: 380, tail: 1.00, len: 0.46, lp: 1500, q: 4, v: 0.28 },
    // 困难谱的「闷喵」：隔壁的猫，隔着墙。音高更低、更短、滤波器更闷，
    // 也更轻——听见了，但不像是冲你叫的。这一声不能照着按。
    mute:  { ni: 300, ya: 310, tail: 0.96, len: 0.16, lp: 1050, q: 2, v: 0.20 },
    // 終電的「闷喵」：手压在包盖上，猫隔着布抗议。低、闷、几乎不往上扬 ——
    // 这一声不能照着按（正压在长按中间），走向和真预告的上升调必须分得开。
    struggle: { ni: 440, ya: 470, tail: 0.88, len: 0.34, lp: 1250, q: 3, v: 0.20 },
    // インターホン 的「按错猫」：受惊的长叫，亮、高、带颤。和门口那声
    // 低低的 mrrp 预告必须一耳朵分开。
    yowl:  { ni: 460, ya: 1000, tail: 0.72, len: 0.52, lp: 2600, q: 4, v: 0.30 },
  };

  function meow(t, voice = 'tap'){
    const V = MEOW[voice] || MEOW.tap;
    const len = V.len, ni = V.ni, ya = V.ya;
    const tYa = t + len * 0.48;

    const o = ac.createOscillator();
    o.type = 'sawtooth';

    // に：中音，稳住
    o.frequency.setValueAtTime(ni, t);
    o.frequency.setValueAtTime(ni, t + len * 0.30);
    // や：滑到这一声该在的音区，然后顺着走向收尾
    o.frequency.exponentialRampToValueAtTime(ya, tYa);
    o.frequency.exponentialRampToValueAtTime(ya * V.tail, t + len);

    // や 的尾巴上一点颤，「にゃ↗」的俏皮在这儿
    const lfo = ac.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 21;
    const lfoGain = ac.createGain();
    lfoGain.gain.setValueAtTime(0, t);
    lfoGain.gain.setValueAtTime(0, t + len * 0.45);
    lfoGain.gain.linearRampToValueAtTime(ya * 0.03, t + len * 0.75);
    lfo.connect(lfoGain).connect(o.frequency);

    // 滤波器跟着走：に 闷一点，や 打开，下坠的那种再关回去
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = V.q;
    lp.frequency.setValueAtTime(V.lp * 0.60, t);
    lp.frequency.exponentialRampToValueAtTime(V.lp, tYa);
    lp.frequency.exponentialRampToValueAtTime(V.lp * (V.tail >= 1 ? 0.90 : 0.70), t + len);

    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(V.v, t + 0.012);
    gn.gain.exponentialRampToValueAtTime(V.v * 0.78, t + len * 0.6);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + len);

    o.connect(lp).connect(gn).connect(master);
    o.start(t); o.stop(t + len + 0.03);
    lfo.start(t); lfo.stop(t + len + 0.03);
  }

  /* ---------- 超市六音：嘶 / 嘶(空) / 啪 / 嗒 / 唰 / 嘭 ----------
     这些音是「半額」那一关的语法。它们不在同一个音区里争位置，
     而是各自占住一块：

       嘶    3800Hz 以上的亮纸声，硬起，0.13 秒 —— 手上有贴纸的预告（亮）
       嘶(空) 1500→900Hz 的闷纸声，软起，0.16 秒 —— 手上没贴纸的预告（闷）
       啪    1900Hz 以上的亮脆拍，硬起，极短 —— 按
       嗒    392 + 587Hz 的纯音，空心，有尾巴 —— 别按（全谱唯一有音高的）
       唰    600→3000Hz 往上扫的空气，没有低频身体 —— 「嘭」的预告
       嘭    1600→650Hz 往下扫的肉掌 + 175Hz 的闷响 —— 按

     两件事各用一层编码：
     **撕纸那一下的亮暗 = 有没有贴纸**（预告那一拍就知道要不要按）；
     **落手那一下的材质 = 啪(贴纸) / 嗒(空手) / 嘭(别人的手)**。
     别的乐器也不能和它们撞色，否则闭着眼睛就打不了 AP。 */

  /** 嘶 —— 手上**有贴纸**，撕下来的一下。亮、硬、响：
      这是要你按的那一组的预告，必须抢得出来。3800Hz 以上的纯空气声。 */
  function tear(t, v = 1){
    const dur = 0.13;
    const n = noiseSrc(t, dur);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 3800;

    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.6;
    bp.frequency.setValueAtTime(8200, t);
    bp.frequency.exponentialRampToValueAtTime(5200, t + dur);

    // 纸被扯开的碎抖：让噪声一紧一松，别是一块平的白噪
    const am = ac.createGain();
    am.gain.value = 1;
    const lfo = ac.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 26;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 0.35;
    lfo.connect(lfoGain).connect(am.gain);

    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(v * 0.44, t + 0.008);
    gn.gain.setValueAtTime(v * 0.44, t + 0.05);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    n.connect(hp).connect(bp).connect(am).connect(gn).connect(master);
    lfo.start(t); lfo.stop(t + dur + 0.03);
  }

  /** 嘶(空) —— 手上**没有贴纸**，扯的是一张空纸。
      同一个动作，但声音要闷一档：1.5k→900Hz、软起、0.16 秒。
      听到亮的就知道下一个是「啪」（要按），听到闷的就知道是「嗒」（别按）。 */
  function tearEmpty(t, v = 1){
    const dur = 0.16;
    const n = noiseSrc(t, dur);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(1500, t);
    bp.frequency.exponentialRampToValueAtTime(900, t + dur);

    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2400;   // 把上边的亮头削掉

    // 纸被扯开的碎抖：让噪声一紧一松，别是一块平的白噪
    const am = ac.createGain();
    am.gain.value = 1;
    const lfo = ac.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 22;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 0.30;
    lfo.connect(lfoGain).connect(am.gain);

    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(v * 0.46, t + 0.028);
    gn.gain.setValueAtTime(v * 0.46, t + 0.075);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    n.connect(bp).connect(lp).connect(am).connect(gn).connect(master);
    lfo.start(t); lfo.stop(t + dur + 0.03);
  }

  /** 唰 —— 旁边的人把手伸过来。它是「嘭」的预告，不是判定拍。
      往上扫的空气 + 一点上滑的音高，**没有低频身体**：嘭 是往下扫 + 175Hz 的闷响。

      这个音最大的问题是它听起来像鼓组的一部分（一个宽带的噪声扫频 = 一块沙锤加花），
      所以它要靠两样东西从混音里站出来：
        1. **硬起**：6ms 就到顶。原来的 50ms 渐变会被同一下的底鼓吃掉，
           听起来像「有声音、但什么事都没发生」；
        2. **偏左**：整首曲子只有它带声像 —— 她是从画面左边过来的，
           闭着眼睛也知道「左边有人伸手」，不会和中间的鼓贝斯混成一团。 */
  function reach(t, v = 1, pan = -0.65){
    const dur = 0.28;
    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (panner){ panner.pan.value = pan; panner.connect(master); }
    const out = panner || master;

    const n = noiseSrc(t, dur);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.0;
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.exponentialRampToValueAtTime(3800, t + dur * 0.72);

    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(v * 0.72, t + 0.006);
    gn.gain.exponentialRampToValueAtTime(v * 0.26, t + 0.17);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    n.connect(bp).connect(gn).connect(out);

    // 一层薄薄的「袖子滑过去」的滑音：给这个音一个音高。
    // **必须远离 392–587Hz** —— 那是 嗒 的两个音。上一版滑音从 300 扫到 760，
    // 等于在 嗒 的那条音高带上滑过去，玩家听到的就是「一个越来越高的嗒」，
    // 于是每个假动作都被听成「有人要来抢」。现在放到 1.4k→2.6k：
    // 在 嗒 之上两个八度，又在 嘶 的 5k 之下，谁的音高都不占。
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1400, t);
    o.frequency.exponentialRampToValueAtTime(2600, t + dur * 0.75);
    const og = ac.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(v * 0.13, t + 0.015);
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.85);
    o.connect(og).connect(out);
    o.start(t); o.stop(t + dur);
  }

  /** 啪 —— 贴纸拍下去。要按的那一拍；玩家出手也用这个音。
      亮、脆、干：能量几乎全在 2kHz 以上，尾巴极短。 */
  function slap(t, v = 1, muffled = 0){
    const n = noiseSrc(t, 0.055);
    const f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = muffled ? 700 : 1900;
    n.connect(f).connect(env(v * (muffled ? 0.26 : 0.62), t, 0.055)).connect(master);

    // 「肉」只给一点点，别把高频盖住
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(muffled ? 170 : 300, t);
    o.frequency.exponentialRampToValueAtTime(muffled ? 90 : 150, t + 0.05);
    o.connect(env(v * (muffled ? 0.18 : 0.22), t, 0.06)).connect(master);
    o.start(t); o.stop(t + 0.08);
  }

  /** 嗒 —— 空手敲柜台。空心木头，有音高、有尾巴。
      听到它就不要按；这条必须和「啪」隔着一条街。 */
  function tock(t, v = 1){
    // 五度泛音，像个空塑料托盘
    const parts = [[392, 0.26, 0.20], [587, 0.13, 0.14]];
    for (const [f, amp, dec] of parts){
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(env(v * amp, t, dec)).connect(master);
      o.start(t); o.stop(t + dec + 0.02);
    }
    // 敲下去的那一下撞击
    const n = noiseSrc(t, 0.012);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 3000;
    n.connect(hp).connect(env(v * 0.05, t, 0.012)).connect(master);
  }

  /** 嘭 —— 别人的手拍在便当上。属于「按」那一族，但比啪低、比啪长。
      玩家抢到的时候用同一个音，两下叠在一起 —— 抢没抢到听得出来。 */
  function shove(t, v = 1){
    const n = noiseSrc(t, 0.10);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(1600, t);
    bp.frequency.exponentialRampToValueAtTime(650, t + 0.09);
    n.connect(bp).connect(env(v * 0.46, t, 0.10)).connect(master);

    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(175, t);
    o.frequency.exponentialRampToValueAtTime(100, t + 0.09);
    o.connect(env(v * 0.34, t, 0.11)).connect(master);
    o.start(t); o.stop(t + 0.13);
  }

  /* ---------- 考试四音 v2：ガタ / コン / ペラ / 笔 ----------
     这一关「按 = 停手」，所以提示音只需要说两件事：**停** 和 **可以抄了**。

       ガタ  knockLow   老师把椅子往后一推   430Hz 木头，低、会响      → 按住
       コン  knockHigh  同桌的铅笔敲桌面     2.9kHz 干击，极短        → 点一下
       ペラ  flip       卷子翻回去（安全）   6–9kHz 纸声，没有音高    → 松开
       笔    pen        你自己的笔尖         1.2kHz，极轻、连续      → 状态，不是提示

     四块音区排成台阶：430 / 1.2k / 2.9k / 7k。
     两个「停」除了音高差两个多八度，材质也不同：一个是会响的木头，一个是干的敲击。
     笔声故意做得很轻——它是状态反馈，不是提示音，抢不了戏。 */

  /** 笔尖 —— 你在抄。两粒极短的摩擦，粘成一下「カリ」 */
  function pen(t, v = 1){
    for (const [dt, amp] of [[0, 1.0], [0.022, 0.60]]){
      const at = t + dt;
      const n = noiseSrc(at, 0.032);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(1750, at);
      bp.frequency.exponentialRampToValueAtTime(1320, at + 0.030);
      n.connect(bp).connect(env(v * 0.060 * amp, at, 0.032)).connect(master);
    }
  }

  /** ガタ —— 老师把椅子往后一推。低、木、有尾巴：按「按住」 */
  function knockLow(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(430, t);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.09);
    o.connect(env(v * 0.36, t, 0.15)).connect(master);
    o.start(t); o.stop(t + 0.17);

    // 木头撞上去的那一下
    const n = noiseSrc(t, 0.03);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 6;
    bp.frequency.value = 430;
    n.connect(bp).connect(env(v * 0.18, t, 0.035)).connect(master);
  }

  /** コン —— 同桌的铅笔点了下桌面。高频、干、没有尾巴：按「点一下」 */
  function knockHigh(t, v = 1){
    for (const [dt, amp] of [[0, 1.0], [0.045, 0.38]]){
      const at = t + dt;
      const n = noiseSrc(at, 0.014);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 5;
      bp.frequency.value = 2900;
      n.connect(bp).connect(env(v * 0.24 * amp, at, 0.016)).connect(master);

      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(2900, at);
      o.frequency.exponentialRampToValueAtTime(2550, at + 0.012);
      o.connect(env(v * 0.10 * amp, at, 0.018)).connect(master);
      o.start(at); o.stop(at + 0.03);
    }
  }

  /** ペラ —— 卷子翻回去。高频纸声，一丝音高都没有：按「松开」 */
  function flip(t, v = 1){
    const n = noiseSrc(t, 0.11);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 5200;

    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(8800, t);
    bp.frequency.exponentialRampToValueAtTime(6000, t + 0.10);

    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * 0.26, t + 0.012);
    g.gain.exponentialRampToValueAtTime(v * 0.12, t + 0.055);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

    n.connect(hp).connect(bp).connect(g).connect(master);
  }

  /** 手掌压下去 —— 判定成功的确认声。闷、短、比底鼓软，只在你按对的那一拍响 */
  function press(t, v = 1, pan = 0){
    const out = pan ? ac.createStereoPanner() : master;
    if (pan){ out.pan.value = pan; out.connect(master); }

    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(240, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.055);
    o.connect(env(v * 0.20, t, 0.07)).connect(out);
    o.start(t); o.stop(t + 0.08);

    const n = noiseSrc(t, 0.02);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1600;
    n.connect(lp).connect(env(v * 0.07, t, 0.025)).connect(out);
  }

  /** 钟 —— 考场墙上的挂钟。每拍一下，是这一关的节拍器 */
  function tick(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(760, t);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.03);
    o.connect(env(v * 0.05, t, 0.05)).connect(master);
    o.start(t); o.stop(t + 0.07);
  }

  /** 低音铺底 —— 考试时那种闷闷的、一直不散的东西 */
  function drone(t, freq, dur, v = 0.08){
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.4);
    g.gain.setValueAtTime(v, t + dur - 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    for (const mul of [1, 1.5]){
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * mul;
      o.connect(g);
      o.start(t); o.stop(t + dur + 0.05);
    }
    g.connect(master);
  }

  /** ピッ —— 收银机。纯音，高频，占踩镲的位置但不和「嘶」撞色 */
  function beep(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'square';
    o.frequency.value = 1760;
    o.connect(env(v * 0.09, t, 0.05)).connect(master);
    o.start(t); o.stop(t + 0.07);
  }

  /** 空手挥过去：打空的时候用 */
  function swish(t){
    const n = noiseSrc(t, 0.12);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(1900, t);
    bp.frequency.exponentialRampToValueAtTime(480, t + 0.11);
    n.connect(bp).connect(env(0.13, t, 0.11)).connect(master);
  }

  /** 擦地板：一段往下扫的带通噪声 */
  function sweep(t){
    const n = noiseSrc(t, 0.16);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(2800, t);
    bp.frequency.exponentialRampToValueAtTime(700, t + 0.15);
    n.connect(bp).connect(env(0.18, t, 0.16)).connect(master);
  }

  /** 抓墙：两下短促的高频噪声 */
  function scratch(t){
    for (let i = 0; i < 2; i++){
      const at = t + i * 0.09;
      const n = noiseSrc(at, 0.07);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 3;
      bp.frequency.value = 3200 + i * 700;
      n.connect(bp).connect(env(0.16, at, 0.07)).connect(master);
    }
  }

  /** 脚步：低沉的闷响 */
  function thud(t, v = 0.5){
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(72, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    o.connect(env(v, t, 0.16)).connect(master);
    o.start(t); o.stop(t + 0.18);
  }

  /** 门：吱呀 + 咔哒 */
  function door(t){
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(180, t);
    o.frequency.linearRampToValueAtTime(240, t + 0.35);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.value = 700;
    o.connect(bp).connect(env(0.08, t, 0.35)).connect(master);
    o.start(t); o.stop(t + 0.4);

    const n = noiseSrc(t + 0.36, 0.08);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1800;
    n.connect(hp).connect(env(0.2, t + 0.36, 0.08)).connect(master);
  }

  /** 标记音：门铃 */
  function chime(t){
    [880, 1320].forEach((f, i) => {
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(env(0.12, t + i * 0.12, 0.5)).connect(master);
      o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.55);
    });
  }

  /** 失败的噪音 */
  function buzz(t){
    const o = ac.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.35);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900;
    o.connect(lp).connect(env(0.22, t, 0.4)).connect(master);
    o.start(t); o.stop(t + 0.45);
  }

  /* ---------- 終電：一节车厢的语法 ----------
     这一关的所有声音都要能闭着眼分出来：

       ゴトン rail     轨道接缝，铺底的节拍（隧道里整段抽掉）
       ガタン jolt     硬晃一下、包往外滑 —— 两下连着，带金属摩擦
       ズドン swayL    车身往左压 —— 一条下沉的长滑，声像偏左
       ザザッ swayR    车身往右压 —— 一条上扬的长滑，声像偏右
       ピッ   punch    乘务员开始查票（检票机打孔）
       カタッ latch    他走过去了，门合上 —— 松手
       フーッ rustle   猫只是翻了个身（假）
       カタ   clack    轻轻晃了一下，包没滑（假）
       闷喵   struggle 被手压着时猫在包里抗议（假；正在长按，不能松手） */

  /** ゴトン —— 轨道接缝。低、短、干。不算音乐，是车身的脉搏 */
  function rail(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(78, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
    o.connect(env(v * 0.22, t, 0.12)).connect(master);
    o.start(t); o.stop(t + 0.14);

    const n = noiseSrc(t, 0.02);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.value = 900;
    n.connect(bp).connect(env(v * 0.05, t, 0.02)).connect(master);
  }

  /** ガタン —— 大晃。两下挨着的闷响 + 一小段平带金属摩擦，
      比 ゴトン 长一倍、暗一截，混在铺底里也抢得出来。
      每一击都带一点 300Hz 的中频「咔」，小喇叭上也听得出是**两下**；
      它的摩擦是平带短音，不做下滑 —— 下滑是 ズドン / ザザッ 的签名。 */
  function jolt(t, v = 1){
    for (let i = 0; i < 2; i++){
      const at = t + i * 0.075;
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(64, at);
      o.frequency.exponentialRampToValueAtTime(36, at + 0.16);
      o.connect(env(v * (i ? 0.26 : 0.34), at, 0.2)).connect(master);
      o.start(at); o.stop(at + 0.24);

      const b = ac.createOscillator();
      b.type = 'triangle';
      b.frequency.setValueAtTime(330, at);
      b.frequency.exponentialRampToValueAtTime(230, at + 0.04);
      b.connect(env(v * (i ? 0.045 : 0.065), at, 0.06)).connect(master);
      b.start(at); b.stop(at + 0.08);
    }
    const n = noiseSrc(t, 0.10);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.value = 1900;
    n.connect(bp).connect(env(v * 0.13, t, 0.12)).connect(master);
  }

  /** ズドン / ザザッ —— 车身左右压。和 ガタン 的区别在包络：
      ガタン 是两下硬击，这两个是单条长滑。方向同时写在音高走向和声像里，
      所以戴单声道耳机也能靠「往下沉 / 往上掀」分开。 */
  function swaySide(t, v, dir){
    const pan = ac.createStereoPanner();
    pan.pan.value = dir * 0.55;
    pan.connect(master);

    const o = ac.createOscillator();
    o.type = 'sine';
    if (dir < 0){
      o.frequency.setValueAtTime(118, t);
      o.frequency.exponentialRampToValueAtTime(56, t + 0.30);
    } else {
      o.frequency.setValueAtTime(68, t);
      o.frequency.exponentialRampToValueAtTime(132, t + 0.30);
    }
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v * 0.21, t + 0.022);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(g).connect(pan);
    o.start(t); o.stop(t + 0.36);

    /* 中频滑音：低频身体在笔记本喇叭上基本听不见，方向要靠这一条讲。
       往下沉 = 车身往左压（按 D）；往上掀 = 往右压（按 A）。
       和 ガタン 的单响「咔、咔」一耳朵就能分开。 */
    const m = ac.createOscillator();
    m.type = 'triangle';
    if (dir < 0){
      m.frequency.setValueAtTime(470, t);
      m.frequency.exponentialRampToValueAtTime(225, t + 0.30);
    } else {
      m.frequency.setValueAtTime(235, t);
      m.frequency.exponentialRampToValueAtTime(500, t + 0.30);
    }
    const mg = ac.createGain();
    mg.gain.setValueAtTime(0.0001, t);
    mg.gain.linearRampToValueAtTime(v * 0.11, t + 0.02);
    mg.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);
    m.connect(mg).connect(pan);
    m.start(t); m.stop(t + 0.36);

    const n = noiseSrc(t, 0.30);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.3;
    bp.frequency.setValueAtTime(dir < 0 ? 2400 : 900, t);
    bp.frequency.exponentialRampToValueAtTime(dir < 0 ? 760 : 2600, t + 0.26);
    n.connect(bp).connect(env(v * 0.10, t, 0.28)).connect(pan);
  }
  const swayL = (t, v = 1) => swaySide(t, v, -1);
  const swayR = (t, v = 1) => swaySide(t, v, 1);

  /** ピッ —— 检票机打孔。纯音、高频、极短，不和闷喵撞色 */
  function punch(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(1760, t);
    o.frequency.setValueAtTime(1568, t + 0.045);
    o.connect(env(v * 0.12, t, 0.10)).connect(master);
    o.start(t); o.stop(t + 0.12);

    const n = noiseSrc(t, 0.015);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 4200;
    n.connect(hp).connect(env(v * 0.08, t, 0.02)).connect(master);
  }

  /** カタッ —— 他走过去，门闩合上。一声窄门响，没有汽笛、没有人声。
      **它是长按的松手信号**（終電），所以不能像旧版那样只给 50ms 的窄带噪声
      + 260Hz 的三角：那个音峰只有 -23dB，低频又被贝斯的低通吃掉，
      整声落在铺底下面 —— 松手提示等于没有。
      现在两层：1.1k 的**平台**噪声（门闩“咬住”的那口气，60ms 不衰减），
      和 260→170 的木头身体。噪声保持“门”的质感，平台保证它一定听得见。 */
  function latch(t, v = 1){
    const n = noiseSrc(t, 0.15);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(1300, t);
    bp.frequency.exponentialRampToValueAtTime(1000, t + 0.12);
    const pg = ac.createGain();
    pg.gain.setValueAtTime(0.0001, t);
    pg.gain.linearRampToValueAtTime(v * 0.42, t + 0.006);
    pg.gain.setValueAtTime(v * 0.42, t + 0.055);
    pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    n.connect(bp).connect(pg).connect(master);

    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(170, t + 0.07);
    o.connect(env(v * 0.22, t, 0.08)).connect(master);
    o.start(t); o.stop(t + 0.10);

    // 闩子弹开的那一下“金属边”：极短，钉在 2.6k
    const k = noiseSrc(t, 0.02);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2600;
    k.connect(hp).connect(env(v * 0.10, t, 0.025)).connect(master);
  }

  /** フーッ —— 布料摩擦：猫在包里翻了个身。软起、低通、没有冲击。
      两层：1100Hz 以下的“布身”，和 2k 一带的“细响”。只有低通那层时，
      它和贝斯/底鼓的尾巴同色，量出来比铺底还低 —— 假动作的拍子就没有声音。
      细响层不改“软”的性格（起音仍慢、没有冲击），只是把这一段挪到铺底空着的 2k。 */
  function rustle(t, v = 1){
    const dur = 0.26;
    const n = noiseSrc(t, dur);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1100;

    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v * 0.32, t + 0.075);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const lfo = ac.createOscillator();
    lfo.type = 'sine'; lfo.frequency.value = 9;
    const lg = ac.createGain(); lg.gain.value = 0.04;
    lfo.connect(lg).connect(g.gain);

    n.connect(lp).connect(g).connect(master);
    lfo.start(t); lfo.stop(t + dur + 0.03);

    const fizz = noiseSrc(t, dur);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(2600, t);
    bp.frequency.exponentialRampToValueAtTime(1900, t + dur);
    const fg = ac.createGain();
    fg.gain.setValueAtTime(0.0001, t);
    fg.gain.linearRampToValueAtTime(v * 0.22, t + 0.09);
    fg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    fizz.connect(bp).connect(fg).connect(master);
  }

  /** カタ —— 轻轻晃了一下。单薄的一响，没有低频身体。
      旧版是一个 Q6@2.4k 的 30ms 窄带噪声：峰值只有 -36dB。那一拍轨道本来就
      让开了，地方是空的，声音却小到听不见 —— 假动作白设。现在窄带放宽到 Q2.6、
      尾巴拉到 60ms，再给一颗 930Hz 的短“木芯”，在 2k 和 930 各留一颗钉；
      仍然没有低频身体，不和 ガタン / ズドン 混淆。 */
  function clack(t, v = 1){
    const n = noiseSrc(t, 0.07);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.6;
    bp.frequency.setValueAtTime(2400, t);
    bp.frequency.exponentialRampToValueAtTime(1900, t + 0.05);
    n.connect(bp).connect(env(v * 0.85, t, 0.06)).connect(master);

    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(930, t);
    o.frequency.exponentialRampToValueAtTime(780, t + 0.05);
    o.connect(env(v * 0.10, t, 0.05)).connect(master);
    o.start(t); o.stop(t + 0.07);
  }

  /* ---------- 合わせ：軽音部の四音 ----------
     这一关的提示音不是「效果音」，是乐手自己的动作。四类音各占一块，
     和底鼓 / 踩镲 / 贝斯分开，混在排练里也抢得出来：

       カッカッ stick   鼓棒互击（起拍）     1180Hz 三角两下 + 1.7k 木头噪声 → 点一下
       ジャッ  strumCue 预告：短促的三弦上扫（高、亮、收得快）            → 按住（预告）
       ジャーン strum   落点：低的四弦长和弦（D3 起，四根弦错开 12ms）     → 按住（落点）
       ペタン  damp    手掌闷弦（副歌收）    900Hz 以下软噪声 + 130Hz 下坠   → 松手
       チュン  tuning  拧弦（一根，没和弦）  196Hz 打滑的半音，往两边拧      → 假动作，别动
       スカッ  scrape  闷弦上划一下（假落点） 2500→1200Hz 的薄噪声，一下     → 不要按

     预告和落点之间永远一整拍；这些音里没有一个和「喵」同音。 */
  function stick(t, v = 1){
    for (const [dt, amp] of [[0, 1], [0.062, 0.72]]){
      const at = t + dt;
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1180, at);
      o.frequency.exponentialRampToValueAtTime(880, at + 0.018);
      o.connect(env(v * 0.16 * amp, at, 0.045)).connect(master);
      o.start(at); o.stop(at + 0.06);

      const n = noiseSrc(at, 0.012);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 7; bp.frequency.value = 1700;
      n.connect(bp).connect(env(v * 0.11 * amp, at, 0.02)).connect(master);
    }
  }

  /** ジャーン —— 一把开放 D 和弦：四根弦各错开 12ms。这是**落点**（按住时）。 */
  function strum(t, v = 1){
    const freqs = [146.83, 220.00, 293.66, 369.99];   // D3 A3 D4 F#4
    freqs.forEach((f, i) => pluck(t + i * 0.012, f, v * 0.085));
  }

  /** ジャッ —— 扫弦的**预告**：短促的三弦上扫（A4 F#4 D4），高、亮、收得快。
     落点 ジャーン 是低的四弦长和弦；预告不能再是同一个声音调轻一点——
     玩家会把它当成「该按了」，按下去之后才听见真正的大和弦，像是提示来晚了。
     方向也不同：预告从高弦起（上扫），落点从低 D3 起（下扫），一耳朵就能分开。 */
  function strumCue(t, v = 1){
    const freqs = [440.00, 369.99, 293.66];           // A4 F#4 D4，高弦先响
    freqs.forEach((f, i) => {
      const at = t + i * 0.009;
      const o = ac.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(f, at);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3800, at);
      lp.frequency.exponentialRampToValueAtTime(1400, at + 0.1);
      /* 和落点每根弦的振幅持平（0.14 × 1.0 ≈ 0.085 × 1.7）：
         预告不能比落点小声，否则玩家只听见落点那一拍，就变成「按完才给提示」。 */
      o.connect(lp).connect(env(v * 0.14, at, 0.16)).connect(master);
      o.start(at); o.stop(at + 0.18);
    });

    // 拨片：18ms 的高频硬点，给「现在」一个明确的起点（不拖尾巴）
    const n = noiseSrc(t, 0.018);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 4000;
    n.connect(hp).connect(env(v * 0.07, t, 0.02)).connect(master);
  }

  /** ペタン —— 手掌压上弦，扫弦被吃掉。短、低、没有余音：松手。
      **它是按住的松手信号**：低音身体（130→85）整段落在底鼓和贝斯的低通里，
      旧版在铺底下面 25dB，松手提示等于没有。现在多一颗 620Hz 的短平台 ——
      手掌“闷住”的那口气，放在底鼓够不到的 mid；性格仍是短、低、收住，
      不是一声和弦。 */
  function damp(t, v = 1){
    const n = noiseSrc(t, 0.09);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1100;
    n.connect(lp).connect(env(v * 0.20, t, 0.08)).connect(master);

    // 620Hz 平台：和 lineOff 一样“稳的一口气”，50ms 内不衰减
    const pg = ac.createGain();
    pg.gain.setValueAtTime(0.0001, t);
    pg.gain.linearRampToValueAtTime(v * 0.085, t + 0.006);
    pg.gain.setValueAtTime(v * 0.085, t + 0.05);
    pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    pg.connect(master);
    const p = ac.createOscillator();
    p.type = 'sine';
    p.frequency.setValueAtTime(620, t);
    p.frequency.exponentialRampToValueAtTime(540, t + 0.09);
    p.connect(pg);
    p.start(t); p.stop(t + 0.12);

    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(85, t + 0.06);
    o.connect(env(v * 0.20, t, 0.08)).connect(master);
    o.start(t); o.stop(t + 0.1);
  }

  /** チュン —— 调弦：一根弦，往下拧半音再往上拧回来。有音高，但没有和弦。
      假动作。196Hz 的基频和贝斯/底鼓的低频重叠，旧版 cue 在铺底下面 6dB；
      现在基频提到 0.17，再叠一条 3 倍频（588→546/645）的“弦振”——
      真弦的泛音本来就在这，mid 是底鼓够不到的地方，听得出“有人动了一根弦”。 */
  function tuning(t, v = 1){
    for (const [dt, to] of [[0, 182], [0.11, 215]]){
      const at = t + dt;
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(196, at);
      o.frequency.exponentialRampToValueAtTime(to, at + 0.085);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1200;
      o.connect(lp).connect(env(v * 0.17, at, 0.1)).connect(master);
      o.start(at); o.stop(at + 0.12);

      const h = ac.createOscillator();
      h.type = 'sine';
      h.frequency.setValueAtTime(588, at);
      h.frequency.exponentialRampToValueAtTime(to * 3, at + 0.085);
      h.connect(env(v * 0.13, at, 0.09)).connect(master);
      h.start(at); h.stop(at + 0.12);
    }
  }

  /** スカッ —— 拨片划在闷住的弦上。一下薄噪声，没有和弦、没有尾巴。 */
  function scrape(t, v = 1){
    const n = noiseSrc(t, 0.055);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(2500, t);
    bp.frequency.exponentialRampToValueAtTime(1200, t + 0.05);
    n.connect(bp).connect(env(v * 0.15, t, 0.06)).connect(master);
  }

  /* ---------- インターホン：门外是谁 ----------
     门铃本身只有一种声音。真正告诉玩家「是谁」的，是门铃之后
     那个小尾巴。三个人的小尾巴要在**同一个位置**被一耳朵分成
     三个不同的东西，所以它们被拆到三个不同的音区、三种材质、
     三种长度（而不是三段都差不多的“高频小响”）：

       ピッ     scan   2500Hz 单声纯音，0.09 秒                   宅配
                       —— 唯一的“一声、平的、有音高”
       チャラ   keys   4.3–6.8kHz 的五粒金属，0.17 秒             管理人
                       —— 唯一的“一串金属味”
       サラサラ paper  1.3–2.1kHz 三段软噪声，0.27 秒             訪問販売
                       —— 唯一的“没有音高、最长、最软”

     它们都放在门铃第二声之后（+0.22 秒），和动作拍之间留出
     0.35 秒让人认；太长就会盖到动作那一拍。
     猫的预告 mrrp 是 190–240Hz 的低频颤音，另加两粒项圈铃，
     没有门铃 —— “没有门铃”本身就是猫的第一层身份。 */

  /** ピンポーン —— 日本门铃的两声：高、低，衰减长，带一点金属泛音。
      第二声提前到 +0.13：门铃之后要留出一条干净的空隙给小尾巴。 */
  function bell(t, v = 1){
    for (const [f, dt, dec] of [[988, 0, 0.62], [740, 0.13, 0.82]]){
      const at = t + dt;
      for (const [mul, amp] of [[1, 0.13], [2.01, 0.035], [3.02, 0.011]]){
        const o = ac.createOscillator();
        o.type = 'sine'; o.frequency.value = f * mul;
        o.connect(env(v * amp, at, dec)).connect(master);
        o.start(at); o.stop(at + dec + 0.05);
      }
    }
  }

  /** ピッ —— 扫描枪。**一声**、平直、有音高（2500Hz），0.09 秒。
      它是三个人里唯一“单响、纯音”的那个：不像钥匙有一串，
      也不像纸那样没有音高。 */
  function scan(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(2700, t);
    o.frequency.exponentialRampToValueAtTime(2500, t + 0.055);
    o.connect(env(v * 0.27, t, 0.085)).connect(master);
    o.start(t); o.stop(t + 0.10);

    /* 一点点 5.2k 的亮头：小喇叭上才认得出是“电子音”而不是闷响 */
    const h = ac.createOscillator();
    h.type = 'sine'; h.frequency.value = 5200;
    h.connect(env(v * 0.055, t, 0.06)).connect(master);
    h.start(t); h.stop(t + 0.08);
  }

  /** チャラ —— 钥匙串。五粒**金属**、不等距、4.3–6.8kHz、0.17 秒。
      比扫描枪散、比纸硬；它是三个人里唯一会在高音区“碎响一串”的那个。 */
  function keys(t, v = 1){
    const fs = [4380, 5150, 4730, 6120, 6810, 5540];
    fs.forEach((f, i) => {
      const at = t + i * 0.028 + (i === 2 ? 0.012 : 0);
      const o = ac.createOscillator();
      o.type = 'triangle'; o.frequency.value = f;
      o.connect(env(v * 0.12, at, 0.06)).connect(master);
      o.start(at); o.stop(at + 0.08);
    });
    /* 金属之间那一点“哗”的气：让这串响是硬的，不是电子音 */
    const n = noiseSrc(t, 0.14);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 4600;
    n.connect(hp).connect(env(v * 0.095, t, 0.16)).connect(master);
  }

  /** サラサラ —— 传单在包上蹭。**三段**软噪声排在 1.3–2.1kHz，0.27 秒。
      没有音高、起音最软、尾巴最长：听到它就知道“这一拍什么都别按”。 */
  function paper(t, v = 1){
    for (const [dt, f, dur] of [[0, 1400, 0.10], [0.09, 1850, 0.09], [0.18, 2100, 0.10]]){
      const at = t + dt;
      const n = noiseSrc(at, dur + 0.02);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 1.0; bp.frequency.value = f;
      /* 软起、留一段平台、再收：纸声是“蹭”，不是“啪” */
      const gn = ac.createGain();
      gn.gain.setValueAtTime(0.0001, at);
      gn.gain.linearRampToValueAtTime(v * 0.24, at + 0.03);
      gn.gain.setValueAtTime(v * 0.24, at + dur * 0.55);
      gn.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      n.connect(bp).connect(gn).connect(master);
    }
  }

  /** 一次访问：门铃 + 那一个人的小尾巴。
      小尾巴放在 +0.22：给玩家 0.35 秒认人，又不至于压到动作那一拍。 */
  function visit(t, type, v = 1){
    bell(t, v);
    const at = t + 0.22;
    if (type === 'delivery') scan(at, v);
    else if (type === 'manager') keys(at, v);
    else if (type === 'sales') paper(at, v);
  }

  /** ツー —— 通話断开。它是长按**唯一**的松手信号，必须是“稳的一口气”，
      不是一下衰减的短 beep：640→560 的干音用**平台包络**（起 6ms、保持到 0.13 秒），
      再叠一个 1.28k 的二次谐音 —— 600Hz 平面的干音在笔记本喇叭上很容易被铺底闷掉，
      二次谐音是它的“存在感”。挂断的收尾用一记极短的高频“咔”，不是渐弱。 */
  function lineOff(t, v = 1){
    const dur = 0.19;
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(v * 0.06, t + 0.006);
    gn.gain.setValueAtTime(v * 0.06, t + 0.13);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    gn.connect(master);

    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(640, t);
    o.frequency.exponentialRampToValueAtTime(560, t + 0.16);
    o.connect(gn);
    o.start(t); o.stop(t + dur + 0.01);

    const h = ac.createOscillator();
    h.type = 'sine';
    h.frequency.setValueAtTime(1280, t);
    h.frequency.exponentialRampToValueAtTime(1120, t + 0.16);
    const hg = ac.createGain();
    hg.gain.value = 0.28;
    h.connect(hg).connect(gn);
    h.start(t); h.stop(t + dur + 0.01);

    /* 接起 / 挂断的两下触点“咔”：轻，只给“电话”的质感 */
    for (const at of [t, t + 0.155]){
      const n = noiseSrc(at, 0.03);
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 2400;
      n.connect(hp).connect(env(v * 0.06, at, 0.025)).connect(master);
    }
  }

  /** mrrp —— 猫在门口发出的低低一声。短、闷、带一点鼻音的卷舌颤。
      这不是「喵」：音区在 190–240Hz，长度 0.24 秒。

      门口这一声要能被**立刻定位**（它没有门铃，只有它自己），所以：
        1. 先有两粒很小的项圈铃（6.1k / 5.2k）落在 cue 那一拍上；
        2. 语音加一层低八度（380–480Hz），笔记本喇叭才听得见“是猫”；
        3. 整体比铺底响一截 —— 底鼓在 45–150Hz，不跟它抢这块。
      收尾补一撮唇气（「rp」的那一下）。 */
  function mrrp(t, v = 1){
    const dur = 0.24;

    /* 项圈铃：两粒“チン”，只负责把 cue 那一拍标出来，不负责认人。
       6kHz 一带人耳最灵，这两粒是猫那一拍唯一的“定位钉”，不能省。 */
    for (const [dt, f, amp] of [[0, 6100, 0.08], [0.05, 5250, 0.052]]){
      const at = t + dt;
      const b = ac.createOscillator();
      b.type = 'triangle';
      b.frequency.setValueAtTime(f, at);
      b.frequency.exponentialRampToValueAtTime(f * 0.93, at + 0.05);
      b.connect(env(v * amp, at, 0.07)).connect(master);
      b.start(at); b.stop(at + 0.09);
    }

    /* saw 而不是 triangle：同样 190–240Hz 的音高，但 3/4/5 次谐音是 triangle 的
       3–10 倍 —— 能量落到 600–1200Hz（人耳最平的那一段），mrrp 才“响得出来”。
       音高低、谐音多 = 低低的、有点粗糙的猫嗓子，不是蜂鸣器。 */
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(190, t);
    o.frequency.linearRampToValueAtTime(240, t + 0.055);
    o.frequency.linearRampToValueAtTime(214, t + dur * 0.74);
    o.frequency.linearRampToValueAtTime(188, t + dur);

    /* 同一轮廓的 octave：补一点“身体”。saw 自己已经有 2 次谐音，
       这里只加一点点，别再叠出第二套音高。 */
    const o2 = ac.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(380, t);
    o2.frequency.linearRampToValueAtTime(480, t + 0.055);
    o2.frequency.linearRampToValueAtTime(428, t + dur * 0.74);
    o2.frequency.linearRampToValueAtTime(376, t + dur);
    const o2g = ac.createGain();
    o2g.gain.value = 0.20;

    /* 卷舌的颤：浅一点，别颤成蜂鸣器 */
    const vib = ac.createOscillator();
    vib.type = 'sine'; vib.frequency.value = 27;
    const vg = ac.createGain(); vg.gain.value = 8;
    vib.connect(vg).connect(o.frequency);

    /* 鼻音：420Hz 附近堆闷声，900Hz 附近留一个“口形”共鸣 ——
       后者才是它能在电视/笔记本小喇叭上被听见、又不变成低音炮的原因。 */
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1900; lp.Q.value = 0.9;

    const nasal = ac.createBiquadFilter();
    nasal.type = 'peaking'; nasal.frequency.value = 420; nasal.Q.value = 1.4;
    nasal.gain.value = 5;

    const formant = ac.createBiquadFilter();
    formant.type = 'peaking'; formant.frequency.value = 900; formant.Q.value = 1.0;
    formant.gain.value = 8;

    const trem = ac.createGain();
    trem.gain.value = 0.82;
    const tr = ac.createOscillator();
    tr.type = 'sine'; tr.frequency.value = 23;
    const tg = ac.createGain(); tg.gain.value = 0.14;
    tr.connect(tg).connect(trem.gain);

    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(v * 0.235, t + 0.016);
    gn.gain.setValueAtTime(v * 0.235, t + dur * 0.72);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    o.connect(lp);
    o2.connect(o2g).connect(lp);
    lp.connect(nasal).connect(formant).connect(trem).connect(gn).connect(master);
    o.start(t); o.stop(t + dur + 0.02);
    o2.start(t); o2.stop(t + dur + 0.02);
    vib.start(t); vib.stop(t + dur + 0.02);
    tr.start(t); tr.stop(t + dur + 0.02);

    /* 收尾的「p」：一撮很短的气，只做装饰 */
    const pAt = t + dur * 0.70;
    const n = noiseSrc(pAt, 0.05);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.8; bp.frequency.value = 820;
    n.connect(bp).connect(env(v * 0.075, pAt, 0.05)).connect(master);
  }

  /** 把猫按进怀里：一小段布 / 毛的摩擦，加一声很轻的 mrrp */
  function scoop(t, v = 1){
    const n = noiseSrc(t, 0.14);
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(1800, t);
    bp.frequency.exponentialRampToValueAtTime(900, t + 0.13);
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(v * 0.09, t + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    n.connect(bp).connect(gn).connect(master);
    mrrp(t + 0.035, v * 0.55);
  }

  /** 応答 / 通話 按钮：一下很干的塑料咔哒，不带音乐 */
  function button(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(1450, t);
    o.frequency.exponentialRampToValueAtTime(1150, t + 0.012);
    o.connect(env(v * 0.045, t, 0.025)).connect(master);
    o.start(t); o.stop(t + 0.035);

    const n = noiseSrc(t, 0.008);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 3000;
    n.connect(hp).connect(env(v * 0.05, t, 0.012)).connect(master);
  }

  /** 置き配：纸箱放在门口，低低地碰一下 */
  function parcel(t, v = 1){
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(72, t + 0.10);
    o.connect(env(v * 0.12, t, 0.12)).connect(master);
    o.start(t); o.stop(t + 0.14);

    const n = noiseSrc(t, 0.05);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 800;
    n.connect(lp).connect(env(v * 0.035, t, 0.05)).connect(master);
  }

  /** 显示器亮起：一点点静电 + 低低的电流声。很小，只给画面垫一下 */
  function crt(t, v = 1){
    const n = noiseSrc(t, 0.09);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1800;
    n.connect(hp).connect(env(v * 0.022, t, 0.09)).connect(master);

    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(92, t);
    o.frequency.exponentialRampToValueAtTime(64, t + 0.08);
    o.connect(env(v * 0.035, t, 0.09)).connect(master);
    o.start(t); o.stop(t + 0.11);
  }

  /** 没初始化成功时静默，别让画面逻辑因为没声音而崩 */
  const safe = fn => (...a) => { if (ac) fn(...a); };

  return {
    init, now, isReady, setMuted, isMuted,
    kick: safe(kick), snare: safe(snare), hat: safe(hat),
    bass: safe(bass), pluck: safe(pluck),
    meow: safe(meow), sweep: safe(sweep), scratch: safe(scratch),
    thud: safe(thud), door: safe(door), chime: safe(chime), buzz: safe(buzz),
    tear: safe(tear), tearEmpty: safe(tearEmpty),
    slap: safe(slap), tock: safe(tock), reach: safe(reach),
    shove: safe(shove), beep: safe(beep), swish: safe(swish),
    pen: safe(pen), knockLow: safe(knockLow), knockHigh: safe(knockHigh),
    flip: safe(flip), press: safe(press), tick: safe(tick), drone: safe(drone),
    stick: safe(stick), strum: safe(strum), strumCue: safe(strumCue), damp: safe(damp),
    tuning: safe(tuning), scrape: safe(scrape),
    rail: safe(rail), jolt: safe(jolt), punch: safe(punch),
    swayL: safe(swayL), swayR: safe(swayR),
    latch: safe(latch), rustle: safe(rustle), clack: safe(clack),
    visit: safe(visit), lineOff: safe(lineOff), mrrp: safe(mrrp),
    scoop: safe(scoop), button: safe(button), parcel: safe(parcel),
    crt: safe(crt),
    get ctx(){ return ac; }
  };
})();
