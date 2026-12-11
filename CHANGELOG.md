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

