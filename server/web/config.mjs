/* Settings of the web edition, all from the environment. The one that must
   change when the domain is decided is PUBLIC_URL. */

import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

function loadDotEnv() {
  try {
    for (const line of readFileSync(join(ROOT, '.env.web'), 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (!m) continue
      let v = m[2]
      if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1)
      else v = v.replace(/\s+#.*$/, '')
      if (!(m[1] in process.env)) process.env[m[1]] = v
    }
  } catch {
    /* no .env.web file: the environment is used as it is */
  }
}
loadDotEnv()

const env = (name, fallback = '') => (process.env[name] ?? fallback).trim()
const flag = (name, fallback) => {
  const v = env(name, fallback ? '1' : '0').toLowerCase()
  return v === '1' || v === 'true' || v === 'yes'
}

export function loadConfig() {
  const publicUrl = env('PUBLIC_URL', 'http://127.0.0.1:8080').replace(/\/+$/, '')
  const url = new URL(publicUrl)
  const dataDir = resolve(env('DATA_DIR', join(ROOT, 'data-web')))
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })

  /* The master key. Given in SECRET_KEY, or made once and kept in the data
     folder so a first run works. Losing it loses the saved tokens: creators
     would sign in with Fanvue again. */
  let secret = env('SECRET_KEY')
  if (secret && secret.length < 32) {
    throw new Error('SECRET_KEY must be at least 32 characters. Make one with: openssl rand -hex 32')
  }
  if (!secret) {
    const file = join(dataDir, '.secret-key')
    if (existsSync(file)) secret = readFileSync(file, 'utf8').trim()
    else {
      secret = randomBytes(32).toString('hex')
      writeFileSync(file, secret, { mode: 0o600 })
      console.log(`SECRET_KEY was not set. A key was made and saved in ${file}. Back it up.`)
    }
  }

  let tiers = {}
  try {
    tiers = env('PLAN_TIERS') ? JSON.parse(env('PLAN_TIERS')) : {}
  } catch {
    throw new Error('PLAN_TIERS is not valid JSON.')
  }

  return {
    publicUrl,
    host: url.host,
    secure: url.protocol === 'https:',
    port: Number(env('PORT', '8080')) || 8080,
    bind: env('BIND', '0.0.0.0'),
    dataDir,
    secret,
    trustProxy: flag('TRUST_PROXY', false),
    signupsOpen: flag('SIGNUPS_OPEN', true),
    linkPages: flag('LINK_PAGES', true),
    maxUsers: Number(env('MAX_USERS', '0')) || 0,
    idleMinutes: Number(env('IDLE_MINUTES', '45')) || 45,
    maxChildren: Number(env('MAX_CHILDREN', '50')) || 50,
    clientId: env('FANVUE_CLIENT_ID'),
    clientSecret: env('FANVUE_CLIENT_SECRET'),
    appUrl: env('FANVUE_APP_URL', 'https://www.fanvue.com/apps'),
    appUuid: env('FANVUE_APP_UUID'),
    webhookSecret: env('FANVUE_WEBHOOK_SECRET'),
    billingRequired: flag('BILLING_REQUIRED', false),
    tiers,
    freeDraftsPerDay: Number(env('FREE_DRAFTS_PER_DAY', '0')) || 0,
    company: env('COMPANY_NAME', 'Your Company Name'),
    productName: env('PRODUCT_NAME', 'Backstage'),
    supportEmail: env('SUPPORT_EMAIL', 'support@example.com'),
    securityEmail: env('SECURITY_EMAIL', env('SUPPORT_EMAIL', 'security@example.com')),
    legalDir: resolve(env('LEGAL_DIR', join(ROOT, 'legal'))),
    effectiveDate: env('LEGAL_EFFECTIVE_DATE', new Date().toISOString().slice(0, 10)),
    fanvueApiBase: env('FANVUE_API_BASE'),
    fanvueAuthBase: env('FANVUE_AUTH_BASE'),
    /* Reading by default. Writing is a per-creator opt-in made with ?write=1 on /api/auth/start. */
    scopes: env('FANVUE_SCOPES', 'read:self read:creator read:chat read:fan read:media read:post read:insights read:tracking_links'),
  }
}
