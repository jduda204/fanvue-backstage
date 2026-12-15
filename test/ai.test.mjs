import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'

/* ai.mjs reads its mode at load, so each case runs in its own process. */
const probe = (env, address) => {
  const code = `import('./server/ai.mjs').then(m => console.log(JSON.stringify({ local: m.localAiAllowed, r: m.cleanBaseUrl(${JSON.stringify(address)}) })))`
  const run = spawnSync(process.execPath, ['-e', code], { env: { ...process.env, ...env }, encoding: 'utf8' })
  return JSON.parse(run.stdout.trim().split('\n').pop())
}

test('desktop: Ollama, LM Studio and a container host address are accepted', () => {
  for (const address of ['http://127.0.0.1:11434/v1', 'http://localhost:1234/v1', 'http://host.docker.internal:11434/v1', 'http://192.168.1.20:11434/v1/']) {
    const out = probe({ BACKSTAGE_WEB: '' }, address)
    assert.equal(out.local, true)
    assert.ok(out.r.baseUrl, address)
  }
  assert.ok(probe({ BACKSTAGE_WEB: '' }, 'http://example.org/v1').r.error, 'plain http to the internet is refused')
})

test('web: local addresses are refused unless the owner allows private AI', () => {
  const web = { BACKSTAGE_WEB: '1', BACKSTAGE_ALLOW_PRIVATE_AI: '' }
  assert.equal(probe(web, 'http://127.0.0.1:11434/v1').local, false)
  assert.ok(probe(web, 'http://host.docker.internal:11434/v1').r.error)
  assert.ok(probe(web, 'https://api.openai.com/v1').r.baseUrl)
  const owner = { BACKSTAGE_WEB: '1', BACKSTAGE_ALLOW_PRIVATE_AI: '1' }
  assert.equal(probe(owner, 'http://host.docker.internal:11434/v1').local, true)
  assert.ok(probe(owner, 'http://host.docker.internal:11434/v1').r.baseUrl)
})
