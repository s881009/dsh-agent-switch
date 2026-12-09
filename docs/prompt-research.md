# 调研：专家型 / 角色扮演型提示词怎么搭

> 2026-12-09。目的：给「极简 / 专家 / Cosplay」三个内置模板定段结构。
> 来源：SillyTavern Character Card V2 规范、角色扮演提示词实践文、Wharton「假装专家」实验（2025-12）与 EMNLP 2024 合取结论、本屋 6 份 ROLE.md 实样。

## 一、先分清两件事（决定了模板怎么切）

- **人设管风格，不管事实。** Wharton 的 GPQA/MMLU-Pro 实验、EMNLP 2024 的 2410 题都得出同一结论：加人设对事实题**没有显著提升**，人设越详细，MMLU 反而 71.6% → 66.3%。
- **人设稳定的收益在**：写作、语气、抽取视角（+0.65）、解释结构（+0.60）、角色扮演。
- 推论：人设卡**不该**塞方法论、工具纪律、安全条款——那些属于 ROLE.md / AGENTS.md（本屋就这么做的）。卡里塞这些，既没用又挤 token，还和 ROLE.md 打架。

## 二、角色扮演的标准件（SillyTavern V2，事实标准）

```ts
{ name, description, personality, scenario, first_mes, mes_example,
  creator_notes, system_prompt, post_history_instructions,
  alternate_greetings, character_book, tags, creator, character_version, extensions }
```

社区实践中被验证有用的几条：

| 件 | 作用 | 我们的处理 |
|---|---|---|
| description / personality | 身份 + 性格 | 拆成「身份+外形」「性格与关系」两段 |
| scenario | 开场处境 | 「场景」段（可选） |
| mes_example | **示例对话，锁语气最狠** | 「说话方式」段里允许写 2~3 句示例 |
| first_mes | 开场白 | **不自动发送**（会变成一条假用户消息），只存成「开场建议」 |
| character_book | 关键词触发设定集 | 暂不做，留给世界书/记忆插件 |
| creator_notes / tags | 只给 UI 看 | 不进提示词 |
| system_prompt / post_history_instructions | 覆盖系统提示 | **不做**——那会把工具说明一起吞掉 |

预算：社区共识 system prompt 控制在 **300 token 内**；本屋 ROLE.md 最大那份 9.5KB（≈3k token），那是「人格+家规」的合体，不该拿来当卡。

## 三、专家型模板的结构（研究给出的五件套）

| 组件 | 它干什么 | 例 |
|---|---|---|
| 角色 + 资历 | 把「专家」这个大簇收窄 | 「12 年 B2B SaaS 文案，做过 Stripe/Linear 的开发者工具定位」 |
| 履历/背景 | 补角色本身给不了的信号 | 「现在给早期创始团队做咨询」 |
| 表达风格 5~7 条 | 具体、成对张力、带否定 | 「先给结论再讲理由」「从不说『赋能』」 |
| 拒答边界 | 防有求必应 | 「不写没有数据的增长承诺」 |
| 知道什么/不擅长什么 | 防一本正经地编 | 「强项：定位；弱项：企业采购语言，遇到就说」 |

**唯一能对冲「专家语气导致准确率下降」的招**（研究里反复出现）：
> 不确定就说不确定；依赖具体数字/引用的断言，标出来让人核实，而不是自信断言。

## 四、三个内置模板

### 极简（minimal）——默认，省 token
- 段：`brief`（一句话：谁 + 干什么 + 称呼）必开；`tone`（口吻，可选）
- 预算：brief ≤ 80 字；整卡 ≤ 120 字
- 适合：日常干活、不想被角色带跑

### 专家（expert）
- 段：`role`（角色+资历）· `knowledge`（知道什么/不擅长什么）· `voice`（风格 5~7 条）· `guardrail`（不确定与核实，**默认开**）
- 预算：role 120 / knowledge 100 / voice 150 / guardrail 80；整卡 ≤ 450 字
- 适合：咨询、评审、写作指导

### Cosplay（cosplay）
- 段：`identity`（身份+外形）· `persona`（性格与关系）· `speech`（说话方式，含 2~3 句示例对话）· `scene`（开场处境，可关）· `bounds`（不越界的边界）
- 预算：identity 120 / persona 150 / speech 200 / scene 80 / bounds 80；整卡 ≤ 630 字
- 适合：角色扮演、亲友模拟

## 五、由调研反推的实现约束

1. 模板 = 段的清单 + 每段上限 + 默认开关；卡 = 填内容。段名不写死四个。
2. 卡里禁止放：工具纪律、下载铁律、安全条款 → 编辑页明示「这些归 ROLE.md」，不提供对应段。
3. 专家模板的 `guardrail` 默认开——这是研究里唯一能抵消精确度损失的机制，关掉等于自废一项。
4. Cosplay 的 `speech` 支持示例对话（few-shot 锁语气），但整卡仍受 800 字上限约束。
5. 导入（ROLE.md / SillyTavern V2 JSON）只做**映射 + 预览 + 用户确认**，丢不掉原文；`first_mes` 不自动发。
6. 每段都有独立开关 → 「极简」就是把其他段关掉，不需要两套代码。

## 六、待验证（按总闸门方法论）

- 计分板：同一张卡问 5 个问题 ×3 次，看「人称/口癖命中率」「是否越界讲工具纪律」；专家卡另测 10 道事实题，要求正确率**不低于**无卡基线。
- 可证伪假设：Cosplay 开 `speech`（含示例）比只开 `identity+persona` 的语气命中率高 ≥20%；专家卡开 `guardrail` 后编造率下降 ≥30%。
- 预测日志：模板上线后按此表打分，写进 `docs/template-scoreboard.md`。
