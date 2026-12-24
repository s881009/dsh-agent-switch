window.__ModuleLoader__.load({
  id: 'dsh-agent-switch',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    /**
     * Directory of the app document, without a trailing slash. DSH is served
     * from the origin root directly and from behind a stripped mount prefix
     * (for example /app/Harness/dsh) under the fnOS app gateway. Resolving
     * against the document base keeps API and media URLs correct in both
     * places.
     */
    const APP_BASE = new URL('.', document.baseURI).pathname.replace(/\/$/, '')

    /** Settings API of the host half. */
    const API = `${APP_BASE}/agent-switch/api`
    const NS = 'agent-switch'

    /**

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
      intro: '为每个工作区设置默认模型、Agent 预设与权限。人设卡分段可选注入，外挂设定按关键词自动召回——省 token，不影响使用。',
      tabWorkspace: '工作区',
      tabPresets: '预设管理',
      tabPersona: '人设卡',
      tabMarket: '模板市场',
      marketHint: '在线卡库：浏览 → 导入成人设卡；第三方源在「维护源」里手动增删改。',
      marketAuthor: '作者',
      srcOnlineTitle: '在线源',
      srcOnlineHint: '从在线卡库浏览并导入：选一个源 → 搜索 → 导入。源由他人维护，本插件只读不托管。',
      srcSearch: '搜索名字 / 标签 / 简介…',
      srcEmpty: '没有匹配的卡。',
      srcImport: '导入',
      srcPick: '选择源',
      srcManage: '维护源',
      srcManageTitle: '第三方源',
      srcName: '名称（可选）',
      srcUrlPlaceholder: 'index.json 的完整 URL，或以 / 结尾的目录地址',
      srcEnabled: '启用',
      srcAdd: '添加源',
      srcEdit: '编辑',
      srcDelete: '删除',
      srcSave: '保存',
      srcBuiltin: '内置',
      srcDisabled: '已停用',
      srcInvalid: 'URL 必须是 http(s) 地址',
      srcDeleteConfirm: '删掉这个源？',
      extTitle: '外部角色卡',
      extHint: '粘贴角色卡 JSON（SillyTavern V2/V3）、SKILL.md，或选一张嵌了角色卡的 PNG。解析 → 预览 → 确认导入。',
      extPastePlaceholder: '粘贴角色卡 JSON 或 SKILL.md 正文…',
      extParse: '解析',
      extPickFile: '选文件',
      extPreviewTitle: '解析结果（映射成人设卡）',
      extDefaultOff: '召回',
      extImport: '导入成人设卡',
      extImported: '外部源已导成人设卡',
      extKind_tavern: '角色卡',
      extKind_skill: '技能文档',
      fieldPersona: '人设卡',
      fieldAutoBind: '自动认人',
      autoBindHint: '开：新会话按工作区绑到对应 agent（dsh-auto-bind 的规则表）。约 +0~50 token/轮。',
      fieldTidy: '工作区整理',
      tidyHint: '开：新会话自动带上 workspace-tidy skill（tools/ 分层、归档、资产清单、AGENTS.md 指路）。约 +300 token/轮。',
      fieldAgentsMd: '人设落盘',
      agentsMdHint: '开：绑定的人设卡自动写进本工作区 AGENTS.md 的托管块，改卡、换卡、解绑都跟着同步；文件其余内容不动。',
      inheritPersona: '跟随系统默认人设',
      personaHint: '分段注入：每段可设「常驻」（每轮注入）或「召回」（对话命中召回词才注入）。默认只注入一句话。',
      personaNew: '新建人设卡',
      personaAllSections: '每段二选一：常驻每轮都注入；召回等对话命中召回词才注入，省 token。',
      equipHint: '点一件装备，在下面编辑它的提示词；装备栏围着主立绘排。',
      equipAction: '行动逻辑',
      equipActionHint: '遇事怎么判断、行动、知道什么、何时说不确定、底线在哪。',
      equipActionShort: '行动',
      equipSpeech: '说话习惯',
      equipSpeechHint: '口吻、用词、说话节奏，可含示例对话。',
      equipSpeechShort: '说话',
      equipHandL: '常规道具 · 左手',
      equipHandLHint: '左手里常拿的东西，对话里能顺手用出来。',
      equipHandLShort: '左手',
      equipHandR: '常规道具 · 右手',
      equipHandRHint: '右手里常拿的东西，对话里能顺手用出来。',
      equipHandRShort: '右手',
      equipBody: '外貌与服饰',
      equipBodyHint: '外貌、衣着、配饰细节，对话里能被看见、被摸到。',
      equipBodyShort: '外貌',
      equipBack: '背景故事',
      equipBackHint: '从哪来、角色与资历、开场处境。',
      equipBackShort: '背景',
      equipCarry: '随身道具',
      equipCarryHint: '随身带着什么，需要时能像哆啦A梦一样掏出来。',
      equipCarryShort: '随身',
      equipTrait: '自定义特性',
      equipTraitHint: '自己加的一条特性，最多 6 件饰品。',
      equipTraitShort: '饰品',
      equipAddTrait: '+ 加一件饰品',
      equipBrief: '一句话',
      equipBriefHint: '一句话说清他是谁。',
      equipBriefShort: '一句话',
      equipPersona: '性格与关系',
      equipPersonaHint: '性格与关系，决定他怎么待人。',
      equipPersonaShort: '性格',
      equipExtraHint: '旧卡里没归类的零散设定和第三方导入内容。',
      equipExtraShort: '未归类',
      equipBase: '默认装备 · 基础设定',
      equipBaseHint: '只留三件：一句话、性格与关系、未归类；其余旧设定已并进装备栏。',
      equipMedia: '其它形象素材',
      equipHead: '头部',
      equipHand: '手部',
      equipBodySlot: '身体',
      equipBackSlot: '背部',
      equipWaistSlot: '腰部',
      equipTraitSlot: '饰品',
      equipBaseSlot: '基础',
      equipExtra: '未归类',
      equipEmptySlot: '空装备，点开填写',
      equipMode: '注入方式',
      modeAlways: '常驻',
      modeLorebook: '召回',
      modeAlwaysHint: '每轮随人设卡注入',
      modeLorebookHint: '命中召回词才注入',
      recallKeysLabel: '召回词',
      recallKeysHint: '留空 = 自动映射；对话里出现任一召回词，本段整段注入',
      recallKeyAdd: '加召回词，回车确认',
      recallKeyRemove: '删掉这个召回词',
      recallAutoMap: '自动映射',
      recallAutoDone: '已自动映射召回词',
      recallAutoNone: '没映射出召回词：正文太短或都是常用词，手动加一个吧',
      recallHits: '命中',
      recallKeysEmpty: '暂无，点「自动映射」生成',
      recallAddError: '这个词已经在列表里了',
      personaEdit: '编辑人设卡',
      personaEmpty: '还没有人设卡。',
      personaGroupEmpty: '这一类还没有卡。',
      mediaAvatar: '头像',
      mediaFull: '全身立绘',
      mediaCard: '角色卡图',
      mediaAnim: '透明动画',
      mediaFiles: '个文件',
      mediaUpload: '换一张',
      mediaClear: '清除',
      mediaFailed: '上传失败',
      mediaTooBig: '图片超过 4 MB 上限，没传上去，请压缩后再试',
      mediaSaveFirst: '先保存这张卡，再传图',
      mediaUploading: '上传中…',
      mediaUploaded: '已上传',
      mediaCompressed: '图太大，已自动压缩后上传',
      mediaNetworkFailed: '上传失败：网络或服务异常，请稍后再试',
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
      importTitle: '导入',
      importHint: '角色库（ROLE.md）、AGENTS.md、外部角色卡（粘贴 JSON / SKILL.md，或选 PNG 文件）。',
      importLib: '角色库（ROLE.md）',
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
      intro: 'Default model, agent preset and permission per workspace. Persona cards inject section by section, external settings are recalled by keyword — fewer tokens, same behaviour.',
      tabWorkspace: 'Workspaces',
      tabPresets: 'Presets',
      tabPersona: 'Persona',
      tabMarket: 'Market',
      marketHint: 'Online card libraries: browse and import as persona cards; manage third-party sources under 「维护源」.',
      marketAuthor: 'Author',
      srcOnlineTitle: 'Online source',
      srcOnlineHint: 'Browse an online card library and import: pick a source → search → import. Sources are maintained by others; this plugin only reads them.',
      srcSearch: 'Search name / tags / description…',
      srcEmpty: 'No matching card.',
      srcImport: 'Import',
      srcPick: 'Pick a source',
      srcManage: 'Manage sources',
      srcManageTitle: 'Third-party sources',
      srcName: 'Name (optional)',
      srcUrlPlaceholder: 'full URL of index.json, or a directory URL ending in /',
      srcEnabled: 'Enabled',
      srcAdd: 'Add source',
      srcEdit: 'Edit',
      srcDelete: 'Delete',
      srcSave: 'Save',
      srcBuiltin: 'built-in',
      srcDisabled: 'disabled',
      srcInvalid: 'The URL must be an http(s) address',
      srcDeleteConfirm: 'Delete this source?',
      extTitle: 'External character card',
      extHint: 'Paste a character card JSON (SillyTavern V2/V3) or a SKILL.md, or pick a PNG with an embedded card. Parse → preview → confirm.',
      extPastePlaceholder: 'Paste a character card JSON or a SKILL.md…',
      extParse: 'Parse',
      extPickFile: 'Pick file',
      extPreviewTitle: 'Parsed result (mapped to a persona card)',
      extDefaultOff: 'recall',
      extImport: 'Import as persona card',
      extImported: 'External source imported as a persona card',
      extKind_tavern: 'Character card',
      extKind_skill: 'Skill document',
      fieldPersona: 'Persona',
      fieldAutoBind: 'Auto-bind',
      autoBindHint: 'On: a new session binds to the agent its directory names (dsh-auto-bind rules). Roughly +0-50 tokens per turn.',
      fieldTidy: 'Workspace tidy',
      tidyHint: 'On: a new session carries the workspace-tidy skill (tools/ layering, archiving, asset inventory, AGENTS.md wayfinding). Roughly +300 tokens per turn.',
      fieldAgentsMd: 'Persona to AGENTS.md',
      agentsMdHint: 'On: the bound persona card is written into this workspace AGENTS.md as a managed block; editing, switching or unbinding the card keeps it in sync. The rest of the file is untouched.',
      inheritPersona: 'Follow the system default persona',
      personaHint: 'Sectioned injection: each section is 常驻 (always) or 召回 (recall on keyword hits).',
      personaNew: 'New persona',
      personaAllSections: 'Each section is either always-on or recalled when a conversation hits one of its keys.',
      equipHint: 'Click a piece of equipment and edit its prompt below; the slots sit around the main portrait.',
      equipAction: 'Action logic',
      equipActionHint: 'How they judge and act, what they know, and when they say they are unsure or stop.',
      equipActionShort: 'Act',
      equipSpeech: 'Speech habits',
      equipSpeechHint: 'Tone, word choice, rhythm, with example dialogue.',
      equipSpeechShort: 'Speak',
      equipHandL: 'Regular prop · Left hand',
      equipHandLHint: 'What the left hand usually holds, usable in dialogue.',
      equipHandLShort: 'L hand',
      equipHandR: 'Regular prop · Right hand',
      equipHandRHint: 'What the right hand usually holds, usable in dialogue.',
      equipHandRShort: 'R hand',
      equipBody: 'Looks and outfit',
      equipBodyHint: 'Appearance, clothes and accessories that can show up in dialogue.',
      equipBodyShort: 'Looks',
      equipBack: 'Backstory',
      equipBackHint: 'Where they come from, their role, and the scene they start in.',
      equipBackShort: 'Back',
      equipCarry: 'Carried items',
      equipCarryHint: 'What they carry, pulled out whenever needed.',
      equipCarryShort: 'Carry',
      equipTrait: 'Custom trait',
      equipTraitHint: 'A trait you add yourself; up to 6 trinkets.',
      equipTraitShort: 'Trinket',
      equipAddTrait: '+ Add a trinket',
      equipBrief: 'One line',
      equipBriefHint: 'One sentence that says who they are.',
      equipBriefShort: 'One line',
      equipPersona: 'Personality & ties',
      equipPersonaHint: 'Personality and relationships: how they treat others.',
      equipPersonaShort: 'Persona',
      equipExtraHint: 'Loose legacy settings and unfiled third-party imports.',
      equipExtraShort: 'Unfiled',
      equipBase: 'Default gear · base settings',
      equipBaseHint: 'Only three left: one line, personality & ties, unfiled; the rest now live in the equipment slots.',
      equipMedia: 'Other media',
      equipHead: 'Head',
      equipHand: 'Hands',
      equipBodySlot: 'Body',
      equipBackSlot: 'Back',
      equipWaistSlot: 'Waist',
      equipTraitSlot: 'Trinket',
      equipBaseSlot: 'Base',
      equipExtra: 'Unfiled',
      equipEmptySlot: 'Empty slot — click to fill',
      equipMode: 'Injection',
      modeAlways: 'Always',
      modeLorebook: 'Recall',
      modeAlwaysHint: 'injected every turn',
      modeLorebookHint: 'injected when a key hits',
      recallKeysLabel: 'Recall keys',
      recallKeysHint: 'empty = auto-mapped; any key in the conversation injects the whole section',
      recallKeyAdd: 'Add a key, press Enter',
      recallKeyRemove: 'Remove this key',
      recallAutoMap: 'Auto-map',
      recallAutoDone: 'Recall keys mapped',
      recallAutoNone: 'No keys mapped: the text is too short or all common words — add one manually',
      recallHits: 'hits',
      recallKeysEmpty: 'none yet — use Auto-map',
      recallAddError: 'That key is already in the list',
      personaEdit: 'Edit persona',
      personaEmpty: 'No persona yet.',
      personaGroupEmpty: 'No card in this group yet.',
      mediaAvatar: 'Avatar',
      mediaFull: 'Full body',
      mediaCard: 'Card art',
      mediaAnim: 'Transparent motion',
      mediaFiles: 'files',
      mediaUpload: 'Replace',
      mediaClear: 'Clear',
      mediaFailed: 'Upload failed',
      mediaTooBig: 'The image is over the 4 MB limit and was not uploaded; compress it and try again',
      mediaSaveFirst: 'Save this card before uploading a picture',
      mediaUploading: 'Uploading…',
      mediaUploaded: 'Uploaded',
      mediaCompressed: 'The image was large and was compressed before uploading',
      mediaNetworkFailed: 'Upload failed: network or service error; please try again',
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
      importTitle: 'Import',
      importHint: 'Role library (ROLE.md), AGENTS.md, or an external character card (paste JSON / SKILL.md, or pick a PNG).',
      importLib: 'Role library (ROLE.md)',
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
.wd-media-hint{font-size:11px;color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85));max-width:110px;line-height:1.4}
.wd-media-actions{display:flex;gap:6px}
.wd-media-notice{font-size:11.5px;line-height:1.45;padding:6px 8px;border-radius:8px;max-width:100%;box-sizing:border-box}
.wd-media-notice.error{color:#e5484d;background:rgba(229,72,77,.12);border:1px solid rgba(229,72,77,.3);font-weight:600}
.wd-media-notice.info{color:var(--dsw-alias-label-tertiary,rgba(128,128,128,.85))}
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
.wd-equip{display:flex;flex-direction:column;gap:12px}
.wd-equip-stage{display:grid;grid-template-columns:64px minmax(0,1fr) 64px;
  grid-template-areas:"headL portrait headR" "handL portrait handR" "back portrait body" "trait1 waist trait2";
  gap:6px 10px;padding:16px 14px;border-radius:18px;align-items:stretch;
  border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));
  background:radial-gradient(circle at 50% 8%,rgba(99,102,241,.13),transparent 48%),
    radial-gradient(circle at 50% 92%,rgba(14,165,233,.10),transparent 54%),
    var(--dsw-alias-bg-layer-2,rgba(128,128,128,.05))}
.wd-equip-portrait{grid-area:portrait;display:flex;flex-direction:column;gap:6px;min-height:360px;min-width:0;
  width:100%;max-width:330px;justify-self:center}
.wd-equip-slot{appearance:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;
  width:56px;padding:0;border:0;background:transparent;font:inherit;color:inherit;cursor:pointer;
  justify-self:center;align-self:center;min-width:0}
.wd-equip-glyph{display:flex;width:40px;height:40px;border-radius:12px;align-items:center;justify-content:center;
  font-size:16px;font-weight:650;line-height:1;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));
  background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.04));color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95));
  transition:border-color .14s ease,box-shadow .14s ease,transform .14s ease,background .14s ease,color .14s ease}
.wd-equip-slot:hover .wd-equip-glyph{border-color:rgba(99,102,241,.6);transform:translateY(-1px)}
.wd-equip-slot:focus-visible{outline:none}
.wd-equip-slot:focus-visible .wd-equip-glyph{outline:2px solid #6366f1;outline-offset:2px}
.wd-equip-slot.filled .wd-equip-glyph{color:#fff;border-color:transparent;
  background:linear-gradient(140deg,#6366f1,#0ea5e9);box-shadow:0 4px 12px rgba(79,70,229,.22)}
.wd-equip-slot.empty .wd-equip-glyph{border-style:dashed}
.wd-equip-slot.on .wd-equip-glyph{border-color:#6366f1;
  box-shadow:0 0 0 3px rgba(99,102,241,.28),0 6px 16px rgba(79,70,229,.25)}
.wd-equip-slot.on.empty .wd-equip-glyph{color:#6366f1;border-color:#6366f1;border-style:solid}
.wd-equip-slot-caption{font-size:10.5px;line-height:1.25;font-weight:550;max-width:64px;
  color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wd-equip-slot.on .wd-equip-slot-caption{color:var(--dsw-alias-label-primary,inherit);font-weight:650}
.wd-equip-badge{display:inline-flex;width:22px;height:22px;border-radius:7px;align-items:center;justify-content:center;
  font-size:11px;font-weight:650;flex:0 0 auto;color:#fff;background:linear-gradient(140deg,#6366f1,#0ea5e9)}
.wd-equip-portrait .wd-media-slot{flex:1;height:100%}
.wd-equip-portrait .wd-media-slot .wd-media-preview{width:100%;height:100%;min-height:360px;flex:1;aspect-ratio:3/4}
.wd-equip-portrait .wd-media-slot .wd-media-preview img{object-fit:cover}
.wd-equip-portrait .wd-media-slot .wd-media-empty{font-size:13px;font-weight:600}
.wd-equip-traits{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;gap:8px 14px}
.wd-equip-add{appearance:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;
  width:56px;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95));
  font:inherit;cursor:pointer;text-align:center}
.wd-equip-add .wd-equip-glyph{border-style:dashed;font-size:18px}
.wd-equip-add:hover .wd-equip-glyph{border-color:rgba(99,102,241,.6);color:var(--dsw-alias-label-primary,inherit)}
.wd-equip-add:disabled{opacity:.45;cursor:not-allowed}
.wd-equip-editor{display:flex;flex-direction:column;gap:9px;padding:12px 14px;border-radius:14px;
  border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));
  background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.05))}
.wd-equip-editor-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.wd-equip-editor-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13.5px;font-weight:650}
.wd-equip-editor-hint{font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-equip-editor-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.wd-equip-subs{display:flex;flex-wrap:wrap;gap:6px}
.wd-equip-sub{appearance:none;display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:11.5px;cursor:pointer;
  border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.24));background:transparent;padding:3px 9px;border-radius:999px;
  color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-equip-sub:hover{border-color:rgba(99,102,241,.5)}
.wd-equip-sub.on{border-color:#6366f1;color:var(--dsw-alias-label-primary,inherit);
  background:rgba(99,102,241,.10);font-weight:600}
.wd-equip-sub-meter{font-size:10px;opacity:.65;font-variant-numeric:tabular-nums}
.wd-equip-base{display:flex;flex-direction:column;gap:8px;padding-top:10px;
  border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.14))}
.wd-equip-base-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.wd-equip-base-title{font-size:12.5px;font-weight:650}
.wd-equip-base-hint{font-size:11.5px;color:var(--dsw-alias-label-secondary,rgba(128,128,128,.95))}
.wd-equip-base-grid{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:flex-start}
@media (max-width:760px){
  .wd-equip-stage{grid-template-columns:52px minmax(0,1fr) 52px;gap:4px 6px;padding:12px 10px}
  .wd-equip-slot,.wd-equip-add{width:48px}
  .wd-equip-glyph{width:36px;height:36px;font-size:15px}
  .wd-equip-slot-caption{max-width:52px;font-size:10px}
  .wd-equip-portrait{min-height:280px}
  .wd-equip-portrait .wd-media-slot .wd-media-preview{min-height:280px}
}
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
    const MEDIA_BASE = `${APP_BASE}/agent-switch/media`

    /** Decode a data URL and re-encode it as a smaller WebP. */
    function shrinkDataUrl(dataUrl, maxBytes) {
      return new Promise((resolve, reject) => {
        const image = new Image()
        image.onerror = () => reject(new Error('decode failed'))
        image.onload = () => {
          let scale = Math.min(1, 1600 / Math.max(image.naturalWidth || image.width || 1, image.naturalHeight || image.height || 1))
          let quality = 0.86
          let attempt = 0
          const encode = () => {
            const width = Math.max(1, Math.round((image.naturalWidth || image.width || 1) * scale))
            const height = Math.max(1, Math.round((image.naturalHeight || image.height || 1) * scale))
            const canvas = document.createElement('canvas')
            canvas.width = width
            canvas.height = height
            canvas.getContext('2d').drawImage(image, 0, 0, width, height)
            canvas.toBlob((blob) => {
              if (blob === null) return reject(new Error('encode failed'))
              const reader = new FileReader()
              reader.onerror = () => reject(new Error('read failed'))
              reader.onload = () => {
                const encoded = String(reader.result)
                const rawBytes = Math.floor((encoded.length - encoded.indexOf(',') - 1) * 3 / 4)
                if (rawBytes <= maxBytes || attempt >= 8) return resolve(encoded)
                attempt += 1
                if (quality > 0.5) quality -= 0.12
                else scale *= 0.82
                encode()
              }
              reader.readAsDataURL(blob)
            }, 'image/webp', quality)
          }
          encode()
        }
        image.src = dataUrl
      })
    }

    /** One upload slot: a preview, a replace button and a clear button. */
    function MediaSlot({ slot, personaId, persona, t, busy, onUploaded, big = false }) {
      const [uploading, setUploading] = useState(false)
      const [version, setVersion] = useState(0)
      const [notice, setNotice] = useState(null)
      const file = persona?.media?.[slot] ?? null
      const needsSave = personaId === undefined || personaId === null || personaId === ''
      const src = file === null || needsSave ? null : `${MEDIA_BASE}/${personaId}/${slot}/${file}?v=${version}`
      const label = t(`media${slot[0].toUpperCase()}${slot.slice(1)}`)
      const read = (input) => {
        const picked = input.files?.[0]
        if (picked === undefined) return
        if (needsSave) {
          setNotice({ kind: 'error', text: t('mediaSaveFirst') })
          return
        }
        if (picked.size > 4 * 1024 * 1024) {
          setNotice({ kind: 'error', text: `${t('mediaTooBig')}（${(picked.size / 1048576).toFixed(1)} MB）` })
          return
        }
        const reader = new FileReader()
        const send = (dataUrl) => fetch(`${MEDIA_BASE}/${personaId}/${slot}/${file ?? 'upload'}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ dataUrl }),
        }).then(async (response) => ({
          status: response.status,
          payload: await response.json().catch(() => ({ ok: false, error: '' })),
        }))
        reader.onerror = () => {
          setUploading(false)
          setNotice({ kind: 'error', text: t('mediaNetworkFailed') })
        }
        reader.onload = () => {
          const original = reader.result
          let compressed = false
          setUploading(true)
          setNotice({ kind: 'info', text: t('mediaUploading') })
          send(original)
            .then((first) => {
              const tooLarge = (first.status === 400 || first.status === 413) &&
                /too large|payload|is over/i.test(String(first.payload?.error ?? ''))
              if (!tooLarge) return first
              // Keep uploads working on an older host build whose JSON limit was 256 KB.
              // Animated formats keep their frames; they need the raised limit.
              const still = picked.type !== 'image/gif' && picked.type !== 'image/apng' && !picked.type.startsWith('video/')
              if (slot === 'anim' || !still) return first
              compressed = true
              return shrinkDataUrl(original, 180 * 1024).then((small) => send(small))
            })
            .then(({ status, payload }) => {
              setUploading(false)
              if (payload.ok === true && typeof payload.file === 'string') {
                setVersion((value) => value + 1)
                onUploaded(payload.file)
                setNotice({ kind: 'info', text: compressed ? t('mediaCompressed') : t('mediaUploaded') })
                return
              }
              const detail = String(payload.error ?? '')
              if (status === 400 || status === 413) {
                setNotice({
                  kind: 'error',
                  text: /too large|payload|is over/i.test(detail) ? t('mediaTooBig') : `${t('mediaFailed')}（${detail || status}）`,
                })
              } else {
                setNotice({ kind: 'error', text: detail === '' ? t('mediaNetworkFailed') : `${t('mediaFailed')}（${detail}）` })
              }
            })
            .catch(() => {
              setUploading(false)
              setNotice({ kind: 'error', text: t('mediaNetworkFailed') })
            })
        }
        reader.readAsDataURL(picked)
      }
      return h('div', { className: `wd-media-slot${big ? ' big' : ''}` },
        h('div', { className: 'wd-media-preview' },
          src === null
            ? h('span', { className: 'wd-media-empty' }, label)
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
              disabled: busy || uploading || needsSave,
              onChange: (event) => { read(event.currentTarget); event.currentTarget.value = '' },
            }),
          ),
          file === null || needsSave ? null : h('button', {
            type: 'button',
            className: 'wd-btn sm',
            disabled: busy,
            onClick: () => onUploaded(null),
          }, t('mediaClear')),
        ),
        needsSave ? h('div', { className: 'wd-media-hint' }, t('mediaSaveFirst')) : null,
        notice === null ? null : h('div', { className: `wd-media-notice ${notice.kind}`, role: notice.kind === 'error' ? 'alert' : 'status' }, notice.text),
      )
    }

    /** Rough per-turn cost of a text: UTF-8 bytes over ~3.2 bytes per token. */
    const bytesOf = (value) => {
      const text = typeof value === 'string' ? value : ''
      if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length
      return text.length * 3
    }
    const tokensOf = (value) => Math.round(bytesOf(value) / 3.2)

    /**
     * The injection mode of a section: 常驻 (always) ships every turn, 召回
     * (lorebook) injects only when one of its recall keys appears in the
     * conversation. Old cards carry only `on`; that maps to the mode it meant.
     */
    const modeOf = (section) => {
      if (section?.mode === 'lorebook') return 'lorebook'
      if (section?.mode === 'always') return 'always'
      return section?.on === true ? 'always' : 'lorebook'
    }

    /**
     * Concatenation of the card's always-on sections: what actually ships each turn.
     *
     * `specs` is the flat section table (`data.personaSections`), the same list the
     * editor and the banner use — cards no longer carry a nested template object,
     * so this must read the array itself. Reading `template.sections` here made
     * every persona banner throw `Cannot read properties of undefined (reading
     * 'filter')` and crashed the whole `main` slot, which is why the plugin
     * panel opened blank.
     */
    const alwaysTextOf = (persona) => Object.values(persona?.sections ?? {})
      .filter((section) => modeOf(section) === 'always')
      .map((section) => section?.text ?? '')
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
      const [keyDrafts, setKeyDrafts] = useState({})
      /** The draft the layer buttons read: one object every handler sees current. */
      const personaDraftRef = useRef(null)
      /** Online-source state: the card list, its metadata, the search query, and errors. */
      const [sourceList, setSourceList] = useState(null)
      const [sourceMeta, setSourceMeta] = useState(null)
      const [sourceQuery, setSourceQuery] = useState('')
      const [sourceError, setSourceError] = useState('')
      const [sourceLoading, setSourceLoading] = useState(false)
      /** The source being browsed ('default' = built-in) and the configured rows. */
      const [sourceId, setSourceId] = useState('default')
      const [sources, setSources] = useState(null)
      /** Source maintenance: panel open, the add/edit form, and its error. */
      const [srcManaging, setSrcManaging] = useState(false)
      const [srcForm, setSrcForm] = useState(null)
      const [srcError, setSrcError] = useState('')
      /** Stable source-card id carried from `importSourceCard` so re-importing
       *  the same card overwrites instead of creating a duplicate. */
      const [externalImportId, setExternalImportId] = useState('')
      /** External-source import state: pasted text, the parsed draft, and the last error. */
      const [externalText, setExternalText] = useState('')
      const [externalDraft, setExternalDraft] = useState(null)
      const [externalError, setExternalError] = useState('')
      /** The kind the last parse used; the import sends the same kind back. */
      const [externalKind, setExternalKind] = useState('tavern-json')
      /** The payload the import sends: what the last parse actually parsed
       *  (pasted text, a file's base64, or a fetched source card's raw JSON). */
      const [externalPayload, setExternalPayload] = useState('')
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

      // ── online source hooks ───────────────────────────────────────────────
      // Both hooks must live above the `loading`/`failed` early returns further
      // down: a hook that appears after them changes the hook count between
      // renders, which React rejects (error #310).

      /** The configured source rows (built-in first), for the picker and editor. */
      const loadSources = useCallback(async () => {
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'list-sources' }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload.ok === false) throw new Error(payload.error || `HTTP ${response.status}`)
          setSources(Array.isArray(payload.sources) ? payload.sources : [])
          setSrcError('')
        } catch (failure) {
          setSources([])
          setSrcError(String(failure?.message ?? failure))
        }
      }, [])

      useEffect(() => {
        void loadSources()
      }, [loadSources])

      /** Fetch the picked source's index and show it as a browsable list. */
      const loadSource = useCallback(async () => {
        setSourceLoading(true)
        setSourceError('')
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'list-source', sourceId }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload.ok === false) throw new Error(payload.error || `HTTP ${response.status}`)
          setSourceList(Array.isArray(payload.cards) ? payload.cards : [])
          setSourceMeta(payload.source ?? null)
        } catch (failure) {
          setSourceList([])
          setSourceError(String(failure?.message ?? failure))
        } finally {
          setSourceLoading(false)
        }
      }, [sourceId])

      // The online source lives inside the persona tab's market group, so it
      // is preloaded once the page opens.
      useEffect(() => {
        if (sourceList === null) void loadSource()
      }, [sourceList, loadSource])

      /** Fetch one card from the picked source and show it in the preview. */
      const importSourceCard = useCallback(async (card) => {
        setNote('')
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'fetch-source-card', sourceId, file: card.file }),
          })
          const payload = await response.json().catch(() => null)
          // Same guard as parseExternal: a 200 non-JSON body (gateway auth page)
          // must surface as an error note, not as an undefined draft that
          // crashes the preview tree.
          if (!response.ok || payload === null || payload.ok === false || payload.draft === null || payload.draft === undefined
            || typeof payload.raw !== 'string') {
            throw new Error(payload?.error || `HTTP ${response.status}`)
          }
          setExternalKind('tavern-json')
          setExternalPayload(payload.raw)
          setExternalDraft(payload.draft)
          setExternalImportId(String(card.id ?? ''))
        } catch (failure) {
          setNote(String(failure?.message ?? failure))
        }
      }, [sourceId])

      /** Parse one external source through the host and keep the draft. */
      const parseExternal = useCallback(async (kind, payload) => {
        setExternalError('')
        setExternalKind(kind)
        setExternalPayload(payload)
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'parse-external', kind, payload }),
          })
          const result = await response.json().catch(() => null)
          // A 200 with a non-JSON body (a gateway auth page, for example) must
          // not reach the preview as an undefined draft: that crashes the tree.
          if (!response.ok || result === null || result.ok === false || result.draft === null || result.draft === undefined) {
            throw new Error(result?.error || `HTTP ${response.status}`)
          }
          setExternalDraft(result.draft)
        } catch (failure) {
          setExternalDraft(null)
          setExternalError(String(failure?.message ?? failure))
        }
      }, [])

      // After a source card is fetched (or a paste parsed), open the merged
      // import group and scroll the external preview into view so the
      // 「导入成人设卡」 button isn't hidden below the fold. The scroll waits
      // one frame so the collapsed body exists before it is measured.
      useEffect(() => {
        if (externalDraft === null) return
        setPersonaOpen((open) => (open.import === true ? open : { ...open, import: true }))
        const timer = window.setTimeout(() => {
          const pane = document.getElementById('persona-external-import')
          if (pane) pane.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 80)
        return () => window.clearTimeout(timer)
      }, [externalDraft])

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

      /**
       * A model selection rides in the option's `value` attribute, so the
       * encoding has to survive an HTML round trip.
       *
       * It used to be `provider + NUL + model`. Measured in the browser: a
       * re-parsed markup turns that NUL into U+FFFD, after which
       * `select.value` matches no option, `change` hands over an empty
       * string, and `decode` returns null — which silently cleared the model
       * the owner had picked. JSON carries no control characters and needs no
       * separator escaping, so it survives serialization intact.
       */
      const encode = (selection) =>
        selection === null || selection === undefined
          ? ''
          : JSON.stringify({ provider: selection.provider, model: selection.model })
      const decode = (value) => {
        if (typeof value !== 'string' || value === '') return null
        let parsed
        try {
          parsed = JSON.parse(value)
        } catch {
          return null
        }
        if (parsed === null || typeof parsed !== 'object') return null
        const { provider, model } = parsed
        if (typeof provider !== 'string' || provider === '') return null
        if (typeof model !== 'string' || model === '') return null
        return { provider, model }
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
      const ModelSelect = ({ value, onChange, emptyLabel, disabled }) => {
        const encoded = encode(value)
        // A model that left the catalog would render as a blank control: no
        // option matches the value, so the browser falls back to nothing
        // (selectedIndex -1) and the workspace row hides what it still uses.
        // The plain select above shows a "（已不存在）" row; this one must too.
        const listed = new Set()
        for (const group of groups) {
          for (const model of group.models) listed.add(encode({ provider: group.id, model: model.id }))
        }
        const missing = encoded !== '' && !listed.has(encoded)
        return h('select', {
          className: 'wd-select',
          value: encoded,
          disabled: disabled || groups.length === 0,
          onChange: (event) => onChange(decode(event.currentTarget.value)),
        },
        h('option', { value: '' }, groups.length === 0 ? '（暂无可用模型）' : emptyLabel),
        missing
          ? h('option', { value: encoded }, `${value.provider} / ${value.model}（已不存在）`)
          : null,
        groups.map((group) =>
          h('optgroup', { key: group.id, label: group.name || group.id },
            group.models.map((model) =>
              // The key must span the provider too: the same model id ships
              // under more than one provider (`combo:stab-first` is offered
              // by both `our-free-model` and `intern-ai`), and a key that
              // repeats across groups makes React reuse the wrong option
              // node — the menu then shows one model while saving another.
              h('option', {
                key: encode({ provider: group.id, model: model.id }),
                value: encode({ provider: group.id, model: model.id }),
              }, model.name || model.id),
            ),
          ),
        ),
        )
      }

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
                      field(t('fieldAgentsMd'), h('label', { className: 'wd-toggle', title: t('agentsMdHint') },
                        h('input', {
                          type: 'checkbox',
                          checked: current.agentsMd !== false,
                          disabled: busy,
                          onChange: (event) => setRow('set-workspace-agentsmd', { value: event.currentTarget.checked }),
                        }),
                        h('span', { className: 'wd-toggle-text' }, current.agentsMd !== false ? '开' : '关'),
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
      // Cards are no longer split into template categories: one flat section
      // table serves every card, so the editor and the banner read the same
      // list of sections.
      const sectionSpecs = Array.isArray(data?.personaSections) ? data.personaSections : []
      /** The label a section key gets in the editor tree and the external preview. */
      const sectionLabelOf = (key) => sectionSpecs.find((item) => item.key === key)?.label ?? key

      const personaBanner = (persona, index) => {
        const bannerSections = Object.values(persona.sections ?? {})
        const enabled = bannerSections.filter((section) => modeOf(section) === 'always')
        const recallCount = bannerSections.filter((section) => modeOf(section) === 'lorebook' && (section?.text ?? '') !== '').length
        const firstOn = sectionSpecs.find((spec) => modeOf(persona.sections?.[spec.key]) === 'always')
          ?? sectionSpecs[0]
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
            h('span', { className: 'wd-tag' }, `${t('modeAlways')}${enabled.length} · ${t('modeLorebook')}${recallCount}`),
            h('span', { className: 'wd-tag' }, `≈${tokensOf(alwaysTextOf(persona, sectionSpecs))} token/轮`),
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

      // ── import: external character card ──────────────────────────────────
      // Paste a character card JSON / SKILL.md, or pick a PNG with an embedded
      // card; the host parses and maps it, the preview shows the draft card,
      // and confirming saves it. Hooks live at the top of the component; this
      // block only reads them. It renders inside the merged import card, after
      // the role library and AGENTS.md rows.
      const externalImportBody = (() => {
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
        return h('div', { id: 'persona-external-import', key: 'persona-external', style: { marginTop: '14px' } },
          h('div', { className: 'wd-field-label' }, t('extTitle')),
          h('div', { className: 'wd-card-hint', style: { marginBottom: '8px' } }, t('extHint')),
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
                    `${sectionLabelOf(key)}${modeOf(section) === 'always' ? '' : `（${t('modeLorebook')}）`}`),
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
                  // The kind the parse used is the kind the import uses; the
                  // payload is what that parse actually parsed (pasted text, a
                  // file's base64, or a fetched source card's raw JSON).
                  void post({ action: 'import-external', kind: externalKind, payload: externalPayload, id: externalImportId || draft.name }).then((ok) => {
                    if (ok) {
                      setNote(t('extImported'))
                      setExternalDraft(null)
                      setExternalText('')
                      setExternalPayload('')
                      setExternalImportId('')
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
            : h('div', null,
                h('div', { className: 'wd-foot' }, t('personaNote')),
                h('div', { className: 'wd-grid' }, personas.map((persona, index) => personaBanner(persona, index))),
              ),
        ),

        h('section', { key: 'persona-import', id: 'persona-import', className: 'wd-card' },
          h('button', {
            type: 'button',
            className: 'wd-collapse-head',
            'aria-expanded': personaOpen.import === true ? 'true' : 'false',
            onClick: () => setPersonaOpen({ ...personaOpen, import: personaOpen.import !== true }),
          },
          h('span', { className: 'wd-tree-caret', style: { transform: personaOpen.import === true ? 'rotate(90deg)' : 'none' } },
            h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true },
              h('path', { d: 'M6 3.5 10.5 8 6 12.5' }))),
          h('span', { className: 'wd-tree-name' }, t('importTitle')),
          h('span', { className: 'wd-tree-hint' }, t('importHint')),
          ),
          personaOpen.import === true
            ? h('div', { className: 'wd-collapse-body' },
                h('div', { className: 'wd-field-label' }, t('importLib')),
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
                h('div', { className: 'wd-field-label', style: { marginTop: '12px' } }, t('importAgents')),
                h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', maxWidth: '520px' } },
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
                externalImportBody,
              )
            : null,
        ),

        lorePane,
      ]

      // The online source is a browsable list: filter by name / id / tags /
      // description, then each card's 「导入」 goes through the same parse →
      // preview → confirm flow as a pasted card.
      const sourceCards = (sourceList ?? []).filter((card) => {
        const query = sourceQuery.trim().toLowerCase()
        if (query === '') return true
        return card.name.toLowerCase().includes(query) || card.id.toLowerCase().includes(query)
          || (card.tags ?? []).some((tag) => tag.toLowerCase().includes(query))
          || card.description.toLowerCase().includes(query)
      })

      /** Add or update the source in the form; refreshes the row list. */
      const saveSource = async () => {
        if (srcForm === null) return
        const url = srcForm.url.trim()
        if (!/^https?:\/\//i.test(url)) {
          setSrcError(t('srcInvalid'))
          return
        }
        setBusy(true)
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'save-source', id: srcForm.id, name: srcForm.name.trim(), url, enabled: srcForm.enabled }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload.ok === false) throw new Error(payload.error || `HTTP ${response.status}`)
          setSources(Array.isArray(payload.sources) ? payload.sources : [])
          setSrcForm(null)
          setSrcError('')
          // An edited source's index may have changed: drop the shown list so
          // the picker reloads it (the host drops its cache for the id too).
          if (srcForm.id === '' || srcForm.id === sourceId) setSourceList(null)
        } catch (failure) {
          setSrcError(String(failure?.message ?? failure))
        } finally {
          setBusy(false)
        }
      }

      /** Delete one user source; fall back to the built-in if it was open. */
      const deleteSource = async (id) => {
        if (!window.confirm(t('srcDeleteConfirm'))) return
        setBusy(true)
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'delete-source', id }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload.ok === false) throw new Error(payload.error || `HTTP ${response.status}`)
          setSources(Array.isArray(payload.sources) ? payload.sources : [])
          setSrcError('')
          if (id === sourceId) {
            setSourceId('default')
            setSourceList(null)
          }
        } catch (failure) {
          setSrcError(String(failure?.message ?? failure))
        } finally {
          setBusy(false)
        }
      }

      // Source maintenance: one row per configured source with edit/delete,
      // plus an add-or-edit form. The built-in row is listed but not editable.
      const sourceRowStyle = {
        display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '8px 10px',
        borderRadius: '10px', background: 'var(--dsw-alias-bg-layer-1, rgba(128,128,128,.06))',
      }
      const sourceManagePane = srcManaging === false ? null : h('div', {
        style: {
          display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px', padding: '10px',
          borderRadius: '10px', border: '1px solid var(--dsw-alias-border, rgba(128,128,128,.25))',
        },
      },
        h('div', { className: 'wd-field-label' }, t('srcManageTitle')),
        (sources ?? []).map((source) => h('div', { key: source.id, style: sourceRowStyle },
          h('div', { style: { minWidth: 0, flex: '1 1 auto' } },
            h('div', { style: { fontSize: '13px', fontWeight: 600, display: 'flex', gap: '6px', alignItems: 'center' } },
              source.name,
              source.builtin === true ? h('span', { className: 'wd-tag' }, t('srcBuiltin')) : null,
              source.enabled === false ? h('span', { className: 'wd-tag warn' }, t('srcDisabled')) : null,
            ),
            h('div', { style: { fontSize: '11.5px', opacity: 0.75, wordBreak: 'break-all', marginTop: '2px' } }, source.url),
          ),
          source.builtin === true ? null : h('div', { style: { display: 'flex', gap: '6px', flex: '0 0 auto' } },
            h('button', {
              type: 'button', className: 'wd-btn sm', disabled: busy,
              onClick: () => { setSrcForm({ id: source.id, name: source.name, url: source.url, enabled: source.enabled !== false }); setSrcError('') },
            }, t('srcEdit')),
            h('button', {
              type: 'button', className: 'wd-btn sm', disabled: busy,
              onClick: () => void deleteSource(source.id),
            }, t('srcDelete')),
          ),
        )),
        srcForm === null ? null : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' } },
          h('input', {
            className: 'wd-input', placeholder: t('srcName'), value: srcForm.name,
            onChange: (event) => setSrcForm({ ...srcForm, name: event.currentTarget.value }),
          }),
          h('input', {
            className: 'wd-input', placeholder: t('srcUrlPlaceholder'), value: srcForm.url,
            style: { fontFamily: 'monospace', fontSize: '12px' },
            onChange: (event) => setSrcForm({ ...srcForm, url: event.currentTarget.value }),
          }),
          h('label', { className: 'wd-check' },
            h('input', {
              type: 'checkbox', checked: srcForm.enabled,
              onChange: (event) => setSrcForm({ ...srcForm, enabled: event.currentTarget.checked }),
            }),
            t('srcEnabled'),
          ),
          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', { type: 'button', className: 'wd-btn primary', disabled: busy || srcForm.url.trim() === '', onClick: () => void saveSource() }, t('srcSave')),
            h('button', { type: 'button', className: 'wd-btn', disabled: busy, onClick: () => setSrcForm(null) }, t('cancel')),
          ),
        ),
        srcError === '' ? null : h('div', { className: 'wd-foot', style: { color: '#e5484d' } }, srcError),
        h('div', { style: { display: 'flex', gap: '8px' } },
          h('button', {
            type: 'button', className: 'wd-btn sm', disabled: busy || srcForm !== null,
            onClick: () => { setSrcForm({ id: '', name: '', url: '', enabled: true }); setSrcError('') },
          }, t('srcAdd')),
        ),
      )

      const onlineSourcePane = h('section', { key: 'market-online', className: 'wd-card' },
        h('div', { className: 'wd-card-head' },
          h('div', null,
            h('div', { className: 'wd-card-title' }, t('srcOnlineTitle')),
            h('div', { className: 'wd-card-hint' }, sourceMeta === null
              ? t('srcOnlineHint')
              : `${sourceMeta.name} · ${sourceMeta.count} 张 · ${sourceMeta.license}${sourceMeta.updatedAt ? ` · ${sourceMeta.updatedAt}` : ''}`),
          ),
          h('button', {
            type: 'button',
            className: 'wd-btn sm',
            disabled: busy || sourceLoading,
            onClick: () => void loadSource(),
          }, t('refresh')),
        ),
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
          sources === null
            ? h('span', { className: 'wd-foot' }, t('loading'))
            : h('select', {
                className: 'wd-select',
                value: sourceId,
                style: { maxWidth: '320px' },
                'aria-label': t('srcPick'),
                onChange: (event) => {
                  setSourceId(event.currentTarget.value)
                  setSourceList(null)
                  setSourceError('')
                },
              },
              sources.map((source) => h('option', { key: source.id, value: source.id },
                `${source.name}${source.builtin === true ? `（${t('srcBuiltin')}）` : ''}${source.enabled === false ? `（${t('srcDisabled')}）` : ''}`)),
            ),
          h('button', {
            type: 'button',
            className: 'wd-btn sm',
            onClick: () => setSrcManaging(!srcManaging),
          }, t('srcManage')),
        ),
        h('input', {
          className: 'wd-input',
          placeholder: t('srcSearch'),
          value: sourceQuery,
          onChange: (event) => setSourceQuery(event.currentTarget.value),
        }),
        sourceManagePane,
        sourceLoading
          ? h('div', { className: 'wd-empty' }, t('loading'))
          : sourceError !== ''
            ? h('div', { className: 'wd-foot', style: { color: '#e5484d' } }, sourceError)
            : sourceCards.length === 0
              ? h('div', { className: 'wd-empty' }, t('srcEmpty'))
              : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '420px', overflowY: 'auto' } },
                  sourceCards.map((card) => h('div', {
                    key: card.id || card.file,
                    style: {
                      display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '8px 10px',
                      borderRadius: '10px', background: 'var(--dsw-alias-bg-layer-1, rgba(128,128,128,.06))',
                    },
                  },
                  h('div', { style: { minWidth: 0, flex: '1 1 auto' } },
                    h('div', { style: { fontSize: '13.5px', fontWeight: 600 } }, card.name),
                    h('div', { style: { fontSize: '12px', opacity: 0.85, marginTop: '2px', lineHeight: 1.5 } }, card.description),
                    (card.tags ?? []).length > 0
                      ? h('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '4px' } },
                          card.tags.map((tag) => h('span', { className: 'wd-tag', key: tag }, tag)))
                      : null,
                  ),
                  h('button', {
                    type: 'button',
                    className: 'wd-btn sm',
                    style: { flex: '0 0 auto' },
                    disabled: busy,
                    onClick: () => void importSourceCard(card),
                  }, t('srcImport')),
                  )),
                ),
      )

      // The market group is a source for persona cards, not a separate
      // destination. One collapsed group keeps the persona page short.
      const marketTab = [onlineSourcePane]
      const marketOpen = personaOpen.market !== false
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
        h('span', { className: 'wd-tree-hint' }, t('marketHint')),
        ),
        marketOpen ? h('div', { className: 'wd-collapse-body' }, ...marketTab) : null,
      )

      if (personaDraftRef.current !== personaDraft) personaDraftRef.current = personaDraft

      const personaEditor = personaDraft === null ? null : (() => {
        const draftSections = personaDraft.sections ?? {}
        const sectionList = Object.values(draftSections)
        const used = sectionList.reduce((sum, section) => sum + (section?.text?.length ?? 0), 0)
        const alwaysText = sectionList
          .filter((section) => modeOf(section) === 'always')
          .map((section) => section?.text ?? '')
          .join('')
        const always = alwaysText.length
        const recall = sectionList
          .filter((section) => modeOf(section) === 'lorebook')
          .reduce((sum, section) => sum + (section?.text?.length ?? 0), 0)

        const specOf = (key) => sectionSpecs.find((item) => item.key === key)
        const sectionOf = (key, fallbackMode = 'lorebook') => {
          const existing = draftSections[key]
          if (existing !== undefined) return existing
          const spec = specOf(key)
          const mode = spec === undefined ? fallbackMode : (spec.on === true ? 'always' : 'lorebook')
          return { mode, on: mode === 'always', text: '', keys: [] }
        }
        const setSection = (key, patch) => {
          const current = sectionOf(key, key === 'action' ? 'always' : 'lorebook')
          setPersonaDraft({
            ...personaDraft,
            sections: { ...draftSections, [key]: { ...current, ...patch } },
          })
        }

        const gearDefs = [
          { id: 'action', pos: 'headL', glyph: '动', short: t('equipActionShort'), slot: t('equipHead'), label: t('equipAction'), hint: t('equipActionHint'), keys: ['action', 'knowledge', 'guardrail', 'bounds'], limit: 32000, defaultMode: 'always' },
          { id: 'speech', pos: 'headR', glyph: '言', short: t('equipSpeechShort'), slot: t('equipHead'), label: t('equipSpeech'), hint: t('equipSpeechHint'), keys: ['speech', 'tone', 'voice'], limit: 32000 },
          { id: 'handL', pos: 'handL', glyph: '左', short: t('equipHandLShort'), slot: t('equipHand'), label: t('equipHandL'), hint: t('equipHandLHint'), keys: ['handL'], limit: 32000, defaultMode: 'lorebook' },
          { id: 'handR', pos: 'handR', glyph: '右', short: t('equipHandRShort'), slot: t('equipHand'), label: t('equipHandR'), hint: t('equipHandRHint'), keys: ['handR'], limit: 32000, defaultMode: 'lorebook' },
          { id: 'lore', pos: 'back', glyph: '背', short: t('equipBackShort'), slot: t('equipBackSlot'), label: t('equipBack'), hint: t('equipBackHint'), keys: ['lore', 'role', 'scene'], limit: 32000 },
          { id: 'body', pos: 'body', glyph: '身', short: t('equipBodyShort'), slot: t('equipBodySlot'), label: t('equipBody'), hint: t('equipBodyHint'), keys: ['identity'], limit: 32000 },
          { id: 'carry', pos: 'waist', glyph: '腰', short: t('equipCarryShort'), slot: t('equipWaistSlot'), label: t('equipCarry'), hint: t('equipCarryHint'), keys: ['carry'], limit: 32000, defaultMode: 'lorebook' },
        ]
        const traitDefs = [1, 2, 3, 4, 5, 6].map((index) => ({
          id: `trait${index}`,
          keys: [`trait${index}`],
          pos: index <= 2 ? `trait${index}` : undefined,
          glyph: '饰',
          short: `${t('equipTraitShort')}${index}`,
          slot: t('equipTraitSlot'),
          label: `${t('equipTrait')} ${index}`,
          hint: t('equipTraitHint'),
          limit: 32000,
          defaultMode: 'lorebook',
        }))
        const filledTraits = Object.keys(draftSections)
          .map((key) => /^trait(\d+)$/.exec(key))
          .filter((match) => match !== null)
          .map((match) => Number(match[1]))
          .filter((index) => Number.isFinite(index) && index >= 1 && index <= 6)
        const traitCount = Math.min(6, Math.max(2, personaOpen.traits ?? 0, ...filledTraits))
        const visibleTraits = traitDefs.slice(0, traitCount)

        const baseDefs = [
          { id: 'brief', keys: ['brief'], glyph: '核', short: t('equipBriefShort'), slot: t('equipBaseSlot'), label: t('equipBrief'), hint: t('equipBriefHint'), limit: 32000, defaultMode: 'always' },
          { id: 'persona', keys: ['persona'], glyph: '性', short: t('equipPersonaShort'), slot: t('equipBaseSlot'), label: t('equipPersona'), hint: t('equipPersonaHint'), limit: 32000 },
          { id: 'extra', keys: ['extra'], glyph: '余', short: t('equipExtraShort'), slot: t('equipBaseSlot'), label: t('equipExtra'), hint: t('equipExtraHint'), limit: 32000 },
        ]
        const knownKeys = new Set([...gearDefs, ...traitDefs, ...baseDefs].flatMap((def) => def.keys))
        for (const key of Object.keys(draftSections)) {
          if (!knownKeys.has(key)) baseDefs[2].keys.push(key)
        }
        const allDefs = [...gearDefs, ...traitDefs, ...baseDefs]
        const defOf = (id) => allDefs.find((def) => def.id === id || def.keys.includes(id))
        const filledDef = allDefs.find((def) => def.keys.some((key) => (sectionOf(key, def.defaultMode).text ?? '').trim() !== ''))
        const activeDef = defOf(personaOpen.equip) ?? filledDef ?? gearDefs[0]
        const preferredSub = activeDef.keys.includes(personaOpen.sub) ? personaOpen.sub : undefined
        const activeKey = preferredSub ?? activeDef.keys.find((key) => (sectionOf(key, activeDef.defaultMode).text ?? '').trim() !== '') ?? activeDef.keys[0]
        const activeSection = sectionOf(activeKey, activeDef.defaultMode)
        const activeSpec = specOf(activeKey)
        const activeMode = modeOf(activeSection)
        const activeKeys = Array.isArray(activeSection.keys) ? activeSection.keys : []
        const activeLength = activeSection.text?.length ?? 0

        const onUploaded = (slot) => (file) => {
          const draft = personaDraftRef.current ?? personaDraft
          const next = { ...draft, media: { ...(draft.media ?? {}), [slot]: file } }
          personaDraftRef.current = next
          setPersonaDraft(next)
        }

        const renderSlot = (def) => {
          const filled = def.keys.some((key) => (sectionOf(key, def.defaultMode).text ?? '').trim() !== '')
          const totalText = def.keys.reduce((sum, key) => sum + (sectionOf(key, def.defaultMode).text ?? ''), '')
          const active = activeDef.id === def.id
          const tooltip = `${def.label} · ${def.slot}${filled ? ` · ${totalText.length} 字 · ≈${tokensOf(totalText)} token` : ''}\n${def.hint}`
          return h('button', {
            key: def.id,
            type: 'button',
            className: `wd-equip-slot${active ? ' on' : ''} ${filled ? 'filled' : 'empty'}`,
            style: def.pos === undefined ? undefined : { gridArea: def.pos },
            title: tooltip,
            'aria-label': def.label,
            'aria-pressed': active ? 'true' : 'false',
            onClick: () => {
              const nextSub = def.keys.find((key) => (sectionOf(key, def.defaultMode).text ?? '').trim() !== '') ?? def.keys[0]
              setPersonaOpen({ ...personaOpen, equip: def.id, sub: nextSub })
            },
          },
            h('span', { className: 'wd-equip-glyph' }, def.glyph),
            h('span', { className: 'wd-equip-slot-caption' }, def.short),
          )
        }

        const addKey = () => {
          const raw = (keyDrafts[activeKey] ?? '').trim()
          if (raw === '') return
          setKeyDrafts({ ...keyDrafts, [activeKey]: '' })
          setSection(activeKey, { keys: [...new Set([...activeKeys, raw])].slice(0, 16) })
        }
        const autoMap = () => {
          if ((activeSection.text ?? '').trim() === '') { setNote(t('recallAutoNone')); return }
          setBusy(true)
          fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'auto-keys', text: activeSection.text, label: activeDef.label }),
          })
            .then((response) => response.json())
            .then((payload) => {
              if (payload.ok === false) throw new Error(payload.error || 'auto-keys failed')
              const found = Array.isArray(payload.keys) ? payload.keys : []
              if (found.length === 0) { setNote(t('recallAutoNone')); return }
              const current = personaDraftRef.current ?? personaDraft
              const currentSection = current.sections?.[activeKey] ?? activeSection
              const merged = [...new Set([...(Array.isArray(currentSection.keys) ? currentSection.keys : []), ...found])].slice(0, 16)
              const next = { ...current, sections: { ...current.sections, [activeKey]: { ...currentSection, keys: merged, autoMapped: true } } }
              personaDraftRef.current = next
              setPersonaDraft(next)
              setNote(t('recallAutoDone'))
            })
            .catch((failure) => setNote(String(failure?.message ?? failure)))
            .finally(() => setBusy(false))
        }

        const recallStrip = activeMode === 'lorebook'
          ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
              h('div', { className: 'wd-field-label', style: { display: 'inline-flex' } }, t('recallKeysLabel')),
              h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' } },
                activeKeys.length === 0
                  ? h('span', { style: { fontSize: '12px', opacity: 0.7 } }, t('recallKeysEmpty'))
                  : activeKeys.map((key, index) =>
                      h('span', { key: `${key}:${index}`, className: 'wd-tag on', style: { display: 'inline-flex', alignItems: 'center', gap: '4px' } },
                        key,
                        h('button', {
                          type: 'button',
                          'aria-label': t('recallKeyRemove'),
                          style: { border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', padding: 0, lineHeight: 1, fontSize: '12px' },
                          onClick: () => setSection(activeKey, { keys: activeKeys.filter((_, i) => i !== index) }),
                        }, '×'),
                      ),
                    ),
              ),
              h('div', { style: { display: 'flex', gap: '6px' } },
                h('input', {
                  className: 'wd-input',
                  style: { flex: 1, minWidth: 0, padding: '4px 8px', fontSize: '12px' },
                  value: keyDrafts[activeKey] ?? '',
                  placeholder: t('recallKeysHint'),
                  onChange: (event) => setKeyDrafts({ ...keyDrafts, [activeKey]: event.currentTarget.value }),
                  onKeyDown: (event) => { if (event.key === 'Enter') { event.preventDefault(); addKey() } },
                }),
                h('button', { type: 'button', className: 'wd-btn sm', disabled: busy, onClick: addKey }, t('recallKeyAdd')),
                h('button', { type: 'button', className: 'wd-btn sm', disabled: busy, onClick: autoMap }, t('recallAutoMap')),
              ),
              activeSection.autoMapped === true
                ? h('div', { style: { fontSize: '12px', opacity: 0.7 } }, t('recallAutoDone'))
                : null,
            )
          : null

        return h('section', { className: 'wd-card' },
          h('div', { className: 'wd-card-head' },
            h('div', null,
              h('div', { className: 'wd-card-title' }, personaDraft.id === '' ? t('personaNew') : t('personaEdit')),
              h('div', { className: 'wd-card-hint' }, t('equipHint')),
            ),
            h('div', { className: 'wd-meter' },
              `每轮注入 ≈${tokensOf(alwaysText)} token · 常驻 ${always} 字 · 召回 ${recall} 字 · 全卡 ${used} 字`),
          ),
          h('input', {
            className: 'wd-input',
            value: personaDraft.name,
            placeholder: t('personaNamePlaceholder'),
            'aria-label': t('personaName'),
            onChange: (event) => setPersonaDraft({ ...personaDraft, name: event.currentTarget.value }),
          }),
          h('div', { className: 'wd-equip' },
            h('div', { className: 'wd-equip-stage' },
              ...gearDefs.map(renderSlot),
              h('div', { className: 'wd-equip-portrait' },
                h(MediaSlot, {
                  slot: 'full',
                  personaId: personaDraft.id,
                  persona: personaDraft,
                  t,
                  busy,
                  big: true,
                  onUploaded: onUploaded('full'),
                }),
              ),
              ...visibleTraits.slice(0, 2).map(renderSlot),
            ),
            h('div', { className: 'wd-equip-traits' },
              ...visibleTraits.slice(2).map(renderSlot),
              h('button', {
                type: 'button',
                className: 'wd-equip-add',
                disabled: traitCount >= 6,
                title: traitCount >= 6 ? `${t('equipTrait')} 6/6` : t('equipAddTrait'),
                onClick: () => {
                  const next = Math.min(6, traitCount + 1)
                  setPersonaOpen({ ...personaOpen, traits: next, equip: `trait${next}`, sub: `trait${next}` })
                },
              },
                h('span', { className: 'wd-equip-glyph' }, '+'),
                h('span', { className: 'wd-equip-slot-caption' }, `${t('equipTraitShort')} ${traitCount}/6`),
              ),
            ),
            h('div', { className: 'wd-equip-editor' },
              h('div', { className: 'wd-equip-editor-head' },
                h('div', null,
                  h('div', { className: 'wd-equip-editor-title' },
                    h('span', { className: 'wd-equip-badge' }, activeDef.glyph),
                    h('span', null, activeDef.label),
                    h('span', { className: 'wd-tag' }, activeDef.slot),
                  ),
                  h('div', { className: 'wd-equip-editor-hint' }, activeDef.hint),
                ),
                h('span', { className: 'wd-meter' }, `本段 ≈${tokensOf(activeSection.text)} token · ${activeLength} 字`),
              ),
              activeDef.keys.length > 1
                ? h('div', { className: 'wd-equip-subs' }, ...activeDef.keys.map((key) => {
                    const subSection = sectionOf(key, activeDef.defaultMode)
                    const spec = specOf(key)
                    const subLabel = key === 'extra' ? t('equipExtra') : key === 'action' ? t('equipAction') : (spec?.label ?? key)
                    const subLength = subSection.text?.length ?? 0
                    const subFilled = (subSection.text ?? '').trim() !== ''
                    return h('button', {
                      key,
                      type: 'button',
                      className: `wd-equip-sub${key === activeKey ? ' on' : ''}${subFilled ? ' filled' : ''}`,
                      title: subLabel,
                      onClick: () => setPersonaOpen({ ...personaOpen, equip: activeDef.id, sub: key }),
                    },
                      subLabel,
                      h('span', { className: 'wd-equip-sub-meter' }, subFilled ? `≈${tokensOf(subSection.text)} tok` : '空'),
                    )
                  }))
                : null,
              h('textarea', {
                className: 'wd-textarea',
                rows: 4,
                value: activeSection.text ?? '',
                placeholder: `${activeDef.keys.length > 1 ? (specOf(activeKey)?.label ?? activeDef.label) : activeDef.label}：${activeDef.hint}`,
                onChange: (event) => setSection(activeKey, { text: event.currentTarget.value }),
              }),
              h('div', { className: 'wd-equip-editor-row' },
                h('span', { className: 'wd-field-label', style: { display: 'inline-flex' } }, t('equipMode')),
                h('select', {
                  className: 'wd-input',
                  style: { width: 'auto', padding: '2px 6px', fontSize: '12px' },
                  value: activeMode,
                  onChange: (event) => {
                    const mode = event.currentTarget.value
                    setSection(activeKey, { mode, on: mode === 'always' })
                  },
                },
                  h('option', { value: 'always' }, t('modeAlways')),
                  h('option', { value: 'lorebook' }, t('modeLorebook')),
                ),
                h('span', { className: 'wd-meter' }, activeMode === 'always' ? t('modeAlwaysHint') : t('modeLorebookHint')),
              ),
              recallStrip,
            ),
            h('div', { className: 'wd-equip-base' },
              h('div', { className: 'wd-equip-base-head' },
                h('span', { className: 'wd-equip-base-title' }, t('equipBase')),
                h('span', { className: 'wd-equip-base-hint' }, t('equipBaseHint')),
              ),
              h('div', { className: 'wd-equip-base-grid' }, ...baseDefs.map(renderSlot)),
            ),
            h('div', { className: 'wd-equip-base' },
              h('div', { className: 'wd-equip-base-head' },
                h('span', { className: 'wd-equip-base-title' }, t('equipMedia')),
              ),
              h('div', { className: 'wd-media' },
                ...['avatar', 'card', 'anim'].map((slot) => h(MediaSlot, {
                  key: slot,
                  slot,
                  personaId: personaDraft.id,
                  persona: personaDraft,
                  t,
                  busy,
                  setNote,
                  onUploaded: onUploaded(slot),
                })),
              ),
            ),
          ),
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
                  template: personaDraft.template ?? 'minimal',
                  sections: personaDraft.sections ?? {},
                  media: personaDraft.media ?? {},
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
        ),
        tab === 'workspace'
          ? workspaceTab
          : tab === 'presets'
            ? [...presetTab, editor ?? null]
            : [marketBlock, ...personaTab, personaEditor],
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
