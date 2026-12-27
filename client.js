/**
 * Browser half of dsh-vercel-pass.
 *
 * Registered as one lazy factory with the package name. The Host owns all
 * secrets and upstream requests; this module only talks to the owner-only
 * /vercel-pass/api route and renders through DSH slots and theme tokens.
 */
window.__ModuleLoader__.load({
  id: 'dsh-vercel-pass',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    const NS = 'vercelPass'
    const API_PATH = '/vercel-pass/api'
    const PROVIDER = 'vercel-pass'

    const EN = {
      'app.title': 'Vercel Pass',
      'app.subtitle': 'Vercel AI Gateway / Token Pass',
      'app.route': 'Independent route: {route}',
      'common.loading': 'Loading…',
      'common.refresh': 'Refresh',
      'common.refreshing': 'Refreshing…',
      'common.save': 'Save',
      'common.saving': 'Saving…',
      'common.add': 'Add',
      'common.adding': 'Adding…',
      'common.remove': 'Remove',
      'common.clear': 'Clear',
      'common.retry': 'Retry',
      'common.unknown': 'Unknown',
      'common.alreadyAdded': 'Added',
      'common.off': 'Off',
      'common.on': 'On',
      'common.stale': 'stale',
      'err.missing': 'No API key is configured. Add a Vercel AI Gateway API key below.',
      'err.unauthorized': 'AI Gateway rejected the API key (401). Check the key value.',
      'err.forbidden': 'AI Gateway refused the request (403): {detail}',
      'err.rate': 'AI Gateway rate limited the request (429). Try again shortly.',
      'err.timeout': 'AI Gateway did not answer in time.',
      'err.network': 'Could not reach AI Gateway.',
      'err.invalid': 'AI Gateway returned an unexpected response: {detail}',
      'err.upstream': 'AI Gateway returned an error: {detail}',
      'err.payment': 'This operation needs a paid plan or positive credit balance: {detail}',
      'err.badRequest': 'Bad request: {detail}',
      'err.config': 'The configuration could not be saved.',
      'err.unknown': 'Error: {message}',
      'key.title': 'API key',
      'key.desc': 'Used for both model requests and quota reads. Stored in DSH credentials, never echoed back.',
      'key.configured': 'Configured · {ref}',
      'key.notConfigured': 'Not configured · {ref}',
      'key.fromStored': 'stored key',
      'key.fromEnv': 'environment',
      'key.placeholder': 'Paste a Vercel AI Gateway API key',
      'key.replacePlaceholder': 'Paste a new key to replace the stored one',
      'key.save': 'Save key',
      'key.saving': 'Saving key…',
      'key.clear': 'Clear stored key',
      'key.envFallback': 'The credential reference {ref} may also come from the launching environment. A stored key takes precedence.',
      'key.saved': 'Key saved. Quota refreshed.',
      'key.cleared': 'Stored key cleared.',
      'key.unavailable': 'The DSH credential service is unavailable.',
      'usage.title': 'Quota and usage',
      'usage.refresh': 'Refresh quota',
      'usage.loading': 'Reading quota…',
      'usage.monthly': 'Monthly Token Pass allowance',
      'usage.remaining': '{pct}% remaining',
      'usage.usedOf': 'Used {used} of {granted} · remaining {remaining}',
      'usage.resetAt': 'Resets {date}',
      'usage.window': '5-hour window',
      'usage.windowUsed': 'Used {used} of {limit}',
      'usage.windowReset': 'Window resets {date}',
      'usage.windowInactive': 'No active 5-hour window right now.',
      'usage.windowPlus': 'No active 5-hour window. Token Pass Plus and legacy plans do not have a 5-hour limit.',
      'usage.noPass': 'No active Token Pass on this team. Gateway credits are still available.',
      'usage.balance': 'AI Gateway credit balance',
      'usage.totalUsed': 'Lifetime Gateway spend',
      'usage.updated': 'Updated {date}',
      'usage.stale': 'Showing the last successful reading. {message}',
      'usage.notLoaded': 'No quota reading yet.',
      'usage.percentUnknown': 'Unknown remaining balance',
      'usage.unlimited': 'Unlimited',
      'cfg.title': 'Routing preferences',
      'cfg.reasoning': 'Default reasoning level',
      'cfg.reasoningDesc': 'Used when a session has not chosen a level. Only levels offered by every active model are listed.',
      'cfg.refresh': 'Quota refresh interval',
      'cfg.refreshDesc': 'How often the UI re-reads the cached quota while visible.',
      'cfg.seconds': '{n} seconds',
      'cfg.showPill': 'Show compact quota beside the composer',
      'cfg.save': 'Save preferences',
      'cfg.saved': 'Preferences saved.',
      'models.title': 'Models',
      'models.desc': 'Token Pass featured models are enabled by default. Fast variants are not listed because Token Pass does not cover them.',
      'models.featured': 'Token Pass featured models',
      'models.custom': 'Custom models',
      'models.customEmpty': 'No custom models. Add one from the Vercel catalog below.',
      'models.addById': 'Add a model by ID',
      'models.placeholder': 'creator/model-name, e.g. anthropic/claude-sonnet-5',
      'models.catalogTitle': 'Vercel model catalog',
      'models.catalogLoad': 'Load Vercel catalog',
      'models.catalogRefresh': 'Reload catalog',
      'models.catalogLoading': 'Loading the public Vercel model catalog…',
      'models.catalogHint': '{count} chat models loaded. Search to filter, then add a model with Gateway credits.',
      'models.catalogFilter': 'Filter catalog models…',
      'models.catalogEmpty': 'No matching models.',
      'models.showMore': 'Show more',
      'models.ctx': 'Context {value}',
      'models.out': 'Output {value}',
      'models.input': 'Input: {value}',
      'models.levels': 'Reasoning: {value}',
      'models.noReasoningLevels': 'No named effort levels',
      'models.added': 'Model added.',
      'models.enable': 'Enable',
      'models.disable': 'Disable',
      'models.removed': 'Model removed.',
      'models.enabledMsg': 'Model enabled.',
      'models.disabledMsg': 'Model disabled.',
      'models.customNote': 'Custom models use AI Gateway credits unless Vercel serves them through Token Pass.',
      'quick.title': 'Vercel Pass',
      'quick.desc': 'Independent provider route {route} through Vercel AI Gateway.',
      'quick.manage': 'Manage in Settings → Vercel Pass',
      'quick.models': '{n} active models',
      'quick.keyMissing': 'API key not configured',
      'quick.monthly': 'Token Pass: {pct}% left this month',
      'report.title': 'Model spend report',
      'report.desc': 'Calls Vercel GET /v1/report for aggregated costs and tokens. Requires a paid Pro or Enterprise plan; Hobby and Pro trial teams receive 403. Amounts are USD.',
      'report.start': 'Start date (UTC)',
      'report.end': 'End date (UTC)',
      'report.groupBy': 'Group by',
      'report.group.model': 'Model',
      'report.group.day': 'Day',
      'report.group.provider': 'Provider',
      'report.group.credential_type': 'Credential type',
      'report.filterModel': 'Filter by model ID (optional)',
      'report.query': 'Query report',
      'report.querying': 'Querying…',
      'report.empty': 'No rows in this range.',
      'report.notLoaded': 'No report has been queried yet.',
      'report.loaded': 'Report updated {date}.',
      'report.col.group': 'Group',
      'report.col.requests': 'Requests',
      'report.col.cost': 'Charged',
      'report.col.market': 'Market cost',
      'report.col.input': 'Input',
      'report.col.output': 'Output',
      'report.col.cached': 'Cached in',
      'report.col.reasoning': 'Reasoning',
      'history.title': 'Recent plugin requests',
      'history.desc': 'Per-request usage observed locally for vercel-pass calls only. Metadata stays in memory; prompts and responses are never stored.',
      'history.empty': 'No requests have been recorded yet.',
      'history.clear': 'Clear history',
      'history.col.time': 'Time',
      'history.col.model': 'Model',
      'history.col.effort': 'Effort',
      'history.col.tokens': 'In / out / cached / reasoning',
      'history.col.duration': 'Duration',
      'history.col.status': 'Status',
      'history.ok': 'OK',
      'history.failed': 'Failed',
      'history.incomplete': 'Incomplete',
      'pill.label': 'Vercel',
      'pill.month': 'M {pct}%',
      'pill.window': '5h {pct}%',
      'pill.loading': '…',
      'pill.noKey': 'no key',
      'pill.noPass': 'no pass',
      'pill.unavailable': 'unavailable',
      'pill.stale': 'old',
    }

    const ZH_OVERRIDES = {
      'app.subtitle': 'Vercel AI Gateway / Token Pass',
      'app.route': '独立路由：{route}',
      'common.loading': '加载中…',
      'common.refresh': '刷新',
      'common.refreshing': '刷新中…',
      'common.save': '保存',
      'common.saving': '保存中…',
      'common.add': '添加',
      'common.adding': '添加中…',
      'common.remove': '移除',
      'common.clear': '清空',
      'common.retry': '重试',
      'common.unknown': '未知',
      'common.alreadyAdded': '已添加',
      'common.off': '关',
      'common.on': '开',
      'common.stale': '旧数据',
      'err.missing': '尚未配置 API Key。请在下方填入 Vercel AI Gateway API Key。',
      'err.unauthorized': 'AI Gateway 拒绝了 API Key（401），请检查密钥值。',
      'err.forbidden': 'AI Gateway 拒绝了请求（403）：{detail}',
      'err.rate': 'AI Gateway 请求过于频繁（429），请稍后再试。',
      'err.timeout': 'AI Gateway 未在规定时间内响应。',
      'err.network': '无法连接 AI Gateway。',
      'err.invalid': 'AI Gateway 返回了无法识别的响应：{detail}',
      'err.upstream': 'AI Gateway 返回错误：{detail}',
      'err.payment': '此操作需要付费套餐或正数余额：{detail}',
      'err.badRequest': '请求参数有误：{detail}',
      'err.config': '配置无法保存。',
      'err.unknown': '错误：{message}',
      'key.title': 'API Key',
      'key.desc': '模型请求与额度查询共用这个 Key。它存入 DSH 凭据库，界面不会回显明文。',
      'key.configured': '已配置 · {ref}',
      'key.notConfigured': '未配置 · {ref}',
      'key.fromStored': '已保存凭据',
      'key.fromEnv': '环境变量',
      'key.placeholder': '粘贴 Vercel AI Gateway API Key',
      'key.replacePlaceholder': '粘贴新 Key 以替换已保存的 Key',
      'key.save': '保存 Key',
      'key.saving': '正在保存 Key…',
      'key.clear': '清除已存 Key',
      'key.envFallback': '凭据引用 {ref} 也可以来自启动环境；已保存的 Key 优先于环境变量。',
      'key.saved': 'Key 已保存，额度已刷新。',
      'key.cleared': '已清除保存的 Key。',
      'key.unavailable': 'DSH 凭据服务不可用。',
      'usage.title': '额度与用量',
      'usage.refresh': '刷新额度',
      'usage.loading': '正在读取额度…',
      'usage.monthly': 'Token Pass 月度额度',
      'usage.remaining': '剩余 {pct}%',
      'usage.usedOf': '已用 {used} / {granted} · 剩余 {remaining}',
      'usage.resetAt': '{date} 重置',
      'usage.window': '5 小时窗口',
      'usage.windowUsed': '已用 {used} / {limit}',
      'usage.windowReset': '窗口将于 {date} 重置',
      'usage.windowInactive': '当前没有进行中的 5 小时窗口。',
      'usage.windowPlus': '当前没有进行中的 5 小时窗口；Token Pass Plus 与旧版套餐没有该限制。',
      'usage.noPass': '当前团队没有生效的 Token Pass，仍可使用 AI Gateway 信用余额。',
      'usage.balance': 'AI Gateway 信用余额',
      'usage.totalUsed': 'AI Gateway 累计消费',
      'usage.updated': '更新于 {date}',
      'usage.stale': '正在显示上次成功读取的数据。{message}',
      'usage.notLoaded': '尚未读取额度。',
      'usage.percentUnknown': '暂时无法读取剩余额度',
      'usage.unlimited': '不限',
      'cfg.title': '路由偏好',
      'cfg.reasoning': '默认思考等级',
      'cfg.reasoningDesc': '会话尚未选择等级时使用。仅列出所有已启用模型共同支持的档位。',
      'cfg.refresh': '额度刷新间隔',
      'cfg.refreshDesc': '界面可见时多久重新读取一次宿主缓存的额度。',
      'cfg.seconds': '{n} 秒',
      'cfg.showPill': '在输入框旁显示紧凑额度条',
      'cfg.save': '保存偏好',
      'cfg.saved': '偏好已保存。',
      'models.title': '模型',
      'models.desc': '默认启用 Token Pass 覆盖的 featured 模型。不列出 fast 变体，因为 Token Pass 不覆盖它们。',
      'models.featured': 'Token Pass featured 模型',
      'models.custom': '自定义模型',
      'models.customEmpty': '尚无自定义模型，可从下方 Vercel 目录添加。',
      'models.addById': '按模型 ID 添加',
      'models.placeholder': 'creator/model-name，例如 anthropic/claude-sonnet-5',
      'models.catalogTitle': 'Vercel 模型目录',
      'models.catalogLoad': '获取 Vercel 模型目录',
      'models.catalogRefresh': '重新获取目录',
      'models.catalogLoading': '正在读取 Vercel 公开模型目录…',
      'models.catalogHint': '已加载 {count} 个聊天模型。搜索筛选后添加，使用 AI Gateway 余额。',
      'models.catalogFilter': '筛选目录模型…',
      'models.catalogEmpty': '没有匹配的模型。',
      'models.showMore': '显示更多',
      'models.ctx': '上下文 {value}',
      'models.out': '输出 {value}',
      'models.input': '输入：{value}',
      'models.levels': '思考等级：{value}',
      'models.noReasoningLevels': '无命名思考档位',
      'models.added': '模型已添加。',
      'models.enable': '启用',
      'models.disable': '停用',
      'models.removed': '模型已移除。',
      'models.enabledMsg': '模型已启用。',
      'models.disabledMsg': '模型已停用。',
      'models.customNote': '自定义模型默认使用 AI Gateway 信用余额；若 Vercel 将其视为 featured 模型则走 Token Pass。',
      'quick.title': 'Vercel Pass',
      'quick.desc': '通过 Vercel AI Gateway 的独立提供商路由 {route}。',
      'quick.manage': '在 设置 → Vercel Pass 中管理',
      'quick.models': '{n} 个已启用模型',
      'quick.keyMissing': 'API Key 未配置',
      'quick.monthly': 'Token Pass：本月剩余 {pct}%',
      'report.title': '模型消费报表',
      'report.desc': '调用 Vercel GET /v1/report 汇总花费与 token。需要付费 Pro 或 Enterprise 套餐；Hobby 和 Pro 试用会返回 403。金额单位为美元。',
      'report.start': '开始日期（UTC）',
      'report.end': '结束日期（UTC）',
      'report.groupBy': '分组',
      'report.group.model': '按模型',
      'report.group.day': '按天',
      'report.group.provider': '按提供商',
      'report.group.credential_type': '按凭据类型',
      'report.filterModel': '按模型 ID 过滤（可选）',
      'report.query': '查询报表',
      'report.querying': '查询中…',
      'report.empty': '该日期范围内没有数据行。',
      'report.notLoaded': '尚未查询报表。',
      'report.loaded': '报表更新于 {date}。',
      'report.col.group': '分组',
      'report.col.requests': '请求数',
      'report.col.cost': '计费',
      'report.col.market': '市场价',
      'report.col.input': '输入',
      'report.col.output': '输出',
      'report.col.cached': '缓存命中',
      'report.col.reasoning': '推理',
      'history.title': '最近插件请求',
      'history.desc': '仅记录本机经 vercel-pass 路由的请求元数据；只保存在内存中，不保存提示词或回复。',
      'history.empty': '还没有记录到请求。',
      'history.clear': '清空历史',
      'history.col.time': '时间',
      'history.col.model': '模型',
      'history.col.effort': '等级',
      'history.col.tokens': '输入 / 输出 / 缓存 / 推理',
      'history.col.duration': '耗时',
      'history.col.status': '状态',
      'history.ok': '成功',
      'history.failed': '失败',
      'history.incomplete': '未完成',
      'pill.label': 'Vercel',
      'pill.month': '月 {pct}%',
      'pill.window': '5h {pct}%',
      'pill.loading': '…',
      'pill.noKey': '未配 Key',
      'pill.noPass': '无订阅',
      'pill.unavailable': '不可用',
      'pill.stale': '旧',
    }
    const ZH = { ...EN, ...ZH_OVERRIDES }

    const CSS = `
      .dvp-page{display:flex;flex-direction:column;gap:16px;max-width:920px;min-width:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.55}
      .dvp-head{display:flex;flex-direction:column;gap:3px}
      .dvp-title{margin:0;font-size:19px;font-weight:650}
      .dvp-sub{margin:0;color:var(--dsw-alias-label-secondary);font-size:12.5px}
      .dvp-card{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:16px;display:flex;flex-direction:column;gap:10px;min-width:0}
      .dvp-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
      .dvp-card h2{margin:0;font-size:14.5px;font-weight:650}
      .dvp-desc{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
      .dvp-muted{color:var(--dsw-alias-label-secondary);font-size:12px}
      .dvp-error{color:var(--dsw-alias-state-error-primary);font-size:12.5px;white-space:pre-wrap}
      .dvp-warn{color:var(--dsw-alias-state-warn-primary);font-size:12px}
      .dvp-ok{color:var(--dsw-alias-state-success-primary);font-size:12px}
      .dvp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
      .dvp-grow{flex:1 1 220px;min-width:0}
      .dvp-input,.dvp-select{box-sizing:border-box;display:block;min-width:0;max-width:100%;padding:6px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:inherit;font:inherit;font-size:12.5px}
      .dvp-input:focus,.dvp-select:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px}
      .dvp-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.85}
      .dvp-btn{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:5px 11px;font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap}
      .dvp-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary)}
      .dvp-btn:disabled{opacity:.5;cursor:default}
      .dvp-btn-primary{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
      .dvp-btn-small{padding:2px 8px;font-size:11.5px}
      .dvp-btn-danger{color:var(--dsw-alias-state-error-primary)}
      .dvp-badge{display:inline-flex;align-items:center;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;padding:1px 8px;font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
      .dvp-badge-good{color:var(--dsw-alias-state-success-primary);border-color:currentColor}
      .dvp-badge-bad{color:var(--dsw-alias-state-error-primary);border-color:currentColor}
      .dvp-badge-warn{color:var(--dsw-alias-state-warn-primary);border-color:currentColor}
      .dvp-meters{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
      .dvp-meter{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:11px 12px;display:flex;flex-direction:column;gap:7px;min-width:0;background:var(--dsw-alias-bg-layer-2)}
      .dvp-meter-top{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
      .dvp-meter-label{font-size:12px;color:var(--dsw-alias-label-secondary)}
      .dvp-meter-value{font-size:20px;font-weight:650;font-variant-numeric:tabular-nums}
      .dvp-track{height:6px;border-radius:999px;background:var(--dsw-alias-border-l1);overflow:hidden}
      .dvp-fill{height:100%;border-radius:999px;transition:width .25s}
      .dvp-tone-good{background:var(--dsw-alias-state-success-primary)}
      .dvp-tone-warn{background:var(--dsw-alias-state-warn-primary)}
      .dvp-tone-bad{background:var(--dsw-alias-state-error-primary)}
      .dvp-tone-idle{background:var(--dsw-alias-state-idle-primary)}
      .dvp-kv{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
      .dvp-kv strong{font-weight:600;font-variant-numeric:tabular-nums}
      .dvp-model-list{display:flex;flex-direction:column;gap:8px}
      .dvp-model-row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);min-width:0}
      .dvp-model-row-main{display:flex;flex-direction:column;gap:3px;min-width:0}
      .dvp-model-id{font-size:12px;font-weight:600;overflow-wrap:anywhere}
      .dvp-model-meta{color:var(--dsw-alias-label-secondary);font-size:11.5px;overflow-wrap:anywhere}
      .dvp-model-name{font-size:12.5px;font-weight:600}
      .dvp-check{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer}
      .dvp-scroll{max-height:300px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:9px}
      .dvp-table{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}
      .dvp-table th,.dvp-table td{text-align:left;padding:6px 9px;border-bottom:1px solid var(--dsw-alias-border-l1);white-space:nowrap}
      .dvp-table th{color:var(--dsw-alias-label-secondary);font-weight:600;position:sticky;top:0;background:var(--dsw-alias-bg-layer-1)}
      .dvp-table tr:last-child td{border-bottom:0}
      .dvp-scroll-wide{max-width:100%;overflow-x:auto}
      .dvp-pill{position:relative;display:flex;align-items:center;font-size:12px;line-height:1.4}
      .dvp-pill-btn{box-sizing:border-box;border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);border-radius:999px;padding:2px 9px;font:inherit;font-size:11.5px;line-height:1.4;cursor:pointer;white-space:nowrap;font-variant-numeric:tabular-nums;transition:border-color .15s,color .15s}
      .dvp-pill-btn:hover,.dvp-pill-btn[aria-expanded=true]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}
      .dvp-pill-pop{position:absolute;bottom:calc(100% + 8px);right:0;z-index:40;width:272px;max-width:calc(100vw - 24px)}
      .dvp-pill-card{box-sizing:border-box;background:var(--dsw-alias-bg-layer-1);border:0.5px solid var(--dsw-alias-border-l2);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.16);padding:12px 14px;display:flex;flex-direction:column;gap:9px;color:var(--dsw-alias-label-primary);white-space:normal;text-align:left}
      .dvp-pill-title{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary)}
      .dvp-pill-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
      .dvp-pill-row{display:flex;flex-direction:column;gap:4px}
      .dvp-pill-row-head{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;color:var(--dsw-alias-label-primary)}
      .dvp-pill-percent{font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap}
      .dvp-pill-track{height:4px;border-radius:999px;background:var(--dsw-alias-border-l1);overflow:hidden}
      .dvp-pill-fill{height:100%;border-radius:999px;transition:width .25s}
      .dvp-pill-note{font-size:11px;color:var(--dsw-alias-label-secondary)}
      .dvp-pill-at{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:0.5px solid var(--dsw-alias-border-l2);padding-top:8px;font-size:11px;color:var(--dsw-alias-label-secondary)}
      .dvp-pill-retry{border:0;background:0 0;color:var(--dsw-alias-brand-primary);font:inherit;font-size:11.5px;cursor:pointer;padding:0;white-space:nowrap}
      .dvp-pill-retry:hover:not(:disabled){text-decoration:underline}
      .dvp-pill-retry:disabled{opacity:.55;cursor:default}
      .dvp-pill-balance{display:flex;justify-content:space-between;gap:12px;font-size:11.5px;color:var(--dsw-alias-label-secondary);border-top:0.5px solid var(--dsw-alias-border-l2);padding-top:8px}
      .dvp-pill-balance strong{font-weight:600;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
      .dvp-quick{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);padding:10px 12px;display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--dsw-alias-label-primary);min-width:0}
      .dvp-quick-top{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}
      .dvp-quick strong{font-size:12.5px}
      .dvp-quick-muted{color:var(--dsw-alias-label-secondary);font-size:11.5px}
      .dvp-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;overflow-wrap:anywhere}
      .dvp-wrap{overflow-wrap:anywhere}
    `

    function fill(template, params) {
      return String(template ?? '').replace(/\{(\w+)\}/g, (match, key) => params && params[key] !== undefined && params[key] !== null ? String(params[key]) : '')
    }

    function tr(t, key, params) {
      let translated
      try { translated = typeof t === 'function' ? t(key, params) : undefined } catch { /* fall through */ }
      if (typeof translated === 'string' && translated !== key) return translated
      return fill(EN[key] ?? key, params)
    }

    function errorText(error, t, ref) {
      const code = error?.code ?? 'unknown'
      const detail = error?.detail || error?.message || ''
      switch (code) {
        case 'missing-credential': return tr(t, 'err.missing', { ref: ref ?? '' })
        case 'unauthorized': return tr(t, 'err.unauthorized')
        case 'forbidden': return tr(t, 'err.forbidden', { detail: detail || tr(t, 'common.unknown') })
        case 'rate-limited': return tr(t, 'err.rate')
        case 'timeout': return tr(t, 'err.timeout')
        case 'network': return tr(t, 'err.network')
        case 'invalid-response': return tr(t, 'err.invalid', { detail })
        case 'payment-required': return tr(t, 'err.payment', { detail })
        case 'bad-request': return tr(t, 'err.badRequest', { detail })
        case 'config-unavailable': return tr(t, 'err.config')
        case 'upstream': return tr(t, 'err.upstream', { detail })
        default: return tr(t, 'err.unknown', { message: error?.message || tr(t, 'common.unknown') })
      }
    }

    function formatMoney(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      const digits = Math.abs(value) < 1 ? 4 : 2
      return '$' + value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })
    }

    function formatPct(value) {
      return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) + '%' : '—'
    }

    function formatInt(value) {
      return typeof value === 'number' && Number.isFinite(value) ? Math.round(value).toLocaleString() : '—'
    }

    function formatTime(value) {
      if (typeof value === 'number') return new Date(value).toLocaleString()
      if (typeof value !== 'string' || value === '') return '—'
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString()
    }

    function countdown(iso) {
      const at = typeof iso === 'string' ? Date.parse(iso) : Number.NaN
      if (!Number.isFinite(at)) return ''
      const diff = at - Date.now()
      if (diff <= 0) return ''
      const minutes = Math.ceil(diff / 60000)
      const days = Math.floor(minutes / 1440)
      const hours = Math.floor((minutes % 1440) / 60)
      const mins = minutes % 60
      if (days > 0) return `${days}d ${hours}h`
      if (hours > 0) return `${hours}h ${mins}m`
      return `${mins}m`
    }

    function todayUtc() {
      return new Date().toISOString().slice(0, 10)
    }

    function monthStartUtc() {
      return new Date().toISOString().slice(0, 8) + '01'
    }

    function deriveMeters(credits) {
      if (credits === null || credits === undefined || credits.ok !== true || !credits.data) return null
      const data = credits.data
      const pass = data.tokenPass ?? null
      const win = pass?.window ?? null
      // Legacy credits replies omitted `granted`. Estimate the monthly grant
      // from the 5-hour window limit (base Token Pass: $5 monthly, $1/window)
      // so the pill still shows a reading; current replies always send both.
      const granted = typeof pass?.granted === 'number'
        ? pass.granted
        : (typeof win?.limit === 'number' ? win.limit * 5 : null)
      const remaining = typeof pass?.remaining === 'number' ? pass.remaining : null
      const monthlyUsed = granted !== null && remaining !== null && granted > 0 ? Math.max(0, granted - remaining) : null
      const monthlyLeft = granted !== null && remaining !== null && granted > 0
        ? Math.max(0, Math.min(100, remaining / granted * 100)) : null
      const winUsedPct = typeof win?.limit === 'number' && win.limit > 0 && typeof win?.used === 'number'
        ? Math.max(0, Math.min(100, win.used / win.limit * 100)) : null
      return {
        pass, win, granted, remaining, monthlyUsed, monthlyLeft,
        windowUsedPct: winUsedPct,
        windowLeft: winUsedPct === null ? null : Math.max(0, 100 - winUsedPct),
      }
    }

    function toneClass(percentLeft) {
      if (percentLeft === null || percentLeft === undefined) return 'dvp-tone-idle'
      if (percentLeft < 20) return 'dvp-tone-bad'
      if (percentLeft < 50) return 'dvp-tone-warn'
      return 'dvp-tone-good'
    }

    function apiFetch(options) {
      const { headers, ...rest } = options ?? {}
      return fetch(API_PATH, {
        credentials: 'same-origin',
        ...rest,
        headers: {
          Accept: 'application/json',
          ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
      })
    }

    /** Shared loader/action hook. The Host route is same-origin and owner-only. */
    function useApi() {
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState(null)
      const [busy, setBusy] = useState(null)
      const alive = useRef(true)
      useEffect(() => {
        alive.current = true
        return () => { alive.current = false }
      }, [])

      const refresh = useCallback(async () => {
        try {
          const res = await apiFetch({ method: 'GET' })
          const body = await res.json().catch(() => null)
          if (!res.ok || !body || body.ok !== true) {
            const error = body?.error ?? { code: 'http', message: `HTTP ${res.status}` }
            if (alive.current) { setLoading(false); setLoadError(error) }
            return { ok: false, error }
          }
          if (alive.current) { setData(body); setLoading(false); setLoadError(null) }
          return body
        } catch (error) {
          const shaped = { code: 'network', message: error instanceof Error ? error.message : String(error) }
          if (alive.current) { setLoading(false); setLoadError(shaped) }
          return { ok: false, error: shaped }
        }
      }, [])

      useEffect(() => { void refresh() }, [refresh])
      const pollSec = data?.config?.refreshIntervalSec ?? 30
      useEffect(() => {
        const id = setInterval(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
          void refresh()
        }, Math.max(5, pollSec) * 1000)
        return () => clearInterval(id)
      }, [refresh, pollSec])
      useEffect(() => {
        const onFocus = () => { void refresh() }
        window.addEventListener('focus', onFocus)
        return () => window.removeEventListener('focus', onFocus)
      }, [refresh])

      const act = useCallback(async (action, payload = {}) => {
        setBusy(action)
        try {
          const res = await apiFetch({ method: 'POST', body: JSON.stringify({ action, ...payload }) })
          const body = await res.json().catch(() => null)
          if (!body || typeof body !== 'object') {
            const shaped = { ok: false, error: { code: 'http', message: `HTTP ${res.status}` } }
            if (alive.current) setBusy(prev => (prev === action ? null : prev))
            return shaped
          }
          if (alive.current) {
            // A different action may already be running; clear only our own marker.
            setBusy(prev => (prev === action ? null : prev))
            if (body.state) { setData(body.state); setLoadError(null) }
          }
          return body
        } catch (error) {
          if (alive.current) setBusy(prev => (prev === action ? null : prev))
          return { ok: false, error: { code: 'network', message: error instanceof Error ? error.message : String(error) } }
        }
      }, [])

      return { data, loading, loadError, busy, refresh, act }
    }

    function Card(props) {
      return h('section', { className: 'dvp-card' }, [
        h('div', { key: 'head', className: 'dvp-card-head' }, [
          h('div', { key: 'titles' }, [
            h('h2', { key: 'title' }, props.title),
            props.desc ? h('p', { key: 'desc', className: 'dvp-desc' }, props.desc) : null,
          ]),
          props.aside ? h('div', { key: 'aside', className: 'dvp-row' }, props.aside) : null,
        ]),
        props.children,
      ])
    }

    function ErrorLine({ error, t, refName }) {
      if (!error) return null
      return h('div', { className: 'dvp-error', role: 'alert' }, errorText(error, t, refName))
    }

    function QuotaCard({ api, t }) {
      const data = api.data
      const credits = data?.credits ?? null
      const meters = deriveMeters(credits)
      const refName = data?.config?.apiKeyEnv
      const busy = api.busy === 'refreshUsage'
      const error = credits?.ok === false ? credits.error : credits?.stale === true ? credits.error : null
      let body = null
      if (credits === null) {
        body = h('div', { className: 'dvp-muted' }, tr(t, 'usage.notLoaded'))
      } else if (credits.ok !== true) {
        body = h(ErrorLine, { error, t, refName })
      } else {
        const pass = meters?.pass
        const win = meters?.win
        const meterNodes = []
        if (pass === null) {
          meterNodes.push(h('div', { key: 'nopass', className: 'dvp-muted' }, tr(t, 'usage.noPass')))
        } else {
          meterNodes.push(h('div', { key: 'monthly', className: 'dvp-meter', 'data-meter': 'monthly' }, [
            h('div', { key: 'top', className: 'dvp-meter-top' }, [
              h('span', { key: 'l', className: 'dvp-meter-label' }, tr(t, 'usage.monthly')),
              h('span', { key: 'v', className: 'dvp-meter-value' }, meters.monthlyLeft === null ? '—' : tr(t, 'usage.remaining', { pct: Math.round(meters.monthlyLeft) })),
            ]),
            h('div', { key: 'track', className: 'dvp-track' }, h('div', { className: 'dvp-fill ' + toneClass(meters.monthlyLeft), style: { width: `${meters.monthlyLeft ?? 0}%` } })),
            meters.monthlyLeft === null ? h('div', { key: 'unk', className: 'dvp-muted' }, tr(t, 'usage.percentUnknown')) : null,
            meters.granted !== null && meters.remaining !== null ? h('div', { key: 'used', className: 'dvp-muted' }, tr(t, 'usage.usedOf', { used: formatMoney(meters.monthlyUsed), granted: formatMoney(meters.granted), remaining: formatMoney(meters.remaining) })) : null,
            pass.resetsAt ? h('div', { key: 'reset', className: 'dvp-muted' }, tr(t, 'usage.resetAt', { date: formatTime(pass.resetsAt) }) + (countdown(pass.resetsAt) ? ` · ${countdown(pass.resetsAt)}` : '')) : null,
          ]))
          if (pass !== null) {
            if (win === null) {
              meterNodes.push(h('div', { key: 'nowin', className: 'dvp-meter', 'data-meter': 'window' }, [
                h('div', { key: 'l', className: 'dvp-meter-label' }, tr(t, 'usage.window')),
                h('div', { key: 'm', className: 'dvp-muted' }, tr(t, 'usage.windowPlus')),
              ]))
            } else {
              const left = meters.windowLeft
              const hasActivity = win.used !== null && win.limit !== null
              meterNodes.push(h('div', { key: 'win', className: 'dvp-meter', 'data-meter': 'window' }, [
                h('div', { key: 'top', className: 'dvp-meter-top' }, [
                  h('span', { key: 'l', className: 'dvp-meter-label' }, tr(t, 'usage.window')),
                  h('span', { key: 'v', className: 'dvp-meter-value' }, left === null ? '—' : tr(t, 'usage.remaining', { pct: Math.round(left) })),
                ]),
                h('div', { key: 'track', className: 'dvp-track' }, h('div', { className: 'dvp-fill ' + toneClass(left), style: { width: `${left ?? 0}%` } })),
                hasActivity ? h('div', { key: 'used', className: 'dvp-muted' }, tr(t, 'usage.windowUsed', { used: formatMoney(win.used), limit: formatMoney(win.limit) })) : h('div', { key: 'idle', className: 'dvp-muted' }, tr(t, 'usage.windowInactive')),
                win.resetsAt ? h('div', { key: 'reset', className: 'dvp-muted' }, tr(t, 'usage.windowReset', { date: formatTime(win.resetsAt) }) + (countdown(win.resetsAt) ? ` · ${countdown(win.resetsAt)}` : '')) : null,
              ]))
            }
          }
        }
        body = h(React.Fragment, null, [
          h('div', { key: 'meters', className: 'dvp-meters' }, meterNodes),
          h('div', { key: 'kv', className: 'dvp-kv' }, [
            h('span', { key: 'bal' }, tr(t, 'usage.balance') + ' ', h('strong', null, formatMoney(credits.data.balance))),
            h('span', { key: 'total' }, tr(t, 'usage.totalUsed') + ' ', h('strong', null, formatMoney(credits.data.totalUsed))),
          ]),
          credits.stale === true && error ? h('div', { key: 'stale', className: 'dvp-warn' }, tr(t, 'usage.stale', { message: errorText(error, t, refName) })) : null,
          h('div', { key: 'updated', className: 'dvp-muted' }, tr(t, 'usage.updated', { date: formatTime(credits.fetchedAt) })),
        ])
      }
      return h(Card, {
        title: tr(t, 'usage.title'),
        aside: h('button', { type: 'button', className: 'dvp-btn dvp-btn-small', disabled: busy, onClick: () => { void api.act('refreshUsage') } }, busy ? tr(t, 'common.refreshing') : tr(t, 'usage.refresh')),
      }, body)
    }

    function apiKeyCard({ api, t }) {
      const data = api.data
      const key = data?.key
      const refName = data?.config?.apiKeyEnv ?? 'AI_GATEWAY_API_KEY'
      const [draft, setDraft] = useState('')
      const [message, setMessage] = useState(null)
      const [actionError, setActionError] = useState(null)
      const configured = key?.configured === true
      const sourceLabel = key?.source === 'environment' || key?.source === 'env' ? tr(t, 'key.fromEnv')
        : configured ? tr(t, 'key.fromStored') : ''
      const busySave = api.busy === 'saveKey'
      const busyClear = api.busy === 'clearKey'

      async function saveKey() {
        setMessage(null); setActionError(null)
        if (draft.trim() === '') { setActionError({ code: 'bad-request', detail: 'API key is empty.' }); return }
        const result = await api.act('saveKey', { value: draft })
        if (result.ok) { setDraft(''); setMessage(tr(t, 'key.saved')) } else setActionError(result.error)
      }
      async function clearKey() {
        setMessage(null); setActionError(null)
        const result = await api.act('clearKey')
        if (result.ok) setMessage(tr(t, 'key.cleared')); else setActionError(result.error)
      }

      return h(Card, { title: tr(t, 'key.title'), desc: tr(t, 'key.desc') }, [
        h('div', { key: 'status', className: 'dvp-row' }, [
          h('span', { key: 'badge', className: 'dvp-badge ' + (configured ? 'dvp-badge-good' : 'dvp-badge-warn') }, configured ? tr(t, 'key.configured', { ref: refName }) : tr(t, 'key.notConfigured', { ref: refName })),
          configured && sourceLabel ? h('span', { key: 'src', className: 'dvp-muted' }, sourceLabel) : null,
          configured && key?.masked ? h('span', { key: 'masked', className: 'dvp-code dvp-muted' }, key.masked) : null,
        ]),
        h('div', { key: 'inputrow', className: 'dvp-row' }, [
          h('input', {
            key: 'input', className: 'dvp-input dvp-grow', type: 'password', autoComplete: 'off', spellCheck: false,
            value: draft, onChange: event => setDraft(event.target.value),
            placeholder: configured ? tr(t, 'key.replacePlaceholder') : tr(t, 'key.placeholder'),
            'aria-label': tr(t, 'key.title'),
          }),
          h('button', { key: 'save', type: 'button', className: 'dvp-btn dvp-btn-primary', disabled: busySave || draft.trim() === '', onClick: () => { void saveKey() } }, busySave ? tr(t, 'key.saving') : tr(t, 'key.save')),
          configured && key?.writable !== false ? h('button', { key: 'clear', type: 'button', className: 'dvp-btn dvp-btn-danger', disabled: busyClear, onClick: () => { void clearKey() } }, tr(t, 'key.clear')) : null,
        ]),
        h('div', { key: 'fallback', className: 'dvp-muted' }, tr(t, 'key.envFallback', { ref: refName })),
        message ? h('div', { key: 'ok', className: 'dvp-ok' }, message) : null,
        actionError ? h(ErrorLine, { key: 'err', error: actionError, t, refName }) : null,
      ])
    }

    function PreferencesCard({ api, t }) {
      const cfg = api.data?.config
      const [draft, setDraft] = useState(null)
      const [message, setMessage] = useState(null)
      const [actionError, setActionError] = useState(null)
      useEffect(() => {
        if (!cfg) return
        setDraft({ reasoning: cfg.effectiveReasoning ?? cfg.reasoning, refreshIntervalSec: cfg.refreshIntervalSec, showUsagePill: cfg.showUsagePill })
      }, [cfg?.effectiveReasoning, cfg?.reasoning, cfg?.refreshIntervalSec, cfg?.showUsagePill])
      if (!draft) return null
      const options = api.data?.defaultReasoningOptions ?? []
      const busy = api.busy === 'updateConfig'
      async function save() {
        setMessage(null); setActionError(null)
        const result = await api.act('updateConfig', draft)
        if (result.ok) setMessage(tr(t, 'cfg.saved')); else setActionError(result.error)
      }
      return h(Card, { title: tr(t, 'cfg.title') }, [
        h('div', { key: 'reasoning', className: 'dvp-row' }, [
          h('label', { key: 'l', htmlFor: 'dvp-reasoning', className: 'dvp-grow' }, [
            h('div', { key: 'a' }, tr(t, 'cfg.reasoning')), h('div', { key: 'b', className: 'dvp-muted' }, tr(t, 'cfg.reasoningDesc')),
          ]),
          h('select', { key: 's', id: 'dvp-reasoning', className: 'dvp-select', value: draft.reasoning, onChange: e => setDraft({ ...draft, reasoning: e.target.value }) },
            options.map(level => h('option', { key: level, value: level }, level))),
        ]),
        h('div', { key: 'refresh', className: 'dvp-row' }, [
          h('label', { key: 'l', htmlFor: 'dvp-refresh', className: 'dvp-grow' }, [
            h('div', { key: 'a' }, tr(t, 'cfg.refresh')), h('div', { key: 'b', className: 'dvp-muted' }, tr(t, 'cfg.refreshDesc')),
          ]),
          h('select', { key: 's', id: 'dvp-refresh', className: 'dvp-select', value: String(draft.refreshIntervalSec), onChange: e => setDraft({ ...draft, refreshIntervalSec: Number(e.target.value) }) },
            [15, 30, 60, 120, 300].map(sec => h('option', { key: sec, value: String(sec) }, tr(t, 'cfg.seconds', { n: sec })))),
        ]),
        h('label', { key: 'pill', className: 'dvp-check' }, [
          h('input', { key: 'c', type: 'checkbox', checked: draft.showUsagePill, onChange: e => setDraft({ ...draft, showUsagePill: e.target.checked }) }),
          h('span', { key: 't' }, tr(t, 'cfg.showPill')),
        ]),
        h('div', { key: 'actions', className: 'dvp-row' }, h('button', { type: 'button', className: 'dvp-btn dvp-btn-primary', disabled: busy, onClick: () => { void save() } }, busy ? tr(t, 'common.saving') : tr(t, 'cfg.save'))),
        message ? h('div', { key: 'ok', className: 'dvp-ok' }, message) : null,
        actionError ? h(ErrorLine, { key: 'err', error: actionError, t, refName: cfg.apiKeyEnv }) : null,
      ])
    }

    function ModelRow({ model, t, action, busy, onAction }) {
      const levels = model.reasoningEfforts === false ? [] : Object.keys(model.reasoningEfforts)
      const meta = [
        tr(t, 'models.ctx', { value: formatInt(model.contextWindow) }),
        tr(t, 'models.out', { value: formatInt(model.maxTokens) }),
        tr(t, 'models.input', { value: model.input.join(', ') }),
        tr(t, 'models.levels', { value: levels.length === 0 ? tr(t, 'models.noReasoningLevels') : levels.join(' / ') }),
      ].join(' · ')
      return h('div', { className: 'dvp-model-row', 'data-model': model.id }, [
        h('div', { key: 'main', className: 'dvp-model-row-main' }, [
          h('div', { key: 'name', className: 'dvp-model-name' }, model.name),
          h('div', { key: 'id', className: 'dvp-model-id dvp-code' }, model.id),
          h('div', { key: 'meta', className: 'dvp-model-meta' }, meta),
        ]),
        h('button', { key: 'action', type: 'button', className: 'dvp-btn dvp-btn-small', disabled: busy, onClick: () => { void onAction() } }, action),
      ])
    }

    function ModelsCard({ api, t }) {
      const data = api.data
      const [catalog, setCatalog] = useState(null)
      const [catalogError, setCatalogError] = useState(null)
      const [catalogBusy, setCatalogBusy] = useState(false)
      const [query, setQuery] = useState('')
      const [showAll, setShowAll] = useState(false)
      const [idDraft, setIdDraft] = useState('')
      const [message, setMessage] = useState(null)
      const [actionError, setActionError] = useState(null)
      const models = data?.models ?? []
      const custom = models.filter(model => !model.featured)
      const busy = api.busy !== null

      async function toggleFeatured(id, enabled) {
        setMessage(null); setActionError(null)
        const result = await api.act('toggleFeatured', { id, enabled })
        if (result.ok) setMessage(tr(t, enabled ? 'models.enabledMsg' : 'models.disabledMsg')); else setActionError(result.error)
      }
      async function removeCustom(id) {
        setMessage(null); setActionError(null)
        const result = await api.act('removeCustomModel', { id })
        if (result.ok) setMessage(tr(t, 'models.removed')); else setActionError(result.error)
      }
      async function addById() {
        setMessage(null); setActionError(null)
        const id = idDraft.trim()
        if (id === '') return
        const result = await api.act('addCustomModel', { id })
        if (result.ok) { setIdDraft(''); setMessage(tr(t, 'models.added')) } else setActionError(result.error)
      }
      async function loadCatalog() {
        setCatalogBusy(true); setCatalogError(null)
        const result = await api.act('refreshCatalog')
        setCatalogBusy(false)
        if (result.ok && result.catalog) setCatalog(result.catalog); else setCatalogError(result.error ?? { code: 'unknown', message: 'Catalog unavailable' })
      }
      const results = useMemo(() => {
        if (!catalog?.models) return []
        const needle = query.trim().toLowerCase()
        const activeIds = new Set(models.map(model => model.id))
        return catalog.models.filter(model => !activeIds.has(model.id) && (needle === '' || model.id.toLowerCase().includes(needle) || model.name.toLowerCase().includes(needle)))
      }, [catalog, query, models])
      const visible = showAll ? results : results.slice(0, 40)

      return h(Card, {
        title: tr(t, 'models.title'), desc: tr(t, 'models.desc'),
        aside: h('span', { className: 'dvp-badge' }, tr(t, 'quick.models', { n: models.length })),
      }, [
        h('div', { key: 'featured-title', className: 'dvp-model-name' }, tr(t, 'models.featured')),
        h('div', { key: 'featured', className: 'dvp-model-list' }, data?.featured?.map(model => h(ModelRow, {
          key: model.id, model, t, action: model.enabled ? tr(t, 'models.disable') : tr(t, 'models.enable'), busy, onAction: () => toggleFeatured(model.id, !model.enabled),
        })) ?? []),
        h('div', { key: 'custom-title', className: 'dvp-model-name' }, tr(t, 'models.custom')),
        custom.length === 0 ? h('div', { key: 'custom-empty', className: 'dvp-muted' }, tr(t, 'models.customEmpty'))
          : h('div', { key: 'custom', className: 'dvp-model-list' }, custom.map(model => h(ModelRow, { key: model.id, model, t, action: tr(t, 'common.remove'), busy, onAction: () => removeCustom(model.id) }))),
        h('div', { key: 'custom-note', className: 'dvp-muted' }, tr(t, 'models.customNote')),
        h('div', { key: 'add-id-label', className: 'dvp-model-name' }, tr(t, 'models.addById')),
        h('div', { key: 'add-id', className: 'dvp-row' }, [
          h('input', { key: 'i', className: 'dvp-input dvp-grow', value: idDraft, onChange: e => setIdDraft(e.target.value), placeholder: tr(t, 'models.placeholder'), spellCheck: false, onKeyDown: e => { if (e.key === 'Enter') { e.preventDefault(); void addById() } } }),
          h('button', { key: 'b', type: 'button', className: 'dvp-btn dvp-btn-primary', disabled: busy || idDraft.trim() === '', onClick: () => { void addById() } }, tr(t, 'common.add')),
        ]),
        h('div', { key: 'catalog-title', className: 'dvp-model-name' }, tr(t, 'models.catalogTitle')),
        h('div', { key: 'catalog-row', className: 'dvp-row' }, [
          h('button', { key: 'b', type: 'button', className: 'dvp-btn', disabled: catalogBusy || busy, onClick: () => { void loadCatalog() } }, catalogBusy ? tr(t, 'models.catalogLoading') : catalog === null ? tr(t, 'models.catalogLoad') : tr(t, 'models.catalogRefresh')),
          catalog ? h('span', { key: 'hint', className: 'dvp-muted' }, tr(t, 'models.catalogHint', { count: catalog.models.length })) : null,
        ]),
        catalogError ? h(ErrorLine, { key: 'catalog-error', error: catalogError, t, refName: data?.config?.apiKeyEnv }) : null,
        catalog ? h('div', { key: 'catalog-browser', className: 'dvp-card', style: { background: 'var(--dsw-alias-bg-layer-2)', padding: '10px' } }, [
          h('input', { key: 'q', className: 'dvp-input', value: query, onChange: e => { setQuery(e.target.value); setShowAll(false) }, placeholder: tr(t, 'models.catalogFilter'), spellCheck: false }),
          h('div', { key: 'list', className: 'dvp-model-list dvp-scroll', style: { maxHeight: '260px' } },
            visible.length === 0 ? h('div', { key: 'empty', className: 'dvp-muted', style: { padding: '8px' } }, tr(t, 'models.catalogEmpty'))
              : visible.map(model => h('div', { key: model.id, className: 'dvp-model-row', style: { background: 'var(--dsw-alias-bg-layer-1)' } }, [
                h('div', { key: 'm', className: 'dvp-model-row-main' }, [
                  h('div', { key: 'n', className: 'dvp-model-name' }, model.name),
                  h('div', { key: 'i', className: 'dvp-model-id dvp-code' }, model.id),
                  h('div', { key: 'meta', className: 'dvp-model-meta' }, [formatInt(model.contextWindow), formatInt(model.maxTokens), model.input.join(' / '), model.reasoningEfforts === false ? tr(t, 'models.noReasoningLevels') : Object.keys(model.reasoningEfforts).join(' / ')].join(' · ')),
                ]),
                h('button', { key: 'add', type: 'button', className: 'dvp-btn dvp-btn-small', disabled: busy, onClick: async () => {
                  setMessage(null); setActionError(null)
                  const result = await api.act('addCustomModel', { id: model.id })
                  if (result.ok) setMessage(tr(t, 'models.added')); else setActionError(result.error)
                } }, tr(t, 'common.add')),
              ]))),
          results.length > 40 && !showAll ? h('button', { key: 'more', type: 'button', className: 'dvp-btn dvp-btn-small', onClick: () => setShowAll(true) }, tr(t, 'models.showMore')) : null,
        ]) : null,
        message ? h('div', { key: 'ok', className: 'dvp-ok' }, message) : null,
        actionError ? h(ErrorLine, { key: 'err', error: actionError, t, refName: data?.config?.apiKeyEnv }) : null,
      ])
    }

    function ReportCard({ api, t }) {
      const refName = api.data?.config?.apiKeyEnv
      const [startDate, setStartDate] = useState(monthStartUtc)
      const [endDate, setEndDate] = useState(todayUtc)
      const [groupBy, setGroupBy] = useState('model')
      const [modelFilter, setModelFilter] = useState('')
      const [report, setReport] = useState(null)
      const [reportError, setReportError] = useState(null)
      const busy = api.busy === 'queryReport'
      useEffect(() => { if (api.data?.report) setReport(api.data.report) }, [api.data?.report?.fetchedAt])
      async function query() {
        setReportError(null)
        const result = await api.act('queryReport', { startDate, endDate, groupBy, model: modelFilter })
        if (result.ok && result.report) setReport(result.report); else setReportError(result.error ?? { code: 'unknown' })
      }
      const rows = report?.rows ?? []
      return h(Card, { title: tr(t, 'report.title'), desc: tr(t, 'report.desc') }, [
        h('div', { key: 'controls', className: 'dvp-row' }, [
          h('label', { key: 'start', className: 'dvp-muted' }, [tr(t, 'report.start'), ' ', h('input', { className: 'dvp-input', type: 'date', value: startDate, onChange: e => setStartDate(e.target.value) })]),
          h('label', { key: 'end', className: 'dvp-muted' }, [tr(t, 'report.end'), ' ', h('input', { className: 'dvp-input', type: 'date', value: endDate, onChange: e => setEndDate(e.target.value) })]),
          h('select', { key: 'group', className: 'dvp-select', value: groupBy, onChange: e => setGroupBy(e.target.value), 'aria-label': tr(t, 'report.groupBy') },
            ['model', 'day', 'provider', 'credential_type'].map(g => h('option', { key: g, value: g }, tr(t, 'report.group.' + g)))),
          h('input', { key: 'model', className: 'dvp-input', value: modelFilter, onChange: e => setModelFilter(e.target.value), placeholder: tr(t, 'report.filterModel'), spellCheck: false }),
          h('button', { key: 'query', type: 'button', className: 'dvp-btn dvp-btn-primary', disabled: busy, onClick: () => { void query() } }, busy ? tr(t, 'report.querying') : tr(t, 'report.query')),
        ]),
        reportError ? h(ErrorLine, { key: 'err', error: reportError, t, refName }) : null,
        report ? [
          h('div', { key: 'loaded', className: 'dvp-muted' }, tr(t, 'report.loaded', { date: formatTime(report.fetchedAt) })),
          rows.length === 0 ? h('div', { key: 'empty', className: 'dvp-muted' }, tr(t, 'report.empty')) : h('div', { key: 'table-wrap', className: 'dvp-scroll dvp-scroll-wide' },
            h('table', { className: 'dvp-table' }, [
              h('thead', { key: 'h' }, h('tr', null, [tr(t, 'report.col.group'), tr(t, 'report.col.requests'), tr(t, 'report.col.cost'), tr(t, 'report.col.market'), tr(t, 'report.col.input'), tr(t, 'report.col.output'), tr(t, 'report.col.cached'), tr(t, 'report.col.reasoning')].map(label => h('th', { key: label }, label)))),
              h('tbody', { key: 'b' }, rows.map((row, index) => {
                const key = groupBy === 'day' ? (row.day ?? row.hour ?? '—') : (row[groupBy] ?? '—')
                return h('tr', { key: `${key}-${index}` }, [
                  h('td', { key: 'g', className: 'dvp-code' }, String(key)),
                  h('td', { key: 'r' }, formatInt(row.request_count)),
                  h('td', { key: 'c' }, formatMoney(row.total_cost)),
                  h('td', { key: 'm' }, formatMoney(row.market_cost)),
                  h('td', { key: 'i' }, formatInt(row.input_tokens)),
                  h('td', { key: 'o' }, formatInt(row.output_tokens)),
                  h('td', { key: 'ca' }, formatInt(row.cached_input_tokens)),
                  h('td', { key: 're' }, formatInt(row.reasoning_tokens)),
                ])
              })),
            ])),
        ] : h('div', { key: 'nodata', className: 'dvp-muted' }, tr(t, 'report.notLoaded')),
      ])
    }

    function HistoryCard({ api, t }) {
      const history = api.data?.history ?? []
      return h(Card, {
        title: tr(t, 'history.title'), desc: tr(t, 'history.desc'),
        aside: h('button', { type: 'button', className: 'dvp-btn dvp-btn-small', disabled: api.busy !== null || history.length === 0, onClick: () => { void api.act('clearHistory') } }, tr(t, 'history.clear')),
      }, history.length === 0 ? h('div', { key: 'empty', className: 'dvp-muted' }, tr(t, 'history.empty'))
        : h('div', { key: 'table-wrap', className: 'dvp-scroll dvp-scroll-wide' },
          h('table', { className: 'dvp-table' }, [
            h('thead', { key: 'h' }, h('tr', null, [tr(t, 'history.col.time'), tr(t, 'history.col.model'), tr(t, 'history.col.effort'), tr(t, 'history.col.tokens'), tr(t, 'history.col.duration'), tr(t, 'history.col.status')].map(label => h('th', { key: label }, label)))),
            h('tbody', { key: 'b' }, history.map((entry, index) => {
              const u = entry.usage ?? {}
              const tokens = [u.inputTokens, u.outputTokens, u.cacheReadTokens, u.reasoningTokens].map(n => Number.isFinite(n) ? formatInt(n) : '—').join(' / ')
              const status = entry.ok ? tr(t, 'history.ok') : entry.finishKind === 'incomplete' ? tr(t, 'history.incomplete') : tr(t, 'history.failed')
              return h('tr', { key: entry.timestamp + '-' + index }, [
                h('td', { key: 't' }, formatTime(entry.timestamp)),
                h('td', { key: 'm', className: 'dvp-code' }, entry.model),
                h('td', { key: 'e' }, entry.reasoningEffort ?? '—'),
                h('td', { key: 'u' }, tokens),
                h('td', { key: 'd' }, typeof entry.elapsedMs === 'number' ? Math.round(entry.elapsedMs) + ' ms' : '—'),
                h('td', { key: 's', className: entry.ok ? 'dvp-ok' : 'dvp-error' }, status + (entry.error ? ` · ${entry.error}` : '')),
              ])
            })),
          ])))
    }

    function SettingsPage(props) {
      const { t } = props
      const api = useApi()
      if (api.loading && api.data === null) return h('div', { className: 'dvp-page' }, [h('style', { key: 's' }, CSS), h('div', { key: 'm', className: 'dvp-muted' }, tr(t, 'common.loading'))])
      if (api.data === null && api.loadError) return h('div', { className: 'dvp-page' }, [h('style', { key: 's' }, CSS), h(ErrorLine, { key: 'e', error: api.loadError, t })])
      const data = api.data
      return h('div', { className: 'dvp-page' }, [
        h('style', { key: 'css' }, CSS),
        h('header', { key: 'head', className: 'dvp-head' }, [
          h('h1', { key: 'title', className: 'dvp-title' }, tr(t, 'app.title')),
          h('p', { key: 'sub', className: 'dvp-sub' }, tr(t, 'app.subtitle') + ' · ' + tr(t, 'app.route', { route: data.provider })),
        ]),
        h('div', { key: 'fullError' }, api.loadError ? h(ErrorLine, { error: api.loadError, t, refName: data.config.apiKeyEnv }) : null),
        h(QuotaCard, { key: 'quota', api, t }),
        h(apiKeyCard, { key: 'key', api, t }),
        h(PreferencesCard, { key: 'prefs', api, t }),
        h(ModelsCard, { key: 'models', api, t }),
        h(ReportCard, { key: 'report', api, t }),
        h(HistoryCard, { key: 'history', api, t }),
      ])
    }

    function ModelsQuickCard(props) {
      const { t } = props
      const api = useApi()
      const data = api.data
      const meters = deriveMeters(data?.credits)
      return h('div', { className: 'dvp-quick' }, [
        h('style', { key: 's' }, CSS),
        h('div', { key: 'top', className: 'dvp-quick-top' }, [
          h('strong', { key: 'n' }, tr(t, 'quick.title')),
          data ? h('span', { key: 'b', className: 'dvp-badge ' + (data.key?.configured ? 'dvp-badge-good' : 'dvp-badge-warn') }, data.key?.configured ? tr(t, 'quick.models', { n: data.models.length }) : tr(t, 'quick.keyMissing')) : null,
        ]),
        h('div', { key: 'desc', className: 'dvp-quick-muted' }, tr(t, 'quick.desc', { route: data?.provider ?? PROVIDER })),
        data?.key?.configured && meters?.monthlyLeft !== null && meters?.monthlyLeft !== undefined
          ? h('div', { key: 'meter', className: 'dvp-quick-muted' }, tr(t, 'quick.monthly', { pct: Math.round(meters.monthlyLeft) }))
          : null,
        h('div', { key: 'manage', className: 'dvp-quick-muted' }, tr(t, 'quick.manage')),
      ])
    }

    /** The detailed quota window opened by the compact pill. */
    function PillQuotaRows(props) {
      const { api, t } = props
      const credits = api.data?.credits ?? null
      const refName = api.data?.config?.apiKeyEnv
      if (credits === null) return h('div', { className: 'dvp-muted' }, tr(t, 'usage.loading'))
      if (credits.ok !== true) return h('div', { className: 'dvp-error' }, errorText(credits.error, t, refName))
      const meters = deriveMeters(credits)
      const pass = meters?.pass ?? null
      if (pass === null) return h('div', { className: 'dvp-muted' }, tr(t, 'usage.noPass'))
      const rows = []
      if (meters.monthlyLeft !== null) {
        rows.push(h('div', { key: 'monthly', className: 'dvp-pill-row' }, [
          h('div', { key: 'head', className: 'dvp-pill-row-head' }, [
            h('span', { key: 'l' }, tr(t, 'usage.monthly')),
            h('span', { key: 'v', className: 'dvp-pill-percent' }, tr(t, 'usage.remaining', { pct: Math.round(meters.monthlyLeft) })),
          ]),
          h('div', { key: 'track', className: 'dvp-pill-track' },
            h('div', { key: 'fill', className: 'dvp-pill-fill ' + toneClass(meters.monthlyLeft), style: { width: `${Math.max(0, Math.min(100, meters.monthlyLeft))}%` } })),
          meters.granted !== null && meters.remaining !== null
            ? h('div', { key: 'used', className: 'dvp-pill-note' }, tr(t, 'usage.usedOf', { used: formatMoney(meters.monthlyUsed), granted: formatMoney(meters.granted), remaining: formatMoney(meters.remaining) }))
            : null,
          pass.resetsAt
            ? h('div', { key: 'reset', className: 'dvp-pill-note' }, tr(t, 'usage.resetAt', { date: formatTime(pass.resetsAt) }) + (countdown(pass.resetsAt) ? ` · ${countdown(pass.resetsAt)}` : ''))
            : null,
        ]))
      } else {
        rows.push(h('div', { key: 'monthly-unknown', className: 'dvp-muted' }, `${tr(t, 'usage.monthly')} · ${tr(t, 'usage.percentUnknown')}`))
      }
      if (meters.win !== null && meters.windowLeft !== null) {
        rows.push(h('div', { key: 'window', className: 'dvp-pill-row' }, [
          h('div', { key: 'head', className: 'dvp-pill-row-head' }, [
            h('span', { key: 'l' }, tr(t, 'usage.window')),
            h('span', { key: 'v', className: 'dvp-pill-percent' }, tr(t, 'usage.remaining', { pct: Math.round(meters.windowLeft) })),
          ]),
          h('div', { key: 'track', className: 'dvp-pill-track' },
            h('div', { key: 'fill', className: 'dvp-pill-fill ' + toneClass(meters.windowLeft), style: { width: `${Math.max(0, Math.min(100, meters.windowLeft))}%` } })),
          meters.win.used !== null && meters.win.limit !== null
            ? h('div', { key: 'used', className: 'dvp-pill-note' }, tr(t, 'usage.windowUsed', { used: formatMoney(meters.win.used), limit: formatMoney(meters.win.limit) }))
            : null,
          meters.win.resetsAt
            ? h('div', { key: 'reset', className: 'dvp-pill-note' }, tr(t, 'usage.windowReset', { date: formatTime(meters.win.resetsAt) }) + (countdown(meters.win.resetsAt) ? ` · ${countdown(meters.win.resetsAt)}` : ''))
            : null,
        ]))
      } else {
        rows.push(h('div', { key: 'window-inactive', className: 'dvp-muted' }, tr(t, 'usage.windowInactive')))
      }
      rows.push(h('div', { key: 'balance', className: 'dvp-pill-balance' }, [
        h('span', { key: 'l' }, tr(t, 'usage.balance')),
        h('strong', { key: 'v' }, formatMoney(credits.data.balance)),
      ]))
      if (credits.stale === true && credits.error) {
        rows.push(h('div', { key: 'stale', className: 'dvp-warn' }, tr(t, 'usage.stale', { message: errorText(credits.error, t, refName) })))
      }
      return h(React.Fragment, null, rows)
    }

    function UsagePill(props) {
      const { t, directory } = props
      const api = useApi()
      const data = api.data
      // The composer's selected model lives in the shared per-session model
      // directory. The quota belongs to Vercel Pass models only: switching to
      // another provider's model must make the pill disappear at once.
      const directoryState = useSyncExternalStore(directory.subscribe, directory.getSnapshot, directory.getSnapshot)
      const current = directoryState?.current ?? null
      const active = current !== null && String(current.provider) === PROVIDER
      const [open, setOpen] = useState(false)
      const root = useRef(null)
      useEffect(() => {
        if (!active && open) setOpen(false)
      }, [active, open])
      useEffect(() => {
        if (!open) return undefined
        const onDown = (event) => {
          if (root.current !== null && event.target instanceof Node && !root.current.contains(event.target)) setOpen(false)
        }
        const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('mousedown', onDown)
          document.removeEventListener('keydown', onKey)
        }
      }, [open])
      if (!data || data.config?.showUsagePill !== true || !active) return null
      const credits = data.credits
      const meters = deriveMeters(credits)
      const parts = [tr(t, 'pill.label')]
      if (credits === null) parts.push(tr(t, 'pill.loading'))
      else if (credits.ok !== true) parts.push(credits.error?.code === 'missing-credential' ? tr(t, 'pill.noKey') : tr(t, 'pill.unavailable'))
      else if (meters?.pass === null) parts.push(tr(t, 'pill.noPass'))
      else {
        if (meters.monthlyLeft !== null) parts.push(tr(t, 'pill.month', { pct: Math.round(meters.monthlyLeft) }))
        if (meters.windowLeft !== null) parts.push(tr(t, 'pill.window', { pct: Math.round(meters.windowLeft) }))
        if (credits.stale === true) parts.push(tr(t, 'pill.stale'))
      }
      const summary = parts.join(' · ')
      const title = credits?.ok === true
        ? tr(t, 'app.title') + ' · ' + summary + ' · ' + tr(t, 'usage.updated', { date: formatTime(credits.fetchedAt) })
        : tr(t, 'app.title') + ' · ' + parts.slice(1).join(' · ')
      const busy = api.busy === 'refreshUsage'
      return h(React.Fragment, null, [
        h('style', { key: 'dvp-pill-style' }, CSS),
        h('div', { key: 'dvp-pill', ref: root, className: 'dvp-pill' }, [
          h('button', {
            key: 'btn', type: 'button', className: 'dvp-pill-btn',
            'aria-haspopup': 'dialog', 'aria-expanded': open, title, 'aria-label': title,
            onClick: () => { const next = !open; setOpen(next); if (next) void api.act('refreshUsage') },
          }, summary),
          open ? h('div', { key: 'pop', className: 'dvp-pill-pop' }, h('div', {
            className: 'dvp-pill-card', role: 'dialog', 'aria-label': tr(t, 'app.title') + ' · ' + tr(t, 'usage.title'),
          }, [
            h('div', { key: 'head', className: 'dvp-pill-head' }, [
              h('span', { key: 't', className: 'dvp-pill-title' }, tr(t, 'app.title')),
              h('span', { key: 'sub', className: 'dvp-pill-note' }, tr(t, 'usage.title')),
            ]),
            h(PillQuotaRows, { key: 'rows', api, t }),
            h('div', { key: 'at', className: 'dvp-pill-at' }, [
              h('span', { key: 's' }, credits?.ok === true ? tr(t, 'usage.updated', { date: formatTime(credits.fetchedAt) }) : ''),
              h('button', {
                key: 'r', type: 'button', className: 'dvp-pill-retry', disabled: busy,
                onClick: () => { void api.act('refreshUsage') },
              }, busy ? tr(t, 'common.refreshing') : tr(t, 'usage.refresh')),
            ]),
          ])) : null,
        ]),
      ])
    }

    return {
      inject: ['slots', 'locale', 'modelDirectories'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'vercel-pass: locale dictionaries')
        const translate = ctx.locale.bind(NS)
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'vercel-pass', order: 12,
          label: () => translate('app.title'), locale: NS,
        }, SettingsPage))
        ctx.slots.inject('settings.models.provider-card', () => ctx.slots.register({
          name: 'settings.models.provider-card', key: 'vercel-pass', locale: NS,
        }, ModelsQuickCard))
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right', id: 'vercel-pass-usage', order: 100, locale: NS,
          inject: (sessionId) => ({
            directory: ctx.modelDirectories.directoryFor(sessionId).store,
          }),
        }, UsagePill))
      },
    }
  },
})
