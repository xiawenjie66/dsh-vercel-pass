import test from 'node:test'
import assert from 'node:assert/strict'
import { Config } from '../index.js'
import { normalizeConfig, resolveLiveConfig, serializeConfig } from '../lib/config.js'

test('Config schema marks every top-level field volatile so DSH lists the plugin in settings namespaces', () => {
  const parsed = Config({})
  for (const field of ['apiKeyEnv', 'reasoning', 'refreshIntervalSec', 'showUsagePill', 'disabledFeatured', 'customModels']) {
    assert.equal(typeof parsed[field]?.get, 'function', `${field} must be a live volatile reference`)
  }
  assert.equal(parsed.apiKeyEnv.get(), 'AI_GATEWAY_API_KEY')
  assert.equal(parsed.reasoning.get(), 'high')
  assert.equal(parsed.refreshIntervalSec.get(), 30)
  assert.equal(parsed.showUsagePill.get(), true)
  assert.deepEqual(parsed.disabledFeatured.get(), [])
  assert.deepEqual(parsed.customModels.get(), [])
})

test('normalizeConfig reads volatile references as well as plain snapshots', () => {
  const parsed = Config({
    reasoning: 'max',
    refreshIntervalSec: 60,
    showUsagePill: false,
    disabledFeatured: ['zai/glm-5.3'],
    customModels: [{
      id: 'acme/custom', name: 'Acme Custom', contextWindow: 4096, maxTokens: 512,
      input: ['text', 'image'], reasoningEfforts: { low: 'low', high: 'high' },
    }],
  })
  const normalized = normalizeConfig(parsed)
  assert.equal(normalized.reasoning, 'max')
  assert.equal(normalized.refreshIntervalSec, 60)
  assert.equal(normalized.showUsagePill, false)
  assert.deepEqual(normalized.disabledFeatured, ['zai/glm-5.3'])
  assert.equal(normalized.customModels[0].id, 'acme/custom')
  assert.deepEqual(normalized.customModels[0].reasoningEfforts, { low: 'low', high: 'high' })

  const plain = resolveLiveConfig({ reasoning: 'low', disabledFeatured: ['zai/glm-5.3'], showUsagePill: true })
  assert.deepEqual(plain.disabledFeatured, ['zai/glm-5.3'])
  assert.equal(normalizeConfig(serializeConfig(normalized)).customModels[0].id, 'acme/custom')
})

test('Config accepts a serialized normalized config with a non-reasoning custom model', () => {
  const original = normalizeConfig({
    customModels: [{ id: 'acme/text-only', contextWindow: 4096, maxTokens: 512, input: ['text'], reasoningEfforts: false }],
  })
  const parsed = Config(serializeConfig(original))
  assert.deepEqual(normalizeConfig(parsed), original)
})
