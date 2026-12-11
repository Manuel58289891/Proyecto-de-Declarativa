import type { EngineErrorState } from '../lib/types'
import { Icon } from './Icon'

interface ErrorPanelProps {
  error: EngineErrorState
  baseUrl: string
  onRetry: () => void
  onEditJson: () => void
  onCheckHealth: () => void
  onCopyCommand: () => void
}

const kindLabels: Record<EngineErrorState['kind'], string> = {
  network: 'Conexión',
  http: 'Respuesta del motor',
  parse: 'Formato',
  aborted: 'Cancelada',
}

export function ErrorPanel({
  error,
  baseUrl,
  onRetry,
  onEditJson,
  onCheckHealth,
  onCopyCommand,
}: ErrorPanelProps) {
  return (
    <section className="panel error-panel">
      <div className="error-head">
        <span className="error-icon">
          <Icon name="alert" size={23} />
        </span>
        <div>
          <span className="error-kicker">
            {kindLabels[error.kind]}
            {error.status ? ` · HTTP ${error.status}` : ''}
          </span>
          <h1>{error.title}</h1>
          <p>{error.message}</p>
        </div>
      </div>

      {error.details.length > 0 && (
        <div className="error-details">
          <strong>Detalles reportados</strong>
          <ul>
            {error.details.map((detail, index) => (
              <li key={`${detail}-${index}`}>{detail}</li>
            ))}
          </ul>
        </div>
      )}

      {error.kind === 'network' && (
        <div className="error-help">
          <div className="error-help-row">
            <Icon name="server" size={17} />
            <div>
              <strong>Comprueba que el servidor esté escuchando en {baseUrl}</strong>
              <p>
                Ejecuta el motor desde la carpeta <code>apps/motor</code>. Si
                acabas de actualizar el servidor, recompílalo para incluir CORS.
              </p>
            </div>
          </div>
          <div className="error-command">
            <code>stack exec traelo-server</code>
            <button type="button" className="icon-button" onClick={onCopyCommand}>
              <Icon name="copy" size={15} />
            </button>
          </div>
        </div>
      )}

      {error.raw && (
        <details className="error-raw">
          <summary>Ver cuerpo de la respuesta</summary>
          <pre>{error.raw}</pre>
        </details>
      )}

      <div className="error-actions">
        <button type="button" className="button button-dark" onClick={onRetry}>
          <Icon name="refresh" size={15} />
          Reintentar
        </button>
        <button type="button" className="button button-quiet" onClick={onEditJson}>
          <Icon name="code" size={15} />
          Revisar JSON
        </button>
        <button type="button" className="button button-quiet" onClick={onCheckHealth}>
          <Icon name="wifi" size={15} />
          Probar conexión
        </button>
      </div>
    </section>
  )
}
