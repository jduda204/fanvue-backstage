/* The one AI connection: any provider or local model that speaks the
   OpenAI chat format. The key goes to the local server and stays there. */

import { useFanvueAuth } from '../auth'
import { useEffect, useState } from 'react'
import { Badge, Btn, Field, Panel } from './ui'
import { apiGet, apiPost } from '../live'

type Config = { baseUrl: string; model: string; hasKey: boolean }

const PRESETS = [
  ['OpenAI', 'https://api.openai.com/v1'],
  ['Anthropic', 'https://api.anthropic.com/v1'],
  ['Google', 'https://generativelanguage.googleapis.com/v1beta/openai'],
  ['xAI', 'https://api.x.ai/v1'],
  ['DeepSeek', 'https://api.deepseek.com/v1'],
  ['OpenRouter', 'https://openrouter.ai/api/v1'],
  ['Mistral', 'https://api.mistral.ai/v1'],
  ['Groq', 'https://api.groq.com/openai/v1'],
  ['Together', 'https://api.together.xyz/v1'],
  ['Fireworks', 'https://api.fireworks.ai/inference/v1'],
  ['Ollama', 'http://127.0.0.1:11434/v1'],
  ['LM Studio', 'http://127.0.0.1:1234/v1'],
] as const

/* Inside a container, 127.0.0.1 is the container itself. The host's models are here. */
const DOCKER_HOST_ADDRESS: Record<string, string> = {
  Ollama: 'http://host.docker.internal:11434/v1',
  'LM Studio': 'http://host.docker.internal:1234/v1',
}

const words = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function AiConnection() {
  const { state: authState } = useFanvueAuth()
  /* Ollama and LM Studio run on a computer or network. The desktop app reaches them; a web
     install reaches them only when its owner allowed private addresses. */
  const localOk = authState ? authState.localAi !== false : true
  const presets = localOk ? PRESETS : PRESETS.filter(([, address]) => address.startsWith('https:'))
  const [saved, setSaved] = useState<Config | null>(null)
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const show = (config: Config) => {
    setSaved(config)
    setBaseUrl(config.baseUrl)
    setModel(config.model)
  }

  useEffect(() => {
    apiGet<Config>('/api/ai/config').then(show).catch((error) => setNote(words(error)))
  }, [])

  const save = async (extra: { clearKey?: boolean } = {}) => {
    const config = await apiPost<Config>('/api/ai/config', { baseUrl, model, apiKey, ...extra })
    show(config)
    setApiKey('')
    return config
  }

  /* Every button saves first, so it acts on what the boxes show. */
  const run = async (action: () => Promise<string>) => {
    setBusy(true)
    setNote('')
    try {
      setNote(await action())
    } catch (error) {
      setNote(words(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title="AI connection"
      hint="One provider or local model writes your drafts. Nothing it writes is sent to a fan."
      actions={
        <Badge tone={saved?.baseUrl && saved.model ? 'jade' : 'quiet'}>
          {saved?.baseUrl && saved.model ? 'Set up' : 'Not set up'}
        </Badge>
      }
    >
      <div className="stack">
        <div className="row row--wrap" style={{ gap: 6 }}>
          {presets.map(([name, fallback]) => {
            const address = authState?.web && DOCKER_HOST_ADDRESS[name] ? DOCKER_HOST_ADDRESS[name] : fallback
            return (
              <Btn
                key={name}
                size="sm"
                variant={baseUrl === address ? 'primary' : 'line'}
                onClick={() => {
                  setBaseUrl(address)
                  setModels([])
                  if (address !== baseUrl) setModel('')
                }}
              >
                {name}
              </Btn>
            )
          })}
          <Btn
            size="sm"
            variant={baseUrl && !presets.some(([, a]) => a === baseUrl) && !Object.values(DOCKER_HOST_ADDRESS).includes(baseUrl) ? 'primary' : 'line'}
            onClick={() => {
              setBaseUrl('')
              setModels([])
              setModel('')
              document.getElementById('ai-base')?.focus()
            }}
          >
            Other, OpenAI-compatible
          </Btn>
        </div>
        {!localOk ? (
          <p className="hint">
            Ollama and LM Studio run on your own computer, which this site cannot reach. Use the desktop app, or
            put the model behind a public https address you control (a tunnel works), and choose Other. If you run
            this site yourself, set ALLOW_PRIVATE_AI=1 to reach models on your own network.
          </p>
        ) : null}
        <Field htmlFor="ai-base" label="Base address" hint="Any address that accepts the OpenAI chat format.">
          <input
            className="input"
            id="ai-base"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
            spellCheck={false}
          />
        </Field>
        <Field
          htmlFor="ai-key" label="API key"
          hint={
            saved?.hasKey
              ? 'A key is saved on this computer. Leave empty to keep it.'
              : 'Kept in a file on this computer, not in the browser. A local model usually needs none.'
          }
        >
          <input
            className="input"
            id="ai-key"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={saved?.hasKey ? 'Saved' : ''}
          />
        </Field>
        <Field htmlFor="ai-model" label="Model" hint="Type the name the provider uses, or list what it offers.">
          <input
            className="input"
            id="ai-model"
            list="ai-models"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            spellCheck={false}
          />
          <datalist id="ai-models">
            {models.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
        </Field>
        <div className="row row--wrap" style={{ gap: 8 }}>
          <Btn
            variant="primary"
            size="sm"
            disabled={busy || !baseUrl.trim()}
            onClick={() => run(async () => (await save(), 'Saved.'))}
          >
            Save
          </Btn>
          <Btn
            variant="line"
            size="sm"
            disabled={busy || !baseUrl.trim()}
            onClick={() =>
              run(async () => {
                await save()
                const { models: found } = await apiGet<{ models: string[] }>('/api/ai/models')
                setModels(found)
                return found.length
                  ? `${found.length} models. Click the Model box to pick one.`
                  : 'The address listed no models. Type the name yourself.'
              })
            }
          >
            List models
          </Btn>
          <Btn
            variant="line"
            size="sm"
            disabled={busy || !baseUrl.trim() || !model.trim()}
            onClick={() =>
              run(async () => {
                await save()
                const answer = await apiPost<{ reply: string }>('/api/ai/test')
                return `It works. The model answered: ${answer.reply}`
              })
            }
          >
            Test
          </Btn>
          {saved?.hasKey ? (
            <Btn
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => run(async () => (await save({ clearKey: true }), 'The key is removed.'))}
            >
              Remove key
            </Btn>
          ) : null}
        </div>
        <p className="hint" role="status">
          {busy ? 'Working…' : note}
        </p>
        <p className="hint">
          Drafting sends the last 30 messages of that chat, your persona and your rules to this address. With a
          local model they stay on your computer. Check that a provider's terms allow adult chat.
        </p>
      </div>
    </Panel>
  )
}
