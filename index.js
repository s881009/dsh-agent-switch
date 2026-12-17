/**
 * agent-switch — 每个工作区自己的开局：模型、agent 预设、人设卡。
 *
 * 第一步：每个工作区的默认模型 + 总开关 + 改 DSH 部署默认模型。
 * 第二步（本版）：每个工作区的默认 agent 预设、默认权限预设，以及「手搓 agent 预设」。
 *
 * 为什么接在 `agent/created` 上：
 *   会话控制器创建 Agent 时只读一个没有参数、也不知道工作区的 `agentDefaultModel`，
 *   所以「按工作区」这件事只能在拿到 Agent 之后做。`agent/created` 的监听器在创建事务里
 *   被 await，早于排给这个 Agent 的第一条输入：
 *     · `agent.model.select()`             → 落在第一步请求上；
 *     · `ctx.agentPresets.select()`        → 只允许空会话，整页预设（工具/提示段）在这里换；
 *     · `ctx.permissionPresets.set()`      → 沙箱模式 + 审批策略，和 /permission 命令同一条写路径。
 *
 * 不覆盖用户的选择：日志里已经有 `model/selection` / `request/header` / `turn/start` 的会话
 * 一律不碰——只对「还没说过话」的新会话生效。
 *
 * 所有状态都在插件自己的状态文件里（<DSH_HOME>/agent-switch.json），不写 DSH 存储。
 *
 * 2026-12-09 起：主人定的长期工作。
 */
import { copyFile, mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Cordis plugin name. */
export const name = 'agent-switch'

/**
 * Service dependencies. `skills` is declared so the host plane hands this
 * plugin a context that can see the skill registry — without it `ctx.get('skills')`
 * returns undefined and the workspace-tidy skill never registers.
 * `systemPrompt` is declared for the same reason on the persona/tidy sections:
 * a plugin that registers a prompt section needs the service in its context.
 */
export const inject = ['skills', 'systemPrompt']

/** The live cards the media helper reads; `apply` keeps it in step. */
let personas = {}

const DEFAULT_PREFIX = '/agent-switch'
const STATE_VERSION = 3
/** The presets DSH ships; the editing surface treats them as product-owned. */
const OFFICIAL_PRESET_IDS = new Set(['standard', 'chat', 'ptc', 'minimal', 'cordis'])
const BODY_LIMIT = 256 * 1024
/** Ceiling for one persona card's injected text; a card is re-sent every turn. */

/** `<DSH_HOME>` with the same guard the other local plugins use. */
function dshHome() {
  const configured = typeof process.env.DSH_HOME === 'string' ? process.env.DSH_HOME.trim() : ''
  return configured === '' ? join(homedir(), '.dsh') : configured
}

/**
 * Normalize a directory spelling so a Workspace row and a Session header agree.
 * Windows compares case-insensitively; POSIX keeps case.
 * @param {unknown} value - candidate path.
 * @returns {string} comparison key, or '' for a non-path.
 */
function pathKey(value) {
  if (typeof value !== 'string') return ''
  let text = value.trim().replace(/\\/g, '/')
  if (text.length === 0) return ''
  if (text.length > 1) text = text.replace(/\/+$/, '')
  if (text.length === 0) text = '/'
  return process.platform === 'win32' ? text.toLowerCase() : text
}

/**
 * Validate one model selection from the wire.
 * @param {unknown} value - candidate selection.
 * @returns {{ provider: string, model: string, reasoningEffort?: string } | null} a detached selection, or null.
 */
function cleanSelection(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const provider = typeof value.provider === 'string' ? value.provider.trim() : ''
  const model = typeof value.model === 'string' ? value.model.trim() : ''
  if (provider === '' || model === '') return null
  const effort = typeof value.reasoningEffort === 'string' ? value.reasoningEffort.trim() : ''
  return effort === '' ? { provider, model } : { provider, model, reasoningEffort: effort }
}

/** @param {unknown} value @returns {string} a trimmed string, or ''. */
function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** @param {unknown} value @returns {string} a safe preset/workspace key. */
function idOf(value) {
  return text(value).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
}

// ── 手搓 agent 预设的零件目录 ────────────────────────────────────────────────
// 每一项 = 一个可以勾选的「工具包」，展开成预设里的若干行插件。
// 只写本部署里确实存在、且不依赖别的预设才能活的包；固定三项（人设/指令/时间）不进目录。

/** Rows every hand-made preset starts with. */
const BASE_ROWS = [
  { name: '@deepseek-ai/dsh-persona', config: { prefix: 'You are a coding agent powered by the {{model}} model.' } },
  { name: '@deepseek-ai/dsh-agent-instructions', config: { maxBytes: 65536 } },
  { name: '@deepseek-ai/dsh-time-context' },
]

/** Shell row: only the platform's own executor is enabled. */
function shellRows() {
  return process.platform === 'win32'
    ? [{ name: '@deepseek-ai/dsh-tool-pwsh' }, { name: '@deepseek-ai/dsh-tool-bash', disabled: true }]
    : [{ name: '@deepseek-ai/dsh-tool-bash' }, { name: '@deepseek-ai/dsh-tool-pwsh', disabled: true }]
}

/** Compaction group: keep the standard preset's proven shape, no provider pinning. */
const COMPACTION_ROWS = [{
  name: 'cordis:group',
  group: true,
  isolate: { compaction: true, toolResultPruner: true },
  config: [
    { name: '@deepseek-ai/dsh-compaction-basic' },
    { name: '@deepseek-ai/dsh-command-compact' },
    { name: '@deepseek-ai/dsh-compaction-tool-result-pruner', config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 } },
  ],
}]

/** Subagent delegation group. */
const DELEGATION_ROWS = [{
  name: 'cordis:group',
  group: true,
  isolate: { workflowEngine: true },
  config: [
    { name: '@deepseek-ai/dsh-tool-subagent-control', config: { interrupt: false } },
    { name: '@deepseek-ai/dsh-tool-subagent', config: { provider: 'spawn', toolName: 'subagent', modelSelection: true, modelDiscovery: false } },
  ],
}]

/**
 * The catalogue the settings page renders, grouped for reading.
 * `rows` is built lazily so platform-dependent rows resolve on this machine.
 */
const TOOL_CATALOG = [
  {
    group: '文件与命令',
    items: [
      { key: 'fs', label: '文件读写 / 编辑', rows: () => [{ name: '@deepseek-ai/dsh-tool-fs' }] },
      { key: 'fs-search', label: '文件搜索', rows: () => [{ name: '@deepseek-ai/dsh-tool-fs-search' }] },
      { key: 'shell', label: 'Shell 命令（按平台自动选 bash/pwsh）', rows: shellRows },
    ],
  },
  {
    group: '会话与交付',
    items: [
      { key: 'jobs', label: '后台任务', rows: () => [{ name: '@deepseek-ai/dsh-tool-jobs' }] },
      { key: 'schedule', label: '定时任务', rows: () => [{ name: '@deepseek-ai/dsh-tool-schedule' }] },
      { key: 'goal', label: '/goal 目标模式', rows: () => [{ name: '@deepseek-ai/dsh-command-goal' }] },
      { key: 'present', label: '交付文件卡片', rows: () => [{ name: '@deepseek-ai/dsh-tool-present' }] },
      { key: 'ask-user', label: '向你提问', rows: () => [{ name: '@deepseek-ai/dsh-tool-ask-user' }] },
    ],
  },
  {
    group: '联网与文档',
    items: [
      { key: 'web', label: '网页搜索 / 抓取', rows: () => [{ name: '@deepseek-ai/dsh-tool-web', config: { fetch: true } }] },
      { key: 'document', label: '文档读写（Office / PDF）', rows: () => [{ name: '@deepseek-ai/dsh-tool-document' }] },
    ],
  },
  {
    group: '技能与上下文',
    items: [
      {
        key: 'skill',
        label: '技能目录 + skill 工具',
        rows: () => [
          { name: '@deepseek-ai/dsh-skill-filesystem' },
          { name: '@deepseek-ai/dsh-tool-skill' },
        ],
      },
      { key: 'compaction', label: '上下文压缩（建议开）', rows: () => COMPACTION_ROWS },
    ],
  },
  {
    group: '委派',
    items: [
      { key: 'subagent', label: '子代理委派', rows: () => DELEGATION_ROWS },
    ],
  },
]

/** Every known tool key. */
const TOOL_KEYS = new Set(TOOL_CATALOG.flatMap((group) => group.items.map((item) => item.key)))

/**
 * Expand a stored tool key list into the preset's plugin rows.
 * @param {unknown} tools - stored keys.
 * @returns {object[]} Cordis entry rows.
 */
function presetRows(tools) {
  const wanted = new Set(Array.isArray(tools) ? tools.filter((key) => TOOL_KEYS.has(key)) : [])
  const rows = [...BASE_ROWS]
  for (const group of TOOL_CATALOG) {
    for (const item of group.items) {
      if (!wanted.has(item.key)) continue
      rows.push(...item.rows())
    }
  }
  return rows
}

/** Recursively collect plugin names from a plugin-row tree. */
function collectPluginNames(rows, into) {
  if (!Array.isArray(rows)) return
  for (const row of rows) {
    if (row === null || typeof row !== 'object') continue
    // A group row carries the synthetic name `cordis:group`; only its children
    // identify the tools inside, otherwise every group would match every key.
    if (row.group !== true && typeof row.name === 'string') into.add(row.name)
    if (Array.isArray(row.config)) collectPluginNames(row.config, into)
  }
}

let TOOL_SIGNATURES = null
/** Map each catalogue tool key to the plugin names that implement it. */
function toolSignatures() {
  if (TOOL_SIGNATURES !== null) return TOOL_SIGNATURES
  TOOL_SIGNATURES = new Map()
  for (const group of TOOL_CATALOG) {
    for (const item of group.items) {
      const names = new Set()
      try { collectPluginNames(item.rows(), names) } catch { /* platform row failure: no signature */ }
      TOOL_SIGNATURES.set(item.key, names)
    }
  }
  return TOOL_SIGNATURES
}

/** @param {unknown} row @returns {string[]} catalogue tool keys this one row carries. */
function pluginRowToolKeys(row) {
  const names = new Set()
  collectPluginNames([row], names)
  if (names.size === 0) return []
  const keys = []
  for (const [key, signature] of toolSignatures()) {
    for (const name of names) {
      if (signature.has(name)) { keys.push(key); break }
    }
  }
  return keys
}

/** @param {unknown} plugins @returns {string[]} catalogue keys present in a preset's plugins. */
function toolKeysOfPlugins(plugins) {
  const keys = new Set()
  for (const row of Array.isArray(plugins) ? plugins : []) {
    for (const key of pluginRowToolKeys(row)) keys.add(key)
  }
  return [...TOOL_KEYS].filter((key) => keys.has(key))
}

/**
 * Rewrite only the catalogue-managed tool rows of an existing local preset.
 * Persona, instructions, time-context and anything else stay untouched; a
 * selected tool keeps its original row (and its custom config); a deselected
 * one loses its row; a newly selected one gets the catalogue's default rows.
 * @param {unknown} original - the preset's plugin rows as declared.
 * @param {unknown} tools - requested catalogue keys.
 * @returns {object[]} new plugin rows.
 */
function syncPresetPlugins(original, tools) {
  const wanted = new Set(Array.isArray(tools) ? tools.filter((key) => TOOL_KEYS.has(key)) : [])
  const rows = Array.isArray(original) ? original : []
  const kept = []
  for (const row of rows) {
    const keys = pluginRowToolKeys(row)
    if (keys.length > 0 && keys.every((key) => !wanted.has(key))) continue
    kept.push(row)
  }
  const present = new Set(toolKeysOfPlugins(kept))
  for (const group of TOOL_CATALOG) {
    for (const item of group.items) {
      if (typeof item.key !== 'string') continue
      if (!wanted.has(item.key) || present.has(item.key)) continue
      try { kept.push(...item.rows()) } catch { /* platform row unavailable */ }
    }
  }
  return kept
}

// ── 人设卡 ──────────────────────────────────────────────────────────────────
/** Section keys, in the order they are rendered into the prompt. */
/**
 * Built-in persona templates. A template owns the section list,每段的字数上限 and
 * which sections start enabled; a card only fills them. Researched in
 * docs/prompt-research.md: style is what a persona buys, so no template ever
 * carries tool discipline or safety rules.
 */
/**
 * Whether a new session in a workspace is bound to the agent the workspace's
 * directory names, the way dsh-auto-bind does it. The plugin owns the rules; this
 * only mirrors its switch so the page can show it beside the persona cards.
 */
const AUTO_BIND_ROW_ID = 'auto-bind'


/**
 * The three layers a card's sections belong to.
 *
 * L1 is the skeleton — who the character is, always on. L2 fills the character
 * out (persona, speech, background): what makes a roleplay feel like a person.
 * L3 is the professional side — what the character knows, how it reasons, when
 * it says "I am not sure": what makes it useful at work. A card can mix them,
 * which is the point: a character can be a person and an expert at once.
 */
const PERSONA_LAYERS = {
  L1: { id: 'L1', name: '身份', hint: '他是谁、他的存在。最便宜，永远开。' },
  L2: { id: 'L2', name: '丰满', hint: '性格、说话方式、背景故事——让角色像个人。' },
  L3: { id: 'L3', name: '专精', hint: '知道什么、怎么推理、何时说不确定——让他能干活。' },
}

/**
 * Every section a card can carry, whatever template it uses.
 *
 * One table instead of three: a card that is a person and an expert at once
 * needs both the roleplay sections and the professional ones, and a template
 * that dropped the others made that impossible. `layer` is what the editor's
 * tree groups by; `on` is only the default the template turns on.
 */
const PERSONA_SECTIONS = [
  // L1 身份 — who the character is.
  { key: 'brief', label: '一句话', limit: 120, on: true, layer: 'L1' },
  { key: 'identity', label: '身份与外形', limit: 800, on: false, layer: 'L1' },
  { key: 'role', label: '角色与资历', limit: 300, on: false, layer: 'L1' },
  // L2 丰满 — what makes it a person.
  { key: 'tone', label: '口吻补充', limit: 80, on: false, layer: 'L2' },
  { key: 'persona', label: '性格与关系', limit: 500, on: false, layer: 'L2' },
  { key: 'speech', label: '说话方式（可含示例对话）', limit: 500, on: false, layer: 'L2' },
  { key: 'voice', label: '表达风格', limit: 300, on: false, layer: 'L2' },
  { key: 'lore', label: '背景故事', limit: 1500, on: false, layer: 'L2' },
  { key: 'scene', label: '开场处境', limit: 200, on: false, layer: 'L2' },
  // L3 专精 — what makes it useful at work.
  { key: 'knowledge', label: '知道什么 / 不擅长什么', limit: 300, on: false, layer: 'L3' },
  { key: 'guardrail', label: '不确定与核实', limit: 150, on: false, layer: 'L3' },
  { key: 'bounds', label: '边界', limit: 200, on: false, layer: 'L3' },
]

const SPEC_BY_KEY = new Map(PERSONA_SECTIONS.map((spec) => [spec.key, spec]))

/**
 * A template is a skeleton plus the switches it turns on.
 *
 * `sections` lists the keys the template starts with; every card still carries
 * the whole table, so switching a template never deletes a section.
 */
const PERSONA_TEMPLATES = {
  minimal: {
    id: 'minimal',
    name: '身份',
    hint: '一句话定义他是谁、他的存在。',
    total: 200,
    sections: ['brief'],
  },
  expert: {
    id: 'expert',
    name: '专业领域',
    hint: '角色与资历、知道什么、表达风格、不确定时怎么说。',
    total: 900,
    sections: ['role', 'knowledge', 'voice', 'guardrail', 'lore'],
  },
  cosplay: {
    id: 'cosplay',
    name: '角色扮演',
    hint: '身份外形、性格关系、说话方式（可含示例）、开场处境、边界。',
    total: 2400,
    sections: ['identity', 'persona', 'speech', 'lore', 'scene', 'bounds'],
  },
}

/**
 * The bundled template-market directory. Templates ship inside the plugin
 * package, so the market is a read-only view of files that are already here:
 * no network, no hosting, nothing to keep in sync.
 */
const MARKET_DIR = join(dirname(fileURLToPath(import.meta.url)), 'market')

/** The full section list a template offers, with its own default switch. */
function sectionsOf(template) {
  const wanted = new Set(template.sections)
  return PERSONA_SECTIONS.map((spec) => ({ ...spec, on: wanted.has(spec.key) || spec.on === true }))
}

/** Heading words that mean "household rules", not character. */
const HOUSE_RULE_HEADINGS = [
  '铁律', '家规', '规矩', '边界', '安全', '下载', '方法', '内部通信', '说人话', '输出',
  'iron', 'rules', 'safety', 'security',
  // Wayfinding and workspace meta are not persona: they stay even when a card
  // is bound, because the card replaces the character, not the house.
  '指路', '工作区', 'workspace', 'env', '环境',
]

/** Heading words that name a character section. */
const CHARACTER_HEADINGS = [
  ['identity', ['身份', '外形', '外貌', 'appearance', 'identity']],
  ['background', ['背景', '经历', 'lore', 'backstory']],
  ['persona', ['性格', 'persona', '关系', '人设']],
  ['speech', ['说话', '语气', '口吻', 'speech', 'voice', '风格']],
  ['scene', ['开场', '开场白', '开场处境', 'scene']],
  ['examples', ['示例', '对话', '示例对话', 'examples', 'greeting']],
  ['role', ['角色', 'role']],
  ['knowledge', ['创作', '写作', 'know']],
]

/**
 * Split a ROLE.md into the sections a persona card carries.
 *
 * The body is grouped by its `##` headings: a heading naming a character
 * (identity, background, speech, scene) becomes a section; a heading naming a
 * household rule stays out — those belong to ROLE.md, and copying them into a
 * card would make the two argue. Unmatched prose lands in one section so the
 * import never silently loses text.
 *
 * @param {string} source - the ROLE.md text.
 * @returns {{ template: string, sections: Record<string, { on: boolean, text: string }> }} the mapping.
 */
function mapRoleDocument(source) {
  const body = source.replace(/^---[\s\S]*?---/, '')
  /** @type {Map<string, string[]>} heading → body lines */
  const groups = new Map()
  /** @type {string[]} */
  const intro = []
  let heading = ''
  for (const line of body.split(/\r?\n/)) {
    const match = /^#{1,6}\s+(.*)$/.exec(line)
    if (match === null) {
      if (heading === '') intro.push(line)
      else groups.set(heading, [...(groups.get(heading) ?? []), line])
      continue
    }
    heading = match[1].trim()
    if (!groups.has(heading)) groups.set(heading, [])
  }

  /** @returns {string|null} the section key a heading names, or null for a rule. */
  /** @param {string} name the heading text. */
  const keyFor = (name) => {
    const lower = name.toLowerCase()
    if (HOUSE_RULE_HEADINGS.some((word) => lower.includes(word))) return null
    for (const [key, words] of CHARACTER_HEADINGS) {
      if (words.some((word) => lower.includes(word))) return key
    }
    return 'extra'
  }

  /** @type {Map<string, string[]>} section key → lines */
  const sections = new Map()
  const push = (key, value) => {
    if (value.trim() === '') return
    sections.set(key, [...(sections.get(key) ?? []), value])
  }
  push('brief', intro.join('\n'))
  for (const [name, groupLines] of groups) {
    const value = groupLines.join('\n')
    if (value.trim() === '') continue
    const key = keyFor(name)
    if (key !== null) push(key, value)
  }

  const out = {}
  for (const [key, groupLines] of sections) {
    const value = groupLines.join('\n').trim()
    if (value === '') continue
    // Everything comes across with its switch on: an import that silently
    // half-fills the card is worse than one that costs more until you trim it.
    out[key] = { on: true, text: value }
  }
  // A role whose whole body is rules keeps its one-liner, so the import still
  // yields a usable card.
  if (Object.keys(out).length === 0) out.brief = { on: true, text: firstProseLine(source) }
  const template = /cosplay|扮演|roleplay/i.test(source) ? 'cosplay' : 'expert'
  return { template, sections: out }
}

/**
 * Sections an imported card carries beyond its template.
 *
 * A card keeps every section its import found, so switching the template never
 * drops text; these are the ones the template does not declare.
 *
 * @param {object} incoming - the submitted sections.
 * @param {{ sections: object[] }} template - the card's template.
 * @returns {Array<{ key: string, label: string, limit: number, on: boolean }>} extra specs.
 */
function extraSectionsOf(incoming, template) {
  const known = new Set(sectionsOf(template).map((spec) => spec.key))
  const out = []
  for (const [key, section] of Object.entries(incoming ?? {})) {
    if (known.has(key) || section === null || typeof section !== 'object') continue
    const value = text(section.text)
    if (value === '') continue
    out.push({ key, label: key, limit: Math.max(value.length, 1), on: section.on === true })
  }
  return out
}


/** Absolute ceiling for one card: above this it is refused, not merely warned. */
const PERSONA_HARD_LIMIT = 3000
/** Ceiling for the sections that are actually on: only those are sent every turn. */
const PERSONA_ALWAYS_LIMIT = 1500

/** Resolve a template by id, falling back to 极简. */
function templateOf(id) {
  return PERSONA_TEMPLATES[id] ?? PERSONA_TEMPLATES.minimal
}
/** Chinese labels used inside the injected block. */
const PERSONA_LABELS = { background: '背景', behavior: '行为', appearance: '外貌' }

/**
 * Read the three front-matter fields this plugin understands.
 * The body is deliberately not parsed: role libraries in this house have
 * housekeeping rules in `##` sections that must never become a persona card.
 * @param {string} source - file body.
 * @returns {{ id?: string, name?: string, description?: string }} the fields present.
 */
function parseRoleFrontMatter(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)
  if (match === null) return {}
  const out = {}
  for (const line of match[1].split(/\r?\n/)) {
    const at = line.indexOf(':')
    if (at <= 0) continue
    const key = line.slice(0, at).trim()
    if (key !== 'id' && key !== 'name' && key !== 'description') continue
    let value = line.slice(at + 1).trim()
    if (value.startsWith('"') && value.endsWith('"') && value.length > 2) value = value.slice(1, -1)
    if (value !== '') out[key] = value
  }
  return out
}

/** @param {string} source @returns {string} the first prose line under the title. */
function firstProseLine(source) {
  const body = source.replace(/^---[\s\S]*?---/, '')
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    return trimmed.slice(0, 80)
  }
  return ''
}

// ── 外部源导入（0.7）：SillyTavern 角色卡 V2/V3 + Agent Skills SKILL.md ──────
//
// 两个外部源都映射成一张人设卡：字段对得上就搬，对不上的留在 source 里，
// 不静默丢。映射规则写死在这两个函数里，改规则 = 改这里 = 发版。

/**
 * Parse a SillyTavern character card (V1 flat, V2/V3 nested under `data`).
 *
 * V2 wraps the V1 fields in `{ spec: 'chara_card_v2', data: { … } }`; V3 does
 * the same with `chara_card_v3`. A card without `spec` is V1 and its fields
 * sit at the top level. Both shapes come out of the same function.
 *
 * @param {unknown} raw - parsed JSON of the card file.
 * @returns {{ name: string, description: string, personality: string, scenario: string, firstMes: string, mesExample: string, tags: string[], creator: string, version: string, spec: string }|null} the card, or null when unusable.
 */
function parseTavernCard(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const nested = raw.data !== null && typeof raw.data === 'object' ? raw.data : raw
  const name = text(nested.name)
  if (name === '') return null
  const tags = Array.isArray(nested.tags) ? nested.tags.map(text).filter((tag) => tag !== '').slice(0, 12) : []
  return {
    name: name.slice(0, 60),
    description: text(nested.description),
    personality: text(nested.personality),
    scenario: text(nested.scenario),
    firstMes: text(nested.first_mes),
    mesExample: text(nested.mes_example),
    tags,
    creator: text(nested.creator),
    version: text(nested.character_version),
    spec: text(raw.spec) || 'chara_card_v1',
  }
}

/**
 * Read a character card embedded in a PNG's tEXt chunks.
 *
 * The spec puts the JSON in a `chara` chunk (base64, V2) or a `ccv3` chunk
 * (base64, V3); some older cards carry it plain in `chara`. A PNG is a series
 * of chunks, each `length(4) type(4) data(length) crc(4)`; only the tEXt/iTXt
 * chunks matter and only the ones named above.
 *
 * @param {Buffer} bytes - the whole PNG file.
 * @returns {object|null} the parsed card, or null when none is embedded.
 */
function parseTavernPng(bytes) {
  if (bytes.length < 8 || bytes.readUInt32BE(0) !== 0x89504e47) return null
  let offset = 8
  /** @type {Record<string, string>} */
  const chunks = {}
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.slice(offset + 4, offset + 8).toString('latin1')
    const dataStart = offset + 8
    if (dataStart + length > bytes.length) break
    if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
      // tEXt: keyword\0text; iTXt/zTXt carry compression we do not decode here.
      const data = bytes.slice(dataStart, dataStart + length)
      if (type === 'tEXt') {
        const zero = data.indexOf(0)
        if (zero > 0) chunks[data.slice(0, zero).toString('latin1')] = data.slice(zero + 1).toString('utf8')
      }
    }
    offset = dataStart + length + 4
  }
  for (const key of ['chara', 'ccv3']) {
    const value = chunks[key]
    if (value === undefined) continue
    try {
      const decoded = Buffer.from(value, 'base64').toString('utf8')
      return JSON.parse(decoded)
    } catch {
      // a chunk that is not base64 JSON is skipped; the next key may still work
    }
  }
  return null
}

/**
 * Parse an Agent Skills SKILL.md: YAML frontmatter plus the Markdown body.
 *
 * Frontmatter keys follow the spec: `name` and `description` are required,
 * `license`/`compatibility`/`metadata`/`allowed-tools` are optional. The body
 * is the instruction text a client would load.
 *
 * @param {string} source - the SKILL.md text.
 * @returns {{ name: string, description: string, license: string, body: string }|null} the skill, or null when unusable.
 */
function parseSkillDocument(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source)
  if (match === null) return null
  const front = match[1]
  const body = match[2].trim()
  /** @type {Record<string, string>} */
  const meta = {}
  let currentKey = ''
  for (const line of front.split(/\r?\n/)) {
    const at = line.indexOf(':')
    if (at <= 0) {
      // a continuation line of the previous key's value
      if (currentKey !== '' && line.startsWith('  ')) meta[currentKey] += `\n${line.trim()}`
      continue
    }
    const key = line.slice(0, at).trim()
    let value = line.slice(at + 1).trim()
    if (value.startsWith('"') && value.endsWith('"') && value.length > 2) value = value.slice(1, -1)
    if (value.startsWith("'") && value.endsWith("'") && value.length > 2) value = value.slice(1, -1)
    meta[key] = value
    currentKey = value === '' ? key : ''
  }
  const name = text(meta.name)
  const description = text(meta.description)
  if (name === '' || description === '') return null
  return {
    name: name.slice(0, 60),
    description: description.slice(0, 1024),
    license: text(meta.license),
    body: body.slice(0, 12000),
  }
}

/**
 * Map one external source onto the persona-card shape.
 *
 * Every mapping lands in a known section key; a source field with no home
 * stays in `source` so the preview can show what was dropped. The template is
 * chosen by what the card is: a tavern card with roleplay fields becomes a
 * cosplay card, a skill document becomes an expert card.
 *
 * @param {{ kind: string, card?: object, skill?: object }} parsed - the parsed source.
 * @returns {{ name: string, description: string, template: string, sections: Record<string, { on: boolean, text: string }>, source: object }} the card draft.
 */
function mapExternalSource(parsed) {
  if (parsed.kind === 'tavern') {
    const card = parsed.card
    const sections = {}
    const source = { kind: 'tavern', spec: card.spec, creator: card.creator, version: card.version, tags: card.tags }
    if (card.description !== '') sections.identity = { on: true, text: card.description.slice(0, 800) }
    if (card.personality !== '') sections.persona = { on: true, text: card.personality.slice(0, 500) }
    const speech = [card.mesExample].filter((part) => part !== '').join('\n\n')
    if (speech !== '') sections.speech = { on: true, text: speech.slice(0, 500) }
    if (card.scenario !== '') sections.scene = { on: true, text: card.scenario.slice(0, 200) }
    if (card.firstMes !== '') sections.lore = { on: false, text: card.firstMes.slice(0, 1500) }
    // parseTavernCard already renamed the fields to camelCase, so the drop
    // list checks the renamed keys plus the raw ones a V1 card carries.
    source.dropped = Object.entries(card)
      .filter(([key]) => !['name', 'description', 'personality', 'scenario', 'firstMes', 'mesExample', 'tags', 'creator', 'version', 'spec', 'data', 'spec_version', 'creator_notes', 'system_prompt', 'post_history_instructions', 'alternate_greetings', 'character_book', 'extensions'].includes(key))
      .map(([key]) => key)
    return { name: card.name, description: card.description.slice(0, 200), template: 'cosplay', sections, source }
  }
  // kind === 'skill'
  const skill = parsed.skill
  const sections = {
    role: { on: true, text: skill.description.slice(0, 300) },
    knowledge: { on: true, text: skill.body.slice(0, 300) },
    voice: { on: true, text: skill.body.slice(0, 300) },
  }
  // The body is the whole instruction; put it where a card can carry it and
  // keep the rest out of the always-on budget.
  sections.lore = { on: false, text: skill.body.slice(0, 1500) }
  return {
    name: skill.name,
    description: skill.description.slice(0, 200),
    template: 'expert',
    sections,
    source: { kind: 'skill', license: skill.license, bodyChars: skill.body.length },
  }
}

/**
 * Where one card's media lives: <DSH_HOME>/agent-switch/media/<persona-id>/.
 *
 * @param {string} personaId - the card's id.
 * @returns {string} the directory.
 */
function mediaRoot(personaId) {
  return join(dshHome(), 'agent-switch', 'media', idOf(personaId))
}

/** The extension a data URL carries, or '' when it is not a known image. */
function dataUrlType(dataUrl) {
  const match = /^data:(image\/[a-z+.-]+|video\/webm);base64,/.exec(dataUrl)
  if (match === null) return ''
  const subtype = match[1].includes('/') ? match[1].split('/')[1].split(';')[0] : match[1].split(';')[0]
  for (const [ext, type] of Object.entries(MEDIA_TYPES)) {
    if (type === `image/${subtype}` || type === `video/${subtype}`) return ext
  }
  return subtype === 'svg+xml' ? '.svg' : subtype === 'apng' ? '.apng' : ''
}

/** The file name one card's slot currently points at, or null. */
function mediaFileOf(personaId, slot) {
  const persona = personas[personaId]
  return persona?.media?.[slot] ?? null
}

/**
 * Store one card's image and record its name.
 *
 * @param {string} personaId - the card's id.
 * @param {string} slot - one of MEDIA_SLOTS.
 * @param {string} dataUrl - the image as a data URL.
 * @returns {Promise<{ status?: number, error?: string, file?: string }>} the outcome.
 */
const MEDIA_MAX_BYTES = 2 * 1024 * 1024
/** One Live2D model file: textures and moc3 run bigger than a slot image. */
const LIVE2D_MAX_FILE_BYTES = 16 * 1024 * 1024
/** Settings-endpoint body ceiling: a whole Live2D model folder in one request. */
const LIVE2D_BODY_LIMIT = 48 * 1024 * 1024

async function storeMedia(personaId, slot, dataUrl) {
  const extension = dataUrlType(dataUrl)
  if (extension === '') return { status: 400, error: 'only png, jpeg, webp, gif, avif or svg' }
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  let body
  try {
    body = Buffer.from(base64, 'base64')
  } catch {
    return { status: 400, error: 'unreadable image data' }
  }
  if (body.length === 0) return { status: 400, error: 'empty image' }
  if (body.length > MEDIA_MAX_BYTES) {
    return { status: 413, error: `image is over ${Math.round(MEDIA_MAX_BYTES / 1024 / 1024)} MB` }
  }
  const root = mediaRoot(personaId)
  const directory = DIRECTORY_SLOTS.has(slot)
  const existing = mediaFileOf(personaId, slot)
  const folder = directory ? (existing ?? `${slot}-${Date.now().toString(36)}`) : ''
  const file = directory ? join(folder, `${slot}${extension}`) : `${slot}${extension}`
  const target = directory ? join(root, folder, `${slot}${extension}`) : join(root, file)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, body)
  // One file per slot: whatever the card pointed at before is gone. The caller
  // owns the state, so this only reports what it wrote and what it replaced.
  const replaced = mediaFileOf(personaId, slot)
  if (replaced !== null && replaced !== (directory ? folder : file)) {
    try {
      await rm(join(root, replaced), { recursive: directory, force: true })
    } catch {
      /* the old file is already gone */
    }
  }
  return { file: directory ? folder : file, replaced }
}

/** One card's image ceiling; the route refuses more than this. */

/** One media slot: a file name inside the persona's media directory. */
const MEDIA_SLOTS = ['avatar', 'full', 'card', 'anim', 'live2d']

/** Slots that hold a directory of files rather than one image. */
const DIRECTORY_SLOTS = new Set(['live2d'])

/** Image types the media route serves, with the content type each one gets. */
const MEDIA_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  // Transparent motion: webm carries alpha, apng animates, gif is the fallback.
  '.webm': 'video/webm',
  '.apng': 'image/apng',
  // Live2D model files (a directory slot serves these by relative path).
  '.moc3': 'application/octet-stream',
  '.pmx': 'application/octet-stream',
  '.json': 'application/json',
  '.physics3.json': 'application/json',
  '.motion3.json': 'application/json',
  '.exp3.json': 'application/json',
  '.model3.json': 'application/json',
}

/**
 * Recover one card's media block.
 *
 * Only file names survive: the directory is owned by this plugin, so a stored
 * value can name a file and nothing else.
 *
 * @param {unknown} raw - the stored media block.
 * @returns {Record<string, string | null>} a detached block.
 */
function cleanMedia(raw) {
  const source = raw !== null && typeof raw === 'object' ? raw : {}
  const out = {}
  for (const slot of MEDIA_SLOTS) {
    const value = text(source[slot])
    out[slot] = value === '' ? null : value
  }
  return out
}

/**
 * Merge an incoming media block onto what a card already had.
 *
 * A slot the incoming block leaves out keeps its old name; a slot it names as
 * null or '' is cleared. Only the names travel — the files live on disk.
 *
 * @param {object | undefined} previous - what the card already had.
 * @param {unknown} incoming - what the request carries.
 * @returns {Record<string, string | null>} the merged block.
 */
function mergeMedia(previous, incoming) {
  const merged = cleanMedia(previous)
  const source = incoming !== null && typeof incoming === 'object' ? incoming : {}
  for (const slot of MEDIA_SLOTS) {
    if (!Object.hasOwn(source, slot)) continue
    merged[slot] = text(source[slot]) === '' ? null : text(source[slot])
  }
  return merged
}

/** One stored persona card, recovered defensively. */
/**
 * One lorebook entry, recovered defensively.
 *
 * An entry is a keyword trigger plus the settings text it injects when one of
 * its keys appears in the conversation. `constant` entries inject every step
 * regardless of keys; `hits` counts how many times the entry fired, so the
 * page can show which entries earn their tokens.
 *
 * @param {unknown} raw - the stored entry.
 * @returns {{ id: string, name: string, keys: string[], content: string, constant: boolean, hits: number, enabled: boolean }|null} the entry, or null when unusable.
 */
function cleanLoreEntry(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const id = idOf(raw.id)
  if (id === '') return null
  const keys = Array.isArray(raw.keys) ? [...new Set(raw.keys.map(text).filter((key) => key !== ''))].slice(0, 32) : []
  const content = text(raw.content).slice(0, 4000)
  const constant = raw.constant === true
  // An entry with nothing to trigger on and nothing to inject is dead weight.
  if (keys.length === 0 && !constant && content === '') return null
  return {
    id,
    name: text(raw.name).slice(0, 60) || id,
    keys,
    content,
    constant,
    hits: Number(raw.hits) || 0,
    enabled: raw.enabled !== false,
  }
}

function cleanPersona(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const id = idOf(raw.id)
  if (id === '') return null
  const template = templateOf(text(raw.template))
  const sections = {}
  const stored = raw.sections !== null && typeof raw.sections === 'object' ? raw.sections : {}
  for (const spec of [...sectionsOf(template), ...extraSectionsOf(stored, template)]) {
    const section = stored[spec.key]
    if (section === null || typeof section !== 'object') continue
    const body = text(section.text).slice(0, 4000)
    if (body === '') continue
    sections[spec.key] = { on: section.on === true, text: body }
  }
  const roleMd = text(raw.roleMd)
  return {
    id,
    name: text(raw.name).slice(0, 60) || id,
    description: text(raw.description).slice(0, 200),
    template: template.id,
    sections,
    roleMd: roleMd === '' ? null : roleMd,
    media: cleanMedia(raw.media),
    // Where the card came from, when it came from the template market.
    market: raw.market !== null && typeof raw.market === 'object' ? {
      marketId: idOf(raw.market.marketId),
      version: text(raw.market.version) || '',
      file: text(raw.market.file),
      importedAt: text(raw.market.importedAt),
    } : null,
    // Where an externally imported card came from (tavern / skill); the market
    // cards keep `market` instead, so a card carries at most one.
    source: raw.source !== null && typeof raw.source === 'object' ? {
      kind: text(raw.source.kind),
      spec: text(raw.source.spec),
      creator: text(raw.source.creator),
      version: text(raw.source.version),
      license: text(raw.source.license),
      bodyChars: Number(raw.source.bodyChars) || 0,
      path: text(raw.source.path),
      importedAt: text(raw.source.importedAt),
    } : null,
  }
}

/** Labels for sections that exist outside any one template (mixed cards). */
const EXTRA_SECTION_LABELS = {
  knowledge: '知道什么 / 不擅长什么',
  voice: '表达风格',
  guardrail: '不确定与核实',
  lore: '背景与经历',
  brief: '一句话',
  tone: '口吻补充',
  identity: '身份与外形',
  persona: '性格与关系',
  speech: '说话方式（可含示例对话）',
  scene: '开场处境',
  bounds: '边界',
  role: '角色与资历',
  examples: '示例对话',
  background: '背景',
  extra: '未归类',
}

/** The label a section gets in the injected text. */
function specLabel(template, key) {
  const spec = SPEC_BY_KEY.get(key)
  if (spec !== undefined) return spec.label
  return EXTRA_SECTION_LABELS[key] ?? key
}


/**
 * Render the persona block a session sees. Only enabled, non-empty sections
 * are included, so the default card costs one short line.
 * @param {object | undefined} persona - the card.
 * @returns {string} the prompt text, or '' when nothing is enabled.
 */
function personaText(persona) {
  if (persona === undefined) return ''
  const lines = []
  const template = templateOf(persona.template)
  for (const [key, section] of Object.entries(persona.sections ?? {})) {
    if (section === undefined || section.on !== true) continue
    const body = text(section.text)
    if (body === '') continue
    if (key === 'brief') lines.push(`角色：${persona.name}。${body}`)
    else lines.push(`${specLabel(template, key)}：${body}`)
  }
  return lines.join('\n')
}

/** One stored custom preset, recovered defensively. */
function cleanPreset(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const id = idOf(raw.id)
  if (id === '') return null
  const presetName = text(raw.name)
  if (presetName === '') return null
  const tools = Array.isArray(raw.tools) ? [...new Set(raw.tools.map(text).filter((key) => TOOL_KEYS.has(key)))] : []
  return { id, name: presetName.slice(0, 60), description: text(raw.description).slice(0, 200), tools }
}

/** A stored state document with every field recovered defensively. */
function cleanPresetOverride(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const name = text(raw.name)
  if (name === '') return null
  const tools = Array.isArray(raw.tools) ? [...new Set(raw.tools.map(text).filter((key) => TOOL_KEYS.has(key)))] : []
  return { name: name.slice(0, 60), description: text(raw.description).slice(0, 200), tools }
}

function cleanState(raw) {
  const source = raw !== null && typeof raw === 'object' ? raw : {}
  const workspaces = {}
  const stored = source.workspaces !== null && typeof source.workspaces === 'object' ? source.workspaces : {}
  for (const [path, entry] of Object.entries(stored)) {
    const key = pathKey(path)
    if (key === '' || entry === null || typeof entry !== 'object') continue
    // Version 1 stored the selection itself; version 2 nests it under `model`.
    const model = cleanSelection(entry.model ?? entry)
    const agentPreset = text(entry.agentPreset ?? entry.preset)
    const permissionPreset = text(entry.permissionPreset)
    const persona = idOf(entry.persona)
    // Auto-binding is a per-workspace switch: on binds the new session to the
    // agent the workspace's directory names, the way dsh-auto-bind does it.
    const autoBind = entry.autoBind === true
    // Workspace tidy is a per-workspace switch: on injects the workspace-tidy
    // skill into the new sessions' system prompt.
    const tidy = entry.tidy === true
    if (model === null && agentPreset === '' && permissionPreset === '' && persona === '' && !autoBind && !tidy) continue
    workspaces[key] = {
      model,
      agentPreset: agentPreset === '' ? null : agentPreset,
      permissionPreset: permissionPreset === '' ? null : permissionPreset,
      persona: persona === '' ? null : persona,
      autoBind,
      tidy,
    }
  }
  const presets = {}
  const storedPresets = source.presets !== null && typeof source.presets === 'object' ? source.presets : {}
  for (const raw2 of Object.values(storedPresets)) {
    const preset = cleanPreset(raw2)
    if (preset !== null && presets[preset.id] === undefined) presets[preset.id] = preset
  }
  const personas = {}
  const storedPersonas = source.personas !== null && typeof source.personas === 'object' ? source.personas : {}
  for (const raw3 of Object.values(storedPersonas)) {
    const persona = cleanPersona(raw3)
    if (persona !== null && personas[persona.id] === undefined) personas[persona.id] = persona
  }
  // Lorebook entries: keyword-triggered settings. An entry with no keys and no
  // constant flag is dead weight, so it is dropped; a constant entry always
  // injects. `hits` is the measured trigger count, kept across restarts.
  const lorebook = {}
  const storedLore = source.lorebook !== null && typeof source.lorebook === 'object' ? source.lorebook : {}
  for (const raw4 of Object.values(storedLore)) {
    const entry = cleanLoreEntry(raw4)
    if (entry !== null && lorebook[entry.id] === undefined) lorebook[entry.id] = entry
  }
  const presetOverrides = {}
  const storedOverrides = source.presetOverrides !== null && typeof source.presetOverrides === 'object' ? source.presetOverrides : {}
  for (const [rawId, raw2] of Object.entries(storedOverrides)) {
    const id = idOf(rawId)
    if (id === '' || OFFICIAL_PRESET_IDS.has(id) || presets[id] !== undefined) continue
    const override = cleanPresetOverride(raw2)
    if (override !== null && presetOverrides[id] === undefined) presetOverrides[id] = override
  }
  const deletedPresets = {}
  const storedDeleted = source.deletedPresets !== null && typeof source.deletedPresets === 'object' ? source.deletedPresets : {}
  for (const [rawId, raw2] of Object.entries(storedDeleted)) {
    const id = idOf(rawId)
    if (id === '' || OFFICIAL_PRESET_IDS.has(id) || presets[id] !== undefined) continue
    deletedPresets[id] = {
      name: text(raw2?.name).slice(0, 60),
      deletedAt: text(raw2?.deletedAt),
    }
  }
  return {
    version: STATE_VERSION,
    enabled: source.enabled !== false,
    workspaces,
    presets,
    presetOverrides,
    deletedPresets,
    personas,
    lorebook,
  }
}

/**
 * Serialize the state document exactly as it is written to disk.
 * @param {object} state - in-memory state.
 * @returns {object} the durable form.
 */
function serializeState(state) {
  return {
    version: STATE_VERSION,
    enabled: state.enabled !== false,
    workspaces: { ...state.workspaces },
    presets: { ...state.presets },
    presetOverrides: { ...(state.presetOverrides ?? {}) },
    deletedPresets: { ...(state.deletedPresets ?? {}) },
    personas: { ...state.personas },
    lorebook: { ...state.lorebook },
  }
}

/**
 * One template-market entry, recovered defensively.
 *
 * A market file is a persona card plus market metadata (id, version, author,
 * license, tag). The card fields go through the same `cleanPersona` a saved
 * card goes through, so a market file cannot smuggle a section past the table.
 *
 * @param {unknown} raw - parsed JSON of one market file.
 * @returns {object|null} the entry, or null when it is not usable.
 */
function cleanMarketEntry(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const persona = cleanPersona(raw)
  if (persona === null) return null
  return {
    ...persona,
    marketId: idOf(raw.marketId ?? raw.id) || persona.id,
    version: text(raw.version) || '0.0.0',
    author: text(raw.author).slice(0, 60),
    license: text(raw.license).slice(0, 40) || 'MIT',
    tag: text(raw.tag).slice(0, 40),
    hint: text(raw.hint).slice(0, 200),
    // An optional avatar: a data URL or a path the market file carries, shown
    // on the big card. Empty string when the file has none.
    avatar: text(raw.avatar).slice(0, 400000),
    // Whether the entry ships scripts (an Agent Skills folder with scripts/,
    // or a card that declares a script field). The big card flags it.
    scripts: raw.scripts !== undefined && raw.scripts !== null ? raw.scripts : null,
  }
}

/**
 * List the bundled market: every usable `market/*.json`, newest version first.
 *
 * A file that fails to parse is skipped with a log line, never fatal — the
 * market page shows what is usable and the bad file does not take the page
 * with it.
 *
 * @returns {Promise<object[]>} entries, each `{ entry, file }`.
 */
async function listMarket() {
  let names
  try {
    names = await readdir(MARKET_DIR)
  } catch {
    return []
  }
  const entries = []
  for (const file of names.sort()) {
    if (!file.endsWith('.json')) continue
    let raw
    try {
      raw = JSON.parse(await readFile(join(MARKET_DIR, file), 'utf8'))
    } catch (error) {
      continue // a bad file is skipped, not fatal
    }
    const entry = cleanMarketEntry(raw)
    if (entry === null) continue
    entries.push({ entry, file })
  }
  // Newest version first, so the list opens with what was published last.
  const compare = (a, b) => {
    const va = a.entry.version.split('.').map((part) => Number.parseInt(part, 10) || 0)
    const vb = b.entry.version.split('.').map((part) => Number.parseInt(part, 10) || 0)
    for (let i = 0; i < 3; i += 1) {
      const diff = (vb[i] ?? 0) - (va[i] ?? 0)
      if (diff !== 0) return diff
    }
    return a.entry.marketId.localeCompare(b.entry.marketId)
  }
  return entries.sort(compare)
}

/**
 * Read one JSON request body, bounded.
 * @param {import('node:http').IncomingMessage} req - the request.
 * @returns {Promise<unknown>} the parsed body.
 */
async function readJsonBody(req, limit = BODY_LIMIT) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new Error('request body too large')
    chunks.push(chunk)
  }
  const body = Buffer.concat(chunks).toString('utf8').trim()
  return body === '' ? {} : JSON.parse(body)
}

/**
 * Send one JSON answer.
 * @param {import('node:http').ServerResponse} res - the response.
 * @param {number} code - HTTP status.
 * @param {unknown} payload - JSON body.
 */
function sendJson(res, code, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/**
 * Mount the per-workspace defaults seam.
 * @param {import('@deepseek-ai/cordis').Context} ctx - host context.
 * @param {{ routePrefix?: string, stateFile?: string }} [config] - row configuration.
 */
export function apply(ctx, config = {}) {
  const configuredPrefix = typeof config.routePrefix === 'string' && config.routePrefix.trim() !== ''
    ? config.routePrefix.trim()
    : DEFAULT_PREFIX
  const prefix = `/${configuredPrefix.replace(/^\/+|\/+$/g, '')}`
  const stateFile = typeof config.stateFile === 'string' && config.stateFile.trim() !== ''
    ? config.stateFile.trim()
    : join(dshHome(), 'agent-switch.json')

  /** @type {{ version: number, enabled: boolean, workspaces: Record<string, { model: object|null, agentPreset: string|null, permissionPreset: string|null }>, presets: Record<string, { id: string, name: string, description: string, tools: string[] }> }} */
  let state = { version: STATE_VERSION, enabled: true, workspaces: {}, presets: {}, presetOverrides: {}, deletedPresets: {}, personas: {}, lorebook: {} }
  let saving = Promise.resolve()

  const ready = (async () => {
    try {
      const raw = await readFile(stateFile, 'utf8')
      state = cleanState(JSON.parse(raw))
      ctx.logger?.info?.(
        `[agent-switch] loaded ${stateFile} (${Object.keys(state.workspaces).length} workspace(s), `
        + `${Object.keys(state.presets).length} preset(s), enabled=${state.enabled})`,
      )
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        ctx.logger?.warn?.(`[agent-switch] could not read ${stateFile}: ${error?.message ?? error}`)
      }
    }
  })()

  /** Durably replace the state document. */
  async function persist() {
    const snapshot = serializeState(state)
    saving = saving.then(async () => {
      await mkdir(dirname(stateFile), { recursive: true })
      const temporary = `${stateFile}.${process.pid}.tmp`
      await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
      await rename(temporary, stateFile)
    })
    await saving
  }

  /**
   * Find the stored entry for a directory, trying its canonical spelling too.
   * @param {string} directory - a Session header cwd.
   * @returns {Promise<object | null>} the stored entry.
   */
  async function lookup(directory) {
    const direct = state.workspaces[pathKey(directory)]
    if (direct !== undefined) return direct
    let canonical = ''
    try {
      canonical = await realpath(directory)
    } catch {
      return null
    }
    return state.workspaces[pathKey(canonical)] ?? null
  }

  /** @returns {Array<{ path: string, title: string }>} the registered Workspaces. */
  function workspaceRows() {
    // The registry stores the canonical directory; `list()` is synchronous.
    const registry = ctx.get('workspaceRegistry')
    if (registry === undefined) return []
    try {
      return registry.list().map((workspace) => ({ path: String(workspace.path), title: String(workspace.title) }))
    } catch (error) {
      ctx.logger?.warn?.(`[agent-switch] workspace list failed: ${error?.message ?? error}`)
      return []
    }
  }

  // ── Hand-made presets: register with the preset registry ──────────────────
  /** The live cards, so the module-level media helper can read one. */
  personas = state.personas

  /** @type {Map<string, () => Promise<void>>} preset id → disposer. */
  const registered = new Map()
  /** Native definitions captured before this process first overrode a local preset. */
  const basePresetConfigs = new Map()
  /** Original configs kept in memory so a deletion can be undone before the next restart. */
  const deletedPresetConfigs = new Map()
  const appliedOverrides = new Set()
  const appliedDeleted = new Set()
  /** @type {Map<string, () => void>} session id → persona section disposer. */
  const personaDisposers = new Map()
  /** Session id → the workspace-tidy section disposer, same ownership as personas. */
  const tidyDisposers = new Map()
  /**
   * Session ids whose workspace has the tidy switch on but whose section has
   * not been registered yet. The section is registered at the first
   * `agent/pre-step`, not at `agent/created`: a section registered during
   * creation lands in a layer the first assembly has already read, so it
   * never shows up. pre-step runs after the services are live and before the
   * prompt is assembled, which is the earliest point that still makes it in.
   */
  const tidyPending = new Set()

  /**
   * Session ids whose workspace has a persona card but whose section has not
   * been registered yet — same pre-step route as tidyPending.
   */
  const personaPending = new Map()

  /**
   * Register one stored preset with the registry.
   * @param {{ id: string, name: string, description: string, tools: string[] }} preset - stored preset.
   * @returns {Promise<string | undefined>} an activation diagnostic, if it failed.
   */
  async function registerPreset(preset) {
    const registry = ctx.get('agentPresets')
    if (registry === undefined) return 'agent preset registry unavailable'
    const previous = registered.get(preset.id)
    if (previous !== undefined) {
      registered.delete(preset.id)
      try { await previous() } catch { /* already gone */ }
    }
    try {
      const dispose = await registry.register({
        id: preset.id,
        name: preset.name,
        description: preset.description === '' ? undefined : preset.description,
        plugins: presetRows(preset.tools),
      })
      registered.set(preset.id, dispose)
      return undefined
    } catch (error) {
      const reason = String(error?.message ?? error)
      ctx.logger?.warn?.(`[agent-switch] preset ${preset.id} could not be registered: ${reason}`)
      return reason
    }
  }

  /** Register every stored preset (idempotent). */
  async function registerAll() {
    await ready
    for (const preset of Object.values(state.presets)) await registerPreset(preset)
  }

  /** Mark a replaced/removed registry record's live generation for cleanup. */
  function retirePresetRecord(record) {
    const generation = record?.generation
    if (generation === undefined || generation === null) return
    generation.retired = true
    try {
      const registry = ctx.get('agentPresets')
      const collected = registry?.collect?.(generation)
      if (collected !== undefined && typeof collected.catch === 'function') collected.catch(() => {})
    } catch {
      /* best effort only */
    }
  }

  /** A preset owned by a local bundle: not a DSH product preset and not our wd- custom one. */
  function isEditableLocalPreset(id) {
    return id !== '' && !OFFICIAL_PRESET_IDS.has(id) && state.presets[id] === undefined
  }

  /**
   * Replace a local preset's definition in the registry with our override:
   * name/description/tool set change; custom persona rows and unknown plugins
   * are preserved verbatim. Active sessions keep their old generation.
   */
  async function applyPresetOverride(id, override, force = false) {
    const registry = ctx.get('agentPresets')
    if (registry?.definitions === undefined) return false
    if (OFFICIAL_PRESET_IDS.has(id) || state.presets[id] !== undefined) return false
    if (!force && appliedOverrides.has(id)) return true
    let base = basePresetConfigs.get(id)
    const record = registry.definitions.get(id)
    if (base === undefined) {
      if (record === undefined) return false
      base = record.config
      basePresetConfigs.set(id, base)
    }
    const next = {
      ...base,
      name: override.name,
      ...(override.description === undefined || override.description === '' ? {} : { description: override.description }),
      plugins: syncPresetPlugins(base.plugins, override.tools),
    }
    if (record !== undefined) {
      registry.definitions.delete(id)
      retirePresetRecord(record)
    }
    await registry.register(next)
    appliedOverrides.add(id)
    ctx.logger?.info?.(`[agent-switch] local preset ${id} overridden`)
    return true
  }

  /** Remove a local preset from the live registry (its source bundle stays untouched). */
  async function removePresetFromRegistry(id) {
    const registry = ctx.get('agentPresets')
    if (registry?.definitions === undefined) return false
    if (!isEditableLocalPreset(id)) return false
    if (appliedDeleted.has(id)) return true
    const record = registry.definitions.get(id)
    if (record === undefined) return false
    registry.definitions.delete(id)
    retirePresetRecord(record)
    appliedDeleted.add(id)
    ctx.logger?.info?.(`[agent-switch] local preset ${id} removed`)
    return true
  }

  /** Re-apply persisted local-preset overrides/deletions after their bundles have registered. */
  async function applyPresetOverridesOnce() {
    for (const id of Object.keys(state.deletedPresets ?? {})) {
      if (state.presets[id] !== undefined || OFFICIAL_PRESET_IDS.has(id)) continue
      if (appliedDeleted.has(id)) continue
      try { await removePresetFromRegistry(id) } catch (error) {
        ctx.logger?.warn?.(`[agent-switch] could not remove preset ${id}: ${error?.message ?? error}`)
      }
    }
    for (const [id, override] of Object.entries(state.presetOverrides ?? {})) {
      if (state.deletedPresets?.[id] !== undefined) continue
      if (state.presets[id] !== undefined || OFFICIAL_PRESET_IDS.has(id)) continue
      if (appliedOverrides.has(id)) continue
      try { await applyPresetOverride(id, override) } catch (error) {
        ctx.logger?.warn?.(`[agent-switch] could not override preset ${id}: ${error?.message ?? error}`)
      }
    }
  }

  /** The registry can gain rows after this plugin starts; retry briefly. */
  function schedulePresetOverrides() {
    void ready.then(() => {
      for (const delay of [0, 200, 800, 2000, 5000]) {
        const timer = setTimeout(() => {
          void applyPresetOverridesOnce().catch((error) => {
            ctx.logger?.warn?.(`[agent-switch] local preset overrides failed: ${error?.message ?? error}`)
          })
        }, delay)
        timer.unref?.()
      }
    })
  }

  /**
   * Roster rows plus the catalogue tool keys each present preset currently
   * carries, so the page can pre-check the editor of a local preset.
   * @returns {Promise<Array<{ id: string, name?: string, description?: string, broken?: string, tools: string[] }>>} the roster.
   */
  async function presetRowsOfRoster() {
    const registry = ctx.get('agentPresets')
    if (registry === undefined) return []
    try {
      const rows = await registry.list()
      const definitions = registry.definitions
      return rows.map((row) => {
        const plugins = definitions?.get?.(row.id)?.config?.plugins
        return {
          ...row,
          tools: plugins === undefined ? [] : toolKeysOfPlugins(plugins),
        }
      })
    } catch (error) {
      ctx.logger?.warn?.(`[agent-switch] preset roster failed: ${error?.message ?? error}`)
      return []
    }
  }

  /** @returns {{ options: Array<{ value: string, name: string, description?: string }>, defaultPreset?: string }} the permission catalogue. */
  function permissionCatalog() {
    const service = ctx.get('permissionPresets')
    if (service === undefined) return { options: [] }
    try {
      const catalog = service.catalog()
      return { options: Array.isArray(catalog?.options) ? catalog.options : [], defaultPreset: catalog?.defaultPreset }
    } catch (error) {
      ctx.logger?.warn?.(`[agent-switch] permission catalogue failed: ${error?.message ?? error}`)
      return { options: [] }
    }
  }

  /** @returns {Promise<Array<{ id: string, name: string, description: string, path: string }>>} ROLE.md cards on disk. */
  async function roleLibrary() {
    const root = join(dshHome(), 'roles')
    let entries = []
    try {
      entries = await readdir(root, { withFileTypes: true })
    } catch {
      return []
    }
    const out = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const file = join(root, entry.name, 'ROLE.md')
      try {
        const source = await readFile(file, 'utf8')
        const meta = parseRoleFrontMatter(source)
        out.push({
          id: idOf(meta.id ?? '') || idOf(entry.name),
          name: text(meta.name) || entry.name,
          description: text(meta.description) || firstProseLine(source),
          path: file,
        })
      } catch {
        /* this directory carries no ROLE.md */
      }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  }

  /** @returns {unknown} the payload the settings page reads. */
  async function snapshot() {
    try { await applyPresetOverridesOnce() } catch (error) {
      ctx.logger?.warn?.(`[agent-switch] local preset overrides failed: ${error?.message ?? error}`)
    }
    const rows = workspaceRows()
    const seen = new Set()
    const workspaces = rows.map((workspace) => {
      const key = pathKey(workspace.path)
      seen.add(key)
      const entry = state.workspaces[key]
      return {
        path: workspace.path,
        title: workspace.title,
        settings: entry?.model ?? null,
        agentPreset: entry?.agentPreset ?? null,
        permissionPreset: entry?.permissionPreset ?? null,
        persona: entry?.persona ?? null,
        autoBind: entry?.autoBind === true,
        tidy: entry?.tidy === true,
      }
    })
    // A stored directory that is no longer registered still shows, so its
    // setting can be cleared instead of lingering invisibly.
    for (const [key, entry] of Object.entries(state.workspaces)) {
      if (seen.has(key)) continue
      workspaces.push({
        path: key,
        title: '',
        settings: entry.model ?? null,
        agentPreset: entry.agentPreset ?? null,
        permissionPreset: entry.permissionPreset ?? null,
        persona: entry.persona ?? null,
        autoBind: entry.autoBind === true,
        tidy: entry.tidy === true,
      })
    }
    let deploymentDefault = null
    try {
      deploymentDefault = cleanSelection(ctx.get('agentDefaultModel')?.currentSelection())
    } catch {
      deploymentDefault = null
    }
    const permissions = permissionCatalog()
    return {
      ok: true,
      enabled: state.enabled,
      workspaces,
      deploymentDefault,
      agentPresets: await presetRowsOfRoster(),
      permissionPresets: permissions.options,
      permissionDefault: permissions.defaultPreset ?? null,
      myPresets: Object.values(state.presets),
      personas: Object.values(state.personas).map((persona) => ({
        ...persona,
        media: cleanMedia(persona.media),
      })),
      personaTemplates: Object.values(PERSONA_TEMPLATES).map((template) => ({
        id: template.id,
        name: template.name,
        hint: template.hint,
        total: template.total,
        sections: sectionsOf(template).map((spec) => ({
          key: spec.key, label: spec.label, limit: spec.limit, on: spec.on === true, layer: spec.layer ?? 'L1',
        })),
      })),
      personaLayers: Object.values(PERSONA_LAYERS),
      lorebook: Object.values(state.lorebook),
      roleCandidates: await roleLibrary(),
      presetCatalog: TOOL_CATALOG.map((group) => ({
        group: group.group,
        items: group.items.map((item) => ({ key: item.key, label: item.label })),
      })),
      stateFile,
    }
  }

  /**
   * Apply one settings-page action.
   * @param {unknown} body - parsed request body.
   * @returns {Promise<{ status: number, payload: unknown }>} the answer.
   */
  async function dispatch(body) {
    const action = body !== null && typeof body === 'object' ? String(body.action ?? '') : ''

    /** Read (or create) the entry for one directory. */
    const entryFor = (path) => {
      const key = pathKey(path)
      if (key === '') return null
      const entry = state.workspaces[key] ?? { model: null, agentPreset: null, permissionPreset: null, persona: null, autoBind: false, tidy: false }
      return { key, entry }
    }

    /** Write back one entry, dropping it when nothing is configured. */
    const saveEntry = async (key, entry) => {
      const empty = entry.model === null && entry.agentPreset === null && entry.permissionPreset === null
        && entry.persona === null && entry.autoBind !== true && entry.tidy !== true
      if (empty) delete state.workspaces[key]
      else state.workspaces = { ...state.workspaces, [key]: entry }
      await persist()
    }

    if (action === 'set-enabled') {
      state = { ...state, enabled: body.enabled !== false }
      await persist()
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'set-workspace') {
      const target = entryFor(body.path)
      if (target === null) return { status: 400, payload: { ok: false, error: 'missing workspace path' } }
      if (body.settings === null || body.settings === undefined) {
        target.entry.model = null
      } else {
        const selection = cleanSelection(body.settings)
        if (selection === null) return { status: 400, payload: { ok: false, error: 'invalid model selection' } }
        target.entry.model = selection
      }
      await saveEntry(target.key, target.entry)
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'set-workspace-preset' || action === 'set-workspace-permission'
      || action === 'set-workspace-persona'
      || action === 'set-workspace-autobind'
      || action === 'set-workspace-tidy') {
      const target = entryFor(body.path)
      if (target === null) return { status: 400, payload: { ok: false, error: 'missing workspace path' } }
      const value = text(body.preset ?? body.persona)
      if (action === 'set-workspace-preset') target.entry.agentPreset = value === '' ? null : value
      else if (action === 'set-workspace-permission') target.entry.permissionPreset = value === '' ? null : value
      else if (action === 'set-workspace-autobind') target.entry.autoBind = body.value === true
      else if (action === 'set-workspace-tidy') target.entry.tidy = body.value === true
      else target.entry.persona = idOf(value) === '' ? null : idOf(value)
      await saveEntry(target.key, target.entry)
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'save-persona') {
      const personaName = text(body.name)
      if (personaName === '') return { status: 400, payload: { ok: false, error: 'persona name required' } }
      const requested = idOf(body.id)
      const id = requested === '' ? `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` : requested
      const template = templateOf(text(body.template))
      const incoming = body.sections !== null && typeof body.sections === 'object' ? body.sections : {}
      const sections = {}
      const overs = []
      let total = 0
      for (const spec of [...sectionsOf(template), ...extraSectionsOf(incoming, template)]) {
        const section = incoming[spec.key]
        const bodyText = text(section?.text).slice(0, 4000)
        if (bodyText === '') continue
        if (bodyText.length > spec.limit) {
          overs.push(`${spec.label} ${bodyText.length}/${spec.limit}`)
        }
        total += bodyText.length
        sections[spec.key] = { on: section?.on === true, text: bodyText }
      }
      // A card is re-sent every turn, so past a point it is a cost problem, not
      // a style problem: warn between the guide and the ceiling, refuse above it.
      const alwaysTotal = Object.values(sections)
        .filter((section) => section.on === true)
        .reduce((sum, section) => sum + section.text.length, 0)
      if (alwaysTotal > PERSONA_ALWAYS_LIMIT) {
        return {
          status: 400,
          payload: {
            ok: false,
            error: `打开的段合计 ${alwaysTotal} 字，超过常驻上限 ${PERSONA_ALWAYS_LIMIT}；关掉几段，或把它们留在背景里按需读`,
          },
        }
      }
      if (total > PERSONA_HARD_LIMIT) {
        return {
          status: 400,
          payload: { ok: false, error: `persona text is ${total} characters; the ceiling is ${PERSONA_HARD_LIMIT}` },
        }
      }
      const notes = []
      if (overs.length > 0) notes.push(`有段超出建议长度：${overs.join('、')}（照存，不截断）`)
      if (total > template.total) {
        notes.push(`共 ${total} 字，超过本模板建议的 ${template.total} 字，每轮大约多花 ${Math.round(total / 2)} token；长背景建议按需读取`)
      }
      const over = notes.length === 0 ? undefined : notes.join('；')
      const persona = {
        id,
        name: personaName.slice(0, 60),
        description: text(body.description).slice(0, 200),
        template: template.id,
        sections,
        roleMd: text(body.roleMd) === '' ? null : text(body.roleMd),
        // Images live on disk; the card keeps only their names. A re-save that
        // carries no media keeps what the card already had, so the two blocks
        // merge and an explicitly null slot still clears.
        media: mergeMedia(state.personas[id]?.media, body.media),
      }
      state.personas = { ...state.personas, [id]: persona }
      await persist()
      const answer = await snapshot()
      return { status: 200, payload: over === undefined ? answer : { ...answer, warning: over } }
    }

    if (action === 'delete-persona') {
      const id = idOf(body.id)
      if (id === '' || state.personas[id] === undefined) {
        return { status: 404, payload: { ok: false, error: 'unknown persona' } }
      }
      // Deleting a card also drops its workspace bindings, so keep a copy of the
      // document that still holds them.
      const affected = Object.entries(state.workspaces)
        .filter(([, entry]) => entry.persona === id)
        .map(([path]) => path)
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      try {
        await mkdir(dirname(stateFile), { recursive: true })
        await writeFile(`${stateFile}.bak-${stamp}`, `${JSON.stringify(serializeState(state), null, 2)}\n`, 'utf8')
      } catch (error) {
        ctx.logger?.warn?.(`[agent-switch] could not back the state up: ${error?.message ?? error}`)
      }
      delete state.personas[id]
      // The files go too: a card that no longer exists must not leave a
      // directory behind.
      try {
        await rm(mediaRoot(id), { recursive: true, force: true })
      } catch {
        /* already gone */
      }
      for (const [key, entry] of Object.entries(state.workspaces)) {
        if (entry.persona === id) state.workspaces[key] = { ...entry, persona: null }
      }
      await persist()
      return { status: 200, payload: { ...(await snapshot()), affected } }
    }

    if (action === 'import-role') {
      const root = join(dshHome(), 'roles')
      // The client sends a role id (the pick list offers ids); a full path is
      // still accepted for a caller that has one. Both are checked against the
      // library root, so neither can reach outside it.
      const requested = (() => {
        const direct = text(body.path)
        if (direct !== '') return direct
        const roleId = text(body.roleId)
        return roleId === '' ? '' : join(root, roleId, 'ROLE.md')
      })()
      if (requested === '' || !requested.startsWith(root)) {
        return { status: 400, payload: { ok: false, error: 'path outside the role library' } }
      }
      let source
      try {
        source = await readFile(requested, 'utf8')
      } catch (error) {
        return { status: 404, payload: { ok: false, error: `cannot read ${requested}: ${error?.message ?? error}` } }
      }
      const meta = parseRoleFrontMatter(source)
      const folder = requested.slice(root.length + 1).split(/[\\/]/)[0]
      const personaId = idOf(meta.id ?? '') || idOf(folder)
      const mapped = mapRoleDocument(source)
      const persona = {
        id: personaId,
        name: text(meta.name) || folder,
        description: text(meta.description).slice(0, 200),
        template: mapped.template,
        // Every section the mapping found, so nothing is silently dropped.
        sections: mapped.sections,
        roleMd: requested,
      }
      state.personas = { ...state.personas, [personaId]: persona }
      await persist()
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'import-agents-md') {
      // Import a workspace's AGENTS.md as a persona card: the character-facing
      // sections (identity, speech, persona, creation …) become card sections;
      // the house-rule sections (iron, security, download …) stay out — those
      // belong to AGENTS.md, and the card only carries style. The user's
      // original persona is never destroyed: AGENTS.md keeps its own copy, and
      // the card records the path it came from.
      const requested = text(body.path)
      if (requested === '') return { status: 400, payload: { ok: false, error: 'missing AGENTS.md path' } }
      let source
      try {
        source = await readFile(requested, 'utf8')
      } catch (error) {
        return { status: 404, payload: { ok: false, error: `cannot read ${requested}: ${error?.message ?? error}` } }
      }
      const meta = parseRoleFrontMatter(source)
      const folder = requested.split(/[\\/]/).slice(-2, -1)[0] ?? ''
      const personaId = idOf(body.id) || idOf(meta.id ?? '') || idOf(folder) || `agents-${Date.now().toString(36)}`
      const mapped = mapRoleDocument(source)
      const persona = {
        id: personaId,
        name: text(meta.name) || text(body.name) || folder || personaId,
        description: text(meta.description).slice(0, 200),
        template: mapped.template,
        sections: mapped.sections,
        roleMd: requested,
        source: { kind: 'agents-md', path: requested, importedAt: new Date().toISOString() },
      }
      const replaced = state.personas[personaId] !== undefined
      state.personas = { ...state.personas, [personaId]: persona }
      await persist()
      const answer = await snapshot()
      return {
        status: 200,
        payload: replaced
          ? { ...answer, warning: `已覆盖同名卡「${persona.name}」（来自 ${requested}）` }
          : answer,
      }
    }

    if (action === 'save-live2d') {
      // Store a Live2D model folder for one card. The client sends the files
      // it picked (a directory upload carries a relative path per file); the
      // host writes them under <media>/<card>/live2d-<stamp>/ keeping the
      // relative structure, and the card records the folder name. Paths are
      // checked against the folder root so nothing escapes it.
      const personaId = idOf(body.id)
      if (personaId === '' || state.personas[personaId] === undefined) {
        return { status: 404, payload: { ok: false, error: 'unknown persona' } }
      }
      const files = Array.isArray(body.files) ? body.files : []
      if (files.length === 0) return { status: 400, payload: { ok: false, error: 'no files' } }
      const root = mediaRoot(personaId)
      const folder = `live2d-${Date.now().toString(36)}`
      const folderRoot = join(root, folder)
      const written = []
      for (const file of files) {
        if (file === null || typeof file !== 'object') continue
        const rel = text(file.path).replace(/^\/+/, '')
        if (rel === '' || rel.includes('..')) continue
        const dataUrl = text(file.dataUrl)
        // A model folder carries more than images: the entry and motion files
        // are JSON, the rig is .moc3/.pmx. The data: prefix is still required
        // (it is what the client sends), but the extension whitelist follows
        // the file's own extension, not the image types.
        const dotAt = rel.lastIndexOf('.')
        const extension = dotAt < 0 ? '' : rel.slice(dotAt).toLowerCase()
        const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.moc3', '.pmx', '.json', '.physical']
        if (!allowed.includes(extension) && !extension.endsWith('.json')) continue
        if (!dataUrl.startsWith('data:')) continue
        let bytes
        try {
          bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
        } catch {
          continue
        }
        if (bytes.length === 0 || bytes.length > LIVE2D_MAX_FILE_BYTES) continue
        const target = join(folderRoot, rel)
        // The resolved path must stay inside the folder.
        const resolved = join(folderRoot, rel)
        if (!resolved.startsWith(folderRoot + '/') && resolved !== folderRoot) continue
        await mkdir(dirname(target), { recursive: true })
        await writeFile(target, bytes)
        written.push(rel)
      }
      if (written.length === 0) return { status: 400, payload: { ok: false, error: 'no usable files' } }
      // The old folder goes: a card carries one Live2D model at a time.
      const previous = state.personas[personaId].media?.live2d
      if (previous !== null && previous !== undefined && previous !== folder) {
        try {
          await rm(join(root, previous), { recursive: true, force: true })
        } catch {
          /* already gone */
        }
      }
      const persona = state.personas[personaId]
      persona.media = { ...(persona.media ?? {}), live2d: folder }
      await persist()
      const answer = await snapshot()
      return { status: 200, payload: { ...answer, live2dFiles: written, folder } }
    }

    if (action === 'clear-live2d') {
      const personaId = idOf(body.id)
      if (personaId === '' || state.personas[personaId] === undefined) {
        return { status: 404, payload: { ok: false, error: 'unknown persona' } }
      }
      const persona = state.personas[personaId]
      const folder = persona.media?.live2d
      if (folder !== null && folder !== undefined && folder !== '') {
        try {
          await rm(join(mediaRoot(personaId), folder), { recursive: true, force: true })
        } catch {
          /* already gone */
        }
      }
      persona.media = { ...(persona.media ?? {}), live2d: null }
      await persist()
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'list-live2d') {
      // Read a card's Live2D model folder: the .model3.json entry plus the
      // motion/expression groups it declares, so the stage can bind motions
      // and the editor can show what the model carries.
      const personaId = idOf(body.id)
      if (personaId === '' || state.personas[personaId] === undefined) {
        return { status: 404, payload: { ok: false, error: 'unknown persona' } }
      }
      const folder = state.personas[personaId].media?.live2d
      if (folder === null || folder === undefined || folder === '') {
        return { status: 200, payload: { ok: true, model: null, files: [] } }
      }
      const root = mediaRoot(personaId)
      const folderRoot = join(root, folder)
      let files = []
      try {
        const walk = async (dir, prefix) => {
          const entries = await readdir(dir, { withFileTypes: true })
          for (const entry of entries) {
            const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`
            if (entry.isDirectory()) await walk(join(dir, entry.name), rel)
            else files.push(rel)
          }
        }
        await walk(folderRoot, '')
      } catch {
        files = []
      }
      // The entry file: the first *.model3.json found (shallowest first).
      const entryFile = files.filter((file) => file.endsWith('.model3.json')).sort((a, b) => a.split('/').length - b.split('/').length)[0] ?? null
      let model = null
      if (entryFile !== null) {
        try {
          model = JSON.parse(await readFile(join(folderRoot, entryFile), 'utf8'))
        } catch {
          model = null
        }
      }
      return { status: 200, payload: { ok: true, model, files, entryFile, folder } }
    }

    if (action === 'save-lore') {
      const id = idOf(body.id) || `lore-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
      const keys = Array.isArray(body.keys) ? [...new Set(body.keys.map(text).filter((key) => key !== ''))].slice(0, 32) : []
      const content = text(body.content).slice(0, 4000)
      const constant = body.constant === true
      if (keys.length === 0 && !constant && content === '') {
        return { status: 400, payload: { ok: false, error: '条目要有触发词、正文，或勾「常驻注入」' } }
      }
      const previous = state.lorebook[id]
      const entry = {
        id,
        name: text(body.name).slice(0, 60) || id,
        keys,
        content,
        constant,
        // A re-save keeps the measured hit count; a new entry starts at zero.
        hits: previous !== undefined ? previous.hits : 0,
        enabled: body.enabled !== false,
      }
      state.lorebook = { ...state.lorebook, [id]: entry }
      await persist()
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'delete-lore') {
      const id = idOf(body.id)
      if (id === '' || state.lorebook[id] === undefined) {
        return { status: 404, payload: { ok: false, error: 'unknown lore entry' } }
      }
      const next = { ...state.lorebook }
      delete next[id]
      state.lorebook = next
      await persist()
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'list-market') {
      // Read-only view of the bundled market: the client sends nothing but the
      // action name, and the answer carries every entry with its sections.
      const entries = await listMarket()
      return { status: 200, payload: { ok: true, market: entries } }
    }

    if (action === 'import-market') {
      const wanted = text(body.marketId)
      if (wanted === '') return { status: 400, payload: { ok: false, error: 'missing marketId' } }
      const entries = await listMarket()
      const found = entries.find((item) => item.entry.marketId === wanted)
      if (found === undefined) {
        return { status: 404, payload: { ok: false, error: `unknown market entry: ${wanted}` } }
      }
      const source = found.entry
      // The card keeps the market's own id; a collision with an existing card is
      // the market id's problem to resolve, so the import says which one wins.
      const personaId = idOf(source.id) || idOf(source.marketId)
      const persona = {
        id: personaId,
        name: source.name,
        description: source.description,
        template: source.template,
        sections: { ...source.sections },
        roleMd: null,
        media: {},
        // Where this card came from: the market file and its version, so the
        // page can show it and a later re-import can compare.
        market: {
          marketId: source.marketId,
          version: source.version,
          file: found.file,
          importedAt: new Date().toISOString(),
        },
      }
      const replaced = state.personas[personaId] !== undefined
      state.personas = { ...state.personas, [personaId]: persona }
      await persist()
      const answer = await snapshot()
      return {
        status: 200,
        payload: replaced
          ? { ...answer, warning: `已覆盖同名卡「${persona.name}」（来自模板市场 ${source.marketId} v${source.version}）` }
          : answer,
      }
    }

    if (action === 'parse-external') {
      // Parse an external source without saving: the client sends the raw
      // text (JSON / SKILL.md) or a base64 PNG, and gets the mapped card
      // draft back for the preview. Nothing is persisted here.
      const kind = text(body.kind)
      const payload = body.payload
      let parsed = null
      if (kind === 'tavern-json' || kind === 'skill') {
        if (typeof payload !== 'string' || payload === '') {
          return { status: 400, payload: { ok: false, error: 'missing payload' } }
        }
        if (kind === 'tavern-json') {
          let raw
          try {
            raw = JSON.parse(payload)
          } catch (error) {
            return { status: 400, payload: { ok: false, error: `invalid JSON: ${error?.message ?? error}` } }
          }
          const card = parseTavernCard(raw)
          if (card === null) return { status: 400, payload: { ok: false, error: 'no name field in the card' } }
          parsed = { kind: 'tavern', card }
        } else {
          const skill = parseSkillDocument(payload)
          if (skill === null) {
            return { status: 400, payload: { ok: false, error: 'SKILL.md needs a name and a description in its frontmatter' } }
          }
          parsed = { kind: 'skill', skill }
        }
      } else if (kind === 'tavern-png') {
        if (typeof payload !== 'string' || payload === '') {
          return { status: 400, payload: { ok: false, error: 'missing payload' } }
        }
        let bytes
        try {
          bytes = Buffer.from(payload, 'base64')
        } catch {
          return { status: 400, payload: { ok: false, error: 'payload is not base64' } }
        }
        const raw = parseTavernPng(bytes)
        if (raw === null) {
          return { status: 400, payload: { ok: false, error: 'no character card embedded in this PNG (looked for chara / ccv3 chunks)' } }
        }
        const card = parseTavernCard(raw)
        if (card === null) return { status: 400, payload: { ok: false, error: 'embedded card has no name field' } }
        parsed = { kind: 'tavern', card }
      } else {
        return { status: 400, payload: { ok: false, error: `unknown source kind: ${kind}` } }
      }
      const draft = mapExternalSource(parsed)
      return { status: 200, payload: { ok: true, draft } }
    }

    if (action === 'import-external') {
      // Same parse as `parse-external`, then save. The card carries a `source`
      // marker so the page can show where it came from.
      const kind = text(body.kind)
      const payload = body.payload
      let parsed = null
      if (kind === 'tavern-json' || kind === 'skill') {
        if (typeof payload !== 'string' || payload === '') {
          return { status: 400, payload: { ok: false, error: 'missing payload' } }
        }
        if (kind === 'tavern-json') {
          let raw
          try {
            raw = JSON.parse(payload)
          } catch (error) {
            return { status: 400, payload: { ok: false, error: `invalid JSON: ${error?.message ?? error}` } }
          }
          const card = parseTavernCard(raw)
          if (card === null) return { status: 400, payload: { ok: false, error: 'no name field in the card' } }
          parsed = { kind: 'tavern', card }
        } else {
          const skill = parseSkillDocument(payload)
          if (skill === null) {
            return { status: 400, payload: { ok: false, error: 'SKILL.md needs a name and a description in its frontmatter' } }
          }
          parsed = { kind: 'skill', skill }
        }
      } else if (kind === 'tavern-png') {
        if (typeof payload !== 'string' || payload === '') {
          return { status: 400, payload: { ok: false, error: 'missing payload' } }
        }
        const bytes = Buffer.from(payload, 'base64')
        const raw = parseTavernPng(bytes)
        if (raw === null) {
          return { status: 400, payload: { ok: false, error: 'no character card embedded in this PNG' } }
        }
        const card = parseTavernCard(raw)
        if (card === null) return { status: 400, payload: { ok: false, error: 'embedded card has no name field' } }
        parsed = { kind: 'tavern', card }
      } else {
        return { status: 400, payload: { ok: false, error: `unknown source kind: ${kind}` } }
      }
      const draft = mapExternalSource(parsed)
      // idOf strips non-ASCII, so a Chinese card name yields ''; fall back to
      // the timestamp id instead of letting the name through un-normalized.
      const personaId = idOf(body.id) || idOf(draft.name) || `ext-${Date.now().toString(36)}`
      const persona = {
        id: personaId,
        name: draft.name,
        description: draft.description,
        template: draft.template,
        sections: draft.sections,
        roleMd: null,
        media: {},
        source: { ...draft.source, importedAt: new Date().toISOString() },
      }
      const replaced = state.personas[personaId] !== undefined
      state.personas = { ...state.personas, [personaId]: persona }
      await persist()
      const answer = await snapshot()
      return {
        status: 200,
        payload: replaced
          ? { ...answer, warning: `已覆盖同名卡「${persona.name}」（来自 ${draft.source.kind}）` }
          : answer,
      }
    }

    if (action === 'set-deployment-default') {
      const selection = cleanSelection(body.settings)
      if (selection === null) return { status: 400, payload: { ok: false, error: 'invalid model selection' } }
      const defaults = ctx.get('agentDefaultModel')
      if (defaults === undefined) return { status: 503, payload: { ok: false, error: 'agent default model service unavailable' } }
      try {
        await defaults.saveSelection(selection)
      } catch (error) {
        return { status: 500, payload: { ok: false, error: `could not save the deployment default: ${error?.message ?? error}` } }
      }
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'save-preset') {
      const presetName = text(body.name)
      if (presetName === '') return { status: 400, payload: { ok: false, error: 'preset name required' } }
      const requested = idOf(body.id)
      const tools = Array.isArray(body.tools)
        ? [...new Set(body.tools.map(text).filter((key) => TOOL_KEYS.has(key)))]
        : []
      const custom = requested === '' || requested.startsWith('wd-') || state.presets[requested] !== undefined
      if (!custom) {
        // A local preset (declared by a bundle's cordis.patch.yml): keep its
        // bespoke persona/prompt rows, change only its metadata and catalogue tools.
        const registry = ctx.get('agentPresets')
        if (requested === '' || OFFICIAL_PRESET_IDS.has(requested) || registry?.definitions?.get?.(requested) === undefined) {
          return {
            status: 400,
            payload: { ok: false, error: `预设 "${requested}" 不是可编辑的本机预设（DSH 内置或不存在）` },
          }
        }
        const override = { name: presetName.slice(0, 60), description: text(body.description).slice(0, 200), tools }
        const nextOverrides = { ...state.presetOverrides, [requested]: override }
        const nextDeleted = { ...state.deletedPresets }
        delete nextDeleted[requested]
        state.presetOverrides = nextOverrides
        state.deletedPresets = nextDeleted
        await persist()
        try {
          await applyPresetOverride(requested, override, true)
        } catch (error) {
          return { status: 500, payload: { ok: false, error: `preset saved but did not activate: ${error?.message ?? error}` } }
        }
        return { status: 200, payload: await snapshot() }
      }
      const id = requested === '' ? `wd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` : requested
      if (tools.length === 0) return { status: 400, payload: { ok: false, error: 'pick at least one tool' } }
      const preset = { id, name: presetName.slice(0, 60), description: text(body.description).slice(0, 200), tools }
      state.presets = { ...state.presets, [id]: preset }
      await persist()
      const failure = await registerPreset(preset)
      if (failure !== undefined) {
        return { status: 500, payload: { ok: false, error: `preset saved but did not activate: ${failure}` } }
      }
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'delete-preset') {
      const id = idOf(body.id)
      if (id === '') {
        return { status: 404, payload: { ok: false, error: 'preset id required' } }
      }
      if (state.presets[id] !== undefined) {
        delete state.presets[id]
        for (const [key, entry] of Object.entries(state.workspaces)) {
          if (entry.agentPreset === id) state.workspaces[key] = { ...entry, agentPreset: null }
        }
        await persist()
        const dispose = registered.get(id)
        if (dispose !== undefined) {
          registered.delete(id)
          try { await dispose() } catch { /* already gone */ }
        }
        return { status: 200, payload: await snapshot() }
      }
      const registry = ctx.get('agentPresets')
      const record = registry?.definitions?.get?.(id)
      if (OFFICIAL_PRESET_IDS.has(id) || record === undefined) {
        return {
          status: 404,
          payload: { ok: false, error: `预设 "${id}" 不存在、是 DSH 内置预设或不可删除` },
        }
      }
      const name = text(record.config?.name) || id
      deletedPresetConfigs.set(id, record.config)
      state.deletedPresets = {
        ...state.deletedPresets,
        [id]: { name: name.slice(0, 60), deletedAt: new Date().toISOString() },
      }
      if (state.presetOverrides[id] !== undefined) {
        const nextOverrides = { ...state.presetOverrides }
        delete nextOverrides[id]
        state.presetOverrides = nextOverrides
      }
      for (const [key, entry] of Object.entries(state.workspaces)) {
        if (entry.agentPreset === id) state.workspaces[key] = { ...entry, agentPreset: null }
      }
      await persist()
      try { await removePresetFromRegistry(id) } catch (error) {
        ctx.logger?.warn?.(`[agent-switch] could not remove preset ${id}: ${error?.message ?? error}`)
      }
      return { status: 200, payload: await snapshot() }
    }

    if (action === 'restore-preset') {
      const id = idOf(body.id)
      if (id === '' || state.deletedPresets[id] === undefined) {
        return { status: 404, payload: { ok: false, error: `预设 "${id}" 不在已删除列表里` } }
      }
      const registry = ctx.get('agentPresets')
      const nextDeleted = { ...state.deletedPresets }
      delete nextDeleted[id]
      state.deletedPresets = nextDeleted
      await persist()
      if (registry?.definitions !== undefined && !registry.definitions.has(id)) {
        // Same process: we still hold the captured native definition. After a
        // restart the source bundle re-registers it; the tombstone is cleared
        // and the next restart brings the native preset back.
        const config = deletedPresetConfigs.get(id) ?? basePresetConfigs.get(id)
        if (config !== undefined) {
          try {
            await registry.register(config)
            deletedPresetConfigs.delete(id)
            appliedDeleted.delete(id)
          } catch (error) {
            return { status: 500, payload: { ok: false, error: `restored state but did not activate: ${error?.message ?? error}` } }
          }
        } else {
          return { status: 200, payload: { ...(await snapshot()), warning: '已取消删除；重启 DSH 后由源 bundle 重新注册' } }
        }
      }
      appliedDeleted.delete(id)
      return { status: 200, payload: await snapshot() }
    }

    return { status: 400, payload: { ok: false, error: `unknown action "${action}"` } }
  }

  // ── The new-session seam ──────────────────────────────────────────────────
  // One root agent, one directory. A throwing listener would roll back the
  // whole creation transaction, so this is total.
/**
 * Bind a new session to the agent its working directory names.
 *
 * The rule table is read from dsh-auto-bind's own config row, so this plugin
 * mirrors its switch instead of keeping a second copy of the table. A directory
 * with no rule is left alone: binding nothing is the honest answer.
 *
 * @param {object} agent - the agent being created.
 * @param {string} directory - its working directory.
 * @returns {Promise<string>} the agent id bound, or '' when no rule names it.
 */
async function bindWorkspaceAgent(agent, directory) {
  const rules = autoBindRules()
  const key = pathKey(directory)
  for (const rule of rules) {
    if (rule.dir === '' || pathKey(rule.dir) !== key) continue
    if (rule.agent === '' || rule.agent === undefined) continue
    const registry = ctx.get('agents')
    if (registry !== undefined && typeof registry.setBinding === 'function') {
      await registry.setBinding(agent.session.id, rule.agent)
    }
    return String(rule.agent)
  }
  return ''
}

/**
 * The dsh-auto-bind rule table, read from its config row.
 *
 * @returns {Array<{ dir: string, agent: string, role?: string }>} the rules.
 */
function autoBindRules() {
  // dsh-auto-bind owns the table; read it from the loader so a rule added there
  // is picked up without this plugin keeping a second copy.
  const loader = ctx.get('loader')
  const row = loader === undefined ? undefined : loader.rowOf?.(AUTO_BIND_ROW_ID)
  if (row !== undefined && row !== null && typeof row === 'object') {
    const config = row.config ?? row
    if (Array.isArray(config.rules)) return config.rules
  }
  return []
}

  ctx.on('agent/created', async ({ agent }) => {
    try {
      await ready
      if (!state.enabled) return
      if (typeof agent?.depth === 'number' && agent.depth > 0) return
      const directory = agent?.session?.header?.cwd
      if (typeof directory !== 'string' || directory === '') return
      const entry = await lookup(directory)
      if (entry === null) return
      const events = agent.session.surface?.events ?? []
      const spoken = events.some((event) => event.type === 'turn/start' || event.type === 'request/header')
      // A session that already spoke keeps everything it chose.
      if (spoken) return

      // Auto-binding mirrors dsh-auto-bind: bind the new session to the agent
      // its directory names. The rules live in that plugin's config row, so the
      // page can show them without a second copy of the table.
      if (entry.autoBind === true) {
        try {
          const bound = await bindWorkspaceAgent(agent, directory)
          ctx.logger?.info?.(`[agent-switch] ${directory} → agent ${bound}`)
        } catch (error) {
          ctx.logger?.warn?.(`[agent-switch] auto-bind failed for ${directory}: ${error?.message ?? error}`)
        }
      }

      // The persona is marked here; the section itself is registered at the
      // first agent/pre-step (see personaPending above) — a section
      // registered during creation lands in a layer the first assembly has
      // already read, so it never shows up in the first call.
      if (entry.persona !== null) {
        const persona = state.personas[entry.persona]
        if (persona !== undefined && personaText(persona) !== '') {
          personaPending.set(agent.session.id, entry.persona)
          ctx.logger?.info?.(`[agent-switch] ${directory} → persona ${entry.persona} pending (section at first pre-step)`)
        }
      }

      // The tidy switch marks the session; the section itself is registered
      // at the first agent/pre-step (see tidyPending above) — a section
      // registered during creation lands in a layer the first assembly has
      // already read, so it never shows up.
      if (entry.tidy === true) {
        tidyPending.add(agent.session.id)
        ctx.logger?.info?.(`[agent-switch] ${directory} → tidy pending (section at first pre-step)`)
      }

      if (entry.agentPreset !== null) {
        const registry = ctx.get('agentPresets')
        if (registry !== undefined) {
          try {
            await registry.select(agent, entry.agentPreset)
            ctx.logger?.info?.(`[agent-switch] ${directory} → preset ${entry.agentPreset}`)
          } catch (error) {
            ctx.logger?.warn?.(`[agent-switch] preset ${entry.agentPreset} was not applied: ${error?.message ?? error}`)
          }
        }
      }

      if (entry.permissionPreset !== null) {
        const permissions = ctx.get('permissionPresets')
        if (permissions !== undefined) {
          try {
            permissions.set(agent.session, entry.permissionPreset)
            ctx.logger?.info?.(`[agent-switch] ${directory} → permission ${entry.permissionPreset}`)
          } catch (error) {
            ctx.logger?.warn?.(`[agent-switch] permission ${entry.permissionPreset} was not applied: ${error?.message ?? error}`)
          }
        }
      }

      if (entry.model !== null) {
        if (events.some((event) => event.type === 'model/selection' || event.type === 'request/header')) return
        await agent.model.select(entry.model)
        ctx.logger?.info?.(`[agent-switch] ${directory} → ${entry.model.provider}/${entry.model.model}`)
      }
    } catch (error) {
      ctx.logger?.warn?.(`[agent-switch] could not apply workspace defaults: ${error?.message ?? error}`)
    }
  }, { global: true })

  // The persona and tidy sections are registered here, at the first pre-step
  // of a session whose workspace has the switch/card on: services are live and
  // the prompt has not been assembled yet, so the sections make it into the
  // first call.
  /**
   * Yield the persona sections of a workspace AGENTS.md to this plugin's card.
   *
   * dsh-agent-instructions inserts the AGENTS.md baseline as one user message
   * (`source.kind === 'agent-instructions'`) whose text is a system-reminder
   * frame holding `Instructions from: <path>` sections. When the session's
   * workspace has a persona card bound, the character-facing sections of the
   * AGENTS.md file are replaced with a yield notice — the card owns the
   * persona now — while the house rules (iron, security, downloads, wayfinding)
   * stay. The file on disk is never touched; this only rewrites the message the
   * model reads, and only for sessions whose workspace bound a card.
   *
   * @param {object} agent - the session's agent.
   * @param {{ kind: string, messages: object[] }} decision - the waterfall decision.
   * @returns {object|null} a replacement decision, or null when nothing changed.
   */
  async function yieldAgentsMdPersona(agent, decision) {
    const directory = agent?.session?.header?.cwd
    if (typeof directory !== 'string' || directory === '') return null
    const entry = state.workspaces[pathKey(directory)]
    if (entry === undefined || entry.persona === null || entry.persona === undefined) return null
    const persona = state.personas[entry.persona]
    if (persona === undefined || personaText(persona) === '') return null
    let changed = false
    const messages = decision.messages.map((message) => {
      if (message === null || typeof message !== 'object') return message
      if (message.source?.kind !== 'agent-instructions') return message
      const parts = message.content
      if (!Array.isArray(parts)) return message
      let text = ''
      for (const part of parts) {
        if (part !== null && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string') text = part.text
      }
      if (text === '') return message
      // Split the frame into per-file sections.
      const sections = text.split(/(?=^Instructions from: )/m)
      const rewritten = sections.map((section) => {
        if (!section.startsWith('Instructions from: ')) return section
        const headerAt = section.indexOf('\n')
        const path = section.slice('Instructions from: '.length, headerAt < 0 ? section.length : headerAt).trim()
        if (!path.endsWith('AGENTS.md')) return section
        return yieldPersonaSections(section)
      })
      let touched = false
      for (const [index, section] of rewritten.entries()) {
        if (section !== sections[index]) touched = true
      }
      if (!touched) return message
      changed = true
      const joined = rewritten.join('')
      return { ...message, content: parts.map((part) => (part.type === 'text' ? { ...part, text: joined } : part)) }
    })
    if (!changed) return null
    return { ...decision, messages }
  }

  /**
   * Rewrite one `Instructions from: <AGENTS.md>` section: character-facing
   * `##` sections become a yield notice; house-rule sections stay.
   *
   * @param {string} section - the whole section text, header line included.
   * @returns {string} the rewritten section, unchanged when nothing yields.
   */
  function yieldPersonaSections(section) {
    const lines = section.split('\n')
    const out = []
    let yielded = 0
    let inCharSection = false
    for (const line of lines) {
      const heading = /^#{1,6}\s+(.*)$/.exec(line)
      if (heading !== null) {
        const name = heading[1].trim()
        const lower = name.toLowerCase()
        const isHouseRule = HOUSE_RULE_HEADINGS.some((word) => lower.includes(word))
        inCharSection = !isHouseRule
        if (inCharSection) {
          yielded += 1
          out.push(`<!-- agent-switch: yielded the "${name}" section to the bound persona card -->`)
          continue
        }
      }
      if (inCharSection && line.trim() !== '' && !line.startsWith('<!--')) continue
      out.push(line)
    }
    if (yielded === 0) return section
    const notice = `<!-- agent-switch: ${yielded} character section(s) yielded to the bound persona card; house rules kept -->`
    return out.join('\n') + `\n${notice}\n`
  }

  /**
   * Inject the lorebook entries that fire on this step.
   *
   * The conversation text is every message claimed so far; an enabled entry
   * whose keys appear in it (or a `constant` entry) injects its content as a
   * system-prompt section owned by this agent's context, disposed with the
   * agent. Each firing counts toward the entry's `hits`, so the page can show
   * which entries earn their tokens. Returns the decision untouched when no
   * entry fires — the common case.
   *
   * @param {object} agent - the session's agent.
   * @param {object} decision - the waterfall decision.
   * @returns {Promise<object|null>} the decision with lore sections, or null.
   */
  async function injectLorebook(agent, decision) {
    const entries = Object.values(state.lorebook).filter((entry) => entry.enabled === true)
    if (entries.length === 0) return null
    // Gather the conversation text: every message claimed for this step.
    let corpus = ''
    const messages = Array.isArray(decision.messages) ? decision.messages : []
    for (const message of messages) {
      if (message === null || typeof message !== 'object') continue
      const parts = Array.isArray(message.content) ? message.content : []
      for (const part of parts) {
        if (part !== null && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string') {
          corpus += `\n${part.text}`
        }
      }
    }
    const lower = corpus.toLowerCase()
    let fired = 0
    const sections = []
    for (const entry of entries) {
      const hit = entry.constant === true || entry.keys.some((key) => lower.includes(key.toLowerCase()))
      if (!hit) continue
      fired += 1
      entry.hits += 1
      if (entry.content !== '') sections.push(entry)
    }
    if (fired === 0) return null
    // Persist the hit counts (fire-and-forget: a failed write only loses the
    // metric, never the injection).
    void persist().catch(() => {})
    for (const entry of sections) {
      try {
        agent.ctx.effect(
          () => agent.ctx.get('systemPrompt').section({
            name: `agent-switch:lore-${entry.id}`,
            // After persona and tidy, before runtime context.
            order: 8,
            text: () => entry.content,
          }),
          `agent-switch.lore.${entry.id}`,
        )
      } catch (error) {
        ctx.logger?.warn?.(`[agent-switch] lore entry ${entry.id} was not injected: ${error?.message ?? error}`)
      }
    }
    ctx.logger?.info?.(`[agent-switch] session ${agent?.session?.id} → ${fired} lore entry(ies) fired`)
    return decision
  }

  ctx.on('agent/pre-step', async ({ agent }, next) => {
    const id = agent?.session?.id
    if (id !== undefined && personaPending.has(id)) {
      const personaId = personaPending.get(id)
      personaPending.delete(id)
      const persona = state.personas[personaId]
      if (persona !== undefined && personaText(persona) !== '') {
        try {
          const dispose = agent.ctx.effect(
            () => agent.ctx.get('systemPrompt').section({
              name: 'agent-switch:persona',
              // Right after the deployment persona prefix, before runtime context.
              order: 6,
              text: () => personaText(state.personas[personaId]),
            }),
            'agent-switch.persona',
          )
          personaDisposers.set(id, dispose)
          ctx.logger?.info?.(`[agent-switch] session ${id} → persona ${personaId} section registered at pre-step`)
        } catch (error) {
          ctx.logger?.warn?.(`[agent-switch] persona ${personaId} was not applied: ${error?.message ?? error}`)
        }
      }
    }
    if (id !== undefined && tidyPending.has(id)) {
      tidyPending.delete(id)
      try {
        const source = await readFile(join(SKILLS_DIR, TIDY_SKILL_NAME, 'SKILL.md'), 'utf8')
        const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source)
        const body = match === null ? source : match[2].trim()
        const dispose = agent.ctx.effect(
          () => agent.ctx.get('systemPrompt').section({
            name: 'agent-switch:workspace-tidy',
            // After the persona, before runtime context.
            order: 7,
            text: () => body,
          }),
          'agent-switch.tidy',
        )
        tidyDisposers.set(id, dispose)
        ctx.logger?.info?.(`[agent-switch] session ${id} → workspace-tidy section registered at pre-step`)
      } catch (error) {
        ctx.logger?.warn?.(`[agent-switch] tidy skill was not applied: ${error?.message ?? error}`)
      }
    }
    // Run the rest of the waterfall first: dsh-agent-instructions inserts the
    // AGENTS.md baseline message inside `next()`, so by the time it returns,
    // `decision.messages` carries the file this plugin may need to yield to.
    const decision = await next()
    if (decision === null || typeof decision !== 'object' || decision.kind === 'reject') return decision
    const yielded = await yieldAgentsMdPersona(agent, decision)
    const base = yielded ?? decision
    // Lorebook: scan the conversation text for each enabled entry's keys; an
    // entry that fires injects its settings as a system-prompt section for
    // this step. Constant entries inject every step. The hit count is the
    // measured trigger count the page shows.
    const loreDecision = await injectLorebook(agent, base)
    return loreDecision ?? base
  }, { global: true })

  ctx.on('agent/disposed', ({ agent }) => {
    const id = agent?.session?.id
    if (id !== undefined) {
      tidyPending.delete(id)
      personaPending.delete(id)
    }
    for (const map of [personaDisposers, tidyDisposers]) {
      const dispose = id === undefined ? undefined : map.get(id)
      if (dispose === undefined) continue
      map.delete(id)
      try {
        dispose()
      } catch {
        /* the agent context is already gone */
      }
    }
  }, { global: true })

  // Register the hand-made presets as soon as the registry exists.
  ctx.inject(['agentPresets'], () => {
    void registerAll().catch((error) => {
      ctx.logger?.warn?.(`[agent-switch] preset registration failed: ${error?.message ?? error}`)
    })
    schedulePresetOverrides()
  })

  // ── Keep a session's model switch out of the deployment default ───────────
  // dsh 0.3's session controller saves every manual model selection as the
  // deployment default (`agentDefaultModel.saveSelection`, fire-and-forget).
  // That is what makes the settings switch and the per-session model picker
  // share one value. The settings controller legitimately uses the same call,
  // so the guard only drops the session-controller frame; the plugin's own
  // "system default" write still goes through.
  ctx.inject(['agentDefaultModel'], (scoped) => {
    const service = scoped.get('agentDefaultModel')
    if (service === undefined || typeof service.saveSelection !== 'function') return
    const original = service.saveSelection.bind(service)
    const guarded = async (next) => {
      const stack = new Error('agent-switch model guard').stack ?? ''
      if (stack.includes('dsh-api-session-controller')) {
        ctx.logger?.debug?.('[agent-switch] session model switch left the deployment default alone')
        return
      }
      return original(next)
    }
    scoped.effect(() => {
      service.saveSelection = guarded
      return () => {
        if (service.saveSelection === guarded) service.saveSelection = original
      }
    }, 'agent-switch.model-default-guard')
  })

  // ── The workspace-tidy skill ────────────────────────────────────────────
  // The plugin ships one runtime skill: the house's workspace-tidy rules,
  // condensed from what the household actually does (tools/ layering,
  // _archive/, asset inventory, AGENTS.md wayfinding). A workspace that
  // turns the switch on gets the skill injected into its new sessions'
  // system prompt, so "tidy this workspace" is always at hand.
  const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'skills')
  const TIDY_SKILL_NAME = 'workspace-tidy'

  /**
   * Read the bundled SKILL.md and register it with the skills registry.
   *
   * Registration is best-effort: a host without the skills service (or a
   * duplicate name) logs and moves on — the switch keeps working either way,
   * it just has nothing to inject until the registry appears.
   */
  async function registerTidySkill() {
    const registry = ctx.get('skills')
    if (registry === undefined || typeof registry.register !== 'function') return false
    let source
    try {
      source = await readFile(join(SKILLS_DIR, TIDY_SKILL_NAME, 'SKILL.md'), 'utf8')
    } catch (error) {
      ctx.logger?.warn?.(`[agent-switch] could not read the tidy skill: ${error?.message ?? error}`)
      return false
    }
    // The frontmatter carries name/description; the body is the instruction.
    const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source)
    const body = match === null ? source : match[2].trim()
    let description = ''
    if (match !== null) {
      const at = match[1].split(/\r?\n/).find((line) => line.startsWith('description:'))
      if (at !== undefined) description = at.slice('description:'.length).trim()
    }
    try {
      registry.register({
        name: TIDY_SKILL_NAME,
        description: description === '' ? '按 Re:0 的规矩整理一个工作区。' : description,
        content: body,
        whenToUse: '要「整理这个工作区」「把家收拾干净」「工作区太乱了」时加载。',
      })
      ctx.logger?.info?.(`[agent-switch] runtime skill "${TIDY_SKILL_NAME}" registered`)
      return true
    } catch (error) {
      ctx.logger?.warn?.(`[agent-switch] tidy skill registration failed: ${error?.message ?? error}`)
      return false
    }
  }

  // Try at apply time, and again whenever the skills service shows up.
  void registerTidySkill()
  ctx.inject(['skills'], () => {
    void registerTidySkill()
  })

  /**
   * Serve (or store) one card's media file.
   *
   * The persona id names a state entry and the file name must already be in it,
   * so a request can only reach a file this plugin stored. `GET` reads, `POST`
   * with a JSON body carrying `dataUrl` writes and records the name.
   *
   * @param {import('node:http').IncomingMessage} req - the request.
   * @param {import('node:http').ServerResponse} res - the response.
   * @param {string} rest - the path after /media/.
   * @returns {Promise<void>} settles once the answer is written.
   */
  const serveMedia = async (req, res, rest) => {
    const parts = rest.split('/').filter((part) => part !== '')
    // A still slot is <persona>/<slot>/<file> (3 parts); a directory slot
    // (live2d) carries a path inside the model folder, so anything from
    // <persona>/<slot>/<a>/<b>/… is accepted and rejoined below.
    if (parts.length < 3) {
      sendJson(res, 404, { ok: false, error: 'not found' })
      return
    }
    // personaId and slot are normalized ids; the file path is used verbatim
    // (only URL-decoded) because model files are case-sensitive.
    const [personaIdRaw, slotRaw, ...fileParts] = parts.map(decodeURIComponent)
    const personaId = idOf(personaIdRaw) || personaIdRaw
    const slot = idOf(slotRaw) || slotRaw
    // A still slot carries one file name; a directory slot (live2d) carries a
    // path inside the card's model folder, so the remaining parts rejoin.
    // The path is used verbatim (only URL-decoded): idOf would lowercase it
    // and break case-sensitive model files like Mao.model3.json.
    const fileName = fileParts.join('/')
    if (!MEDIA_SLOTS.includes(slot)) {
      sendJson(res, 404, { ok: false, error: 'unknown media slot' })
      return
    }
    await ready
    const persona = state.personas[personaId]
    if (persona === undefined) {
      sendJson(res, 404, { ok: false, error: 'unknown persona' })
      return
    }
    const root = mediaRoot(personaId)
    if (req.method === 'GET' || req.method === 'HEAD') {
      // A directory slot serves whatever lives under its folder; a still slot
      // serves only the name the card carries.
      const directory = DIRECTORY_SLOTS.has(slot)
      if (!directory && persona.media?.[slot] !== fileName) {
        sendJson(res, 404, { ok: false, error: 'not found' })
        return
      }
      const file = directory ? join(root, persona.media[slot] ?? '', fileName) : join(root, fileName)
      // The file must stay inside the card's own directory.
      const resolved = await realpath(file).catch(() => '')
      if (directory && (resolved === '' || !resolved.startsWith(await realpath(root)))) {
        sendJson(res, 404, { ok: false, error: 'not found' })
        return
      }
      try {
        const info = await stat(file)
        if (!info.isFile()) throw new Error('not a file')
        const body = await readFile(file)
        const type = MEDIA_TYPES[fileName.slice(fileName.lastIndexOf('.')).toLowerCase()] ?? 'application/octet-stream'
        res.writeHead(200, {
          'content-type': type,
          'cache-control': 'no-cache',
          'content-length': info.size,
        })
        res.end(req.method === 'HEAD' ? undefined : body)
      } catch {
        sendJson(res, 404, { ok: false, error: 'not found' })
      }
      return
    }
    if (req.method === 'POST') {
      let body
      try {
        body = await readJsonBody(req)
      } catch (error) {
        sendJson(res, 400, { ok: false, error: error?.message ?? 'invalid body' })
        return
      }
      const dataUrl = text(body.dataUrl)
      const stored = await storeMedia(personaId, slot, dataUrl)
      if (stored.error !== undefined) {
        sendJson(res, stored.status, { ok: false, error: stored.error })
        return
      }
      // The card keeps the name; the file lives on disk.
      persona.media = { ...(persona.media ?? {}), [slot]: stored.file }
      await persist()
      sendJson(res, 200, { ok: true, file: stored.file, media: persona.media })
      return
    }
    res.writeHead(405, { allow: 'GET, HEAD, POST' })
    res.end()
  }

  /**
   * Serve one bundled stage script.
   *
   * The page's CSP is `script-src 'self'`, so the stage loads pixi and the
   * live2d display from this plugin instead of a CDN. Only the two vendored
   * files are reachable; anything else 404s.
   *
   * @param {import('node:http').IncomingMessage} req - the request.
   * @param {import('node:http').ServerResponse} res - the response.
   * @param {string} rest - the path after /stage/.
   * @returns {Promise<void>} settles once the answer is written.
   */
  const STAGE_ASSETS = new Set(['pixi.min.js', 'pixi-live2d-display.min.js', 'live2d.min.js', 'live2dcubismcore.min.js'])
  const serveStageAsset = async (req, res, rest) => {
    const name = rest.split('/').filter((part) => part !== '').join('/')
    if (!STAGE_ASSETS.has(name)) {
      sendJson(res, 404, { ok: false, error: 'not found' })
      return
    }
    const file = join(dirname(fileURLToPath(import.meta.url)), 'vendor', name)
    try {
      const body = await readFile(file)
      res.writeHead(200, {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'no-cache',
        'content-length': body.length,
      })
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch {
      sendJson(res, 404, { ok: false, error: 'not found' })
    }
  }

  // ── The settings page's small API ────────────────────────────────────────
  ctx.inject(['webServer'], (scoped) => {
    const webServer = scoped.get('webServer')
    if (webServer === undefined) return
    scoped.effect(() => {
      const handler = (req, res) => {
        void (async () => {
          const url = new URL(req.url ?? '/', 'http://localhost')
          const tail = url.pathname.slice(prefix.length)
          // /media/<persona-id>/<slot>/<file> serves one card's image; the
          // persona id and the file name both come from the state file, and the
          // path is checked against the media directory before anything is read.
          if (tail.startsWith('/media/')) {
            await serveMedia(req, res, tail.slice('/media/'.length))
            return
          }
          // /stage/<file> serves the bundled stage scripts (pixi, live2d):
          // the page's CSP is script-src 'self', so the stage loads them from
          // here rather than a CDN. Only the two vendored files are reachable.
          if (tail.startsWith('/stage/')) {
            await serveStageAsset(req, res, tail.slice('/stage/'.length))
            return
          }
          if (tail !== '' && tail !== '/' && tail !== '/api') {
            sendJson(res, 404, { ok: false, error: 'not found' })
            return
          }
          await ready
          if (req.method === 'GET' || req.method === 'HEAD') {
            sendJson(res, 200, await snapshot())
            return
          }
          if (req.method === 'POST') {
            let body
            try {
              // The settings API carries persona cards and Live2D model
              // folders; a model folder is far bigger than a card, so the
              // settings endpoint reads with a larger ceiling.
              body = await readJsonBody(req, LIVE2D_BODY_LIMIT)
            } catch (error) {
              sendJson(res, 400, { ok: false, error: error?.message ?? 'invalid body' })
              return
            }
            const answer = await dispatch(body)
            sendJson(res, answer.status, answer.payload)
            return
          }
          res.writeHead(405, { allow: 'GET, HEAD, POST' })
          res.end()
        })().catch((error) => {
          ctx.logger?.warn?.(`[agent-switch] request failed: ${error?.message ?? error}`)
          try {
            sendJson(res, 500, { ok: false, error: 'request failed' })
          } catch {
            /* the response is already gone */
          }
        })
      }
      const dispose = webServer.register({ kind: 'prefix', path: prefix, auth: 'anonymous', handler })
      ctx.logger?.info?.(`[agent-switch] settings API mounted at ${prefix} (state: ${stateFile})`)
      return dispose
    }, 'agent-switch.api')
  })
}
