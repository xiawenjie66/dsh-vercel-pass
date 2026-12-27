/**
 * Vercel AI Gateway HTTP reads used by dsh-vercel-pass.
 *
 * Only public model discovery, the team credits ledger, and paid-plan spend
 * reports live here. None of these functions knows about DSH; they accept an
 * injected fetch so tests never need a real key or network.
 */
import {
  CREDITS_URL,
  MODELS_URL,
  REPORT_URL,
  normalizeGatewayCatalog,
} from './catalog.js'

export const DEFAULT_REQUEST_TIMEOUT_MS = 20_000

/** A classification the client can translate without exposing upstream internals. */
export class GatewayError extends Error {
  constructor(code, message, options = {}) {
    super(message)
    this.name = 'GatewayError'
    this.code = code
    this.httpStatus = options.httpStatus
    this.upstreamStatus = options.upstreamStatus
    this.detail = options.detail ?? ''
  }
}

/** Convert an unknown failure into a small JSON-safe error object. */
export function errorPayload(error) {
  if (error instanceof GatewayError) {
    return {
      code: error.code,
      message: error.message,
      ...(error.upstreamStatus === undefined ? {} : { upstreamStatus: error.upstreamStatus }),
      ...(error.detail === '' ? {} : { detail: error.detail }),
    }
  }
  return { code: 'unknown', message: error instanceof Error ? error.message : String(error) }
}

/** Read a numeric amount that the Gateway sends as a decimal string (or number). */
export function readAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || value.trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function readTimestamp(value) {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

/**
 * Normalize GET /v1/credits. Both the documented fields and the extra
 * `granted` field observed on live replies are accepted; amounts stay nullable
 * when the upstream omitted them, so the UI can say "unknown" rather than
 * inventing a zero.
 */
export function normalizeCredits(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new GatewayError('invalid-response', 'AI Gateway returned an unrecognized credits response.')
  }
  const rawPass = body.token_pass
  let tokenPass = null
  if (rawPass !== null && rawPass !== undefined) {
    if (typeof rawPass !== 'object' || Array.isArray(rawPass)) {
      throw new GatewayError('invalid-response', 'AI Gateway returned an unrecognized Token Pass object.')
    }
    const rawWindow = rawPass.window
    let window = null
    if (rawWindow !== null && rawWindow !== undefined) {
      if (typeof rawWindow !== 'object' || Array.isArray(rawWindow)) {
        throw new GatewayError('invalid-response', 'AI Gateway returned an unrecognized Token Pass window.')
      }
      window = {
        limit: readAmount(rawWindow.limit),
        used: readAmount(rawWindow.used),
        startedAt: readTimestamp(rawWindow.started_at),
        resetsAt: readTimestamp(rawWindow.resets_at),
      }
    }
    tokenPass = {
      granted: readAmount(rawPass.granted),
      remaining: rawPass.remaining === null ? null : readAmount(rawPass.remaining),
      resetsAt: readTimestamp(rawPass.resets_at),
      window,
    }
  }
  return {
    balance: readAmount(body.balance),
    totalUsed: readAmount(body.total_used),
    tokenPass,
  }
}

function upstreamError(status, body, text, codeMap) {
  const detail = typeof body?.error?.message === 'string'
    ? body.error.message.slice(0, 240)
    : typeof body?.message === 'string'
      ? body.message.slice(0, 240)
      : typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 160) : ''
  const code = status === 401 ? 'unauthorized'
    : status === 403 ? 'forbidden'
      : status === 429 ? 'rate-limited'
        : status === 404 ? 'not-found'
          : status === 402 ? 'payment-required'
            : (codeMap?.[status] ?? 'upstream')
  return new GatewayError(code, `AI Gateway returned HTTP ${status}${detail === '' ? '.' : `: ${detail}`}`, {
    upstreamStatus: status,
    detail,
  })
}

/**
 * Fetch and decode one JSON object with a bounded idle request lifetime.
 * External abort signals remain authoritative and are distinguished from our
 * own timeout.
 */
export async function requestJson(url, options = {}) {
  const {
    apiKey,
    headers = {},
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    signal: externalSignal,
    method = 'GET',
    body,
  } = options
  if (typeof fetchImpl !== 'function') throw new GatewayError('unsupported', 'This runtime has no fetch implementation.')
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, timeoutMs)
  const abortFromExternal = () => controller.abort()
  if (externalSignal !== undefined) {
    if (externalSignal.aborted) controller.abort()
    else externalSignal.addEventListener('abort', abortFromExternal, { once: true })
  }
  try {
    let response
    try {
      const requestHeaders = { Accept: 'application/json', ...headers }
      if (apiKey !== undefined) requestHeaders.Authorization = `Bearer ${apiKey}`
      if (body !== undefined) requestHeaders['Content-Type'] = 'application/json'
      response = await fetchImpl(url, {
        method,
        headers: requestHeaders,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      })
    } catch (error) {
      if (timedOut) throw new GatewayError('timeout', `AI Gateway did not answer within ${Math.round(timeoutMs / 1000)} seconds.`)
      if (externalSignal?.aborted) throw new GatewayError('aborted', 'The request was cancelled.')
      throw new GatewayError('network', 'Could not reach AI Gateway.')
    }
    let text = ''
    try { text = await response.text() } catch { /* classified below */ }
    let decoded = null
    try { decoded = text === '' ? null : JSON.parse(text) } catch { decoded = null }
    if (!response.ok) throw upstreamError(response.status, decoded, text)
    if (decoded === null) throw new GatewayError('invalid-response', 'AI Gateway returned a response that was not JSON.')
    return decoded
  } finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener?.('abort', abortFromExternal)
  }
}

/** Read the official AI Gateway credits ledger. */
export async function fetchCredits({ apiKey, fetchImpl, timeoutMs, signal } = {}) {
  if (typeof apiKey !== 'string' || apiKey.trim() === '') {
    throw new GatewayError('missing-credential', 'No AI Gateway API key is configured.')
  }
  const body = await requestJson(CREDITS_URL, { apiKey: apiKey.trim(), fetchImpl, timeoutMs, signal })
  return normalizeCredits(body)
}

/**
 * Read the public /v1/models catalog. This endpoint requires no API key and
 * returns the same data whether or not a subscription is active.
 */
export async function fetchGatewayCatalog({ fetchImpl, timeoutMs, signal } = {}) {
  const body = await requestJson(MODELS_URL, { fetchImpl, timeoutMs, signal })
  try {
    return normalizeGatewayCatalog(body)
  } catch (error) {
    throw new GatewayError('invalid-response', error instanceof Error ? error.message : 'Invalid model catalog.')
  }
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const REPORT_GROUP_BY = new Set([
  'model', 'day', 'provider', 'credential_type', 'zero_data_retention', 'api_key_name', 'tag', 'user',
])

function assertDay(value, field) {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) throw new GatewayError('bad-request', `${field} must be a YYYY-MM-DD date.`)
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new GatewayError('bad-request', `${field} is not a real calendar date.`)
  }
  return value
}

/**
 * Query GET /v1/report. Available on paid Pro and Enterprise plans only;
 * Hobby and Pro-trial teams get a 403/402 which the UI explains. Rows keep the
 * Gateway's metric names (total_cost, input_tokens, ...), converted to JS
 * numbers where possible.
 */
export async function fetchSpendReport({
  apiKey,
  startDate,
  endDate,
  groupBy = 'model',
  datePart = 'day',
  filterModel = '',
  fetchImpl,
  timeoutMs,
  signal,
} = {}) {
  if (typeof apiKey !== 'string' || apiKey.trim() === '') {
    throw new GatewayError('missing-credential', 'No AI Gateway API key is configured.')
  }
  const start = assertDay(startDate, 'start_date')
  const end = assertDay(endDate, 'end_date')
  if (start > end) throw new GatewayError('bad-request', 'start_date must not be after end_date.')
  if (!REPORT_GROUP_BY.has(groupBy)) throw new GatewayError('bad-request', `Unsupported report grouping "${groupBy}".`)
  const params = new URLSearchParams({ start_date: start, end_date: end, group_by: groupBy })
  if (groupBy === 'day') params.set('date_part', datePart === 'hour' ? 'hour' : 'day')
  if (typeof filterModel === 'string' && filterModel.trim() !== '') params.set('model', filterModel.trim())
  const body = await requestJson(`${REPORT_URL}?${params.toString()}`, {
    apiKey: apiKey.trim(), fetchImpl, timeoutMs, signal,
  })
  if (!Array.isArray(body?.results)) {
    throw new GatewayError('invalid-response', 'AI Gateway returned a spend report without a results array.')
  }
  const numericFields = [
    'total_cost', 'market_cost', 'input_tokens', 'output_tokens',
    'cached_input_tokens', 'cache_creation_input_tokens', 'reasoning_tokens', 'request_count',
  ]
  const rows = body.results.map(row => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) return null
    const mapped = { ...row }
    for (const field of numericFields) {
      if (mapped[field] === undefined || mapped[field] === null) continue
      const value = Number(mapped[field])
      mapped[field] = Number.isFinite(value) ? value : 0
    }
    return mapped
  }).filter(Boolean)
  return { rows }
}
