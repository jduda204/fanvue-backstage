/* One waiting draft: read it, change it, copy it, or drop it. */

import { useState } from 'react'
import { Check, Copy, Send, Trash2 } from 'lucide-react'
import { Badge, Btn } from './ui'
import { editDraft, removeDraft, type Draft } from '../drafts'
import { apiPost, timeAgo } from '../live'
import { useFanvueAuth } from '../auth'

export function DraftCard({ draft, showFan = false }: { draft: Draft; showFan?: boolean }) {
  const [copyFailed, setCopyFailed] = useState(false)
  const { state: auth, reload } = useFanvueAuth()
  const [sure, setSure] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  /* Two presses: Send, then "Yes, send". One message, only when pressed. */
  const send = async () => {
    setSending(true)
    setSendError(null)
    try {
      await apiPost(`/api/chats/${encodeURIComponent(draft.chatUuid)}/send`, { text: draft.text.trim(), confirm: true })
      removeDraft(draft.id)
      void reload()
    } catch (error) {
      setSendError(error instanceof Error ? error.message : String(error))
      setSure(false)
    } finally {
      setSending(false)
    }
  }

  const approve = async () => {
    try {
      await navigator.clipboard.writeText(draft.text.trim())
      removeDraft(draft.id)
    } catch {
      setCopyFailed(true)
    }
  }

  return (
    <div className="stack stack--sm" style={{ padding: '10px 0', borderBottom: '1px solid var(--line-soft)' }}>
      <div className="row row--between" style={{ gap: 8 }}>
        <span className="section-title" style={{ fontSize: 13 }}>
          {showFan ? `${draft.fanName} · @${draft.fanHandle}` : draft.hold ? 'Held for you' : 'Draft'}
        </span>
        <span className="meta" style={{ fontSize: 11.5 }}>
          {draft.model} · {timeAgo(draft.at)}
        </span>
      </div>
      {showFan && draft.replyingTo ? <p className="hint">Fan wrote: {draft.replyingTo}</p> : null}
      {draft.hold ? (
        <>
          <div>
            <Badge tone="gilt">Answer this one yourself</Badge>
          </div>
          <p className="hint">{draft.hold}</p>
        </>
      ) : (
        <textarea
          className="textarea"
          rows={3}
          value={draft.text}
          onChange={(e) => editDraft(draft.id, e.target.value)}
          aria-label={`Draft for ${draft.fanName}`}
        />
      )}
      <div className="row row--wrap" style={{ gap: 8 }}>
        {!draft.hold && auth?.canSend ? (
          sure ? (
            <>
              <Btn size="sm" variant="primary" icon={<Send size={12} />} onClick={send} disabled={sending}>
                {sending ? 'Sending…' : `Yes, send to ${draft.fanName}`}
              </Btn>
              <Btn size="sm" variant="line" onClick={() => setSure(false)} disabled={sending}>
                Not yet
              </Btn>
            </>
          ) : (
            <Btn size="sm" variant="primary" icon={<Send size={12} />} onClick={() => setSure(true)} disabled={!draft.text.trim()}>
              Send to fan
            </Btn>
          )
        ) : null}
        {draft.hold ? null : (
          <Btn size="sm" variant={auth?.canSend ? 'line' : 'primary'} icon={<Copy size={12} />} onClick={approve} disabled={!draft.text.trim()}>
            Approve and copy
          </Btn>
        )}
        <Btn
          size="sm"
          variant="line"
          icon={draft.hold ? <Check size={12} /> : <Trash2 size={12} />}
          onClick={() => removeDraft(draft.id)}
        >
          {draft.hold ? 'Done' : 'Skip'}
        </Btn>
      </div>
      {sendError ? <p className="hint" style={{ color: 'var(--rouge)' }}>{sendError}</p> : null}
      {copyFailed ? <p className="hint">The browser did not allow the copy. Select the text and copy it.</p> : null}
    </div>
  )
}
