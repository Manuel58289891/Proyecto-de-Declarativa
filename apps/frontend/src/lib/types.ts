/** Contrato JSON del motor Traelo Intelligence (POST /optimize). */

export type CourierStatus = 'available' | 'busy' | 'offline'
export type Stage = 'accepted' | 'picked_up'
export type StopType = 'pickup' | 'dropoff'

export interface Location {
  id: string
  name?: string
  kind?: string
  lat?: number
  lon?: number
}

export interface Order {
  id: string
  pickup: string
  dropoff: string
  weightKg?: number
  volumeL?: number
  priority?: number
  readyAt?: number
  deadline?: number
  requirements?: string[]
  products?: string[]
}

export interface InProgress {
  orderId: string
  stage: Stage
}

export interface Courier {
  id: string
  location: string
  status?: CourierStatus
  availableAt?: number
  maxOrders: number
  maxWeightKg: number
  maxVolumeL: number
  capabilities?: string[]
  inProgress?: InProgress[]
}

export interface EngineConfig {
  timeLimitMs?: number
  latePenaltyPerMinute?: number
  unassignedPenalty?: number
  maxOrdersPerCourier?: number | null
  serviceMinutes?: number
}

export interface OptimizeRequest {
  locations: Location[]
  timeMatrix: number[][]
  distanceMatrix: number[][]
  couriers: Courier[]
  orders: Order[]
  config?: EngineConfig
}

/* ------------------------------------------------------------------ */
/* Respuesta                                                           */
/* ------------------------------------------------------------------ */

export interface RouteVisit {
  type: StopType
  orderId: string
  locationId: string
  arrival: number
  serviceStart: number
  departure: number
  waitMinutes: number
  cumulativeDistanceM: number
  loadAfter: number
}

export interface CapacityUsed {
  maxSimultaneousOrders: number
  maxOrders: number
  maxWeightKg: number
  weightCapacityKg: number
  maxVolumeL: number
  volumeCapacityL: number
}

export interface Delivery {
  orderId: string
  deliveredAt: number
  deadline: number | null
  lateMinutes: number
}

export interface ConstraintCheck {
  name: string
  ok: boolean
  detail: string
}

export interface Assignment {
  courierId: string
  newOrders: string[]
  inProgressOrders: string[]
  route: RouteVisit[]
  pickupOrder: string[]
  deliveryOrder: string[]
  totalDistanceM: number
  startAt: number
  finishAt: number
  totalMinutes: number
  logisticCost: number
  capacityUsed: CapacityUsed
  deliveries: Delivery[]
  constraints: ConstraintCheck[]
}

export interface UnassignedOrder {
  orderId: string
  reasons: string[]
}

export interface Metrics {
  servedOrders: number
  totalOrders: number
  avgDeliveryMinutes: number
  maxDeliveryMinutes: number
  totalDistanceKm: number
  lateOrders: number
  totalLatenessMinutes: number
  loadStdDev: number
  capacityUtilization: number
  cost: number
}

export interface SearchStats {
  algorithm: string
  nodesExplored: number
  improvements: number
  elapsedMs: number
}

export interface CourierAnalysis {
  courierId: string
  status: CourierStatus
  activeOrders: number
  remainingSlots: number
  remainingWeightKg: number
  remainingVolumeL: number
  compatibleOrders: string[]
}

export interface OrderAnalysis {
  orderId: string
  compatibleCouriers: string[]
  directDistanceM: number
  directMinutes: number
  closestCourier: string | null
  earliestPossibleDelivery: number | null
  estimatedCost: number
}

export interface OptimizeResponse {
  status: 'optimal' | 'time_limit_reached'
  provenOptimal: boolean
  objective: {
    cost: number
    makespanMinutes: number
  }
  assignments: Assignment[]
  unassigned: UnassignedOrder[]
  metrics: Metrics
  search: SearchStats
  justification: string[]
  analysis: {
    couriers: CourierAnalysis[]
    orders: OrderAnalysis[]
  }
}

export interface ApiErrorBody {
  error?: string
  details?: string[]
}

/* ------------------------------------------------------------------ */
/* Estado de la interfaz                                               */
/* ------------------------------------------------------------------ */

export type HealthStatus = 'checking' | 'online' | 'offline'
export type EditorTab = 'presets' | 'generator' | 'json'
export type ResultTab = 'map' | 'routes' | 'analysis' | 'json'
export type ScenarioKind = 'preset' | 'generated' | 'custom'

export interface ScenarioInfo {
  key: string
  title: string
  goal: string
  kind: ScenarioKind
  tag?: string
}

export interface GeneratorOptions {
  seed: number
  restaurants: number
  couriers: number
  orders: number
  timeLimitMs: number
  area: 'centro' | 'ciudad' | 'amplia'
  variedVehicles: boolean
  variedPriorities: boolean
  coldChain: boolean
  includeInProgress: boolean
  serviceMinutes: number
}

export interface ResultMeta {
  httpStatus: number
  elapsedMs: number
  raw: string
  request: OptimizeRequest
  baseUrl: string
  receivedAt: number
}

export interface EngineErrorState {
  title: string
  message: string
  details: string[]
  status?: number
  kind: 'network' | 'http' | 'parse' | 'aborted'
  raw?: string
}

export interface RequestSummary {
  locations: number
  restaurants: number
  clients: number
  courierPositions: number
  couriers: number
  orders: number
  availableCouriers: number
  busyCouriers: number
  offlineCouriers: number
  highPriority: number
  coldOrders: number
  matrixSize: number
  timeLimitMs: number
  serviceMinutes: number
  totalWeightKg: number
  totalVolumeL: number
}
