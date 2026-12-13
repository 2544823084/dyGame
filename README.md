# 西游·八十一难

> 卡牌构筑 × 回合制战斗 × Roguelike 闯关 —— 抖音小游戏
> 原型 v0.1 · 纯 Canvas 2D 自研引擎 · **零外部图片资源**（美术全部程序化绘制）

选师徒四人之一，带一手牌一路向西。每回合 3 点真气，看敌人意图算牌，靠加牌与法宝越打越强，死在半路就重来一世。

## 画面

| 标题 | 选角 |
|---|---|
| ![标题](docs/screenshots/01-title.png) | ![选角](docs/screenshots/02-select.png) |

| 取经路线图 | 战斗 |
|---|---|
| ![地图](docs/screenshots/04-map.png) | ![战斗](docs/screenshots/05-battle.png) |

| 妖王战（19.5:9） | 战后三选一 |
|---|---|
| ![妖王](docs/screenshots/tall-03-boss.png) | ![奖励](docs/screenshots/08-reward.png) |

| 商店 | 奇遇 |
|---|---|
| ![商店](docs/screenshots/09-shop.png) | ![奇遇](docs/screenshots/11-event.png) |

> 截图由 `tools/render-check.js` 用**真实 Chrome + CDP** 自动跑出来的：脚本会真的点击按钮、真的拖拽卡牌，覆盖两种屏幕比例，并在结束时检查控制台错误。

---

## 验证分层（本项目怎么保证"没坏"）

| 层 | 工具 | 覆盖 |
|---|---|---|
| 逻辑 | `tools/test.js` | 数据完整性、300 场自动对局、难度梯度、终局可达性、存档往返 |
| 流程 | `tools/flow-test.js` | 12 局端到端：点地图 → 战斗 → 奖励 → 商店 → 休整 → 奇遇 → 结算 |
| 渲染 | `tools/scene-render.js` + `tools/rasterize.py` | 无浏览器环境下把 20 个界面的绘制指令光栅化成 PNG |
| 真实浏览器 | `tools/render-check.js` | 无头 Chrome 真点击真拖拽，两种分辨率截图 + 控制台零错误 |
| 产物 | `tools/check-bundle.js` | 打包后能否加载、体积是否 < 4MB 主包上限 |

### 这些验证实际抓到的关键 bug

1. **输入判定用对象身份比较（致命）** —— 热区每帧重建，`reg === downRegion` 永远为假，**真机上任何按钮都点不动**。`flow-test` 因为直接调用 `onClick` 绕过了输入层，所以没发现；是真实浏览器里点不动才暴露的。改为按矩形比对。
2. **拖拽出牌从未生效** —— 拖拽事件只派发给热区处理器，而战斗场景把它实现成了场景方法。改为两者都派发。
3. **战斗布局在 16:9 上主角与妖怪重叠** —— 原本用固定像素偏移，只在 19.5:9 上成立。改为按 HUD 与手牌之间的可用高度按比例分配，并在 3 敌时按宽度二次收缩。
4. **所有状态图标显示「?」** —— 绘制层与状态层用了两套不同的键名（`strength` vs `li_liang`）。统一以 `XY.keywords` 为唯一数据源。
5. **章节推进死循环** —— `run.act` 被钳制在 2，灵山终局永远到不了，游戏**实际不可通关**。改为允许 act 3 并生成 3 层短章。

---

## 现在就能玩

### 浏览器（最快）

直接双击 `index.html`，或者起个本地服务：

```bash
# 任选其一
npx serve .
python -m http.server 8080
```

然后打开 `http://localhost:8080/`。

> 用桌面浏览器时建议把窗口拉成竖屏比例（如 390×844），或用开发者工具的设备模拟。

### 抖音小游戏

```bash
node tools/build.js          # 产出 dist/game.js + game.json + project.config.json
```

用「抖音开发者工具」打开 **`dist/` 目录**（不是仓库根目录）即可预览。上传前记得：

1. 把 `dist/project.config.json` 里的 `appid` 换成你自己的小游戏 AppID；
2. 确认已接入侧边栏复访（**平台强制必接，未接入会拦截上传**，本项目已实现，见 `src/platform.js`）；
3. 主包体积上限 4MB —— 当前产物约 **241KB**，非常安全。

---

## 工程结构

```
.
├── index.html              # 浏览器入口（无构建步骤，直接加载 src/）
├── dist/                   # 抖音小游戏发布目录（node tools/build.js 生成）
│   ├── game.js             #   单文件打包产物
│   ├── game.json
│   └── project.config.json
├── src/
│   ├── platform.js         # 平台适配层：tt / 浏览器双端、存储、分享、录屏、侧边栏
│   ├── core/
│   │   ├── util.js         # 工具、可复现随机数
│   │   ├── tween.js        # 补间动画
│   │   ├── audio.js        # 程序化音效（WebAudio，不可用时静默降级）
│   │   ├── draw.js         # 画布适配、面板、文字、图标、程序化角色绘制
│   │   ├── ui.js           # 立即模式 UI（绘制即注册热区）
│   │   └── engine.js       # 场景栈 + 主循环 + 输入分发
│   ├── data/               # 纯数据：58 卡 / 15 妖 / 29 法宝 / 12 奇遇 / 4 角色
│   ├── view/cardview.js    # 卡面渲染（含自动缩字号、避头尾断行）
│   ├── battle.js           # 战斗引擎（纯逻辑，零渲染依赖，可无头运行）
│   ├── run.js              # 局内进程：地图生成、经济、存档
│   └── scenes/             # 标题 / 选角 / 地图 / 战斗 / 奖励 / 商店 / 休整 / 奇遇 / 结算
├── tools/
│   ├── test.js             # 逻辑冒烟测试 + 300 场 AI 自动对局调平
│   ├── build.js            # 打包成抖音单文件产物
│   ├── check-bundle.js     # 校验打包产物可加载、体积合规
│   ├── scene-render.js     # 用记录式 Canvas 抓取各场景绘制指令
│   ├── recorder-ctx.js     # CanvasRenderingContext2D 记录器
│   ├── rasterize.py        # 把绘制指令光栅化成 PNG（Pillow）
│   └── shots/              # 自动生成的全场景截图
└── docs/
    ├── GDD.md              # 完整设计文档
    ├── launch-checklist.md # 抖音上架合规清单
    └── research/           # 平台技术调研（含官方文档出处）
```

---

## 开发命令

```bash
node tools/test.js           # 逻辑测试 + 平衡模拟（300 场自动对局）
node tools/build.js          # 打包抖音产物到 dist/
node tools/check-bundle.js   # 校验产物：可加载、体积 < 4MB、无 eval/Function/Proxy

# 可视化回归（无浏览器环境）：把绘制指令光栅化成 PNG
node tools/scene-render.js
python tools/rasterize.py    # 需要 Pillow，输出到 tools/shots/

# 真实浏览器回归（需要本机 Chrome/Edge）：真点击、真拖拽、双分辨率截图
node tools/render-check.js
```

`tools/shots/` 里是全部界面的自动截图，改完 UI 后重跑一次就能肉眼对比，不需要开浏览器。

---

## 技术要点

**为什么自研而不用 Cocos/Laya**

抖音小游戏主包上限 4MB，引擎运行时就要吃掉 1–3MB。本作是 2D 卡牌，不需要物理、骨骼、3D，自研 Canvas 2D 的逻辑代码约 240KB，把 4MB 全部留给未来真美术。

**为什么战斗引擎是纯逻辑**

`src/battle.js` 不引用任何绘制代码，可在 Node 里无头运行几千场对局。这让「改数值 → 跑 300 场 → 看胜率」变成几秒钟的事，而不是靠手感拍脑袋。

**帧驱动的战斗流程**

抖音 iOS 端 Promise 会退化成宏任务，所以战斗回合用**步骤队列**推进（`B.step` / `B.update(dt)`），每一帧结算一个动作，天然可暂停、可断点、可加速。

**立即模式 UI**

按钮不是在场景里维护一堆对象，而是在 `render()` 里画出来的同时注册热区（`src/core/ui.js`）。永远不会出现「状态和界面不同步」的 bug，代价是每帧重建热区（750 宽下开销可忽略）。

**平台层的两条硬约束**

- 触摸坐标：官方字段表写 `screenX/screenY`，教程示例用 `clientX/clientY` —— 两个都读。
- 侧边栏：必须在 `game.js` 运行时机同步 `tt.onShow`，晚了收不到回调，用户从侧边栏回来领不到奖励会投诉。

---

## 当前进度

| 模块 | 状态 |
|---|---|
| 战斗系统（真气/格挡/17 种状态/意图/暴击/蓄力） | ✅ 可玩 |
| 4 角色、58 张卡、15 种妖、29 件法宝、12 个奇遇 | ✅ 可玩 |
| 3 章 × 9 层随机地图、商店、休整、妖王、结算 | ✅ 可玩 |
| 程序化美术、音效、动画、震屏 | ✅ |
| 抖音适配（侧边栏 / 分享 / 录屏 / 激励视频接口） | ✅ 接口就绪，未接广告位 |
| 存档续玩 | ⏳ 序列化已就绪，UI 未接 |
| 新手引导 | ⏳ 仅有玩法说明弹窗 |
| 真美术 / BGM / 图鉴 / 每日挑战 | ⏳ 见 GDD §13 排期 |

---

## 已知问题

- **章节推进曾死循环**（已修）：`run.act` 被钳制在 2，导致灵山终局永远到不了；现允许达到 act 3 并生成 3 层短章。
- 奇遇里的「立刻遭遇战斗」分支复用了普通敌池，尚未做专属敌人。
- 战斗胜利后没有「战斗过程回放 / 分享切片」，录屏只录了过程没有引导分享。

---

## 文档

- [游戏设计文档（GDD）](docs/GDD.md) —— 玩法、数值、经济、排期
- [抖音上架合规清单](docs/launch-checklist.md) —— 提审前逐条勾
- [平台技术调研](docs/research/douyin-platform.md) —— 官方规范原文摘录与出处
