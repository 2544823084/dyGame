# 抖音小游戏平台技术规范与上架要求研究简报

> **面向对象**：自研 Canvas 2D 卡牌游戏项目<br>
> **调研时间**：2026-12-12<br>
> **调研方式**：直连抓取 `developer.open-douyin.com` 官方文档页面的内嵌结构化数据（页面为 SPA，正文藏于 `_ROUTER_DATA` 内联 JSON，已逐页解析提取）<br>
> **可信度标注**：**A** = 官方文档原文明确表述；**B** = 官方文档推断/间接表述；**C** = 第三方非官方来源；**未确认** = 未找到可靠依据

> ⚠️ 关于调研工具的限制说明：本次 `web_search` 后端不可用（返回 HTTP 402 Insufficient Balance），Bing/Baidu/Sogou 等通用搜索亦被重定向或验证码拦截。因此本简报**全部事实均来自对官方文档站点的直接抓取**，而非搜索引擎摘要。这实际上提高了可信度，但也意味着**没有覆盖到官方文档之外的行业数据**（尤其第 8 节品类数据）。

---

## 目录

1. [工程结构](#1-工程结构)
2. [运行环境](#2-运行环境)
3. [存储与登录](#3-存储与登录)
4. [变现：广告与内购](#4-变现广告与内购)
5. [增长：分享、录屏、侧边栏](#5-增长分享录屏侧边栏)
6. [上线流程与合规](#6-上线流程与合规)
7. [性能与体验建议](#7-性能与体验建议)
8. [品类数据](#8-品类数据)
9. [面向本项目的结论与行动清单](#9-面向本项目的结论与行动清单)
10. [未确认 / 存疑清单](#10-未确认--存疑清单)
11. [参考来源汇总](#11-参考来源汇总)

---

## 1. 工程结构

### 1.1 入口文件

小游戏的代码入口是**根目录下的 `game.js`**，由框架自动执行，**不需要也不可能通过 `game.json` 配置**（`game.json` 中没有 `main`/`entry` 类字段）。

官方新手教程给出的最小项目结构：**[A]**

```
my-douyin-game/
├── game.js             // 小游戏的主入口文件
├── game.json           // 小游戏的配置文件
├── icon.png            // icon
└── project.config.json // 项目配置文件
```

- 来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/newbie-tutorial>

进阶指南对运行模型的描述：**"可将小游戏视为仅有全屏 Canvas 的页面，无 DOM 与 CSS，仅能执行 JS，代码从 game.js 入口启动"**。**[A]**
- 来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/study-guide>

### 1.2 `game.json` 必需字段与作用

**重要结论：`game.json` 中所有字段的"必填"列均为「否」。** 即从 schema 角度看没有强制必填项；但 `deviceOrientation` 事实上必须显式设置（否则默认 `landscape`，与抖音以竖屏为主的体验冲突）。**[A]**

完整字段表（官方原文）：

| 属性 | 类型 | 必填 | 默认值 | 描述 | 最低版本 |
|---|---|---|---|---|---|
| `deviceOrientation` | String | 否 | `'landscape'` | 设置屏幕方向 | – |
| `showStatusBar` | Boolean | 否 | `false` | 是否显示状态栏 | – |
| `networkTimeout` | Object | 否 | – | 网络请求超时时间（毫秒） | – |
| `workers` | String | 否 | – | 多线程 Worker 配置项 | – |
| `ttNavigateToMiniGameAppIdList` | String Array | 否 | – | 需跳转的小游戏列表（相关接口已废弃，不建议使用） | 1.23.0 |
| `openDataContext` | String | 否 | – | 小游戏开放数据域目录 | 1.11.0 |
| `subPackages` | Object | 否 | – | 分包结构配置 | 1.88.0 |
| `menuButtonStyle` | String | 否 | – | 右上角更多面板深浅色模式 | 3.16.0 |
| `enableIOSHighPerformanceMode` | Boolean | 否 | `false` | iOS 是否开启高性能模式 | 3.43.0 |
| `plugins` | Object | 否 | – | 插件配置（内测中，声明平台不支持的插件会编译报错） | 3.65.0 |

`deviceOrientation` 合法值：`portrait`（竖屏，不随手机旋转）、`landscape`（home 键在右侧的横屏）。

`networkTimeout` 子字段（默认值均为 `60000` 毫秒）：`request` / `connectSocket` / `uploadFile` / `downloadFile`。

`menuButtonStyle` 合法值：`light` / `dark`。

`subPackages` 元素结构：

| 字段 | 类型 | 说明 |
|---|---|---|
| `name` | string | 分包别名，`tt.loadSubpackage` 使用 |
| `root` | string | 分包根目录或 js 文件 |

> ⚠️ 文档特别提示：**"注意这里 subPackages 是驼峰命名"**（不是 `subpackages`）。

- 来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/mini-game-configuration>
- 来源（分包细节）：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/basic>

**卡牌游戏建议的 `game.json`：**

```json
{
  "deviceOrientation": "portrait",
  "showStatusBar": false,
  "menuButtonStyle": "dark",
  "networkTimeout": {
    "request": 10000,
    "downloadFile": 10000
  }
}
```

### 1.3 `project.config.json`

作用（官方原文）：**"是小游戏的项目配置文件，主要包括了针对小游戏项目配置的一些信息，例如项目名称，App ID，项目配置等内容。这些内容可以在开始创建项目的过程中通过开发者工具生成，开发者也可以根据需要进行修改和配置。"** **[A]**

官方字段表（顶层，可见部分）**[A]**：

| 字段名 | 类型 | 说明 |
|---|---|---|
| `appid` | string | 小游戏的 AppID（**只在新建项目时读取**） |
| `projectname` | string | 项目名称（**只在新建项目时读取**） |
| `setting` | object | 项目配置（编译/上传行为开关） |
| `packOptions` | object | 打包配置选项 |
| `scripts` | boolean | 启用自定义处理命令 |
| `compileType` | string | 编译类型；小游戏项目为普通小游戏项目（对应值 `minigame`）**[B]** |
| `condition` | object | 自定义编译条件（被 IDE「添加编译模式」读取） |
| `miniprogramRoot` / `cloudfunctionRoot` 等 | string | 目录类配置（多为小程序遗留字段） |

`setting` 中与工程最相关的开关（均为小游戏通道常见值）**[A]**：

| 字段 | 说明 |
|---|---|
| `es6` / `enhance` | 是否启用 ES6 转 ES5 / 增强编译 |
| `minifyJS` / `minifyWXML` / `minifyWXSS` | 上传时是否自动压缩 |
| `urlCheck` | 是否校验网络请求的域名白名单 |
| `useCompilerPlugins` | 编译插件，如 `["typescript", "less"]` |
| `ignoreUploadUnusedFiles` | 上传时是否过滤无依赖文件 |
| `uglifyFileName` | 上传代码时是否混淆文件名 |

`packOptions`（自 IDE **4.2.7** 版本起支持）**[A]**：

- 支持 `include` 与 `ignore` 两个数组，`include` 优先级高于 `ignore`。
- 元素 `type` 合法值：`folder` / `file` / `suffix` / `prefix` / `regexp` / `glob`。
- `include` 仅限后缀名符合白名单规则的文件。
- **`ignore` 掉的文件不计入包体积计算** —— 这对卡牌游戏的设定稿、PSD、测试数据很有用。

```json
{
  "description": "项目配置文件",
  "appid": "ttxxxxxxxxxxxxxxxx",
  "projectname": "card-game",
  "compileType": "minigame",
  "setting": {
    "es6": true,
    "minifyJS": true,
    "urlCheck": true,
    "ignoreUploadUnusedFiles": true
  },
  "packOptions": {
    "ignore": [
      { "type": "folder", "value": "art-source" },
      { "type": "suffix", "value": ".psd" },
      { "type": "glob", "value": "test/**/*.js" }
    ]
  }
}
```

- 来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/code-edit/project-config>

> ⚠️ **注意**：该文档页混入了大量小程序专用字段（`pages`、`tabBar`、`navigationBarBackgroundColor`、`app.ttss` 等），这些对小游戏无效。请只使用上表列出的字段，其余会被忽略。

### 1.4 代码包体积限制

这是本次调研中**最明确、最重要的硬约束**。官方原文 **[A]**：

> **普通小游戏包**：未配置分包的场景下，每个小游戏允许上传的代码包总大小上限为 **20MB**。
>
> **分包后小游戏包**：对于配置了分包的小游戏，默认限制为：
> - 小游戏整体包（小游戏包整个目录）大小不超过 **20MB**，**开通虚拟支付后的小游戏不超过 30MB**；
> - 单个**主包**不超过 **4MB**；
> - 单个分包大小不超过 **20MB**，开通虚拟支付后不超过 **30MB**。

- 来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/introduction>
- 分包功能最低基础库：**1.88.0**；开发者工具需 ≥ **2.0.6**。

汇总表：

| 项目 | 未分包 | 分包（未开虚拟支付） | 分包（已开虚拟支付） |
|---|---|---|---|
| 主包上限 | 20MB（即整包） | **4MB** | **4MB** |
| 单个分包上限 | — | 20MB | 30MB |
| 整包/总大小上限 | **20MB** | **20MB** | **30MB** |

**对卡牌游戏的含义：** 4MB 主包极紧。主包只能放：`game.js` 入口 + 核心框架代码 + 首屏 UI 图 + 启动进度条素材 + 基础音效。**卡面美术必须全部下沉到分包**，按"卡牌系列/章节"切分。

**分包打包与引用规则 [A]：**

- 配置在 `subPackages` 内的目录/js 会被打成一个个分包；**未配置的目录和 js 全部进主包**。
- **分包之间不可互相引用**：`stage1` 无法引用 `stage2` 的 JS 与资源，但可引用自己包内的。
- 后台会**同时编译两份代码包**（分包版 + 整包兼容版），旧客户端自动走整包兼容；开发时用 `tt.loadSubpackage` 是否存在做分支判断。
- 官方建议：**启动阶段加载分包必须展示加载进度**，避免黑屏流失。

### 1.5 模块化：CommonJS / ESM / npm

| 能力 | 结论 | 可信度 | 依据 |
|---|---|---|---|
| **CommonJS `require` / `module.exports`** | ✅ 支持，**这是官方规定唯一的模块加载规范** | **A** | 模块化文档明确"模块加载采用 CommonJS 规范" |
| **ES Module `import` / `export`** | ❌ **官方文档未提及任何 ESM 支持**；文档只描述 CommonJS。不建议使用原生 ESM | **B**（未确认"一定不支持"，但无任何官方支持证据） | 同上 |
| **直接 `require('node_modules/xxx')`** | ❌ **不支持**。原文："抖音小游戏暂不支持直接引入 node_modules" | **A** | 同上 |
| **npm 构建** | ⚠️ **部分存在**。原文给出两种方案：① 手动把依赖代码拷进项目目录；② "使用平台支持的 npm 管理功能"。**但官方文档站内未找到独立的「npm 构建」操作文档** | **B**（存在但细节未确认） | 同上 |
| **TypeScript** | ✅ 支持，但需**自行编译**。原文："抖音小游戏运行环境仅支持 JavaScript 文件""所有 .ts 源文件默认不会包含在最终发布包中" | **A** | TypeScript 支持文档 |

**官方模块化注意事项 [A]：**

1. `exports` 实质是 `module.exports` 的引用，修改 `exports` 指向可能导致异常，**建议优先使用 `module.exports`**。
2. 循环引用可能导致未定义行为。
3. 全局变量应谨慎使用，避免命名冲突。
4. 提供全局对象 **`GameGlobal`**（类比浏览器的 `window`），用于跨文件数据共享。

```js
// common.js —— 推荐写法
function sayHello(name) { console.log(`Hello ${name} !`); }
module.exports.sayHello = sayHello;

// a.js —— 跨文件共享
GameGlobal.globalData = 1;

// b.js
console.log(GameGlobal.globalData); // 输出 1
```

- 来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/modular>
- 来源（TS）：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/code-edit/typescript-support>

### 1.6 构建工具要求

| 问题 | 结论 | 可信度 |
|---|---|---|
| 是否强制要求某个构建工具？ | **❌ 不强制**。纯手写 `game.js` + `require` 即可直接上传（官方新手教程全流程未使用任何构建工具） | **A** |
| 是否支持 TS / Less 等预处理？ | ✅ 支持，两种方式：① `project.config.json` → `setting.useCompilerPlugins: ["typescript","less"]`；② `setting` 中的 `beforeUpload` / `beforePreview` 自定义处理命令（如 `tsc`） | **A** |
| 转译产物要求 | 编译后 `.js` 路径必须与原始 `.ts` 路径保持一致；上传时 IDE 会做 **UTF-8 编码校验**（iOS 仅支持 UTF-8） | **A** |
| 主流打包器（webpack/vite/rollup） | 官方文档未提供配置指南；社区通常做法是打包成单个 bundle + CommonJS 输出。**属未确认领域** | **未确认** |

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/mini-app-developer-instrument>（UTF-8 校验）
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/code-edit/typescript-support>

**类型声明（重要工程资产）：** 平台提供 API 类型声明文档，可显著改善 TS 开发体验。
- <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/api-type-declaration>

---

## 2. 运行环境

### 2.1 JS 执行引擎（分平台）

| 平台 | 引擎 | 可信度 |
|---|---|---|
| Android 客户端 | **V8** | **A** |
| iOS 客户端 | **JavaScriptCore** | **A** |
| 开发者工具 | **Electron**（基于 Chromium） | **A** |

**关键运行时限制（对卡牌游戏逻辑影响很大）[A]：**

- **❌ 禁止 `eval()`**
- **❌ 禁止 `new Function()`**
  > 原文："基于平台安全策略，抖音小游戏运行环境禁止以下动态代码执行行为：禁止使用 eval() 函数执行代码；禁止通过 new Function() 构造函数动态创建函数"
- **❌ `Proxy` 对象「全版本不可用」**
- 基础库内置 **core-js** polyfill，但**语法差异无法通过 Polyfill 解决**；使用 async/await 等高级语法需配合编译工具转译。
- ⚠️ **iOS 15 及以下 Promise 时序缺陷**：Promise 回调退化为宏任务（非标准微任务）。iOS 16+ 已修复。官方给的可复现示例：
  ```js
  // 标准环境输出：[1,2,3,5,6]
  // iOS15 环境输出：[1,2,3,6,5]
  ```
  **对本项目的含义**：卡牌游戏的异步战斗结算若依赖 Promise 微任务顺序（例如"抽牌→结算→再抽牌"链式 `.then`），在 iOS 15 上可能出现顺序错乱。**建议用显式状态机或回调队列替代 Promise 链来驱动回合流程。**

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/env>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/js-support>

### 2.2 `tt` 全局对象

`tt` 是小游戏的核心全局 API 命名空间（等价于微信小游戏的 `wx`）。官方文档中所有平台能力均以 `tt.xxx` 暴露。

- API 总览：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/overview>
- 能力探测：`tt.canIUse('requestGamePayment.object.goodType')` 形式的**点路径探测**，用于版本兼容 **[A]**

### 2.3 Canvas 创建与触摸事件

**Canvas 模型 [A]：**

> "抖音小游戏采用**单上屏画布 + 多离屏画布**的设计模式"
> `tt.createCanvas()`："首次调用创建的是显示在屏幕上的画布，之后调用创建的都是离屏画布。"

```js
// 首个 createCanvas 即上屏画布
const mainCanvas = tt.createCanvas();
const ctx = mainCanvas.getContext('2d');   // 2D 上下文
// WebGL 需基础库 1.31.0+
const gl = mainCanvas.getContext('webgl');

// 后续 createCanvas 均为离屏画布
const offscreen = tt.createCanvas();
```

**⚠️ 高分屏模糊问题（官方明确给出解法）[A]：**

> "如果上屏 Canvas 出现绘制模糊，则需要对上屏 Canvas 进行缩放。举例如下：假如 `tt.getSystemInfo` 中返回的 `screenWidth` 为 360，`screenHeight` 为 640，`pixelRatio` 为 2，你需要主动设置 `canvas.width = screenWidth * pixelRatio; canvas.height = screenHeight * pixelRatio;` 才能获得清晰的渲染效果。**但这样设置会对渲染速度和内存占用有一些影响。**"

```js
const info = tt.getSystemInfoSync();
const dpr = info.pixelRatio;
const canvas = tt.createCanvas();
canvas.width  = info.screenWidth  * dpr;
canvas.height = info.screenHeight * dpr;
const ctx = canvas.getContext('2d');
ctx.scale(dpr, dpr);          // 之后即可用逻辑像素坐标绘制
```

Canvas 对象可用方法（最低版本 1.31.0）**[A]**：`dispose()`（主动释放 canvas 资源）、`toTempFilePath()`、`toTempFilePathSync()`、`getContext()`、`toDataURL()`、`width`、`height`。

> ⚠️ 配置开启**开放数据域**后，主域所有 canvas 不能调用 `toTempFilePath` / `toTempFilePathSync` / `toDataURL`。

**触摸事件 [A]：**

| API | 说明 | 最低版本 |
|---|---|---|
| `tt.onTouchStart` | 监听开始触摸事件 | 1.0.0 |
| `tt.onTouchMove` | 监听触点移动事件 | 1.0.0 |
| `tt.onTouchEnd` | 监听触摸结束事件 | 1.0.0 |
| `tt.onTouchCancel` | 监听触点失效事件 | 1.0.0 |
| `tt.offTouchStart` / `offTouchMove` / `offTouchEnd` / `offTouchCancel` | 对应取消监听 | 1.0.0 |

回调参数结构 **[A]**：

```
TouchData
├── touches: Touch[]         // 当前所有触摸点的列表
├── changedTouches: Touch[]  // 触发此次事件的触摸点列表
└── timeStamp: number        // 事件触发时间戳

Touch
├── identifier: number       // 唯一标识符，一次触摸全过程不变
├── screenX: number          // 相对屏幕左边沿的 X
└── screenY: number          // 相对屏幕上边沿的 Y
```

> ⚠️ **重要 API 陷阱**：官方只列出了 `screenX` / `screenY`，**未在字段表中列出 `clientX` / `clientY` / `pageX` / `pageY`**。但官方新手教程的示例代码却用了 `touch.clientX` / `touch.clientY`。这是文档内部不一致。**建议用 `screenX/screenY` 并以真机验证**（在无 DOM 的小游戏环境中，`screenX` 即等价于页面坐标）。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/system/click-event/tt-on-touch-start>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/picture/tt-create-canvas>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/game-interaction>
来源（渲染）：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/render>

### 2.4 `tt.getSystemInfoSync`

**说明 [A]**："通过 getSystemInfoSync 和 getSystemInfo 获取到的所有宽高单位均为设备的**逻辑分辨率**，设备的物理分辨率为逻辑分辨率 × 设备像素比。"

返回字段（节选，全部为 1.0.0 起支持除注明者）**[A]**：

| 字段 | 说明 |
|---|---|
| `system` | 操作系统版本，如 `"11.4"`、`"8.0.0"` |
| `platform` | `"ios"` / `"android"` / `"openHarmony"` |
| `brand` | 手机品牌，如 `"Apple"`、`"Xiaomi"` |
| `model` | 手机型号 |
| `version` | **宿主 App 版本号**（抖音/头条），如 `"6.7.8"` |
| `appName` | 宿主 App 名称，如 `"Toutiao"` |
| `SDKVersion` | 客户端基础库版本 |
| `screenWidth` / `screenHeight` | 屏幕宽高（逻辑像素） |
| `windowWidth` / `windowHeight` | 可使用窗口宽高 |
| `pixelRatio` | 设备像素比 |
| `safeArea` | **1.51.0+**，安全区域 `{left,right,top,bottom,width,height}` |
| `deviceScore` | **1.79.0+**，机型性能评分 `{cpu,gpu,memory,overall}` |
| `deviceOrientation` | **3.66.0+**，设备方向 |

**`deviceScore` 是卡牌游戏做画质分档的官方依据 [A]：**

> "分数越高说明设备越好，其中 **(0, 7.30) 为低端机，[7.30, 8.51) 为中端机，[8.51, +∞) 为高端机**。如果获取不到对应分数，返回 -1。"

```js
const info = tt.getSystemInfoSync();
const score = info.deviceScore && info.deviceScore.overall;
const tier = (score === -1 || score === undefined) ? 'mid'
           : score < 7.30 ? 'low'
           : score < 8.51 ? 'mid' : 'high';
// 低端机：关粒子特效、降帧到 30、卡面降采样
```

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/system/system-information/tt-get-system-info-sync>

### 2.5 屏幕适配与安全区（刘海屏）

**`safeArea` 官方定义 [A]（1.51.0+）：**

> "在竖屏正方向下的安全区域。安全区域指的是一个可视窗口范围，处于安全区域的内容**不受圆角（corners）、齐刘海（sensor housing）、小黑条（Home Indicator）影响**。"

**`tt.getMenuButtonLayout()` 官方定义 [A]（1.25.0+）：**

> "获取菜单按钮（右上角胶囊按钮）的布局位置信息。坐标信息以屏幕左上角为原点。"
> 返回 `{width, height, top, bottom, right, left}`，**单位均为 dp**。

**右上角胶囊遮挡是抖音小游戏最高频的适配事故**，卡牌游戏的"牌库/设置/资源条"经常压在这个区域下。

```js
function computeSafeLayout() {
  const info = tt.getSystemInfoSync();
  const sa = info.safeArea || {
    top: 0, left: 0,
    right: info.screenWidth,
    bottom: info.screenHeight,
    width: info.screenWidth,
    height: info.screenHeight
  };
  let menu = null;
  try { menu = tt.getMenuButtonLayout(); } catch (e) {}
  return {
    // 顶部让出：安全区顶部 与 胶囊底部 取大者
    topInset: Math.max(sa.top, menu ? menu.bottom : 0),
    bottomInset: info.screenHeight - sa.bottom,   // 小黑条高度
    leftInset: sa.left,
    rightInset: info.screenWidth - sa.right,
    safeWidth: sa.width,
    safeHeight: sa.height
  };
}
```

**审核规范中对适配的硬性要求 [A]**（原文）：

> "特殊机型保证游戏功能可用性，如**刘海屏和挖孔屏等适配**。"
> "游戏视觉上可交互按钮各功能按钮均可正常点击，**可交互按钮不与小游戏框架按钮重叠**。"
> "页面需根据移动端适配，不可直接出现 PC 页面结构。"

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/interface/menu/tt-get-menu-button-layout>
来源（审核）：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/standard>

**PC 端兼容提示 [A]**：抖音 Windows 直播伴侣场景下，鼠标事件会自动转触摸事件，但官方建议单独适配 `tt.onMouseDown` / `tt.onMouseMove` / `tt.onWheel` / `tt.onKeyDown`（键盘需基础库 3.54.0+）。

### 2.6 `requestAnimationFrame`

**✅ 完全支持，且是官方推荐的主循环方式 [A]。**

| 事实 | 可信度 |
|---|---|
| `requestAnimationFrame` 作为**全局属性直接调用**，无需 `window.` 前缀 | **A** |
| 最低版本 1.0.0 | **A** |
| 返回 `requestId`，可配合 `cancelAnimationFrame` | **A** |
| 回调内必须再次调用 `requestAnimationFrame` 才能续帧 | **A** |
| **默认渲染帧率 60 fps** | **A** |
| `tt.setPreferredFramesPerSecond(fps)` 锁帧，**有效范围 1–60**，最低版本 1.15.0 | **A** |
| "修改后，requestAnimationFrame 的回调频率会发生改变" | **A** |

官方原文：**"若想在下次重绘之前继续更新下一帧动画，那么回调函数自身必须再次调用 requestAnimationFrame。作为全局属性在全局直接调用即可。"**

```js
// 官方推荐的主循环形态
function gameLoop() {
  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);

// 卡牌游戏建议：静态界面降帧省电
tt.setPreferredFramesPerSecond(30);   // 主菜单/牌库浏览
tt.setPreferredFramesPerSecond(60);   // 战斗动画
```

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/frame-rate/request-animation-frame>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/frame-rate/tt-set-preferred-frames-per-second>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/render>

### 2.7 运行状态与进程生命周期

**[A] 冷启动 vs 热启动：**

| 类型 | 触发条件 | 资源加载 |
|---|---|---|
| 冷启动 | 首次打开；进程被终止后重启 | 需完整加载 |
| 热启动 | 短时间内重新打开；从后台恢复前台 | 无需重新加载 |

**进程终止条件 [A]**：后台超时（"通常几分钟"）、内存过高/系统资源紧张。
**iOS 特有 [A]**："当抖音客户端连续收到内存警告时，会主动终止游戏进程" → 建议监听 `tt.onMemoryWarning` 及时释放资源。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/running-mechanism>

### 2.8 全局对象兼容层（tt-adapter）

若不使用引擎而自研 Canvas，需注意真机**没有 BOM/DOM API，也就没有 `window`**。

官方提供 `tt-adapter.zip` 简易适配器，抹平部分 H5 能力差异 **[A]**。支持情况（✅ 表示仅支持核心功能，非完全对齐 Web 标准）：

| API | 支持 | API | 支持 |
|---|---|---|---|
| `canvas` | ✅ | `window` | ❌ |
| `document` | ✅ | `Node` | ❌ |
| `Image` / `Audio` / `AudioContext` | ✅ | `Element` | ❌ |
| `localStorage` | ✅ | `XMLHttpRequest` | ❌ |
| `fetch` | ✅ | `URL` | ❌ |
| `WebSocket` | ✅ | `mouseEvent` | ❌ |
| `touchEvent` / `pointerEvent` | ✅ | `ImageBitMap` | ❌ |
| `performance` / `TextEncoder` / `TextDecoder` / `base64` | ✅ | `Worker` / `location` | ✅ |
| `Blob` / `FileReader` / `EventTarget` / `Event` | ✅ | `navigator` / `matchMedia` | ✅ |

**使用要点 [A]**：`tt-adapter` 引入后，**上屏 canvas 已创建并挂载到全局 `window` 上，无需重新创建**；再调 `document.createElement('canvas')` 或 `tt.createCanvas()` 会创建离屏画布。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/adapter>

---

## 3. 存储与登录

### 3.1 本地缓存 API

| API | 说明 | 最低版本 |
|---|---|---|
| `tt.setStorageSync(key, data)` | 同步写入；同名 key 会覆盖 | 1.0.0 |
| `tt.getStorageSync(key)` | 同步读取 | 1.0.0 |
| `tt.setStorage` / `tt.getStorage` | 异步版本 | 1.0.0 |
| `tt.removeStorage(Sync)` | 删除指定 key | 1.0.0 |
| `tt.clearStorage(Sync)` | 清空全部 | 1.0.0 |
| `tt.getStorageInfo(Sync)` | 获取占用与上限信息 | 1.0.0 |

**容量上限（官方错误码中明确写死）[A]：**

> `104403 exceed storage max size 10Mb`

`tt.getStorageInfoSync()` 返回字段 **[A]**：

| 字段 | 说明 |
|---|---|
| `currentSize` | 占用空间大小，**单位 KB** |
| `limitSize` | 存储空间上限，**单位 KB，"一般来说会返回 10240"** |
| `keys` | 所有键名列表（string 数组） |

即 **单账号本地存储上限 10MB**，另有**单项最大长度限制**（错误码 `104402 exceed storage item max length`，具体字节数未在文档中给出 → **未确认**）。

```js
// 卡牌游戏存档建议：分 key 存储，避免单项过大
const SAVE_KEY = 'save_v1';
function saveGame(state) {
  try {
    tt.setStorageSync(SAVE_KEY, JSON.stringify(state));
  } catch (e) {
    // 104403：超限；需清理历史快照
    console.error('save failed', e);
  }
}
function loadGame() {
  try {
    const raw = tt.getStorageSync(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
```

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/data-caching/tt-set-storage-sync>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/data-caching/tt-get-storage-info-sync>

### 3.2 `tt.login` 登录流程与 openid 获取

**API 定义 [A]（最低版本 1.0.0，异步）：**

> "调用该 API 可以获取用户临时的登录凭证。"
> 参数：`force`（Boolean）—— "未登录时，是否强制调起登录框"，**默认值 `true`**。

**官方 Note 原文（这是理解登录模型的关键）[A]：**

> "`force` 为 `true` 时（默认值为 `true`），如果用户未在端登录（例如未在头条 App 登录），则会调起端的登录窗口，如果用户点击取消则会调用 `fail`。
> **只有端登录的用户 `success` 才有 `code`，否则只有 `anonymousCode`。**
> `code` 可以换取 `openid`，`openid` 是用户的唯一标识；
> `anonymousCode` 可以换取 `anonymous_openid`，**同一台手机 `anonymous_openid` 是相同的**。"

**完整流程（前端 + 服务端）[A]：**

```js
// 1) 前端获取临时凭证
tt.login({
  force: true,
  success(res) {
    // res.code           —— 已登录用户，可换 openid
    // res.anonymousCode  —— 未登录用户，可换 anonymous_openid
    const credential = res.code || res.anonymousCode;
    tt.request({
      url: 'https://your-server.com/api/login',
      method: 'POST',
      data: { credential, isAnonymous: !res.code },
      success(r) {
        const { token, openid } = r.data;   // 服务端下发的自有 session
        tt.setStorageSync('token', token);
      }
    });
  },
  fail(err) { console.error('login fail', err); }
});
```

**2) 服务端 `code2Session` 接口（官方表格原文）[A]：**

| 项 | 值 |
|---|---|
| HTTP URL | `https://minigame.zijieapi.com/mgplatform/api/apps/jscode2session` |
| HTTP Method | **GET** |
| Scope | `open.ttgame.mgplatform` |
| 权限要求 | 通过 `tt.login` 获取登录凭证后，服务端请求可换取 `session_key` 和 `openid` |
| 凭证时效 | "登录凭证 code，anonymous_code **只能使用一次**，非匿名需要 code，非匿名下的 anonymous_code 用于数据同步；匿名需要 anonymous_code" |

错误码 **[A]**：

| HTTP | 错误码 | 描述 |
|---|---|---|
| 200 | `0` | 请求成功 |
| 200 | `-1` | 系统错误 |
| 200 | `40014` | 未传必要参数 |
| 200 | `40015` | appid 错误 |
| 200 | `40017` | secret 错误 |
| 200 | `40018` | code 错误 |
| 200 | `40019` | anonymous code 错误 |

> ⚠️ **注意**：`code2Session` 返回 `openid` + `session_key`，**但官方文档页面正文为 SPA 动态渲染且抓取受限，`openid` 具体字段名与 `session_key` 长度未在可见表格中确认**。字段名为 `openid` / `anonymous_openid` / `session_key` 属强烈推断（**B**），需以实际调用返回为准。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/log-in/tt-login>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/server/log-in/code-2-session>
来源（服务端 API 索引）：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/server/server-api-introduction>

### 3.3 授权 scope 与隐私

**授权机制 [A]：**

- 未接受且未拒绝过 → 系统弹窗询问；已授权 → 直接调用；**已拒绝 → 不弹窗，直接进 fail 回调**（开发者必须兼容）。
- `tt.getSetting` 获取当前授权状态；`tt.openSetting` 打开设置界面；`tt.authorize` 提前发起授权。

**scope 表 [A]：**

| scope | 描述 | 对应接口 |
|---|---|---|
| `scope.userInfo` | 是否授权用户信息 | `tt.getUserInfo` |
| `scope.userLocation` | 是否授权地理位置 | `tt.getLocation` |
| `scope.record` | 是否授权麦克风功能 | `tt.getRecorderManager.start`、`tt.requestMicrophone` |
| `scope.camera` | 是否授权摄像头 | `tt.scanCode`、`tt.chooseImage`、`tt.chooseVideo` |
| `scope.album` | 是否授权保存到相册 | `tt.saveImageToPhotosAlbum`、`tt.saveVideoToPhotosAlbum` |
| `scope.screenRecord` | 是否授权录屏，**默认为开** | `tt.getGameRecorderManager` |
| `scope.calendar` | 是否授权向系统日历添加事件 | `tt.addPhoneCalendar` |

> **对本项目的含义**：卡牌游戏若不做社交/头像展示，理论上**完全可以不申请任何敏感 scope**，只走 `tt.login` 拿 `openid`（不需要用户授权弹窗，因为 `openid` 是平台侧标识，不是 `userInfo`）。这能大幅降低隐私合规成本与首屏打断。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/permission>

---

## 4. 变现：广告与内购

### 4.1 前置条件：流量主

**所有广告 API 的共同前置条件（官方 Prerequisite 原文）[A]：**

> "接入本能力需要先开通【流量主】能力，请前往小游戏开发者后台在「商业化」>「流量主」申请开通能力；在「流量主」>「广告管理」中创建对应广告位，获取广告位 id。"

发布流程文档同样确认：**"开发者在完成相关主体资质认证和对公验证后，即可在后台的抖音开放平台-商业化-流量主进行申请开通操作。"** **[A]**

### 4.2 三种广告形态对比

| 维度 | 激励视频 `tt.createRewardedVideoAd` | 插屏 `tt.createInterstitialAd` | Banner `tt.createBannerAd` |
|---|---|---|---|
| 最低版本 | **1.3.0** | **1.71.0** | **1.3.0** |
| 渲染方式 | 客户端原生渲染，覆盖整个 Canvas 之上 | 客户端原生渲染，开发者控制显示 | 客户端原生渲染，覆盖指定区域 |
| 支持方向 | **目前仅支持竖屏展示**；横屏游戏展示时会先切到竖屏 | 支持竖屏版和横屏版 | 竖屏/横屏均可 |
| 宿主支持 | 抖音、抖音极速版、今日头条、头条极速版、西瓜、火山（多端） | **仅抖音**，"今日头条等宿主暂不支持" | 多端 |
| 频次/刷新 | 无公开固定频次；`multiton` 再得模式可额外 1–4 次 | **错误码 2002 = 至少等 30 秒再请求** | `adIntervals` ≥ **30** 秒（不传则不自动刷新） |
| 尺寸限制 | 全屏 | 全屏 | 竖屏：最小宽 **300**，最大 `Math.floor(屏幕宽度)`；横屏：**128–208** |

**激励视频关键细节 [A]：**

- 原文："Video 广告是由客户端原生渲染，覆盖在整个小游戏 Canvas 区域之上。**观看广告时会暂停所有 JS 逻辑。** Video 广告展示的时候用户不能操作小游戏。"
- 原文："在 iOS 端，广告的播放和关闭会**触发 onShow 和 onHide 事件**，安卓则不会。但无论是否触发，在激励广告播放期间，游戏逻辑和渲染都会被暂停。"
- `multiton`（再得模式，2.74.0+）：`multitonRewardTimes` 合法范围 **1–4**，`multitonRewardMsg` 单个文案最大长度 **7**；**仅支持安卓系统的抖音和抖音极速版**。

**官方最佳实践（广告调用顺序）[A]：**

> "第一次通过 `tt.createRewardedVideoAd()` 创建广告对象后，`videoAd` 不会抛出任何事件，目前也不会自动加载。"
> "为了保证最佳价值，广告创建后可以在用户操作时**直接调用 show** 进行显示，而不需再次调用 load。"
> "任何针对 `onLoad` 事件的监听，都需要确保有调用 `videoAd.load()` 主动去加载的行为。"
> "正确的广告调用顺序应该是**先注册 `onLoad` 回调函数后，再去调用 `load` 方法**主动加载广告。"

```js
// 卡牌游戏：激励视频（复活/双倍奖励/免费抽卡）
const videoAd = tt.createRewardedVideoAd({ adUnitId: 'xxxxxxxx' });

videoAd.onError(err => {
  console.error('ad error', err);
  // 兜底：广告不可用时必须直接发奖，不可中断用户流程
  grantReward();
});

videoAd.onClose(res => {
  // res.isEnded === true 表示完整观看
  if (res && res.isEnded) grantReward();
  else tt.showToast({ title: '未看完广告，奖励未发放' });
});

// 推荐链路：用户点击 -> 直接 show（内部自动 load）
function showRewardAd() {
  videoAd.show().catch(() => {
    // show 失败则显式 load 后再 show
    videoAd.load()
      .then(() => videoAd.show())
      .catch(() => grantReward());  // 仍失败则发奖兜底
  });
}
```

**Banner [A]：**

```js
const bannerAd = tt.createBannerAd({
  adUnitId: 'xxxxxxxx',
  style: { left: 0, top: 100, width: 375 },   // width 竖屏最小 300
  adIntervals: 30                              // 自动刷新间隔（秒），≥30
});
bannerAd.onError(err => console.error(err));
bannerAd.show();
// 用完务必 destroy，否则常驻内存
```

> 原文提示："每个广告实例只会与一条固定的广告素材绑定。开发者如果想要展示另一条广告，需要创建一个新的 bannerAd 实例。"

**插屏 [A]：**

```js
const interstitialAd = tt.createInterstitialAd({ adUnitId: 'xxxxxxxx' });
interstitialAd.onError(err => console.error(err));
interstitialAd.load()
  .then(() => interstitialAd.show())
  .catch(err => console.error('interstitial failed', err));
// 再次创建前需 destroy；错误码 2002 表示需等待 ≥30 秒
interstitialAd.destroy();
```

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/tt-create-rewarded-video-ad>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/tt-create-interstitial-ad>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/tt-create-banner-ad>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/rewarded-video-ad/videoAdNotice>
来源（多端差异）：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/using-restriction>

### 4.3 广告合规红线（审核高频驳回）

官方《广告小游戏运营规范》原文 **[A]**，这些是**卡牌游戏最容易踩的坑**：

**必接/必做：**

- 触发广告的按钮上**必须增加明显的视频广告标识或相关文字提示**。
- 广告视频 icon 模板默认尺寸 **38×28 px**；载体为按钮时 icon 高度 = 按钮高度 × 40% 取 4 的倍数；**icon 必须位于同层级文案左侧**；不可纯描边、不可改透明度、不可改圆角与长宽比。
- **必须对广告不展示做兜底**："如不支持激励视频的低版本用户、广告调用失败等情况，应直接展示结果或给予奖励。"

**明令禁止（会导致驳回 / 封禁）：**

| 禁止项 | 原文要点 |
|---|---|
| 强制/诱导看广告 | "禁止未经用户允许直接触发广告、强弹广告或关卡任务强制用户观看广告" |
| 把广告作为解锁前置 | "**禁止将观看激励视频广告作为关卡解锁的前置条件**，出现不看广告不能正常体验游戏的情况" |
| 多次广告一次奖励 | "禁止出现观看多次激励视频广告才能获取一次奖励的情况" |
| 关闭按钮延迟 | "**禁止关闭广告按钮延迟超 3S 出现**" |
| 惯性点击诱导 | "禁止设计需要连续点击的游戏按钮，利用惯性点击导致用户误触广告，如：砸金蛋、开宝箱等" |
| Banner 遮挡 | "banner 广告页**不可遮挡游戏按钮及操作区**"；"**小游戏主场景不可摆放 banner 广告**"；"竖屏游戏广告页需**底部居中**展示" |
| 单屏多广告 | "流量主在单屏内容里展示多个广告位"、"在单个流程中设置多个广告位" |
| 付费免广告的关闭逻辑 | "流量主在小游戏内设计广告的关闭逻辑，包括但不限于：**付费免广告**、广告关闭按钮等" |
| 篡改样式 | 修改透明度、无规则缩放、缩进距屏幕边界 > 75px、遮挡广告标识 |
| 自营广告 | "禁止自行设置开屏广告、自营广告等其他广告样式" |

**处罚分级 [A]**：一级（限时整改）→ 二级（扣除收入 / 广告组件封禁）→ 三级（小游戏下架封禁 / 主体封禁）→ 四级（终止服务）。

- 来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/norms>

> ⚠️ **对卡牌游戏的关键警示**："付费免广告"被列为**违规**（属于"设计广告的关闭逻辑"）。这意味着**不能卖"免广告卡"**。若要变现免广告诉求，需改为"看广告得双倍奖励"的正向设计。

### 4.4 内购（虚拟支付）

**是否对普通开发者开放？—— 是的，但有资质门槛。** **[A]**

**开通前提条件（官方 access-process 原文，逐步）[A]：**

1. 在小游戏开发者后台 -【虚拟支付】查看能力，并申请开通（**未满足开通条件时，需先按说明补全资质认证**）。
2. 仔细阅读相关协议，勾选同意。
3. **开通收款商户**（虚拟支付 2.0 接入指引）。
4. 确认结算账户信息并填写银行账号。
5. **设置游戏币兑换汇率（注意：填写提交通过后将无法更改）**，设置服务端回调地址，提交申请等待审核。
6. 审核通过后即可使用支付 SDK 能力。

**最关键的资质门槛 —— 版号 [A]：**

官方《发布小游戏》文档原文：

> "开通内购能力：在开发者后台的**功能管理-支付**（注意通过主体认证，且**资质提交完全，例如版号必须提交**），按流程操作申请。"

即 **内购（虚拟支付）实质要求提交游戏版号**，而备案路线（无版号）只适用于纯广告变现。

**两套支付场景对比 [A]：**

| 场景 | API | 说明 | 版本门槛 |
|---|---|---|---|
| **游戏币支付** | `tt.requestGamePayment`（`buyQuantity` + `mode:'game'`） | 先充值游戏币再兑换道具 | 基础库 1.0.0 |
| **道具直购** | `tt.requestGamePayment`（`goodType:2` + `orderAmount`） | 直接购买指定道具/权益，无需游戏币转换 | 基础库 **3.47.0+**，抖音 **32.0.0+** |
| **iOS 支付** | `tt.openAwemeCustomerService` | **iOS 不走 `requestGamePayment`**，走客服/钻石通道 | — |

**游戏币价格档位（官方限定等级，单位：元）[A]：**

```
1 3 6 8 12 18 25 30 40 45 50 60 68 73 78 88 98 108 118 128
148 168 188 198 328 648 998 1288 1998 2998
```

> 计算公式原文："`buyQuantity * 游戏币单价 = 限定价格等级`。如：游戏币单价为 0.1 元，一次购买数量至少是 10 个。"

**道具直购代码示例 [A]：**

```js
if (tt.canIUse('requestGamePayment.object.goodType')) {
  tt.requestGamePayment({
    goodType: 2,          // 2 = 道具直购
    orderAmount: 10,      // 现金价格，单位【分】= 0.1 元
    goodName: '十连抽券',  // ≤ 10 个字符
    currencyType: 'CNY',  // 目前仅支持 CNY
    zoneId: '1',
    customId: 'ORDER_' + Date.now(),  // 必须唯一，否则报 -16000
    mode: 'game',
    env: 0,               // 目前仅支持 0（正式环境）
    platform: 'android',
    extraInfo: JSON.stringify({ userId: 'xxx', price: '1' }),  // 字符串，≤256 字符
    success(res) { /* 服务端校验后发货 */ },
    fail(res) { console.error(res); }
  });
} else {
  // 老版本回退到游戏币
  tt.requestGamePayment({
    currencyType: 'CNY',
    buyQuantity: 600,
    zoneId: '1',
    customId: 'ORDER_' + Date.now(),
    mode: 'game', env: 0, platform: 'android',
    success(res) {}, fail(res) {}
  });
}
```

**支付工程要点（官方 Bug & Tip 原文提炼）[A]：**

- 调用前**必须确认用户已登录**：用 `tt.checkSession` 检测，避免订单无法关联账户。
- **必须同时接入**前端回调 + 服务端回调，并用 `queryPayState` 主动查单兜底（回调无法 100% 触达）。
- 充值可能延迟到账：建议收到回调后**每 3 秒轮询游戏币余额，持续约 1 分钟**。
- **不要**把查询余额作为进入游戏的必要条件，失败时展示异常而非拒绝进入或显示 0。
- `customId` / `extraInfo` **强烈建议填写**，否则回调不含订单号，无法确定发货对象。
- **无沙盒环境**："目前暂不支持测试沙盒环境，在真机测试的过程中将使用**真实金额**进行支付，建议选择小额支付进行测试。"
- iOS 虚拟支付限制（审核规范）："**小游戏服务内容中涉及虚拟产品购买，iOS 平台暂不支持**，需删除 iOS 端支付相关（测试除外），任何为用户提供前往支付流程的路径/文案都将被拒绝。"

**分成与合规 [A]**：平台存在「减免版内购收益激励资格」与「一般版内购分成政策」两档；绕开收银台在第三方渠道售卖道具（含兑换码、代充）属违规，3 次及以上永久取消减免版资格。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/payment/access-process>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/payment/tt-request-game-payment>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/payment/micropayment-guide>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-item-sale-policy>

### 4.5 小额支付（卡牌付费破冰的关键抓手）

官方《小额支付接入指引》给了**具体品类的实测数据**，其中**直接包含卡牌 RPG 案例** **[A]**：

> **案例 2：卡牌 RPG，以内购收入为主**
> "该游戏为中重度数值卡牌玩法，内购收入占比高，用户核心追求神将培养、战力提升、资源获取，小额支付点位与原本的激励广告位置相耦合，提供给用户更高效的资源获取与推图工具，包括离线收益、加速点击、神将抽取机会等。该游戏玩法较重度，原本的付费设计点标价较高，小额支付可提前突破付费破冰，实现用户从免费向付费的高效转化，接入小额支付后，**游戏付费率提升 1 倍**。"
> 数据：**新增付费用户数 +6 倍 / 付费用户数 +6 倍 / 付费率 +6 倍 / GMV 贡献率 30%**

其他案例数据 **[A]**：

| 案例 | 品类 | 新增付费用户 | 付费用户数 | 付费率 | GMV 贡献率 |
|---|---|---|---|---|---|
| 案例1 | 益智休闲（广告为主） | +1.3 倍 | 6% | — | — |
| 案例2 | **卡牌 RPG（内购为主）** | **+6 倍** | **+6 倍** | **+6 倍** | **30%** |
| 案例3 | 休闲 io（广告为主） | +50 倍 | +16 倍 | +14 倍 | 48% |
| 案例4 | 棋牌桌游 | +6 倍 | +3 倍 | +3 倍 | 30% |

**官方设计要点 [A]：**

- 【曝光位置】"小额支付对付费用户量提升的倍数与小额曝光量息息相关，建议尽可能给到小额支付比较多的曝光位置"；"**不建议对小额支付设置前置曝光门槛**，如：通过20关后、游戏等级10级后"。
- 【UI】勾选态/未勾选态要区分文案与 icon（如 `3💎免广告` vs `看广告获取📹`）。
- 【定价】"开发者可自行接入 **10 钻以下（不包括 10 钻）**的小额点位，考虑用户钻石余额分布，**建议选择 1～3 钻接入**"。
- 【定价参考】"对比游戏自身 ecpm，如游戏 ecpm 为 150（单次广告价值 0.15 元），则建议接入**至少 2 钻**"。
- 【版本】道具直购需基础库 **3.47.0+**，用 `tt.canIUse('requestGamePayment.object.goodType')` 判断。

> 这是本次调研中**唯一直接命中"卡牌"品类的官方量化数据**，价值很高。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/payment/micropayment-guide>

### 4.6 其他变现：金币激励（抖音极速版）

官方《金币激励能力接入指引》给了准入数据标准与真实产品案例 **[A]**：

- **准入数据标准**："近 7 天在抖音极速版 **DAU > 5000，且 ARPU > 0.07**"可自主报名；或"近 30 天，在抖小全端 **DAU ≥ 5000 且 ARPU > 0.07** 的全部游戏，均可自主报名"。
- **结算成本**：用户提现比例 **10000 金币 = 1 元**，结算成本 = 用户提现成本 × **1.25**（含代缴税费）。
- **真实案例**：《鲜花小镇》"仅抖音极速版渠道**月流水超百万**，**DAU 达 10 万+**"；《欢乐消消消》"仅抖音极速版**累计流水超百万**，**DAU 实现 3k → 20 万增长**"。
- **仅支持抖音极速版安卓端**（现只支持安卓端接入）。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/ability/incentive/guidelines>

---

## 5. 增长：分享、录屏、侧边栏

### 5.1 `tt.shareAppMessage` 分享

**API 定义 [A]（最低版本 1.0.0）：**

> "主动调用转发相关方法（拉起发布器、好友邀请、录屏分享等）"

**官方 Note 中的硬事实 [A]：**

- 分享图片取自「开发者后台-运营能力-必接能力-分享配置」，**若无配置平台将使用兜底图片替代**。
- **"生成的分享链接有效期为 45 天，过期后链接失效。"**
- 报错 `'get shareInfo return null'` = 获取分享信息失败（网络超时或该 appID 分享状态异常，如被封禁）。

**参数表 [A]：**

| 参数 | 类型 | 说明 |
|---|---|---|
| `title` | string | 转发标题，不传则用后台配置或小游戏名称 |
| `desc` | string | 分享文案，不传则用后台配置或游戏简介 |
| `channel` | string | 转发内容类型：`""`（默认IM）/ `video`（发布视频到抖音）/ `picture`（发布图文，仅抖音等 25.9+） |
| `query` | string | 查询串，**必须是 `key1=val1&key2=val2` 格式**；进入后可通过 `tt.getLaunchOptionsSync` 或 `tt.onShow` 获取 |
| `templateId` | string | 分享素材模板 id，需平台审核通过 |
| `extra` | object | 附加信息（仅 `channel == video \| picture` 生效） |
| `imageUrl` | string | 转发显示图片，支持 `ttfile://` 或包内相对路径，**不支持网络图片**；**长宽比推荐 5:4** |

> ⚠️ **重要失效提示 [A]**："抖音、抖音极速版、抖音火山版 **30.9.0 版本起该参数（`imageUrl`）失效**。平台将使用「开发者后台-运营能力-必接能力-分享配置」的配置图片自动替代，若无，将使用平台兜底图片自动替代。"
> **含义：分享图必须去后台配置，代码里传已经没用。**

`extra` 与视频分享相关的关键子字段 [A]：

| 字段 | 说明 |
|---|---|
| `videoPath` | 视频地址；**不传入会拉起摄像头拍摄界面** |
| `videoTag` | 分享视频的标签 |
| `hashtag_list` | 视频话题（数组，仅抖音支持）；空格会截断 |
| `defaultBgm` | 抖音 PGC 音乐短链（1.90.0+，仅抖音） |
| `cutTemplateId` | 剪映模板 ID |
| `withVideoId` | 为 `true` 时 success 回调带上 `videoId` |
| `picturePath` | `channel=picture` 时**必传**，仅支持本地路径 |
| `abortWhenCutTemplateUnavailable` | 剪映模板不可用时是否直接回调失败 |

**错误码要点 [A]**：

| 码 | 含义 |
|---|---|
| `999979` | **`can not be shared without clicking by user`** —— 未经用户点击不可分享 |
| `115901` | `permission denied, channel: %s` |
| `115904` | `video file is too short` |
| `999995` | `cancel`（用户取消） |
| `115912` / `115911` | `not support channel:video` / `not support channel:picture` |

```js
// 卡牌游戏：分享"通关阵容"给好友
tt.onShareAppMessage(() => ({
  title: `我用这套阵容通关了第 ${level} 层！`,
  desc: '点进来试试你的运气',
  query: `from=share&level=${level}&seed=${seed}`,
  extra: { hashtag_list: ['卡牌游戏', '抖音小游戏'] }
}));

// 主动调起（必须由用户点击触发）
tt.shareAppMessage({
  title: '帮我看看这套卡组',
  query: `from=invite&uid=${uid}`,
  success() {},
  fail(e) { if (e.errCode === 999995) {/* 用户取消，静默 */} }
});
```

**分享内容优先级 [A]**："端内分享代码指定分享内容 > 指定模板 > 平台默认；端外分享指定模板 > 平台默认"。**"Tip：端外分享不支持通过代码设置自定义分享内容。"**

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/retweet/tt-share-app-message>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/retweet/share-param>

### 5.2 录屏 `tt.getGameRecorderManager`

**API 定义 [A]（最低版本 1.6.1）：**

> "获取全局唯一的录屏管理器，该功能**只能录制到小游戏全局唯一的上屏 canvas 上的内容**，即开发者逻辑所绘制的内容。其他的包括客服按钮、任何类型的广告，以及 showToast 等 API 展示的 native 内容，都无法被录制到。"

> "录屏可以录制游戏音频，但是暂时不支持录制通过 `tt.createOffscreenVideo` API 播放的视频声音。注意，**开发者工具不支持录屏调试，请在真机上调试**。"

**`GameRecorderManager.start(options)` 参数 [A]（1.4.1+）：**

| 参数 | 类型 | 版本 | 说明 |
|---|---|---|---|
| `duration` | number | 1.69.0 | 录屏时长，单位 s，**必须大于 3s，最大值 300s（5 分钟）** |
| `isMarkOpen` | boolean | 1.69.0 | 是否添加默认水印；**不支持自定义水印图案** |
| `locTop` | number | 1.69.0 | 水印距屏幕上边界（dp） |
| `locLeft` | number | 1.69.0 | 水印距屏幕左边界（dp） |
| `frameRate` | number | 1.80.0 | 录屏帧率，**仅安卓支持**，低端机可调低 |

**`stop()` 回调 [A]**（1.6.1+）：`{ videoPath }` —— 录屏文件的临时路径。

错误信息 [A]：`no permission to record screen`（需 `scope.screenRecord`，默认开启，可在 `onError` 中主动 `tt.authorize` 请求）、`record is start`、`record not ready`、`video file path illegal`、`App can not call recorder`、`param:recordable is false`。

```js
const rec = tt.getGameRecorderManager();

rec.onStart(() => console.log('recording start'));
rec.onError(err => console.error('recorder error', err));
rec.onStop(res => {
  // res.videoPath: 临时文件路径
  tt.shareAppMessage({
    channel: 'video',
    extra: {
      videoPath: res.videoPath,
      videoTag: '卡牌游戏',
      hashtag_list: ['卡牌对战', '欧皇时刻'],
      withVideoId: true
    }
  });
});

// 在高光时刻前 15 秒开始录，结束即分享
function recordHighlight() {
  rec.start({ duration: 15, isMarkOpen: false });
  setTimeout(() => rec.stop(), 15000);
}
```

> **对照审核规范**：官方审核明确要求"禁止视频、音乐、语音等多媒体的自动播放"，且广告规范禁止诱导分享。录屏分享应由用户主动触发。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/media/screen-recording/tt-get-game-recorder-manager>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/media/screen-recording/game-recorder-manager/game-recorder-manager-start>

### 5.3 侧边栏复访（⚠️ 平台强制必接）

**这是本次调研中最重要的合规结论之一：侧边栏复访能力是「必接能力」，未接入会被拦截上传。** **[A]**

官方《必接能力》页原文：

> "**所有小游戏必须接入【侧边栏复访能力】**"
> "内购游戏必须接入【客服能力】"
> "游戏内存在用户可自定义输入时必须接入【敏感词】"

开发者工具文档中更明确 **[A]**：

> "侧边栏复访能力：…平台要求所有小游戏都接入该能力。**未接入是否会拦截上传：会**。"
> "**审核预检原理**：预检审核将检测开发者代码 js 文件中相关能力的调用。例如，**必接能力侧边栏复访，要求开发者必须使用 `tt.navigateToScene` 调用**。"

**效果数据（官方口径）[A]：**

> "通过侧边栏留存的提升，带动小游戏大盘整体留存提升，**平均提升次日留存率 12%+、7 日留存率 8%+**。"

**`tt.navigateToScene` API [A]：**

| 项 | 值 |
|---|---|
| 最低版本 | **2.92.0** |
| 描述 | "调用该 API 可以跳转到某个小游戏入口场景，**目前仅支持跳转「侧边栏」场景**" |
| 参数 | `scene`：**目前仅接受字符串 `'sidebar'`** |
| 宿主限制 | **仅支持抖音宿主**；可用 `tt.checkScene` 判断当前宿主是否支持 |

**`tt.checkScene({scene:'sidebar'})` [A]**：返回 `isExist`，`true` 时展示奖励入口，`false` 时不展示。

**识别"从侧边栏进入"的启动参数 [A]（官方原文 JSON）：**

```json
{
  "scene": "021036",
  "query": {},
  "showFrom": 10,
  "launch_from": "homepage",
  "location": "sidebar_card",
  "refererInfo": { "appId": "xxxxxx", "extraData": {} }
}
```

**场景值对照表 [A]：**

| 宿主 | 场景值 | 含义 |
|---|---|---|
| 抖音 | **`021036`** | 首页侧边栏-最近使用 |
| 抖音极速版 | `101036` | 抖极首页侧边栏 |
| 番茄小说 | `181036` | 首页侧边栏 |
| 红果短剧 | `261036` | 首页侧边栏 |

**适配宿主 [A]**：抖音、抖音极速版、番茄小说、红果短剧（"不建议限定宿主端做礼包判断"）。适配游戏：普通小游戏、Unity 小游戏、即玩 unity&UE 小游戏。

**官方强制要求的两个时序陷阱 [A]：**

> "请确保在**游戏启动时机（`game.js` 运行时机）同步监听 `tt.onShow`**，若时机太晚收不到回调，会导致用户按操作从侧边栏返回游戏后，无法领取到奖励，引发用户投诉！"
> "判断是否从侧边栏启动时，应使用 **`tt.onShow` 的最新返回值**，否则当用户从侧边栏**热启动**小游戏时，会由于返回值未更新而无法领取到奖励。"

```js
// game.js 最顶部，必须先于任何异步逻辑
let latestShowOptions = null;
tt.onShow(op => { latestShowOptions = op; });
latestShowOptions = tt.getLaunchOptionsSync();   // 冷启动兜底

function isFromSidebar() {
  const op = latestShowOptions;
  if (!op) return false;
  return op.scene === '021036'
      || op.scene === '101036'
      || op.scene === '181036'
      || op.scene === '261036'
      || (op.launch_from === 'homepage' && op.location === 'sidebar_card');
}

// 引导跳转（成功后可发奖）
function goSidebar() {
  tt.navigateToScene({
    scene: 'sidebar',
    success: () => console.log('jump to sidebar ok'),
    fail: (e) => console.error('jump fail', e)
  });
}
```

**已知问题 [A]**："调用 `tt.navigateToScene` 时，出现错误码 `10101`、错误信息 `fail platform auth deny`" → "更新到最新版本抖音进行开发测试"。
**测试限制 [A]**："目前侧边栏仅支持展示**已上线**的小游戏"，未上线需用 IDE 编译模式（选中 `021036`）或加白真机测试。
**频次 [A]**："平台不对此进行限制，但建议频次为「每日」或「每周」"；"从其他入口进入游戏**不能**得到奖励"。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/essential-skills>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/user-ops/-retention/sidebar>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/Introduction-for-tech>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/sidebar-capacity/tt-navigate-to-scene>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/mini-app-developer-instrument>

### 5.4 其他增长能力与官方效果数据

官方《运营指引》给出的能力清单与效果数据 **[A]**：

| 能力 | 官方效果数据 |
|---|---|
| **侧边栏复访**（必接） | 次留 **+12%**、7 留 **+8%** |
| **好友排行榜** | "整体活跃时长 **+8%**，留存 **+3%**，新增活跃用户数 **+14.5%**" |
| 订阅消息 | 未给出数据 |
| 直玩获客 / 直玩复访 | 未给出数据（使用**预加载技术**，"游戏角色创建等操作应在用户点击进入直玩容器后进行"） |
| 小游戏互推资源位 | 未给出数据 |
| 录屏带配乐 | "建议开发者使用抖音近期热门的音乐，并经常更新配乐可显著提升录屏分享的视频播放量和锚点点击量" |
| 录屏添加剪映模板 | 仅支持抖音 |
| 游戏内关注抖音号 / 粉丝群聊 / 小游戏站 | 未给出数据 |

**新游冷启动 [A]**："新游上线，抖音小游戏平台均会给到冷启动量，后期会根据产品数据，转化率等数据，通过去中心化算法模块精准匹配、直接触达用户。"

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/operationalguidelines>

### 5.5 录屏素材运营（无需写代码）

官方《素材管理-录屏素材操作说明》给出了抖音偏好的录屏素材规格 **[A]** —— 对卡牌游戏做分享视频很有指导价值：

- **仅支持安卓设备录制**；抖音最低版本 **36.6.0**；分辨率 **≥1560×720**；单次录制**不得超过 3 分钟**；最多上传 **5 条**视频。
- **基础玩法类**节奏：开头 3–5 秒展示核心场景；中间 10–30 秒完整演示 1 轮主流程；结尾 3–5 秒突出即时反馈。
- **高光类**节奏：**15–45 秒**，聚焦单一爽点。
- 官方给出的品类高光参考（节选）：**"RPG：技能连招、BOSS 爆装、等级飙升、剧情反转"**、"塔防：阵型压制、BOSS 击杀"、"消除：大规模连击、特效爆发"。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/recording-materials-guide>

---

## 6. 上线流程与合规

### 6.1 整体流程

官方流程图对应文字 **[A]**：

```
注册平台账号 → 主体认证 + 对公验证 → 创建小游戏 → 完善基础信息&资质信息
   → 游戏开发、测试（开发者工具） → 游戏提审 → 小游戏备案 / ICP 备案 → 游戏发布
```

**入驻前提 [A]**："如需创建小游戏，则必须完成**主体认证**。" 主体类型：企业主体（需营业执照副本 + 委托人身份证正反面）/ 个人主体（二代身份证正反面 + 手持身份证）。
**账号模型 [A]**："抖音开放平台的主体资质认证为**账号维度**，一个账号对应一个主体，一个主体可有多个账号。"

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/register>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/improve-information>

### 6.2 主体资质要求

**注册审核规范 [A]：**

| 开发者类型 | 要求 |
|---|---|
| 个人开发者 | 二代身份证正反面照片；需确保上传页面包含有效期限；**手持身份证须清晰可辨**，不存在遮挡、模糊、镜像 |
| 企业开发者 | 委托人（平台管理员）身份证正反面 + **有效期内企业营业执照副本**；企业名称、注册号须正确，执照不得过期或存在经营异常、违法失信 |

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/standard>

### 6.3 游戏类目（官方三级标签，卡牌游戏打标指引）

官方《小游戏基础信息审核规范》给出完整类目体系 **[A]**，其中与卡牌直接相关的三级标签原文释义：

| 三级标签 | 官方释义（原文） |
|---|---|
| **卡牌 RPG+** | "以**卡牌养成 ＋ 角色扮演体验**为主并叠加多种游戏玩法的一系列游戏" |
| **放置 RPG** | "以角色扮演体验为主，并通过**挂机实现资源获取、角色成长**的一系列游戏" |
| **Roguelike RPG** | "以**随机生成关卡的地牢、回合制战斗、基于磁贴的图像和角色永久死亡**（即一次游戏内无法无限制复活）为特点的一系列角色扮演游戏" |
| SRPG（非卡牌） | "指带有战术性（通常为战棋类）的角色扮演游戏" |
| 其他 RPG | "以角色扮演为核心用户体验，不包含卡牌及玩家互动社交元素的一系列游戏" |

**一级分类 [A]**：休闲 / 中重度 / 棋牌。另有独立的「题材」维度与「画风」维度（如"日韩写实"、"休闲类游戏（无画风）"）。

> **重要提醒 [A]**："小游戏的类别、题材、画风是影响小游戏被搜索、推荐识别至目标用户的重要指标，也是影响小游戏在抖音小游戏中心所属分类模块的重要指标。因此，开发者需要仔细参照分类指南，**精准打标**，进而获得更加高效的流量入口、取得更好的留存效果、实现更高的变现效率。"

> 这与第 1 节的**主包 4MB** 限制相互印证：需要为分包绑定正确的加载策略。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-info-audit>

### 6.4 版号 vs 备案（关键法律结论）

**结论：不一定需要版号，但必须有备案（ICP + 小游戏备案）。** **[A]**

官方《小游戏备案申报》原文：

> "依据国家监管要求，**小游戏均需提交作品备案申请表与相关资质材料，进行备案登记**，请各位开发者及时登记相关信息，避免影响小游戏上架、正常运营。"
> "**已有「广电总局版号批文」的游戏，无需重复申请备案。**"

即：**有版号 → 免备案；无版号 → 必须走备案（两条路任选其一，不能都不做）。**

**待上线小游戏备案流程 [A]（平台自动申报，开发者无需手动）：**

1. 完善基本信息且审核通过；
2. 提审版本且审核通过；
3. 平台自动申报，可在【设置】-「基础设置」-「资质信息」-「小游戏备案申请」查看进度。

**备案时效 [A]**："已上线小游戏…平台将会在**一个工作日内**自动提交小游戏备案。"
"Q1：小游戏备案审核时效 —— A1：目前平台仅提供途径协助开发者进行备案登记，**备案状态、备案时间、备案结果将依照监管实际处理更新**，平台将会协助关注。"

**ICP 备案 [A]**：流程图中「小游戏备案」与「ICP 备案」为并列两条路径（无版号走备案 → 再 ICP 备案；有版号可直接进入 ICP 备案，需开发者手动提交）。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/game-filing-application-works>

### 6.5 软著（软件著作权）—— 硬性要求

官方《小游戏资质规范》给出 5 条软著要点 **[A]**：

| 要点 | 原文要点 |
|---|---|
| 1 真实性 | 可通过中国版权登记查询服务平台核验；登记号、软件名称、简称、版本号、登记日期、著作权人须**完全一致**；图片需清晰无瑕疵 |
| 2 **唯一性** | "**同一软著仅支持一款小游戏于平台在线运营**"；已在线运营小游戏所用软著不得被其他小游戏重复使用 |
| 3 规范性 | 著作权人**须与平台主体名称完全一致**，否则需提交盖鲜章的授权证明 |
| 4 **名称一致** | "「小游戏名称」须与「软著登记的软件名称」保持一致"（全称可忽略 app/游戏软件后缀；简称需完全一致；软著内特殊符号如冒号、横线可省略） |
| 5 水印 | 不可存在无关水印 |

**版号要点 [A]**：游戏名称、运营单位名称须与平台主体一致；官网查询内容与上传内容完全一致；**游戏类型需为移动端/移动**；不可有无关水印。

**自审报告 [A]**："自 7 月 11 日起…**自审自查报告可直接通过后台确认，无需另行上传报告**。"

**授权证明要点 [A]**：需明确授权方/被授权方；多级授权链路完整；**剩余有效期需大于三个月**；须体现运营权/发行权；企业需**清晰可见的公司鲜章，不可使用电子印章**；个人需手写签名+身份证号+手印。

**资质更换额度 [A]**："平台已于 2022 年 11 月 22 日起，面向全量游戏开放**每年 2 次**的资质材料（软著、自审、版号）修改额度。"

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/credential-norms-for-mini-game>

### 6.6 提审与发布

**提审流程 [A]：**

1. IDE 上传：填「上传版本」+「更新日志」→ 确定。
2. 测试版本：在「开发版本管理」扫码测试。
3. 提交审核：**需提供三张游戏内截图**。
4. 全量/灰度发布：灰度覆盖 App 为当前线上版覆盖的 App；**灰度满 15 天自动全量**；灰度期间比例"只可增加不可减少"。

**关键时效与规则 [A]：**

| 项 | 官方原文 |
|---|---|
| 审核时效 | "小游戏**首次上线前的审核都需进行 QA 回归，预计在 1-3 个工作日**" |
| 多端回归（2026-04-20 起） | "开发者的提审将**自动上线至所有已经接入抖音小游戏且符合要求的合作 App**，则 QA 会默认回归多端。若任一宿主端未审核通过，则该版本需重新修改提审" |
| 测试版本数 | **最多同时上传 25 个**（默认通道 + 通道 1–24） |
| 多通道限制 | 仅支持抖音、抖音极速版、抖音火山版（≥31.6.0）；其他宿主只读默认通道 |
| 安全域名 | "**务必于后台配置「安全域名」白名单**，否则将影响游戏上线和正常功能。安全域名必须为 `https://` 及 `wss://` 协议" |
| 版本号规范 | `主版本号.子版本号[.修正版本号]` |
| 审核预检 | "平台新增审核预检…**若未接入必接能力，将导致版本上传失败**；若未接入重点推荐能力，平台不会拦截版本上传，但会提示未接入重点能力" |

**重点推荐能力 [A]**：添加至桌面、订阅消息、支付能力、广告能力。
> "添加至桌面、订阅消息能力能提升游戏留存，建议开发者接入；且**有计划或正在进行广告投放的游戏，只有接入这些能力后才能获得商业化广告金**。"

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/examineguide>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/mini-app-developer-instrument>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/release>

### 6.7 审核常见驳回原因（按卡牌游戏风险排序）

以下均为官方《小游戏审核规范》原文 **[A]**，⭐ 为卡牌游戏高发项：

**⭐ 概率抽取（抽卡）—— 最高风险**

> "小游戏内容**不能包含赌博、有奖竞猜和抽奖的内容**，提供游戏类目服务的小功能如采取随机抽取方式提供虚拟道具和增值服务的，**不得诱导用户以直接投入法定货币或者虚拟货币的方式参与**。"

内容规范进一步细化 **[A]**：

> "8、小游戏中不得未明示具体规则而以随机抽取等偶然方式，诱导用户直接或者间接投入法定货币获取游戏产品或服务。"
> "8.1 鉴于游戏中出现抽奖环节，为避免用户对抽奖公平性质疑，**建议在抽奖界面公布奖品抽取概率，明确具体金额和抽奖规则几次内必得**。"

> ⚠️ **对卡牌游戏的含义**：抽卡机制本身可做，但必须（a）公示概率；（b）明示保底规则；（c）不得设计成"投入法定货币直接参与随机"的赌博式结构。**建议在抽卡界面显式展示概率表与保底次数。**

**⭐ 诱导分享/关注 —— 高频**

> "包括但不限于**诱导分享、诱导添加、诱导关注**第三方平台、诱导下载等，**要求用户分享、添加、关注或下载后才可操作**的小游戏，含有明示或暗示用户分享的文案、图片、按钮、浮层、弹窗等的小游戏，通过利益诱惑诱导用户分享、传播的小功能，用夸张言语来胁迫、引诱用户分享，强制或诱导用户添加小游戏，都将会被拒绝。"

> ⚠️ 侧边栏复访是"官方要求的引导"，与"诱导分享"不同 —— 侧边栏引导是平台必接能力，可放心做；但**分享得奖励**需谨慎。

**⭐ 首屏授权**

> "**禁止小游戏首屏引导用户授权**，需在用户充分了解小游戏业务的前提下，自主决定是否允许授权。"
> "禁止小游戏多页面重复授权相同信息（包括但不限于昵称、头像、生日等）。"

**广告遮挡/诱导**

> "小游戏的页面内容中，主要为营销或广告用途（如内含空白广告位、招商广告等），将会被拒绝。示例：漂浮悬浮广告，**含有功能使用的页面中的广告展示比例超过 50%**，广告遮挡功能。"

**功能完整性**

> "提交的小功能须是一个**完成品**，要求可以打开，可以运行。"
> "**声明的功能模块必须要实现**，游戏内获取奖励不可少于实际标明。"
> "类似签到等用户本身就付出了成本的行为，**必须能单次获得**，可存在分享/看广告双倍领取。"
> "游戏逻辑上只能获得一次奖励，不可无限允许用户重复获取。"
> "**小游戏本身不存在崩溃、闪退**等情况，小游戏不会引起今日头条 APP 崩溃、闪退。"
> "小游戏出现网络异常、加载超时、系统错误等情况时需给予用户相应提示，不可出现闪退等其他错误。"
> "**不可出现白屏页面。**"

**UI/文案细节**

> "弹框提示文案应保持页面居中（垂直与水平），文字不宜过多，**建议不超过 12 个汉字**。"
> "敏感信息需脱敏显示（身份证、真实姓名、电话、邮箱等）。"
> "**客服按钮必须能唤起小 6 客服。**"
> "除结果页，**左上角须有返回**，标题必须与当前操作相关。"
> "**游戏中禁止全英文和复杂英文。**"
> "用户名不能长于其预设框，**可尾部截断不可头部截断**。"
> "**游戏页面不应出现日志、调试等信息。**"
> "按钮生效区域必须覆盖整个按钮。"
> "无图片、加载失败时，需要有默认图片占位。"
> "小游戏内的图片不能包含广告或网址。"
> "小游戏的界面必须遵守今日头条的外观和功能，不得提供改变今日头条外观和功能的产品体验。"

**账号体系**

> "若小游戏中存在帐号体系，**需提供测试号，包含帐号和密码**（可以体验所有功能）。"
> "登录除默认主端账号外，第三方账号须能正常退出登录的逻辑，且保证可跳转。"

**兼容性**

> "兼容的机型：如小米、vivo、Huawei Mate、Huawei P10、iPhone、魅族、红米、三星系列。"
> "系统版本：如 Android 6.x（可选）/7.x/8.x/9.0 等。iOS 10.x/12.x 等。"
> "接入的服务，**所有页面均需采用 HTTPS 安全协议传输**。"

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/standard>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/content-norms-for-mini-game>

### 6.8 隐私协议要求

**平台侧隐私政策 [A]**：后台提供「小游戏隐私政策」，开发者可完善，**"小游戏发布后即向玩家展示"**；其中"小游戏名称、主体名称与开发者控制台信息一致，暂不支持自定义编辑"。

**数据合规硬要求（审核规范原文）[A]：**

> "在采集用户数据之前，必须确保经过**用户明示同意授权**，并向用户如实披露采集数据内容，数据用途、使用范围等相关信息。"
> "**不得非法收集或窃取用户密码或其他个人数据。**"
> "除非相关法律要求，或经用户同意，否则小游戏**不得强迫用户输入个人信息**（包括但不限于，姓名，手机号、身份证号、生日、住址等）才可以使用其功能。"
> "若用户要求，小游戏服务提供者应该**删除**接收的所有关于该用户的数据。"
> "用户拒绝授权后，小游戏服务提供者有义务**清除并不再继续使用**该用户的账号、头像、昵称、手机号、电子邮箱地址等数据。"
> "禁止小游戏**首屏引导用户授权**。"
> "小游戏所有展示的用户个人隐私信息（包括但不限于姓名、手机号、身份证号）**必须进行脱敏处理**。"
> "**禁止明文传输用户隐私数据。**"
> "在特定小游戏中收集的用户数据**仅可在该小游戏中使用**，不得用于其他目的，即使注册了多个小游戏。"
> "**一旦…停止使用字节跳动提供的相关服务…必须立即删除全部因使用本服务而获得的数据（包括各种备份）。**"

**个人信息保护声明 [A]**："需授权的接口涉及用户隐私，注意查阅小游戏开发者平台信息保护声明。"

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/permission>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/standard>

### 6.9 未成年人保护与适龄提示

**法律依据 [A]**："根据《未成年人保护法》、《防止未成年人沉迷网络游戏的通知》、《网络游戏适龄提示标识》等法规和标准要求，网络游戏于 **2021 年 6 月 1 日起全面实施「适龄提示」**。"

**开发者义务 [A]**："小游戏已统一上线相应能力，请开发者及时登录控制台，依照游戏实际具体情况，**提交游戏相应适龄年龄分段和适龄说明，避免游戏被下架或主体被监管进行行政处罚**。"

**强制档位 [A]**（原文）："**恐怖类游戏、或游戏中有情侣/恋爱/婚恋系统的（不得向未成年人开放），必须默认选择 16+。**"

**自审要求 [A]**："游戏已采取各项措施切实保护未成年人合法权益，包括但不限于结合游戏情况，**在游戏界面增加适龄提示、实施未成年人防沉迷系统**等。"

**游戏开始画面的信息标识要求 [A]**：

> "在游戏开始画面的显著位置已标明**游戏批准文号、网络游戏出版号以及著作权登记号**。"
> "在游戏开始前，在画面的显著位置**全文登载《健康游戏忠告》**。即'抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏身伤。合理安排时间，享受健康生活。'"

> ⚠️ 这两条对卡牌游戏的**启动画面（Splash）设计是硬约束**，必须在首屏绘制。

**支付侧未成年限制 [A]**：`tt.requestGamePayment` 错误码含 `-15006`「检测到疑似未成年下单，拉起人脸核验，人脸验证不通过」、`-15001`「当前用户未通过实名认证」、`-15101`「当前用户累计支付金额超过限制」、`-15009`「平台不支持未成年退款账号再次支付」。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/specifications>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/improve-information>

### 6.10 厂商名称与图标规范（易忽略）

**名称 [A]**：仅支持中文、数字、部分常用符号；**不能使用空格、繁体字、生僻字、异体字、拆字、英文、颜文字**；**长度 4–30 个字符**；不得使用通用名词；**一年可修改 2 次**；须与软著、版号完全一致。

**简介 [A]**：**长度 10–60 个字符**。

**详细介绍 [A]**：**不低于 120 字，不超过 300 字**（用于备案申请环节，避免自夸/广告话术）。

**图标 [A]**：格式必须为 png/bmp/jpeg/jpg/gif；**不可上传圆角图标或纯网址图标**；不允许出现【认证】【第一】【官方】【国家】等误导性角标；不允许红点/NEW/HOT 角标；不允许外部水印。

**游戏站介绍（若做小游戏站）[A]**：仅支持中文，**长度 50–150 字**。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/standard>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-station-audit>

---

## 7. 性能与体验建议

### 7.1 包体与首屏（官方数据指标定义）

官方《数据基础介绍》给出了首屏相关的**精确定义与优化建议** **[A]**：

| 指标 | 官方定义 |
|---|---|
| **平均下载耗时** | "程序包从下载到下载完成 100% 的时间" |
| **平均加载耗时** | "程序包下载 100% 后出现**三个点的 loading**，直到**出现首帧**的时间" |

**官方优化建议（原文）[A]：**

> "**首帧绘制前，避免做过多耗时的操作**，可以在首帧绘制之后再执行（比如读取本地数据、获取设备信息等）"
> "**首帧需要的资源放本地包，优先加载渲染**"
> "避免加载多余的资源，可以延后处理"
> "资源压缩 / 针对图片资源优化 / **部分资源可以放在 CDN 上**，检查多余资源并删除"
> "优化代码格式，减少解析错误率 / 减少代码包大小"

**卡牌游戏首屏策略（基于 4MB 主包限制）：**

```
主包（≤4MB）
├── game.js               # 入口：立即注册 tt.onShow，绘制首帧
├── core/                 # 战斗内核、卡牌数据结构（纯逻辑，体积小）
├── ui/splash.png         # 启动图（首帧）
├── ui/loading.png        # 进度条
└── audio/bgm_main.mp3    # 主 BGM（可选）

分包 stage-main（≤20MB）
├── 主界面、牌库、卡组编辑器
├── 通用卡面图集（合图）
└── 通用特效

分包 stage-ch1 / stage-ch2 / ...（各 ≤20MB）
└── 各章节专属卡面、敌人、场景
```

首帧代码骨架：

```js
// game.js —— 第一帧必须极快
const info = tt.getSystemInfoSync();
const canvas = tt.createCanvas();
canvas.width  = info.screenWidth  * info.pixelRatio;
canvas.height = info.screenHeight * info.pixelRatio;
const ctx = canvas.getContext('2d');
ctx.scale(info.pixelRatio, info.pixelRatio);

// 1) 立即监听 onShow（侧边栏必接要求的时序）
let latestShowOptions = null;
tt.onShow(op => { latestShowOptions = op; });

// 2) 立即绘制首帧（纯色 + 文字，零资源依赖）
ctx.fillStyle = '#1a1a2e';
ctx.fillRect(0, 0, info.screenWidth, info.screenHeight);
ctx.fillStyle = '#e8e8e8';
ctx.font = '20px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('加载中…', info.screenWidth / 2, info.screenHeight / 2);

// 3) 首帧之后再读存档、取设备信息、加载分包
requestAnimationFrame(() => {
  const save = loadGame();          // tt.getStorageSync
  loadSubpackage('stage-main').then(() => startGame(save));
});
```

### 7.2 纹理内存（官方详尽指南）

官方《性能优化》给了一套完整的量化方法 **[A]**：

**内存过大的三类后果 [A]**："发热，发烫"、"延迟、卡顿（易触发 GC）"、"**闪退**（超过内存上限定操作系统强制杀死进程）"。

**纹理内存计算公式 [A]**（官方示例）：

> "上面是脸萌的主场景图片，jpg 格式，尺寸为 512×512，颜色空间为 RGB888，大小 100kb。解码后占用的内存大小计算公式为：**长 × 宽 × 通道个数 × 通道位数**。如果解码成 RGB888 格式，那么占用的内存大小为 `512×512×3×8bit = 0.75M`。而对应的 etc2 RGB888 格式的压缩纹理占用的内存大小为 `512×512×0.5byte = 0.125M`（实际大小为 135kb，因为还包含纹理描述信息）。"

**尺寸优化的量化效果 [A]**：

> "假设图片最初尺寸为 512×512，80 张该尺寸的 RGB888 png 图片，需要占用 `80×512×512×3byte = 60M` 内存；若将尺寸优化成 128×128，则仅需要 `80×128×128×3byte = 3.75M` 内存。**占用内存可减少 93.75%。**"

**合图规范（官方具体数字）[A]**：

| 规则 | 官方原值 |
|---|---|
| 合图对象 | "尽量只对尺寸比较小的图…**尺寸大于 256×256 的图片，要考虑下**" |
| 大图上限 | "一般**不大于 1024×1024**，建议**不要超过 2048×2048**" |
| 利用率 | "尽量保证合图的利用率，**不要低于 75%**（越高越好）" |
| 导出格式 | **RGBA8888** |
| 分组原则 | "关联性大的图片合并在一起，比如同一界面的资源" |
| 排序建议 | "合图时，记得打开**允许旋转**选项" |

**九宫格拉伸 [A]**：

> "下面的图片尺寸是 612×946，格式是 RGBA8888，如果使用九宫格拉伸的办法，那么尺寸可以做到小于 300×300，**占用内存减小 80% 以上**。"
> 拉伸规则：四个边角 1/3/7/9 不拉伸；2/8 横向拉伸；4/6 纵向拉伸；5 双向拉伸。

**压缩纹理支持 [A]**：

> "抖音小游戏在 Android 及 iOS 平台支持 **ETC2、ASTC** 纹理压缩（历史支持的 ETC、PVR 格式因维护价值较低不再详细描述）"
> 但注意："浏览器上可以支持 s3tc 纹理，手机端支持 etc2 纹理（**需要支持 opengles3.0**），iOS 系统支持 pvrtc 纹理"

**⚠️ 关键陷阱 [A]**：

> "现在小游戏引擎，会把图片资源都**解码成 RGBA8888 格式**，那么即使将 RGB888 格式转换为 RGB565 格式，也**不会降低**解码后纹理数据占用的内存。"
> "像 pngquant、tinypng 等…能够减小文件大小，加快加载速度…但是**在解码方式不变的情况下，并不能减小解码后的图片内存占用大小**。"

> ⚠️ 这是最常见的误解：**压缩图片文件大小 ≠ 减少运行时内存**。只有减小像素尺寸、使用压缩纹理（GPU 直接读取）、或及时释放才真正降内存。

**资源优化清单 [A]**：

- **优先 PNG 而非 JPG**（无损，质量更好）；大图可用 tinypng/pngquant 提高压缩率。
- **修剪透明部分**（官方示例：750×375 → 466×284，内存减 50%）。
- **资源复用**（界面背景单独抽出复用）。
- **深度建议**："建议使用**初始的 png 图片而不是用 tiny 等工具压缩后的 png** 图片生成压缩纹理，因为压缩纹理也是采用有损压缩算法。多次有损压缩会进一步降低图片质量。"

### 7.3 纹理管理策略（官方三种方案对比）

官方表格 **[A]**：

| 管理方式 | 优点 | 缺点 | 适用 |
|---|---|---|---|
| **全量常驻 GPU** | 运行性能最佳；非压缩纹理只需在 GPU 存一份解码数据 | 内存占用最大 | "适合使用 three.js 这种不自动回收 gpu 资源的引擎，并且整个游戏纹理内存占用不大的情况" |
| **按需加载/释放 GPU** | 占用内存小 | "需要主动管理好资源的加载与释放问题"；"要求开发者对 webgl 和所使用的引擎有一定的了解" | **"适合做多关卡、多场景游戏"** |
| **CPU+GPU 混合** | 运行性能较好 | "如果引擎未能自动在绘制纹理时，将纹理数据从 cpu 内存 copy 进 gpu 内存，需人工干预" | 资源量中等 |

> ⚠️ **对卡牌游戏的选择**：卡牌游戏是典型的"多关卡/多卡池"形态，**第二种（按需加载/释放）最合适**。具体：进入牌库时加载图集，退出到主菜单时 `canvas.dispose()` 释放离屏画布 + 触发 GC。

### 7.4 内存监控

```js
tt.onMemoryWarning((res) => {
  // res.level: Android 下有告警等级划分
  console.warn('memory warning level', res.level);
  // 释放策略：清空卡面缓存图集、销毁离屏 canvas、停止粒子系统
  textureCache.clear();
  if (offscreenCanvas) { offscreenCanvas.dispose(); offscreenCanvas = null; }
  tt.triggerGC && tt.triggerGC();
});
```

官方说明 **[A]**："注册监听内存不足警告函数。当手机内存占用过高时，触发注册函数。"（最低版本 1.28.0）
Restriction："该事件**不会杀掉小程序**，建议开发者可以在接收到报警后释放相关不必要的资源。**Android 下有告警等级划分。**"

另有 `tt.getPerformance()`（1.15.0+）获取性能管理器、`tt.triggerGC()` 主动 GC。
iOS 侧特别提示 **[A]**："当抖音客户端连续收到内存警告时，会主动终止游戏进程"。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/performance/tt-on-memory-warning>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/performance/tt-get-performance>

### 7.5 计算性能：WebAssembly 与 Worker

**`TTWebAssembly` [A]（基础库 3.7.0.0+）：**

> "小游戏在 JS 线程和 Worker 线程中提供了全局的 `TTWebAssembly` 对象，并且支持加载包内的经过 **brotli 压缩**过的 wasm 文件（后缀为 `*.wasm.br`）。"
> 注意："**iOS 上暂不支持 SIMD 等 WebAssembly 提案。**"

```js
TTWebAssembly.instantiate('wasm/battle.wasm.br', importObject)
  .then(({ module, instance }) => { /* 用 instance.exports 跑战斗计算 */ });
```

> **对卡牌游戏的价值**：如果要做大量 AI 搜索（如 Roguelike 的怪物决策、自动战斗模拟），WASM 可提供明显加速。但纯卡牌回合制通常 JS 足够，**不建议为此引入额外复杂度**。

**Worker [A]**：`game.json` 的 `workers` 字段配置目录；`tt.createWorker` / `postMessage` / `onMessage` / `terminate`。
差异对比（官方原文）：**Worker 不支持渲染能力、不支持 `JS(tt) API`、不支持网络/IO**；**支持定时器（3.45.0.0+）与 TTWebAssembly（3.7.0.0+）**。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/basic-function/web-assembly>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/minigame/optimization>

### 7.6 引擎选择：自研 Canvas vs Cocos Creator vs Laya

**官方立场 [A]**（《进阶指南》原文）：

> "对游戏渲染感兴趣，可阅读 WebGL 文档了解底层知识。不过**更推荐阅读游戏引擎文档**，其提供可视化编辑器，便于上手且适配不同小游戏平台。开发者利用游戏引擎封装的组件，并调用抖音小游戏 API，就能完成抖音小游戏的开发。如 **Cocos Creator 官方文档、LayaAir 官方文档**。"
> "另外，像 **PixiJS 和 ThreeJS** 等引擎，引入 **tt-adapter** 并做适配调整也能发布到小游戏，但**不建议无经验开发者使用**。"

《新手教程》的建议 **[A]**："学习游戏引擎：对于更复杂的游戏，推荐使用 **Cocos Creator 或 Unity**。它们提供了强大的编辑器、物理引擎、动画系统，能极大提升开发效率。"

**创建小游戏时需选择引擎 [A]**："在「创建小游戏」页面设置「**小游戏开发引擎**」…小游戏开发引擎需要开发者根据自身实际情况选择，**选择后如需更换引擎，可参考《引擎切换方式说明》**。"

> ⚠️ **这是一个容易被忽略的流程约束**：引擎在小游戏创建时即登记，切换需要走专门流程。

**三方案对比（结合官方约束的工程判断）：**

| 维度 | 自研 Canvas 2D | Cocos Creator | LayaAir |
|---|---|---|---|
| 官方态度 | 教程支持（"仅有全屏 Canvas 的页面"） | **官方推荐** | **官方推荐** |
| 主包体积 | ✅ 极小（可 <200KB 逻辑代码）→ **完美适配 4MB 主包** | ⚠️ 引擎运行时较大（通常 1–3MB+），4MB 主包压力大 | ⚠️ 同上，轻量版更优 |
| 卡牌游戏匹配度 | ✅ **极高**：卡牌是 2D 静态图 + 补间动画 + 文字排版，本质是 UI 密集型，不需要物理/3D | ✅ 高（有 UI 系统、动画、资源管理） | ✅ 高 |
| 包体控制手段 | ✅ 完全可控（自己决定每张图何时加载） | ⚠️ 依赖引擎的资源管理策略，需要额外配置分包 | ⚠️ 同 |
| 首屏速度 | ✅ 最快（无引擎初始化开销） | ⚠️ 引擎初始化占用首帧时间 | ⚠️ 同 |
| 开发效率 | ❌ 低（自建 UI 布局、动画、字体、资源管理、适配层） | ✅ 高（可视化编辑器 + 预制体） | ✅ 高 |
| 长期可维护性 | ⚠️ 取决于团队自研框架质量 | ✅ 生态成熟、文档齐全 | ⚠️ 生态弱于 Cocos |
| 团队技能要求 | 需懂 Canvas 2D API、手动适配 DPR/安全区 | 需学 Cocos 工作流 | 需学 Laya 工作流 |

**针对"自研 Canvas 2D 卡牌游戏"的取舍建议：**

1. **如果团队已经选了自研 Canvas 2D，这个选择在抖音小游戏上是站得住的**，主要理由是 **4MB 主包硬约束 + 卡牌品类不需要重引擎**。官方教程本身就以纯 Canvas 2D 演示卡牌类游戏的完整开发链路（`tt.createCanvas` → `getContext('2d')` → `requestAnimationFrame` → `tt.onTouchStart`）。
2. **但必须自建以下四层**（否则会在中后期返工）：
   - **适配层**：DPR 缩放 + `safeArea` + `getMenuButtonLayout` 胶囊避让（见 2.5）。
   - **资源层**：图集（合图 ≤1024×1024、利用率 ≥75%、RGBA8888）+ 引用计数 + 分包加载 + `dispose()` 释放。
   - **UI 层**：卡牌游戏 60% 代码在 UI。需自建布局（锚点/九宫格拉伸）、文本换行、按钮九宫格、滚动列表虚拟化。
   - **动画层**：tween 系统 + 帧率分档（`setPreferredFramesPerSecond`）。
3. **如果团队尚无 Canvas 2D 积累**，用 **Cocos Creator** 更稳妥，但**必须提前验证主包体积**：把引擎裁剪到最小功能集（关闭 3D、物理、粒子），确保主包 < 4MB。这是能否上线的**生死线**，建议在立项第一周就做体积验证。
4. **Unity 路线不推荐**：官方虽有 Unity/UE 小游戏接入指引，但 Unity 产物包体大，且官方对 Unity 游戏的部分能力（如侧边栏方案 1/2 测试）有限制，与卡牌 2D 品类不匹配。
5. **不要用 PixiJS/Three.js**：官方明确"不建议无经验开发者使用"。

来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/study-guide>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/newbie-tutorial>
来源：<https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/improve-information>

### 7.7 稳定性与兼容

| 项 | 官方要求/建议 | 可信度 |
|---|---|---|
| 崩溃 | "小游戏本身不存在崩溃、闪退，小游戏不会引起今日头条 APP 崩溃、闪退" | A |
| 白屏 | "不可出现白屏页面" | A |
| 网络异常 | "需给予用户相应提示，不可出现闪退等其他错误" | A |
| 图片占位 | "无图片、加载失败时，需要有默认图片占位" | A |
| 帧率监控 | "可以考虑制定卡顿标准，采集帧率，卡顿时可以上报设备、场景、截图等" | A |
| 真机优先 | "开发者工具仅用于开发调试阶段，最终功能表现请以真机客户端为准。建议在发布前进行多平台真机测试" | A |
| 录屏调试 | "开发者工具不支持录屏调试，请在真机上调试" | A |
| JS 错误 | `tt.onError` 全局错误监听 | A |
| 日志 | `tt.getRealtimeLogManager` / `tt.getLogManager`（基础库 3.55.0+） | A |

---

## 8. 品类数据

> ⚠️ **本节是本次调研最薄弱的部分。** 因 `web_search` 后端不可用（HTTP 402）且通用搜索引擎均被拦截，**未能获取到任何官方或权威第三方发布的"卡牌 / 放置 / Roguelike 品类在抖音小游戏"的留存率、ARPU、ARPPU、eCPM 分品类基准数据**。以下只列出官方文档内确实出现的、与品类沾边的量化信息，其余一律标注**未确认**。

### 8.1 官方文档中确实存在的品类相关数据

| 来源 | 内容 | 可信度 | 可复用性 |
|---|---|---|---|
| 小额支付接入指引 | **卡牌 RPG 案例**：接入小额支付后"付费率提升 1 倍"，新增付费用户 +6 倍、付费用户 +6 倍、付费率 +6 倍、**GMV 贡献率 30%** | **A** | ⭐ 高 —— 直接命中卡牌品类 |
| 金币激励接入指引 | 《鲜花小镇》抖极渠道**月流水超百万，DAU 10 万+**；《欢乐消消消》抖极**累计流水超百万**，**DAU 从 3k 增至 20 万** | **A** | 中 —— 非卡牌品类 |
| 侧边栏复访 | 平均提升**次留 +12%、7 留 +8%** | **A** | 高 —— 全品类通用 |
| 好友排行榜 | **活跃时长 +8%、留存 +3%、新增活跃用户数 +14.5%** | **A** | 高 —— 卡牌游戏可做卡组排行 |
| 金币激励准入 | 报名门槛：抖极 **DAU>5000 且 ARPU>0.07** | **A** | 高 —— 可作为商业化达标参考线 |
| 数据看板 | 定义了下载耗时/加载耗时/帧率/录屏分享率等指标口径 | **A** | 高 —— 指标体系可用 |

### 8.2 官方对卡牌/放置/Roguelike 的品类定义（可用于打标与投放定向）

见 6.3 节。补充要点 **[A]**：

- 官方将「卡牌 RPG+」「放置 RPG」「Roguelike RPG」并列在 **RPG 大类**下，属**中重度**而非休闲。
- 官方分类指南明确说这三类会影响"被搜索、推荐识别至目标用户"和"小游戏中心所属分类模块"。

### 8.3 明确「未确认」的品类数据

以下**均未找到可靠来源**，不做任何推测性数字：

- ❌ 卡牌/放置/Roguelike 在抖音小游戏的**次留 / 7 留 / 30 留**基准区间
- ❌ 分品类 **ARPU / ARPPU / 付费率**基准
- ❌ 分品类 **eCPM** 基准（官方仅在小额支付文档举例"如游戏 ecpm 为 150（单次广告价值 0.15 元）"，为举例非基准）
- ❌ 卡牌品类在抖音小游戏的**市场规模 / 收入占比 / 数量占比**
- ❌ IAA（广告变现）与 IAP（内购变现）在不同品类的**收入结构比例**
- ❌ 卡牌品类的**买量 CPI / ROI** 基准

> **建议**：这些数据应通过（a）抖音开放平台后台的「行业基准」或「数据看板」对比功能；（b）DataEye、七麦、伽马数据等第三方报告；（c）加入抖音小游戏官方运营群直接索取，而不是依赖公开文档。本次调研工具受限，无法完成这部分。

### 8.4 从官方制度反推的品类经营特征

虽无精确数据，但官方规则隐含了清晰的品类导向 **[B]（由规则推断）**：

1. **平台明确鼓励"单局 3 分钟内"**（新手教程原文："轻量化运营：单局 3 分钟内，快速迭代热点活动"）—— 这对**放置/Roguelike 的短局制**天然友好，对**长线卡牌 RPG** 的留存设计提出更高要求（需要靠侧边栏 + 订阅消息 + 好友排行榜补留存）。
2. **抽卡合规成本高**（见 6.7 概率公示要求）—— 若强依赖抽卡变现，需在合规与体验上投入更多。
3. **"付费免广告"被禁**（见 4.3）—— 卡牌游戏常见的"月卡免广告"设计在抖音**不可行**，需改为资源/抽卡券方向。
4. **iOS 虚拟支付不支持**（见 4.4）—— 卡牌内购收入**只能来自安卓**，这直接决定了付费模型的 ARPU 天花板估算方式。
5. **小额支付（1–3 钻）是官方主推的付费破冰手段**，且官方给了卡牌 RPG 的成功案例（付费率 +6 倍），**这是卡牌游戏最应该优先落地的变现设计**。

---

## 9. 面向本项目的结论与行动清单

### 9.1 十条最重要的结论

1. **主包 4MB 是全局最硬约束**，整包 20MB（开虚拟支付 30MB）。卡面美术必须全部下沉分包，按章节切分。**[A]**
2. **侧边栏复访是强制必接能力**，未接入会被**拦截上传**；审核预检靠静态扫描 `tt.navigateToScene` 调用来判定。**[A]**
3. **内购需版号**（"资质提交完全，例如版号必须提交"）；不内购可只走备案。**iOS 不支持虚拟支付。** **[A]**
4. **抽卡必须公示概率 + 明示保底规则**，且不得设计成"投法定货币直接参与随机"。这是卡牌游戏最大合规风险点。**[A]**
5. **"付费免广告"属违规**，不能卖免广告卡。**[A]**
6. **模块系统只有 CommonJS**；不能 `eval` / `new Function`；`Proxy` 全版本不可用；iOS 15 及以下 Promise 不是微任务。**[A]**
7. **首帧前不能做重活**；首帧资源必须在主包；官方对"下载耗时"和"加载耗时"有精确定义与考核。**[A]**
8. **压缩图片文件大小 ≠ 降运行时内存**；只有减尺寸、压缩纹理、及时释放才有效。**[A]**
9. **小程序/小游戏、广告、内购都有严格 UI 与文案规范**（如弹窗文案 ≤12 汉字、禁止全英文、必须有返回键、必须能唤起小6客服）。**[A]**
10. **官方推荐用引擎（Cocos/Laya）**，但自研 Canvas 2D 在 4MB 约束下与卡牌品类匹配度极高，是合理选择 —— 前提是自建适配/资源/UI/动画四层。**[A/B]**

### 9.2 立项 → 上线检查清单

**立项第 1 周（生死线验证）**

- [ ] 验证主包能否压到 4MB（若走 Cocos，先做引擎裁剪体积实测）
- [ ] 确认主体资质：营业执照/身份证、对公验证
- [ ] 确认软著申请状态（**周期长，需最早启动**；且名称须与游戏名完全一致）
- [ ] 决策：内购（需版号）vs 纯广告（走备案）

**技术框架期**

- [ ] 实现适配层：DPR 缩放 + `safeArea` + `getMenuButtonLayout` 胶囊避让
- [ ] `game.js` 顶部第一行注册 `tt.onShow`
- [ ] 首帧纯色 + 文字，零资源依赖
- [ ] 资源层：合图（≤1024×1024、利用率 ≥75%、RGBA8888）+ 引用计数 + `dispose()`
- [ ] 回合/结算流程用状态机，**不用 Promise 链**（规避 iOS 15 时序）
- [ ] 分包加载带进度条，避免黑屏

**合规期**

- [ ] 启动画面：游戏批准文号/出版号/著作权登记号 + 《健康游戏忠告》全文
- [ ] 适龄提示（恋爱系统需 16+）
- [ ] 抽卡界面：概率表 + 保底说明
- [ ] 隐私政策（后台完善）+ 不首屏引导授权
- [ ] 客服按钮能唤起小6客服（内购必备）
- [ ] 所有页面 HTTPS；后台配置安全域名白名单

**变现阶段**

- [ ] 开通流量主 + 创建广告位
- [ ] 激励视频：按钮带视频 icon（38×28，左侧放置）+ onError 兜底发奖
- [ ] Banner：只在非主场景、底部居中、不遮挡操作区
- [ ] 小额支付（1–3 钻）优先于大额礼包（官方案例：付费率 +6 倍）
- [ ] `tt.checkSession` 检登录 + 服务端回调 + `queryPayState` 查单兜底

**增长期**

- [ ] 侧边栏礼包入口（用 `tt.navigateToScene`，**否则上传被拦**）
- [ ] 好友排行榜
- [ ] 录屏分享（`duration` 3–300s，用户主动触发）
- [ ] 后台配置分享图（代码传 `imageUrl` 已失效）
- [ ] 录屏素材库上传 5 条以内 15–45 秒高光视频

---

## 10. 未确认 / 存疑清单

> 本节是**必须向平台或通过真机验证**才能定论的事项。请勿把下列内容当作已确认事实写进设计文档。

### 10.1 官方文档内部矛盾

| # | 事项 | 矛盾点 | 建议 |
|---|---|---|---|
| 1 | **触摸点坐标字段名** | 字段表只列 `screenX`/`screenY`，但官方新手教程示例代码用 `touch.clientX`/`touch.clientY` | **以 `screenX`/`screenY` 为准，真机验证**；写适配层同时兜底 `clientX ?? screenX` |
| 2 | **`project.config.json` 页面内容** | 文档混入大量小程序字段（`pages`、`tabBar`、`app.ttss`、`navigationBarBackgroundColor`），这些对 `compileType: minigame` 无效 | 只使用本文 1.3 节列出的字段；其余忽略 |
| 3 | **`compileType` 的小游戏取值** | 文档表格未明确给出小游戏对应的枚举值（仅在别处出现"当前为普通小游戏项目"的描述文字与 `minigame` 字样） | **未完全确认**；建议以 IDE 自动生成的值为准，不要手写 |

### 10.2 未找到官方依据（标注「未确认」）

| # | 事项 | 状态 | 已知信息 |
|---|---|---|---|
| 4 | **ES Module 支持** | **未确认（倾向不支持）** | 官方只规定 CommonJS；无任何 ESM 文档。建议全项目用 `require`/`module.exports`，构建期转成 CJS |
| 5 | **npm 构建的具体流程** | **未确认** | 文档仅一句话"使用平台支持的 npm 管理功能"，**站内未找到独立的 npm 构建操作文档**。IDE 的 `packNpmManually`、`packNpmRelationList` 字段存在但无针对性说明。建议：**手动 cp 依赖到项目目录**（官方方案 1），不依赖 npm 构建 |
| 6 | **webpack / vite / rollup 官方支持** | **未确认** | 官方无相关文档。只能自行 bundle 成 CJS |
| 7 | **本地存储单项最大长度** | **未确认具体数值** | 仅知有 `104402 exceed storage item max length` 错误码。总体上限 10MB（`limitSize` 通常 10240KB）已确认 |
| 8 | **`code2Session` 返回字段名** | **未确认** | URL/Method/Scope/错误码已确认；但 `openid`、`anonymous_openid`、`session_key` 的具体字段名与 `session_key` 长度未在可抓取的表格中出现。**强烈推断但需实测** |
| 9 | **激励视频/插屏的官方频次上限** | **未确认** | 只有定性约束（"不可设置过于频繁"）和插屏的 30 秒冷却（错误码 2002）。**没有官方公布的单用户单日次数上限** |
| 10 | **虚拟支付的资质清单细则** | **部分确认** | 已确认需主体认证 + 版号 + 收款商户 + 银行账号 + 游戏币汇率（**提交后不可更改**）。但"未满足开通条件时需补全哪些资质"的完整清单未在文档中枚举 |
| 11 | **内购分成比例具体数字** | **未确认** | 仅知存在"减免版内购收益激励资格"与"一般版内购分成政策"两档，**具体比例文档未公开**，指向《小游戏内购收入结算规则》（未抓取到） |
| 12 | **审核驳回率的统计** | **未确认** | 官方只给了驳回**原因清单**，无占比数据 |
| 13 | **`tt.showRevisitGuide` 等复访引导 API** | **未确认** | 更新日志提到 2.94.0 新增 `tt.showRevisitGuide`（游戏内展示复访引导弹窗），但**对应文档页返回 404**，无法确认参数与用法 |
| 14 | **分包总个数上限** | **未确认** | 文档只限制单包体积，**未找到主包 + 分包的总包数上限** |

### 10.3 品类数据（全部未确认）

| # | 事项 | 状态 |
|---|---|---|
| 15 | 卡牌/放置/Roguelike 在抖音小游戏的次留/7留/30留基准 | **未确认** |
| 16 | 分品类 ARPU / ARPPU / 付费率基准 | **未确认** |
| 17 | 分品类 eCPM 基准 | **未确认**（官方仅举例"ecpm 为 150"，非基准） |
| 18 | 卡牌品类市场规模 / 收入占比 | **未确认** |
| 19 | IAA vs IAP 的分品类收入结构 | **未确认** |
| 20 | 卡牌品类买量 CPI / ROI 基准 | **未确认** |

### 10.4 调研方法本身的限制

| # | 限制 | 影响 |
|---|---|---|
| 21 | `web_search` 后端不可用（HTTP 402 Insufficient Balance） | 无法做交叉验证、无法检索第三方行业报告 |
| 22 | Bing / Baidu / Sogou / DuckDuckGo 均被重定向或验证码拦截 | 同 21 |
| 23 | 官方文档为 SPA，正文藏于 `_ROUTER_DATA` 内联 JSON | 已成功解析大部分页面；但**部分页面正文经二次渲染（如 `code2Session`、`tt.onShow` 返回结构、`right-age` 表格、`rewardagainintroduce`）提取为空**，这些页面的细节未确认 |
| 24 | 表格提取为启发式 | 少数表格的行列对应关系可能有偏差（已在正文中标注不确定处） |

---

## 11. 参考来源汇总

### 工程结构

| 主题 | URL | 可信度 |
|---|---|---|
| 新手教程（项目结构、入口） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/newbie-tutorial> | A |
| 进阶指南（运行模型） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/study-guide> | A |
| `game.json` 配置 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/mini-game-configuration> | A |
| `project.config.json` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/code-edit/project-config> | A |
| 代码包体积限制 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/introduction> | A |
| 分包加载用法 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/basic> | A |
| 模块化（CommonJS） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/modular> | A |
| TypeScript 支持 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/code-edit/typescript-support> | A |
| API 类型声明 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/api-type-declaration> | A |
| 开发者工具概览 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/mini-app-developer-instrument> | A |
| 基础库更新日志 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/basic-library/update-log> | A |

### 运行环境

| 主题 | URL | 可信度 |
|---|---|---|
| 运行环境（引擎差异） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/env> | A |
| JS 支持情况（禁 eval/Proxy） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/js-support> | A |
| 运行机制（冷/热启动） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/running-mechanism> | A |
| Adapter（tt-adapter） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/adapter> | A |
| 渲染（画布模型、ETC2/ASTC） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/render> | A |
| 场景值 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/scene-value> | A |
| 游戏交互（触摸/键鼠） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/game-interaction> | A |
| `tt.createCanvas` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/picture/tt-create-canvas> | A |
| `tt.createImage` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/picture/tt-create-image> | A |
| `tt.onTouchStart` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/system/click-event/tt-on-touch-start> | A |
| `requestAnimationFrame` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/frame-rate/request-animation-frame> | A |
| `tt.setPreferredFramesPerSecond` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/frame-rate/tt-set-preferred-frames-per-second> | A |
| `tt.getSystemInfoSync` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/system/system-information/tt-get-system-info-sync> | A |
| `tt.getMenuButtonLayout` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/interface/menu/tt-get-menu-button-layout> | A |
| `tt.getLaunchOptionsSync` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/system/lifecycle/tt-get-launch-options-sync> | A |
| `tt.onShow` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/system/lifecycle/tt-on-show> | A |

### 存储与登录

| 主题 | URL | 可信度 |
|---|---|---|
| `tt.setStorageSync` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/data-caching/tt-set-storage-sync> | A |
| `tt.getStorageInfoSync` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/data-caching/tt-get-storage-info-sync> | A |
| `tt.login` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/log-in/tt-login> | A |
| `code2Session`（服务端） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/server/log-in/code-2-session> | A（部分字段未确认） |
| 服务端 API 介绍 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/server/server-api-introduction> | A |
| 权限与 scope | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/permission> | A |

### 变现

| 主题 | URL | 可信度 |
|---|---|---|
| `tt.createRewardedVideoAd` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/tt-create-rewarded-video-ad> | A |
| `RewardedVideoAd.show` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/rewarded-video-ad/rewarded-video-ad-show> | A |
| 激励视频广告注意 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/rewarded-video-ad/videoAdNotice> | A |
| `tt.createInterstitialAd` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/tt-create-interstitial-ad> | A |
| `tt.createBannerAd` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/tt-create-banner-ad> | A |
| 广告小游戏运营规范 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/norms> | A |
| 支付能力接入介绍 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/payment/access-process> | A |
| `tt.requestGamePayment` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/payment/tt-request-game-payment> | A |
| 小额支付接入指引 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/payment/micropayment-guide> | A |
| 道具售卖行为管理规范 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-item-sale-policy> | A |
| 内购小游戏运营规范 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/in-game-operation-norms> | A |
| 金币激励接入指引 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/ability/incentive/guidelines> | A |
| 多端支持差异 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/using-restriction> | A |

### 增长

| 主题 | URL | 可信度 |
|---|---|---|
| `tt.shareAppMessage` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/retweet/tt-share-app-message> | A |
| `ShareParam` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/retweet/share-param> | A |
| `tt.getGameRecorderManager` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/media/screen-recording/tt-get-game-recorder-manager> | A |
| `GameRecorderManager.start` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/media/screen-recording/game-recorder-manager/game-recorder-manager-start> | A |
| `tt.navigateToScene` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/sidebar-capacity/tt-navigate-to-scene> | A |
| `tt.checkScene` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/open-capacity/sidebar-capacity/tt-check-scene> | A |
| 必接能力 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/essential-skills> | A |
| 侧边栏复访能力（运营） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/user-ops/-retention/sidebar> | A |
| 侧边栏复访技术指南 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/Introduction-for-tech> | A |
| 录屏素材操作说明 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/recording-materials-guide> | A |
| 运营指引 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/operationalguidelines> | A |
| 数据基础介绍 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/about-data/data-intro/intro> | A |

### 上线与合规

| 主题 | URL | 可信度 |
|---|---|---|
| 注册与入驻 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/register> | A |
| 创建与信息完善 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/improve-information> | A |
| 小游戏备案申报 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/game-filing-application-works> | A |
| 版本提审指引 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/examineguide> | A |
| 发布小游戏 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/release> | A |
| 性能优化 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/optimization> | A |
| 小游戏审核规范 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/standard> | A |
| 小游戏资质规范 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/credential-norms-for-mini-game> | A |
| 小游戏内容规范 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/content-norms-for-mini-game> | A |
| 小游戏自审自查事项 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/specifications> | A |
| 小游戏基础信息审核规范（类目） | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-info-audit> | A |
| 游戏站审核规则 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-station-audit> | A |
| 小游戏行为规范 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-rule> | A |
| 小游戏主体评级体系 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-dev-rating-beta> | A |
| 小游戏适龄提示分段表 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/right-age> | A（正文提取为空） |
| 流量推广配置规范 | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/promote-spec> | A |

### 性能相关 API

| 主题 | URL | 可信度 |
|---|---|---|
| `tt.onMemoryWarning` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/performance/tt-on-memory-warning> | A |
| `tt.getPerformance` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/foundation/performance/tt-get-performance> | A |
| TTWebAssembly | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/basic-function/web-assembly> | A |
| `tt.loadSubpackage` | <https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/subpackages/tt-loadsubpackage> | A |

---

## 附录 A：调研方法说明

由于 `web_search` 后端返回 HTTP 402（Insufficient Balance），本次调研改用**直接抓取官方文档站点并解析其内嵌数据**的方式：

1. `developer.open-douyin.com` 的 `/docs/resource/...` 页面是 modern-router SPA。
2. 正文不在 DOM 中，而是内嵌于 HTML 的 `_ROUTER_DATA = {...}` 内联 JSON 的 `loaderData['zh-CN/$'].data`。
3. `data.content` 为双层嵌套 JSON 字符串：外层含文档元数据，内层 `content.children` 是逐块（组件树）结构，文本存于 `props.value.t[*].ops[*].insert`。
4. API 类页面另有 `jsComponentApiMeta` 字段，含 `Description` / `LowestVersion` / `DetailInfo.Note` / `Prerequisite` / `UseRestriction` / `RequestArgList` / `ResponseArgList` / `ErrorCodeList`，是最高质量的结构化事实来源。
5. 部分页面（`code2Session`、`tt.onShow` 返回结构、`right-age`、`rewardagainintroduce`、`sensitive-data-process`）正文经二次客户端渲染，提取为空，相关细节已标注未确认。

**建议后续补齐方式：**
- 用带浏览器渲染能力的工具重抓上述空页面；
- 或直接用抖音开发者工具打开对应文档页；
- 品类数据建议走后台数据看板 / 行业报告，或向官方运营索取。
