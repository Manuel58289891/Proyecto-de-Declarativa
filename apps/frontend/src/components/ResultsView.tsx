import { useState } from 'react'
import type { CSSProperties } from 'react'
import type {
  OptimizeRequest,
  OptimizeResponse,
  ResultMeta,
  ResultTab,
  ScenarioInfo,
} from '../lib/types'
import {
  analyzeSummary,
  courierStatusLabel,
  findCourier,
  findOrder,
  inferVehicle,
  locationName,
  orderLabel,
} from '../lib/request'
import {
  fmtElapsed,
  fmtInteger,
  fmtMeters,
  fmtMinutes,
  fmtNumber,
  fmtPercent,
  plural,
} from '../lib/format'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { AssignmentCard } from './AssignmentCard'
import { MapView } from './MapView'
import { routeColor } from '../lib/colors'

interface ResultsViewProps {
  result: OptimizeResponse
  meta: ResultMeta
  request: OptimizeRequest
  scenario: ScenarioInfo
  selectedCourier: string | null
  activeTab: ResultTab
  onSelectCourier: (courierId: string | null) => void
  onTabChange: (tab: ResultTab) => void
  onCopyText: (text: string, label: string) => void
  onDownloadText: (text: string, filename: string) => void
}

const tabs: Array<{ id: ResultTab; label: string; icon: IconName }> = [
  { id: 'map', label: 'Mapa', icon: 'map' },
  { id: 'routes', label: 'Rutas', icon: 'route' },
  { id: 'analysis', label: 'Análisis', icon: 'chart' },
  { id: 'json', label: 'JSON', icon: 'code' },
]

export function ResultsView({
  result,
  meta,
  request,
  scenario,
  selectedCourier,
  activeTab,
  onSelectCourier,
  onTabChange,
  onCopyText,
  onDownloadText,
}: ResultsViewProps) {
  const [jsonMode, setJsonMode] = useState<'response' | 'request'>('response')
  const { metrics, objective, search } = result
  const inProgressCount = Math.max(0, request.orders.length - metrics.totalOrders)
  const servedRatio =
    metrics.totalOrders > 0 ? metrics.servedOrders / metrics.totalOrders : 0
  const servedPercent = Math.round(servedRatio * 100)
  const demandLabel = inProgressCount > 0 ? 'pedidos nuevos' : 'pedidos'
  const statusLabel = result.provenOptimal ? 'Óptimo demostrado' : 'Límite de tiempo'
  const title = result.provenOptimal
    ? 'Distribución óptima encontrada'
    : 'Mejor distribución encontrada'
  const routeColors = new Map(
    result.assignments.map((assignment, index) => [assignment.courierId, routeColor(index)]),
  )
  const compatibility = analyzeSummary(result.analysis.couriers, request.orders.length)
  const compatibilityPercent =
    compatibility.totalPairs > 0
      ? compatibility.compatiblePairs / compatibility.totalPairs
      : 0
  const jsonText =
    jsonMode === 'response' ? JSON.stringify(result, null, 2) : JSON.stringify(meta.request, null, 2)
  const jsonFilename =
    jsonMode === 'response'
      ? `traelo-respuesta-${scenario.key}.json`
      : `traelo-peticion-${scenario.key}.json`

  return (
    <div className="results-view">
      <section className={`panel result-hero ${result.provenOptimal ? 'is-optimal' : 'is-limit'}`}>
        <div className="result-hero-copy">
          <div className="result-status-row">
            <span className={`result-status ${result.provenOptimal ? 'is-optimal' : 'is-limit'}`}>
              <Icon name={result.provenOptimal ? 'check' : 'clock'} size={14} />
              {statusLabel}
            </span>
            <span className="result-scenario-tag">{scenario.title}</span>
          </div>
          <h1>{title}</h1>
          <p className="result-subtitle">
            {metrics.servedOrders} de {metrics.totalOrders} {demandLabel} atendidos ·{' '}
            {plural(result.assignments.length, 'ruta activa', 'rutas activas')} ·{' '}
            {plural(result.unassigned.length, 'pedido sin asignar', 'pedidos sin asignar')}
            {inProgressCount > 0
              ? ` · ${plural(inProgressCount, 'pedido en curso completado', 'pedidos en curso completados')}`
              : ''}
          </p>

          <div className="result-objectives">
            <div>
              <span>Coste del objetivo</span>
              <strong>{fmtNumber(objective.cost, 2)}</strong>
            </div>
            <div>
              <span>Makespan</span>
              <strong>{fmtMinutes(objective.makespanMinutes)}</strong>
            </div>
            <div>
              <span>Nodos B&amp;B</span>
              <strong>{fmtInteger(search.nodesExplored)}</strong>
            </div>
            <div>
              <span>Tiempo de motor</span>
              <strong>{fmtElapsed(search.elapsedMs)}</strong>
            </div>
          </div>

          <div className="result-actions">
            <button
              type="button"
              className="button button-quiet button-small"
              onClick={() => onCopyText(JSON.stringify(result, null, 2), 'Respuesta copiada')}
            >
              <Icon name="copy" size={14} />
              Copiar JSON
            </button>
            <button
              type="button"
              className="button button-quiet button-small"
              onClick={() =>
                onDownloadText(
                  JSON.stringify(result, null, 2),
                  `traelo-respuesta-${scenario.key}.json`,
                )
              }
            >
              <Icon name="download" size={14} />
              Descargar
            </button>
            <span className="http-meta">
              HTTP {meta.httpStatus} · {fmtElapsed(meta.elapsedMs)} de ida y vuelta
            </span>
          </div>
        </div>

        <div className="result-score">
          <div
            className="served-ring"
            style={{ '--served-angle': `${servedRatio * 360}deg` } as CSSProperties}
          >
            <div className="served-ring-inner">
              <strong>{servedPercent}%</strong>
              <span>
                {metrics.servedOrders}/{metrics.totalOrders}
              </span>
            </div>
          </div>
          <span className="served-ring-label">
            {inProgressCount > 0 ? 'pedidos nuevos' : 'pedidos atendidos'}
          </span>
          <span className="served-ring-note">
            {result.unassigned.length === 0
              ? inProgressCount > 0
                ? `+ ${inProgressCount} en curso completados`
                : 'Toda la demanda cubierta'
              : result.unassigned.length === 1
                ? '1 pedido quedó fuera'
                : `${result.unassigned.length} pedidos quedaron fuera`}
          </span>
        </div>
      </section>

      <div className="kpi-grid">
        <Kpi
          icon="package"
          tone="orange"
          label={inProgressCount > 0 ? 'Pedidos nuevos' : 'Pedidos atendidos'}
          value={`${metrics.servedOrders}/${metrics.totalOrders}`}
          detail={
            inProgressCount > 0
              ? `${servedPercent}% de la demanda nueva · ${inProgressCount} en curso`
              : `${servedPercent}% de la demanda`
          }
        />
        <Kpi
          icon="clock"
          tone="blue"
          label="Entrega promedio"
          value={fmtMinutes(metrics.avgDeliveryMinutes)}
          detail="desde t = 0"
        />
        <Kpi
          icon="timer"
          tone="teal"
          label="Entrega máxima"
          value={fmtMinutes(metrics.maxDeliveryMinutes)}
          detail="última entrega nueva"
        />
        <Kpi
          icon="map"
          tone="violet"
          label="Distancia total"
          value={`${fmtNumber(metrics.totalDistanceKm, 2)} km`}
          detail="suma de rutas"
        />
        <Kpi
          icon="alert"
          tone={metrics.lateOrders > 0 ? 'red' : 'green'}
          label="Entregas tardías"
          value={fmtInteger(metrics.lateOrders)}
          detail={
            metrics.lateOrders > 0
              ? `${fmtNumber(metrics.totalLatenessMinutes, 1)} min acumulados`
              : 'ninguna fuera de plazo'
          }
        />
        <Kpi
          icon="flag"
          tone="amber"
          label="Desviación de carga"
          value={fmtNumber(metrics.loadStdDev, 2)}
          detail="pedidos por mensajero"
        />
        <Kpi
          icon="gauge"
          tone="green"
          label="Uso de capacidad"
          value={fmtPercent(metrics.capacityUtilization)}
          detail="ocupación media simultánea"
        />
        <Kpi
          icon="route"
          tone="slate"
          label="Rutas activas"
          value={fmtInteger(result.assignments.length)}
          detail={`${fmtInteger(result.unassigned.length)} pedidos sin asignar`}
        />
      </div>

      <div className="search-strip">
        <span className="search-chip search-chip-primary">
          <Icon name="beaker" size={14} />
          {search.algorithm}
        </span>
        <span>
          <Icon name="target" size={14} />
          {fmtInteger(search.nodesExplored)} nodos explorados
        </span>
        <span>
          <Icon name="sparkles" size={14} />
          {fmtInteger(search.improvements)} mejoras
        </span>
        <span>
          <Icon name="timer" size={14} />
          {fmtElapsed(search.elapsedMs)} en el motor
        </span>
        <span className="search-limit">
          {result.provenOptimal
            ? 'Búsqueda completa: el óptimo está demostrado para este modelo.'
            : `Se alcanzó el límite de ${fmtInteger(
                request.config?.timeLimitMs ?? 2000,
              )} ms; se devuelve la mejor solución encontrada.`}
        </span>
      </div>

      <div className="result-tabs" role="tablist" aria-label="Vistas del resultado">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`result-tab ${activeTab === tab.id ? 'is-active' : ''}`}
            onClick={() => onTabChange(tab.id)}
          >
            <Icon name={tab.icon} size={16} />
            {tab.label}
            {tab.id === 'routes' && (
              <span className="tab-count">{result.assignments.length}</span>
            )}
            {tab.id === 'analysis' && result.unassigned.length > 0 && (
              <span className="tab-count tab-count-warn">{result.unassigned.length}</span>
            )}
          </button>
        ))}
      </div>

      {activeTab === 'map' && (
        <div className="map-layout">
          <section className="panel map-panel">
            <div className="panel-heading panel-heading-tight">
              <div>
                <h2>Rutas recomendadas</h2>
                <p className="panel-subtitle">
                  Pulsa una ruta de la leyenda para aislarla en el mapa.
                </p>
              </div>
              <span className="map-mode-chip">
                <Icon name="route" size={13} />
                Resultado
              </span>
            </div>
            <MapView
              request={request}
              result={result}
              selectedCourier={selectedCourier}
              onSelectCourier={onSelectCourier}
            />
          </section>

          <aside className="map-side">
            <section className="panel compact-routes-panel">
              <div className="panel-heading panel-heading-tight">
                <div>
                  <h2>Reparto propuesto</h2>
                  <p className="panel-subtitle">Selecciona para resaltar la ruta.</p>
                </div>
              </div>

              <div className="compact-route-list">
                {result.assignments.map((assignment) => {
                  const isSelected = selectedCourier === assignment.courierId
                  const color = routeColors.get(assignment.courierId) ?? '#ea580c'
                  return (
                    <button
                      key={assignment.courierId}
                      type="button"
                      className={`compact-route ${isSelected ? 'is-selected' : ''}`}
                      style={{ '--route-color': color } as CSSProperties}
                      onClick={() => onSelectCourier(isSelected ? null : assignment.courierId)}
                      aria-pressed={isSelected}
                    >
                      <span className="compact-route-bar" />
                      <span className="compact-route-main">
                        <span className="compact-route-head">
                          <strong>{assignment.courierId}</strong>
                          <span>{fmtMinutes(assignment.finishAt)}</span>
                        </span>
                        <span className="compact-route-orders">
                          {assignment.newOrders.map((orderId) => (
                            <span key={orderId}>{orderId}</span>
                          ))}
                          {assignment.inProgressOrders.map((orderId) => (
                            <span className="is-progress" key={orderId}>
                              {orderId} ↺
                            </span>
                          ))}
                        </span>
                        <span className="compact-route-foot">
                          {assignment.inProgressOrders.length > 0
                            ? `${assignment.newOrders.length} nuevos + ${assignment.inProgressOrders.length} en curso`
                            : plural(assignment.newOrders.length, 'pedido', 'pedidos')}{' '}
                          · {fmtMeters(assignment.totalDistanceM)} · {assignment.route.length}{' '}
                          paradas
                        </span>
                      </span>
                      <Icon name="chevronRight" size={15} className="compact-route-arrow" />
                    </button>
                  )
                })}
                {result.assignments.length === 0 && (
                  <p className="empty-inline">No se generaron rutas activas.</p>
                )}
              </div>
            </section>

            <UnassignedPanel result={result} request={request} />
          </aside>
        </div>
      )}

      {activeTab === 'routes' && (
        <div className="routes-tab">
          <div className="routes-tab-head">
            <div>
              <h2>Detalle de cada mensajero</h2>
              <p>
                Precedencia, tiempos de espera, capacidad y restricciones verificadas por el
                motor.
              </p>
            </div>
            <span className="routes-total">
              <Icon name="list" size={14} />
              {plural(result.assignments.length, 'ruta', 'rutas')} ·{' '}
              {plural(
                result.assignments.reduce((total, item) => total + item.route.length, 0),
                'parada',
                'paradas',
              )}
            </span>
          </div>

          {result.assignments.map((assignment) => (
            <AssignmentCard
              key={assignment.courierId}
              assignment={assignment}
              request={request}
              color={routeColors.get(assignment.courierId) ?? '#ea580c'}
              selected={selectedCourier === assignment.courierId}
              onSelect={() =>
                onSelectCourier(
                  selectedCourier === assignment.courierId ? null : assignment.courierId,
                )
              }
              onFocusMap={() => {
                onSelectCourier(assignment.courierId)
                onTabChange('map')
              }}
            />
          ))}

          {result.assignments.length === 0 && (
            <div className="empty-state panel">
              <Icon name="route" size={28} />
              <strong>No hay rutas activas</strong>
              <p>El motor no pudo asignar ningún pedido con las restricciones actuales.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'analysis' && (
        <div className="analysis-tab">
          <div className="analysis-grid">
            <section className="panel justification-panel">
              <div className="panel-heading panel-heading-tight">
                <div>
                  <h2>Justificación del motor</h2>
                  <p className="panel-subtitle">
                    Explicación generada a partir de la solución encontrada.
                  </p>
                </div>
                <span className="panel-counter">{result.justification.length}</span>
              </div>
              <ol className="justification-list">
                {result.justification.map((line, index) => (
                  <li key={`${index}-${line.slice(0, 20)}`}>
                    <span className="justification-number">{index + 1}</span>
                    <p>{line}</p>
                  </li>
                ))}
              </ol>
            </section>

            <div className="analysis-side">
              <UnassignedPanel result={result} request={request} />
              <section className="panel compatibility-panel">
                <span className="compatibility-icon">
                  <Icon name="scale" size={19} />
                </span>
                <div>
                  <span>Pares compatibles</span>
                  <strong>
                    {compatibility.compatiblePairs}/{compatibility.totalPairs}
                  </strong>
                  <small>
                    {fmtPercent(compatibilityPercent)} de las combinaciones mensajero-pedido
                    son viables.
                  </small>
                </div>
              </section>
            </div>
          </div>

          <section className="panel table-panel">
            <div className="panel-heading panel-heading-tight">
              <div>
                <h2>Compatibilidad de la flota</h2>
                <p className="panel-subtitle">
                  Capacidad restante y pedidos que cada mensajero puede atender.
                </p>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Mensajero</th>
                    <th>Estado</th>
                    <th>Activos</th>
                    <th>Slots libres</th>
                    <th>Peso libre</th>
                    <th>Volumen libre</th>
                    <th>Pedidos compatibles</th>
                  </tr>
                </thead>
                <tbody>
                  {result.analysis.couriers.map((courier) => {
                    const courierInfo = findCourier(request, courier.courierId)
                    return (
                      <tr key={courier.courierId}>
                        <td>
                          <div className="table-identity">
                            <span
                              className="table-route-dot"
                              style={{
                                background:
                                  routeColors.get(courier.courierId) ?? '#94a3b8',
                              }}
                            />
                            <span>
                              <strong>{courier.courierId}</strong>
                              <small>
                                {courierInfo ? inferVehicle(courierInfo) : 'Mensajero'}
                              </small>
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={`status-pill status-${courier.status}`}>
                            {courierStatusLabel(courier.status)}
                          </span>
                        </td>
                        <td>{courier.activeOrders}</td>
                        <td>{courier.remainingSlots}</td>
                        <td>{fmtNumber(courier.remainingWeightKg, 1)} kg</td>
                        <td>{fmtNumber(courier.remainingVolumeL, 1)} L</td>
                        <td>
                          <span className="compat-cell">
                            <strong>{courier.compatibleOrders.length}</strong>
                            <span>
                              {courier.compatibleOrders.slice(0, 3).map((orderId) => (
                                <span className="mini-order-chip" key={orderId}>
                                  {orderId}
                                </span>
                              ))}
                              {courier.compatibleOrders.length > 3 && (
                                <span className="mini-order-chip">
                                  +{courier.compatibleOrders.length - 3}
                                </span>
                              )}
                            </span>
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel table-panel">
            <div className="panel-heading panel-heading-tight">
              <div>
                <h2>Análisis de pedidos</h2>
                <p className="panel-subtitle">
                  Estimaciones directas antes de resolver la asignación conjunta.
                </p>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Mensajeros compatibles</th>
                    <th>Más cercano</th>
                    <th>Directo</th>
                    <th>Entrega más temprana</th>
                    <th>Coste estimado</th>
                  </tr>
                </thead>
                <tbody>
                  {result.analysis.orders.map((order) => (
                    <tr key={order.orderId}>
                      <td>
                        <div className="table-identity table-identity-order">
                          <span className="mini-order-chip">{order.orderId}</span>
                          <small>{orderLabel(request, order.orderId)}</small>
                        </div>
                      </td>
                      <td>
                        <div className="inline-chips">
                          {order.compatibleCouriers.length === 0 ? (
                            <span className="text-danger">Ninguno</span>
                          ) : (
                            order.compatibleCouriers.map((courierId) => (
                              <span className="mini-courier-chip" key={courierId}>
                                {courierId}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td>{order.closestCourier ?? '—'}</td>
                      <td>
                        {fmtMeters(order.directDistanceM)}
                        <small>{fmtMinutes(order.directMinutes)}</small>
                      </td>
                      <td>
                        {order.earliestPossibleDelivery === null
                          ? '—'
                          : fmtMinutes(order.earliestPossibleDelivery)}
                      </td>
                      <td>{fmtNumber(order.estimatedCost, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'json' && (
        <section className="panel json-panel">
          <div className="json-panel-head">
            <div className="json-mode-tabs" role="tablist" aria-label="JSON a visualizar">
              <button
                type="button"
                className={jsonMode === 'response' ? 'is-active' : ''}
                onClick={() => setJsonMode('response')}
                role="tab"
                aria-selected={jsonMode === 'response'}
              >
                Respuesta
              </button>
              <button
                type="button"
                className={jsonMode === 'request' ? 'is-active' : ''}
                onClick={() => setJsonMode('request')}
                role="tab"
                aria-selected={jsonMode === 'request'}
              >
                Petición enviada
              </button>
            </div>
            <div className="json-panel-actions">
              <span className="json-size">
                {fmtInteger(new Blob([jsonText]).size / 1024)} KB
              </span>
              <button
                type="button"
                className="button button-quiet button-small"
                onClick={() => onCopyText(jsonText, 'JSON copiado')}
              >
                <Icon name="copy" size={14} />
                Copiar
              </button>
              <button
                type="button"
                className="button button-quiet button-small"
                onClick={() => onDownloadText(jsonText, jsonFilename)}
              >
                <Icon name="download" size={14} />
                Descargar
              </button>
            </div>
          </div>

          <div className="json-meta">
            <span>
              <Icon name="server" size={13} />
              POST {meta.baseUrl}/optimize
            </span>
            <span>
              <Icon name="check" size={13} />
              HTTP {meta.httpStatus}
            </span>
            <span>
              <Icon name="timer" size={13} />
              {fmtElapsed(meta.elapsedMs)}
            </span>
            <span>
              <Icon name="database" size={13} />
              {jsonMode === 'response' ? 'respuesta del motor' : 'petición validada'}
            </span>
          </div>

          <pre className="json-code">{jsonText}</pre>
        </section>
      )}
    </div>
  )
}

function Kpi({
  icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: IconName
  label: string
  value: string
  detail: string
  tone: 'orange' | 'blue' | 'teal' | 'violet' | 'red' | 'amber' | 'green' | 'slate'
}) {
  return (
    <div className={`kpi kpi-${tone}`}>
      <span className="kpi-icon">
        <Icon name={icon} size={17} />
      </span>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
      <span className="kpi-detail">{detail}</span>
    </div>
  )
}

function UnassignedPanel({
  result,
  request,
}: {
  result: OptimizeResponse
  request: OptimizeRequest
}) {
  return (
    <section className={`panel unassigned-panel ${result.unassigned.length === 0 ? 'is-clear' : ''}`}>
      <div className="panel-heading panel-heading-tight">
        <div>
          <h2>Sin asignar</h2>
          <p className="panel-subtitle">
            {result.unassigned.length === 0
              ? 'Todos los pedidos entraron en una ruta.'
              : 'Pedidos que quedaron fuera y el motivo.'}
          </p>
        </div>
        <span className="panel-counter">{result.unassigned.length}</span>
      </div>

      {result.unassigned.length === 0 ? (
        <div className="unassigned-clear">
          <span>
            <Icon name="check" size={16} />
          </span>
          <p>Sin pedidos pendientes. La solución cubre toda la demanda.</p>
        </div>
      ) : (
        <div className="unassigned-list">
          {result.unassigned.map((item) => {
            const order = findOrder(request, item.orderId)
            return (
              <div className="unassigned-item" key={item.orderId}>
                <div className="unassigned-head">
                  <span className="mini-order-chip">{item.orderId}</span>
                  {order && (
                    <span>
                      {locationName(request, order.pickup)}
                      <Icon name="arrowRight" size={10} />
                      {locationName(request, order.dropoff)}
                    </span>
                  )}
                </div>
                <ul>
                  {item.reasons.map((reason, index) => (
                    <li key={`${item.orderId}-${index}`}>{reason}</li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}