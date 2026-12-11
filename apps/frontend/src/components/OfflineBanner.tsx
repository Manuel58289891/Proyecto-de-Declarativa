import { Icon } from './Icon'

interface OfflineBannerProps {
  baseUrl: string
  onRetry: () => void
  onCopyCommand: () => void
}

export function OfflineBanner({ baseUrl, onRetry, onCopyCommand }: OfflineBannerProps) {
  return (
    <div className="offline-banner" role="status">
      <div className="offline-icon">
        <Icon name="wifiOff" size={19} />
      </div>
      <div className="offline-copy">
        <strong>El motor no responde en {baseUrl}</strong>
        <span>
          Inicia el servidor Haskell en <code>apps/motor</code> y vuelve a comprobar.
        </span>
      </div>
      <code className="offline-command">stack exec traelo-server</code>
      <div className="offline-actions">
        <button type="button" className="button button-quiet button-small" onClick={onCopyCommand}>
          <Icon name="copy" size={14} />
          Copiar comando
        </button>
        <button type="button" className="button button-dark button-small" onClick={onRetry}>
          <Icon name="refresh" size={14} />
          Reintentar
        </button>
      </div>
    </div>
  )
}
