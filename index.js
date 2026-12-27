/**
 * dsh-vercel-pass — a self-contained Vercel AI Gateway / Token Pass provider
 * for DeepSeek Harness 0.4.
 *
 * Host responsibilities:
 *  - register an independent `vercel-pass` route through ctx.piAiProviders;
 *  - resolve the Gateway key through DSH credentials;
 *  - serve owner-only quota, catalog, settings and report operations;
 *  - observe completed requests made through this plugin for local history.
 *
 * No account pooling, upstream pinning, key failover, agent tools, or proxy
 * process is implemented: those belong to Vercel and to the Harness itself.
 */
import {
  FEATURED_IDS,
  PANEL_PATH,
  PROVIDER_ID,
  THINKING_LEVELS,
  cloneModel,
} from './lib/catalog.js'
import {
  activeModels,
  buildProviderProfile,
  effectiveReasoning,
  normalizeConfig,
  publicState,
  serializeConfig,
} from './lib/config.js'
import {
  GatewayError,
  errorPayload,
  fetchCredits,
  fetchGatewayCatalog,
  fetchSpendReport,
} from './lib/gateway.js'
import { Config } from './lib/schema.js'

export const name = 'vercel-pass'
/** `piAiProviders` comes from DSH's shipped llm-pi-ai adapter; `webServer` serves our owner-only panel. */
export const inject = ['piAiProviders', 'webServer']
export { Config }

const CREDITS_CACHE_MS = 10_000
const CATALOG_CACHE_MS = 5 * 60_000
const HISTORY_LIMIT = 100
const MAX_BODY_BYTES = 64 * 1024

export {
  buildProviderProfile,
  normalizeConfig,
  publicState,
  serializeConfig,
}
export { normalizeCredits, fetchCredits, fetchGatewayCatalog, fetchSpendReport } from './lib/gateway.js'
export { FEATURED_MODELS } from './lib/catalog.js'

function sendJson(res, status, payload) {
  if (res.writableEnded) return
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function bodyError(message) {
  return new GatewayError('bad-request', message)
}

/** Read a small JSON request body without ever buffering an unbounded stream. */
async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new GatewayError('payload-too-large', 'Request body is too large.')
    chunks.push(buffer)
  }
  if (size === 0) return {}
  let parsed
  try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch {
    throw bodyError('Request body must be valid JSON.')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw bodyError('Request body must be a JSON object.')
  return parsed
}

function trimmedString(value, field, max = 160) {
  if (typeof value !== 'string') throw bodyError(`${field} must be a string.`)
  const text = value.trim()
  if (text.length === 0) throw bodyError(`${field} is required.`)
  if (text.length > max) throw bodyError(`${field} is too long.`)
  return text
}

function assertApiKey(value) {
  if (typeof value !== 'string') throw bodyError('API key must be a string.')
  const key = value.trim()
  if (key.length === 0) throw bodyError('API key is empty.')
  // API keys travel in an HTTP header; refuse control characters or spaces
  // before they can reach fetch with a misleading low-level error.
  if (/[\r\n\t\0\x20]/.test(key) || /[\x00-\x1f\x7f]/.test(key)) {
    throw bodyError('API key contains whitespace or control characters. Paste the raw key only.')
  }
  if (key.length > 8192) throw bodyError('API key is too long.')
  return key
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown>} [rawConfig]
 */
export function apply(ctx, rawConfig = {}) {
  let config = normalizeConfig(rawConfig)
  const entry = ctx.fiber?.entry
  /** @type {{credits: any, creditsAt: number, creditsInflight: Promise<any> | null, catalog: any[] | null, catalogAt: number, catalogInflight: Promise<any> | null, report: any | null, history: any[], registration: any}} */
  const state = {
    credits: null,
    creditsAt: 0,
    creditsInflight: null,
    catalog: null,
    catalogAt: 0,
    catalogInflight: null,
    report: null,
    history: [],
    /** Last provider seen for each sessionId; lets the composer pill stay scoped to this plugin's route. */
    sessionProviders: new Map(),
    registration: undefined,
  }

  const getFetch = () => globalThis.fetch
  const credentialsService = () => ctx.get('credentials')

  function logWarning(message, error) {
    try { ctx.logger?.warn?.(`vercel-pass: ${message}${error === undefined ? '' : `: ${error instanceof Error ? error.message : String(error)}`}`) } catch { /* diagnostics are best effort */ }
  }

  function applyProviderRegistration() {
    const profile = buildProviderProfile(config)
    if (state.registration === undefined) {
      state.registration = ctx.piAiProviders.register(PROVIDER_ID, profile)
    } else {
      state.registration.replace(profile)
    }
  }

  try {
    applyProviderRegistration()
  } catch (error) {
    logWarning('provider route could not be registered', error)
    throw error
  }

  // A save through DSH's generic Settings form updates volatile fields in
  // place without remounting this row. Adopt the live values and refresh the
  // registered pi-ai profile (model list, efforts, route-level reasoning).
  ctx.on('loader/volatile-update', () => {
    try {
      const next = normalizeConfig(rawConfig)
      if (JSON.stringify(next) === JSON.stringify(config)) return
      config = next
      state.credits = null
      state.creditsAt = 0
      applyProviderRegistration()
    } catch (error) {
      logWarning('provider route could not adopt updated configuration', error)
    }
  })

  async function persistConfig(next) {
    const editor = ctx.get('configEditor')
    if (editor === undefined || entry === undefined) {
      throw new GatewayError('config-unavailable', 'DSH configuration editor is unavailable; the change was not saved.')
    }
    await editor.edit(entry, () => serializeConfig(next))
    // Volatile fields are live references updated in place by the Loader.
    config = normalizeConfig(rawConfig)
    // Config editing may hot-reload this row. Update the live registration when
    // it is still ours; a withdrawn handle simply means the reloaded apply
    // already registered the new profile.
    try {
      applyProviderRegistration()
    } catch (error) {
      if (!/withdrawn|disposed/i.test(error instanceof Error ? error.message : String(error))) {
        logWarning('provider route could not be updated after saving config', error)
      }
    }
  }

  async function describeKey(ref) {
    const credentials = credentialsService()
    if (credentials === undefined) {
      const value = process.env[ref]
      return { ref, configured: typeof value === 'string' && value.trim() !== '', source: 'environment', writable: false, masked: null }
    }
    try {
      const info = await credentials.describe(ref)
      return {
        ref,
        configured: info?.configured === true,
        source: info?.source ?? null,
        writable: info?.writable === true,
        masked: typeof info?.masked === 'string' ? info.masked : null,
      }
    } catch (error) {
      return { ref, configured: false, source: null, writable: false, masked: null, error: errorPayload(error) }
    }
  }

  async function resolveKey(ref) {
    const credentials = credentialsService()
    if (credentials !== undefined) {
      const hit = await credentials.resolve(ref)
      const value = typeof hit?.value === 'string' ? hit.value.trim() : ''
      return value === '' ? undefined : value
    }
    const value = process.env[ref]
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
  }

  async function readCreditsWithKey() {
    let apiKey
    try {
      apiKey = await resolveKey(config.apiKeyEnv)
    } catch (error) {
      return { ok: false, error: errorPayload(error) }
    }
    if (apiKey === undefined) {
      return {
        ok: false,
        error: { code: 'missing-credential', message: `No credential is configured for ${config.apiKeyEnv}.` },
      }
    }
    try {
      const data = await fetchCredits({ apiKey, fetchImpl: getFetch() })
      return { ok: true, data }
    } catch (error) {
      return { ok: false, error: errorPayload(error) }
    }
  }

  /** Return the cached ledger, refresh when stale, and retain the last good reading on failure. */
  async function refreshCredits(force = false) {
    if (!force && state.credits !== null && state.credits.ok === true && state.credits.stale !== true
      && Date.now() - state.creditsAt < CREDITS_CACHE_MS) return state.credits
    if (state.creditsInflight !== null) return state.creditsInflight
    state.creditsInflight = (async () => {
      const result = await readCreditsWithKey()
      const now = Date.now()
      state.creditsAt = now
      if (result.ok) {
        state.credits = { ok: true, data: result.data, fetchedAt: now, stale: false }
      } else if (state.credits !== null && state.credits.ok === true) {
        state.credits = {
          ok: true,
          data: state.credits.data,
          fetchedAt: state.credits.fetchedAt,
          stale: true,
          error: result.error,
          lastAttemptAt: now,
        }
      } else {
        state.credits = { ok: false, error: result.error, fetchedAt: now }
      }
      return state.credits
    })()
    try {
      return await state.creditsInflight
    } finally {
      state.creditsInflight = null
    }
  }

  /** Fetch the public model catalog at most once per five minutes unless forced. */
  async function refreshCatalog(force = false) {
    if (!force && state.catalog !== null && Date.now() - state.catalogAt < CATALOG_CACHE_MS) {
      return { ok: true, models: state.catalog, fetchedAt: state.catalogAt }
    }
    if (state.catalogInflight !== null) return state.catalogInflight
    state.catalogInflight = (async () => {
      try {
        const models = await fetchGatewayCatalog({ fetchImpl: getFetch() })
        state.catalog = models
        state.catalogAt = Date.now()
        return { ok: true, models, fetchedAt: state.catalogAt }
      } catch (error) {
        if (state.catalog !== null) return { ok: true, models: state.catalog, fetchedAt: state.catalogAt, stale: true, error: errorPayload(error) }
        return { ok: false, error: errorPayload(error) }
      }
    })()
    try {
      return await state.catalogInflight
    } finally {
      state.catalogInflight = null
    }
  }

  async function snapshot() {
    config = normalizeConfig(rawConfig)
    await refreshCredits(false).catch(() => undefined)
    const view = publicState(config)
    return {
      ok: true,
      ...view,
      key: await describeKey(config.apiKeyEnv),
      credits: state.credits,
      history: state.history,
      historyLimit: HISTORY_LIMIT,
      sessionProviders: Object.fromEntries(state.sessionProviders),
      catalog: state.catalog === null ? null : { count: state.catalog.length, fetchedAt: state.catalogAt },
      report: state.report,
    }
  }

  async function updateRuntimeConfig(patch) {
    const next = normalizeConfig({ ...serializeConfig(config), ...patch })
    if (patch.reasoning !== undefined) {
      if (!THINKING_LEVELS.includes(patch.reasoning)) throw bodyError('Unknown reasoning level.')
      if (!effectiveReasoning(next, activeModels(next)) || !activeModels(next).every(model => model.reasoningEfforts === false || Object.hasOwn(model.reasoningEfforts, patch.reasoning))) {
        throw bodyError(`Reasoning level "${patch.reasoning}" is not supported by every active model.`)
      }
    }
    if (patch.refreshIntervalSec !== undefined) {
      if (typeof patch.refreshIntervalSec !== 'number' || !Number.isFinite(patch.refreshIntervalSec)) throw bodyError('refreshIntervalSec must be a number.')
    }
    if (patch.showUsagePill !== undefined && typeof patch.showUsagePill !== 'boolean') throw bodyError('showUsagePill must be a boolean.')
    if (patch.reasoning !== undefined) next.reasoning = patch.reasoning
    if (patch.refreshIntervalSec !== undefined) next.refreshIntervalSec = Math.min(3600, Math.max(5, Math.round(patch.refreshIntervalSec)))
    if (patch.showUsagePill !== undefined) next.showUsagePill = patch.showUsagePill
    await persistConfig(next)
  }

  async function addCustomModel(id) {
    const modelId = trimmedString(id, 'id', 300)
    if (FEATURED_IDS.has(modelId)) throw bodyError('This is a featured Token Pass model; toggle it in the built-in list instead.')
    if (config.customModels.some(model => model.id === modelId)) throw bodyError('This model is already in the custom list.')
    let catalog = await refreshCatalog(false)
    let match = catalog.ok ? catalog.models.find(model => model.id === modelId) : undefined
    if (match === undefined) {
      catalog = await refreshCatalog(true)
      match = catalog.ok ? catalog.models.find(model => model.id === modelId) : undefined
    }
    if (match === undefined) {
      if (!catalog.ok) throw new GatewayError(catalog.error.code, `Could not fetch the Vercel model catalog to resolve "${modelId}".`)
      throw bodyError(`"${modelId}" is not a chat model in Vercel's public catalog.`)
    }
    const next = normalizeConfig({
      ...serializeConfig(config),
      customModels: [...config.customModels, cloneModel(match)],
    })
    await persistConfig(next)
  }

  async function dispatch(action, payload) {
    config = normalizeConfig(rawConfig)
    switch (action) {
      case 'refreshUsage':
      case 'testConnection':
        await refreshCredits(true)
        return { ok: true, state: await snapshot() }
      case 'saveKey': {
        const credentials = credentialsService()
        if (credentials === undefined) throw new GatewayError('credentials-unavailable', 'The DSH credential service is unavailable.')
        const apiKey = assertApiKey(payload.value)
        await credentials.set(config.apiKeyEnv, apiKey)
        state.credits = null
        state.creditsAt = 0
        await refreshCredits(true)
        return { ok: true, state: await snapshot() }
      }
      case 'clearKey': {
        const credentials = credentialsService()
        if (credentials === undefined) throw new GatewayError('credentials-unavailable', 'The DSH credential service is unavailable.')
        await credentials.unset(config.apiKeyEnv)
        state.credits = null
        state.creditsAt = 0
        return { ok: true, state: await snapshot() }
      }
      case 'updateConfig':
        await updateRuntimeConfig(payload)
        return { ok: true, state: await snapshot() }
      case 'toggleFeatured': {
        const id = trimmedString(payload.id, 'id', 300)
        if (!FEATURED_IDS.has(id)) throw bodyError('Unknown featured model id.')
        if (typeof payload.enabled !== 'boolean') throw bodyError('enabled must be a boolean.')
        const disabled = new Set(config.disabledFeatured)
        if (payload.enabled) disabled.delete(id)
        else disabled.add(id)
        const next = normalizeConfig({ ...serializeConfig(config), disabledFeatured: [...disabled] })
        if (activeModels(next).length === 0) throw bodyError('Keep at least one model enabled.')
        await persistConfig(next)
        return { ok: true, state: await snapshot() }
      }
      case 'addCustomModel':
        await addCustomModel(payload.id)
        return { ok: true, state: await snapshot() }
      case 'removeCustomModel': {
        const id = trimmedString(payload.id, 'id', 300)
        const customModels = config.customModels.filter(model => model.id !== id)
        if (customModels.length === config.customModels.length) throw bodyError('This custom model is not configured.')
        const next = normalizeConfig({ ...serializeConfig(config), customModels })
        if (activeModels(next).length === 0) throw bodyError('Keep at least one model enabled.')
        await persistConfig(next)
        return { ok: true, state: await snapshot() }
      }
      case 'refreshCatalog': {
        const result = await refreshCatalog(true)
        if (!result.ok) return { ok: false, error: result.error, state: await snapshot() }
        return { ok: true, catalog: { models: result.models, fetchedAt: result.fetchedAt, stale: result.stale === true, error: result.error }, state: await snapshot() }
      }
      case 'queryReport': {
        const startDate = trimmedString(payload.startDate, 'startDate', 10)
        const endDate = trimmedString(payload.endDate, 'endDate', 10)
        const groupBy = typeof payload.groupBy === 'string' && payload.groupBy !== '' ? payload.groupBy : 'model'
        const apiKey = await resolveKey(config.apiKeyEnv)
        if (apiKey === undefined) throw new GatewayError('missing-credential', `No credential is configured for ${config.apiKeyEnv}.`)
        try {
          const report = await fetchSpendReport({
            apiKey,
            startDate,
            endDate,
            groupBy,
            datePart: typeof payload.datePart === 'string' ? payload.datePart : 'day',
            filterModel: typeof payload.model === 'string' ? payload.model : '',
            fetchImpl: getFetch(),
          })
          state.report = { ...report, fetchedAt: Date.now(), query: { startDate, endDate, groupBy, datePart: payload.datePart === 'hour' ? 'hour' : 'day', model: typeof payload.model === 'string' ? payload.model.trim() : '' } }
          return { ok: true, report: state.report, state: await snapshot() }
        } catch (error) {
          return { ok: false, error: errorPayload(error), state: await snapshot() }
        }
      }
      case 'clearHistory':
        state.history.length = 0
        return { ok: true, state: await snapshot() }
      default:
        throw bodyError(`Unknown action "${String(action)}".`)
    }
  }

  // One in-flight action at a time. Every action rebases on the persisted
  // config and writes the whole serialized config back, so two concurrent
  // actions would silently drop whichever edit committed first (observed with
  // parallel model toggles from two browser tabs). Reads stay unserialized.
  let actionChain = Promise.resolve()
  function enqueueAction(action, payload) {
    const run = actionChain.then(() => dispatch(action, payload), () => dispatch(action, payload))
    actionChain = run.then(() => undefined, () => undefined)
    return run
  }

  // Capture one bounded local history row per request that uses this plugin's
  // route. It contains only usage metadata: no prompts, responses or keys.
  ctx.on('llm/stream', async function* observeVercelPass(options, next) {
    const observedSessionId = options?.sessionId === undefined ? null : String(options.sessionId)
    if (observedSessionId !== null) {
      state.sessionProviders.set(observedSessionId, options?.provider === PROVIDER_ID ? PROVIDER_ID : String(options?.provider ?? ''))
      if (state.sessionProviders.size > 500) state.sessionProviders.delete(state.sessionProviders.keys().next().value)
    }
    if (options?.provider !== PROVIDER_ID) {
      yield* next()
      return
    }
    const startedAt = Date.now()
    let usage = null
    let finishKind = null
    let requestId = null
    let ok = false
    let failure = ''
    try {
      for await (const chunk of next()) {
        if (chunk?.type === 'usage' && chunk.usage !== null && typeof chunk.usage === 'object') usage = chunk.usage
        if (chunk?.type === 'finish') {
          finishKind = typeof chunk.reason?.kind === 'string' ? chunk.reason.kind : null
          requestId = chunk.requestId === undefined ? null : String(chunk.requestId)
        }
        yield chunk
      }
      ok = finishKind !== null && finishKind !== 'error' && finishKind !== 'aborted'
      if (!ok && finishKind === null) finishKind = 'incomplete'
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error)
      throw error
    } finally {
      state.history.unshift({
        timestamp: startedAt,
        elapsedMs: Date.now() - startedAt,
        sessionId: observedSessionId,
        model: String(options.model ?? ''),
        reasoningEffort: options.reasoningEffort === undefined ? null : String(options.reasoningEffort),
        purpose: options.purpose === undefined ? null : String(options.purpose),
        usage: usage === null ? null : {
          inputTokens: Number.isFinite(usage.inputTokens) ? usage.inputTokens : 0,
          outputTokens: Number.isFinite(usage.outputTokens) ? usage.outputTokens : 0,
          ...(Number.isFinite(usage.totalTokens) ? { totalTokens: usage.totalTokens } : {}),
          ...(Number.isFinite(usage.cacheReadTokens) ? { cacheReadTokens: usage.cacheReadTokens } : {}),
          ...(Number.isFinite(usage.cacheWriteTokens) ? { cacheWriteTokens: usage.cacheWriteTokens } : {}),
          ...(Number.isFinite(usage.reasoningTokens) ? { reasoningTokens: usage.reasoningTokens } : {}),
        },
        finishKind,
        requestId,
        ok,
        ...(failure === '' ? {} : { error: failure.slice(0, 240) }),
      })
      if (state.history.length > HISTORY_LIMIT) state.history.length = HISTORY_LIMIT
    }
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: PANEL_PATH,
    auth: 'required',
    handler: async (req, res, peer) => {
      if (peer?.principal?.kind !== 'owner') {
        sendJson(res, 403, { ok: false, error: { code: 'owner-required', message: 'Owner access is required.' } })
        return
      }
      if (req.method === 'GET') {
        try {
          sendJson(res, 200, await snapshot())
        } catch (error) {
          sendJson(res, 500, { ok: false, error: errorPayload(error) })
        }
        return
      }
      if (req.method !== 'POST') {
        res.setHeader('allow', 'GET, POST')
        sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'Use GET for state or POST for an action.' } })
        return
      }
      try {
        const payload = await readJsonBody(req)
        const action = trimmedString(payload.action, 'action', 80)
        const result = await enqueueAction(action, payload)
        sendJson(res, 200, result)
      } catch (error) {
        const known = error instanceof GatewayError
        const status = known && error.code === 'payload-too-large' ? 413 : 200
        sendJson(res, status, { ok: false, error: errorPayload(error) })
      }
    },
  }), `vercel-pass: owner API ${PANEL_PATH}`)
}
