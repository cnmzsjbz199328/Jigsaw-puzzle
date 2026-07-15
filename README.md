# Puzzle Plaza 🧩

一个活泼风格的在线拼图小游戏：上传任意图片，自动切成锯齿拼图块，拖动重组。界面为全英文，打开页面有开场欢迎屏（Welcome to Puzzle Plaza!）。

拼图引擎使用 [headbreaker](https://github.com/flbulgarelli/headbreaker)，构建工具为 [Vite](https://vitejs.dev/)。

## 快速开始

```bash
npm install        # 安装依赖
npm run dev        # 本地开发（默认 http://localhost:5173）
npm run build      # 产出 dist/ 生产构建
npm run preview    # 本地预览生产构建
npm run deploy     # 构建并部署到 Cloudflare Workers
```

部署需要已登录的 wrangler（`npx wrangler login`）。

## 项目结构

```
index.html              静态页面骨架（模块挂载点）
wrangler.jsonc          Cloudflare Workers 静态资源部署配置
src/
├── main.js             入口：组装模块、编排游戏流程（重建/计时/完成）
├── config.js           难度档位、舞台尺寸、引擎参数等全部配置
├── core/
│   ├── event-bus.js    发布/订阅事件总线（含全部事件的约定清单）
│   ├── puzzle.js       headbreaker 引擎封装（PuzzleController）
│   └── timer.js        秒级计时器
├── ui/
│   ├── intro.js        开场欢迎屏
│   ├── toolbar.js      工具栏（选图/难度/重开/偷看 + 计时/进度徽章）
│   ├── stage.js        舞台（空状态/完成横幅/彩纸屑/偷看覆盖层/尺寸计算）
│   └── sidebar.js      原图对照卡片 + 灯箱
├── utils/
│   ├── format.js       mm:ss 时间格式化
│   └── image-loader.js File → HTMLImageElement
└── styles/             按模块拆分的样式（tokens.css 定义主题令牌）
```

## 架构约定

- **模块之间不互相引用**，只通过 `core/event-bus.js` 的事件总线通信；事件名与载荷的约定集中写在该文件的注释里。
- **UI 层不感知 headbreaker**：引擎细节全部封装在 `core/puzzle.js`，对外只暴露 `build()` 并把引擎回调翻译成总线事件。
- **配置集中**：难度、尺寸策略、引擎参数等"魔法数字"都在 `src/config.js`。
- 难度下拉选项由配置动态生成，`index.html` 中不写死。
