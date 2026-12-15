import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const run = (args, dir) =>
  spawnSync(process.execPath, ['scripts/admin.mjs', ...args], {
    env: { ...process.env, DATA_DIR: dir, SECRET_KEY: 'b'.repeat(40), PUBLIC_URL: 'https://app.test' },
    encoding: 'utf8',
  })

test('backup and restore round trip, restore never overwrites', () => {
  const a = mkdtempSync(join(tmpdir(), 'bs-adm-a-'))
  const b = mkdtempSync(join(tmpdir(), 'bs-adm-b-'))
  writeFileSync(join(a, 'accounts.json'), JSON.stringify({ users: { u1: { id: 'u1', username: 'luna', status: 'active', createdAt: 1 } }, sessions: {}, slugs: {} }))
  const file = join(tmpdir(), `bs-adm-${Date.now()}.tgz`)
  assert.equal(run(['backup', file], a).status, 0)
  assert.equal(run(['restore', file], b).status, 0)
  assert.equal(JSON.parse(readFileSync(join(b, 'accounts.json'), 'utf8')).users.u1.username, 'luna')
  assert.notEqual(run(['restore', file], b).status, 0, 'second restore refuses a non-empty folder')
  assert.match(run(['users'], b).stdout, /luna\s+active/)
  const check = run(['check'], a)
  assert.equal(check.status, 1)
  assert.match(check.stdout, /OK\s+PUBLIC_URL uses https/)
  assert.ok(existsSync(file))
})
