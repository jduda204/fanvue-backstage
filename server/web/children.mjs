/* One Backstage process per creator. Each has its own memory, its own data
   folder and its own key, so one creator's data is never in reach of another's
   code path. The gateway starts a process when its creator arrives and stops
   it after a quiet spell. */

import { spawn } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { join } from 'node:path'
import { ROOT } from './config.mjs'

const INDEX = join(ROOT, 'server', 'index.mjs')

export function createChildren(config) {
  const running = new Map() /* userId -> { proc, port, token, lastUsed, ready } */
  const starting = new Map()

  const userDir = (id) => join(config.dataDir, 'users', id)
  const sealKey = (id) => createHmac('sha256', config.secret).update(`seal:${id}`).digest('hex')

  const freePort = () =>
    new Promise((resolve, reject) => {
      const s = createServer()
      s.once('error', reject)
      s.listen(0, '127.0.0.1', () => {
        const { port } = s.address()
        s.close(() => resolve(port))
      })
    })

  async function waitReady(entry) {
    for (let i = 0; i < 100; i++) {
      if (entry.proc.exitCode !== null) throw new Error('The creator process stopped while starting.')
      const ok = await new Promise((resolve) => {
        const req = request({ host: '127.0.0.1', port: entry.port, path: '/api/auth/status', timeout: 800 }, (res) => {
          res.resume()
          resolve(res.statusCode === 200)
        })
        req.on('error', () => resolve(false))
        req.on('timeout', () => {
          req.destroy()
          resolve(false)
        })
        req.end()
      })
      if (ok) return
      await new Promise((r) => setTimeout(r, 100))
    }
    throw new Error('The creator process did not start in time.')
  }

  async function ensure(userId) {
    const existing = running.get(userId)
    if (existing && existing.proc.exitCode === null) {
      existing.lastUsed = Date.now()
      return existing
    }
    if (starting.has(userId)) return starting.get(userId)

    const job = (async () => {
      /* Make room: stop the quietest process when the cap is reached. */
      if (running.size >= config.maxChildren) {
        const quiet = [...running.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0]
        if (!quiet || Date.now() - quiet[1].lastUsed < 60_000) throw Object.assign(new Error('busy'), { code: 'busy' })
        await stop(quiet[0])
      }
      const dir = userDir(userId)
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      const port = await freePort()
      const token = randomBytes(24).toString('hex')
      const env = {
        PATH: process.env.PATH,
        NODE_ENV: process.env.NODE_ENV || 'production',
        API_PORT: String(port),
        APP_ORIGIN: config.publicUrl,
        FANVUE_REDIRECT_URI: `${config.publicUrl}/api/auth/callback`,
        FANVUE_CLIENT_ID: config.clientId,
        FANVUE_CLIENT_SECRET: config.clientSecret,
        BACKSTAGE_WEB: '1',
        BACKSTAGE_DATA_DIR: dir,
        BACKSTAGE_SEAL_KEY: sealKey(userId),
        BACKSTAGE_INTERNAL_TOKEN: token,
      }
      if (config.scopes) env.FANVUE_SCOPES = config.scopes
      if (process.env.ALLOW_PRIVATE_AI === '1') env.BACKSTAGE_ALLOW_PRIVATE_AI = '1'
      if (config.fanvueApiBase) env.FANVUE_API_BASE = config.fanvueApiBase
      if (config.fanvueAuthBase) env.FANVUE_AUTH_BASE = config.fanvueAuthBase
      if (process.env.NODE_EXTRA_CA_CERTS) env.NODE_EXTRA_CA_CERTS = process.env.NODE_EXTRA_CA_CERTS

      const proc = spawn(process.execPath, [INDEX], { env, stdio: ['ignore', 'pipe', 'pipe'], cwd: ROOT })
      const entry = { proc, port, token, lastUsed: Date.now() }
      const tag = `[${userId.slice(0, 6)}]`
      const relay = (chunk) => {
        for (const line of String(chunk).split('\n')) if (line.trim()) console.log(tag, line)
      }
      proc.stdout.on('data', relay)
      proc.stderr.on('data', relay)
      proc.on('exit', () => {
        if (running.get(userId) === entry) running.delete(userId)
      })
      running.set(userId, entry)
      try {
        await waitReady(entry)
      } catch (error) {
        proc.kill()
        running.delete(userId)
        throw error
      }
      return entry
    })()
    starting.set(userId, job)
    try {
      return await job
    } finally {
      starting.delete(userId)
    }
  }

  function stop(userId) {
    const entry = running.get(userId)
    if (!entry || entry.proc.exitCode !== null) {
      running.delete(userId)
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => entry.proc.kill('SIGKILL'), 4000)
      entry.proc.once('exit', () => {
        clearTimeout(timer)
        resolve()
      })
      entry.proc.kill('SIGTERM')
    })
  }

  /* A JSON call to a creator's own process, from the gateway. */
  async function call(userId, path, { method = 'GET', body = null, internal = false } = {}) {
    const entry = await ensure(userId)
    const text = body ? JSON.stringify(body) : null
    return new Promise((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: entry.port,
          path,
          method,
          timeout: 40_000,
          headers: {
            accept: 'application/json',
            origin: `http://127.0.0.1:${entry.port}`,
            ...(text ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } : {}),
            ...(internal ? { 'x-internal-token': entry.token } : {}),
          },
        },
        (res) => {
          const chunks = []
          res.on('data', (c) => chunks.push(c))
          res.on('end', () => {
            let parsed = null
            try {
              parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            } catch {
              /* not JSON */
            }
            resolve({ status: res.statusCode, body: parsed })
          })
        },
      )
      req.on('error', reject)
      req.on('timeout', () => req.destroy(new Error('timeout')))
      if (text) req.write(text)
      req.end()
    })
  }

  /* Stop processes nobody has used for a while. */
  const reaper = setInterval(() => {
    const limit = config.idleMinutes * 60_000
    for (const [id, entry] of running) if (Date.now() - entry.lastUsed > limit) void stop(id)
  }, 60_000)
  reaper.unref()

  return {
    ensure,
    stop,
    call,
    userDir,
    sealKey,
    get: (id) => running.get(id),
    touch: (id) => {
      const e = running.get(id)
      if (e) e.lastUsed = Date.now()
    },
    size: () => running.size,
    async remove(id) {
      await stop(id)
      rmSync(userDir(id), { recursive: true, force: true })
    },
    stopAll: () => Promise.all([...running.keys()].map(stop)),
  }
}
