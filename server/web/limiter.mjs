/* A small in-memory limiter: N tries per window per key, with a lock. */

export function limiter({ max, windowMs, lockMs = windowMs }) {
  const hits = new Map()
  const prune = () => {
    const now = Date.now()
    for (const [k, v] of hits) if (v.until < now && v.reset < now) hits.delete(k)
  }
  setInterval(prune, 60_000).unref()
  return {
    blocked(key) {
      const v = hits.get(key)
      return Boolean(v && v.until > Date.now())
    },
    fail(key) {
      const now = Date.now()
      let v = hits.get(key)
      if (!v || v.reset < now) v = { n: 0, reset: now + windowMs, until: 0 }
      v.n += 1
      if (v.n >= max) v.until = now + lockMs
      hits.set(key, v)
    },
    clear(key) {
      hits.delete(key)
    },
  }
}
