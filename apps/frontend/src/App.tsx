import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  EditorTab,
  EngineErrorState,
  GeneratorOptions,
  HealthStatus,
  OptimizeRequest,
  OptimizeResponse,
  ResultMeta,
  ResultTab,
  ScenarioInfo,
} from './lib/types'
import type { PresetScenario } from './lib/presets'
import { DEFAULT_PRESET } from './lib/presets'
import { generateScenario } from './lib/simulator'
import {
  callOptimize,
  checkEngineHealth,
  EngineRequestError,
  normalizeBaseUrl,
} from './lib/api'
import {
  describeJsonError,
  parseRequestText,
  prettyRequest,
  summarizeRequest,
} from './lib/request'
import { fmtElapsed } from './lib/format'
import { Header } from './components/Header'
import { OfflineBanner } from './components/OfflineBanner'
import { ScenarioPanel } from './components/ScenarioPanel'
import { RunPanel } from './components/RunPanel'
import { PreviewView } from './components/PreviewView'
import { LoadingPanel } from './components/LoadingPanel'
import { ErrorPanel } from './components/ErrorPanel'
import { ResultsView } from './components/ResultsView'
import { Toast } from './components/Toast'
import { Icon } from './components/Icon'
import './App.css'

const SERVER_COMMAND = 'stack exec traelo-server'

function initialBaseUrl(): string {
  const stored = window.localStorage.getItem('traelo.baseUrl')
  const fallback = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080'
  return normalizeBaseUrl(stored ?? fallback)
}

function initialScenario(): ScenarioInfo {
  return {
    key: DEFAULT_PRESET.key,
    title: DEFAULT_PRESET.title,
    goal: DEFAULT_PRESET.goal,
    kind: 'preset',
    tag: DEFAULT_PRESET.tag,
  }
}

async function writeClipboard(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
  } catch {
    // Si el navegador deniega clipboard, se intenta el método clásico.
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  const copied = document.execCommand('copy')
  textarea.remove()
  if (!copied) throw new Error('No se pudo copiar')
}

function App() {
  const [baseUrl, setBaseUrl] = useState(initialBaseUrl)
  const [health, setHealth] = useState<HealthStatus>('checking')
  const [scenario, setScenario] = useState<ScenarioInfo>(initialScenario)
  const [selectedPresetKey, setSelectedPresetKey] = useState<string | null>(
    DEFAULT_PRESET.key,
  )
  const [request, setRequest] = useState<OptimizeRequest>(DEFAULT_PRESET.request)
  const [requestText, setRequestText] = useState(() => prettyRequest(DEFAULT_PRESET.request))
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [editorTab, setEditorTab] = useState<EditorTab>('presets')
  const [result, setResult] = useState<OptimizeResponse | null>(null)
  const [resultMeta, setResultMeta] = useState<ResultMeta | null>(null)
  const [error, setError] = useState<EngineErrorState | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingElapsed, setLoadingElapsed] = useState(0)
  const [selectedCourier, setSelectedCourier] = useState<string | null>(null)
  const [activeResultTab, setActiveResultTab] = useState<ResultTab>('map')
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)

  const healthAbortRef = useRef<AbortController | null>(null)
  const optimizeAbortRef = useRef<AbortController | null>(null)
  const loadingStartRef = useRef(0)
  const showToast = useCallback((message: string) => {
    setToast({ id: Date.now(), message })
  }, [])

  const summary = useMemo(() => summarizeRequest(request), [request])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const runHealthCheck = useCallback(
    async (silent = false) => {
      healthAbortRef.current?.abort()
      const controller = new AbortController()
      healthAbortRef.current = controller
      if (!silent) setHealth('checking')
      let timedOut = false
      const timeout = window.setTimeout(() => {
        timedOut = true
        controller.abort()
      }, 4000)
      try {
        const online = await checkEngineHealth(baseUrl, controller.signal)
        if (!controller.signal.aborted) setHealth(online ? 'online' : 'offline')
      } catch {
        if (!controller.signal.aborted || timedOut) setHealth('offline')
      } finally {
        window.clearTimeout(timeout)
        if (healthAbortRef.current === controller) healthAbortRef.current = null
      }
    },
    [baseUrl],
  )

  useEffect(() => {
    // Sincronización explícita con un sistema externo (servidor HTTP).
    // oxlint-disable-next-line react/set-state-in-effect
    void runHealthCheck(true)
    const timer = window.setInterval(() => void runHealthCheck(true), 25000)
    return () => {
      window.clearInterval(timer)
      healthAbortRef.current?.abort()
    }
  }, [runHealthCheck])

  useEffect(() => {
    if (!loading) return
    const timer = window.setInterval(() => {
      setLoadingElapsed(performance.now() - loadingStartRef.current)
    }, 100)
    return () => window.clearInterval(timer)
  }, [loading])

  useEffect(() => {
    return () => optimizeAbortRef.current?.abort()
  }, [])

  const handleCommitBaseUrl = useCallback((url: string) => {
    const normalized = normalizeBaseUrl(url)
    setBaseUrl(normalized)
    window.localStorage.setItem('traelo.baseUrl', normalized)
    setHealth('checking')
  }, [])

  const copyText = useCallback(
    async (text: string, label: string) => {
      try {
        await writeClipboard(text)
        showToast(label)
      } catch {
        showToast('No se pudo copiar al portapapeles')
      }
    },
    [showToast],
  )

  const downloadText = useCallback(
    (text: string, filename: string) => {
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      showToast('Archivo descargado')
    },
    [showToast],
  )

  const resetOutput = useCallback(() => {
    setResult(null)
    setResultMeta(null)
    setError(null)
    setSelectedCourier(null)
    setActiveResultTab('map')
  }, [])

  const handleSelectPreset = useCallback(
    (preset: PresetScenario) => {
      setSelectedPresetKey(preset.key)
      setScenario({
        key: preset.key,
        title: preset.title,
        goal: preset.goal,
        kind: 'preset',
        tag: preset.tag,
      })
      setRequest(preset.request)
      setRequestText(prettyRequest(preset.request))
      setJsonError(null)
      resetOutput()
    },
    [resetOutput],
  )

  const handleGenerate = useCallback(
    (options: GeneratorOptions) => {
      const generated = generateScenario(options)
      setSelectedPresetKey(null)
      setScenario({
        key: `sim-${options.seed}`,
        title: generated.title,
        goal: generated.goal,
        kind: 'generated',
        tag: generated.tag,
      })
      setRequest(generated.request)
      setRequestText(prettyRequest(generated.request))
      setJsonError(null)
      resetOutput()
      showToast('Escenario sintético generado')
    },
    [resetOutput, showToast],
  )

  const handleRequestTextChange = useCallback(
    (text: string) => {
      setRequestText(text)
      try {
        const parsed = parseRequestText(text)
        setRequest(parsed)
        setJsonError(null)
        setSelectedPresetKey(null)
        setScenario((current) =>
          current.kind === 'custom'
            ? current
            : {
                key: 'custom',
                title: 'JSON personalizado',
                goal: 'Petición editada manualmente en el editor',
                kind: 'custom',
              },
        )
        resetOutput()
      } catch (parseError) {
        setJsonError(describeJsonError(parseError))
      }
    },
    [resetOutput],
  )

  const handleFormatJson = useCallback(() => {
    try {
      const parsed = parseRequestText(requestText)
      setRequest(parsed)
      setRequestText(prettyRequest(parsed))
      setJsonError(null)
      showToast('JSON formateado')
    } catch (parseError) {
      setJsonError(describeJsonError(parseError))
    }
  }, [requestText, showToast])

  const handleResetJson = useCallback(() => {
    setRequestText(prettyRequest(request))
    setJsonError(null)
  }, [request])

  const handleOptimize = useCallback(async () => {
    let payload: OptimizeRequest
    try {
      payload = parseRequestText(requestText)
    } catch (parseError) {
      setJsonError(describeJsonError(parseError))
      setEditorTab('json')
      showToast('Revisa el JSON antes de enviar')
      return
    }

    optimizeAbortRef.current?.abort()
    const controller = new AbortController()
    optimizeAbortRef.current = controller
    setRequest(payload)
    loadingStartRef.current = performance.now()
    setLoadingElapsed(0)
    setLoading(true)
    setError(null)
    setResult(null)
    setResultMeta(null)
    setSelectedCourier(null)
    setActiveResultTab('map')

    try {
      const response = await callOptimize(baseUrl, payload, controller.signal)
      setResult(response.data)
      setResultMeta({
        httpStatus: response.httpStatus,
        elapsedMs: response.elapsedMs,
        raw: response.raw,
        request: payload,
        baseUrl,
        receivedAt: Date.now(),
      })
      setHealth('online')
      showToast(`Solución recibida en ${fmtElapsed(response.elapsedMs)}`)
    } catch (requestError) {
      if (requestError instanceof EngineRequestError) {
        if (requestError.kind === 'aborted') {
          showToast('Petición cancelada')
        } else {
          setError({
            title:
              requestError.kind === 'http'
                ? 'El motor rechazó la petición'
                : requestError.kind === 'parse'
                  ? 'Respuesta inesperada del motor'
                  : 'No se pudo conectar con el motor',
            message: requestError.message,
            details: requestError.details,
            status: requestError.status,
            kind: requestError.kind,
            raw: requestError.raw,
          })
          if (requestError.kind === 'network') setHealth('offline')
        }
      } else {
        setError({
          title: 'Error inesperado',
          message:
            requestError instanceof Error
              ? requestError.message
              : 'Ocurrió un problema al procesar la petición.',
          details: [],
          kind: 'network',
        })
      }
    } finally {
      setLoading(false)
      if (optimizeAbortRef.current === controller) optimizeAbortRef.current = null
    }
  }, [baseUrl, requestText, showToast])

  const handleCancel = useCallback(() => {
    optimizeAbortRef.current?.abort()
  }, [])

  return (
    <div className="app-shell">
      <Header
        baseUrl={baseUrl}
        health={health}
        onCommitBaseUrl={handleCommitBaseUrl}
        onCheckHealth={() => void runHealthCheck(false)}
      />

      {health === 'offline' && (
        <OfflineBanner
          baseUrl={baseUrl}
          onRetry={() => void runHealthCheck(false)}
          onCopyCommand={() => void copyText(SERVER_COMMAND, 'Comando copiado')}
        />
      )}

      <main className="workspace">
        <aside className="sidebar">
          <ScenarioPanel
            scenario={scenario}
            request={request}
            requestText={requestText}
            jsonError={jsonError}
            summary={summary}
            editorTab={editorTab}
            selectedPresetKey={selectedPresetKey}
            onEditorTabChange={setEditorTab}
            onSelectPreset={handleSelectPreset}
            onGenerate={handleGenerate}
            onRequestTextChange={handleRequestTextChange}
            onFormatJson={handleFormatJson}
            onCopyJson={() => void copyText(requestText, 'Petición copiada')}
            onDownloadJson={() =>
              downloadText(requestText, `traelo-peticion-${scenario.key}.json`)
            }
            onResetJson={handleResetJson}
          />

          <RunPanel
            loading={loading}
            elapsedMs={loadingElapsed}
            baseUrl={baseUrl}
            timeLimitMs={summary.timeLimitMs}
            orders={summary.orders}
            onOptimize={() => void handleOptimize()}
            onCancel={handleCancel}
          />

          <div className="sidebar-note">
            <span className="sidebar-note-icon">
              <Icon name="compass" size={16} />
            </span>
            <p>
              <strong>Laboratorio local.</strong> El escenario viaja como JSON al motor
              Haskell; no se guarda nada en el servidor.
            </p>
          </div>
        </aside>

        <section className="stage" aria-live="polite">
          {loading ? (
            <LoadingPanel
              elapsedMs={loadingElapsed}
              timeLimitMs={summary.timeLimitMs}
              orders={summary.orders}
              couriers={summary.couriers}
              onCancel={handleCancel}
            />
          ) : error ? (
            <ErrorPanel
              error={error}
              baseUrl={baseUrl}
              onRetry={() => void handleOptimize()}
              onEditJson={() => {
                setEditorTab('json')
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onCheckHealth={() => void runHealthCheck(false)}
              onCopyCommand={() => void copyText(SERVER_COMMAND, 'Comando copiado')}
            />
          ) : result && resultMeta ? (
            <ResultsView
              result={result}
              meta={resultMeta}
              request={resultMeta.request}
              scenario={scenario}
              selectedCourier={selectedCourier}
              activeTab={activeResultTab}
              onSelectCourier={setSelectedCourier}
              onTabChange={setActiveResultTab}
              onCopyText={(text, label) => void copyText(text, label)}
              onDownloadText={downloadText}
            />
          ) : (
            <PreviewView
              request={request}
              scenario={scenario}
              summary={summary}
              onOptimize={() => void handleOptimize()}
            />
          )}
        </section>
      </main>

      <footer className="app-footer">
        <span className="footer-brand">
          <Icon name="route" size={14} />
          Traelo Intelligence · Laboratorio visual
        </span>
        <span className="footer-meta">
          Motor Haskell · Branch &amp; Bound · endpoint <code>{baseUrl}/optimize</code>
        </span>
      </footer>

      {toast && <Toast message={toast.message} />}
    </div>
  )
}

export default App
