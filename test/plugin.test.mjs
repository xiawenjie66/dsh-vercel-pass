import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../index.js'

const creditsBody = {
  balance: '12.5',
  token_pass: {
    granted: '5', remaining: '4', resets_at: '2027-01-23T08:00:00.000Z',
    window: { limit: '1', used: '0.25', started_at: '2026-12-27T01:00:00.000Z', resets_at: '2026-12-27T06:00:00.000Z' },
  },
  total_used: '8',
}
const catalogBody = {
  data: [
    { id: 'acme/custom-chat', name: 'Acme Custom', type: 'language', context_window: 4096, max_tokens: 512, modalities: { input: ['text', 'image'] }, reasoning_options: [{ type: 'effort', values: ['low', 'high'] }] },
    { id: 'other/video', name: 'Video', type: 'video' },
  ],
}
const reportBody = { results: [{ model: 'zai/glm-5.3', total_cost: '0.12', request_count: '3', input_tokens: 1000 }] }

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function setup({ apiKey = 'secret-test-key', fetchImpl } = {}) {
  const values = new Map()
  if (apiKey !== undefined) values.set('AI_GATEWAY_API_KEY', apiKey)
  const calls = []
  const fetchMock = fetchImpl ?? (async (url, init) => {
    calls.push({ url: String(url), init })
    const path = new URL(String(url)).pathname
    if (path === '/v1/credits') return jsonResponse(creditsBody)
    if (path === '/v1/models') return jsonResponse(catalogBody)
    if (path === '/v1/report') return jsonResponse(reportBody)
    return jsonResponse({ error: { message: 'unknown test path' } }, 404)
  })
  const credentials = {
    async resolve(ref) { return values.has(ref) ? { value: values.get(ref), source: 'stored' } : undefined },
    async describe(ref) { return { configured: values.has(ref), source: values.has(ref) ? 'stored' : undefined, writable: true, masked: values.has(ref) ? 'secr…key' : undefined } },
    async set(ref, value) { values.set(ref, value) },
    async unset(ref) { values.delete(ref) },
  }
  const sharedConfig = {}
  let edits = 0
  const configEditor = { async edit(_entry, change) {
    const next = change(sharedConfig)
    for (const key of Object.keys(sharedConfig)) delete sharedConfig[key]
    Object.assign(sharedConfig, next)
    edits++
  } }
  let registered = null
  let route = null
  const listeners = []
  const ctx = {
    fiber: { entry: { options: { id: 'vercel-pass' } } },
    logger: { warn() {} },
    effect(fn) { return fn() },
    on(event, listener) { listeners.push([event, listener]); return () => {} },
    get(name) { if (name === 'credentials') return credentials; if (name === 'configEditor') return configEditor; return undefined },
    piAiProviders: { register(provider, profile) {
      const handle = () => { if (registered?.handle === handle) registered = null }
      registered = { provider, profile, handle }
      handle.replace = next => { if (registered?.handle !== handle) throw new Error('withdrawn registration'); registered = { provider, profile: next, handle } }
      return handle
    } },
    webServer: { register(routeDef) { route = routeDef; return () => {} } },
  }
  const originalFetch = globalThis.fetch
  globalThis.fetch = fetchMock
  apply(ctx, sharedConfig)
  async function call(method, payload, peer = { principal: { kind: 'owner' } }) {
    const chunks = payload === undefined ? [] : [Buffer.from(JSON.stringify(payload))]
    const req = { method, async *[Symbol.asyncIterator]() { for (const chunk of chunks) yield chunk } }
    const res = {
      statusCode: 200, headers: {}, writableEnded: false,
      setHeader(name, value) { this.headers[name] = value },
      end(text) { this.body = text; this.writableEnded = true },
    }
    await route.handler(req, res, peer)
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  return {
    calls, values, ctx, call, listeners,
    get registered() { return registered },
    get route() { return route },
    get edits() { return edits },
    get rawConfig() { return sharedConfig },
    restore() { globalThis.fetch = originalFetch },
  }
}

test('apply registers an independent vercel-pass route and serves a full state snapshot', async () => {
  const t = setup()
  try {
    assert.equal(t.registered.provider, 'vercel-pass')
    assert.equal(t.registered.profile.api, 'openai-completions')
    assert.equal(t.registered.profile.baseURL, 'https://ai-gateway.vercel.sh/v1')
    assert.equal(t.registered.profile.models.length, 9)
    assert.equal(t.registered.profile.reasoning, 'high')
    assert.equal(t.route.path, '/vercel-pass/api')
    assert.equal(t.route.auth, 'required')
    assert.equal(t.listeners.filter(([event]) => event === 'llm/stream').length, 1)

    const { status, body } = await t.call('GET')
    assert.equal(status, 200)
    assert.equal(body.ok, true)
    assert.equal(body.provider, 'vercel-pass')
    assert.equal(body.models.length, 9)
    assert.equal(body.key.configured, true)
    assert.equal(body.credits.ok, true)
    assert.equal(body.credits.data.totalUsed, 8)
    assert.equal(body.credits.data.tokenPass.window.used, 0.25)
    assert.ok(t.calls.some(call => call.url === 'https://ai-gateway.vercel.sh/v1/credits'))
    assert.equal(JSON.stringify(body).includes('secret-test-key'), false)

    const denied = await t.call('GET', undefined, { principal: { kind: 'guest' } })
    assert.equal(denied.status, 403)
    const badMethod = await t.call('PUT')
    assert.equal(badMethod.status, 405)
  } finally { t.restore() }
})

test('settings, model toggles, custom catalog models, reports and history actions work', async () => {
  const t = setup()
  try {
    let result = await t.call('POST', { action: 'updateConfig', reasoning: 'max', refreshIntervalSec: 60, showUsagePill: false })
    assert.equal(result.body.ok, true)
    assert.equal(t.registered.profile.reasoning, 'max')
    assert.equal(result.body.state.config.refreshIntervalSec, 60)
    assert.equal(result.body.state.config.showUsagePill, false)
    assert.equal(t.edits, 1)

    result = await t.call('POST', { action: 'updateConfig', reasoning: 'medium' })
    assert.equal(result.body.ok, false)
    assert.equal(result.body.error.code, 'bad-request')
    assert.equal(t.edits, 1)

    result = await t.call('POST', { action: 'toggleFeatured', id: 'zai/glm-5.3', enabled: false })
    assert.equal(result.body.ok, true)
    assert.equal(t.registered.profile.models.length, 8)
    assert.deepEqual(result.body.state.config.disabledFeatured, ['zai/glm-5.3'])

    result = await t.call('POST', { action: 'addCustomModel', id: 'cool/model-does-not-exist' })
    assert.equal(result.body.ok, false)
    assert.equal(result.body.error.code, 'bad-request')

    result = await t.call('POST', { action: 'addCustomModel', id: 'acme/custom-chat' })
    assert.equal(result.body.ok, true)
    assert.equal(result.body.state.models.length, 9)
    const custom = result.body.state.models.at(-1)
    assert.equal(custom.id, 'acme/custom-chat')
    assert.equal(custom.featured, false)
    assert.deepEqual(custom.reasoningEfforts, { low: 'low', high: 'high' })
    assert.equal(t.registered.profile.models.at(-1).contextWindow, 4096)

    result = await t.call('POST', { action: 'refreshCatalog' })
    assert.equal(result.body.ok, true)
    assert.equal(result.body.catalog.models.length, 1)
    assert.equal(result.body.catalog.models[0].id, 'acme/custom-chat')

    result = await t.call('POST', { action: 'queryReport', startDate: '2026-12-01', endDate: '2026-12-27', groupBy: 'model' })
    assert.equal(result.body.ok, true)
    assert.equal(result.body.report.rows.length, 1)
    assert.equal(result.body.report.rows[0].total_cost, 0.12)
    assert.equal(result.body.state.report.rows[0].request_count, 3)
    const reportCall = t.calls.find(call => call.url.includes('/v1/report'))
    assert.ok(reportCall.url.includes('group_by=model'))
    assert.equal(reportCall.init.headers.Authorization, 'Bearer secret-test-key')

    result = await t.call('POST', { action: 'removeCustomModel', id: 'acme/custom-chat' })
    assert.equal(result.body.ok, true)
    assert.equal(result.body.state.models.length, 8)
    assert.equal(t.registered.profile.models.length, 8)

    result = await t.call('POST', { action: 'saveKey', value: '  second-key\n' })
    assert.equal(result.body.ok, true)
    assert.equal(t.values.get('AI_GATEWAY_API_KEY'), 'second-key')
    assert.equal(JSON.stringify(result.body).includes('second-key'), false)

    result = await t.call('POST', { action: 'saveKey', value: 'bad key with spaces' })
    assert.equal(result.body.ok, false)
    assert.equal(t.values.get('AI_GATEWAY_API_KEY'), 'second-key')

    result = await t.call('POST', { action: 'clearKey' })
    assert.equal(result.body.ok, true)
    assert.equal(t.values.has('AI_GATEWAY_API_KEY'), false)
    assert.equal(result.body.state.key.configured, false)
    assert.equal(result.body.state.credits.ok, false)
    assert.equal(result.body.state.credits.error.code, 'missing-credential')

    result = await t.call('POST', { action: 'not-an-action' })
    assert.equal(result.body.ok, false)
    assert.equal(result.body.error.code, 'bad-request')
  } finally { t.restore() }
})

test('concurrent actions are serialized so no persisted edit is lost', async () => {
  const t = setup()
  try {
    // Each action rebases on the persisted config and writes it back
    // wholesale. Without serialization, parallel writes would each commit a
    // snapshot computed from the same base and drop the other's edit.
    const [first, second, third] = await Promise.all([
      t.call('POST', { action: 'toggleFeatured', id: 'zai/glm-5.3', enabled: false }),
      t.call('POST', { action: 'toggleFeatured', id: 'zai/glm-5.4', enabled: false }),
      t.call('POST', { action: 'addCustomModel', id: 'acme/custom-chat' }),
    ])
    assert.equal(first.body.ok, true)
    assert.equal(second.body.ok, true)
    assert.equal(third.body.ok, true)

    const { body } = await t.call('GET')
    assert.equal(body.ok, true)
    assert.deepEqual(body.config.disabledFeatured.sort(), ['zai/glm-5.3', 'zai/glm-5.4'])
    assert.equal(body.models.length, 8) // 9 featured - 2 disabled + 1 custom
    assert.ok(body.models.some(model => model.id === 'acme/custom-chat'))
    assert.equal(t.registered.profile.models.length, 8)
  } finally { t.restore() }
})

test('the llm/stream observer records bounded metadata only for this route and tracks session provider', async () => {
  const t = setup()
  try {
    const observer = t.listeners.find(([event]) => event === 'llm/stream')[1]
    async function drain(options, chunks) {
      async function* next() { for (const chunk of chunks) yield chunk }
      const seen = []
      for await (const chunk of observer(options, next)) seen.push(chunk)
      return seen
    }
    const chunks = [
      { type: 'usage', usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15, cacheReadTokens: 2, reasoningTokens: 3 } },
      { type: 'finish', reason: { kind: 'stop' }, requestId: 'gen_123' },
    ]
    const seen = await drain({ provider: 'vercel-pass', sessionId: 'session-a', model: 'deepseek/deepseek-v4.1-flash', reasoningEffort: 'high' }, chunks)
    assert.deepEqual(seen, chunks)
    let state = await t.call('GET')
    assert.equal(state.body.history.length, 1)
    assert.deepEqual(state.body.history[0], {
      timestamp: state.body.history[0].timestamp, elapsedMs: state.body.history[0].elapsedMs,
      sessionId: 'session-a', model: 'deepseek/deepseek-v4.1-flash', reasoningEffort: 'high', purpose: null,
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15, cacheReadTokens: 2, reasoningTokens: 3 },
      finishKind: 'stop', requestId: 'gen_123', ok: true,
    })
    assert.equal(state.body.sessionProviders['session-a'], 'vercel-pass')
    assert.equal(JSON.stringify(state.body.history).includes('prompt'), false)

    await drain({ provider: 'deepseek', sessionId: 'session-b', model: 'deepseek-flash' }, [{ type: 'finish', reason: { kind: 'stop' } }])
    state = await t.call('GET')
    assert.equal(state.body.history.length, 1)
    assert.equal(state.body.sessionProviders['session-b'], 'deepseek')

    await assert.rejects(drain({ provider: 'vercel-pass', sessionId: 'session-c', model: 'deepseek/deepseek-v4.1-flash' }, [{ type: 'usage', usage: { inputTokens: 1, outputTokens: 1 } }]).then(() => { throw new Error('no') }), /no/)
    state = await t.call('GET')
    assert.equal(state.body.history.length, 2)
    assert.equal(state.body.history[0].sessionId, 'session-c')
    assert.equal(state.body.history[0].ok, false)
    assert.equal(state.body.history[0].finishKind, 'incomplete')
    assert.equal(state.body.history[0].usage.inputTokens, 1)

    const cleared = await t.call('POST', { action: 'clearHistory' })
    assert.equal(cleared.body.ok, true)
    assert.deepEqual(cleared.body.state.history, [])
    state = await t.call('GET')
    assert.deepEqual(state.body.history, [])
  } finally { t.restore() }
})

test('report errors are returned as stable payloads', async () => {
  const t = setup({ fetchImpl: async (url) => {
    if (url.includes('/v1/report')) return jsonResponse({ error: { message: 'Hobby and Pro-trial plans cannot use this endpoint' } }, 403)
    if (url.includes('/v1/credits')) return jsonResponse(creditsBody)
    return jsonResponse({ data: [] })
  } })
  try {
    const result = await t.call('POST', { action: 'queryReport', startDate: '2026-12-01', endDate: '2026-12-27', groupBy: 'model' })
    assert.equal(result.body.ok, false)
    assert.equal(result.body.error.code, 'forbidden')
    assert.equal(result.body.error.upstreamStatus, 403)
    assert.match(result.body.error.message, /Hobby/)
  } finally { t.restore() }
})
