import type {
  CourierAnalysis,
  CourierStatus,
  Location,
  OptimizeRequest,
  Order,
  RequestSummary,
} from './types'

const COORDINATES_RE = /\(\s*(-?\d+(?:[.,]\d+)?)\s*km\s*,\s*(-?\d+(?:[.,]\d+)?)\s*km\s*\)/i

function toNumber(raw: string): number {
  return Number.parseFloat(raw.replace(',', '.'))
}

/**
 * El simulador de Haskell guarda las coordenadas dentro del nombre
 * ("establecimiento (5.1 km, 10.9 km)"). Los ejemplos antiguos no traen
 * `lat`/`lon`, así que los recuperamos aquí para poder dibujar el mapa.
 */
export function coordinatesFromName(name?: string): { x: number; y: number } | null {
  if (!name) return null
  const match = COORDINATES_RE.exec(name)
  if (!match) return null
  const x = toNumber(match[1])
  const y = toNumber(match[2])
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x, y }
}

function hashString(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export interface Point {
  x: number
  y: number
}

export function locationPoint(location: Location): Point {
  if (Number.isFinite(location.lat) && Number.isFinite(location.lon)) {
    return { x: location.lat as number, y: location.lon as number }
  }
  const parsed = coordinatesFromName(location.name)
  if (parsed) return parsed
  const hash = hashString(location.id)
  return {
    x: (hash % 1000) / 1000 * 12,
    y: ((hash >>> 10) % 1000) / 1000 * 12,
  }
}

export function normalizeRequest(raw: OptimizeRequest): OptimizeRequest {
  const locations = Array.isArray(raw.locations)
    ? raw.locations.map((location) => {
        if (Number.isFinite(location.lat) && Number.isFinite(location.lon)) return location
        const point = coordinatesFromName(location.name)
        if (!point) return location
        return { ...location, lat: point.x, lon: point.y }
      })
    : []
  return { ...raw, locations }
}

export function isRequestShape(value: unknown): value is OptimizeRequest {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  return (
    Array.isArray(candidate.locations) &&
    Array.isArray(candidate.timeMatrix) &&
    Array.isArray(candidate.distanceMatrix) &&
    Array.isArray(candidate.couriers) &&
    Array.isArray(candidate.orders)
  )
}

export function describeJsonError(error: unknown): string {
  if (error instanceof SyntaxError) {
    return `JSON inválido: ${error.message}`
  }
  if (error instanceof Error) return error.message
  return 'No se pudo interpretar el JSON.'
}

export function parseRequestText(text: string): OptimizeRequest {
  const parsed: unknown = JSON.parse(text)
  if (!isRequestShape(parsed)) {
    throw new Error(
      'El JSON debe incluir los arreglos locations, timeMatrix, distanceMatrix, couriers y orders.',
    )
  }
  return normalizeRequest(parsed)
}

export function prettyRequest(request: OptimizeRequest): string {
  return JSON.stringify(request, null, 2)
}

export function summarizeRequest(request: OptimizeRequest): RequestSummary {
  const locations = request.locations ?? []
  const couriers = request.couriers ?? []
  const orders = request.orders ?? []
  const statuses = couriers.reduce(
    (acc, courier) => {
      const status: CourierStatus = courier.status ?? 'available'
      acc[status] += 1
      return acc
    },
    { available: 0, busy: 0, offline: 0 },
  )

  return {
    locations: locations.length,
    restaurants: locations.filter((location) => location.kind === 'establecimiento').length,
    clients: locations.filter((location) => location.kind === 'cliente').length,
    courierPositions: locations.filter(
      (location) => location.kind === 'posicion-mensajero',
    ).length,
    couriers: couriers.length,
    orders: orders.length,
    availableCouriers: statuses.available,
    busyCouriers: statuses.busy,
    offlineCouriers: statuses.offline,
    highPriority: orders.filter((order) => (order.priority ?? 1) > 1).length,
    coldOrders: orders.filter((order) => (order.requirements ?? []).length > 0).length,
    matrixSize: request.timeMatrix?.length ?? 0,
    timeLimitMs: request.config?.timeLimitMs ?? 2000,
    serviceMinutes: request.config?.serviceMinutes ?? 0,
    totalWeightKg: orders.reduce((total, order) => total + (order.weightKg ?? 0), 0),
    totalVolumeL: orders.reduce((total, order) => total + (order.volumeL ?? 0), 0),
  }
}

export function findCourier(request: OptimizeRequest, courierId: string) {
  return request.couriers.find((courier) => courier.id === courierId)
}

export function findOrder(request: OptimizeRequest, orderId: string): Order | undefined {
  return request.orders.find((order) => order.id === orderId)
}

export function findLocation(
  request: OptimizeRequest,
  locationId: string,
): Location | undefined {
  return request.locations.find((location) => location.id === locationId)
}

export function locationName(request: OptimizeRequest, locationId: string): string {
  const location = findLocation(request, locationId)
  return location?.name?.trim() || locationId
}

export function orderLabel(request: OptimizeRequest, orderId: string): string {
  const order = findOrder(request, orderId)
  if (!order) return orderId
  return `${orderId} · ${locationName(request, order.pickup)} → ${locationName(request, order.dropoff)}`
}

export function courierLabel(request: OptimizeRequest, courierId: string): string {
  const courier = findCourier(request, courierId)
  if (!courier) return courierId
  return `${courierId} · ${locationName(request, courier.location)}`
}

export function unassignedOrderIds(request: OptimizeRequest, orderIds: string[]): Set<string> {
  const orders = new Set(orderIds)
  return new Set(
    request.orders
      .filter((order) => orders.has(order.id))
      .flatMap((order) => [order.pickup, order.dropoff]),
  )
}

export function courierStatusLabel(status: CourierStatus): string {
  if (status === 'available') return 'Disponible'
  if (status === 'busy') return 'Ocupado'
  return 'Desconectado'
}

export function inferVehicle(courier: {
  maxOrders: number
  maxWeightKg: number
  maxVolumeL: number
  capabilities?: string[]
}): string {
  if (courier.maxOrders >= 5 || courier.maxWeightKg >= 40) return 'Coche'
  if (courier.maxOrders <= 1 || courier.maxWeightKg <= 6) return 'Bicicleta'
  return 'Moto'
}

export function analyzeSummary(
  couriers: CourierAnalysis[],
  ordersCount: number,
): { compatiblePairs: number; totalPairs: number } {
  const compatiblePairs = couriers.reduce(
    (total, courier) => total + courier.compatibleOrders.length,
    0,
  )
  return { compatiblePairs, totalPairs: couriers.length * ordersCount }
}
