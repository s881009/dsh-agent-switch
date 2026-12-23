## 1.4.1 — 2026-12-23

- **首页简介重写，重点推荐两个省 token 的机制**：
  - **人设卡分段可选注入**：12 段（L1 身份 / L2 丰满 / L3 专精）每段一个开关，只注入打开的段；常驻硬顶 1500 字、全卡 3000 字，界面直接显示「≈N token/轮」。长背景默认关着——它值钱，每轮都付不划算。
  - **外挂设定提示词 · 关键词自动召回**（Lorebook）：条目带触发词与设定正文，对话出现任一词就注入；`constant` 常驻条目每轮注入；每条带实测命中率（hits），哪条值回它的 token 一眼可见。注入在 persona（order 6）/ 整理（order 7）之后、运行时上下文之前。
- **文案与卖点同步**：`locale/zh.json`、`locale/en.json` 的 `meta.description`，`client.js` 中英 `intro`，README 头部简介与「方便功能一览」，`docs/DETAIL.md` / `docs/DETAIL.zh.md` 同步更新。主题一句话：**分段可选注入 + 关键词自动召回，省 token 的同时不影响使用。**

## 1.4.0 — 2026-12-23

- **删掉本地模板市场**：`market/*.json` 只读模板目录、列表、预览、导入（宿主 `MARKET_DIR`/`listMarket`/`cleanMarketEntry`/`list-market`/`import-market`，前端 `marketList`/`marketPreview`/`marketBanner`/`marketPreviewPane`/「模板市场」分区与相关文案）全部移除；`market/` 目录不再随包发布。早期从市场导入的卡保留 `market` 来源标记，仅作展示。
- **导入合并为一个**：人设卡页的「从角色库导入」和「外部源导入」合并成一个「导入」折叠区，从上到下三段：角色库（ROLE.md）→ AGENTS.md → 外部角色卡（粘贴 JSON / SKILL.md、选 PNG）。在线源点「导入」后自动展开这个区并滚动到映射预览。
- **第三方源手动维护**：在线源新增源下拉与「维护源」面板——添加/编辑/删除第三方卡库（给 `index.json` 完整 URL 或以 `/` 结尾的目录地址）、启用/停用；内置源 `dsh-character-cards` 只读保留。宿主端 `state.sources` 持久化到状态文件，新增 `list-sources`/`save-source`/`delete-source`，`list-source`/`fetch-source-card` 按 `sourceId` 取源；索引缓存按源 id 分键，改源即失效。

## 1.3.6 — 2026-12-23

- **在线源弄回来**：在 1.3.5 基础上恢复 1.3.4 删掉的在线源功能。宿主端 `EXTERNAL_SOURCE` + `loadSourceIndex` + `list-source`/`fetch-source-card` 处理器；前端 `sourceList`/`sourceMeta`/`sourceQuery`/`sourceError`/`sourceLoading` state、`loadSource`/`importSourceCard`、`onlineSourcePane` 面板、`srcOnlineTitle`/`srcOnlineHint`/`srcSearch`/`srcEmpty`/`srcImport` 文案（中英）、`externalImportId` 稳定 id。模板市场组里重新长出「在线源」分区。

## 1.3.5 — 2026-12-22

- **模板市场挪到人设卡页最前面**，并且默认展开——它是给新卡挑模板的地方，不该埋在下面。
- **删掉模板分类**：「身份 / 专业领域 / 角色扮演」这类分组没有意义，全部拿掉。人设卡列表拍平成一张卡列表，编辑器直接给出全部 12 段（按身份 / 丰满 / 专精三层分组），不再有「切换模板」按钮；市场卡片和预览也不再显示分类徽章。
- 宿主端：段表改为对所有卡一视同仁（`personaSections` 全量下发，存档与清洗都按全表走），字数建议不再跟着模板分类走（统一 2400 字软提示）；旧的 `template` 字段保留兼容，不影响已有卡。

## 1.3.4 — 2026-12-22

- **删「默认模板（插件自带）」与「在线源」两块冗余 UI**：人设卡页的模板市场组里只剩市场列表、预览与外部源导入。相关死代码一并清掉：前端 loadSource/importSourceCard/source* state/src* 文案（中英）、宿主端 list-source/fetch-source-card 处理器、EXTERNAL_SOURCE/loadSourceIndex/超时 fetch 助手。人设卡编辑器里的模板分组不受影响。

## 1.3.3 — 2026-12-22

- **「导入」后自动滚到预览**：在线源点「导入」后，映射预览与「导入成人设卡」按钮自动滚入视口（之前在页面最底端，用户看不到），并给页头「外部源已导成人设卡」提示。
- **稳定 id 防重复**：导入在线源卡片时带上源卡片的稳定 id（如 `cat_chunri`），重复导入同一张卡会覆盖原卡并提示，不再每次都生成一张新卡（中文名卡之前 `idOf` 返回空，退化成时间戳 id）。
- 稳定 id 来自源卡片 `id` 字段；手工粘贴/文件导入不受影响，仍按名称或时间戳生成 id。

## 1.3.2 — 2026-12-22

- **修「点导入没反应」**：在线源导入的响应校验补严——网关返回 200 + 非 JSON（鉴权页、拦截页）时，前端此前会把 `undefined` 塞进预览 state，渲染 `draft.name` 直接 TypeError 崩掉整棵组件树，表现就是点了没任何反应。现在这种情况会在页头显示错误。
- **API 请求日志**：每次插件 API 调用追加一行到 `~/.dsh/agent-switch-api.log`（action + 状态码）——框架 logger 的 info 级别被宿主 exporter 过滤，之前插件日志一行都没落过盘；下次再报「没反应」先看这个文件。
- 顺带：模板市场分区顺序在 1.3.1 已把「在线源」置顶。

## 1.3.1 — 2026-12-22

- **在线源置顶**：模板市场折叠组内分区顺序调整为「在线源 → 默认源 → 模板列表 → 外部源导入」——在线源（`dsh-character-cards`）现在是展开后第一块。

## 1.3.0 — 2026-12-22

- **默认在线源**：人设卡页「模板市场」组新增「在线源」分区——默认指向 `dsh-character-cards`（GitHub 上的 CC0 原创卡库，33 张：技术专家系列 + 猫娘系列），打开即可浏览、按名字/标签/简介搜索、一键导入成人设卡。
  - 宿主侧拉取（页面无 CORS、无 token）：jsdelivr 两个镜像 + raw.githubusercontent 依次回退，索引缓存 10 分钟。
  - 导入走原有解析 → 预览 → 确认链路（`fetch-source-card` 返回映射草稿与原文，确认复用 `import-external`）。
  - 源由他人维护，本插件只读不托管、不审核——行为边界不变。
- **修外部源 PNG 导入**：此前从文件选择器导入 PNG 角色卡后点「导入成人设卡」会发空 payload（`externalText` 只在粘贴时赋值）；现在统一走 `externalPayload`，记录解析时真正用的原文。

## 1.2.1 — 2026-12-22

- **砍 Live2D 舞台与模型槽**：舞台页签、舞台代码（pixi/live2d 加载与渲染循环）、卡编辑器的 Live2D 折叠项、`/stage` 路由与 `vendor/` 四件套全部移除，不再随包发布；模型槽从 `MEDIA_SLOTS` 去掉，`save-live2d` / `clear-live2d` / `list-live2d` 三个 action 删除。Live2D 群像剧回到远期路线（代码在 git 历史里，`docs/ROADMAP-live2d.md` 保留）。
- **模板市场随插件发布**：`market/*.json` 三张示例卡（图书馆员 / ICU 护理助手 / 瑶光）+ 默认源（三个内置模板）+ 外部源导入，人设卡页「模板市场」折叠组里全都在——这条本来就有，1.2.1 只是确认它独立于舞台存在。
- **域名挂载前缀适配**：API / 媒体 / 脚本地址改为按 `document.baseURI` 推前缀（`APP_BASE`），DSH 挂在网关子路径下（如 `/app/Harness/dsh`）时插件页与上传不再 404。
- 媒体路由回到纯静态槽：只服务卡内记过的文件名，目录槽分支删除。

## 1.2.0 — 2026-12-17

- **预设编辑覆盖面扩大**：预设管理页的「本机其它预设」现在也能编辑、删除。
  - 编辑只改名称、说明与工具包（勾选项）；该预设原有的自定义人设/系统提示、专属插件配置原样保留，不重写源文件。保存即在运行时替换注册表定义；已运行的会话保持旧版本，不受影响。
  - 删除只从运行中的预设注册表移除，并清掉引用它的工作区默认预设；源 bundle 不删，状态里留 tombstone，重启后仍保持删除。`restore-preset` 可取消删除。
  - DSH 内置预设（standard / chat / ptc / minimal / cordis）只读保护；修掉 `chat` 被误归到「本机其它」的问题。
  - `preset-*` 覆盖状态存 `agent-switch.json` 的 `presetOverrides` / `deletedPresets`；启动后在 bundle 注册完成时重放（排程重试 + 页面请求补一次）。
- **Live2D 上传后舞台不加载修复**：`save-live2d` 返回新文件夹名 `folder` 与完整快照；前端不再拿上传前的旧 `listing` 判断文件夹（此前首次上传会把草稿的 live2d 置空，舞台看不到这张卡）。上传/清除立即同步页面数据，切到「舞台」自动刷新卡片列表；`clear-live2d` 清除模型时真正删磁盘文件夹。
- **修复工具包识别**：`cordis:group` 组名不再被当成插件名，避免压缩组把「子代理委派」误标成已勾选。
- **Live2D 舞台验证**：瑶光卡重新挂上已有 `Mao.model3.json` 模型，舞台渲染正常（画布 640×400）。

## 1.1.0 — 2026-12-12

Live2D 从「能存」走到「能动」，舞台页签放开：

- **Live2D 导入与管理**（1.1 起）：卡编辑器加 Live2D 折叠项——上传模型文件夹（`.model3.json` 入口 + 贴图 + 动作/表情），清单读取入口文件与文件数；删卡连带删模型目录。
- **舞台页签**： pixi canvas 加载卡内 Live2D 模型，走动或固定，几段动作随机循环；脚本从插件自己的 `/stage` 路由来，不走 CDN。
- **pixi 8 渲染修复**： pixi 8 调容器 onRender 回调不带参数，而 vendored pixi-live2d-display（1.4.0，pixi 6 时代）指望参数里有 renderer；没参数时第一帧就抛 TypeError、画布空白。修法：模型加载后 `model.renderer = app.renderer` 预置，`_onRenderCallback` 先读 `this.renderer` 不再问回调要。实测瑶光 Mao 模型走动 + 动作循环、画布像素非空。
- **市场大卡片**： 头像 / 附带脚本标记 / 段数 / token；默认模板文案；手机端滚动修复。
- **媒体路由修复**： Live2D 模型文件路径保留原样（URL 解码后原样使用），不再被 `idOf` 转小写剥字符——`Mao.model3.json` 在 Linux 上找得到了。
- **vendor 四件套**： pixi 8.6.6 + pixi-live2d-display 1.4.0 + live2d.min.js + live2dcubismcore.min.js，全部随包分发。

## 1.0.0 — 2026-12-11

第一个稳定版。从 0.6 到 0.14.1 的全部功能收口：

- **工作区开局**：每工作区默认模型 / Agent 预设 / 权限 / 人设卡 / 自动认人 / 工作区整理开关；只影响新会话。
- **预设管理**：自定义预设增删改 + 官方/本机只读三栏。
- **人设卡**：三层段表（L1 身份 / L2 丰满 / L3 专精）、常驻 1500 / 全卡 3000 预算、媒体五槽（头像/全身/卡图/透明动画/Live2D 目录）。
- **模板市场**：默认源（内置模板）+ 内置目录（market/*.json 三张示例卡）+ 外部源导入（ST 角色卡 V1/V2/V3 + PNG 嵌卡、Agent Skills SKILL.md）。
- **导入**：角色库 ROLE.md、AGENTS.md（人物段进卡、家规不进卡、原件不动）。
- **persona 注入**：pre-step 注册（进首轮系统提示）；AGENTS.md 人物段让位给绑定的卡（家规/指路照留）。
- **workspace-tidy skill**：随包注册 + 每工作区开关。
- **lorebook**：关键词触发注入 + 常驻 + 命中率度量。
- **文档**：设计理念、方便功能一览、行为边界（不碰市场源 / 不执行外来脚本 / AGENTS.md 原件不动）、Live2D 群像剧路线图。
- **回归**：点检表 A~J 全区 + 跨版本回归全绿。

## 0.14.1 — 2026-12-11

- **文档对齐**：行为边界写明「不碰市场源、不执行外来脚本、AGENTS.md 原件不动」；「还没做的」里用户发布模板改为「依托外部源」（ST 卡站 / SKILL.md 仓库 / dshmarket），本插件不做市场源、不做上传、不做审核。README / DETAIL（中/英）三份同步。

## 0.14.0 — 2026-12-11

- **示例卡补全**：市场三类模板各一张——图书馆员（身份/minimal）、ICU 护理助手（专业领域/expert）、瑶光（角色扮演/cosplay）。
- **跨版本回归**：点检表 A~J 全区跑一遍（0.6→0.13 全功能），全绿。

## 0.13.0 — 2026-12-11

- **Lorebook（关键词触发注入）**：人设卡页加 lorebook 管理区。条目带触发词与设定正文；
  对话里出现任一词就把正文注入系统提示（order 8，紧跟人设卡与整理 skill 之后），
  随 agent 销毁。常驻条目每轮都注入。
- **命中率度量**：每条记实测触发次数（`hits`），跨重启保留；列表显「命中：N」。
- **条目 CRUD**：save-lore / delete-lore 动作；条目存状态文件 `lorebook`，
  cleanState 防御性读回（无触发词无常驻无正文的死条目丢弃）。
- UI：条目列表（名称/触发词/常驻/命中/停用标记）+ 新增/编辑表单（名称、触发词逗号顿号分隔、正文、常驻开关、启用开关）。

## 0.12.0 — 2026-12-11

- **AGENTS.md 人物段让位**：工作区绑了人设卡后，dsh-agent-instructions 注入的 AGENTS.md
  基线消息里，**人物段（identity/说话/创作/人设与撩…）换成一行让位注释**——卡接管人格；
  家规段（铁律/安全/下载/内部通信/说人话/输出）与工作区指路**照留**。
- **实现**：pre-step 里 `await next()` 之后拿 decision（agent-instructions 的消息在 next() 里插好），
  按 `Instructions from: <path>` 切文件段、按 `##` 标题切人物段/家规段，重写 AGENTS.md 段的 content。
  **AGENTS.md 原件不动**——只改模型读到的消息，绑卡才让位、解卡即恢复。
- **豁免词**：指路/工作区/env/环境 不算人物段（是指路类，卡不接管家的元信息）。
- 实测：re0 绑瑶光卡 → 新会话 AGENTS.md 的 identity 段变 yielded 注释、铁律照留；
  瑶光卡走系统提示 order 6 完整注入。

## 0.11.0 — 2026-12-11

- **persona 注入修复**：persona 段改在第一次 `agent/pre-step` 注册（personaPending Map），
  不再在 `agent/created` 注册——后者进不了首轮系统提示（assembly 跑在 pre-step waterfall 之前）。
  实测：开 persona 卡的工作区新会话，第二轮系统提示含 `agent-switch:persona`（order 6）。
- **inject 声明补全**：`export const inject = ['skills', 'systemPrompt']`——不声明服务依赖，
  `ctx.get('skills')` 与 systemPrompt 都拿不到，skill 注册与 section 注入都静默失败。
- **AGENTS.md 映射导入**：新人设卡动作 `import-agents-md`——读工作区 AGENTS.md，
  人物段（identity/说话/创作/人设与撩）映射进卡片段，家规段（铁律/安全/下载…）不进卡；
  卡带 `source: {kind:'agents-md', path, importedAt}`，banner 显「来源 AGENTS.md」。
  人设卡页导入区加路径输入框 + 导入按钮。
- **段映射表扩充**：identity 认 `identity`、persona 认 `人设`、knowledge 认 `创作/写作`。
- **接管 persona-switcher**：本地 dsh-persona-switcher 从 profile 下线（依赖 + bundles 两处删除，
  备份 `package.json.bak-before-persona-switcher-off-20261211`）；`/role` 命令消失，人格走本插件。
- **冲突规则**：persona-switcher 下线后，系统提示里只剩 AGENTS.md 的原生 persona 段 +
  本插件注入的卡片段（brief 一行），不重复注入；AGENTS.md 原件不动，用户原生人格不丢。

## 0.10.0 — 2026-12-10

- **工作区整理 skill 集成**：插件自带一个 runtime skill `workspace-tidy`——
  把家里那套工作区整理规矩浓缩成 SKILL.md（tools/ 分层、_archive/、资产清单、AGENTS.md 指路、
  判据与「不动的」清单），随插件注册进 skills 注册表，模型和用户都能调用。
- **每工作区「工作区整理」开关**：工作区表加第七列；开 = 这个工作区的新会话系统提示里
  自动注入 workspace-tidy 的正文（order 7，紧跟人设卡之后），关 = 不注入。
  删卡/清会话时随 agent 一起 dispose，不漏。
- SKILL.md 随包发布（`skills/workspace-tidy/SKILL.md`），不依赖机器上装没装 icm-architect。

## 0.9.0 — 2026-12-10

- **介绍页重写**：README 与 DETAIL（中/英）加「设计理念」段——工作区是角色的家、
  同工作区新会话自动接续、配置下沉到工作区不是全局、只影响新会话、人设卡算钱、来源都记着。
- **方便功能一览**：README 加一张表，把自动认人 / 层级人设卡 / 模板市场 / 默认源 / 外部源导入 /
  角色库导入 / 人设卡媒体 / 预设三栏 / 删卡自动备份 / 孤儿工作区可见全列出来。
- **工作区整理段**：介绍插件与「工作区整理」是一对——tools/ 分层、_archive/、资产清单、
  AGENTS.md 工作区指路；方法论指向 icm-architect 与 re0-index skill。
- **截图更新**：四张重拍（工作区 / 预设管理 / 人设卡 / 模板市场），模板市场图含三分区。
- locale 的 description 更新（加市场与外部源）。

## 0.8.0 — 2026-12-10

- **默认 agent 市场源**：模板市场页签顶部加「默认源（插件自带）」分区——
  三个内置模板（身份 / 专业领域 / 角色扮演）作为预置卡源，点一个打开人设卡编辑器，模板已选好。
- 默认源与市场列表、外部源导入同页分区：默认源在最上，市场列表居中，外部源导入在最下。

## 0.7.0 — 2026-12-10

- **外部源导入**：模板市场页签加「外部源导入」区。三个源：
  - **SillyTavern 角色卡**（V1 平铺 / V2/V3 嵌在 `data` 里）：JSON 粘贴或选 `.json` 文件；
    嵌了卡的 **PNG** 也能读（tEXt chunk `chara` / `ccv3`，base64）。
  - **Agent Skills**（`SKILL.md`）：frontmatter 的 name/description 必填，正文进卡片；
    选 `.md`/`.txt` 文件或粘贴。
- **映射规则**（写死在插件里，改规则 = 发版）：
  - 角色卡 → 角色扮演模板：description→身份与外形、personality→性格与关系、
    mes_example→说话方式、scenario→开场处境、first_mes→背景故事（默认关）。
  - SKILL.md → 专业领域模板：description→角色与资历、正文→知道什么/表达风格/背景故事。
- **装前预览**：解析后先显示映射结果（每段正文、默认开关、来源标记），确认才存卡。
- **来源标记**：卡上带 `source`（kind/spec/creator/version/license/importedAt），
  与市场卡的 `market` 标记并存不冲突。
- 同名卡导入覆盖并提示。

## 0.6.0 — 2026-12-10

- **模板市场**：新增「模板市场」页签。市场是插件自带的 `market/*.json` 目录——
  只读、随插件发布、没有网络下载也没有托管。
- **装前预览**：列表里每个模板可以展开看全文（每一段的正文、默认开关、字数与
  ≈token/轮），看完再决定导不导入。
- **导入即成卡**：导入后是一张普通的人设卡，随便改；卡上记着来源
  （marketId、version、文件名、导入时间）。同名卡导入会覆盖并提示。
- **锁版本**：市场文件里写死 `version`，改内容就升版本号；旧版本在 git 历史里可查，
  不会被悄悄换掉。
- 首批两张示例卡：ICU 护理助手（专业领域）、瑶光（角色扮演）。
- 市场目录的写法见 `market/README.md`。

## 0.5.1 — 2026-12-10

0.5.0 在 npm 上撞了一个 staged 占位版本（`0.5.0` 被预占了），所以版本号跳到 0.5.1；
内容就是 0.5.0 那一批：人设卡五个媒体槽位。

## 0.5.0 — 2026-12-10

- **人设卡媒体**：五个槽位——头像、全身立绘、角色卡图、透明动画、Live2D。
  文件落 `<DSH_HOME>/agent-switch/media/<卡片 id>/`，路由 `/agent-switch/media/...` 提供（沿用插件的鉴权）。
  静态槽只认卡里记过的文件名；Live2D 是一个文件夹，路由只认卡内那个文件夹，越界 404。
- **透明动画**：webm（带 alpha）/ apng / gif / png，编辑器里自动播放循环；上限 2 MB。
- **媒体合并不再被重存抹掉**：改卡不带 media 时保留原有文件名，显式置 null 才清除。
- **删卡连带删它的媒体目录**，不再留孤儿文件。
- 卡片列表显头像（22px 圆形），编辑器里五个上传位。

# Changelog

## 0.4.0 — 2026-12-10

- **层级预设**：每段标 L1 身份 / L2 丰满 / L3 专精；三个模板合并成一张段表（12 段），
  切模板只换默认开关、不删段——一张卡可以既是某个人、又能同时是某个领域的专家。
- 编辑器改**三层树形**：身份 / 丰满 / 专精 各自展开续写提示词；人设卡列表按三类分组展开。
- 标题改「智能体切换」。
- 模板改名：**极简 → 身份**、**专家 → 专业领域**、**Cosplay → 角色扮演**。
- 工作区表加第六列**自动认人**：开 = 新会话按工作区绑到对应 agent（读 dsh-auto-bind 的规则表）。
- **ROLE.md 导入映射**：整篇按 `##` 段拆进人设卡（身份/背景/性格/说话/开场/示例各成一段），
  每段带开关、导入后全开；家规铁律安全下载那几段不进卡，归 ROLE.md。
- 插件卡片：中英双语 `meta.detail`（docs/DETAIL.md / DETAIL.zh.md）+ 三张截图 + 市场关键词。

## 0.3.1 — 2026-12-09

- 「预设管理」分三栏：**自定义预设**（可建可改可删）、**DSH 内置预设**（四个，只读）、
  **本机其它预设**（cordis.patch.yml 里声明的，只读——能选来用，改和删都指向源文件）。
- 权限下拉改中文：只读 / 工作区内可写 / 完全权限 / Auto。
- `import-role` 接受 `roleId`（下拉给的就是 id），路径写法仍然兼容。
- 删非本插件建的预设、改非 `wd-` 前缀的预设：报清楚是谁声明的，不静默失败。

## 0.3.0 — 2026-12-09

- 改名 `dsh-workspace-defaults` → **dsh-agent-switch**；路由 `/agent-switch`，状态文件 `agent-switch.json`。
- 人设卡改为**模板驱动**：极简 / 专家 / Cosplay 三个模板，每段单独字数上限。
- 预算分层：常驻（开着的段）硬顶 1500 字、全卡硬顶 3000 字；单段超建议长度只提示不截断。
- 背景故事段默认关；banner 与编辑面板显示「≈N token/轮」。
- 工作区表五列：模型 / Agent 预设 / 权限 / 人设卡。

## 0.2.0

- 每工作区默认 **Agent 预设**与默认**权限**；「预设管理」页支持手搓预设（勾工具包生成）。
- 官方预设只读，自己的可编辑、可删除。

## 0.1.0

- 每工作区默认模型 + 总开关 + 改 DSH 系统默认模型。
- 侧栏快捷栏入口。

