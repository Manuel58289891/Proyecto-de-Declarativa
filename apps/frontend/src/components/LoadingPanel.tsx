import { fmtElapsed } from '../lib/format'
import { Icon } from './Icon'

interface LoadingPanelProps {
  elapsedMs: number
  timeLimitMs: number
  orders: number
  couriers: number
  onCancel: () => void
}

export function LoadingPanel({
  elapsedMs,
  timeLimitMs,
  orders,
  couriers,
  onCancel,
}: LoadingPanelProps) {
  const progress = Math.min(100, Math.max(2, (elapsedMs / Math.max(timeLimitMs, 1)) * 100))

  return (
    <div className="loading-stage">
      <section className="panel loading-panel">
        <div className="loading-illustration" aria-hidden="true">
          <svg viewBox="0 0 260 160" className="loading-svg">
            <defs>
              <linearGradient id="load-route" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f97316" />
                <stop offset="100%" stopColor="#0d9488" />
              </linearGradient>
            </defs>
            <path
              d="M22 128 C 70 128, 52 40, 112 40 S 152 118, 204 118 S 232 54, 242 34"
              fill="none"
              stroke="#e5eeea"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <path
              d="M22 128 C 70 128, 52 40, 112 40 S 152 118, 204 118 S 232 54, 242 34"
              fill="none"
              stroke="url(#load-route)"
              strokeWidth="3.5"
              strokeLinecap="round"
              pathLength="100"
              className="loading-route"
            />
            <circle cx="22" cy="128" r="7" fill="#10231f" stroke="#fff" strokeWidth="2.5" />
            <circle cx="112" cy="40" r="7" fill="#f97316" stroke="#fff" strokeWidth="2.5" />
            <circle cx="204" cy="118" r="7" fill="#2563eb" stroke="#fff" strokeWidth="2.5" />
            <circle cx="242" cy="34" r="7" fill="#0d9488" stroke="#fff" strokeWidth="2.5" />
            <circle r="5" fill="#ffffff" stroke="#ea580c" strokeWidth="2.5">
              <animateMotion
                dur="2.2s"
                repeatCount="indefinite"
                path="M22 128 C 70 128, 52 40, 112 40 S 152 118, 204 118 S 232 54, 242 34"
              />
            </circle>
          </svg>
        </div>

        <span className="loading-kicker">POST /optimize</span>
        <h2>Explorando asignaciones y rutas</h2>
        <p className="loading-description">
          El motor está evaluando {orders} pedidos entre {couriers} mensajeros. La búsqueda
          termina al demostrar el óptimo o alcanzar el límite configurado.
        </p>

        <div className="loading-progress">
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="loading-meta">
          <span>
            <Icon name="timer" size={14} />
            {fmtElapsed(elapsedMs)} de {timeLimitMs} ms
          </span>
          <span>
            <span className="spinner" />
            Calculando
          </span>
        </div>

        <button type="button" className="button button-quiet" onClick={onCancel}>
          <Icon name="close" size={15} />
          Cancelar petición
        </button>
      </section>

      <div className="loading-skeletons">
        <div className="skeleton-card skeleton-kpi" />
        <div className="skeleton-card skeleton-kpi" />
        <div className="skeleton-card skeleton-kpi" />
        <div className="skeleton-card skeleton-map" />
      </div>
    </div>
  )
}
