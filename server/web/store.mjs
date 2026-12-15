/* The account book: users, login sessions, link-page addresses. One JSON
   file, written whole and swapped in, in a single process. Fine for hundreds
   of creators; the format is plain so a database can replace it later. */

import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const sha = (text) => createHash('sha256').update(text).digest('hex')
export const newId = () => randomBytes(8).toString('hex')

export function openStore(dataDir) {
  const file = join(dataDir, 'accounts.json')
  let book = { users: {}, sessions: {}, slugs: {}, seen: [] }
  if (existsSync(file)) {
    try {
      book = { ...book, ...JSON.parse(readFileSync(file, 'utf8')) }
    } catch (error) {
      throw new Error(`accounts.json cannot be read (${error.message}). It was not changed.`)
    }
  }

  function save() {
    const temp = `${file}.tmp`
    writeFileSync(temp, JSON.stringify(book), { mode: 0o600 })
    renameSync(temp, file)
  }

  return {
    book,
    save,
    userByName: (name) => Object.values(book.users).find((u) => u.username === name && u.status === 'active'),
    userByFanvue: (uuid) => Object.values(book.users).find((u) => u.fanvueUuid === uuid && u.status === 'active'),
    count: (status) => Object.values(book.users).filter((u) => u.status === status).length,

    createUser() {
      const user = { id: newId(), status: 'pending', createdAt: Date.now() }
      book.users[user.id] = user
      save()
      return user
    },

    removeUser(id) {
      delete book.users[id]
      for (const [hash, s] of Object.entries(book.sessions)) if (s.userId === id) delete book.sessions[hash]
      for (const [slug, owner] of Object.entries(book.slugs)) if (owner === id) delete book.slugs[slug]
      save()
    },

    /* Returns the cookie value; only its hash is kept. */
    createSession(userId, days = 30) {
      const token = randomBytes(32).toString('base64url')
      book.sessions[sha(token)] = { userId, createdAt: Date.now(), expires: Date.now() + days * 86_400_000 }
      save()
      return token
    },

    sessionUser(token) {
      if (!token) return null
      const hash = sha(token)
      const s = book.sessions[hash]
      if (!s) return null
      if (s.expires < Date.now()) {
        delete book.sessions[hash]
        save()
        return null
      }
      return book.users[s.userId] ?? null
    },

    dropSession(token) {
      if (token && book.sessions[sha(token)]) {
        delete book.sessions[sha(token)]
        save()
      }
    },

    dropSessionsOf(userId, keepToken = null) {
      const keep = keepToken ? sha(keepToken) : null
      for (const [hash, s] of Object.entries(book.sessions)) if (s.userId === userId && hash !== keep) delete book.sessions[hash]
      save()
    },

    claimSlug(slug, userId) {
      const owner = book.slugs[slug]
      if (owner && owner !== userId) return false
      for (const [s, o] of Object.entries(book.slugs)) if (o === userId) delete book.slugs[s]
      if (slug) book.slugs[slug] = userId
      save()
      return true
    },

    seenEvent(id) {
      if (book.seen.includes(id)) return true
      book.seen.push(id)
      if (book.seen.length > 500) book.seen.shift()
      save()
      return false
    },

    sweep() {
      let changed = false
      for (const [hash, s] of Object.entries(book.sessions)) {
        if (s.expires < Date.now()) {
          delete book.sessions[hash]
          changed = true
        }
      }
      if (changed) save()
    },
  }
}
