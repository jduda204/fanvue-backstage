#!/usr/bin/env node
/* Operator tools for the web edition. Run on the server, next to the data.

     node scripts/admin.mjs check              go-live checklist for the current settings
     node scripts/admin.mjs users              creators, status and plan (no secrets)
     node scripts/admin.mjs backup [file.tgz]  archive of the whole data folder
     node scripts/admin.mjs restore file.tgz   restore into an EMPTY data folder (stop the site first)

   In Docker:  docker compose exec backstage node scripts/admin.mjs check
   A backup holds sealed data and, if SECRET_KEY was not set, the generated key
   file. Keep it as private as the server itself. */

import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, mkdirSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { loadConfig } from '../server/web/config.mjs'

const [command, arg] = process.argv.slice(2)

function config() {
  try {
    return loadConfig()
  } catch (error) {
    console.error(`Settings problem: ${error.message}`)
    process.exit(2)
  }
}

function book(dir) {
  const file = join(dir, 'accounts.json')
  if (!existsSync(file)) return { users: {}, sessions: {}, slugs: {} }
  return JSON.parse(readFileSync(file, 'utf8'))
}

if (command === 'check') {
  const c = config()
  const rows = []
  const add = (ok, what, fix = '') => rows.push([ok ? 'OK  ' : 'TODO', what, ok ? '' : fix])
  add(c.publicUrl.startsWith('https://'), 'PUBLIC_URL uses https', 'Put the site behind HTTPS and set PUBLIC_URL to the https address (Fanvue requires it).')
  add(!/example\.com|127\.0\.0\.1|localhost/.test(c.publicUrl), 'PUBLIC_URL is your real domain', 'Set PUBLIC_URL.')
  add(Boolean(process.env.SECRET_KEY) && process.env.SECRET_KEY.length >= 32, 'SECRET_KEY is set (32+ characters)', 'Set SECRET_KEY in .env.web so a lost data folder cannot lose the key, and back it up apart from the data.')
  add(Boolean(c.clientId && c.clientSecret), 'Fanvue client id and secret are set', 'Create the app at fanvue.com/dev (type External) and fill FANVUE_CLIENT_ID and FANVUE_CLIENT_SECRET.')
  add(c.trustProxy === (c.secure), 'TRUST_PROXY matches your setup', 'Behind Caddy or another proxy set TRUST_PROXY=1 so rate limits see real addresses.')
  add(c.billingRequired && Boolean(c.appUuid), 'Plans are checked (BILLING_REQUIRED=1 and FANVUE_APP_UUID)', 'Set both once the app and its plans exist in the Fanvue Developer Area.')
  add(Boolean(c.webhookSecret), 'Webhook secret is set', 'Add FANVUE_WEBHOOK_SECRET and point the app webhook at /webhooks/fanvue.')
  add(!/example\.com/.test(c.supportEmail) && !/example\.com/.test(c.securityEmail), 'Support and security emails are real', 'Set SUPPORT_EMAIL and SECURITY_EMAIL.')
  add(c.company !== 'Your Company Name', 'COMPANY_NAME is set', 'Set COMPANY_NAME; the privacy policy and terms use it.')
  add(existsSync(join(c.legalDir, 'privacy.md')), 'Legal pages are present', 'Restore the legal folder.')
  for (const [flag, what, fix] of rows) console.log(`${flag}  ${what}${fix ? `\n      -> ${fix}` : ''}`)
  const todo = rows.filter((r) => r[0] === 'TODO').length
  console.log(todo ? `\n${todo} item(s) to do before going live.` : '\nAll checks pass. Also test a full sign-up with a real Fanvue account.')
  process.exit(todo ? 1 : 0)
} else if (command === 'users') {
  const c = config()
  const b = book(c.dataDir)
  const users = Object.values(b.users)
  console.log(`${users.length} account(s) in ${c.dataDir}`)
  for (const u of users.sort((x, y) => x.createdAt - y.createdAt)) {
    const live = Object.values(b.sessions).filter((s) => s.userId === u.id && s.expires > Date.now()).length
    console.log(
      [u.username ?? '(pending)', u.status, u.plan ?? '-', `since ${new Date(u.createdAt).toISOString().slice(0, 10)}`, `${live} session(s)`].join('  '),
    )
  }
} else if (command === 'backup') {
  const c = config()
  const out = resolve(arg || `backstage-backup-${new Date().toISOString().slice(0, 10)}.tgz`)
  const run = spawnSync('tar', ['-czf', out, '-C', c.dataDir, '.'], { stdio: 'inherit' })
  if (run.status !== 0) process.exit(1)
  console.log(`Wrote ${out}. It holds creators' sealed data; keep it private.`)
} else if (command === 'restore') {
  const c = config()
  if (!arg || !existsSync(arg)) {
    console.error('Usage: node scripts/admin.mjs restore backup.tgz')
    process.exit(2)
  }
  mkdirSync(c.dataDir, { recursive: true })
  const stray = readdirSync(c.dataDir).filter((n) => n !== 'lost+found')
  if (stray.length) {
    console.error(`${c.dataDir} is not empty (${stray.slice(0, 3).join(', ')}…). Stop the site and empty it first; restore never overwrites.`)
    process.exit(1)
  }
  const run = spawnSync('tar', ['-xzf', resolve(arg), '-C', c.dataDir], { stdio: 'inherit' })
  if (run.status !== 0) process.exit(1)
  console.log(`Restored ${basename(arg)} into ${c.dataDir}. Start the site and sign in.`)
} else {
  console.log('Commands: check | users | backup [file] | restore file')
  process.exit(command ? 2 : 0)
}
