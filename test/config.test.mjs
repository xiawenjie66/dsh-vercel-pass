import test from 'node:test'
import assert from 'node:assert/strict'
import {
  activeModels,
  buildProviderProfile,
  effectiveReasoning,
  normalizeConfig,
  publicState,
  serializeConfig,
} from '../lib/config.js'
import { FEATURED_MODELS } from '../lib/catalog.js'

test('default config builds the independent vercel-pass profile', () => {
  const config = normalizeConfig(undefined)
  assert.equal(config.apiKeyEnv, 'AI_GATEWAY_API_KEY')
  assert.equal(config.refreshIntervalSec, 30)
  assert.equal(config.showUsagePill, true)
  const profile = buildProviderProfile(config)
  assert.equal(profile.api, 'openai-completions')
  assert.equal(profile.baseURL, 'https://ai-gateway.vercel.sh/v1')
  assert.equal(profile.displayName, 'Vercel Pass')
  assert.equal(profile.apiKeyEnv, 'AI_GATEWAY_API_KEY')
  assert.equal(profile.reasoning, 'high')
  assert.deepEqual(profile.compat, {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsReasoningEffort: true,
    maxTokensField: 'max_completion_tokens',
    thinkingFormat: 'openai',
  })
  assert.equal(profile.models.length, 9)
  assert.ok(profile.models.every(model => !model.id.startsWith('vercel-ai-gateway/')))
  assert.deepEqual(profile.models[0].reasoningEfforts, { off: 'none', low: 'low', high: 'high', max: 'max' })
})

test('normalization clamps interval, drops bad featured ids and malformed custom entries', () => {
  const config = normalizeConfig({
    reasoning: 'nonsense',
    refreshIntervalSec: 1,
    showUsagePill: 'yes',
    disabledFeatured: ['zai/glm-5.3', 'unknown/model', 'zai/glm-5.3'],
    customModels: [{ id: 'bad' }, { id: 'ok/model', contextWindow: 1000, maxTokens: 10, input: ['text'], reasoningEfforts: false }],
  })
  assert.equal(config.reasoning, 'high')
  assert.equal(config.refreshIntervalSec, 5)
  assert.equal(config.showUsagePill, true)
  assert.deepEqual(config.disabledFeatured, ['zai/glm-5.3'])
  assert.deepEqual(config.customModels.map(model => model.id), ['ok/model'])
  assert.equal(normalizeConfig({ refreshIntervalSec: 999999 }).refreshIntervalSec, 3600)
  assert.equal(normalizeConfig({ refreshIntervalSec: 30.7 }).refreshIntervalSec, 31)
})

test('disabling models removes them and route default reasoning stays valid', () => {
  const disabled = FEATURED_MODELS.filter(model => !model.id.startsWith('deepseek/')).map(model => model.id)
  const config = normalizeConfig({ disabledFeatured: disabled, reasoning: 'off' })
  const models = activeModels(config)
  assert.equal(models.length, 3)
  assert.equal(effectiveReasoning(config, models), 'off')
  const profile = buildProviderProfile(config)
  assert.equal(profile.models.length, 3)
  assert.equal(profile.reasoning, 'off')
})

test('route default falls back to a shared level when the preference is no longer offered', () => {
  const config = normalizeConfig({ disabledFeatured: ['deepseek/deepseek-v4.1-flash', 'deepseek/deepseek-v4.1-flash-1017', 'deepseek/deepseek-v4.1-flash-1214'], reasoning: 'off' })
  assert.equal(effectiveReasoning(config), 'high')
})

test('custom models append after featured models and round-trip through serialization', () => {
  const config = normalizeConfig({
    disabledFeatured: ['zai/glm-5.3'],
    customModels: [{ id: 'acme/custom', name: 'Acme Custom', contextWindow: 4096, maxTokens: 512, input: ['text', 'image'], reasoningEfforts: { low: 'low', high: 'high' } }],
  })
  const models = activeModels(config)
  assert.equal(models.length, 9)
  assert.equal(models.at(-1).id, 'acme/custom')
  assert.equal(models.at(-1).featured, false)
  const serialized = serializeConfig(config)
  assert.deepEqual(normalizeConfig(serialized), config)
  const state = publicState(config)
  assert.equal(state.provider, 'vercel-pass')
  assert.equal(state.featured.find(model => model.id === 'zai/glm-5.3').enabled, false)
  assert.deepEqual(state.defaultReasoningOptions, ['low', 'high'])
})

test('a non-reasoning custom model does not collapse the default reasoning choices', () => {
  const config = normalizeConfig({
    customModels: [{ id: 'acme/text-only', contextWindow: 4096, maxTokens: 512, input: ['text'], reasoningEfforts: false }],
  })
  const state = publicState(config)
  assert.deepEqual(state.defaultReasoningOptions, ['low', 'high', 'max'])
  assert.equal(state.config.effectiveReasoning, 'high')
  const profile = buildProviderProfile(config)
  assert.equal(profile.reasoning, 'high')
  assert.equal(profile.models.at(-1).reasoningEfforts, false)
})

test('a route containing only non-reasoning models omits the route default', () => {
  const config = normalizeConfig({
    disabledFeatured: FEATURED_MODELS.map(model => model.id),
    customModels: [{ id: 'acme/text-only', contextWindow: 4096, maxTokens: 512, input: ['text'], reasoningEfforts: false }],
  })
  const profile = buildProviderProfile(config)
  assert.equal(profile.models.length, 1)
  assert.equal(Object.hasOwn(profile, 'reasoning'), false)
  assert.equal(publicState(config).config.effectiveReasoning, null)
})
