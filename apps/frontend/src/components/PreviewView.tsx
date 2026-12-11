import type { OptimizeRequest, RequestSummary, ScenarioInfo } from '../lib/types'
import { courierStatusLabel, findLocation, inferVehicle } from '../lib/request'
import { fmtMinutes, fmtNumber, plural } from '../lib/format'
import { Icon } from './Icon'
import { MapView } from './MapView'

interface PreviewViewProps {
  request: OptimizeRequest
  scenario: ScenarioInfo
  summary: RequestSummary
  onOptimize: () => void
}

export function PreviewView({ request, scenario, summary, onOptimize }: PreviewViewProps) {
  const shownOrders = request.orders.slice(0, 6)
  const remainingOrders = request.orders.length - shownOrders.length
  const ordersPerCourier =
    summary.couriers > 0 ? fmtNumber(summary.orders / summary.couriers, 1) : '—'

  return (
    <div className="preview-view">
      <div className="stage-header">
        <div className="stage-heading">
          <span className="stage-eyebrow">
            <span className="stage-dot" />
            Vista previa del escenario
          </span>
          <h1>{scenario.title}</h1>
          <p>{scenario.goal}</p>
        </div>
        <button type="button" className="button button-primary" onClick={onOptimize}>
          <Icon name="play" size={16} />
          Enviar al motor
          <Icon name="arrowRight" size={16} />
        </button>
      </div>

      <section className="panel map-panel">
        <div className="panel-heading panel-heading-tight">
          <div>
            <h2>Mapa de la situación</h2>
            <p className="panel-subtitle">
              Ubicaciones, flota y pedidos que se enviarán en la petición.
            </p>
          </div>
          <span className="map-mode-chip">
            <Icon name="pin" size={13} />
            Entrada
          </span>
        </div>
        <MapView request={request} />
      </section>

      <div className="preview-grid">
        <section className="panel">
          <div className="panel-heading panel-heading-tight">
            <div>
              <h2>Flota</h2>
              <p className="panel-subtitle">
                {plural(summary.availableCouriers, 'mensajero disponible', 'mensajeros disponibles')}
                {summary.busyCouriers > 0 ? ` · ${summary.busyCouriers} ocupados` : ''}
                {summary.offlineCouriers > 0 ? ` · ${summary.offlineCouriers} offline` : ''}
              </p>
            </div>
            <span className="panel-counter">{summary.couriers}</span>
          </div>

          <div className="fleet-list">
            {request.couriers.slice(0, 6).map((courier) => {
              const status = courier.status ?? 'available'
              const vehicle = inferVehicle(courier)
              const base = findLocation(request, courier.location)
              return (
                <div className="fleet-row" key={courier.id}>
                  <span className={`fleet-avatar status-${status}`}>
                    <Icon
                      name={vehicle === 'Bicicleta' ? 'bike' : 'truck'}
                      size={15}
                    />
                  </span>
                  <div className="fleet-main">
                    <div className="fleet-title">
                      <strong>{courier.id}</strong>
                      <span className={`status-text status-${status}`}>
                        {courierStatusLabel(status)}
                      </span>
                    </div>
                    <span className="fleet-location">
                      {base?.name ?? courier.location}
                    </span>
                  </div>
                  <div className="fleet-capacity">
                    <span>{vehicle}</span>
                    <small>
                      {courier.maxOrders} ped · {fmtNumber(courier.maxWeightKg, 0)} kg ·{' '}
                      {fmtNumber(courier.maxVolumeL, 0)} L
                    </small>
                  </div>
                  {(courier.capabilities ?? []).length > 0 && (
                    <div className="fleet-tags">
                      {(courier.capabilities ?? []).map((capability) => (
                        <span className="mini-tag mini-tag-cold" key={capability}>
                          <Icon name="leaf" size={11} />
                          {capability}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
            {request.couriers.length === 0 && (
              <p className="empty-inline">No hay mensajeros en este escenario.</p>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading panel-heading-tight">
            <div>
              <h2>Pedidos</h2>
              <p className="panel-subtitle">
                {plural(summary.highPriority, 'pedido prioritario', 'pedidos prioritarios')} ·{' '}
                {summary.coldOrders} con requisitos
              </p>
            </div>
            <span className="panel-counter">{summary.orders}</span>
          </div>

          <div className="order-list">
            {shownOrders.map((order) => {
              const pickup = findLocation(request, order.pickup)
              const dropoff = findLocation(request, order.dropoff)
              const priority = order.priority ?? 1
              return (
                <div className="order-row" key={order.id}>
                  <span className={`priority-chip priority-${Math.min(priority, 3)}`}>
                    P{priority}
                  </span>
                  <div className="order-main">
                    <div className="order-title">
                      <strong>{order.id}</strong>
                      {order.deadline !== undefined && (
                        <span className="order-deadline">
                          <Icon name="clock" size={11} />
                          antes de {fmtMinutes(order.deadline)}
                        </span>
                      )}
                    </div>
                    <span className="order-route">
                      {pickup?.name ?? order.pickup}
                      <Icon name="arrowRight" size={11} />
                      {dropoff?.name ?? order.dropoff}
                    </span>
                  </div>
                  <div className="order-tags">
                    {(order.requirements ?? []).map((requirement) => (
                      <span className="mini-tag mini-tag-cold" key={requirement}>
                        {requirement}
                      </span>
                    ))}
                  </div>
                </div>
              )
            })}
            {remainingOrders > 0 && (
              <p className="more-orders">+ {remainingOrders} pedidos más en el escenario</p>
            )}
          </div>
        </section>
      </div>

      <section className="insight-strip">
        <div className="insight-item">
          <span className="insight-icon">
            <Icon name="scale" size={18} />
          </span>
          <div>
            <strong>{ordersPerCourier}</strong>
            <span>pedidos por mensajero</span>
          </div>
        </div>
        <div className="insight-item">
          <span className="insight-icon">
            <Icon name="weight" size={18} />
          </span>
          <div>
            <strong>{fmtNumber(summary.totalWeightKg, 1)} kg</strong>
            <span>carga total solicitada</span>
          </div>
        </div>
        <div className="insight-item">
          <span className="insight-icon">
            <Icon name="cube" size={18} />
          </span>
          <div>
            <strong>{fmtNumber(summary.totalVolumeL, 1)} L</strong>
            <span>volumen total</span>
          </div>
        </div>
        <div className="insight-item">
          <span className="insight-icon">
            <Icon name="timer" size={18} />
          </span>
          <div>
            <strong>{summary.timeLimitMs} ms</strong>
            <span>presupuesto de búsqueda</span>
          </div>
        </div>
      </section>

      <section className="how-it-works">
        <div className="how-step">
          <span className="how-number">1</span>
          <div>
            <strong>Instantánea</strong>
            <p>
              Las matrices de tiempos y distancias ya viajan en el JSON, calculadas por el
              consumidor.
            </p>
          </div>
        </div>
        <div className="how-step">
          <span className="how-number">2</span>
          <div>
            <strong>Branch &amp; Bound</strong>
            <p>
              El motor explora asignaciones y rutas hasta demostrar el óptimo o agotar el límite.
            </p>
          </div>
        </div>
        <div className="how-step">
          <span className="how-number">3</span>
          <div>
            <strong>Resultado visual</strong>
            <p>
              Aquí verás rutas, entregas, capacidad, restricciones y la explicación del motor.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
