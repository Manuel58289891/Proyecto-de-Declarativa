import type { ApiErrorBody, OptimizeRequest, OptimizeResponse } from './types'

export class EngineRequestError extends Error {
  kind: 'network' | 'http' | 'parse' | 'aborted'
  status?: number
  details: string[]
  raw?: string

  constructor(
    message: string,
    kind: 'network' | 'http' | 'parse' | 'aborted',
    options: { status?: number; details?: string[]; raw?: string } = {},
  ) {
    super(message)
    this.name = 'EngineRequestError'
    this.kind = kind
    this.status = options.status
    this.details = options.details ?? []
    this.raw = options.raw
  }
}

export function normalizeBaseUrl(baseUrl: string): string {
  let value = baseUrl.trim().replace(/\/+$/, '')
  if (!value) return 'http://localhost:8080'
  if (!/^https?:\/\//i.test(value)) value = `http://${value}`
  return value
}

export async function checkEngineHealth(
  baseUrl: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const response = await fetch(`${normalizeBaseUrl(baseUrl)}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) return false
  const data: unknown = await response.json()
  return Boolean(
    data &&
      typeof data === 'object' &&
      (data as Record<string, unknown>).status === 'ok',
  )
}

export interface OptimizeCallResult {
  data: OptimizeResponse
  httpStatus: number
  elapsedMs: number
  raw: string
}

export async function callOptimize(
  baseUrl: string,
  request: OptimizeRequest,
  signal?: AbortSignal,
): Promise<OptimizeCallResult> {
  const startedAt = performance.now()
  let response: Response

  try {
    response = await fetch(`${normalizeBaseUrl(baseUrl)}/optimize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(request),
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new EngineRequestError('La petición fue cancelada.', 'aborted')
    }
    throw new EngineRequestError(
      'No se pudo abrir la conexión con el motor. Comprueba que traelo-server esté en marcha.',
      'network',
    )
  }

  const elapsedMs = performance.now() - startedAt
  const raw = await response.text()

  let parsed: unknown
  try {
    parsed = raw.length > 0 ? JSON.parse(raw) : null
  } catch {
    throw new EngineRequestError(
      'El motor respondió con un cuerpo que no es JSON válido.',
      'parse',
      { status: response.status, raw },
    )
  }

  if (!response.ok) {
    const body = (parsed ?? {}) as ApiErrorBody
    const details = Array.isArray(body.details) ? body.details : []
    const error = new EngineRequestError(
      body.error ?? `El motor respondió con HTTP ${response.status}.`,
      'http',
      { status: response.status, details, raw },
    )
    throw error
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray((parsed as OptimizeResponse).assignments) ||
    !(parsed as OptimizeResponse).metrics
  ) {
    throw new EngineRequestError(
      'La respuesta no tiene la forma esperada de /optimize.',
      'parse',
      { status: response.status, raw },
    )
  }

  return {
    data: parsed as OptimizeResponse,
    httpStatus: response.status,
    elapsedMs,
    raw,
  }
}
