/**
 * Vercel AI Gateway model metadata and conversion into pi-ai model profiles.
 *
 * The featured list is pinned from the public gateway catalog
 * (https://ai-gateway.vercel.sh/v1/models) on 2026-12-27. Models added from
 * the live catalog get their context size, modalities and effort levels from
 * the same public endpoint. No API key is needed for catalog reads.
 */

export const PROVIDER_ID = 'vercel-pass'
export const DISPLAY_NAME = 'Vercel Pass'
export const DEFAULT_API_KEY_ENV = 'AI_GATEWAY_API_KEY'
export const GATEWAY_BASE = 'https://ai-gateway.vercel.sh'
export const GATEWAY_V1 = `${GATEWAY_BASE}/v1`
export const CREDITS_URL = `${GATEWAY_V1}/credits`
export const MODELS_URL = `${GATEWAY_V1}/models`
export const REPORT_URL = `${GATEWAY_V1}/report`
export const PANEL_PATH = '/vercel-pass/api'
export const DEFAULT_REASONING = 'high'
export const DEFAULT_REFRESH_INTERVAL_SEC = 30
export const DEFAULT_CONTEXT_WINDOW = 1_000_000
export const DEFAULT_MAX_TOKENS = 128_000

/** Every thinking level the installed pi-ai adapter understands, low to high. */
export const THINKING_LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

const DEEPSEEK_EFFORTS = { off: 'none', low: 'low', high: 'high', max: 'max' }
const THREE_LEVEL_EFFORTS = { low: 'low', high: 'high', max: 'max' }
const ERGO_EFFORTS = { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' }

/**
 * Models covered by Vercel Token Pass at the pinned catalog date.
 * `reasoningEfforts` is the DSH menu key -> wire value sent by pi-ai's
 * OpenAI-compatible Chat Completions adapter.
 */
export const FEATURED_MODELS = Object.freeze([
  Object.freeze({
    id: 'deepseek/deepseek-v4.1-flash',
    name: 'DeepSeek V4.1 Flash',
    contextWindow: 1_048_576,
    maxTokens: 32_768,
    input: ['text', 'image'],
    reasoningEfforts: { ...DEEPSEEK_EFFORTS },
  }),
  Object.freeze({
    id: 'deepseek/deepseek-v4.1-flash-1017',
    name: 'DeepSeek V4.1 Flash 1017',
    contextWindow: 1_048_576,
    maxTokens: 262_144,
    input: ['text', 'image'],
    reasoningEfforts: { ...DEEPSEEK_EFFORTS },
  }),
  Object.freeze({
    id: 'deepseek/deepseek-v4.1-flash-1214',
    name: 'DeepSeek V4.1 Flash 1214',
    contextWindow: 1_048_576,
    maxTokens: 262_144,
    input: ['text', 'image'],
    reasoningEfforts: { ...DEEPSEEK_EFFORTS },
  }),
  Object.freeze({
    id: 'zai/glm-5.3',
    name: 'GLM 5.3',
    contextWindow: 1_000_000,
    maxTokens: 1_000_000,
    input: ['text'],
    reasoningEfforts: { ...THREE_LEVEL_EFFORTS },
  }),
  Object.freeze({
    id: 'zai/glm-5.3-flash',
    name: 'GLM 5.3 Flash',
    contextWindow: 1_000_000,
    maxTokens: 131_000,
    input: ['text', 'image'],
    reasoningEfforts: { ...THREE_LEVEL_EFFORTS },
  }),
  Object.freeze({
    id: 'zai/glm-5.4',
    name: 'GLM 5.4',
    contextWindow: 1_048_576,
    maxTokens: 262_144,
    input: ['text', 'image'],
    reasoningEfforts: { ...THREE_LEVEL_EFFORTS },
  }),
  Object.freeze({
    id: 'moonshotai/kimi-k3',
    name: 'Kimi K3',
    contextWindow: 1_000_000,
    maxTokens: 131_072,
    input: ['text', 'image'],
    reasoningEfforts: { ...THREE_LEVEL_EFFORTS },
  }),
  Object.freeze({
    id: 'moonshotai/kimi-k3.1-pro',
    name: 'Kimi K3.1 Pro',
    contextWindow: 1_000_000,
    maxTokens: 262_144,
    input: ['text', 'image'],
    reasoningEfforts: { ...THREE_LEVEL_EFFORTS },
  }),
  Object.freeze({
    id: 'amazon/ergo-1.0',
    name: 'Ergo 1.0',
    contextWindow: 1_048_576,
    maxTokens: 131_072,
    input: ['text'],
    reasoningEfforts: { ...ERGO_EFFORTS },
  }),
])

export const FEATURED_IDS = new Set(FEATURED_MODELS.map(model => model.id))

/** Read a positive safe integer, returning undefined for absent or malformed data. */
export function positiveInt(value) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return Number.isSafeInteger(n) && n > 0 ? n : undefined
}

/**
 * Translate Vercel's reasoning_options into DSH's reasoningEfforts mapping.
 * Effort values become wire arguments for reasoning_effort. Values the model
 * does not advertise are never invented. A model without named effort levels
 * is declared non-reasoning so the picker does not offer fake levels.
 */
export function reasoningEffortsFromCatalog(options) {
  if (!Array.isArray(options)) return false
  const effort = options.find(option => option !== null && typeof option === 'object' && option.type === 'effort')
  if (effort === undefined || !Array.isArray(effort.values)) return false
  const result = {}
  for (const rawValue of effort.values) {
    if (typeof rawValue !== 'string' || rawValue.length === 0) continue
    const level = rawValue === 'none' ? 'off' : rawValue
    if (!THINKING_LEVELS.includes(level)) continue
    result[level] = rawValue
  }
  return Object.keys(result).some(level => level !== 'off') ? result : false
}

/**
 * Project one raw /v1/models entry onto the small persisted model shape.
 * Returns null for non-chat entries and malformed ids.
 */
export function normalizeGatewayModel(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (typeof raw.id !== 'string' || raw.id.trim() === '') return null
  const id = raw.id.trim()
  // Vercel's live catalog calls chat-completion models `language`; a few
  // fixtures / older replies use `chat`. Every other type (video, embedding,
  // speech, ...) is not a DSH chat model and is skipped.
  if (raw.type !== undefined && raw.type !== 'language' && raw.type !== 'chat') return null
  const rawInput = Array.isArray(raw.modalities?.input) ? raw.modalities.input : []
  const input = rawInput.filter(modality => modality === 'text' || modality === 'image')
  if (!input.includes('text')) input.unshift('text')
  const efforts = reasoningEffortsFromCatalog(raw.reasoning_options)
  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.trim() : id,
    contextWindow: positiveInt(raw.context_window) ?? DEFAULT_CONTEXT_WINDOW,
    maxTokens: positiveInt(raw.max_tokens) ?? DEFAULT_MAX_TOKENS,
    input: [...new Set(input)],
    reasoningEfforts: efforts === false ? false : { ...efforts },
  }
}

/** Normalize a /v1/models response, keeping serviceable chat models only. */
export function normalizeGatewayCatalog(body) {
  const entries = Array.isArray(body?.data) ? body.data : null
  if (entries === null) throw new Error('Vercel returned a model catalog without a data array.')
  const models = []
  const seen = new Set()
  for (const entry of entries) {
    const model = normalizeGatewayModel(entry)
    if (model === null || seen.has(model.id)) continue
    seen.add(model.id)
    models.push(model)
  }
  return models
}

/** Deep clone a normalized custom model into the persisted config shape. */
export function cloneModel(model) {
  return {
    id: model.id,
    name: model.name,
    contextWindow: model.contextWindow,
    maxTokens: model.maxTokens,
    input: [...model.input],
    reasoningEfforts: model.reasoningEfforts === false ? false : { ...model.reasoningEfforts },
  }
}

/** Validate one persisted custom model entry, or throw with a useful reason. */
export function validateStoredModel(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid custom model entry.')
  if (typeof value.id !== 'string' || value.id.trim() === '') throw new Error('Custom model id is required.')
  const contextWindow = positiveInt(value.contextWindow)
  const maxTokens = positiveInt(value.maxTokens)
  if (contextWindow === undefined) throw new Error(`Custom model "${value.id}" needs a positive contextWindow.`)
  if (maxTokens === undefined) throw new Error(`Custom model "${value.id}" needs a positive maxTokens.`)
  const rawInput = Array.isArray(value.input) ? value.input : []
  if (rawInput.some(m => m !== 'text' && m !== 'image')) throw new Error(`Custom model "${value.id}" has an unsupported input modality.`)
  const input = rawInput.filter(m => m === 'text' || m === 'image')
  if (!input.includes('text')) throw new Error(`Custom model "${value.id}" needs text input.`)
  let reasoningEfforts
  if (value.reasoningEfforts === false) reasoningEfforts = false
  else {
    if (value.reasoningEfforts === null || typeof value.reasoningEfforts !== 'object' || Array.isArray(value.reasoningEfforts)) {
      throw new Error(`Custom model "${value.id}" needs reasoningEfforts or false.`)
    }
    reasoningEfforts = {}
    for (const [level, wire] of Object.entries(value.reasoningEfforts)) {
      if (!THINKING_LEVELS.includes(level)) throw new Error(`Custom model "${value.id}" has unknown reasoning level "${level}".`)
      if (level === 'off' && wire === null) { reasoningEfforts.off = null; continue }
      if (typeof wire !== 'string' || wire.length === 0) throw new Error(`Custom model "${value.id}" reasoning level "${level}" needs a wire value.`)
      reasoningEfforts[level] = wire
    }
    if (!Object.keys(reasoningEfforts).some(level => level !== 'off')) throw new Error(`Custom model "${value.id}" needs at least one effort level besides off.`)
  }
  return {
    id: value.id.trim(),
    name: typeof value.name === 'string' && value.name.trim() !== '' ? value.name.trim() : value.id.trim(),
    contextWindow,
    maxTokens,
    input: [...new Set(input)],
    reasoningEfforts,
  }
}

/** Convert one selected catalog model into a pi-ai profile model entry. */
export function toPiAiModel(model) {
  return {
    id: model.id,
    name: model.name,
    contextWindow: model.contextWindow,
    maxTokens: model.maxTokens,
    input: [...model.input],
    ...(model.reasoningEfforts === false
      ? { reasoningEfforts: false }
      : { reasoningEfforts: { ...model.reasoningEfforts } }),
  }
}

/** Offer levels every currently enabled model supports, so the default stays valid. */
export function commonReasoningLevels(models) {
  // Non-reasoning models have no levels to intersect. They must not erase the
  // default-level choices offered for the reasoning models beside them.
  const reasoningModels = models.filter(model => model.reasoningEfforts !== false)
  if (reasoningModels.length === 0) return []
  let common = null
  for (const model of reasoningModels) {
    const levels = new Set(Object.keys(model.reasoningEfforts))
    common = common === null ? levels : new Set([...common].filter(level => levels.has(level)))
  }
  return common === null ? [] : THINKING_LEVELS.filter(level => common.has(level))
}
