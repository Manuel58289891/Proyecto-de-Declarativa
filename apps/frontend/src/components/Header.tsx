import { useState } from 'react'
import type { HealthStatus } from '../lib/types'
import { normalizeBaseUrl } from '../lib/api'
import { Icon } from './Icon'

interface HeaderProps {
  baseUrl: string
  health: HealthStatus
  onCommitBaseUrl: (url: string) => void
  onCheckHealth: () => void
}

const healthLabels: Record<HealthStatus, string> = {
  checking: 'Comprobando',
  online: 'Motor en línea',
  offline: 'Sin conexión',
}

export function Header({ baseUrl, health, onCommitBaseUrl, onCheckHealth }: HeaderProps) {
  const [draft, setDraft] = useState(baseUrl)

  const commit = () => {
    const value = normalizeBaseUrl(draft)
    setDraft(value)
    if (value !== baseUrl) onCommitBaseUrl(value)
  }

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Icon name="route" size={25} strokeWidth={2.1} />
          </div>
          <div className="brand-copy">
            <div className="brand-title">
              Traelo <span>Intelligence</span>
              <span className="brand-lab">LAB</span>
            </div>
            <p className="brand-subtitle">Visualizador de decisiones · Programación Declarativa</p>
          </div>
        </div>

        <div className="header-tools">
          <div className="engine-control">
            <span className="engine-label">
              <Icon name="server" size={14} />
              Motor
            </span>
            <input
              className="engine-url"
              value={draft}
              spellCheck={false}
              aria-label="URL del motor Traelo"
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur()
                }
              }}
            />
          </div>

          <button
            type="button"
            className={`health-pill health-${health}`}
            onClick={onCheckHealth}
            title="Volver a comprobar la conexión"
          >
            <span className={`status-dot ${health === 'checking' ? 'is-pulsing' : ''}`} />
            {healthLabels[health]}
            <Icon name="refresh" size={13} className={health === 'checking' ? 'spin' : ''} />
          </button>
        </div>
      </div>
    </header>
  )
}
