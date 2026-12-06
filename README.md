<div align="center">

<img src="assets/icon-180.png" width="96" alt="侧栏引用与评论图标" />

# 侧栏引用与评论

**在 DSH 右侧栏里划选文字，一键引用或评论，送进输入框时是一枚可点击的药丸。**

[![npm](https://img.shields.io/npm/v/@lozin-lilis/dsh-sidebar-quote?color=f5b301&label=npm)](https://www.npmjs.com/package/@lozin-lilis/dsh-sidebar-quote)
[![license](https://img.shields.io/badge/license-MIT-2f6f4f)](LICENSE)
[![deepseek harness](https://img.shields.io/badge/DeepSeek%20Harness-plugin-4a5568)](https://github.com/deepseek-ai)
[![GitHub](https://img.shields.io/badge/source-LilisTech%2Fdsh--sidebar--quote-24292f)](https://github.com/LilisTech/dsh-sidebar-quote)

</div>

---

> 真实使用：一次读完一章，把十几处点评先攒在输入框里，想到哪写到哪，最后一起发。

![真实使用：一串评论药丸排在输入框里](assets/screenshot-comments.png)

## 它解决什么

读文档时想点评，过去只有三个选项：复制到聊天里（丢了出处）、截图（模型读不到）、或者干脆不记。这个插件把「选中 → 引用/评论 → 药丸进输入框」做成一步：

- **引用**：药丸显示选中的原文，点一下回到原文件的那一行。
- **评论**：先写一句评价，原文和评价一起装进药丸，输入框不会多出别的文字。
- **留痕**：被引用过的原文在文档里带高亮，一眼看出自己划过哪些地方。

## 两个入口

| 入口 | 位置 | 适合 |
|---|---|---|
| 划选浮动条 | 选区**下方**，紧跟文字 | 边读边点，主路径 |
| 预览头部按钮 | DSH 自带文档预览的标签栏 | 键盘操作、选区不好拉的时候 |

浮动条与 `dsh-better-sidebar` 自带的「添加到对话」（在选区上方）不重叠。

## 药丸长什么样

![输入栏里的样子：多枚引文药丸并排、后面可以直接打字，再加一枚评论药丸](assets/screenshot-composer.png)

```text
引用  📄 “被选中的那一段文字…”
评论  📄 评论 这处接得有点怪
```

- 都是**原子引用**：退格键整块删除，切换会话时草稿仍保留。
- 输入框和对话里是同一枚**软胶囊**（无边框、浅底、999px 圆角），过长自动省略号。
- 点**引用**药丸：打开原文件并定位到行；点**评论**药丸：带着原评论重新打开面板，改完原地更新。

**悬停**任一药丸，浮出一张与输入框同宽的卡片：完整原文、出处（含行号与 `char.at`）、你的评论。卡片浮在窗口层，不会被消息容器裁掉，也不会压到旁边的滚动条。

![悬停显示：完整原文、出处与评论](assets/screenshot-card.png)

## 评论可以再改

点输入框里的**评论**药丸，面板带着原来那句评价重新打开；改完点「保存修改」，**药丸原地更新**——编号与位置不变，其后的内容自动平移，其他药丸和消息引用块都不动。

![编辑评论：面板带着原评价重新打开](assets/screenshot-edit.png)

- 只改药丸里携带的评价内容，不会新增划线次数，也不会多出文字。
- 如果这枚药丸已经发出去、或已被删掉，点它就没有可改的东西（草稿里找不到它）。

## 发送后是什么样

引文和评论合成一个**自描述的引用元素**，位置在前、原文居中、评论在后：

```text
<@docs/notes.md:12-20:char.at(3,58) 这一段可以再收一下/>::这里可以再收一下
```

- 位置、原文、评论**都可以跨行**；评论写到下一条 `<@` 或消息结尾。
- 只引用不评论：`<@位置 原文/>`。
- 位置含空格时用引号：`<@"第一卷 仙缘/01.md:3:5" 原文/>`。
- 对话里仍然折叠成一枚药丸（悬停看完整原文、出处、评论），不会糊一大段文字。

## 位置有多准

出处是 `@` 提及 + 行号 + 精确字符：

```text
@docs/notes.md:12-20:char.at(3,58)
  └ 相对路径     └ 行范围  └ 起止列号
```

- 知道工作区根目录时用相对路径，否则用绝对路径，反斜杠统一成 `/`。
- 行号来自 `dsh-better-sidebar` 编辑器的行号栏；**Markdown 预览**没有源码锚点，插件会只读地读一次该文件（4 秒超时）再定位。
- 同名文件、长篇对话里也不会指错。

## 划过的地方留痕

被引用的原文会带一层高亮，画在**文字底层**（CSS Custom Highlight），所以叠多深都不会盖住字：

- 同一段再被圈一次，底色按次数加深（4 档），第 3 档起自动反转字色。
- 按**实际重叠**算：两次选择范围只相交一部分，就只加深相交那一截。
- 痕迹跟着草稿走：删掉药丸，高亮立刻消失；发送后草稿清空，痕迹也随之退场。

## 安装

| 方式 | 命令 / 操作 |
|---|---|
| **npm** | 插件页 →「安装 bundle」→ `@lozin-lilis/dsh-sidebar-quote` |
| **GitHub** | 同样位置填 `github:LilisTech/dsh-sidebar-quote#<commit-sha>` |
| **本地开发** | profile 依赖里 link 到本目录（`link:E:/.../sidebar-quote`），改动即时生效 |

装好后刷新页面，在右侧栏划选一段文字即可。

## 隐私

- 只读选区文字、选区所在标签页的标记，以及（装了 `dsh-better-sidebar` 时）该标签页的文件路径。
- 为定位行列会**只读**一次被引用的文件，结果缓存在页面内存（最多 20 份），不外发。
- 内容只在你发送消息时随消息进入请求；文件本身不会被上传。

## 代码结构

`client.js` 是产物，由 `src/` 下 13 个层拼接而成（单向依赖：后层可调用前层）：

```text
00-load → 00-preamble → 10-citation → 20-selection → 30-marks
        → 40-input → 41-insertion → 42-source → 43-editing
        → 50-transcript → 60-ui → 70-apply → 99-close
```

```bash
npm run build   # 由 src/ 生成 client.js
npm run check   # 发布前门禁：层语法、产物是否最新、清单与资源
```

细节见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。不要直接改 `client.js`。

## 发布（维护者）

```bash
npm version <patch|minor|major>   # 或直接改 package.json
npm publish                       # prepublishOnly 会自动跑 npm run check
git tag v<version> && git push --tags
```

## 许可

[MIT](LICENSE) © 2025 LozinLilis
