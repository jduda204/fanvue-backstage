import { useEffect, useState } from 'react'
import { KV, Panel } from './ui'

type Me = { username: string; handle: string | null; plan: string; billing: boolean; account: string }

/* Only the web edition answers /web/me. On the desktop app this renders
   nothing. */
export function useWebMe() {
  const [me, setMe] = useState<Me | null>(null)
  useEffect(() => {
    let live = true
    fetch('/web/me', { headers: { accept: 'application/json' } })
      .then((res) => (res.ok && res.headers.get('content-type')?.includes('json') ? res.json() : null))
      .then((body) => {
        if (live && body?.username) setMe(body as Me)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  return me
}

export function WebAccount() {
  const me = useWebMe()
  if (!me) return null
  return (
    <Panel title="Your login" hint="You sign in to this site with a username and password.">
      <KV k="Username" v={me.username} />
      <KV k="Fanvue account" v={me.handle ? `@${me.handle}` : '—'} />
      <KV k="Plan" v={me.plan} />
      <div className="row" style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <a className="btn btn--line" href={me.account}>
          Password, data export and delete
        </a>
        <form method="post" action="/web/logout">
          <button className="btn btn--line" type="submit">
            Sign out
          </button>
        </form>
      </div>
    </Panel>
  )
}
