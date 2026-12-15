/* Encrypts a small JSON file at rest (AES-256-GCM). Used in web mode for the
   Fanvue tokens and the AI key. The key comes from the environment of this
   process: a hex string of 64 characters, different for every creator. */

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const keyOf = (hex) => {
  if (!/^[0-9a-f]{64}$/i.test(hex || '')) throw new Error('The sealing key must be 64 hex characters.')
  return Buffer.from(hex, 'hex')
}

export function seal(value, hex) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyOf(hex), iv)
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return JSON.stringify({ enc: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') })
}

export function isSealed(parsed) {
  return Boolean(parsed && parsed.enc === 1 && parsed.iv && parsed.tag && parsed.data)
}

export function unseal(parsed, hex) {
  const decipher = createDecipheriv('aes-256-gcm', keyOf(hex), Buffer.from(parsed.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'))
  const text = Buffer.concat([decipher.update(Buffer.from(parsed.data, 'base64')), decipher.final()]).toString('utf8')
  return JSON.parse(text)
}
