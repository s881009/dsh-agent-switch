# dsh-agent-switch · Live2D 群像剧路线图（0.15+）

> 主人的定位：**不是桌宠聊天**，是助手 / 群像剧的剧情聊天。
> 最终形态：浏览器或桌面上，Live2D 动画 + 语音生成 + 头顶表情气泡和文字气泡，各个 agent 同台表演群像剧。

## 一、地基已有什么（0.6→0.14 攒的）

| 资产 | 状态 | 在群像剧里的角色 |
| --- | --- | --- |
| Live2D 媒体槽（0.5） | ✅ 一卡一个文件夹，路由只认卡内 | Live2D 模型的**存放与分发**：模型文件落 `agent-switch/media/<卡>/live2d/`，路由 `/agent-switch/media/<卡>/live2d/<文件>`  already 能服务 |
| 人设卡 + 三层段表 | ✅ 12 段 L1/L2/L3 | 每个 agent 的**人格与台词风格**：群像剧里谁说话、什么语气 |
| 工作区绑定 + persona 注入 | ✅ pre-step 注入 + AGENTS.md 让位 | 每个工作区 = 一个角色 = 一个上台的 agent |
| lorebook 关键词触发 | ✅ 命中率度量 | **剧情触发器**：台词里出现关键词 → 注入对应设定/动作提示 |
| 模板市场 + 外部源导入 | ✅ ST 卡/SKILL.md/PNG | 角色卡从哪来；Live2D 模型跟着卡走 |
| 语音（breeze） | ✅ `re0/voice/say.py`，瑶光/琳琅音色定稿 | **说话**：台词 → mp3 |
| 浏览器 CDP | ✅ NAS 16005 / .6 9229 | **渲染宿主**：浏览器端 Live2D 的舞台 |

## 二、分期（每期可独立验收）

### 0.15 · Live2D 导入与管理
- 卡编辑器加「Live2D 模型」管理：上传/列表/删除模型文件夹（`.model3.json` +贴图 + 物理/表情文件），走现有 live2d 目录槽。
- 模型清单读取：扫卡内文件夹，认 `*.model3.json` 为入口，列动作/表情 id（读 motionGroups/expressions）。
- 验收：导一张带 Live2D 的卡 → 卡详情显模型与动作清单 → 删卡连带删模型目录（已有）。

### 0.16 · 浏览器舞台（pixi-live2d-display）
- 选型定案：**`@jannchie/pixi-live2d-display`**（MIT，pixi.js v8 peer，npm 1.4.0）——原 `guansss` 版要 pixi 6，v8 分支是 Jannchie 的 MIT fork。
- 做一个**舞台页**（插件的 client 槽或独立 HTML）：pixi canvas + 加载卡内 Live2D 模型 + Idle 动作循环 + 点击/悬停命中区触发动作。
- 宿主：NAS 浏览器（16005）先跑通；.6 的 Chrome（9229）跑同一页。
- 验收：浏览器里模型动起来、Idle 循环、点身体触发 tap 动作。

### 0.17 · 动作绑定与触发
- **动作绑定**：卡上给动作起别名（`hello`/`angry`/`think`），映射到模型的 motionGroup/motion id。
- **动画触发**：
  - 台词触发：agent 说某句 → 舞台页播绑定动作（走 CDP 或 WebSocket 推事件）；
  - lorebook 触发：关键词命中 → 推「播 X 动作 + 换 Y 表情」；
  - 常驻表情：情绪段（L2）变化 → 换 expression。
- 验收：说「你好」播 hello 动作；lorebook 命中「夹层」换紧张表情。

### 0.18 · 语音 + 气泡
- **语音**：台词 → `re0/voice/say.py`（breeze，瑶光/琳琅音色）→ mp3 推给舞台页播放。
- **气泡**：Live2D 头顶挂表情气泡（emoji/图片）+ 文字气泡（台词全文），CSS 定位在模型头顶锚点。
- 验收：agent 说话 → 头顶冒文字气泡 + 语音出声；表情气泡随情绪换。

### 0.19 · 群像剧同台
- 舞台页支持**多模型同屏**：每个 agent 一个 Live2D 实例，站位可排（左/中/右）。
- 同台规则：谁说话谁动（台词触发），其余 Idle；群像剧剧本 = 多卡台词轮转。
- 验收：三个 agent 同台，轮流说话轮流动，气泡各挂各的。

### 0.20 · Windows 桌面显示（.12/.6）
- **定位**：桌面端 = 浏览器舞台的**置顶透明窗**，不是桌宠。
- 方案 A（推荐，零新依赖）：.12/.6 的 Chrome 起**应用模式窗口**（`--app=file://舞台页 --window-size --transparent` 或 Kiosk），置顶 + 点击穿透由 Chrome 窗口属性管；NAS 推事件走 CDP。
- 方案 B（备选）：Mate-Engine（Unity，3990 star）——但许可是自定义 Pro License（私有可用、**不可公开分发**），且是 VRM 为主，改造成本高；只当灵感参考。
- **前置**：.12 的 Chrome CDP 现在没起（9222/8091 全不通）；.6 的 Chrome 9229 活着。桌面端先拿 .6 验，.12 补起 Chrome。
- 验收：.6 桌面上透明置顶窗里模型动 + 气泡 + 语音；.12 补 CDP 后同验。

## 三、风险与边界

| 风险 | 应对 |
| --- | --- |
| Live2D 模型版权 | 只用免费样例模型（live2d.com 官方样本）或用户自备；市场源管模型分发，我们只存卡内 |
| pixi v8 fork 活跃 | Jannchie fork star 少（2）但 MIT、peer pixi8 明确；原 guansss 版停更 pixi6。备选 `@naari3/pixi-live2d-display` |
| .12 Chrome CDP 没起 | 桌面端先 .6 验；.12 起 Chrome（win-remote-ops 的计划任务写法） |
| 桌面置顶透明窗 | Chrome 应用模式 + 窗口属性；不行再考虑 Electron/Tauri 小壳 |
| 语音延迟 | breeze 直连 1.2–2.1s 回 200，可接受；气泡先出文字、语音跟上 |

## 四、不做的事（边界）

- **不做桌宠**：不追鼠标、不挡操作、不常驻打扰——舞台是「戏台」，不是「宠物」。
- **不执行外来脚本**：Live2D 模型是资源文件不是代码；模型夹带脚本（少见）只存不跑。
- **不碰市场源**：模型/角色卡从源导入，托管审核归源 maintainer。
