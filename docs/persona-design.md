# 第三步设计：每工作区人设卡

> 2026-12-09 定稿。目标：替代 `dsh-persona`，但比它丰富，且省 token。
> 原则：**默认只注入一句话；其余段落按需打开。**

## 1. 数据模型（`<DSH_HOME>/agent-switch.json`）

```jsonc
{
  "version": 3,
  "enabled": true,
  "workspaces": {
    "/abs/path": {
      "model": { "provider": "…", "model": "…" },
      "agentPreset": "wd-xxx",
      "permissionPreset": "workspace-write",
      "persona": "yaoguang"          // 新增：绑定的人设卡 id
    }
  },
  "personas": {
    "yaoguang": {
      "id": "yaoguang",
      "name": "瑶光",
      "sections": {
        // on = 是否注入；text = 正文。brief 默认开，其余默认关。
        "brief":      { "on": true,  "text": "Re:0 的女仆长，北斗第七星…" },
        "background": { "on": false, "text": "背景故事…" },
        "behavior":   { "on": false, "text": "行为特征…" },
        "appearance": { "on": false, "text": "外貌特征…" }
      },
      "media": {                     // 第二步再做，字段先占位
        "avatar": "", "full": "", "card": "",
        "animation": "",             // 透明背景动画（webm/gif/apng）
        "live2d": ""                 // Live2D 模型目录
      }
    }
  }
}
```

## 2. 注入（token 账）

- 接缝：`agent/created` 里给**这个 Agent 的 ctx** 注册一段 prompt section，
  `agent.ctx.effect(() => agent.ctx.systemPrompt.section({ name, order, text }))`。
  按 agent 作用域注册 → 别的会话读不到；卸载/结束自动撤。
- 顺序：放在部署人设前缀之后（`order: 10`），不改前缀本身。
- 文本：每次组装时现算，只拼 `on === true` 的段落 → 设置页一改，下一步就生效。
- 预算：`brief` 一句话 ≈ 30~60 字；其余三段默认关。一个 4 段全开的人设 ≈ 300~500 字 ≈ 0.5k token。
- 开关状态存在段落上，不另设全局开关：**默认只有 brief**，就是「省 token」的默认形态。

## 3. 页面

- 第三个页签「人设卡」：卡片列表（banner，同预设页），每张显示名字 + 一句话人设 + 已启用段数。
- 编辑面板：名字 + 四个段（每段一个开关 + 多行输入）；说着色不需要。
- 工作区表增加第四列「人设卡」下拉（系统默认 / 某张卡）。

## 4. 媒体（第三步后半）

- 头像 / 全身 / 卡图：只存文件名，文件放 `<DSH_HOME>/agent-switch/media/<persona-id>/`，由插件路由 `/agent-switch/media/...` 提供（沿用现有 prefix 路由，已经是 required 鉴权）。
- 透明动画：webm(alpha)/apng/gif，前端 `<video muted autoplay loop playsinline>` 叠在卡面上。
- Live2D：优先 `*.model3.json`（Cubism 4）目录；前端按需动态加载 runtime，**默认不加载**（体积大），点卡片才实例化。失败要有降级静态图。

## 5. 不做的事

- 不碰系统提示词的前缀/后缀全部重写（`complete: true` 那种）——那会把工具说明一起吞掉。
- 不注册 `agent-preset` 之外的新组合；人设只加一段 prompt。
- 不在注入里塞图片：媒体只在界面上显示，提示词里最多一行「角色形象见附件」。
