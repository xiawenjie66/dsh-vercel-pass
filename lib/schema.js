/**
 * Plugin configuration schema for DSH's settings service.
 *
 * Exporting `Config` makes this row a real settings namespace. Without it the
 * Models page filters the (working) provider route out of its configured list,
 * because `settings.describe()` never learns about the row. Every top-level
 * field is volatile so panel saves and Models-page edits update in place.
 */
import z from '@deepseek-ai/schemastery'
import {
  DEFAULT_API_KEY_ENV,
  DEFAULT_REASONING,
  DEFAULT_REFRESH_INTERVAL_SEC,
} from './catalog.js'
import { DEFAULT_SHOW_USAGE_PILL } from './config.js'

const live = field => (typeof field?.volatile === 'function' ? field.volatile() : field)

const ReasoningEfforts = z.union([
  z.const(false),
  z.dict(z.union([z.string(), z.const(null)])),
])

const CustomModelProfile = z.object({
  id: z.string().required(),
  name: z.string().default(''),
  contextWindow: z.number().default(0),
  maxTokens: z.number().default(0),
  input: z.array(z.string()).default([]),
  reasoningEfforts: ReasoningEfforts.default({}),
})

export const Config = z.object({
  apiKeyEnv: live(z.string().role('credential-ref').default(DEFAULT_API_KEY_ENV)),
  reasoning: live(z.string().default(DEFAULT_REASONING)),
  refreshIntervalSec: live(z.number().default(DEFAULT_REFRESH_INTERVAL_SEC)),
  showUsagePill: live(z.boolean().default(DEFAULT_SHOW_USAGE_PILL)),
  disabledFeatured: live(z.array(z.string()).default([])),
  customModels: live(z.array(CustomModelProfile).default([])),
})
