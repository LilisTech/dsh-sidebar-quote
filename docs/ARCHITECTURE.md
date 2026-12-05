# 架构：分层与打包

浏览器端只有一个入口脚本（DSH 的模块加载器不给页面提供模块解析），所以 `src/` 下的分层文件由构建脚本**按文件名顺序拼进同一个模块工厂**：它们共享一个闭包，靠"后面的层可以调用前面的层"这一条单向规则保持解耦。

## 分层

| 层 | 文件 | 职责 | 依赖方向 |
|---|---|---|---|
| 0 | `00-load.js` | 加载器契约（`window.__ModuleLoader__.load` 的 id 与工厂头） | 无 |
| 1 | `00-preamble.js` | require、常量、中英文案、UI 样式、插件状态 | 无 |
| 2 | `10-citation.js` | 引用载荷编解码、给模型看的文本、可读文本工具 | 1 |
| 3 | `20-selection.js` | 读取选区：预览面板、标签页注册表、源码行列、面板判定 | 1–2 |
| 4 | `30-marks.js` | 正文留痕：哪些段落被引用、怎么上色 | 1–2 |
| 5 | `40-input.js` / `41-insertion.js` | 输入框门面、插入药丸与引用块降级 | 1–4 |
| 5 | `42-source.js` / `43-editing.js` | `@` 触发源的点击与提交展开、评论药丸再编辑 | 1–5 |
| 6 | `50-transcript.js` | 发送后的消息：认领引用元素并渲染成一枚药丸 | 1–3 |
| 7 | `60-ui.js` | 两个入口：输入框面板、划选浮动条、预览头部按钮 | 1–6 |
| 8 | `70-apply.js` | 注册：服务注入、触发源、插槽、UserText 规则 | 全部 |
| 9 | `99-close.js` | 工厂收尾 | — |

约定：

- 层号越大，可调用的层越多；**不允许反向调用**。
- 纯函数（编解码、文本处理）不碰 DOM；碰 DOM 的集中在 3、4、6、7 层。
- 文案只出现在第 1 层与各层的 `isZh()` 分支里，不散落在逻辑中。

## 构建与校验

```bash
npm run build   # 由 src/ 生成 client.js（唯一产物）
npm run check   # 发布前门禁
```

`npm run check` 检查：

- 每个层单独语法正确；
- `client.js` 与 `src/` 一致（不一致就说明忘了 build）；
- `package.json` / `locale/*.json` 可解析，且 `name` 是带 scope 的、没有 `private`；
- `meta.detail` 声明的文档存在、恰好一张图、图片存在；
- `icon.svg` 是 SVG 且小于 256 KiB；
- `files` 里每一项都能解析，且包含运行必需文件。

`prepublishOnly` 挂了 `npm run check`，所以 `npm publish` 前会强制跑一遍。

## 打包

```bash
npm pack --dry-run   # 核对清单
npm publish --access public --tag beta
```

`files` 会带上 `client.js`（构建产物）、`src/` 与 `scripts/`（便于审阅与重建）、`cordis.patch.yml`、`locale/`、`docs/`、`icon.svg` 与三个说明文件。
