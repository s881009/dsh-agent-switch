# dsh-agent-switch 全量测试点检表

> 用途：每次版本更新后，**先做/更新这张表，再逐项跑**。
> 规则：① 每项记「过 / 不过 / 跳过（写为什么）」；② 有「不过」就不发版，修完重跑该项 + 相邻项；
> ③ 新功能进来时，先把它的测试点加进表，再跑全表——避免「更新漏更新、新功能引冲突、操作逻辑混乱」。
> 跑法：API 用 python + cookie（`GET /?token=` 拿 dsh-auth cookie 再调 `/agent-switch/api`）；
> UI 用共享浏览器 CDP 16005（`re0/tools/browser-cdp.mjs`）。token 从 harness.log 尾部取。

最后更新：2026-12-10（0.10.0 待测）

---

## A. 工作区页（0.2 起）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| A1 | 总开关 | 关 = 新会话完全静默；开 = 恢复应用；设置不丢 | |
| A2 | 每工作区默认模型 | 设了 → 新会话用它；没设 → 跟随 DSH 系统默认 | |
| A3 | DSH 系统默认模型 | 页面上改部署默认，生效 | |
| A4 | 每工作区默认 Agent 预设 | 自定义/内置/本机三栏都能选；新会话生效 | |
| A5 | 每工作区默认权限 | 选权限预设，新会话生效；与 /permission 同写路径 | |
| A6 | 每工作区人设卡 | 选卡 → 新会话注入 personaText；只开需要的段 | |
| A7 | 自动认人开关 | 开 → 新会话按工作区绑 agent（dsh-auto-bind 规则表） | |
| A8 | 孤儿工作区可见 | 目录移出列表后旧设置仍显示，可清 | |
| A9 | 不覆盖手动选择 | 会话里出现过 model/selection 或 request/header → 插件不碰 | |
| A10 | 已聊会话零改动 | 老会话的模型/预设/人设一个字节不动 | |
| A11 | 工作区整理开关（0.10） | 开 → 新会话系统提示带 workspace-tidy 正文（order 7）；关 → 不带 | |
| A12 | 整理开关 dispose | 会话销毁时 tidy section 随 agent 清掉，不漏 | ✅ |

## B. 预设管理页（0.2 起）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| B1 | 自定义预设增删改 | wd- 前缀可建可改可删；保存即注册进 registry | |
| B2 | 官方预设只读 | 四个内置（standard/chat/ptc/minimal，0.4.1 起 cordis 已移除）不可改不可删；chat 归内置不归本机 | |
| B3 | 本机其它预设可改可删 | 名称/说明/工具包可改（自定义人设与专属插件保留），可删除并清工作区引用；源文件不动；重启后覆盖仍生效 | |
| B4 | 工具包勾选 | 勾工具生成整套预设；TOOL_CATALOG 的组都在 | |
| B5 | 非 wd- 预设保护 | 改非 wd- 前缀预设 → 报清楚是谁声明的，不静默失败 | |

## C. 人设卡页（0.3 起）

| # | 测试点 | 判据 | 最近结果 |
|------|---|---|---|
| C1 | 三模板 | 身份/专业领域/角色扮演切换，段表合并不删段 | |
| C2 | 12 段三层 | L1 身份 3 / L2 丰满 6 / L3 专精 3；树形展开 | |
| C3 | 常驻硬顶 1500 | 打开的段合计超 1500 → 拒绝保存，告诉能关哪几段 | |
| C4 | 全卡硬顶 3000 | 超 3000 → 拒绝 | |
| C5 | 单段超限只提示 | 超建议长度 → 提示不截断 | |
| C6 | token 估算显示 | 「≈N token/轮」按字节/3.2 | |
| C7 | 角色库导入 | .dsh/roles/*/ROLE.md 一键成卡，按 ## 段拆；家规段不进卡 | |
| C8 | 删卡备份 | 删卡前备份状态文件；返回受影响工作区 | |
| C9 | 删卡连带媒体 | 删卡连带删 media 目录，不留孤儿 | |
| C10 | 媒体五槽位 | 头像/全身/卡图/透明动画/Live2D 上传、路由只认卡内名字 | |
| C11 | 媒体合并不抹掉 | 改卡不带 media 保留原有；显式 null 才清 | |
| C12 | Live2D 目录越界 404 | 路由只认卡内文件夹 | |

## D. 模板市场页（0.6 起）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| D1 | 默认源分区（0.8） | 三个内置模板按钮；点一个 → 人设卡页签 + 编辑器模板选中 | |
| D2 | 市场列表 | list-market 返回 market/*.json 全部条目，按版本降序 | |
| D3 | 坏文件跳过 | market/ 里放坏 JSON → 列表跳过它，不致命 | |
| D4 | 装前预览 | 预览全文：每段正文、默认开关、字数、≈token/轮 | |
| D5 | 导入即成卡 | import-market → 普通卡 + market 来源标记 | |
| D6 | 同名覆盖提示 | 重复导入 → warning「已覆盖同名卡」 | |
| D7 | 坏 marketId 404 | import-market nope → 404 unknown market entry | |
| D8 | 锁版本 | 市场文件 version 写死；改内容升版本 | |

## E. 外部源导入（0.7 起）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| E1 | ST V2 卡 | parse-external tavern-json → cosplay 模板，五段映射对 | |
| E2 | ST V1 卡 | 平铺字段同样解析 | |
| E3 | PNG 嵌卡 | tEXt chara/ccv3 base64 解码；无卡 PNG → 400 | |
| E4 | SKILL.md | frontmatter name/description 必填；缺 → 400 | |
| E5 | 映射规则 | 角色卡 description→identity、personality→persona、mes_example→speech、scenario→scene、first_mes→lore(关) | |
| E6 | 装前预览 | parse-external 只解析不落盘；预览显示映射结果 | |
| E7 | 导入成卡 | import-external → 卡 + source 标记（kind/spec/creator/importedAt） | |
| E8 | 中文卡名 id | idOf 剥空 → 回退 ext-时间戳，不炸 | |
| E9 | 坏输入 | 坏 JSON / 坏 base64 / 无 name → 400 带清楚消息 | |

## F. 工作区整理 skill（0.10 起）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| F1 | skill 注册 | ctx.skills 有 workspace-tidy；模型自述技能目录里有它 | ✅ |
| F2 | SKILL.md 随包 | skills/workspace-tidy/SKILL.md 在 npm 包 files 里 | ✅ |
| F3 | 开关持久化 | set-workspace-tidy → 状态文件 tidy:true；cleanState 读回 | ✅ |
| F4 | 开关进 snapshot | GET /api 的 workspaces 行带 tidy 字段 | ✅ |
| F5 | 注入内容 | 开的工作区新会话第二轮系统提示含 tidy 正文（pre-step 注册进下一轮 assembly） | ✅ |
| F6 | 不注入（关） | 关的工作区新会话无 agent-switch:workspace-tidy 段落 | ✅ |
| F7 | UI 第七列 | 工作区表「工作区整理」列渲染；开关可切（开/关状态对） | ✅ |
| F8 | dispose | 会话销毁 tidy section 随 agent 清掉（tidyDisposers + tidyPending.delete） | ✅ |

## G. 发布链路（每次发版都跑）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| G1 | node --check | index.js / client.js 都过 | ✅ 0.11 |
| G2 | 重启生效 | kill-wait 后 pid 唯一、13080 唯一监听、插件日志有挂载行 | ✅ 0.11 |
| G3 | npm 版本 | npm view 最新版 = package.json 版本 | ✅ 0.11 |
| G4 | git tag | tag 在、main push 成功 | ✅ 0.11 |
| G5 | Release | API 建 Release 201（504 先 GET 确认再重试） | ✅ 0.11 |
| G6 | README/DETAIL/CHANGELOG | 三份同步、截图在、locale description 更新 | ✅ 0.11 |
| G7 | 收录 PR | awesome-dsh-plugin PR 状态；条目描述跟功能对齐 | |

## H. persona 注入与接管（0.11 起）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| H1 | persona 注入进系统提示 | 开 persona 卡的工作区新会话，第二轮系统提示含 `agent-switch:persona`（order 6） | ✅ 0.11（模型自述读到） |
| H2 | inject 声明 | `export const inject` 含 `skills` 与 `systemPrompt` | ✅ 0.11 |
| H3 | AGENTS.md 导入 | `import-agents-md` 人物段进卡、家规段不进卡；卡带 source 标记 | ✅ 0.11（re0 映射出五段） |
| H4 | AGENTS.md 原件不动 | 导入后 AGENTS.md 文件不变 | ✅ 0.11 |
| H5 | persona-switcher 下线 | profile 无它、日志 0 次、UI 无 `/role` | ✅ 0.11 |
| H6 | 冲突不重复注入 | AGENTS.md 有 persona 段 + 卡片 persona 同开，系统提示只有 AGENTS.md 段 + 一行卡片段 | ✅ 0.11 |
| H7 | 卡片来源标记 | banner 显「来源 AGENTS.md」/「来源 ROLE.md」 | ✅ 0.11 |

## I. AGENTS.md 人物段让位（0.12 起）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| I1 | 绑卡让位 | 工作区绑 persona 卡 → 新会话 AGENTS.md 的人物段（identity/说话/创作/人设）变 yielded 注释 | ✅ 0.12（模型自述） |
| I2 | 家规照留 | 铁律/安全/内部通信/说人话/输出段保留 | ✅ 0.12 |
| I3 | 指路照留 | 工作区指路/env 段保留（豁免词） | ✅ 0.12 |
| I4 | 原件不动 | AGENTS.md 文件不变（只改消息） | ✅ 0.12 |
| I5 | 解卡恢复 | 解绑 persona → AGENTS.md 人物段回来 | ✅ 0.12 |
| I6 | 未绑卡不让位 | 工作区没绑卡 → AGENTS.md 原样注入 | ✅ 0.12 |

## J. Lorebook（0.13 起）

| # | 测试点 | 判据 | 最近结果 |
|---|---|---|---|
| J1 | 条目 CRUD | save-lore / delete-lore；状态文件读回 | ✅ 0.13 |
| J2 | 死条目丢弃 | 无触发词 + 无常驻 + 无正文 → 400 | ✅ 0.13 |
| J3 | 命中注入 | 消息含触发词 → 系统提示含条目正文（模型自述复述） | ✅ 0.13 |
| J4 | 未命中不注入 | 消息不含触发词 → hits 不涨、不注入 | ✅ 0.13 |
| J5 | 常驻注入 | constant 条目每轮注入 | ✅ 0.13 |
| J6 | 命中率度量 | hits 跨重启保留；列表显「命中：N」 | ✅ 0.13 |
| J7 | UI 管理 | 人设卡页 lorebook 区：列表/新建/编辑/删除/命中率 | ✅ 0.13 |

---

## 跑表流程（固定）

1. **更新表**：新功能 → 先加测试点（编号顺延），改过的旧点标「重测」。
2. **语法**：G1。
3. **重启**：G2。
4. **API 全量**：A/D/E/F 的宿主侧动作（python + cookie 逐条跑，记结果）。
5. **UI 全量**：CDP 开标签 → 四页签逐一点 → 开关/预览/导入各验一次 → 截图存证。
6. **清理**：测试卡/测试条目删干净，状态文件回到基线（linlang/yaoguang）。
7. **发版**：全绿才走 G3–G7；有红 → 修 → 重跑红项 + 相邻项。

## 已知基线（跑完对照）

- 状态文件 personas：`linlang`、`yaoguang`（ROLE.md 导入，market/source 均 null）。
- 市场条目：`icu-nurse` v0.1.0、`yaoguang` v0.1.0。
- 工作区行：写作 / NAS-Agent / 导演 / 小女仆·琳琅 / Re:0 女仆长·瑶光 / 陪伴型ai / 本地大模型 / 公共频道。
