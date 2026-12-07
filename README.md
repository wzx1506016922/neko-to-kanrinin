# 猫と管理人 / Neko to Kanrinin

六段以声音为节拍的短剧。偷偷养猫的日本留学生，在公寓、超市、末班车和学校里踩准每一个声音。

**在线游玩 → [wzx1506016922.github.io/neko-to-kanrinin](https://wzx1506016922.github.io/neko-to-kanrinin/)**

**制作笔记 / Case study → [case.html](https://wzx1506016922.github.io/neko-to-kanrinin/case.html)** — 设计方法、六关结构、关键迭代与实现。

**45 秒实机实录（含音轨）→ [case.html#gameplay](https://wzx1506016922.github.io/neko-to-kanrinin/case.html#gameplay)** — Canvas 画面 + Web Audio 输出，自动演奏普通谱，从第 14 小节跑到收尾。

[![猫と管理人](cover.png)](https://wzx1506016922.github.io/neko-to-kanrinin/)

## 六关 + 终章

| 区域 | 关卡 |
|---|---|
| 家 | 追毛 · インターホン |
| 社会 | 半額 · 終電 |
| 学校 | カンニング · 合わせ |

终章：三个区域各留一枚印章，按最差的一枚分成「夜明け」与「見つかった」。

## 操作

- **空格 / 点击画面**：大多数关，在该出声的一拍按下
- **A**：インターホン 按住猫；終電 向左撑
- **D**：終電 向右撑
- **Esc**：暂停 / 继续；窗口失焦会自动暂停

新存档默认「教学」，窗口更宽，画面会提示下一拍做什么；教学不计 BEST，普通难度拿到 B 后解锁困难。

## 本地运行

整个仓库没有构建步骤、没有依赖。直接双击 `index.html`，或用任意静态服务器：

```bash
python -m http.server 8000
# http://localhost:8000/
```

推荐桌面浏览器（Chrome / Edge / Firefox）。进度保存在浏览器 localStorage。

## 技术

- 原生 960×540 Canvas，经典脚本 IIFE，无打包器、无框架
- Web Audio 实时合成，所有 cue 与谱面同源
- 三档难度、教学谱、暂停保护、判定偏差统计
- 像素精灵表 + 胶片颗粒共用层
