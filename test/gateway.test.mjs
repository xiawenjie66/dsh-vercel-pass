import test from 'node:test'
import assert from 'node:assert/strict'
import {
  GatewayError,
  errorPayload,
  fetchCredits,
  fetchGatewayCatalog,
  fetchSpendReport,
  normalizeCredits,
  readAmount,
  requestJson,
} from '../lib/gateway.js'

const creditsBody = {
  balance: '95.50',
  token_pass: {
    granted: '5',
    remaining: '4.50',
    resets_at: '2027-01-23T08:00:00.000Z',
    window: { limit: '1', used: '0.25', started_at: '2026-12-27T01:00:00.000Z', resets_at: '2026-12-27T06:00:00.000Z' },
  },
  total_used: '4.50',
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

test('normalizeCredits keeps amounts nullable and understands a missing Token Pass', () => {
  assert.deepEqual(normalizeCredits(creditsBody), {
    balance: 95.5, totalUsed: 4.5,
    tokenPass: { granted: 5, remaining: 4.5, resetsAt: '2027-01-23T08:00:00.000Z', window: { limit: 1, used: 0.25, startedAt: '2026-12-27T01:00:00.000Z', resetsAt: '2026-12-27T06:00:00.000Z' } },
  })
  assert.equal(normalizeCredits({ balance: '0', token_pass: null }).tokenPass, null)
  const unknown = normalizeCredits({ token_pass: { remaining: null, window: { limit: '1', used: '0' } } })
  assert.equal(unknown.tokenPass.remaining, null)
  assert.equal(unknown.tokenPass.window.used, 0)
  assert.throws(() => normalizeCredits([]), /unrecognized credits/)
})

test('readAmount accepts decimal strings and rejects junk', () => {
  assert.equal(readAmount('12.5'), 12.5)
  assert.equal(readAmount(2), 2)
  assert.equal(readAmount(''), null)
  assert.equal(readAmount('abc'), null)
  assert.equal(readAmount(Infinity), null)
})

test('fetchCredits sends the bearer token and classifies failures', async () => {
  let seen
  const fetchImpl = async (url, init) => {
    seen = { url, init }
    return jsonResponse(creditsBody)
  }
  const data = await fetchCredits({ apiKey: ' secret ', fetchImpl })
  assert.equal(data.balance, 95.5)
  assert.equal(seen.url, 'https://ai-gateway.vercel.sh/v1/credits')
  assert.equal(seen.init.headers.Authorization, 'Bearer secret')
  await assert.rejects(fetchCredits({ apiKey: '', fetchImpl }), error => error instanceof GatewayError && error.code === 'missing-credential')
  for (const [status, code] of [[401, 'unauthorized'], [403, 'forbidden'], [429, 'rate-limited'], [500, 'upstream']]) {
    await assert.rejects(fetchCredits({ apiKey: 'k', fetchImpl: async () => jsonResponse({ error: { message: 'nope' } }, status) }),
      error => error instanceof GatewayError && error.code === code && error.upstreamStatus === status)
  }
})

test('network and timeout failures produce stable codes', async () => {
  await assert.rejects(fetchCredits({ apiKey: 'k', fetchImpl: async () => { throw new TypeError('offline') } }),
    error => error instanceof GatewayError && error.code === 'network')
  await assert.rejects(fetchCredits({ apiKey: 'k', timeoutMs: 15, fetchImpl: async (_url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
  }) }), error => error instanceof GatewayError && error.code === 'timeout')
  assert.deepEqual(errorPayload(new GatewayError('network', 'offline')), { code: 'network', message: 'offline' })
})

test('requestJson rejects non-JSON success bodies', async () => {
  await assert.rejects(requestJson('https://example.test', { fetchImpl: async () => new Response('not json', { status: 200 }) }),
    error => error instanceof GatewayError && error.code === 'invalid-response')
})

test('fetchGatewayCatalog normalizes chat models', async () => {
  const models = await fetchGatewayCatalog({ fetchImpl: async url => {
    assert.equal(url, 'https://ai-gateway.vercel.sh/v1/models')
    return jsonResponse({ data: [{ id: 'a/chat', type: 'language', context_window: 1000, max_tokens: 100, modalities: { input: ['text', 'image'] } }] })
  } })
  assert.equal(models.length, 1)
  assert.equal(models[0].name, 'a/chat')
  assert.deepEqual(models[0].input, ['text', 'image'])
})

test('fetchSpendReport validates dates, builds query parameters and numbers metrics', async () => {
  let seenUrl
  const report = await fetchSpendReport({
    apiKey: 'k', startDate: '2026-12-01', endDate: '2026-12-27', groupBy: 'model', filterModel: 'zai/glm-5.3',
    fetchImpl: async url => { seenUrl = url; return jsonResponse({ results: [{ model: 'zai/glm-5.3', total_cost: '0.12', request_count: '3', input_tokens: 1000 }] }) },
  })
  const url = new URL(seenUrl)
  assert.equal(url.pathname, '/v1/report')
  assert.equal(url.searchParams.get('start_date'), '2026-12-01')
  assert.equal(url.searchParams.get('end_date'), '2026-12-27')
  assert.equal(url.searchParams.get('group_by'), 'model')
  assert.equal(url.searchParams.get('model'), 'zai/glm-5.3')
  assert.deepEqual(report.rows[0], { model: 'zai/glm-5.3', total_cost: 0.12, request_count: 3, input_tokens: 1000 })
  await assert.rejects(fetchSpendReport({ apiKey: 'k', startDate: '2026-13-01', endDate: '2026-12-27', fetchImpl: async () => jsonResponse({}) }), /real calendar date/)
  await assert.rejects(fetchSpendReport({ apiKey: 'k', startDate: '2026-12-28', endDate: '2026-12-27', fetchImpl: async () => jsonResponse({}) }), /must not be after/)
  await assert.rejects(fetchSpendReport({ apiKey: 'k', startDate: '2026-12-01', endDate: '2026-12-27', groupBy: 'bogus', fetchImpl: async () => jsonResponse({}) }), /Unsupported report grouping/)
  await assert.rejects(fetchSpendReport({ apiKey: 'k', startDate: '2026-12-01', endDate: '2026-12-27', fetchImpl: async () => jsonResponse({ error: { message: 'Hobby not supported' } }, 403) }),
    error => error instanceof GatewayError && error.code === 'forbidden' && error.detail.includes('Hobby'))
})
