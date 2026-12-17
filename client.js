window.__ModuleLoader__.load({
  id: 'dsh-agent-switch',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    /** Settings API of the host half. */
    const API = '/agent-switch/api'
    const NS = 'agent-switch'

    /**
     * Whether the Live2D stage tab is offered. The pixi 8 / pixi-live2d-display
     * mismatch is fixed by seeding the model's renderer (see the model-load
     * effect); the tab shows once the stage draws on a real page.
     */
    const STAGE_ENABLED = true

    /** Set in apply(); the page reads the Host model catalog through it. */
    let clientCtx = null

    // Names and one-liners of the five shipped presets live in the preset
    // package's client locale rather than in the roster, so they are mirrored
    // here; every other preset publishes its own.
    const BUILTIN = {
      standard: {
        name: '标准模式',
        description: '处理代码、文件和资料，适合大多数任务。Agent 会按需使用检索、编辑和终端等工具。',
      },
      chat: {
        name: '聊天模式',
        description: '接近 DeepSeek 网页端的对话体验：按需联网搜索、阅读链接后作答。不读写文件，也不运行命令。',
      },
      ptc: {
        name: 'PTC 模式',
        description: '包含标准模式的所有能力，更适合批量调用工具，并对结果进行筛选、整理、去重、统计或汇总的任务。',
      },
      minimal: {
        name: '极简模式',
        description: 'Agent 使用终端和图片读取工具，并支持上下文压缩，适合测试和对比其基础表现。',
      },
      cordis: {
        name: '创造模式',
        description: '用对话定制 DSH：让 Agent 编写插件，添加新功能或界面，也能组合工具和提示词，创建自己的模式。',
      },
    }

    const zh = {
      nav: '智能体切换',
      title: '智能体切换',
      intro: '为每个工作区设置默认模型、Agent 预设与权限。工作区内新建的会话在首次回复前应用这些设置。',
      tabWorkspace: '工作区',
      tabPresets: '预设管理',
      tabPersona: '人设卡',
      tabMarket: '模板市场',
      tabStage: '舞台',
      stageTitle: 'Live2D 舞台',
      stageHint: '加载卡里的 Live2D 模型：走动或固定，几段动作随机循环。脚本从插件自己的 /stage 路由来，不走 CDN。',
      stageNoCards: '还没有带 Live2D 模型的卡。先在卡编辑器里传一个模型文件夹。',
      stageNoModel: '这张卡的模型文件夹里没有 .model3.json 入口。',
      stageWalk: '走动',
      stageLoadingScripts: '舞台脚本加载中…',
      stageLoadingModel: '模型加载中…',
      stageScale: '模型大小',
      stageRunning: '舞台上：走动 + 动作随机循环',
      stageRunningNoMotion: '舞台上：走动（模型没声明动作组，只有 Idle）',
      marketHint: '随插件发布的只读模板：看全文 → 导入成人设卡。改内容就升版本，旧版本留在 git 里。',
      marketImport: '导入',
      marketPreview: '预览',
      marketBack: '返回列表',
      marketEmpty: '市场目录是空的。',
      marketAuthor: '作者',
      marketVersion: '版本',
      marketLicense: '许可',
      marketImported: '已导入',
      marketOverwrite: '已覆盖同名卡',
      marketNote: '导入后是一张普通卡，随便改；来源会记在卡上。',
      marketSections: '段',
      marketScripts: '附带脚本',
      extTitle: '外部源导入',
      extHint: '粘贴角色卡 JSON（SillyTavern V2/V3）、SKILL.md，或选一张嵌了角色卡的 PNG。解析 → 预览 → 确认导入。',
      extPastePlaceholder: '粘贴角色卡 JSON 或 SKILL.md 正文…',
      extParse: '解析',
      extPickFile: '选文件',
      extPreviewTitle: '解析结果（映射成人设卡）',
      extDefaultOff: '默认关',
      extImport: '导入成人设卡',
      extImported: '外部源已导成人设卡',
      extKind_tavern: '角色卡',
      extKind_skill: '技能文档',
      srcDefaultTitle: '默认模板（插件自带）',
      srcDefaultHint: '三个内置模板，随插件发布——点一个，打开人设卡编辑器，模板已经选好。',
      fieldPersona: '人设卡',
      fieldAutoBind: '自动认人',
      autoBindHint: '开：新会话按工作区绑到对应 agent（dsh-auto-bind 的规则表）。约 +0~50 token/轮。',
      fieldTidy: '工作区整理',
      tidyHint: '开：新会话自动带上 workspace-tidy skill（tools/ 分层、归档、资产清单、AGENTS.md 指路）。约 +300 token/轮。',
      inheritPersona: '跟随系统默认人设',
      personaHint: '分段注入：只开需要的那几段，其余不占 token。默认只注入一句话。',
      personaNew: '新建人设卡',
      personaEdit: '编辑人设卡',
      personaEmpty: '还没有人设卡。',
      personaGroupEmpty: '这一类还没有卡。',
      mediaAvatar: '头像',
      mediaFull: '全身立绘',
      mediaCard: '角色卡图',
      mediaAnim: '透明动画',
      mediaLive2d: 'Live2D',
      live2dHint: '可选：模型文件夹（.model3.json 入口 + 贴图 + 动作/表情），折叠项',
      live2dUpload: '上传模型文件夹',
      live2dEmpty: '还没有模型。选一个 Live2D 模型文件夹上传。',
      live2dEntry: '入口',
      live2dFiles: '文件数',
      live2dNoEntry: '文件夹里没找到 .model3.json 入口',
      live2dUploaded: '模型已上传',
      live2dCleared: '模型已清除',
      live2dSaveFirst: '先保存卡片再传模型',
      mediaFiles: '个文件',
      mediaUpload: '换一张',
      mediaClear: '清除',
      mediaFailed: '图传不上去',
      mediaTooBig: '图超过 2 MB',
      layerNoSection: '这一层还没有段。',
      personaName: '名字',
      personaNamePlaceholder: '例如：瑶光 / 编译器老教授',
      personaDeleteTitle: '删除这张人设卡？',
      personaSourceRole: '来源 ROLE.md',
      personaSourceAgents: '来源 AGENTS.md',
      loreTitle: 'Lorebook（关键词触发注入）',
      loreHint: '条目带触发词：对话里出现任一词，就把它的设定注入系统提示。常驻条目每轮都注入。命中率 = 实测触发次数。',
      loreNew: '新条目',
      loreEmpty: '还没有条目。',
      loreConstant: '常驻注入',
      loreEnabled: '启用',
      loreDisabled: '已停用',
      loreHits: '命中',
      loreName: '名称',
      loreNamePlaceholder: '例如：主动脉夹层护理要点',
      loreKeys: '触发词',
      loreKeysPlaceholder: '逗号或顿号分隔，例如：夹层, 主动脉, Stanford',
      loreContent: '设定正文',
      loreContentPlaceholder: '命中时注入的设定正文（≤4000 字）',
      loreDeleteConfirm: '删掉这条 lorebook 条目？',
      layerTitle: '层级',
      layerL1: '身份',
      layerL2: '丰满',
      layerL3: '专精',
      layerAll: '全开',
      layerNone: '只留身份',
      layerHintL1: '他是谁、他的存在。最便宜，永远开。',
      layerHintL2: '性格、说话方式、背景故事——让角色像个人。',
      layerHintL3: '知道什么、怎么推理、何时说不确定——让他能干活。',
      layerMixed: '混着来：一层 + 二层 + 三层',
      personaNote: '边界、安全与下载规矩以 ROLE.md 为准，人设卡只负责风格。',
      importRole: '从角色库导入',
      importRoleHint: '只读 ROLE.md 的 id、名字和一句话介绍，正文不会整段搬进卡片。',
      importPick: '选一个角色',
      doImport: '导入',
      importAgents: '从 AGENTS.md 导入',
      importAgentsPlaceholder: '工作区 AGENTS.md 的完整路径',
      master: '启用智能体切换',
      masterOn: '已启用。新建会话将应用下列设置。',
      masterOff: '已停用。新建会话使用系统默认设置。',
      deployment: '系统默认模型',
      deploymentHint: '未单独设置的工作区，以及停用本功能后，新建会话使用的模型。',
      workspaces: '工作区',
      workspacesHint: '仅对尚未开始对话的会话生效。',
      columnWorkspace: '工作区',
      fieldModel: '模型',
      fieldPreset: 'Agent 预设',
      fieldPermission: '权限',
      inheritModel: '系统默认',
      inheritPreset: '系统默认预设',
      inheritPermission: '系统默认权限',
      refresh: '刷新列表',
      empty: '暂无工作区。请先在侧栏创建项目。',
      orphan: '该目录已不在工作区列表中',
      loading: '正在读取…',
      loadFailed: '无法读取设置',
      retry: '重试',
      stateFile: '配置文件',
      mine: '自定义预设',
      mineHint: '保存后可在所有会话的预设选择器中使用。',
      official: 'DSH 内置预设',
      officialHint: '随 DSH 提供，不可修改或删除。',
      others: '本机其它预设',
      othersHint: '本机声明的预设。编辑可改名称、说明与工具包，原有专属人设和配置保留；删除只从运行中的列表移除，源文件不动。',
      othersEmpty: '没有其它预设。',
      othersWhere: '在 cordis.patch.yml 里声明',
      mineEmpty: '暂无自定义预设。',
      create: '新建预设',
      edit: '编辑',
      remove: '删除',
      save: '保存',
      cancel: '取消',
      toolsUnit: '项工具',
      tagOfficial: '内置',
      tagMine: '自定义',
      tagOthers: '本机',
      presetDeleteHint: '这个预设由本机声明。删除后引用它的工作区会回到系统默认，删前会自动备份配置文件。',
      tagDefault: '当前默认',
      newTitle: '新建预设',
      editTitle: '编辑预设',
      formHint: '人设、工作区指令与时间上下文由系统固定提供。',
      formHintLocal: '这里只调整名称、说明与工具包；该预设原有的自定义人设/提示与未列出的专属插件保留，源文件不动。',
      name: '名称',
      namePlaceholder: '例如：轻量编码',
      description: '说明',
      descriptionPlaceholder: '将显示在预设选择器中',
      selectAll: '全选',
      clearAll: '清空',
      needName: '请填写名称',
      needTool: '请至少选择一个工具',
      saved: '已保存',
      deleted: '已删除',
      presetSaved: '预设已保存',
      broken: '不可用',
      saving: '正在保存…',
    }

    const en = {
      nav: 'Workspace defaults',
      title: 'Workspace defaults',
      intro: 'Default model, agent preset and permission per workspace. New sessions apply them before the first reply.',
      tabWorkspace: 'Workspaces',
      tabPresets: 'Presets',
      tabPersona: 'Persona',
      tabMarket: 'Market',
      tabStage: 'Stage',
      stageTitle: 'Live2D stage',
      stageHint: 'Load the Live2D model a card carries: walk it or pin it, loop a few motions at random. Scripts come from the plugin\'s own /stage route, not a CDN.',
      stageNoCards: 'No card with a Live2D model yet. Upload a model folder in the card editor first.',
      stageNoModel: 'The model folder of this card has no .model3.json entry.',
      stageWalk: 'Walk',
      stageLoadingScripts: 'Loading stage scripts…',
      stageLoadingModel: 'Loading model…',
      stageScale: 'Model size',
      stageRunning: 'On stage: walking + random motion loop',
      stageRunningNoMotion: 'On stage: walking (the model declares no motion groups, Idle only)',
      marketHint: 'Read-only templates shipped with the plugin: preview the full text, then import it as a persona card.',
      marketImport: 'Import',
      marketPreview: 'Preview',
      marketBack: 'Back to the list',
      marketEmpty: 'The market directory is empty.',
      marketAuthor: 'Author',
      marketVersion: 'Version',
      marketLicense: 'License',
      marketImported: 'Imported',
      marketOverwrite: 'Replaced the card of the same name',
      marketNote: 'An imported card is an ordinary card — edit it freely; its source is recorded on the card.',
      marketSections: 'sections',
      marketScripts: 'ships scripts',
      extTitle: 'External sources',
      extHint: 'Paste a character card JSON (SillyTavern V2/V3) or a SKILL.md, or pick a PNG with an embedded card. Parse → preview → confirm.',
      extPastePlaceholder: 'Paste a character card JSON or a SKILL.md…',
      extParse: 'Parse',
      extPickFile: 'Pick file',
      extPreviewTitle: 'Parsed result (mapped to a persona card)',
      extDefaultOff: 'off by default',
      extImport: 'Import as persona card',
      extImported: 'External source imported as a persona card',
      extKind_tavern: 'Character card',
      extKind_skill: 'Skill document',
      srcDefaultTitle: 'Default templates (shipped with the plugin)',
      srcDefaultHint: 'Three built-in templates ship with the plugin — pick one and the persona editor opens with it selected.',
      fieldPersona: 'Persona',
      fieldAutoBind: 'Auto-bind',
      autoBindHint: 'On: a new session binds to the agent its directory names (dsh-auto-bind rules). Roughly +0-50 tokens per turn.',
      fieldTidy: 'Workspace tidy',
      tidyHint: 'On: a new session carries the workspace-tidy skill (tools/ layering, archiving, asset inventory, AGENTS.md wayfinding). Roughly +300 tokens per turn.',
      inheritPersona: 'Follow the system default persona',
      personaHint: 'Sectioned injection: only enabled sections cost tokens.',
      personaNew: 'New persona',
      personaEdit: 'Edit persona',
      personaEmpty: 'No persona yet.',
      personaGroupEmpty: 'No card in this group yet.',
      mediaAvatar: 'Avatar',
      mediaFull: 'Full body',
      mediaCard: 'Card art',
      mediaAnim: 'Transparent motion',
      mediaLive2d: 'Live2D',
      live2dHint: 'Optional: a model folder (.model3.json entry + textures + motions/expressions), fold-out',
      live2dUpload: 'Upload model folder',
      live2dEmpty: 'No model yet. Pick a Live2D model folder to upload.',
      live2dEntry: 'Entry',
      live2dFiles: 'Files',
      live2dNoEntry: 'No .model3.json entry in the folder',
      live2dUploaded: 'Model uploaded',
      live2dCleared: 'Model cleared',
      live2dSaveFirst: 'Save the card first, then upload the model',
      mediaFiles: 'files',
      mediaUpload: 'Replace',
      mediaClear: 'Clear',
      mediaFailed: 'The image could not be uploaded',
      mediaTooBig: 'The image is over 2 MB',
      layerNoSection: 'No section in this layer yet.',
      personaName: 'Name',
      personaNamePlaceholder: 'e.g. Yaoguang / Compiler professor',
      personaDeleteTitle: 'Delete this persona?',
      personaSourceRole: 'from ROLE.md',
      personaSourceAgents: 'from AGENTS.md',
      loreTitle: 'Lorebook (keyword-triggered injection)',
      loreHint: 'An entry carries trigger keywords: when any appears in the conversation, its settings are injected into the system prompt. Constant entries inject every step. Hits = measured trigger count.',
      loreNew: 'New entry',
      loreEmpty: 'No entries yet.',
      loreConstant: 'Always inject',
      loreEnabled: 'Enabled',
      loreDisabled: 'Disabled',
      loreHits: 'Hits',
      loreName: 'Name',
      loreNamePlaceholder: 'e.g. Aortic dissection nursing points',
      loreKeys: 'Trigger keywords',
      loreKeysPlaceholder: 'Comma- or pause-separated, e.g. dissection, aorta, Stanford',
      loreContent: 'Settings body',
      loreContentPlaceholder: 'The settings text injected on a hit (≤4000 chars)',
      loreDeleteConfirm: 'Delete this lorebook entry?',
      layerTitle: 'Layers',
      layerL1: 'Identity',
      layerL2: 'Depth',
      layerL3: 'Expertise',
      layerAll: 'All on',
      layerNone: 'Identity only',
      layerHintL1: 'Who the character is. Cheapest, always on.',
      layerHintL2: 'Persona, speech, background — a person, not a profile.',
      layerHintL3: 'What it knows, how it reasons, when it hedges.',
      layerMixed: 'Mixed: identity + depth + expertise',
      personaNote: 'Boundaries and safety stay in ROLE.md; a persona only shapes style.',
      importRole: 'Import from the role library',
      importRoleHint: 'Reads id, name and one-liner from ROLE.md; the body is not copied.',
      importPick: 'Pick a role',
      doImport: 'Import',
      importAgents: 'Import from AGENTS.md',
      importAgentsPlaceholder: 'Full path to the workspace AGENTS.md',
      master: 'Enable workspace defaults',
      masterOn: 'Enabled. New sessions apply the settings below.',
      masterOff: 'Disabled. New sessions use the system defaults.',
      deployment: 'System default model',
      deploymentHint: 'Used by workspaces without their own model and while this feature is disabled.',
      workspaces: 'Workspaces',
      workspacesHint: 'Applies only to sessions that have not started a conversation.',
      columnWorkspace: 'Workspace',
      fieldModel: 'Model',
      fieldPreset: 'Agent preset',
      fieldPermission: 'Permission',
      inheritModel: 'System default',
      inheritPreset: 'System default preset',
      inheritPermission: 'System default permission',
      refresh: 'Refresh',
      empty: 'No workspace yet. Create a project in the sidebar first.',
      orphan: 'This directory is no longer a workspace',
      loading: 'Loading…',
      loadFailed: 'Settings could not be read',
      retry: 'Retry',
      stateFile: 'Config file',
      mine: 'Custom presets',
      mineHint: 'Available in every session preset picker once saved.',
      official: 'DSH built-in presets',
      officialHint: 'Provided by DSH; read-only.',
      others: 'Other presets on this machine',
      othersHint: 'Local presets. Editing changes the name, description and tool packs while keeping bespoke persona/settings; deleting only removes it from the live roster — source bundles stay.',
      othersEmpty: 'No other presets.',
      othersWhere: 'declared in cordis.patch.yml',
      mineEmpty: 'No custom preset yet.',
      create: 'New preset',
      edit: 'Edit',
      remove: 'Delete',
      save: 'Save',
      cancel: 'Cancel',
      toolsUnit: 'tools',
      tagOfficial: 'built-in',
      tagMine: 'custom',
      tagDefault: 'default',
      newTitle: 'New preset',
      editTitle: 'Edit preset',
      formHint: 'Persona, workspace instructions and time context are always included.',
      formHintLocal: 'Only the name, description and tool packs change; bespoke persona/prompt rows and unlisted plugins stay as declared. Source files are not modified.',
      name: 'Name',
      namePlaceholder: 'e.g. Light coding',
      description: 'Description',
      descriptionPlaceholder: 'Shown in the preset picker',
      selectAll: 'All',
      clearAll: 'None',
      needName: 'Name is required',
      needTool: 'Select at least one tool',
      saved: 'Saved',
      deleted: 'Deleted',
      presetSaved: 'Preset saved',
      broken: 'unavailable',
      saving: 'Saving…',
    }

    const dictionary = { zh, en }

    /** Icon marks taken from the app's own sprite, so fields read like host UI. */
    function Icon({ name, size = 14 }) {
      const common = { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, style: { flex: '0 0 auto' } }
      if (name === 'model') {
        return h('svg', common,
          h('ellipse', { cx: 7, cy: 4, rx: 5.5, ry: 2, stroke: 'currentColor', strokeWidth: 1.3 }),
          h('path', { d: 'M1.5 4V12C1.5 13.1 4 14 7 14H8.5M12.5 4V8M1.5 8C1.5 9.1 4 10 7 10H8.5', stroke: 'currentColor', strokeWidth: 1.3 }),
          h('path', { d: 'M12.9 10.1l1.1 2.2-1.1 2.2-1.1-2.2 1.1-2.2Z', stroke: 'currentColor', strokeWidth: 1.2 }),
        )
      }
      if (name === 'preset') {
        return h('svg', common,
          h('path', {
            d: 'M6.52 12.33c.78.27 1.64.32 2.5.09.56-.15 1.06-.4 1.49-.73.27.37.65.64 1.08.79a5.6 5.6 0 0 1-2.23 1.2 6.1 6.1 0 0 1-3.54-.22c.34-.3.58-.69.7-1.13ZM9.18 2.9a5.6 5.6 0 0 1 4.3 5.46c-.39-.22-.84-.33-1.3-.3a4.3 4.3 0 0 0-3.04-3.82c.12-.35.16-.74.09-1.13Zm-4.45.99.05.23c.1.33.26.62.48.87a4.3 4.3 0 0 0-1.45 4.42c.01.04.02.07.03.1-.46.1-.85.33-1.16.64a5.6 5.6 0 0 1 1.97-6.39l.02.12Z',
            fill: 'currentColor',
          }),
          h('circle', { cx: 7.99, cy: 3.68, r: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }),
          h('circle', { cx: 3.94, cy: 11.34, r: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }),
          h('circle', { cx: 12.09, cy: 11.34, r: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }),
        )
      }
      if (name === 'persona') {
        return h('svg', common,
          h('circle', { cx: 8, cy: 5.2, r: 2.6, stroke: 'currentColor', strokeWidth: 1.3 }),
          h('path', { d: 'M2.8 13.6c.5-2.6 2.6-4.2 5.2-4.2s4.7 1.6 5.2 4.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        )
      }
      return h('svg', common,
        h('path', {
          d: 'M6.6 2.15a2.9 2.9 0 0 1 2.8 0L14 4v3.12c0 4.49-3.44 6.48-6 7.46-2.56-.98-6-2.97-6-7.46V4l4.6-1.85Z',
          stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round',
        }),
        h('path', { d: 'M8 4.5V10', stroke: 'currentColor', strokeWidth: 1.3 }),
        h('path', { d: 'M8 11v1', stroke: 'currentColor', strokeWidth: 1.3 }),
      )
    }

    const CSS = `
.wd-page{display:flex;flex-direction:column;gap:16px;width:100%;max-width:900px;box-sizing:border-box;padding:14px 18px 28px;
  color:var(--dsw-alias-label-primary,inherit);font-family:var(--dsw-font-family,inherit);
  overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;
  max-height:100%;min-height:0}
.wd-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;min-width:0}
.wd-head > div{min-width:0}
.wd-title{margin:0;font-size:20px;font-weight:650;letter-spacing:.01em}
.wd-sub{margin-top:6px;max-width:100%;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95));
  font-size:12.5px;line-height:1.65}
.wd-note{font-size:12px;color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.8));white-space:nowrap;padding-top:4px}
.wd-tabs{display:inline-flex;gap:2px;padding:3px;border-radius:10px;align-self:flex-start;
  background:rgba(128,128,128,.10)}
.wd-tab{border:0;background:transparent;padding:6px 14px;border-radius:8px;font:inherit;font-size:13px;
  color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95));cursor:pointer;transition:background .14s ease,color .14s ease}
.wd-tab[aria-selected="true"]{background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,inherit);
  font-weight:550;box-shadow:0 1px 2px rgba(0,0,0,.14),0 0 0 1px rgba(128,128,128,.12)}
.wd-card{border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));border-radius:14px;
  background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.03));padding:16px 18px;display:flex;flex-direction:column;gap:12px}
.wd-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.wd-card-title{font-size:14px;font-weight:600}
.wd-card-hint{margin-top:3px;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95));font-size:12.5px;line-height:1.6}
.wd-switch{display:inline-flex;align-items:center;gap:9px;padding:3px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));
  border-radius:999px;background:rgba(128,128,128,.08);cursor:pointer}
.wd-switch i{width:34px;height:20px;border-radius:999px;background:rgba(128,128,128,.35);display:inline-flex;align-items:center;
  justify-content:flex-start;transition:background .16s ease}
.wd-switch[aria-checked="true"] i{background:var(--dsw-alias-brand-primary,#3b82f6);justify-content:flex-end}
.wd-switch i b{width:16px;height:16px;border-radius:999px;background:#fff;margin:2px}
.wd-switch span{font-size:12.5px;padding-right:9px;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-toggle{display:inline-flex;align-items:center;gap:7px;cursor:pointer;font-size:12.5px;
  color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-toggle input{accent-color:var(--dsw-alias-brand-primary,#3b82f6);cursor:pointer}
.wd-table{display:flex;flex-direction:column;min-width:0}
.wd-colhead,.wd-row{display:grid;grid-template-columns:minmax(130px,.9fr) minmax(126px,.88fr) minmax(126px,.88fr) minmax(116px,.8fr) minmax(126px,.88fr) minmax(84px,.6fr) minmax(84px,.6fr);
  gap:12px;align-items:center;min-width:0}
.wd-colhead{padding:0 0 8px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16))}
.wd-colhead span{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;
  color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85))}
.wd-row{padding:11px 0;min-width:0}
.wd-row + .wd-row{border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}
.wd-id{display:flex;flex-direction:column;gap:2px;min-width:0}
.wd-name{font-size:13.5px;font-weight:550;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wd-path{font-family:var(--dsw-font-mono,ui-monospace,Menlo,monospace);font-size:11px;
  color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.8));word-break:break-all}
.wd-cell{display:flex;flex-direction:column;gap:4px;min-width:0}
.wd-field-label{display:none;align-items:center;gap:5px;font-size:11.5px;
  color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85))}
.wd-select{appearance:auto;width:100%;min-height:32px;padding:4px 8px;border-radius:8px;font:inherit;font-size:12.5px;
  border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.26));
  background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,inherit);cursor:pointer}
.wd-select:hover{border-color:rgba(128,128,128,.42)}
.wd-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#3b82f6);outline-offset:1px}
.wd-input{width:100%;min-height:34px;padding:6px 10px;border-radius:9px;font:inherit;font-size:13px;
  border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.26));
  background:var(--dsw-alias-bg-layer-1,#fff);color:inherit}
.wd-input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#3b82f6);outline-offset:1px}
.wd-textarea{width:100%;min-height:62px;padding:7px 10px;border-radius:9px;font:inherit;font-size:12.5px;line-height:1.6;
  resize:vertical;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.26));
  background:var(--dsw-alias-bg-layer-1,#fff);color:inherit}
.wd-textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#3b82f6);outline-offset:1px}
.wd-layers{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 0;
  border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}
.wd-layers-title{font-size:11.5px;font-weight:600;margin-right:2px;
  color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85))}
.wd-section{display:flex;flex-direction:column;gap:6px;padding:10px 0;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}
.wd-section:first-of-type{border-top:0;padding-top:0}
.wd-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.wd-section-name{font-size:12.5px;font-weight:600}
.wd-meter{font-size:11.5px;color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85))}
.wd-meter.over{color:#e5484d}
.wd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(252px,1fr));gap:10px}
.wd-tree-head{display:flex;align-items:center;gap:9px;width:100%;text-align:left;border:0;background:transparent;
  padding:2px 0;font:inherit;color:inherit;cursor:pointer}
.wd-tree-caret{display:inline-flex;width:14px;height:14px;align-items:center;justify-content:center;
  color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85));transition:transform .14s ease}
.wd-tree-caret svg{width:12px;height:12px}
.wd-tree-name{font-size:13.5px;font-weight:600}
.wd-tree-count{font-size:10.5px;line-height:1;padding:3px 6px;border-radius:6px;
  background:rgba(128,128,128,.13);color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-tree-hint{font-size:11.5px;color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85));
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.wd-tree-body{margin-top:8px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}
.wd-media{display:flex;gap:12px;flex-wrap:wrap;padding:10px 0;
  border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}
.wd-media-slot{display:flex;flex-direction:column;gap:6px}
.wd-media-preview{width:84px;height:84px;border-radius:10px;overflow:hidden;display:flex;
  align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.08));
  border:1px dashed var(--dsw-alias-border-l2,rgba(128,128,128,.28))}
.wd-media-preview img{width:100%;height:100%;object-fit:cover}
.wd-media-folder{font-size:11px;text-align:center;padding:4px;word-break:break-all;
  color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-media-empty{font-size:11px;color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85));text-align:center;padding:4px}
.wd-media-actions{display:flex;gap:6px}
.wd-avatar{width:22px;height:22px;border-radius:999px;object-fit:cover;flex:0 0 auto}
.wd-tree-group{display:flex;flex-direction:column;gap:2px;padding:10px 0;
  border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}
.wd-tree-group:first-of-type{border-top:0;padding-top:0}
.wd-banner{position:relative;display:flex;flex-direction:column;gap:6px;padding:13px 15px;border-radius:12px;
  border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));
  background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.03));transition:border-color .14s ease,box-shadow .14s ease;min-width:0}
.wd-banner:hover{border-color:rgba(128,128,128,.4);box-shadow:0 2px 10px rgba(0,0,0,.05)}
.wd-banner-head{display:flex;align-items:center;gap:7px;min-width:0}
.wd-banner-name{font-size:13.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wd-banner-desc{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95));
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;min-height:38px}
.wd-banner-foot{display:flex;align-items:center;gap:6px;margin-top:2px;flex-wrap:wrap}
.wd-market-card{display:flex;flex-direction:column;gap:10px;padding:14px 16px;border-radius:12px;
  border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.05))}
.wd-market-head{display:flex;align-items:flex-start;gap:12px}
.wd-market-avatar{width:56px;height:56px;border-radius:12px;object-fit:cover;flex:0 0 auto}
.wd-market-avatar-empty{display:flex;align-items:center;justify-content:center;
  background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.12));color:var(--dsw-alias-label-secondary,rgba(128,128,128,.9))}
.wd-market-name{font-size:15px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wd-market-desc{font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95));
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.wd-market-foot{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.wd-tag{font-size:10.5px;line-height:1;padding:3px 6px;border-radius:6px;
  background:rgba(128,128,128,.13);color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-tag.on{background:var(--dsw-alias-brand-primary,#3b82f6);color:#fff}
.wd-tag.warn{background:rgba(229,72,77,.14);color:#e5484d}
.wd-btn{border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.26));background:transparent;color:inherit;
  padding:5px 11px;border-radius:8px;font:inherit;font-size:12px;cursor:pointer;transition:background .14s ease;white-space:nowrap}
.wd-btn:hover{background:rgba(128,128,128,.1)}
.wd-btn.primary{border-color:var(--dsw-alias-brand-primary,#3b82f6);background:var(--dsw-alias-brand-primary,#3b82f6);color:#fff}
.wd-btn.primary:hover{filter:brightness(1.06)}
.wd-btn.danger:hover{background:rgba(229,72,77,.12);border-color:rgba(229,72,77,.5);color:#e5484d}
.wd-btn:disabled{opacity:.5;cursor:not-allowed}
.wd-btn.sm{padding:4px 9px;font-size:11.5px}
.wd-form{display:flex;flex-direction:column;gap:12px}
.wd-form-row{display:flex;gap:12px;flex-wrap:wrap}
.wd-form-row > *{flex:1 1 240px;min-width:0}
.wd-tools{display:flex;flex-direction:column;gap:10px}
.wd-tool-group{display:flex;flex-direction:column;gap:5px}
.wd-tool-group-head{display:flex;align-items:center;gap:8px}
.wd-tool-list{display:flex;flex-wrap:wrap;gap:6px 14px}
.wd-check{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;
  color:var(--dsw-alias-label-primary,inherit);padding:2px 0}
.wd-check input{accent-color:var(--dsw-alias-brand-primary,#3b82f6);cursor:pointer}
.wd-checks-all{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;font-weight:550}
.wd-empty{font-size:12.5px;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-foot{font-size:11.5px;color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.8));margin-top:2px;word-break:break-all}
.wd-ws-split{display:grid;grid-template-columns:minmax(190px,.85fr) minmax(320px,1.6fr);gap:16px;min-width:0;align-items:start}
.wd-ws-list{display:flex;flex-direction:column;gap:3px;max-height:430px;overflow-y:auto;padding-right:4px;min-width:0}
.wd-ws-item{display:flex;flex-direction:column;gap:1px;text-align:left;border:1px solid transparent;background:transparent;
  border-radius:9px;padding:8px 10px;cursor:pointer;font:inherit;min-width:0;color:inherit}
.wd-ws-item:hover{background:rgba(128,128,128,.09)}
.wd-ws-item.on{background:rgba(128,128,128,.14);border-color:var(--dsw-alias-border-l2,rgba(128,128,128,.28))}
.wd-ws-item.on .wd-name{font-weight:600}
.wd-ws-detail{border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));padding-left:16px;
  display:flex;flex-direction:column;gap:14px;min-width:0}
.wd-ws-detail-head{display:flex;flex-direction:column;gap:2px;min-width:0}
.wd-ws-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px 16px}
.wd-ws-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.wd-detail-label{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;
  color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85))}
.wd-modal-mask{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.34);display:flex;align-items:flex-start;
  justify-content:center;padding:5vh 16px;overflow-y:auto;box-sizing:border-box}
.wd-modal{width:100%;max-width:720px;box-shadow:0 24px 60px rgba(0,0,0,.32);background:var(--dsw-alias-bg-layer-1,#fff)}
.wd-collapse-head{display:flex;align-items:center;gap:9px;width:100%;border:0;background:transparent;padding:0;
  font:inherit;color:inherit;cursor:pointer;text-align:left}
.wd-collapse-body{padding-top:12px;display:flex;flex-direction:column;gap:12px}
.wd-scale{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;
  color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-scale input[type="range"]{width:110px;accent-color:var(--dsw-alias-brand-primary,#3b82f6);cursor:pointer}
@media (max-width:760px){
  .wd-ws-split{grid-template-columns:1fr}
  .wd-ws-list{max-height:190px}
  .wd-ws-detail{border-left:0;padding-left:0;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));padding-top:14px}
  .wd-ws-fields{grid-template-columns:1fr}
  .wd-page{max-width:100%;padding:12px 12px 24px}
  .wd-head{flex-direction:column;gap:6px}
  .wd-tabs{width:100%}
  .wd-tab{flex:1 1 auto;text-align:center}
  .wd-colhead{display:none}
  .wd-row{grid-template-columns:1fr;gap:9px;padding:14px 0}
  .wd-row + .wd-row{border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16))}
  .wd-field-label{display:inline-flex}
  .wd-id{margin-bottom:2px}
  .wd-grid{grid-template-columns:1fr}
  .wd-banner-desc{-webkit-line-clamp:2;min-height:0}
  .wd-card{padding:14px}
}
`

    /** Where one card's media is served from. */
    const MEDIA_BASE = '/agent-switch/media'

    /** One upload slot: a preview, a replace button and a clear button. */
    function MediaSlot({ slot, personaId, persona, t, busy, setNote, onUploaded }) {
      const [uploading, setUploading] = useState(false)
      const file = persona?.media?.[slot] ?? null
      const src = file === null ? null : `${MEDIA_BASE}/${personaId}/${slot}/${file}`
      const label = t(`media${slot[0].toUpperCase()}${slot.slice(1)}`)
      const read = (input) => {
        const picked = input.files?.[0]
        if (picked === undefined) return
        if (picked.size > 2 * 1024 * 1024) {
          setNote(t('mediaTooBig'))
          return
        }
        const reader = new FileReader()
        reader.onload = () => {
          setUploading(true)
          fetch(`${MEDIA_BASE}/${personaId}/${slot}/${file ?? 'upload'}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ dataUrl: reader.result }),
          })
            .then((response) => response.json())
            .then((payload) => {
              setUploading(false)
              if (payload.ok === true && typeof payload.file === 'string') onUploaded(payload.file)
              else setNote(payload.error ?? t('mediaFailed'))
            })
            .catch(() => {
              setUploading(false)
              setNote(t('mediaFailed'))
            })
        }
        reader.readAsDataURL(picked)
      }
      return h('div', { className: 'wd-media-slot' },
        h('div', { className: 'wd-media-preview' },
          src === null
            ? h('span', { className: 'wd-media-empty' }, label)
            : slot === 'live2d'
              ? h('span', { className: 'wd-media-folder' }, file === null ? label : `${file} · ${t('mediaFiles')}`)
              : slot === 'anim'
              ? h('video', {
                  src,
                  muted: true,
                  autoPlay: true,
                  loop: true,
                  playsInline: true,
                  style: { width: '100%', height: '100%', objectFit: 'cover' },
                })
              : h('img', { src, alt: label, loading: 'lazy' }),
        ),
        h('div', { className: 'wd-media-actions' },
          h('label', { className: 'wd-btn sm' },
            uploading ? '…' : t('mediaUpload'),
            h('input', {
              type: 'file',
              accept: slot === 'anim'
                ? 'image/webp,image/gif,image/apng,video/webm,image/png'
                : 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml',
              style: { display: 'none' },
              disabled: busy || uploading,
              onChange: (event) => { read(event.currentTarget); event.currentTarget.value = '' },
            }),
          ),
          file === null ? null : h('button', {
            type: 'button',
            className: 'wd-btn sm',
            disabled: busy,
            onClick: () => onUploaded(null),
          }, t('mediaClear')),
        ),
      )
    }

    /**
     * The Live2D fold-out: an optional model folder the card carries.
     *
     * Collapsed by default so the five image slots stay the first thing; a
     * card with a model shows the folder and its entry file, an empty card
     * shows the upload button. Uploading picks a whole directory (the model
     * folder), the host stores it under the card's media directory, and the
     * list comes back from `list-live2d` so the stage can bind motions later.
     */
    function Live2dSlot({ personaId, persona, t, busy, setNote, onUploaded }) {
      const [open, setOpen] = useState(false)
      const [listing, setListing] = useState(null)
      const [uploading, setUploading] = useState(false)
      const folder = persona?.media?.live2d ?? null
      const label = t('mediaLive2d')
      const load = async () => {
        if (personaId === '' || personaId === undefined) return
        setListing('loading')
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'list-live2d', id: personaId }),
          })
          const payload = await response.json().catch(() => ({}))
          setListing(payload.ok === true ? payload : { ok: false, error: payload.error ?? 'failed' })
        } catch (failure) {
          setListing({ ok: false, error: String(failure?.message ?? failure) })
        }
      }
      // A directory upload: every picked file carries its relative path.
      const readDirectory = (input) => {
        const picked = Array.from(input.files ?? [])
        if (picked.length === 0) return
        if (personaId === '' || personaId === undefined) {
          setNote(t('live2dSaveFirst'))
          return
        }
        setUploading(true)
        let pending = picked.length
        const files = []
        const finish = () => {
          pending -= 1
          if (pending > 0) return
          fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'save-live2d', id: personaId, files }),
          })
            .then((response) => response.json())
            .then((payload) => {
              setUploading(false)
              if (payload.ok === true) {
                // The host returns the new folder name plus the fresh snapshot:
                // use both, not the stale listing this fold-out loaded before
                // the upload (it had no folder yet, so the draft stayed null
                // and the stage saw no card until a full reload).
                onUploaded(payload.folder ?? null, payload)
                setNote(t('live2dUploaded'))
                void load()
              } else setNote(payload.error ?? t('mediaFailed'))
            })
            .catch(() => {
              setUploading(false)
              setNote(t('mediaFailed'))
            })
        }
        for (const file of picked) {
          const reader = new FileReader()
          reader.onload = () => {
            files.push({ path: file.webkitRelativePath || file.name, dataUrl: reader.result })
            finish()
          }
          reader.onerror = finish
          reader.readAsDataURL(file)
        }
      }
      const clearModel = async () => {
        setUploading(true)
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'clear-live2d', id: personaId }),
          })
          const payload = await response.json().catch(() => ({}))
          if (payload.ok === true) {
            onUploaded(null, payload)
            setNote(t('live2dCleared'))
            void load()
          } else setNote(payload.error ?? t('mediaFailed'))
        } catch {
          setNote(t('mediaFailed'))
        } finally {
          setUploading(false)
        }
      }
      return h('div', { className: 'wd-media-slot' },
        h('button', {
          type: 'button',
          className: 'wd-tree-head',
          'aria-expanded': open ? 'true' : 'false',
          onClick: () => {
            const next = !open
            setOpen(next)
            if (next && listing === null) void load()
          },
        },
        h('span', { className: 'wd-tree-caret', style: { transform: open ? 'rotate(90deg)' : 'none' } },
          h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true },
            h('path', { d: 'M6 3.5 10.5 8 6 12.5' })),
        ),
        h('span', { className: 'wd-tree-name' }, label),
        h('span', { className: 'wd-tree-count' }, folder === null ? '—' : `1`),
        h('span', { className: 'wd-tree-hint' }, t('live2dHint')),
        ),
        open
          ? h('div', { className: 'wd-tree-body' },
              h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
                h('label', { className: 'wd-btn sm' },
                  uploading ? '…' : t('live2dUpload'),
                  h('input', {
                    type: 'file',
                    webkitdirectory: '',
                    directory: '',
                    multiple: true,
                    style: { display: 'none' },
                    disabled: busy || uploading,
                    onChange: (event) => { readDirectory(event.currentTarget); event.currentTarget.value = '' },
                  }),
                ),
                folder === null ? null : h('button', {
                  type: 'button',
                  className: 'wd-btn sm',
                  disabled: busy || uploading,
                  onClick: () => void clearModel(),
                }, t('mediaClear')),
              ),
              folder === null
                ? h('div', { className: 'wd-empty' }, t('live2dEmpty'))
                : h('div', { style: { marginTop: '6px' } },
                    h('div', { className: 'wd-foot' }, `${folder}`),
                    listing === null || listing === 'loading'
                      ? h('div', { className: 'wd-empty' }, t('loading'))
                      : listing.ok === true
                        ? h('div', { style: { marginTop: '4px' } },
                            listing.entryFile === null
                              ? h('div', { className: 'wd-foot' }, t('live2dNoEntry'))
                              : h('div', { className: 'wd-foot' }, `${t('live2dEntry')}: ${listing.entryFile}`),
                            Array.isArray(listing.files) && listing.files.length > 0
                              ? h('div', { className: 'wd-foot' }, `${t('live2dFiles')}: ${listing.files.length}`)
                              : null,
                          )
                        : h('div', { className: 'wd-foot', style: { color: '#e5484d' } }, listing.error ?? 'failed'),
              ),
            )
          : null,
      )
    }

    /** Rough per-turn cost of a text: UTF-8 bytes over ~3.2 bytes per token. */
    const bytesOf = (value) => {
      const text = typeof value === 'string' ? value : ''
      if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length
      return text.length * 3
    }
    const tokensOf = (value) => Math.round(bytesOf(value) / 3.2)

    /** Concatenation of the card's always-on sections: what actually ships each turn. */
    const alwaysTextOf = (persona, template) => template.sections
      .filter((spec) => persona.sections?.[spec.key]?.on === true)
      .map((spec) => persona.sections?.[spec.key]?.text ?? '')
      .join('')

    const packOf = (data) => (Array.isArray(data?.presetCatalog) ? data.presetCatalog : [])
    const allToolKeys = (data) => packOf(data).flatMap((group) => group.items.map((item) => item.key))

    /** The page controller. */
    function WorkspaceDefaultsPage() {
      const t = useCallback((key) => zh[key] ?? key, [])
      const [status, setStatus] = useState('loading')
      const [data, setData] = useState(null)
      const [error, setError] = useState('')
      const [catalog, setCatalog] = useState(null)
      const [busy, setBusy] = useState(false)
      const [note, setNote] = useState('')
      const [tab, setTab] = useState('workspace')
      /** The workspace picked in the settings list; '' follows the first row. */
      const [activeWorkspace, setActiveWorkspace] = useState('')
      /** `null` = editor closed; otherwise the draft being edited/created. */
      const [draft, setDraft] = useState(null)
      /** The persona card editor's draft. */
      const [personaDraft, setPersonaDraft] = useState(null)
      /** The lorebook entry editor's draft. */
      const [loreDraft, setLoreDraft] = useState(null)
      /** Which template groups are expanded; the first is open by default. */
      const [personaOpen, setPersonaOpen] = useState({})
      /** The draft the layer buttons read: one object every handler sees current. */
      const personaDraftRef = useRef(null)
      /** Market tab state: the entry being previewed, and the list snapshot. */
      const [marketPreview, setMarketPreview] = useState(null)
      const [marketList, setMarketList] = useState(null)
      /** External-source import state: pasted text, the parsed draft, and the last error. */
      const [externalText, setExternalText] = useState('')
      const [externalDraft, setExternalDraft] = useState(null)
      const [externalError, setExternalError] = useState('')
      /** The kind the last parse used; the import sends the same kind back. */
      const [externalKind, setExternalKind] = useState('tavern-json')
      /** Stage tab state: the picked card, boot status, the loop's walk flag. */
      const [stagePicked, setStagePicked] = useState('')
      const [stageStatus, setStageStatus] = useState('idle')
      const [stageError, setStageError] = useState('')
      const [stageWalking, setStageWalking] = useState(true)
      /** Live2D display scale; the model's own unit size varies per folder. */
      const [stageScale, setStageScale] = useState(0.1)
      // Bumped when the pixi app is ready: the model effect watches this
      // counter instead of the status state, so the boot's own status flips
      // never re-run (and cancel) the model load.
      const [stageBootCount, setStageBootCount] = useState(0)
      // The model effect reads the status through a ref: listing it as a
      // dependency would re-run the effect when the boot itself flips the
      // status to loading-model, cancelling the in-flight model load.
      const stageStatusRef = useRef('idle')
      const stageCanvasRef = useRef(null)
      const stageRef = useRef(null)

      const load = useCallback(async () => {
        setStatus('loading')
        setError('')
        try {
          const response = await fetch(API, { headers: { accept: 'application/json' } })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload.ok === false) throw new Error(payload.error || `HTTP ${response.status}`)
          setData(payload)
          setStatus('ready')
        } catch (failure) {
          setError(String(failure?.message ?? failure))
          setStatus('failed')
        }
      }, [])

      useEffect(() => {
        void load()
      }, [load])

      // ── template market hooks ─────────────────────────────────────────────
      // Both hooks must live above the `loading`/`failed` early returns further
      // down: a hook that appears after them changes the hook count between
      // renders, which React rejects (error #310).
      const loadMarket = useCallback(async () => {
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'list-market' }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload.ok === false) throw new Error(payload.error || `HTTP ${response.status}`)
          setMarketList(Array.isArray(payload.market) ? payload.market : [])
        } catch (failure) {
          setNote(String(failure?.message ?? failure))
          setMarketList([])
        }
      }, [])

      // The market lives inside the persona tab now, so it is preloaded once
      // the page opens; the group's count is otherwise unknown until expanded.
      useEffect(() => {
        if (marketList === null) void loadMarket()
      }, [marketList, loadMarket])

      // Opening the stage refreshes the card list so a model just uploaded in
      // the editor (or another tab) is visible without reloading the browser.
      useEffect(() => {
        if (tab === 'stage') void load()
      }, [tab, load])

      /** Parse one external source through the host and keep the draft. */
      const parseExternal = useCallback(async (kind, payload) => {
        setExternalError('')
        setExternalKind(kind)
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'parse-external', kind, payload }),
          })
          const result = await response.json().catch(() => ({}))
          if (!response.ok || result.ok === false) throw new Error(result.error || `HTTP ${response.status}`)
          setExternalDraft(result.draft)
        } catch (failure) {
          setExternalDraft(null)
          setExternalError(String(failure?.message ?? failure))
        }
      }, [])

      // ── stage effects ───────────────────────────────────────────────────
      // The stage's hooks live here, above the loading/failed early returns:
      // a hook that appears after them changes the hook count between renders
      // (React #310). The stageTab body below only reads these. `personas` is
      // derived further down, so the stage reads the list straight from `data`.
      // useMemo keeps the array identity stable across renders: the model
      // effect lists it as a dependency, and a fresh array every render would
      // re-run the effect (and cancel the in-flight model load) on every
      // unrelated state change.
      const stageCards = useMemo(
        () => (Array.isArray(data?.personas) ? data.personas : [])
          .filter((persona) => persona.media?.live2d !== null && persona.media?.live2d !== undefined),
        [data],
      )

      // Default the stage to the first card that carries a model, and drop a
      // pick whose card no longer carries one.
      useEffect(() => {
        if (stageCards.length === 0) {
          if (stagePicked !== '') setStagePicked('')
          return
        }
        if (!stageCards.some((card) => card.id === stagePicked)) setStagePicked(stageCards[0].id)
      }, [stageCards, stagePicked])

      useEffect(() => {
        if (tab !== 'stage') return undefined
        let cancelled = false
        const loadScript = (src) => new Promise((resolve, reject) => {
          const existing = document.querySelector(`script[src="${src}"]`)
          if (existing !== null) { resolve(); return }
          const script = document.createElement('script')
          script.src = src
          script.onload = () => resolve()
          script.onerror = () => reject(new Error(`failed to load ${src}`))
          document.head.appendChild(script)
        })
        const boot = async () => {
          stageStatusRef.current = 'loading'
          setStageStatus('loading')
          setStageError('')
          try {
            // Load order matters: the Cubism cores first (the display plugin
            // reads window.Live2D and window.Live2DCubismCore at load time),
            // then pixi, then the display plugin itself. The display bundle
            // reads process.env.NODE_ENV, which the browser does not have, so
            // a one-field shim stands in for it.
            if (typeof window.process === 'undefined') window.process = { env: { NODE_ENV: 'production' } }
            await loadScript('/agent-switch/stage/live2dcubismcore.min.js')
            await loadScript('/agent-switch/stage/live2d.min.js')
            await loadScript('/agent-switch/stage/pixi.min.js')
            await loadScript('/agent-switch/stage/pixi-live2d-display.min.js')
            if (cancelled) return
            const PIXI = window.PIXI
            const live2d = PIXI.live2d ?? window.PIXI?.live2d
            if (live2d === undefined || typeof live2d.Live2DModel === 'undefined') {
              throw new Error('pixi-live2d-display did not register')
            }
            const canvas = stageCanvasRef.current
            if (canvas === null) return
            // pixi 8 builds the renderer asynchronously: construct, then init.
            const app = new PIXI.Application()
            await app.init({ view: canvas, width: 640, height: 400, backgroundAlpha: 0, antialias: true })
            stageRef.current = { app, PIXI, live2d, model: null, motions: [] }
            stageStatusRef.current = 'ready'
            setStageStatus('ready')
            setStageBootCount((count) => count + 1)
          } catch (failure) {
            if (!cancelled) {
              setStageError(String(failure?.message ?? failure))
              setStageStatus('failed')
            }
          }
        }
        void boot()
        return () => { cancelled = true }
      }, [tab])

      // Load the picked card's model and start the loop.
      useEffect(() => {
        if (stageStatusRef.current !== 'ready' || stageRef.current === null) return
        const stage = stageRef.current
        const card = stageCards.find((persona) => persona.id === stagePicked)
        if (card === undefined || card.media?.live2d === null || card.media?.live2d === undefined) return
        let cancelled = false
        const boot = async () => {
          // The foot reads stageStatusRef, so the boot does not flip the
          // status state here (that would re-run effects watching it).
          try {
            const listing = await fetch(API, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'list-live2d', id: card.id }),
            }).then((response) => response.json())
            if (cancelled) return
            if (listing.ok !== true || listing.model === null) {
              setStageError(t('stageNoModel'))
              setStageStatus('ready')
              return
            }
            const entry = listing.entryFile
            // The media route resolves a directory slot as
            // /media/<card>/live2d/<path-inside-the-folder>: the route joins
            // the card's stored folder name itself, so the URL carries only
            // the path inside it.
            const url = `/agent-switch/media/${card.id}/live2d/${entry}`
            const model = await stage.live2d.Live2DModel.from(url)
            if (cancelled) return
            if (stage.model !== null) stage.app.stage.removeChild(stage.model)
            // pixi 8 calls a container's onRender callback with no argument,
            // while the vendored pixi-live2d-display (1.4.0, built for pixi 6)
            // expects the renderer there and stores it via setRenderer(). With
            // no argument its isWebGLRenderer() throws on the first frame.
            // Seed the renderer so the model never asks for it: _onRenderCallback
            // reads `this.renderer || this.setRenderer(t)`, and a seeded renderer
            // with a live `gl` passes its isWebGLRenderer() check.
            model.renderer = stage.app.renderer
            stage.model = model
            model.anchor.set(0.5, 0.5)
            model.scale.set(0.1)
            model.x = 320
            model.y = 220
            stage.app.stage.addChild(model)
            stage.motions = []
            // Motion groups live under FileReferences.Motions (a map of
            // group name → file list), not under the parameter Groups table.
            const motions = listing.model?.FileReferences?.Motions
            if (motions !== null && typeof motions === 'object') {
              for (const name of Object.keys(motions)) stage.motions.push(name)
            }
            stageStatusRef.current = 'model'
            setStageStatus('model')
            setStageBootCount((count) => count + 1)
          } catch (failure) {
            if (!cancelled) {
              setStageError(String(failure?.message ?? failure))
              setStageStatus('ready')
            }
          }
        }
        void boot()
        return () => { cancelled = true }
      }, [stagePicked, stageCards, stageBootCount])

      // Display scale is a view preference, not a model property: apply it
      // whenever the slider moves, without reloading the model.
      useEffect(() => {
        const stage = stageRef.current
        if (stage === null || stage.model === null || stage.model === undefined) return
        stage.model.scale.set(stageScale)
      }, [stageScale, stageBootCount])

      // The loop: walk or pin, and play a random motion when the model has one.
      useEffect(() => {
        if (stageStatusRef.current !== 'model' || stageRef.current === null) return undefined
        const stage = stageRef.current
        const model = stage.model
        if (model === null) return undefined
        let raf = 0
        let direction = 1
        let nextMotion = 0
        let lastTime = 0
        const tick = (time) => {
          const dt = lastTime === 0 ? 16 : Math.min(time - lastTime, 100)
          lastTime = time
          // Live2D models rebuild their drawables and advance motions inside
          // update(); without it the model stays an empty container.
          try { model.update(dt / 1000) } catch { /* a rig without motions is fine */ }
          if (stageWalking) {
            model.x += direction * 0.6
            if (model.x > 560) direction = -1
            if (model.x < 80) direction = 1
          }
          if (stage.motions.length > 0 && time > nextMotion) {
            const name = stage.motions[Math.floor(Math.random() * stage.motions.length)]
            nextMotion = time + 4000 + Math.random() * 4000
            try { model.motion(name) } catch { /* a motion the rig lacks is fine */ }
          }
          // pixi 8's canvas renderer does not render on its own ticker:
          // draw the stage every frame.
          stage.app.renderer.render(stage.app.stage)
          raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
      }, [stageWalking, stageBootCount])

      useEffect(() => {
        let live = true
        let remote
        try {
          // A host without the catalog must not blank the page: the read throws
          // when the namespace is absent.
          remote = clientCtx?.remote
        } catch {
          return undefined
        }
        if (remote?.models?.catalog === undefined) return undefined
        remote.models
          .catalog()
          .then((response) => {
            if (live && response?.ok) setCatalog(response.value)
          })
          .catch(() => {})
        return () => {
          live = false
        }
      }, [])

      const post = useCallback(async (body) => {
        setBusy(true)
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload.ok === false) throw new Error(payload.error || `HTTP ${response.status}`)
          setData(payload)
          // A long card is accepted with a note about what it costs every turn.
          if (typeof payload.warning === 'string' && payload.warning !== '') setNote(payload.warning)
          return true
        } catch (failure) {
          setNote(String(failure?.message ?? failure))
          return false
        } finally {
          setBusy(false)
        }
      }, [])

      const groups = useMemo(() => {
        const list = catalog?.groups
        return Array.isArray(list) ? list.filter((group) => Array.isArray(group.models) && group.models.length > 0) : []
      }, [catalog])

      const encode = (selection) =>
        selection === null || selection === undefined ? '' : `${selection.provider}\u0000${selection.model}`
      const decode = (value) => {
        if (typeof value !== 'string' || value === '') return null
        const at = value.indexOf('\u0000')
        return at <= 0 ? null : { provider: value.slice(0, at), model: value.slice(at + 1) }
      }

      const deployment = data?.deploymentDefault ?? null
      const rows = Array.isArray(data?.workspaces) ? data.workspaces : []
      const mine = Array.isArray(data?.myPresets) ? data.myPresets : []
      const roster = Array.isArray(data?.agentPresets) ? data.agentPresets : []
      const myIds = new Set(mine.map((preset) => preset.id))
      /** The presets the product ships; their display copy comes from the app. */
      const productIds = new Set(['standard', 'chat', 'ptc', 'minimal', 'cordis'])
      const official = roster.filter((preset) => !myIds.has(preset.id) && productIds.has(preset.id))
      /** Everything else the deployment declared: read-only for us, but the owner may
       *  edit or remove it — it is not the product's. */
      const others = roster.filter((preset) => !myIds.has(preset.id) && !productIds.has(preset.id))
      const permissions = Array.isArray(data?.permissionPresets) ? data.permissionPresets : []

      if (status === 'loading' && data === null) {
        return h('div', { style: { padding: '24px', color: 'var(--dsw-alias-label-secondary, rgba(128,128,128,.9))' } }, t('loading'))
      }
      if (status === 'failed') {
        return h('div', { style: { padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px' } },
          h('div', { style: { fontSize: '15px', fontWeight: 600 } }, t('loadFailed')),
          h('div', { style: { fontSize: '12.5px', opacity: 0.8 } }, error),
          h('button', { type: 'button', className: 'wd-btn', onClick: () => void load() }, t('retry')),
        )
      }

      /** A select whose options are `{value,label}`. */
      const Select = ({ options, value, onChange, disabled, emptyLabel }) => {
        const listed = Array.isArray(options) ? options : []
        const known = listed.some((option) => option.value === value)
        return h('select', {
          className: 'wd-select',
          value: value ?? '',
          disabled,
          onChange: (event) => onChange(event.currentTarget.value),
        },
        h('option', { value: '' }, emptyLabel),
        value !== null && value !== undefined && value !== '' && !known
          ? h('option', { value }, `${value}（已不存在）`)
          : null,
        listed.map((option) => h('option', { key: option.value, value: option.value }, option.label)),
        )
      }

      /** Model select over the host catalog, grouped by provider. */
      const ModelSelect = ({ value, onChange, emptyLabel, disabled }) =>
        h('select', {
          className: 'wd-select',
          value: encode(value),
          disabled: disabled || groups.length === 0,
          onChange: (event) => onChange(decode(event.currentTarget.value)),
        },
        h('option', { value: '' }, groups.length === 0 ? '（暂无可用模型）' : emptyLabel),
        groups.map((group) =>
          h('optgroup', { key: group.id, label: group.name || group.id },
            group.models.map((model) =>
              h('option', { key: model.id, value: encode({ provider: group.id, model: model.id }) }, model.name || model.id),
            ),
          ),
        ),
        )

      const presetOptions = roster.map((preset) => ({
        value: preset.id,
        label: `${BUILTIN[preset.id]?.name || preset.name || preset.id}${preset.broken === undefined ? '' : ' · 不可用'}`,
      }))
      // The host publishes these ids; the Chinese labels are ours, so the menu
      // does not read like English identifiers inside a Chinese page.
      const PERMISSION_LABELS = {
        'read-only': '只读 · 每次写入都要你批',
        'workspace-write': '工作区内可写 · 工作区外要批',
        'danger-full-access': '完全权限 · 不再审批',
        auto: 'Auto · 由模型自己判断',
      }
      const permissionOptions = permissions.map((option) => ({
        value: option.value,
        label: PERMISSION_LABELS[option.value] ?? (option.name || option.value),
      }))
      const personas = Array.isArray(data?.personas) ? data.personas : []
      const roleCandidates = Array.isArray(data?.roleCandidates) ? data.roleCandidates : []
      const personaOptions = personas.map((persona) => ({
        value: persona.id,
        label: persona.name || persona.id,
      }))

      const label = (icon, text) => h('span', null, h(Icon, { name: icon }), text)

      // ── tab: workspaces ────────────────────────────────────────────────────
      const workspaceTab = [
        h('section', { key: 'master', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('master')),
              h('div', { className: 'wd-card-hint' }, data.enabled ? t('masterOn') : t('masterOff')),
            ),
            h('button', {
              type: 'button',
              role: 'switch',
              'aria-checked': data.enabled ? 'true' : 'false',
              className: 'wd-switch',
              disabled: busy,
              onClick: () => void post({ action: 'set-enabled', enabled: !data.enabled }),
            },
            h('i', null, h('b', null)),
            h('span', null, data.enabled ? 'ON' : 'OFF'),
            ),
          ),
        ),

        h('section', { key: 'deployment', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('deployment')),
              h('div', { className: 'wd-card-hint' }, t('deploymentHint')),
            ),
          ),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', maxWidth: '480px' } },
            h(ModelSelect, {
              value: deployment,
              emptyLabel: '—',
              disabled: busy,
              onChange: (selection) => {
                if (selection !== null) void post({ action: 'set-deployment-default', settings: selection })
              },
            }),
          ),
          deployment === null
            ? null
            : h('div', { className: 'wd-foot' }, `${deployment.provider} / ${deployment.model}`),
        ),

        h('section', { key: 'workspaces', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('workspaces')),
              h('div', { className: 'wd-card-hint' }, t('workspacesHint')),
            ),
            h('button', { type: 'button', className: 'wd-btn sm', disabled: busy, onClick: () => void load() }, t('refresh')),
          ),
          rows.length === 0
            ? h('div', { className: 'wd-empty' }, t('empty'))
            : (() => {
                const current = rows.find((row) => row.path === activeWorkspace) ?? rows[0]
                const setRow = (action, value) => void post({ action, path: current.path, ...value })
                const field = (title, control, icon) => h('div', { className: 'wd-ws-field' },
                  h('span', { className: 'wd-detail-label' }, icon === undefined ? null : h(Icon, { name: icon }), title),
                  control,
                )
                return h('div', { className: 'wd-ws-split' },
                  h('div', { className: 'wd-ws-list', role: 'list' },
                    rows.map((row) => h('button', {
                      key: row.path,
                      type: 'button',
                      role: 'listitem',
                      className: `wd-ws-item${row.path === current.path ? ' on' : ''}`,
                      onClick: () => setActiveWorkspace(row.path),
                    },
                    h('span', { className: 'wd-name', title: row.path }, row.title === '' ? row.path : row.title),
                    h('span', { className: 'wd-path' }, row.path),
                    )),
                  ),
                  h('div', { className: 'wd-ws-detail' },
                    h('div', { className: 'wd-ws-detail-head' },
                      h('div', { className: 'wd-name' }, current.title === '' ? current.path : current.title),
                      h('div', { className: 'wd-path' }, current.path),
                      current.title === '' ? h('div', { className: 'wd-empty', style: { fontSize: '11.5px' } }, t('orphan')) : null,
                    ),
                    h('div', { className: 'wd-ws-fields' },
                      field(t('fieldModel'), h(ModelSelect, {
                        value: current.settings,
                        emptyLabel: t('inheritModel'),
                        disabled: busy,
                        onChange: (selection) => setRow('set-workspace', { settings: selection }),
                      }), 'model'),
                      field(t('fieldPreset'), h(Select, {
                        options: presetOptions,
                        value: current.agentPreset,
                        disabled: busy,
                        emptyLabel: t('inheritPreset'),
                        onChange: (value) => setRow('set-workspace-preset', { preset: value }),
                      }), 'preset'),
                      field(t('fieldPermission'), h(Select, {
                        options: permissionOptions,
                        value: current.permissionPreset,
                        disabled: busy || permissionOptions.length === 0,
                        emptyLabel: t('inheritPermission'),
                        onChange: (value) => setRow('set-workspace-permission', { preset: value }),
                      }), 'permission'),
                      field(t('fieldPersona'), h(Select, {
                        options: personaOptions,
                        value: current.persona,
                        disabled: busy,
                        emptyLabel: t('inheritPersona'),
                        onChange: (value) => setRow('set-workspace-persona', { persona: value }),
                      }), 'persona'),
                      field(t('fieldAutoBind'), h('label', { className: 'wd-toggle', title: t('autoBindHint') },
                        h('input', {
                          type: 'checkbox',
                          checked: current.autoBind === true,
                          disabled: busy,
                          onChange: (event) => setRow('set-workspace-autobind', { value: event.currentTarget.checked }),
                        }),
                        h('span', { className: 'wd-toggle-text' }, current.autoBind === true ? '开' : '关'),
                      )),
                      field(t('fieldTidy'), h('label', { className: 'wd-toggle', title: t('tidyHint') },
                        h('input', {
                          type: 'checkbox',
                          checked: current.tidy === true,
                          disabled: busy,
                          onChange: (event) => setRow('set-workspace-tidy', { value: event.currentTarget.checked }),
                        }),
                        h('span', { className: 'wd-toggle-text' }, current.tidy === true ? '开' : '关'),
                      )),
                    ),
                  ),
                )
              })(),
          h('div', { className: 'wd-foot' }, `${t('stateFile')}：${data.stateFile}`),
        ),
      ]

      // ── tab: presets ──────────────────────────────────────────────────────
      const banner = (preset, source) => {
        const builtin = BUILTIN[preset.id]
        const title = builtin?.name || preset.name || preset.id
        const description = builtin?.description || preset.description || ''
        return h('article', { key: `${source}:${preset.id}`, className: 'wd-banner' },
          h('div', { className: 'wd-banner-head' },
            h(Icon, { name: 'preset', size: 15 }),
            h('span', { className: 'wd-banner-name', title }, title),
          ),
          h('div', { className: 'wd-banner-desc' }, description === '' ? preset.id : description),
          h('div', { className: 'wd-banner-foot' },
            h('span', { className: `wd-tag${preset.isDefault ? ' on' : ''}` },
              preset.isDefault
                ? t('tagDefault')
                : source === 'mine' ? t('tagMine') : source === 'others' ? t('tagOthers') : t('tagOfficial')),
            preset.broken === undefined ? null : h('span', { className: 'wd-tag warn' }, t('broken')),
            source === 'mine'
              ? h('span', { className: 'wd-tag' }, `${(preset.tools ?? []).length} ${t('toolsUnit')}`)
              : null,
            // DSH's own four are read-only. A machine-declared preset is not ours
            // to rewrite: it lives in cordis.patch.yml, so this row shows where it
            // comes from and lets the owner pick it for a workspace, not edit it.
            source === 'mine' || source === 'others'
              ? h('span', { style: { marginLeft: 'auto', display: 'inline-flex', gap: '6px' } },
                  h('button', {
                    type: 'button',
                    className: 'wd-btn sm',
                    disabled: busy,
                    onClick: () => setDraft({
                      id: preset.id,
                      name: preset.name ?? BUILTIN[preset.id]?.name ?? preset.id,
                      description: preset.description ?? '',
                      tools: [...(preset.tools ?? [])],
                      editing: true,
                      local: source === 'others',
                    }),
                  }, t('edit')),
                  h('button', {
                    type: 'button',
                    className: 'wd-btn sm danger',
                    disabled: busy,
                    onClick: () => void post({ action: 'delete-preset', id: preset.id }).then((ok) => { if (ok) setNote(t('deleted')) }),
                  }, t('remove')),
                )
              : null,
          ),
        )
      }

      const presetTab = [
        h('section', { key: 'mine', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('mine')),
              h('div', { className: 'wd-card-hint' }, t('mineHint')),
            ),
            h('button', {
              type: 'button',
              className: 'wd-btn primary',
              disabled: busy,
              onClick: () => setDraft({ id: '', name: '', description: '', tools: [], editing: false }),
            }, t('create')),
          ),
          mine.length === 0
            ? h('div', { className: 'wd-empty' }, t('mineEmpty'))
            : h('div', { className: 'wd-grid' }, mine.map((preset) => banner(preset, 'mine'))),
        ),

        h('section', { key: 'official', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('official')),
              h('div', { className: 'wd-card-hint' }, t('officialHint')),
            ),
          ),
          official.length === 0
            ? h('div', { className: 'wd-empty' }, '—')
            : h('div', { className: 'wd-grid' }, official.map((preset) => banner(preset, 'official'))),
        ),

        h('section', { key: 'others', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('others')),
              h('div', { className: 'wd-card-hint' }, t('othersHint')),
            ),
          ),
          others.length === 0
            ? h('div', { className: 'wd-empty' }, t('othersEmpty'))
            : h('div', { className: 'wd-grid' }, others.map((preset) => banner(preset, 'others'))),
        ),
      ]

      // ── tab: persona cards ────────────────────────────────────────────────
      const templateList = Array.isArray(data?.personaTemplates) ? data.personaTemplates : []
      const templateById = (id) => templateList.find((item) => item.id === id) ?? templateList[0] ?? { id: 'minimal', name: '极简', total: 120, sections: [] }
      /** The label a section key gets in the editor tree and the external preview. */
      const sectionLabelOf = (key) => {
        for (const template of templateList) {
          const spec = template.sections?.find((item) => item.key === key)
          if (spec !== undefined) return spec.label
        }
        return key
      }

      const personaBanner = (persona, index) => {
        const template = templateById(persona.template)
        const enabled = template.sections.filter((spec) => persona.sections?.[spec.key]?.on === true)
        const firstOn = template.sections.find((spec) => persona.sections?.[spec.key]?.on === true)
          ?? template.sections[0]
        const brief = persona.sections?.[firstOn?.key]?.text ?? ''
        const bound = rows.filter((row) => row.persona === persona.id).map((row) => row.title || row.path)
        const avatar = persona.media?.avatar === null || persona.media?.avatar === undefined
          ? null
          : `${MEDIA_BASE}/${persona.id}/avatar/${persona.media.avatar}`
        return h('article', { key: `${persona.id}:${String(index)}`, className: 'wd-banner' },
          h('div', { className: 'wd-banner-head' },
            avatar === null
              ? h(Icon, { name: 'persona', size: 15 })
              : h('img', {
                  className: 'wd-avatar',
                  src: avatar,
                  alt: '',
                  loading: 'lazy',
                  onError: (event) => { event.currentTarget.style.display = 'none' },
                }),
            h('span', { className: 'wd-banner-name', title: persona.name }, persona.name || persona.id),
          ),
          h('div', { className: 'wd-banner-desc' }, brief === '' ? '—' : brief),
          h('div', { className: 'wd-banner-foot' },
            h('span', { className: 'wd-tag on' }, template.name),
            h('span', { className: 'wd-tag' }, `${enabled.length}/${template.sections.length}`),
            h('span', { className: 'wd-tag' }, `≈${tokensOf(alwaysTextOf(persona, template))} token/轮`),
            persona.roleMd ? h('span', { className: 'wd-tag' }, t('personaSourceRole')) : null,
            persona.source?.kind === 'agents-md' ? h('span', { className: 'wd-tag' }, t('personaSourceAgents')) : null,
            h('span', { style: { marginLeft: 'auto', display: 'inline-flex', gap: '6px' } },
              h('button', {
                type: 'button',
                className: 'wd-btn sm',
                disabled: busy,
                onClick: () => setPersonaDraft({
                  id: persona.id,
                  name: persona.name ?? '',
                  template: persona.template ?? 'minimal',
                  sections: { ...(persona.sections ?? {}) },
                  media: { ...(persona.media ?? {}) },
                }),
              }, t('edit')),
              h('button', {
                type: 'button',
                className: 'wd-btn sm danger',
                disabled: busy,
                onClick: () => {
                  const warning = bound.length === 0
                    ? ''
                    : `\n\n${bound.length} 个工作区正在用它：${bound.slice(0, 4).join('、')}${bound.length > 4 ? ' 等' : ''}`
                  if (!window.confirm(`${t('personaDeleteTitle')}${warning}\n\n删除前会自动备份状态文件。`)) return
                  void post({ action: 'delete-persona', id: persona.id }).then((ok) => {
                    if (ok) setNote(t('deleted'))
                  })
                },
              }, t('remove')),
            ),
          ),
        )
      }

      // One group per template, so the three names read as branches of one tree
      // instead of three parallel tabs that looked like the same thing.
      const personaTree = templateList.map((option) => {
        const members = personas.filter((persona) => (persona.template ?? 'minimal') === option.id)
        const open = personaOpen[option.id] === true
        return h('section', { key: option.id, className: 'wd-card' },
          h('button', {
            type: 'button',
            className: 'wd-tree-head',
            'aria-expanded': open ? 'true' : 'false',
            onClick: () => setPersonaOpen({ ...personaOpen, [option.id]: !open }),
          },
          h('span', { className: 'wd-tree-caret', style: { transform: open ? 'rotate(90deg)' : 'none' } },
            h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true },
              h('path', { d: 'M6 3.5 10.5 8 6 12.5' })),
          ),
          h('span', { className: 'wd-tree-name' }, option.name),
          h('span', { className: 'wd-tree-count' }, `${members.length}`),
          h('span', { className: 'wd-tree-hint' }, option.hint),
          ),
          open
            ? h('div', { className: 'wd-tree-body' },
                members.length === 0
                  ? h('div', { className: 'wd-empty' }, t('personaGroupEmpty'))
                  : h('div', { className: 'wd-grid' },
                      members.map((persona, index) => personaBanner(persona, index))),
              )
            : null,
        )
      })

      // ── lorebook ─────────────────────────────────────────────────────────
      // Keyword-triggered settings: an entry injects its content when one of
      // its keys appears in the conversation. The list shows each entry's keys,
      // constant flag and measured hit count; the form adds or edits one.
      const loreEntries = Array.isArray(data?.lorebook) ? data.lorebook : []
      const lorePane = (() => {
        const draft = loreDraft
        return h('section', { key: 'persona-lore', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('loreTitle')),
              h('div', { className: 'wd-card-hint' }, t('loreHint')),
            ),
            h('button', {
              type: 'button',
              className: 'wd-btn primary',
              disabled: busy,
              onClick: () => setLoreDraft({ id: '', name: '', keys: '', content: '', constant: false, enabled: true }),
            }, t('loreNew')),
          ),
          loreEntries.length === 0
            ? h('div', { className: 'wd-empty' }, t('loreEmpty'))
            : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
                loreEntries.map((entry) =>
                  h('div', { key: entry.id, className: 'wd-banner' },
                    h('div', { className: 'wd-banner-head' },
                      h(Icon, { name: 'persona', size: 15 }),
                      h('span', { className: 'wd-banner-name', title: entry.name }, entry.name || entry.id),
                      h('span', { style: { marginLeft: 'auto', display: 'inline-flex', gap: '6px' } },
                        h('button', {
                          type: 'button',
                          className: 'wd-btn sm',
                          disabled: busy,
                          onClick: () => setLoreDraft({
                            id: entry.id,
                            name: entry.name ?? '',
                            keys: (entry.keys ?? []).join(', '),
                            content: entry.content ?? '',
                            constant: entry.constant === true,
                            enabled: entry.enabled !== false,
                          }),
                        }, t('edit')),
                        h('button', {
                          type: 'button',
                          className: 'wd-btn sm danger',
                          disabled: busy,
                          onClick: () => {
                            if (!window.confirm(t('loreDeleteConfirm'))) return
                            void post({ action: 'delete-lore', id: entry.id }).then((ok) => { if (ok) setNote(t('deleted')) })
                          },
                        }, t('remove')),
                      ),
                    ),
                    h('div', { className: 'wd-banner-foot' },
                      entry.constant
                        ? h('span', { className: 'wd-tag on' }, t('loreConstant'))
                        : h('span', { className: 'wd-tag' }, (entry.keys ?? []).join('、') || '—'),
                      h('span', { className: 'wd-tag' }, `${t('loreHits')}：${entry.hits ?? 0}`),
                      entry.enabled === false ? h('span', { className: 'wd-tag warn' }, t('loreDisabled')) : null,
                    ),
                  ),
                ),
              ),
          draft === null ? null : h('div', { style: { marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' } },
            h('input', {
              className: 'wd-input',
              value: draft.name,
              placeholder: t('loreNamePlaceholder'),
              'aria-label': t('loreName'),
              onChange: (event) => setLoreDraft({ ...draft, name: event.currentTarget.value }),
            }),
            h('input', {
              className: 'wd-input',
              value: draft.keys,
              placeholder: t('loreKeysPlaceholder'),
              'aria-label': t('loreKeys'),
              onChange: (event) => setLoreDraft({ ...draft, keys: event.currentTarget.value }),
            }),
            h('textarea', {
              className: 'wd-input',
              style: { minHeight: '80px', fontFamily: 'monospace', fontSize: '12px' },
              value: draft.content,
              placeholder: t('loreContentPlaceholder'),
              'aria-label': t('loreContent'),
              onChange: (event) => setLoreDraft({ ...draft, content: event.currentTarget.value }),
            }),
            h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' } },
              h('label', { className: 'wd-check' },
                h('input', {
                  type: 'checkbox',
                  checked: draft.constant === true,
                  onChange: (event) => setLoreDraft({ ...draft, constant: event.currentTarget.checked }),
                }),
                t('loreConstant'),
              ),
              h('label', { className: 'wd-check' },
                h('input', {
                  type: 'checkbox',
                  checked: draft.enabled !== false,
                  onChange: (event) => setLoreDraft({ ...draft, enabled: event.currentTarget.checked }),
                }),
                t('loreEnabled'),
              ),
            ),
            h('div', { style: { display: 'flex', gap: '8px' } },
              h('button', {
                type: 'button',
                className: 'wd-btn primary',
                disabled: busy,
                onClick: () => {
                  const keys = draft.keys.split(/[,，、]/).map((key) => key.trim()).filter((key) => key !== '')
                  void post({
                    action: 'save-lore',
                    id: draft.id,
                    name: draft.name,
                    keys,
                    content: draft.content,
                    constant: draft.constant === true,
                    enabled: draft.enabled !== false,
                  }).then((ok) => { if (ok) { setNote(t('presetSaved')); setLoreDraft(null) } })
                },
              }, t('save')),
              h('button', {
                type: 'button',
                className: 'wd-btn',
                disabled: busy,
                onClick: () => setLoreDraft(null),
              }, t('cancel')),
            ),
          ),
        )
      })()

      const personaTab = [
        h('section', { key: 'persona-list', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('tabPersona')),
              h('div', { className: 'wd-card-hint' }, t('personaHint')),
            ),
            h('button', {
              type: 'button',
              className: 'wd-btn primary',
              disabled: busy,
              onClick: () => setPersonaDraft({ id: '', name: '', template: 'minimal', sections: {} }),
            }, t('personaNew')),
          ),
          personas.length === 0
            ? h('div', { className: 'wd-empty' }, t('personaEmpty'))
            : h('div', { className: 'wd-foot' }, t('personaNote')),
        ),
        ...personaTree,

        h('section', { key: 'persona-import', className: 'wd-card' },
          h('button', {
            type: 'button',
            className: 'wd-collapse-head',
            'aria-expanded': personaOpen.import === true ? 'true' : 'false',
            onClick: () => setPersonaOpen({ ...personaOpen, import: personaOpen.import !== true }),
          },
          h('span', { className: 'wd-tree-caret', style: { transform: personaOpen.import === true ? 'rotate(90deg)' : 'none' } },
            h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true },
              h('path', { d: 'M6 3.5 10.5 8 6 12.5' }))),
          h('span', { className: 'wd-tree-name' }, t('importRole')),
          h('span', { className: 'wd-tree-hint' }, t('importRoleHint')),
          ),
          personaOpen.import === true
            ? h('div', { className: 'wd-collapse-body' },
                roleCandidates.length === 0
                  ? h('div', { className: 'wd-empty' }, '—')
                  : h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', maxWidth: '520px' } },
                      h('select', {
                        className: 'wd-select',
                        id: 'wd-role-pick',
                        defaultValue: '',
                      },
                      h('option', { value: '' }, t('importPick')),
                      roleCandidates.map((role) => h('option', { key: role.id, value: role.id }, `${role.name || role.id}（${role.id}）`)),
                      ),
                      h('button', {
                        type: 'button',
                        className: 'wd-btn',
                        disabled: busy,
                        onClick: () => {
                          const pick = document.getElementById('wd-role-pick')
                          const roleId = pick === null ? '' : pick.value
                          if (roleId === '') {
                            setNote(t('importPick'))
                            return
                          }
                          void post({ action: 'import-role', roleId }).then((ok) => { if (ok) setNote(t('presetSaved')) })
                        },
                      }, t('doImport')),
                    ),
                h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', maxWidth: '520px', marginTop: '8px' } },
                  h('input', {
                    className: 'wd-input',
                    id: 'wd-agents-path',
                    placeholder: t('importAgentsPlaceholder'),
                    style: { flex: '1 1 auto' },
                  }),
                  h('button', {
                    type: 'button',
                    className: 'wd-btn',
                    disabled: busy,
                    onClick: () => {
                      const input = document.getElementById('wd-agents-path')
                      const path = input === null ? '' : input.value.trim()
                      if (path === '') {
                        setNote(t('importAgentsPlaceholder'))
                        return
                      }
                      void post({ action: 'import-agents-md', path }).then((ok) => { if (ok) setNote(t('presetSaved')) })
                    },
                  }, t('importAgents')),
                ),
              )
            : null,
        ),

        lorePane,
      ]

      // ── tab: template market ──────────────────────────────────────────────
      // A read-only view of the bundled market: list → full-text preview →
      // import. The list is fetched once per visit; the preview is client-side.
      // (loadMarket and its effect live near the top of the component, above
      // the early returns — see the "template market hooks" block there.)
      const marketEntries = marketList === null ? [] : marketList
      const importedIds = new Set(
        personas.filter((persona) => persona.market !== null && persona.market !== undefined)
          .map((persona) => persona.market.marketId),
      )

      const marketBanner = (item) => {
        const entry = item.entry
        const imported = importedIds.has(entry.marketId)
        const template = templateById(entry.template)
        const sectionCount = Object.keys(entry.sections ?? {}).length
        const alwaysChars = Object.values(entry.sections ?? {})
          .filter((section) => section.on === true)
          .reduce((sum, section) => sum + (section.text?.length ?? 0), 0)
        const avatarSrc = entry.avatar === '' || entry.avatar === undefined ? null
          : entry.avatar.startsWith('data:') ? entry.avatar
          : `${MEDIA_BASE}/${entry.marketId}/avatar/${entry.avatar}`
        return h('article', { key: item.file, className: 'wd-market-card' },
          h('div', { className: 'wd-market-head' },
            avatarSrc === null
              ? h('div', { className: 'wd-market-avatar wd-market-avatar-empty' }, h(Icon, { name: 'persona', size: 22 }))
              : h('img', { className: 'wd-market-avatar', src: avatarSrc, alt: '', loading: 'lazy',
                  onError: (event) => { event.currentTarget.style.display = 'none' } }),
            h('div', { style: { minWidth: 0, flex: '1 1 auto' } },
              h('div', { className: 'wd-market-name', title: entry.name }, entry.name || entry.marketId),
              h('div', { className: 'wd-market-desc' }, entry.hint || entry.description || '—'),
            ),
            h('div', { style: { display: 'inline-flex', gap: '6px', flex: '0 0 auto' } },
              h('button', {
                type: 'button',
                className: 'wd-btn sm',
                disabled: busy,
                onClick: () => setMarketPreview(item),
              }, t('marketPreview')),
              h('button', {
                type: 'button',
                className: 'wd-btn sm',
                disabled: busy || imported,
                title: imported ? t('marketImported') : t('marketNote'),
                onClick: () => {
                  void post({ action: 'import-market', marketId: entry.marketId }).then((ok) => {
                    if (ok) setNote(t('marketImported'))
                  })
                },
              }, t('marketImport')),
            ),
          ),
          h('div', { className: 'wd-market-foot' },
            h('span', { className: 'wd-tag on' }, entry.tag || template.name),
            h('span', { className: 'wd-tag' }, `v${entry.version}`),
            h('span', { className: 'wd-tag' }, `${sectionCount} ${t('marketSections')}`),
            alwaysChars > 0 ? h('span', { className: 'wd-tag' }, `≈${tokensOf(Object.values(entry.sections ?? {}).filter((s) => s.on === true).map((s) => s.text ?? '').join(''))} token/轮`) : null,
            entry.scripts !== null && entry.scripts !== undefined
              ? h('span', { className: 'wd-tag warn' }, t('marketScripts'))
              : null,
            entry.author === '' ? null : h('span', { className: 'wd-tag' }, `${t('marketAuthor')}：${entry.author}`),
            h('span', { className: 'wd-tag' }, entry.license),
            imported ? h('span', { className: 'wd-tag' }, t('marketImported')) : null,
          ),
        )
      }

      const marketPreviewPane = marketPreview === null ? null : (() => {
        const entry = marketPreview.entry
        const template = templateById(entry.template)
        const specs = template.sections.filter((spec) => entry.sections?.[spec.key] !== undefined)
        const used = specs.reduce((sum, spec) => sum + (entry.sections?.[spec.key]?.text?.length ?? 0), 0)
        const always = specs
          .filter((spec) => entry.sections?.[spec.key]?.on === true)
          .map((spec) => entry.sections?.[spec.key]?.text ?? '')
          .join('')
        return h('section', { className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, `${entry.name}（v${entry.version}）`),
              h('div', { className: 'wd-card-hint' }, entry.hint || entry.description || ''),
            ),
            h('div', { className: 'wd-meter' }, `${used} 字 · 常驻 ${always.length} 字 · ≈${tokensOf(always)} token/轮`),
          ),
          h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' } },
            h('span', { className: 'wd-tag on' }, entry.tag || template.name),
            h('span', { className: 'wd-tag' }, `v${entry.version}`),
            entry.author === '' ? null : h('span', { className: 'wd-tag' }, `${t('marketAuthor')}：${entry.author}`),
            h('span', { className: 'wd-tag' }, entry.license),
            h('span', { className: 'wd-tag' }, entry.file),
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            specs.map((spec) => {
              const section = entry.sections[spec.key]
              return h('div', { key: spec.key },
                h('div', { className: 'wd-field-label' },
                  `${spec.label}${section.on === true ? '' : '（默认关）'}`),
                h('div', {
                  style: {
                    whiteSpace: 'pre-wrap',
                    fontSize: '12.5px',
                    lineHeight: 1.7,
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: 'var(--dsw-alias-bg-layer-1, rgba(128,128,128,.08))',
                    wordBreak: 'break-word',
                  },
                }, section.text),
              )
            }),
          ),
          h('div', { style: { display: 'flex', gap: '8px', marginTop: '12px' } },
            h('button', {
              type: 'button',
              className: 'wd-btn',
              disabled: busy,
              onClick: () => setMarketPreview(null),
            }, t('marketBack')),
            h('button', {
              type: 'button',
              className: 'wd-btn primary',
              disabled: busy || importedIds.has(entry.marketId),
              title: importedIds.has(entry.marketId) ? t('marketImported') : t('marketNote'),
              onClick: () => {
                void post({ action: 'import-market', marketId: entry.marketId }).then((ok) => {
                  if (ok) {
                    setNote(t('marketImported'))
                    setMarketPreview(null)
                  }
                })
              },
            }, t('marketImport')),
          ),
        )
      })()

      // ── tab: template market — external source import ───────────────────
      // Paste a character card JSON / SKILL.md, or pick a PNG with an embedded
      // card; the host parses and maps it, the preview shows the draft card,
      // and confirming saves it. Hooks live at the top of the component; this
      // block only reads them.
      const externalImportPane = (() => {
        const draft = externalDraft
        const filePick = (event) => {
          const file = event.currentTarget.files?.[0]
          if (file === undefined) return
          const reader = new FileReader()
          reader.onload = () => {
            const text = String(reader.result ?? '')
            if (file.name.endsWith('.png')) {
              // base64 without the data: prefix
              const base64 = text.slice(text.indexOf(',') + 1)
              void parseExternal('tavern-png', base64)
            } else if (file.name.endsWith('.md') || file.name.endsWith('.txt')) {
              void parseExternal('skill', text)
            } else {
              void parseExternal('tavern-json', text)
            }
          }
          reader.readAsDataURL(file)
        }
        return h('section', { key: 'market-external', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('extTitle')),
              h('div', { className: 'wd-card-hint' }, t('extHint')),
            ),
          ),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
            h('textarea', {
              className: 'wd-input',
              style: { minHeight: '72px', flex: '1 1 260px', fontFamily: 'monospace', fontSize: '12px' },
              placeholder: t('extPastePlaceholder'),
              value: externalText,
              'aria-label': t('extPastePlaceholder'),
              onChange: (event) => setExternalText(event.currentTarget.value),
            }),
            h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
              h('button', {
                type: 'button',
                className: 'wd-btn',
                disabled: busy || externalText.trim() === '',
                onClick: () => {
                  const trimmed = externalText.trim()
                  // A line starting with `---` is a SKILL.md; anything else
                  // that parses as JSON is a card; otherwise let the host say.
                  const kind = trimmed.startsWith('---') ? 'skill' : 'tavern-json'
                  void parseExternal(kind, trimmed)
                },
              }, t('extParse')),
              h('label', { className: 'wd-btn', style: { cursor: 'pointer' } },
                t('extPickFile'),
                h('input', {
                  type: 'file',
                  accept: '.json,.md,.txt,.png',
                  style: { display: 'none' },
                  onChange: filePick,
                }),
              ),
            ),
          ),
          externalError === '' ? null : h('div', { className: 'wd-foot', style: { color: '#e5484d' } }, externalError),
          draft === null ? null : h('div', { style: { marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' } },
            h('div', { className: 'wd-card-title', style: { fontSize: '13px' } }, t('extPreviewTitle')),
            h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
              h('span', { className: 'wd-tag on' }, draft.name),
              h('span', { className: 'wd-tag' }, t(`extKind_${draft.source.kind}`) ?? draft.source.kind),
              draft.source.spec ? h('span', { className: 'wd-tag' }, draft.source.spec) : null,
              draft.source.creator ? h('span', { className: 'wd-tag' }, `${t('marketAuthor')}：${draft.source.creator}`) : null,
              draft.source.license ? h('span', { className: 'wd-tag' }, draft.source.license) : null,
            ),
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
              Object.entries(draft.sections).map(([key, section]) =>
                h('div', { key },
                  h('div', { className: 'wd-field-label' },
                    `${sectionLabelOf(key)}${section.on === true ? '' : `（${t('extDefaultOff')}）`}`),
                  h('div', {
                    style: {
                      whiteSpace: 'pre-wrap', fontSize: '12px', lineHeight: 1.6, padding: '6px 9px',
                      borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-1, rgba(128,128,128,.08))',
                      maxHeight: '160px', overflowY: 'auto', wordBreak: 'break-word',
                    },
                  }, section.text),
                ),
              ),
            ),
            h('div', { style: { display: 'flex', gap: '8px' } },
              h('button', {
                type: 'button',
                className: 'wd-btn primary',
                disabled: busy,
                onClick: () => {
                  // The kind the parse used is the kind the import uses; a PNG
                  // came in as base64 and goes back the same way.
                  void post({ action: 'import-external', kind: externalKind, payload: externalText, id: draft.name }).then((ok) => {
                    if (ok) {
                      setNote(t('extImported'))
                      setExternalDraft(null)
                      setExternalText('')
                    }
                  })
                },
              }, t('extImport')),
              h('button', {
                type: 'button',
                className: 'wd-btn',
                disabled: busy,
                onClick: () => setExternalDraft(null),
              }, t('cancel')),
            ),
          ),
        )
      })()

      // ── default agent market source ─────────────────────────────────────
      // The three built-in templates are the plugin's own default source: a
      // starting point that ships with it, no download, no version to track.
      // One click opens the persona editor pre-filled with the template.
      const defaultSourcePane = h('section', { key: 'market-default', className: 'wd-card' },
        h('div', { className: 'wd-card-head' },
          h('div', null,
            h('div', { className: 'wd-card-title' }, t('srcDefaultTitle')),
            h('div', { className: 'wd-card-hint' }, t('srcDefaultHint')),
          ),
        ),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          templateList.map((option) =>
            h('button', {
              key: option.id,
              type: 'button',
              className: 'wd-btn',
              disabled: busy,
              title: option.hint,
              onClick: () => {
                setTab('persona')
                setPersonaDraft({ id: '', name: '', template: option.id, sections: {} })
              },
            }, option.name),
          ),
        ),
      )

      const marketTab = [
        defaultSourcePane,
        h('section', { key: 'market-list', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('tabMarket')),
              h('div', { className: 'wd-card-hint' }, t('marketHint')),
            ),
            h('button', {
              type: 'button',
              className: 'wd-btn sm',
              disabled: busy,
              onClick: () => void loadMarket(),
            }, t('refresh')),
          ),
          marketList === null
            ? h('div', { className: 'wd-empty' }, t('loading'))
            : marketEntries.length === 0
              ? h('div', { className: 'wd-empty' }, t('marketEmpty'))
              : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
                  marketEntries.map((item) => marketBanner(item)),
                ),
        ),
        marketPreviewPane,
        externalImportPane,
      ]

      // The market is a source for persona cards, not a separate destination.
      // One collapsed group keeps the persona page short without hiding it.
      const marketOpen = personaOpen.market === true
      const marketBlock = h('section', { key: 'market', className: 'wd-card' },
        h('button', {
          type: 'button',
          className: 'wd-collapse-head',
          'aria-expanded': marketOpen ? 'true' : 'false',
          onClick: () => setPersonaOpen({ ...personaOpen, market: !marketOpen }),
        },
        h('span', { className: 'wd-tree-caret', style: { transform: marketOpen ? 'rotate(90deg)' : 'none' } },
          h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true },
            h('path', { d: 'M6 3.5 10.5 8 6 12.5' }))),
        h('span', { className: 'wd-tree-name' }, t('tabMarket')),
        h('span', { className: 'wd-tree-count' }, marketList === null ? '…' : `${marketEntries.length}`),
        h('span', { className: 'wd-tree-hint' }, t('marketHint')),
        ),
        marketOpen ? h('div', { className: 'wd-collapse-body' }, ...marketTab) : null,
      )

      // ── stage tab ────────────────────────────────────────────────────────
      // The Live2D stage: a pixi canvas that loads the model folder a card
      // carries, walks it or pins it in place, and loops a few of its motions
      // at random. The scripts come from the plugin's own /stage route (the
      // page's CSP is script-src 'self'), so nothing reaches a CDN.
      const stageTab = (() => {
        return h('section', { key: 'stage', className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, t('stageTitle')),
              h('div', { className: 'wd-card-hint' }, t('stageHint')),
            ),
          ),
          stageCards.length === 0
            ? h('div', { className: 'wd-empty' }, t('stageNoCards'))
            : h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' } },
                h('select', {
                  className: 'wd-select',
                  value: stagePicked,
                  onChange: (event) => setStagePicked(event.currentTarget.value),
                },
                stageCards.map((persona) => h('option', { key: persona.id, value: persona.id }, persona.name || persona.id)),
                ),
                h('label', { className: 'wd-check' },
                  h('input', {
                    type: 'checkbox',
                    checked: stageWalking === true,
                    onChange: (event) => setStageWalking(event.currentTarget.checked),
                  }),
                  t('stageWalk'),
                ),
                h('label', { className: 'wd-scale' },
                  t('stageScale'),
                  h('input', {
                    type: 'range',
                    min: '0.03',
                    max: '0.5',
                    step: '0.01',
                    value: String(stageScale),
                    onChange: (event) => setStageScale(Number(event.currentTarget.value)),
                  }),
                  h('span', { className: 'wd-tag' }, `${Math.round(stageScale * 100)}%`),
                ),
              ),
          h('canvas', {
            ref: stageCanvasRef,
            style: { width: '100%', maxWidth: '640px', height: '400px', background: 'var(--dsw-alias-bg-layer-1, rgba(128,128,128,.08))', borderRadius: '10px', touchAction: 'pan-y' },
          }),
          h('div', { className: 'wd-foot' },
            stageStatusRef.current === 'loading' ? t('stageLoadingScripts')
              : stageStatusRef.current === 'loading-model' ? t('stageLoadingModel')
              : stageStatusRef.current === 'failed' ? stageError
              : stageStatusRef.current === 'model' ? (stageRef.current?.motions?.length ?? 0) > 0 ? t('stageRunning') : t('stageRunningNoMotion')
              : stageError || '—'),
        )
      })()

      // The list's first group starts open so the tree is not a wall of arrows.
      if (templateList.length > 0 && personaOpen[templateList[0].id] === undefined) {
        setPersonaOpen({ ...personaOpen, [templateList[0].id]: true })
      }
      // The editor's identity layer starts open too: it is the one always filled.
      if (personaDraft !== null && personaOpen.L1 === undefined) {
        setPersonaOpen({ ...personaOpen, L1: true })
      }

      if (personaDraftRef.current !== personaDraft) personaDraftRef.current = personaDraft

      const personaEditor = personaDraft === null ? null : (() => {
        const template = templateById(personaDraft.template)
        const used = template.sections.reduce((sum, spec) => sum + (personaDraft.sections?.[spec.key]?.text?.length ?? 0), 0)
        const alwaysText = template.sections
          .filter((spec) => personaDraft.sections?.[spec.key]?.on === true)
          .map((spec) => personaDraft.sections?.[spec.key]?.text ?? '')
          .join('')
        const always = alwaysText.length
        const switchTemplate = (nextId) => {
          const next = templateById(nextId)
          const sections = { ...personaDraft.sections }
          for (const spec of next.sections) {
            if (sections[spec.key] === undefined) sections[spec.key] = { on: spec.on === true, text: '' }
          }
          setPersonaDraft({ ...personaDraft, template: next.id, sections })
        }
        return h('section', { className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, personaDraft.id === '' ? t('personaNew') : t('personaEdit')),
              h('div', { className: 'wd-card-hint' }, template.hint),
            ),
            h('div', { className: `wd-meter${always > 1500 ? ' over' : ''}` },
              `本卡 ${used} 字 · 常驻 ${always} 字 · ≈${tokensOf(alwaysText)} token/轮`),
          ),
          h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
            templateList.map((option) =>
              h('button', {
                key: option.id,
                type: 'button',
                className: `wd-btn sm${option.id === template.id ? ' primary' : ''}`,
                disabled: busy,
                onClick: () => switchTemplate(option.id),
              }, option.name),
            ),
          ),
          h('input', {
            className: 'wd-input',
            value: personaDraft.name,
            placeholder: t('personaNamePlaceholder'),
            'aria-label': t('personaName'),
            onChange: (event) => setPersonaDraft({ ...personaDraft, name: event.currentTarget.value }),
          }),
          h('div', { className: 'wd-media' },
            ...['avatar', 'full', 'card', 'anim'].map((slot) => h(MediaSlot, {
              key: slot,
              slot,
              personaId: personaDraft.id,
              persona: personaDraft,
              t,
              busy,
              setNote,
              onUploaded: (file) => {
                const draft = personaDraftRef.current ?? personaDraft
                const next = { ...draft, media: { ...(draft.media ?? {}), [slot]: file } }
                personaDraftRef.current = next
                setPersonaDraft(next)
              },
            })),
          ),

          // Live2D is an optional fold-out: a model folder the card carries,
          // uploaded as a directory, listed back with its entry file and the
          // motion/expression groups it declares.
          h(Live2dSlot, {
            personaId: personaDraft.id,
            persona: personaDraft,
            t,
            busy,
            setNote,
            onUploaded: (folder, snapshot) => {
              // Upload/clear returns the host's fresh snapshot; keeping the page
              // data in step is what lets the stage tab see the new model
              // without a full browser reload.
              if (snapshot !== undefined && snapshot !== null && snapshot.ok === true) setData(snapshot)
              const draft = personaDraftRef.current ?? personaDraft
              const next = { ...draft, media: { ...(draft.media ?? {}), live2d: folder } }
              personaDraftRef.current = next
              setPersonaDraft(next)
            },
          }),

          ...['L1', 'L2', 'L3'].map((id) => {
            const specs = template.sections.filter((spec) => (spec.layer ?? 'L1') === id)
            const open = personaOpen[id] === true
            const lit = specs.filter((spec) => personaDraft.sections?.[spec.key]?.on === true).length
            return h('div', { key: id, className: 'wd-tree-group' },
              h('button', {
                type: 'button',
                className: 'wd-tree-head',
                'aria-expanded': open ? 'true' : 'false',
                onClick: () => setPersonaOpen({ ...personaOpen, [id]: !open }),
              },
              h('span', { className: 'wd-tree-caret', style: { transform: open ? 'rotate(90deg)' : 'none' } },
                h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true },
                  h('path', { d: 'M6 3.5 10.5 8 6 12.5' })),
              ),
              h('span', { className: 'wd-tree-name' }, t(`layer${id}`)),
              h('span', { className: 'wd-tree-count' }, `${lit}/${specs.length}`),
              h('span', { className: 'wd-tree-hint' }, t(`layerHint${id}`)),
              ),
              open
                ? h('div', { className: 'wd-tree-body' },
                    specs.length === 0
                      ? h('div', { className: 'wd-empty' }, t('layerNoSection'))
                      : specs.map((spec) => {
                          const section = personaDraft.sections?.[spec.key] ?? { on: spec.on === true, text: '' }
                          const length = section.text?.length ?? 0
                          return h('div', { key: spec.key, className: 'wd-section' },
                            h('div', { className: 'wd-section-head' },
                              h('span', { className: 'wd-section-name' }, spec.label),
                              h('span', { className: `wd-meter${length > spec.limit ? ' over' : ''}` }, `${length}/${spec.limit}`),
                              h('label', { className: 'wd-check' },
                                h('input', {
                                  type: 'checkbox',
                                  checked: section.on === true,
                                  onChange: (event) => setPersonaDraft({
                                    ...personaDraft,
                                    sections: { ...personaDraft.sections, [spec.key]: { ...section, on: event.currentTarget.checked } },
                                  }),
                                }),
                                section.on === true ? '注入' : '不注入',
                              ),
                            ),
                            h('textarea', {
                              className: 'wd-textarea',
                              rows: spec.limit > 120 ? 3 : 2,
                              value: section.text ?? '',
                              placeholder: spec.label,
                              onChange: (event) => setPersonaDraft({
                                ...personaDraft,
                                sections: { ...personaDraft.sections, [spec.key]: { ...section, text: event.currentTarget.value } },
                              }),
                            }),
                          )
                        }),
                  )
                : null,
            )
          }),

          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', {
              type: 'button',
              className: 'wd-btn primary',
              disabled: busy,
              onClick: () => {
                if (personaDraft.name.trim() === '') {
                  setNote(t('needName'))
                  return
                }
                void post({
                  action: 'save-persona',
                  id: personaDraft.id === '' ? undefined : personaDraft.id,
                  name: personaDraft.name,
                  template: template.id,
                  sections: personaDraft.sections ?? {},
                }).then((ok) => {
                  if (ok) {
                    setPersonaDraft(null)
                    setNote(t('presetSaved'))
                  }
                })
              },
            }, busy ? t('saving') : t('save')),
            h('button', { type: 'button', className: 'wd-btn', onClick: () => setPersonaDraft(null) }, t('cancel')),
          ),
        )
      })()

      // ── the create/edit panel ─────────────────────────────────────────────
      const editor = draft === null ? null : h('div', {
        className: 'wd-modal-mask',
        onClick: (event) => { if (event.target === event.currentTarget) setDraft(null) },
      },
        h('section', { className: 'wd-card wd-modal', role: 'dialog', 'aria-modal': 'true' },
        h('div', { className: 'wd-card-head' },
          h('div', null,
            h('div', { className: 'wd-card-title' }, draft.editing ? t('editTitle') : t('newTitle')),
            h('div', { className: 'wd-card-hint' }, draft.local === true ? t('formHintLocal') : t('formHint')),
          ),
        ),
        h('div', { className: 'wd-form' },
          h('div', { className: 'wd-form-row' },
            h('input', {
              className: 'wd-input',
              value: draft.name,
              placeholder: t('namePlaceholder'),
              'aria-label': t('name'),
              onChange: (event) => setDraft({ ...draft, name: event.currentTarget.value }),
            }),
            h('input', {
              className: 'wd-input',
              value: draft.description,
              placeholder: t('descriptionPlaceholder'),
              'aria-label': t('description'),
              onChange: (event) => setDraft({ ...draft, description: event.currentTarget.value }),
            }),
          ),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
            h('label', { className: 'wd-checks-all' },
              h('input', {
                type: 'checkbox',
                checked: draft.tools.length === allToolKeys(data).length && allToolKeys(data).length > 0,
                onChange: (event) => setDraft({
                  ...draft,
                  tools: event.currentTarget.checked ? allToolKeys(data) : [],
                }),
              }),
              t('selectAll'),
            ),
            h('button', { type: 'button', className: 'wd-btn sm', onClick: () => setDraft({ ...draft, tools: [] }) },
              t('clearAll')),
          ),
          h('div', { className: 'wd-tools' },
            packOf(data).map((group) => {
              const keys = group.items.map((item) => item.key)
              const all = keys.every((key) => draft.tools.includes(key))
              return h('div', { key: group.group, className: 'wd-tool-group' },
                h('div', { className: 'wd-tool-group-head' },
                  h('label', { className: 'wd-checks-all' },
                    h('input', {
                      type: 'checkbox',
                      checked: all,
                      onChange: (event) => {
                        const next = event.currentTarget.checked
                          ? [...new Set([...draft.tools, ...keys])]
                          : draft.tools.filter((key) => !keys.includes(key))
                        setDraft({ ...draft, tools: next })
                      },
                    }),
                    group.group,
                  ),
                ),
                h('div', { className: 'wd-tool-list' },
                  group.items.map((item) =>
                    h('label', { key: item.key, className: 'wd-check' },
                      h('input', {
                        type: 'checkbox',
                        checked: draft.tools.includes(item.key),
                        onChange: (event) => {
                          const on = event.currentTarget.checked
                          setDraft({
                            ...draft,
                            tools: on ? [...draft.tools, item.key] : draft.tools.filter((key) => key !== item.key),
                          })
                        },
                      }),
                      item.label,
                    ),
                  ),
                ),
              )
            }),
          ),
          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', {
              type: 'button',
              className: 'wd-btn primary',
              disabled: busy,
              onClick: () => {
                if (draft.name.trim() === '') {
                  setNote(t('needName'))
                  return
                }
                if (draft.tools.length === 0 && draft.local !== true) {
                  setNote(t('needTool'))
                  return
                }
                void post({
                  action: 'save-preset',
                  id: draft.editing ? draft.id : undefined,
                  name: draft.name,
                  description: draft.description,
                  tools: draft.tools,
                }).then((ok) => {
                  if (ok) {
                    setDraft(null)
                    setNote(t('presetSaved'))
                  }
                })
              },
            }, busy ? t('saving') : t('save')),
            h('button', { type: 'button', className: 'wd-btn', onClick: () => setDraft(null) }, t('cancel')),
          ),
        ),
        ),
      )

      return h('div', { className: 'wd-page' },
        h('style', null, CSS),
        h('header', { className: 'wd-head' },
          h('div', null,
            h('h2', { className: 'wd-title' }, t('title')),
            h('div', { className: 'wd-sub' }, t('intro')),
          ),
          note === '' ? null : h('div', { className: 'wd-note' }, note),
        ),
        h('div', { role: 'tablist', className: 'wd-tabs' },
          h('button', {
            type: 'button',
            role: 'tab',
            className: 'wd-tab',
            'aria-selected': tab === 'workspace' ? 'true' : 'false',
            onClick: () => setTab('workspace'),
          }, t('tabWorkspace')),
          h('button', {
            type: 'button',
            role: 'tab',
            className: 'wd-tab',
            'aria-selected': tab === 'presets' ? 'true' : 'false',
            onClick: () => setTab('presets'),
          }, t('tabPresets')),
          h('button', {
            type: 'button',
            role: 'tab',
            className: 'wd-tab',
            'aria-selected': tab === 'persona' ? 'true' : 'false',
            onClick: () => setTab('persona'),
          }, t('tabPersona')),
          // The Live2D stage tab: shown once the stage draws (the pixi 8
          // renderer-seed fix landed); the code below stays behind the flag so
          // the stage can be hidden again with one edit.
          STAGE_ENABLED
            ? h('button', {
              type: 'button',
              role: 'tab',
              className: 'wd-tab',
              'aria-selected': tab === 'stage' ? 'true' : 'false',
              onClick: () => setTab('stage'),
            }, t('tabStage'))
            : null,
        ),
        tab === 'workspace'
          ? workspaceTab
          : tab === 'presets'
            ? [...presetTab, editor ?? null]
            : tab === 'stage'
              ? stageTab
              : [...personaTab, marketBlock, personaEditor],
      )
    }

    return {
      // Both names are needed: a client ctx throws on reading any service path
      // that is not declared, so `ctx.remote` needs `remote` and reaching
      // `remote.models` needs `remote.models`. Declaring only the nested one makes
      // the parent read throw, which renders the slot as `data-slot-error`.
      inject: ['slots', 'remote', 'remote.models'],
      apply(ctx) {
        clientCtx = ctx
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            { name: 'settings.section', id: NS, order: 16, label: () => zh.nav },
            WorkspaceDefaultsPage,
          ),
        )
        ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register({ name: 'settings.section.icon', id: NS }, NavIcon),
        )
        // Sidebar shortcut: the list row opens panel `agent-switch`, and the
        // `main` keyed slot renders its body.
        try {
          ctx.slots.inject('sidebar.panellist', () =>
            ctx.slots.register({ name: 'sidebar.panellist', id: NS, order: 60, label: () => zh.nav }, NavIcon),
          )
        } catch (error) {
          console.warn('[agent-switch] sidebar shortcut unavailable:', error)
        }
        try {
          ctx.slots.inject('main', () =>
            ctx.slots.register({ name: 'main', key: NS }, WorkspaceDefaultsPage),
          )
        } catch (error) {
          console.warn('[agent-switch] main panel unavailable:', error)
        }
      },
    }

    /** Sidebar/settings mark: stacked workspace rows. */
    function NavIcon(props) {
      const size = typeof props?.size === 'number' ? props.size : 20
      const active = props?.active === true
      const ink = active ? 'var(--dsw-alias-brand-primary, #3b82f6)' : 'currentColor'
      return h('svg',
        { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: ink, strokeWidth: 1.7, 'aria-hidden': true },
        h('rect', { x: 3.5, y: 4.5, width: 17, height: 5, rx: 1.6 }),
        h('rect', { x: 3.5, y: 14.5, width: 7.5, height: 5, rx: 1.4 }),
        h('circle', { cx: 16.6, cy: 17, r: 2.6 }),
      )
    }
  },
})
