/* ============================================================
   关卡注册表 —— 中转房间（hub.html）读这一份

   加一关时：

   1. 在这里加一条 { ... }：
      - kicker / title / sub / line：房间底部字幕
      - saveKey：结算时关卡写进 localStorage 的键名（见各关的 saveBest）
      - file：关卡 HTML（相对 hub.html）
      - spot：猫站的位置（x, y, face: 1 朝右 / -1 朝左）
      - idle：站着时循环的猫表帧号
      - hit：鼠标命中框（画布 960×540 坐标）
      - glow：脚下暖光的椭圆半径
      - icon：房间里的物件 {kind, x, y}；kind 目前支持 yarn / bag / flyer
   2. 把 id 加进 order（房间自动轮换和命中遍历都用它）。
      同一个房间角落挂第二关时，不放进 order，而是给子关写 `corner: '<角落 id>'`：
      房间站位 / 命中框 / 道具沿用角落那关，字幕与 BEST 用子关自己的；
      hub 会在字幕右侧列出这个角落的所有关，两关的 BEST 取较高者算进终章。
   3. 如果用了新的 icon kind，到 hub.html 的 drawIcons 里补画法。
   ============================================================ */
window.NEKO_LEVELS = {
  bpm: 110,
  order: ['home', 'social', 'school'],
  levels: {
    home: {
      id: 'home',
      kicker: '第一关 · 家 · 夜',
      title: '追毛',
      sub: '毛を追う',
      line: '管理人上楼时，猫不能出声。',
      saveKey: 'neko.best.home960',
      file: 'home960.html',
      spot: { x: 565, y: 432, face: 1 },
      idle: [19, 20, 8, 9],
      hit: { x1: 455, y1: 350, x2: 710, y2: 500 },
      glow: { rx: 74, ry: 18 },
      icon: { kind: 'yarn', x: 616, y: 432 },
    },

    intercom: {
      id: 'intercom',
      corner: 'home',              // 家角落的第二关；站位 / 道具沿用 home
      kicker: '家·第 2 关 · 夜',
      title: 'インターホン',
      sub: '视频门铃',
      line: '门不开。门外是谁，只能靠门铃后面那一下小声音。',
      saveKey: 'neko.best.intercom',
      file: 'intercom.html',
    },

    social: {
      id: 'social',
      kicker: '第二关 · 社会 · 夕方',
      title: '半額',
      sub: '半价便当',
      line: '八点贴打折贴纸，有人伸手就抢回来。',
      saveKey: 'neko.best.bento',
      file: 'bento.html',
      spot: { x: 826, y: 438, face: 1 },
      idle: [22, 14, 16],
      hit: { x1: 748, y1: 268, x2: 928, y2: 500 },
      glow: { rx: 62, ry: 16 },
      icon: { kind: 'flyer', x: 834, y: 320 },
    },

    train: {
      id: 'train',
      corner: 'social',            // 社会角落的第二关；房间站位/道具沿用 social
      kicker: '社会·第 2 关 · 深夜',
      title: '終電',
      sub: '末班车',
      line: '末班车上，猫在包里；车往哪边压，就往反侧撑。',
      saveKey: 'neko.best.train',
      file: 'train.html',
    },

    school: {
      id: 'school',
      kicker: '第三关 · 学校 · 午後',
      title: 'カンニング',
      sub: '考试作弊',
      line: '小抄压在卷子底下，听到动静就停笔。',
      saveKey: 'neko.best.exam',
      file: 'exam.html',
      spot: { x: 335, y: 318, face: -1 },
      idle: [14, 13, 16],
      hit: { x1: 254, y1: 212, x2: 448, y2: 470 },
      glow: { rx: 52, ry: 13 },
      icon: { kind: 'bag', x: 368, y: 410 },
    },

    band: {
      id: 'band',
      corner: 'school',            // 学校角落的第二关；站位 / 道具沿用 school
      kicker: '学校·第 2 关 · 放課後',
      title: '合わせ',
      sub: '軽音部',
      line: '放課後の軽音部。鼓一下一下撞在包上，猫跟着抖。',
      saveKey: 'neko.best.band',
      file: 'band.html',
    },
  },
};
