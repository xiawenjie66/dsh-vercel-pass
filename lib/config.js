/**
 * Plugin configuration: pure normalization, serialization and the provider
 * profile handed to DSH's pi-ai registry. Settings never hold secret values;
 * `apiKeyEnv` is the name of a credential reference resolved by DSH.
 */
import {
  DEFAULT_API_KEY_ENV,
  DEFAULT_REASONING,
  DEFAULT_REFRESH_INTERVAL_SEC,
  DISPLAY_NAME,
  FEATURED_IDS,
  FEATURED_MODELS,
  GATEWAY_V1,
  PROVIDER_ID,
  THINKING_LEVELS,
  commonReasoningLevels,
  toPiAiModel,
  validateStoredModel,
} from './catalog.js'

export const REFRESH_MIN_SEC = 5
export const REFRESH_MAX_SEC = 3600
export const DEFAULT_SHOW_USAGE_PILL = true

function validRef(value) {
  return typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(value)
}

function validInterval(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_REFRESH_INTERVAL_SEC
  return Math.min(REFRESH_MAX_SEC, Math.max(REFRESH_MIN_SEC, Math.round(value)))
}

/** A Cordis volatile config field is a live reference read with `.get()`. */
export function isLiveRef(value) {
  return value !== null && typeof value === 'object' && typeof value.get === 'function'
}

/** Resolve every top-level volatile field of a raw plugin config to its current value. */
export function resolveLiveConfig(raw) {
  if (isLiveRef(raw)) raw = raw.get()
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, isLiveRef(value) ? value.get() : value]),
  )
}

/**
 * Normalize any raw plugin row config. Unknown keys are ignored and immutable
 * snapshots are returned so callers cannot accidentally mutate parsed YAML.
 */
export function normalizeConfig(raw) {
  const source = resolveLiveConfig(raw)
  const disabledList = Array.isArray(source.disabledFeatured) ? source.disabledFeatured : []
  const disabledFeatured = [...new Set(disabledList.filter(id => typeof id === 'string' && FEATURED_IDS.has(id)))]
  const customModels = []
  const seen = new Set()
  if (Array.isArray(source.customModels)) {
    for (const entry of source.customModels) {
      try {
        const model = validateStoredModel(entry)
        if (FEATURED_IDS.has(model.id) || seen.has(model.id)) continue
        seen.add(model.id)
        customModels.push(model)
      } catch {
        // A malformed persisted custom entry is dropped rather than taking the
        // whole provider offline. The panel still shows the rest of the config.
      }
    }
  }
  return {
    apiKeyEnv: validRef(source.apiKeyEnv) ? source.apiKeyEnv : DEFAULT_API_KEY_ENV,
    reasoning: THINKING_LEVELS.includes(source.reasoning) ? source.reasoning : DEFAULT_REASONING,
    refreshIntervalSec: validInterval(source.refreshIntervalSec),
    showUsagePill: typeof source.showUsagePill === 'boolean' ? source.showUsagePill : DEFAULT_SHOW_USAGE_PILL,
    disabledFeatured,
    customModels,
  }
}

/** Active models in picker order: featured list first, then custom additions. */
export function activeModels(config) {
  const disabled = new Set(config.disabledFeatured)
  const featured = FEATURED_MODELS.filter(model => !disabled.has(model.id)).map(model => ({
    ...model,
    input: [...model.input],
    reasoningEfforts: { ...model.reasoningEfforts },
    featured: true,
  }))
  const custom = config.customModels.map(model => ({
    ...model,
    input: [...model.input],
    reasoningEfforts: model.reasoningEfforts === false ? false : { ...model.reasoningEfforts },
    featured: false,
  }))
  return [...featured, ...custom]
}

/**
 * Choose a route-level default effort that every active model declares.
 * The stored preference wins only when it is common; otherwise `high` or the
 * strongest common level keeps the provider valid as the model set changes.
 */
export function effectiveReasoning(config, models = activeModels(config)) {
  const common = commonReasoningLevels(models)
  if (common.includes(config.reasoning)) return config.reasoning
  if (common.includes(DEFAULT_REASONING)) return DEFAULT_REASONING
  const nonOff = common.filter(level => level !== 'off')
  return nonOff[nonOff.length - 1] ?? 'high'
}

/**
 * Build the profile DSH's pi-ai adapter consumes for our independent route.
 * Chat Completions is the documented DSH -> AI Gateway path and makes the
 * Vercel effort values map directly to `reasoning_effort`.
 */
export function buildProviderProfile(config) {
  const models = activeModels(config)
  if (models.length === 0) throw new Error('vercel-pass needs at least one enabled or custom model.')
  const profile = {
    apiKeyEnv: config.apiKeyEnv,
    displayName: DISPLAY_NAME,
    api: 'openai-completions',
    baseURL: GATEWAY_V1,
    // pi-ai would otherwise send OpenAI-only `store:false` to the Gateway.
    // Vercel documents max_completion_tokens and reasoning_effort, so state
    // those protocol facts explicitly instead of relying on provider-name
    // auto-detection for a route named `vercel-pass`.
    compat: {
      supportsStore: false,
      supportsDeveloperRole: false,
      supportsReasoningEffort: true,
      maxTokensField: 'max_completion_tokens',
      thinkingFormat: 'openai',
    },
    models: models.map(toPiAiModel),
  }
  // A route-level default is only meaningful when at least one active model
  // exposes reasoning levels. A route with only non-reasoning models omits it.
  if (commonReasoningLevels(models).length > 0) profile.reasoning = effectiveReasoning(config, models)
  return profile
}

/** What gets persisted back to the profile's cordis.patch.yml. */
export function serializeConfig(config) {
  return {
    apiKeyEnv: config.apiKeyEnv,
    reasoning: config.reasoning,
    refreshIntervalSec: config.refreshIntervalSec,
    showUsagePill: config.showUsagePill,
    disabledFeatured: [...config.disabledFeatured],
    customModels: config.customModels.map(model => ({
      id: model.id,
      name: model.name,
      contextWindow: model.contextWindow,
      maxTokens: model.maxTokens,
      input: [...model.input],
      reasoningEfforts: model.reasoningEfforts === false ? false : { ...model.reasoningEfforts },
    })),
  }
}

/** Client-safe summary of the active route. */
export function publicState(config) {
  const models = activeModels(config)
  return {
    provider: PROVIDER_ID,
    displayName: DISPLAY_NAME,
    gatewayBaseURL: GATEWAY_V1,
    config: {
      apiKeyEnv: config.apiKeyEnv,
      reasoning: config.reasoning,
      effectiveReasoning: commonReasoningLevels(models).length > 0 ? effectiveReasoning(config, models) : null,
      refreshIntervalSec: config.refreshIntervalSec,
      showUsagePill: config.showUsagePill,
      disabledFeatured: [...config.disabledFeatured],
    },
    models: models.map(model => ({
      id: model.id,
      name: model.name,
      contextWindow: model.contextWindow,
      maxTokens: model.maxTokens,
      input: [...model.input],
      reasoningEfforts: model.reasoningEfforts === false ? false : { ...model.reasoningEfforts },
      featured: model.featured,
    })),
    featured: FEATURED_MODELS.map(model => ({
      id: model.id,
      name: model.name,
      contextWindow: model.contextWindow,
      maxTokens: model.maxTokens,
      input: [...model.input],
      reasoningEfforts: { ...model.reasoningEfforts },
      enabled: !config.disabledFeatured.includes(model.id),
    })),
    defaultReasoningOptions: commonReasoningLevels(models),
  }
}
