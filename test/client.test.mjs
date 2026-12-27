import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

function loadFactory() {
  const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  let definition
  const fakeWindow = { __ModuleLoader__: { load(value) { definition = value } } }
  new Function('window', source)(fakeWindow)
  assert.equal(definition?.id, 'dsh-vercel-pass')
  const react = {
    createElement() { return {} },
    useCallback(fn) { return fn }, useEffect() {}, useMemo(fn) { return fn() }, useRef(value) { return { current: value } },
    useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
    useState(value) { return [value, () => {}] }, Fragment: 'fragment',
  }
  return definition.factory(name => {
    if (name === 'react') return react
    throw new Error(`unexpected browser module: ${name}`)
  })
}

test('client factory registers settings, quick card and composer pill slots with bilingual dictionaries', () => {
  const client = loadFactory()
  assert.deepEqual(client.inject, ['slots', 'locale', 'modelDirectories'])
  const dictionaries = {}
  const registrations = []
  const directoryStore = { getSnapshot() { return { current: { provider: 'vercel-pass', model: 'deepseek/deepseek-v4.1-flash' } } }, subscribe() { return () => {} } }
  let disposed = 0
  const ctx = {
    effect(fn) { const cleanup = fn(); return typeof cleanup === 'function' ? cleanup : () => {} },
    locale: {
      register(ns, dicts) { dictionaries[ns] = dicts; return () => { disposed += 1 } },
      bind(ns) { return (key, params) => {
        const template = dictionaries[ns]?.en?.[key] ?? key
        return String(template).replace(/\{(\w+)\}/g, (_m, k) => params?.[k] ?? '')
      } },
    },
    slots: {
      inject(ownerKey, callback) { assert.equal(typeof ownerKey, 'string'); callback() },
      register(options, component) {
        registrations.push({ options, component })
        assert.equal(typeof component, 'function')
        return () => {}
      },
    },
    modelDirectories: {
      directoryFor(sessionId) { assert.equal(sessionId, 'session-1'); return { store: directoryStore } },
    },
  }
  client.apply(ctx)
  const dicts = dictionaries.vercelPass
  assert.ok(dicts)
  assert.deepEqual(Object.keys(dicts.en).sort(), Object.keys(dicts.zh).sort())
  for (const [language, dict] of Object.entries(dicts)) {
    for (const [key, value] of Object.entries(dict)) {
      assert.equal(typeof value, 'string', `${language}.${key} is not a string`)
      assert.ok(value.length > 0, `${language}.${key} is empty`)
    }
  }
  const names = registrations.map(item => item.options.name).sort()
  assert.deepEqual(names, ['conversation.input.right', 'settings.models.provider-card', 'settings.section'])
  const settings = registrations.find(item => item.options.name === 'settings.section')
  assert.equal(settings.options.id, 'vercel-pass')
  assert.equal(settings.options.label(), 'Vercel Pass')
  assert.equal(settings.options.locale, 'vercelPass')
  const quick = registrations.find(item => item.options.name === 'settings.models.provider-card')
  assert.equal(quick.options.key, 'vercel-pass')
  const pill = registrations.find(item => item.options.name === 'conversation.input.right')
  assert.equal(pill.options.id, 'vercel-pass-usage')
  assert.equal(pill.options.locale, 'vercelPass')
  assert.equal(pill.options.inject('session-1').directory, directoryStore)

  const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  const used = new Set()
  for (const match of source.matchAll(/tr\(t,\s*'([^']+)'(?=\s*[,)])/g)) used.add(match[1])
  for (const key of ['app.title', 'err.network', 'usage.title', 'cfg.title', 'models.title', 'report.title', 'history.title', 'pill.label', 'pill.noKey']) used.add(key)
  for (const key of used) {
    assert.ok(Object.hasOwn(dicts.en, key), `missing EN key ${key}`)
    assert.ok(Object.hasOwn(dicts.zh, key), `missing ZH key ${key}`)
  }
  for (const group of ['model', 'day', 'provider', 'credential_type']) {
    assert.ok(Object.hasOwn(dicts.en, `report.group.${group}`))
    assert.ok(Object.hasOwn(dicts.zh, `report.group.${group}`))
  }
})

test('package manifest exposes a bundle, client artifact and all referenced files', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.equal(manifest.name, 'dsh-vercel-pass')
  assert.equal(manifest.displayName, 'Vercel Pass')
  assert.equal(manifest.dependencies?.['@deepseek-ai/schemastery'], '^3.21.0')
  assert.equal(manifest.devDependencies?.['@deepseek-ai/schemastery'], undefined)
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.dsh.client.immediately, true)
  assert.equal(manifest.exports['.'], './index.js')
  assert.equal(manifest.exports['./client'], './client.js')
  assert.ok(manifest.files.includes('THIRD_PARTY_NOTICES.md'))
  assert.ok(fs.statSync(path.join(root, 'THIRD_PARTY_NOTICES.md')).isFile())
  assert.ok(manifest.engines.dsh.includes('0.4.0-rc.1'))
  for (const relative of ['index.js', 'client.js', 'cordis.patch.yml', 'lib/catalog.js', 'lib/config.js', 'lib/gateway.js']) {
    assert.ok(fs.statSync(path.join(root, relative)).isFile(), `${relative} exists`)
  }
  const patch = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id: vercel-pass/)
  assert.match(patch, /name: dsh-vercel-pass/)
})

test('usage pill carries its stylesheet and opens the quota detail popover on click', () => {
  const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  const start = source.indexOf('    function UsagePill(props)')
  assert.ok(start >= 0)
  const block = source.slice(start)
  assert.match(block, /h\('style', \{ key: 'dvp-pill-style' \}, CSS\)/)
  assert.match(block, /'aria-expanded': open/)
  assert.match(block, /const next = !open; setOpen\(next\)/)
  assert.match(block, /className: 'dvp-pill-pop'/)
  assert.match(source, /\.dvp-pill-btn\{box-sizing:border-box;border:0\.5px solid var\(--dsw-alias-border-l2\)/)
  assert.match(source, /\.dvp-pill-pop\{position:absolute;bottom:calc\(100% \+ 8px\)/)
  assert.match(source, /function PillQuotaRows\(props\)/)
})

test('the usage pill is visible only while the selected model belongs to vercel-pass', () => {
  const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  const start = source.indexOf('    function UsagePill(props)')
  const block = source.slice(start, source.indexOf('    return {\n      inject:'))
  assert.match(block, /const \{ t, directory \} = props/)
  assert.match(block, /useSyncExternalStore\(directory\.subscribe, directory\.getSnapshot, directory\.getSnapshot\)/)
  assert.match(block, /String\(current\.provider\) === PROVIDER/)
  assert.match(block, /if \(!data \|\| data\.config\?\.showUsagePill !== true \|\| !active\) return null/)
  assert.match(block, /if \(!active && open\) setOpen\(false\)/)
  assert.match(source, /inject: \['slots', 'locale', 'modelDirectories'\]/)
  assert.match(source, /directory: ctx\.modelDirectories\.directoryFor\(sessionId\)\.store/)
})
