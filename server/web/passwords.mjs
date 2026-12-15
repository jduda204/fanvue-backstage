/* Passwords: scrypt with a random salt. Nothing here can show a password
   back, only check one. */

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const N = 32768
const R = 8
const P = 1
const LEN = 64

const derive = (password, salt) =>
  new Promise((resolve, reject) =>
    scrypt(password, salt, LEN, { N, r: R, p: P, maxmem: 128 * N * R * 2 }, (err, key) => (err ? reject(err) : resolve(key))),
  )

export async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await derive(password.normalize('NFKC'), salt)
  return `scrypt$${N}$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function checkPassword(password, stored) {
  const parts = String(stored || '').split('$')
  if (parts.length !== 4 || parts[0] !== 'scrypt' || Number(parts[1]) !== N) return false
  const key = await derive(String(password).normalize('NFKC'), Buffer.from(parts[2], 'base64'))
  const want = Buffer.from(parts[3], 'base64')
  return key.length === want.length && timingSafeEqual(key, want)
}

const COMMON = new Set([
  'password123', '1234567890', 'qwertyuiop', 'iloveyou123', 'letmein1234', 'welcome1234', 'password1234', 'admin12345',
])

export function passwordProblem(password, username = '') {
  if (typeof password !== 'string' || password.length < 10) return 'Use at least 10 characters.'
  if (password.length > 128) return 'Use 128 characters or fewer.'
  if (COMMON.has(password.toLowerCase())) return 'That password is too common. Pick another.'
  if (username && password.toLowerCase().includes(username.toLowerCase())) return 'Do not put the username in the password.'
  if (/^(.)\1+$/.test(password)) return 'Use more than one repeated character.'
  return null
}

const RESERVED = new Set(['admin', 'administrator', 'root', 'support', 'security', 'api', 'web', 'system', 'backstage', 'fanvue', 'null', 'undefined'])

export function usernameProblem(name) {
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(name)) {
    return 'Use 3 to 32 lowercase letters, numbers, dots, dashes or underscores, starting with a letter or number.'
  }
  if (RESERVED.has(name)) return 'That username is reserved.'
  return null
}
