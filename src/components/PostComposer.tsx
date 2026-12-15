/* Write one post and put it on Fanvue now, or give it a time and Fanvue
   publishes it then. Shown only after the creator allowed posting in Settings.
   Each post needs its own press and a second "Yes". Nothing posts by itself. */

import { useState } from 'react'
import { CalendarClock, Send } from 'lucide-react'
import { useFanvueAuth } from '../auth'
import { apiPost } from '../live'
import { Btn, Field, Panel } from './ui'

const AUDIENCES = [
  ['subscribers', 'Subscribers'],
  ['followers-and-subscribers', 'Followers and subscribers'],
  ['followers-only', 'Followers only'],
] as const

export function PostComposer() {
  const { state: auth, reload } = useFanvueAuth()
  const [text, setText] = useState('')
  const [audience, setAudience] = useState<string>('subscribers')
  const [when, setWhen] = useState('')
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!auth?.connected) return null
  if (!auth.canPost) {
    return (
      <Panel title="Post to Fanvue" hint="Switched off">
        <p className="hint">
          Posting and scheduling are off. Allow them in Settings, on the Fanvue connection, and approve it at Fanvue.
          Each post still needs your press.
        </p>
      </Panel>
    )
  }

  const scheduled = Boolean(when)
  const go = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      await apiPost('/api/posts/create', {
        text,
        audience,
        publishAt: when ? new Date(when).toISOString() : undefined,
        confirm: true,
      })
      setDone(scheduled ? 'Scheduled. Fanvue publishes it at the time you chose.' : 'Posted.')
      setText('')
      setWhen('')
      void reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      setSure(false)
    }
  }

  return (
    <Panel title="Post to Fanvue" hint="Text posts. Add media and prices on Fanvue, or from the vault later.">
      <div className="stack stack--sm">
        <Field label="Caption">
          <textarea className="textarea" rows={4} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="row row--wrap" style={{ gap: 12 }}>
          <Field label="Who can see it">
            <select className="input" value={audience} onChange={(e) => setAudience(e.target.value)}>
              {AUDIENCES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </Field>
          <Field label="Publish at" hint="Leave empty to post now. Up to a year ahead.">
            <input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
        </div>
        <div className="row row--wrap" style={{ gap: 8 }}>
          {sure ? (
            <>
              <Btn variant="primary" icon={<Send size={13} />} onClick={go} disabled={busy}>
                {busy ? 'Sending…' : scheduled ? 'Yes, schedule it' : 'Yes, post it now'}
              </Btn>
              <Btn variant="line" onClick={() => setSure(false)} disabled={busy}>Not yet</Btn>
            </>
          ) : (
            <Btn variant="primary" icon={scheduled ? <CalendarClock size={13} /> : <Send size={13} />} onClick={() => setSure(true)} disabled={!text.trim()}>
              {scheduled ? 'Schedule' : 'Post'}
            </Btn>
          )}
        </div>
        {done ? <p className="hint" style={{ color: 'var(--jade)' }}>{done}</p> : null}
        {error ? <p className="hint" style={{ color: 'var(--rouge)' }}>{error}</p> : null}
      </div>
    </Panel>
  )
}
