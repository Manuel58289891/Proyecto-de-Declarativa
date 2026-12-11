import type { Assignment, OptimizeRequest } from '../lib/types'
import type { CSSProperties } from 'react'
import {
  findCourier,
  findLocation,
  findOrder,
  inferVehicle,
  locationName,
} from '../lib/request'
import { fmtMeters, fmtMinutes, fmtNumber } from '../lib/format'
import { Icon } from './Icon'

interface AssignmentCardProps {
  assignment: Assignment
  request: OptimizeRequest
  color: string
  selected: boolean
  onSelect: () => void
  onFocusMap: () => void
}

export function AssignmentCard({
  assignment,
  request,
  color,
  selected,
  onSelect,
  onFocusMap,
}: AssignmentCardProps) {
  const courier = findCourier(request, assignment.courierId)
  const vehicle = courier ? inferVehicle(courier) : 'Mensajero'
  const base = courier ? findLocation(request, courier.location) : undefined
  const capacity = assignment.capacityUsed
  const orderPercent =
    capacity.maxOrders > 0
      ? Math.min(1, capacity.maxSimultaneousOrders / capacity.maxOrders)
      : 0
  const weightPercent =
    capacity.weightCapacityKg > 0
      ? Math.min(1, capacity.maxWeightKg / capacity.weightCapacityKg)
      : 0
  const volumePercent =
    capacity.volumeCapacityL > 0
      ? Math.min(1, capacity.maxVolumeL / capacity.volumeCapacityL)
      : 0

  return (
    <article
      className={`assignment-card ${selected ? 'is-selected' : ''}`}
      style={{ '--route-color': color } as CSSProperties}
    >
      <header className="assignment-head">
        <button type="button" className="assignment-identity" onClick={onSelect}>
          <span className="assignment-avatar">
            <Icon name={vehicle === 'Bicicleta' ? 'bike' : 'truck'} size={18} />
          </span>
          <span className="assignment-title">
            <span className="assignment-kicker">Mensajero</span>
            <strong>{assignment.courierId}</strong>
            <small>
              {vehicle}
              {base ? ` · ${base.name ?? base.id}` : ''}
            </small>
          </span>
        </button>

        <div className="assignment-metrics">
          <div>
            <span>Pedidos</span>
            <strong>
              {assignment.newOrders.length + assignment.inProgressOrders.length}
            </strong>
          </div>
          <div>
            <span>Distancia</span>
            <strong>{fmtMeters(assignment.totalDistanceM)}</strong>
          </div>
          <div>
            <span>Termina</span>
            <strong>{fmtMinutes(assignment.finishAt)}</strong>
          </div>
          <div>
            <span>Coste</span>
            <strong>{fmtNumber(assignment.logisticCost, 1)}</strong>
          </div>
        </div>

        <button
          type="button"
          className="button button-quiet button-small assignment-map-button"
          onClick={onFocusMap}
        >
          <Icon name="map" size={14} />
          Ver en mapa
        </button>
      </header>

      <div className="assignment-tags">
        {assignment.newOrders.map((orderId) => (
          <span className="order-tag" key={orderId}>
            <Icon name="package" size={11} />
            {orderId}
          </span>
        ))}
        {assignment.inProgressOrders.map((orderId) => (
          <span className="order-tag order-tag-progress" key={orderId}>
            <Icon name="clock" size={11} />
            {orderId} en curso
          </span>
        ))}
      </div>

      <div className="assignment-body">
        <div className="route-timeline">
          <div className="timeline-anchor">
            <span className="timeline-dot timeline-dot-start" />
            <div>
              <strong>Salida</strong>
              <span>
                {base?.name ?? courier?.location ?? 'Posición del mensajero'} · t+
                {fmtMinutes(assignment.startAt)}
              </span>
            </div>
          </div>

          {assignment.route.map((visit, index) => {
            const location = findLocation(request, visit.locationId)
            const order = findOrder(request, visit.orderId)
            const isPickup = visit.type === 'pickup'
            return (
              <div className="timeline-stop" key={`${visit.orderId}-${visit.type}-${index}`}>
                <span className="timeline-marker">{index + 1}</span>
                <div className="timeline-card">
                  <div className="timeline-card-head">
                    <span className={`stop-kind ${isPickup ? 'kind-pickup' : 'kind-dropoff'}`}>
                      <Icon
                        name={isPickup ? 'arrowUpRight' : 'arrowDownLeft'}
                        size={12}
                      />
                      {isPickup ? 'Recogida' : 'Entrega'}
                    </span>
                    <strong>{visit.orderId}</strong>
                    <span className="stop-arrival">t+{fmtNumber(visit.arrival, 1)}</span>
                  </div>
                  <div className="timeline-location">
                    <Icon name="pin" size={12} />
                    {location?.name ?? locationName(request, visit.locationId)}
                    <small>{visit.locationId}</small>
                  </div>
                  <div className="stop-facts">
                    <span>
                      <small>Servicio</small>
                      {fmtMinutes(visit.serviceStart)}
                    </span>
                    <span>
                      <small>Salida</small>
                      {fmtMinutes(visit.departure)}
                    </span>
                    <span>
                      <small>Espera</small>
                      {fmtMinutes(visit.waitMinutes)}
                    </span>
                    <span>
                      <small>Acumulado</small>
                      {fmtMeters(visit.cumulativeDistanceM)}
                    </span>
                    <span>
                      <small>A bordo</small>
                      {visit.loadAfter} ped.
                    </span>
                  </div>
                  {order && (
                    <div className="timeline-order-line">
                      {isPickup ? 'Recoge' : 'Entrega'} {order.products?.[0] ?? 'pedido'} ·{' '}
                      {fmtNumber(order.weightKg ?? 0, 1)} kg ·{' '}
                      {fmtNumber(order.volumeL ?? 0, 1)} L
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          <div className="timeline-anchor timeline-anchor-end">
            <span className="timeline-dot timeline-dot-end" />
            <div>
              <strong>Fin de ruta</strong>
              <span>
                t+{fmtMinutes(assignment.finishAt)} · {fmtMeters(assignment.totalDistanceM)} ·{' '}
                {fmtMinutes(assignment.totalMinutes)} de trabajo
              </span>
            </div>
          </div>
        </div>

        <aside className="assignment-side">
          <div className="side-block">
            <h4>Carga máxima simultánea</h4>
            <CapacityBar
              label="Pedidos"
              used={`${capacity.maxSimultaneousOrders}/${capacity.maxOrders}`}
              percent={orderPercent}
            />
            <CapacityBar
              label="Peso"
              used={`${fmtNumber(capacity.maxWeightKg, 1)}/${fmtNumber(
                capacity.weightCapacityKg,
                1,
              )} kg`}
              percent={weightPercent}
            />
            <CapacityBar
              label="Volumen"
              used={`${fmtNumber(capacity.maxVolumeL, 1)}/${fmtNumber(
                capacity.volumeCapacityL,
                1,
              )} L`}
              percent={volumePercent}
            />
          </div>

          <div className="side-block">
            <h4>Entregas</h4>
            {assignment.deliveries.length === 0 ? (
              <p className="empty-inline">Sin entregas nuevas.</p>
            ) : (
              <div className="delivery-list">
                {assignment.deliveries.map((delivery) => {
                  const order = findOrder(request, delivery.orderId)
                  const isLate = delivery.lateMinutes > 0
                  return (
                    <div className="delivery-row" key={delivery.orderId}>
                      <span className="delivery-order">
                        <strong>{delivery.orderId}</strong>
                        <small>{order ? locationName(request, order.dropoff) : ''}</small>
                      </span>
                      <span className="delivery-time">t+{fmtMinutes(delivery.deliveredAt)}</span>
                      <span className={`late-badge ${isLate ? 'is-late' : 'is-ontime'}`}>
                        {isLate ? `+${fmtMinutes(delivery.lateMinutes)}` : 'A tiempo'}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="side-block">
            <h4>Restricciones verificadas</h4>
            <div className="constraint-grid">
              {assignment.constraints.map((constraint) => {
                const softDeadline = constraint.name === 'tiempo_maximo_entrega'
                return (
                  <span
                    className={`constraint ${
                      constraint.ok ? 'is-ok' : softDeadline ? 'is-soft' : 'is-bad'
                    }`}
                    key={constraint.name}
                    title={constraint.detail}
                  >
                    <Icon name={constraint.ok ? 'check' : 'alert'} size={12} />
                    {constraint.name}
                  </span>
                )
              })}
            </div>
            {assignment.constraints.some(
              (constraint) => !constraint.ok && constraint.name === 'tiempo_maximo_entrega',
            ) && (
              <p className="constraint-note">
                El tiempo máximo es una restricción blanda: el retraso penaliza el coste,
                no invalida la ruta.
              </p>
            )}
          </div>
        </aside>
      </div>
    </article>
  )
}

function CapacityBar({
  label,
  used,
  percent,
}: {
  label: string
  used: string
  percent: number
}) {
  return (
    <div className="capacity-bar">
      <div className="capacity-bar-head">
        <span>{label}</span>
        <strong>{used}</strong>
      </div>
      <div className="capacity-track">
        <span style={{ width: `${Math.round(percent * 100)}%` }} />
      </div>
    </div>
  )
}
