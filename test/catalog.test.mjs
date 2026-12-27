import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FEATURED_MODELS,
  commonReasoningLevels,
  normalizeGatewayCatalog,
  normalizeGatewayModel,
  reasoningEffortsFromCatalog,
  toPiAiModel,
  validateStoredModel,
} from '../lib/catalog.js'

test('featured catalog pins the nine Token Pass models with correct effort maps', () => {
  assert.equal(FEATURED_MODELS.length, 9)
  assert.equal(new Set(FEATURED_MODELS.map(model => model.id)).size, 9)
  const flash = FEATURED_MODELS.find(model => model.id === 'deepseek/deepseek-v4.1-flash')
  assert.deepEqual(flash.reasoningEfforts, { off: 'none', low: 'low', high: 'high', max: 'max' })
  assert.deepEqual(flash.input, ['text', 'image'])
  assert.equal(flash.contextWindow, 1_048_576)
  assert.equal(flash.maxTokens, 32_768)
  const glm = FEATURED_MODELS.find(model => model.id === 'zai/glm-5.3')
  assert.deepEqual(glm.reasoningEfforts, { low: 'low', high: 'high', max: 'max' })
  assert.deepEqual(glm.input, ['text'])
  const ergo = FEATURED_MODELS.find(model => model.id === 'amazon/ergo-1.0')
  assert.deepEqual(ergo.reasoningEfforts, { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' })
})

test('commonReasoningLevels returns the levels shared by every enabled model', () => {
  assert.deepEqual(commonReasoningLevels(FEATURED_MODELS), ['low', 'high', 'max'])
  assert.deepEqual(commonReasoningLevels(FEATURED_MODELS.filter(model => model.id.startsWith('deepseek/'))), ['off', 'low', 'high', 'max'])
  assert.deepEqual(commonReasoningLevels([]), [])
  const nonReasoning = { id: 'x/text-only', reasoningEfforts: false }
  assert.deepEqual(commonReasoningLevels([...FEATURED_MODELS, nonReasoning]), ['low', 'high', 'max'])
  assert.deepEqual(commonReasoningLevels([nonReasoning]), [])
})

test('Vercel reasoning_options translate to effort keys without inventing values', () => {
  assert.deepEqual(reasoningEffortsFromCatalog([
    { type: 'toggle' },
    { type: 'effort', values: ['none', 'low', 'high', 'max'] },
  ]), { off: 'none', low: 'low', high: 'high', max: 'max' })
  assert.deepEqual(reasoningEffortsFromCatalog([{ type: 'effort', values: ['low', 'medium', 'weird'] }]), { low: 'low', medium: 'medium' })
  assert.equal(reasoningEffortsFromCatalog([{ type: 'toggle' }]), false)
  assert.equal(reasoningEffortsFromCatalog(undefined), false)
})

test('normalizeGatewayModel reads context, modalities and reasoning from the public catalog shape', () => {
  const model = normalizeGatewayModel({
    id: 'acme/chat-1', name: 'Acme Chat', type: 'language', context_window: 200000, max_tokens: 16000,
    modalities: { input: ['text', 'image', 'pdf'], output: ['text'] },
    reasoning_options: [{ type: 'effort', values: ['low', 'high'] }],
  })
  assert.deepEqual(model, {
    id: 'acme/chat-1', name: 'Acme Chat', contextWindow: 200000, maxTokens: 16000,
    input: ['text', 'image'], reasoningEfforts: { low: 'low', high: 'high' },
  })
  assert.equal(normalizeGatewayModel({ id: 'video/model', type: 'video' }), null)
  assert.equal(normalizeGatewayModel({ id: '', type: 'chat' }), null)
  assert.equal(normalizeGatewayModel(null), null)
})

test('normalizeGatewayCatalog rejects malformed envelopes and skips duplicates', () => {
  assert.throws(() => normalizeGatewayCatalog({}), /data array/)
  const models = normalizeGatewayCatalog({
    data: [
      { id: 'a/one', type: 'language' },
      { id: 'a/one', type: 'language' },
      { id: 'b/two', type: 'chat', reasoning_options: [{ type: 'toggle' }] },
      { id: 'c/image', type: 'image' },
    ],
  })
  assert.deepEqual(models.map(model => model.id), ['a/one', 'b/two'])
  assert.deepEqual(models[0].input, ['text'])
  assert.equal(models[1].reasoningEfforts, false)
})

test('validateStoredModel enforces positive capacities and level values', () => {
  const valid = { id: 'a/one', name: 'One', contextWindow: 1000, maxTokens: 100, input: ['text'], reasoningEfforts: { high: 'high' } }
  assert.deepEqual(validateStoredModel(valid), valid)
  assert.throws(() => validateStoredModel({ ...valid, contextWindow: 0 }), /contextWindow/)
  assert.throws(() => validateStoredModel({ ...valid, reasoningEfforts: { turbo: 'turbo' } }), /unknown reasoning level/)
  assert.equal(validateStoredModel({ ...valid, reasoningEfforts: false }).reasoningEfforts, false)
})

test('toPiAiModel copies metadata and keeps reasoningEfforts false', () => {
  const source = normalizeGatewayModel({ id: 'a/one', type: 'language', reasoning_options: [{ type: 'effort', values: ['low', 'high'] }] })
  const out = toPiAiModel(source)
  assert.deepEqual(out.reasoningEfforts, { low: 'low', high: 'high' })
  assert.notEqual(out.input, source.input)
  assert.notEqual(out.reasoningEfforts, source.reasoningEfforts)
})
