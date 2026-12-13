/* One banner for a live Fanvue call: it says what is happening, why a call
   stopped, and what the person can do about it. */

import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Btn } from './ui'
import { go } from '../nav'
import type { ApiError } from '../live'

export function ApiNotice({
  loading,
  error,
  reload,
  what,
}: {
  loading?: boolean
  error?: ApiError | null
  reload?: () => void
  what: string
}) {
  if (loading) {
    return (
      <div className="alert" role="status">
        <RefreshCw size={15} />
        <div>Loading {what} from Fanvue…</div>
      </div>
    )
  }

  if (!error) return null

  const settings = () => (
    <Btn size="sm" variant="line" onClick={() => go('settings')}>
      Open Settings
    </Btn>
  )

  let body: React.ReactNode
  if (error.code === 'not_connected') {
    body = (
      <>
        <b>Fanvue is not connected.</b> {error.message}
      </>
    )
  } else if (error.code === 'missing_scope') {
    body = (
      <>
        <b>A scope is missing.</b> {error.message}
        {error.scope ? (
          <>
            {' '}
            Add <code className="mono">{error.scope}</code> on the app, then connect again.
          </>
        ) : null}
      </>
    )
  } else if (error.code === 'age_verification_required') {
    body = (
      <>
        <b>Fanvue wants age verification.</b> {error.message}{' '}
        {error.url ? (
          <a href={error.url} target="_blank" rel="noreferrer">
            Verify on Fanvue
          </a>
        ) : null}
      </>
    )
  } else {
    body = (
      <>
        <b>{error.status >= 500 || error.status === 0 ? 'Fanvue did not answer.' : 'Fanvue refused this call.'}</b>{' '}
        {error.message}
      </>
    )
  }

  return (
    <div className="alert alert--rouge" role="alert">
      <AlertTriangle size={15} />
      <div style={{ flex: 1 }}>{body}</div>
      {error.code === 'not_connected' || error.code === 'missing_scope' ? settings() : null}
      {reload && error.code !== 'not_connected' ? (
        <Btn size="sm" variant="line" onClick={reload}>
          Try again
        </Btn>
      ) : null}
    </div>
  )
}
