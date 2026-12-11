import { useId, useMemo } from 'react'
import type { CSSProperties } from 'react'
import type { Location, OptimizeRequest, OptimizeResponse, RouteVisit } from '../lib/types'
import { findCourier, locationPoint, unassignedOrderIds } from '../lib/request'
import { routeColor } from '../lib/colors'
import { fmtMeters, fmtMinutes } from '../lib/format'
import { Icon } from './Icon'

interface MapViewProps {
  request: OptimizeRequest | null
  result?: OptimizeResponse | null
  selectedCourier?: string | null
  onSelectCourier?: (courierId: string | null) => void
}

const MAP_WIDTH = 760
const MAP_HEIGHT = 470
const MAP_PAD_X = 48
const MAP_PAD_Y = 42

interface Point {
  x: number
  y: number
}

interface Projection {
  project: (point: Point) => Point
  projectX: (x: number) => number
  projectY: (y: number) => number
  scale: number
  minX: number
  maxX: number
  minY: number
  maxY: number
}

function buildProjection(locations: Location[]): Projection {
  const points = locations.map(locationPoint)
  let minX = points.length ? Math.min(...points.map((point) => point.x)) : 0
  let maxX = points.length ? Math.max(...points.map((point) => point.x)) : 12
  let minY = points.length ? Math.min(...points.map((point) => point.y)) : 0
  let maxY = points.length ? Math.max(...points.map((point) => point.y)) : 12

  if (maxX - minX < 1) {
    minX -= 1
    maxX += 1
  }
  if (maxY - minY < 1) {
    minY -= 1
    maxY += 1
  }

  const padX = Math.max((maxX - minX) * 0.08, 0.4)
  const padY = Math.max((maxY - minY) * 0.08, 0.4)
  minX -= padX
  maxX += padX
  minY -= padY
  maxY += padY

  const spanX = maxX - minX
  const spanY = maxY - minY
  const plotWidth = MAP_WIDTH - MAP_PAD_X * 2
  const plotHeight = MAP_HEIGHT - MAP_PAD_Y * 2
  const scale = Math.min(plotWidth / spanX, plotHeight / spanY)
  const offsetX = MAP_PAD_X + (plotWidth - spanX * scale) / 2
  const offsetY = MAP_PAD_Y + (plotHeight - spanY * scale) / 2

  const projectX = (x: number) => offsetX + (x - minX) * scale
  const projectY = (y: number) => MAP_HEIGHT - offsetY - (y - minY) * scale

  return {
    project: (point) => ({ x: projectX(point.x), y: projectY(point.y) }),
    projectX,
    projectY,
    scale,
    minX,
    maxX,
    minY,
    maxY,
  }
}

interface ProjectedVisit {
  visit: RouteVisit
  point: Point
}

export function MapView({
  request,
  result,
  selectedCourier,
  onSelectCourier,
}: MapViewProps) {
  const gridId = useId().replace(/[:]/g, '')
  const projection = useMemo(
    () => buildProjection(request?.locations ?? []),
    [request],
  )
  const locations = useMemo(() => request?.locations ?? [], [request])
  const locationMap = useMemo(
    () => new Map(locations.map((location) => [location.id, location])),
    [locations],
  )
  const unassignedLocations = useMemo(
    () =>
      result && request
        ? unassignedOrderIds(
            request,
            result.unassigned.map((order) => order.orderId),
          )
        : new Set<string>(),
    [request, result],
  )

  const routes = useMemo(() => {
    if (!request || !result) return []
    return result.assignments.map((assignment, routeIndex) => {
      const courier = findCourier(request, assignment.courierId)
      const startLocation = courier ? locationMap.get(courier.location) : undefined
      const start = startLocation ? projection.project(locationPoint(startLocation)) : null
      const visits: ProjectedVisit[] = assignment.route.flatMap((visit) => {
        const location = locationMap.get(visit.locationId)
        if (!location) return []
        return [{ visit, point: projection.project(locationPoint(location)) }]
      })
      const points = start ? [start, ...visits.map((item) => item.point)] : visits.map((item) => item.point)
      return {
        assignment,
        routeIndex,
        color: routeColor(routeIndex),
        points,
        visits,
        start,
      }
    })
  }, [request, result, projection, locationMap])

  const gridLines = useMemo(() => {
    const step = 2
    const vertical: number[] = []
    const horizontal: number[] = []
    for (let x = Math.ceil(projection.minX / step) * step; x <= projection.maxX; x += step) {
      vertical.push(x)
    }
    for (let y = Math.ceil(projection.minY / step) * step; y <= projection.maxY; y += step) {
      horizontal.push(y)
    }
    return { vertical, horizontal }
  }, [projection])

  const scaleKm = useMemo(() => {
    if (projection.scale <= 0) return 1
    const candidates = [0.5, 1, 2, 5, 10, 20]
    return candidates.find((value) => value * projection.scale >= 45) ?? 20
  }, [projection.scale])

  const worldWidth = projection.maxX - projection.minX
  const worldHeight = projection.maxY - projection.minY

  if (!request || locations.length === 0) {
    return (
      <div className="map-empty">
        <Icon name="map" size={28} />
        <strong>Sin ubicaciones para dibujar</strong>
        <span>Corrige el JSON del escenario para ver el mapa.</span>
      </div>
    )
  }

  return (
    <div className="map-shell">
      <div className="map-canvas-wrap">
        <svg
          className="map-canvas"
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          role="img"
          aria-label="Mapa del escenario de reparto"
        >
          <defs>
            <pattern
              id={`dot-grid-${gridId}`}
              width="26"
              height="26"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1" cy="1" r="1" fill="#d5e2dc" />
            </pattern>
            <linearGradient id={`map-fade-${gridId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbfdfc" />
              <stop offset="100%" stopColor="#f3f8f5" />
            </linearGradient>
          </defs>

          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill={`url(#map-fade-${gridId})`} />
          <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill={`url(#dot-grid-${gridId})`} opacity="0.55" />

          <g className="map-grid">
            {gridLines.vertical.map((x) => (
              <line
                key={`v-${x}`}
                x1={projection.projectX(x)}
                y1={MAP_PAD_Y - 10}
                x2={projection.projectX(x)}
                y2={MAP_HEIGHT - MAP_PAD_Y + 10}
                stroke="#dce8e2"
                strokeWidth="1"
              />
            ))}
            {gridLines.horizontal.map((y) => (
              <line
                key={`h-${y}`}
                x1={MAP_PAD_X - 10}
                y1={projection.projectY(y)}
                x2={MAP_WIDTH - MAP_PAD_X + 10}
                y2={projection.projectY(y)}
                stroke="#dce8e2"
                strokeWidth="1"
              />
            ))}
          </g>

          <text x={MAP_PAD_X - 12} y={26} className="map-caption">
            MAPA SINTÉTICO · {worldWidth.toFixed(1)} × {worldHeight.toFixed(1)} km
          </text>

          {[...unassignedLocations].map((locationId) => {
            const location = locationMap.get(locationId)
            if (!location) return null
            const point = projection.project(locationPoint(location))
            return (
              <circle
                key={`unassigned-${locationId}`}
                cx={point.x}
                cy={point.y}
                r="14"
                fill="none"
                stroke="#dc2626"
                strokeWidth="1.6"
                strokeDasharray="3 3"
                opacity="0.85"
              />
            )
          })}

          {routes.map(({ assignment, routeIndex, color, points, visits, start }) => {
            const dimmed = Boolean(selectedCourier && selectedCourier !== assignment.courierId)
            const selected = selectedCourier === assignment.courierId
            const path = points.map((point) => `${point.x},${point.y}`).join(' ')
            const opacity = dimmed ? 0.12 : 1
            return (
              <g
                key={assignment.courierId}
                className="route-layer"
                style={{ opacity }}
              >
                {start && (
                  <circle
                    cx={start.x}
                    cy={start.y}
                    r={selected ? 13 : 11}
                    fill="none"
                    stroke={color}
                    strokeWidth={selected ? 3 : 2}
                    opacity="0.9"
                  />
                )}
                <polyline
                  points={path}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  opacity="0.9"
                />
                <polyline
                  className="route-line"
                  points={path}
                  fill="none"
                  stroke={color}
                  strokeWidth={selected ? 4.5 : 3.2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  pathLength={100}
                  style={{ animationDelay: `${routeIndex * 80}ms` }}
                />
                {visits.map(({ visit, point }, visitIndex) => {
                  const angle = routeIndex * 1.9 + visitIndex * 2.6 - Math.PI / 2
                  const radius = 12 + (routeIndex % 3) * 2.5
                  const badgeX = point.x + Math.cos(angle) * radius
                  const badgeY = point.y + Math.sin(angle) * radius
                  const isPickup = visit.type === 'pickup'
                  return (
                    <g key={`${assignment.courierId}-${visit.orderId}-${visit.type}-${visitIndex}`}>
                      <line
                        x1={point.x}
                        y1={point.y}
                        x2={badgeX}
                        y2={badgeY}
                        stroke={color}
                        strokeWidth="1"
                        opacity="0.55"
                      />
                      <circle
                        cx={badgeX}
                        cy={badgeY}
                        r={selected ? 9 : 8}
                        fill={isPickup ? '#fff' : color}
                        stroke={isPickup ? color : '#fff'}
                        strokeWidth="2"
                      />
                      <text
                        x={badgeX}
                        y={badgeY + 3.2}
                        textAnchor="middle"
                        className="map-stop-number"
                        fill={isPickup ? color : '#fff'}
                      >
                        {visitIndex + 1}
                      </text>
                      <title>
                        {isPickup ? 'Recogida' : 'Entrega'} {visit.orderId} ·{' '}
                        {visit.locationId} · llega t+{visit.arrival} min
                      </title>
                    </g>
                  )
                })}
                <title>
                  Ruta de {assignment.courierId}: {assignment.route.length} paradas ·{' '}
                  {fmtMeters(assignment.totalDistanceM)} · termina en{' '}
                  {fmtMinutes(assignment.finishAt)}
                </title>
              </g>
            )
          })}

          {locations.map((location) => {
            const point = projection.project(locationPoint(location))
            const kind = location.kind ?? 'otro'
            const label = location.id
            if (kind === 'establecimiento') {
              return (
                <g
                  key={location.id}
                  className="map-marker"
                  transform={`translate(${point.x} ${point.y})`}
                >
                  <rect
                    x="-8.5"
                    y="-8.5"
                    width="17"
                    height="17"
                    rx="5"
                    fill="#f97316"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text x="0" y="3.2" textAnchor="middle" className="map-marker-letter">
                    R
                  </text>
                  <text x="0" y="21" textAnchor="middle" className="map-label">
                    {label}
                  </text>
                  <title>{location.name ?? location.id} · establecimiento</title>
                </g>
              )
            }
            if (kind === 'cliente') {
              return (
                <g
                  key={location.id}
                  className="map-marker"
                  transform={`translate(${point.x} ${point.y})`}
                >
                  <circle r="7" fill="#2563eb" stroke="#ffffff" strokeWidth="2" />
                  <circle r="2.1" fill="#ffffff" />
                  <text x="0" y="20" textAnchor="middle" className="map-label">
                    {label}
                  </text>
                  <title>{location.name ?? location.id} · cliente</title>
                </g>
              )
            }
            if (kind === 'posicion-mensajero') {
              return (
                <g
                  key={location.id}
                  className="map-marker"
                  transform={`translate(${point.x} ${point.y})`}
                >
                  <circle r="8" fill="#10231f" stroke="#ffffff" strokeWidth="2" />
                  <text x="0" y="3" textAnchor="middle" className="map-marker-letter">
                    M
                  </text>
                  <text x="0" y="21" textAnchor="middle" className="map-label">
                    {label}
                  </text>
                  <title>{location.name ?? location.id} · posición de mensajero</title>
                </g>
              )
            }
            return (
              <g
                key={location.id}
                className="map-marker"
                transform={`translate(${point.x} ${point.y})`}
              >
                <rect
                  x="-6"
                  y="-6"
                  width="12"
                  height="12"
                  rx="2"
                  fill="#64748b"
                  stroke="#ffffff"
                  strokeWidth="2"
                  transform="rotate(45)"
                />
                <text x="0" y="20" textAnchor="middle" className="map-label">
                  {label}
                </text>
                <title>{location.name ?? location.id}</title>
              </g>
            )
          })}

          <g transform={`translate(${MAP_WIDTH - 130} ${MAP_HEIGHT - 22})`}>
            <line x1="0" y1="0" x2={scaleKm * projection.scale} y2="0" stroke="#54655f" strokeWidth="2" />
            <line x1="0" y1="-4" x2="0" y2="4" stroke="#54655f" strokeWidth="2" />
            <line
              x1={scaleKm * projection.scale}
              y1="-4"
              x2={scaleKm * projection.scale}
              y2="4"
              stroke="#54655f"
              strokeWidth="2"
            />
            <text
              x={(scaleKm * projection.scale) / 2}
              y="-8"
              textAnchor="middle"
              className="map-scale-label"
            >
              {scaleKm} km
            </text>
          </g>

          <g transform={`translate(${MAP_WIDTH - 32} 32)`} className="map-compass">
            <circle r="14" fill="#ffffff" stroke="#dce8e2" />
            <path d="M0 -8 3 3 0 1 -3 3Z" fill="#10231f" />
            <text x="0" y="-18" textAnchor="middle" className="map-scale-label">
              N
            </text>
          </g>
        </svg>

        {result && (
          <div className="map-route-count">
            <Icon name="route" size={14} />
            {result.assignments.length} rutas · {result.unassigned.length} sin asignar
          </div>
        )}
      </div>

      <div className="map-legend">
        <div className="map-legend-group">
          <span className="legend-location">
            <span className="legend-restaurant">R</span>
            Establecimiento
          </span>
          <span className="legend-location">
            <span className="legend-client" />
            Cliente
          </span>
          <span className="legend-location">
            <span className="legend-courier">M</span>
            Mensajero
          </span>
          {result && result.unassigned.length > 0 && (
            <span className="legend-location">
              <span className="legend-unassigned" />
              Sin asignar
            </span>
          )}
        </div>

        {result && result.assignments.length > 0 && (
          <div className="route-legend">
            {result.assignments.map((assignment, index) => {
              const color = routeColor(index)
              const isSelected = selectedCourier === assignment.courierId
              const isDimmed = Boolean(selectedCourier && !isSelected)
              const style = { '--route-color': color } as CSSProperties
              return (
                <button
                  key={assignment.courierId}
                  type="button"
                  className={`route-chip ${isSelected ? 'is-selected' : ''} ${
                    isDimmed ? 'is-dimmed' : ''
                  }`}
                  style={style}
                  onClick={() =>
                    onSelectCourier?.(isSelected ? null : assignment.courierId)
                  }
                  aria-pressed={isSelected}
                >
                  <span className="route-chip-dot" />
                  <span className="route-chip-copy">
                    <strong>{assignment.courierId}</strong>
                    <small>
                      {assignment.inProgressOrders.length > 0
                        ? `${assignment.newOrders.length} nuevos + ${assignment.inProgressOrders.length} en curso`
                        : `${assignment.newOrders.length} pedidos`}{' '}
                      · {fmtMinutes(assignment.finishAt)}
                    </small>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
