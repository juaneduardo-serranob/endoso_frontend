import type { FormEvent } from 'react'
import { useMemo, useState } from 'react'
import './App.css'

type TokenFormState = {
  user: string
  scope: string
}

type TokenResponse =
  | {
      token?: string
      accessToken?: string
      access_token?: string
      [key: string]: unknown
    }
  | string

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1'

function extractToken(data: TokenResponse): string {
  if (typeof data === 'string') {
    return data
  }

  return (
    data.token ??
    data.accessToken ??
    (typeof data.access_token === 'string' ? data.access_token : '')
  )
}

function prettifyJson(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }

  if (typeof value === 'string') {
    return value
  }

  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

const initialPayload = {
  policyNumber: '0859834',
  producto: 'Rumbo',
  tipoEndoso: 'CambioFrecuencia',
  frecuencia: 'Semestral',
  moneda: 'USD',
  usuario: 'Juan Pérez',
  fechaSolicitud: '2025-08-27',
  fechaCliente: '2025-08-27',
  fechaEfectiva: '2025-08-27',
  idEnvio: '12345',
}

function App() {
  const [tokenForm, setTokenForm] = useState<TokenFormState>({
    user: 'test-user',
    scope: 'user',
  })
  const [tokenLoading, setTokenLoading] = useState(false)
  const [tokenError, setTokenError] = useState<string | null>(null)
  const [tokenResponse, setTokenResponse] = useState<TokenResponse | null>(
    null
  )
  const [token, setToken] = useState<string>('')

  const [requestBody, setRequestBody] = useState(
    JSON.stringify(initialPayload, null, 2)
  )
  const [payloadError, setPayloadError] = useState<string | null>(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [apiResponse, setApiResponse] = useState<unknown | null>(null)

  const tokenPreview = useMemo(
    () => extractToken(tokenResponse ?? ''),
    [tokenResponse]
  )
  const responsePreview = useMemo(() => {
    if (apiResponse === null || apiResponse === undefined) {
      return ''
    }

    if (typeof apiResponse === 'string') {
      return apiResponse
    }

    return prettifyJson(apiResponse)
  }, [apiResponse])

  const handleTokenChange = (
    field: keyof TokenFormState,
    value: string
  ) => {
    setTokenForm((prev) => ({ ...prev, [field]: value }))
  }

  const handleRequestBodyChange = (value: string) => {
    setRequestBody(value)
  }

  const requestToken = async () => {
    setTokenLoading(true)
    setTokenError(null)
    setTokenResponse(null)
    try {
      const scopeList = tokenForm.scope
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)

      const response = await fetch(`${API_BASE_URL}/auth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user: tokenForm.user,
          scope: scopeList,
        }),
      })

      if (!response.ok) {
        throw new Error(
          `Error al solicitar token: ${response.status} ${response.statusText}`
        )
      }

      const data = await response.json().catch(() => null)

      if (data === null) {
        throw new Error('La respuesta del servicio de token no es JSON válido.')
      }

      setTokenResponse(data)

      const extracted = extractToken(data)
      if (extracted) {
        setToken(extracted)
      }
    } catch (error) {
      if (error instanceof Error) {
        setTokenError(error.message)
      } else {
        setTokenError('Error inesperado al solicitar el token.')
      }
    } finally {
      setTokenLoading(false)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPayloadError(null)
    setApiError(null)
    setApiResponse(null)

    let parsedBody: unknown

    try {
      parsedBody = JSON.parse(requestBody)
    } catch (error) {
      setPayloadError('El cuerpo de la solicitud no es un JSON válido.')
      return
    }

    setIsSubmitting(true)

    try {
      const response = await fetch(`${API_BASE_URL}/endorse/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {}),
        },
        body: JSON.stringify(parsedBody),
      })

      const rawText = await response.text()
      let parsedResponse: unknown = rawText

      try {
        parsedResponse = JSON.parse(rawText)
      } catch {
        // Ignoramos el error, muestra texto crudo.
      }

      if (!response.ok) {
        const message =
          typeof parsedResponse === 'string'
            ? parsedResponse
            : 'El servicio respondió con un error.'
        throw new Error(message)
      }

      setApiResponse(parsedResponse)
    } catch (error) {
      if (error instanceof Error) {
        setApiError(error.message)
      } else {
        setApiError('Error inesperado al consumir el servicio de endosos.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Servicio Traductor de Endosos</h1>
          <p>
            Envía un JSON plano al backend y visualiza la respuesta estructurada que espera el core.
          </p>
        </div>
        <span className="badge">Frontend</span>
      </header>
      <main className="layout">
        <section className="panel">
          <h2>1. Solicita un token</h2>
          <p className="panel__description">
            Este paso es opcional si tu backend no requiere autenticación. El token obtenido se enviará automáticamente en el encabezado <code>Authorization</code>.
          </p>
          <div className="form-grid">
            <label className="field">
              <span>Usuario</span>
              <input
                type="text"
                value={tokenForm.user}
                onChange={(event) =>
                  handleTokenChange('user', event.target.value)
                }
                placeholder="test-user"
              />
            </label>
            <label className="field">
              <span>Scopes (separados por coma)</span>
              <input
                type="text"
                value={tokenForm.scope}
                onChange={(event) =>
                  handleTokenChange('scope', event.target.value)
                }
                placeholder="user"
              />
            </label>
          </div>
          <div className="panel__actions">
            <button
              type="button"
              onClick={requestToken}
              disabled={tokenLoading}
            >
              {tokenLoading ? 'Solicitando token...' : 'Obtener token'}
            </button>
            {token && (
              <span className="token-chip" title={token}>
                Token listo para usar
              </span>
            )}
          </div>
          {tokenError && <p className="feedback feedback--error">{tokenError}</p>}
          {tokenResponse && (
            <div className="json-preview">
              <div className="json-preview__header">
                <strong>Respuesta de autenticación</strong>
                {tokenPreview && (
                  <small>Token detectado: {tokenPreview.slice(0, 24)}…</small>
                )}
              </div>
              <pre>{prettifyJson(tokenResponse)}</pre>
            </div>
          )}
        </section>

        <section className="panel">
          <h2>2. Traduce el endoso</h2>
          <p className="panel__description">
            Ajusta el JSON plano según el endoso y envíalo al servicio traductor.
          </p>
          <form onSubmit={handleSubmit} className="translator-form">
            <label className="field field--wide">
              <span>JSON de entrada</span>
              <textarea
                value={requestBody}
                onChange={(event) =>
                  handleRequestBodyChange(event.target.value)
                }
                rows={16}
                spellCheck={false}
                placeholder='{ "policyNumber": "0859834", ... }'
              />
            </label>
            {payloadError && (
              <p className="feedback feedback--error">{payloadError}</p>
            )}
            <div className="panel__actions">
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Traduciendo…' : 'Traducir JSON'}
              </button>
              <span className="hint">
                Enviado a <code>{API_BASE_URL}/endorse/translate</code>
              </span>
            </div>
          </form>
          {apiError && <p className="feedback feedback--error">{apiError}</p>}
          {apiResponse !== null && apiResponse !== undefined && (
            <div className="json-preview">
              <div className="json-preview__header">
                <strong>Respuesta del servicio</strong>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setApiResponse(null)}
                >
                  Limpiar
                </button>
              </div>
              <pre>{responsePreview}</pre>
            </div>
          )}
        </section>
      </main>
      <footer className="footer">
        <span>
          Usa la variable <code>VITE_API_BASE_URL</code> para apuntar a otro backend.
        </span>
      </footer>
    </div>
  )
}

export default App
