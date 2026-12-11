import { fmtElapsed, fmtInteger } from '../lib/format'
import { Icon } from './Icon'

interface RunPanelProps {
  loading: boolean
  elapsedMs: number
  baseUrl: string
  timeLimitMs: number
  orders: number
  onOptimize: () => void
  onCancel: () => void
}

export function RunPanel({
  loading,
  elapsedMs,
  baseUrl,
  timeLimitMs,
  orders,
  onOptimize,
  onCancel,
}: RunPanelProps) {
  return (
    <section className="panel run-panel">
      <div className="panel-heading">
        <div>
          <span className="step-eyebrow">Paso 2</span>
          <h2>Enviar al motor</h2>
        </div>
        <span className="live-chip">
          <span className="status-dot" />
          POST
        </span>
      </div>

      <p className="run-description">
        El motor recibe la instantánea completa, explora asignaciones con Branch &amp; Bound y
        devuelve las rutas recomendadas.
      </p>

      <button
        type="button"
        className={`optimize-button ${loading ? 'is-loading' : ''}`}
        onClick={loading ? onCancel : onOptimize}
      >
        {loading ? (
          <>
            <span className="spinner spinner-light" />
            <span className="optimize-label">
              Optimizando…
              <small>{fmtElapsed(elapsedMs)}</small>
            </span>
            <span className="cancel-label">Cancelar</span>
          </>
        ) : (
          <>
            <span className="optimize-icon">
              <Icon name="play" size={18} />
            </span>
            <span className="optimize-label">
              Optimizar reparto
              <small>{fmtInteger(orders)} pedidos en cola</small>
            </span>
            <Icon name="arrowRight" size={19} />
          </>
        )}
      </button>

      <div className="run-meta">
        <span className="method-pill">POST</span>
        <code>{baseUrl}/optimize</code>
      </div>

      <div className="run-hints">
        <span>
          <Icon name="timer" size={14} />
          Límite {fmtInteger(timeLimitMs)} ms
        </span>
        <span>
          <Icon name="server" size={14} />
          traelo-server
        </span>
      </div>

      <p className="run-note">
        <Icon name="info" size={14} />
        La petición se envía directamente desde el navegador. Se necesitan las cabeceras CORS
        del servidor (ya incluidas en esta versión).
      </p>
    </section>
  )
}
