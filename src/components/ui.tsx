import { useEffect, type ReactNode, useState } from 'react'
import { Check, Lock, X } from 'lucide-react'

/* ------------------------------------------------------------------
   Shared building blocks. Views use only these + styles.css classes.
   ------------------------------------------------------------------ */

export function PageHead({
  title,
  lede,
  actions,
  aside,
}: {
  title: ReactNode
  lede?: ReactNode
  actions?: ReactNode
  aside?: ReactNode
}) {
  return (
    <header className="page__head">
      <div>
        <h1 className="page-title">{title}</h1>
        {lede ? <p className="lede">{lede}</p> : null}
        {aside}
      </div>
      {actions ? <div className="page__actions">{actions}</div> : null}
    </header>
  )
}

export function Panel({
  title,
  hint,
  actions,
  children,
  foot,
  flush,
  range,
}: {
  title?: ReactNode
  hint?: ReactNode
  actions?: ReactNode
  children: ReactNode
  foot?: ReactNode
  flush?: boolean
  range?: string
}) {
  return (
    <section className="panel" aria-label={range}>
      {(title || actions) && (
        <div className="panel__head">
          <div>
            {title ? <h2 className="panel__title">{title}</h2> : null}
            {hint ? <p className="panel__hint">{hint}</p> : null}
          </div>
          {actions ? <div className="panel__actions">{actions}</div> : null}
        </div>
      )}
      <div className={flush ? 'panel__body panel__body--flush' : 'panel__body'}>{children}</div>
      {foot ? <div className="panel__foot">{foot}</div> : null}
    </section>
  )
}

type Tone = 'live' | 'gilt' | 'jade' | 'quiet' | 'solid' | 'none'

export function Badge({ tone = 'none', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge${tone !== 'none' ? ` badge--${tone}` : ''}`}>{children}</span>
}

export function Stat({
  label,
  value,
  note,
  small,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
  small?: boolean
}) {
  return (
    <div className="stat">
      <span className="stat__label">{label}</span>
      <span className={`stat__value${small ? ' stat__value--sm' : ''}`}>{value}</span>
      {note ? <span className="stat__note">{note}</span> : null}
    </div>
  )
}

export function Btn({
  children,
  variant,
  size,
  icon,
  ...rest
}: {
  children?: ReactNode
  variant?: 'primary' | 'line' | 'ghost' | 'danger'
  size?: 'sm'
  icon?: ReactNode
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls = [
    'btn',
    variant && variant !== 'danger' ? `btn--${variant}` : '',
    variant === 'danger' ? 'btn--ghost btn--danger' : '',
    size === 'sm' ? 'btn--sm' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button className={cls} {...rest}>
      {icon}
      {children}
    </button>
  )
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label?: ReactNode
  disabled?: boolean
}) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="switch__track" />
      {label ? <span>{label}</span> : null}
    </label>
  )
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; count?: number }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="tabs" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          className={`tab${value === o.value ? ' is-active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined ? ` ${o.count}` : ''}
        </button>
      ))}
    </div>
  )
}

export function Pills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="row row--wrap" role="group">
      {options.map((o) => (
        <button
          key={o.value}
          className={`pill${value === o.value ? ' is-active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Seg<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button
          key={o.value}
          className={value === o.value ? 'is-active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
  htmlFor?: string
}) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  )
}

/* A number box that saves when you leave it or press Enter. Saving on every
   key would turn an empty box into the minimum while you are still typing. */
export function NumberInput({
  value,
  min,
  step = 1,
  onCommit,
  label,
  width,
}: {
  value: number
  min: number
  step?: number
  onCommit: (value: number) => void
  label: string
  width?: number
}) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    setDraft(null)
    const typed = Number(draft)
    if (!draft.trim() || !Number.isFinite(typed)) return
    const next = Math.max(min, Math.round(typed))
    if (next !== value) onCommit(next)
  }

  return (
    <input
      className="input input--sm"
      type="number"
      min={min}
      step={step}
      style={width ? { width } : undefined}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
      }}
      aria-label={label}
    />
  )
}

export function Meter({ value, tone }: { value: number; tone?: 'gilt' | 'jade' }) {
  return (
    <div className="meter">
      <div
        className={`meter__fill${tone ? ` meter__fill--${tone}` : ''}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export function Bars({
  data,
  labels,
  accentLast,
  height,
  format = (n: number) => String(n),
}: {
  data: number[]
  labels?: string[]
  accentLast?: boolean
  height?: number
  format?: (n: number) => string
}) {
  const max = Math.max(...data, 1)
  return (
    <div>
      <div className="bars" style={height ? { height } : undefined}>
        {data.map((v, i) => (
          <div className="bars__col" key={i} title={format(v)}>
            <div
              className={`bars__fill${accentLast && i === data.length - 1 ? ' bars__fill--accent' : ''}`}
              style={{ height: `${(v / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
      {labels ? (
        <div className="bars__axis">
          {labels.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function Line({
  data,
  height = 68,
  accent,
}: {
  data: number[]
  height?: number
  accent?: string
}) {
  const max = Math.max(...data)
  const min = Math.min(...data)
  const span = max - min || 1
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * 100
    const y = 100 - ((v - min) / span) * 88 - 6
    return [x, y] as const
  })
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  const area = `${line} L100,100 L0,100 Z`
  const id = `lg-${data.length}-${Math.round(max)}`
  return (
    <svg
      className="chart"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{ height }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent ?? 'var(--rouge)'} stopOpacity="0.26" />
          <stop offset="100%" stopColor={accent ?? 'var(--rouge)'} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke={accent ?? 'var(--rouge)'}
        strokeWidth="1.4"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function Avatar({ name, size }: { name: string; size?: 'sm' | 'lg' }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return (
    <span
      className={`avatar${size ? ` avatar--${size}` : ''}`}
      style={{ background: `linear-gradient(140deg, hsl(${h} 38% 42%), hsl(${(h + 40) % 360} 32% 26%))` }}
      aria-hidden="true"
    >
      {initials}
    </span>
  )
}

export function KV({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="kv">
      <span className="kv__k">{k}</span>
      <span className="kv__v">{v}</span>
    </div>
  )
}

export function Empty({ title, body }: { title: string; body?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {body}
    </div>
  )
}

export function CheckRow({
  state,
  title,
  body,
  action,
}: {
  state: 'done' | 'warn' | 'todo'
  title: string
  body?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className={`check${state === 'done' ? ' check--done' : state === 'warn' ? ' check--warn' : ''}`}>
      <span className="check__mark">
        {state === 'done' ? <Check size={11} strokeWidth={3} /> : state === 'warn' ? <Lock size={10} /> : null}
      </span>
      <div className="check__body">
        <div className="row row--between">
          <span className="section-title" style={{ fontSize: 13.5 }}>
            {title}
          </span>
          {action}
        </div>
        {body ? <p>{body}</p> : null}
      </div>
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  hint,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  hint?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal__head">
          <div>
            <h2 className="section-title" style={{ fontSize: 17 }}>
              {title}
            </h2>
            {hint ? <p className="panel__hint">{hint}</p> : null}
          </div>
          <button className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Close" style={{ marginLeft: 'auto' }}>
            <X size={15} />
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__foot">{footer}</div> : null}
      </div>
    </>
  )
}

export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="drawer__head">
          <h2 className="section-title" style={{ fontSize: 16 }}>
            {title}
          </h2>
          <button className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Close" style={{ marginLeft: 'auto' }}>
            <X size={15} />
          </button>
        </div>
        <div className="drawer__body">{children}</div>
        {footer ? <div className="drawer__foot">{footer}</div> : null}
      </aside>
    </>
  )
}
