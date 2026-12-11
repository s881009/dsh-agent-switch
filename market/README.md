# 模板市场（market/）

`dsh-agent-switch` 0.6 起的只读模板市场。每个 `market/*.json` 是一张可导入的人设卡，随插件一起发布——没有网络下载、没有托管、不用同步。

## 文件格式

```json
{
  "id": "icu-nurse",
  "marketId": "icu-nurse",
  "version": "0.1.0",
  "author": "作者名",
  "license": "MIT",
  "tag": "专业领域",
  "hint": "列表里显示的一句话介绍",
  "name": "卡片名",
  "description": "一句话简介（≤200 字）",
  "template": "minimal | expert | cosplay",
  "sections": {
    "<段 key>": { "on": true, "text": "正文" }
  }
}
```

- `sections` 的 key 必须是 `PERSONA_SECTIONS` 表里的（`brief` / `identity` / `role` / `tone` / `persona` / `speech` / `voice` / `lore` / `scene` / `knowledge` / `guardrail` / `bounds`），多余的段会被 `cleanPersona` 丢掉。
- 字数上限同 `PERSONA_SECTIONS` 的 `limit`；导入时按卡片的规则再核一遍。
- `template` 决定默认开哪几段。

## 加一张卡

1. 在 `market/` 里新建 `<id>.json`（id 用 `a-z0-9-._`）。
2. `node --check` 不了 JSON，用 `python3 -m json.tool market/<id>.json` 验证。
3. 重启 DSH（或重载插件）后在市场页签能看到；点「导入」变成人设卡。

## 规矩

- 市场**只读**：页签里只有列表、预览、导入，没有增删改。
- 导入 = 复制成一张普通卡（带 `market` 来源标记：marketId、version、文件名、导入时间），之后随便改。
- 同名卡导入会覆盖，页面会提示。
- 锁版本：市场文件里写死 `version`，改内容就升版本号；旧版本不会被悄悄换掉（文件在 git 里，历史可查）。

## 示例卡

三张，三类模板各一：

| 文件 | 模板 | 内容 |
| --- | --- | --- |
| `librarian.json` | 身份（minimal） | 最小身份卡：一句话定义他是谁 |
| `icu-nurse.json` | 专业领域（expert） | 心外 ICU 护理助手 |
| `yaoguang.json` | 角色扮演（cosplay） | Re:0 女仆长 |
