import type {
  Courier,
  CourierStatus,
  GeneratorOptions,
  InProgress,
  Location,
  OptimizeRequest,
  Order,
} from './types'

/**
 * Generador reproducible de escenarios. Replica la lógica del simulador de
 * Haskell (ciudad ficticia 12x12 km, factor de calle 1.3 y 25 km/h), pero
 * produce los datos directamente en el navegador para poder experimentar sin
 * tocar el backend. Las matrices siempre cumplen el supuesto de desigualdad
 * triangular porque se derivan de distancias euclídeas.
 */

interface Random {
  next: () => number
  between: (min: number, max: number) => number
  int: (min: number, max: number) => number
  pick: <T>(items: readonly T[]) => T
  chance: (probability: number) => boolean
}

function mulberry32(seed: number): Random {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    between: (min, max) => min + next() * (max - min),
    int: (min, max) => Math.floor(min + next() * (max - min + 1)),
    pick: (items) => items[Math.floor(next() * items.length)],
    chance: (probability) => next() < probability,
  }
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

type AreaName = GeneratorOptions['area']

const AREAS: Record<AreaName, { min: number; max: number }> = {
  centro: { min: 3, max: 9 },
  ciudad: { min: 0.5, max: 11.5 },
  amplia: { min: -2.5, max: 14.5 },
}

const VEHICLES = {
  bici: { maxOrders: 1, maxWeightKg: 5, maxVolumeL: 15, capabilities: [] as string[] },
  moto: { maxOrders: 3, maxWeightKg: 15, maxVolumeL: 45, capabilities: [] as string[] },
  carro: { maxOrders: 5, maxWeightKg: 60, maxVolumeL: 200, capabilities: ['refrigerado'] },
}

type VehicleName = keyof typeof VEHICLES

const VEHICLE_SEQUENCE: VehicleName[] = ['moto', 'moto', 'bici', 'carro', 'moto', 'carro', 'bici']

const PRODUCTS = [
  'pizza',
  'sushi',
  'hamburguesa',
  'farmacia',
  'compra semanal',
  'flores',
  'café',
  'postres',
]

interface Place {
  id: string
  label: string
  kind: string
  x: number
  y: number
}

function randomPlace(
  random: Random,
  area: AreaName,
  id: string,
  label: string,
  kind: string,
): Place {
  const bounds = AREAS[area]
  return {
    id,
    label,
    kind,
    x: round1(random.between(bounds.min, bounds.max)),
    y: round1(random.between(bounds.min, bounds.max)),
  }
}

function toLocation(place: Place): Location {
  return {
    id: place.id,
    name: place.label,
    kind: place.kind,
    lat: place.x,
    lon: place.y,
  }
}

function roadKm(a: Place, b: Place): number {
  return 1.3 * Math.hypot(a.x - b.x, a.y - b.y)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}

export interface GeneratedScenario {
  request: OptimizeRequest
  title: string
  goal: string
  tag: string
}

export function generateScenario(options: GeneratorOptions): GeneratedScenario {
  const random = mulberry32(options.seed)
  const restaurantCount = clamp(options.restaurants, 1, 10)
  const courierCount = clamp(options.couriers, 1, 12)
  const orderCount = clamp(options.orders, 1, 18)
  const timeLimitMs = clamp(options.timeLimitMs, 200, 15000)
  const serviceMinutes = Math.max(0, Math.round(options.serviceMinutes))
  const area = options.area

  const restaurants: Place[] = Array.from({ length: restaurantCount }, (_, index) =>
    randomPlace(
      random,
      area,
      `rest-${index + 1}`,
      `Restaurante ${index + 1}`,
      'establecimiento',
    ),
  )

  const clientPlaces: Place[] = []
  const orders: Order[] = Array.from({ length: orderCount }, (_, index) => {
    const orderNumber = index + 1
    const client = randomPlace(
      random,
      area,
      `cli-${orderNumber}`,
      `Cliente ${orderNumber}`,
      'cliente',
    )
    clientPlaces.push(client)
    const pickup = random.pick(restaurants)
    const priority = options.variedPriorities ? random.pick([1, 1, 2, 3]) : 1
    const readyAt = random.int(0, 15)
    const slack =
      priority >= 3
        ? random.int(12, 20)
        : priority === 2
          ? random.int(20, 30)
          : random.int(26, 45)
    const isCold = options.coldChain && random.chance(0.24)
    const weightCeiling = options.variedVehicles ? 12 : 6
    const volumeCeiling = options.variedVehicles ? 35 : 18

    return {
      id: `p${orderNumber}`,
      pickup: pickup.id,
      dropoff: client.id,
      weightKg: round1(random.between(0.5, weightCeiling)),
      volumeL: round1(random.between(1, volumeCeiling)),
      priority,
      readyAt,
      deadline: readyAt + slack,
      requirements: isCold ? ['refrigerado'] : [],
      products: [random.pick(PRODUCTS)],
    }
  })

  const vehicles: VehicleName[] = Array.from({ length: courierCount }, (_, index) => {
    if (!options.variedVehicles) return 'moto'
    return VEHICLE_SEQUENCE[index % VEHICLE_SEQUENCE.length]
  })
  const hasCar = vehicles.includes('carro')
  if (options.coldChain && !hasCar) {
    // Una mochila térmica también puede acreditar la capacidad.
    vehicles[vehicles.length - 1] = 'carro'
  }
  if (options.includeInProgress) {
    // Los pedidos en curso necesitan capacidad holgada en los primeros
    // mensajeros para que el escenario siga siendo factible.
    vehicles[0] = 'moto'
    if (courierCount > 1) vehicles[1] = 'moto'
  }

  const courierPlaces: Place[] = []
  const couriers: Courier[] = Array.from({ length: courierCount }, (_, index) => {
    const courierNumber = index + 1
    const place = randomPlace(
      random,
      area,
      `pos-m${courierNumber}`,
      `Posición m${courierNumber}`,
      'posicion-mensajero',
    )
    courierPlaces.push(place)
    const vehicle = VEHICLES[vehicles[index]]
    const capabilities = [...vehicle.capabilities]
    if (
      options.coldChain &&
      capabilities.length === 0 &&
      index === courierCount - 1 &&
      !hasCar
    ) {
      capabilities.push('refrigerado')
    }
    return {
      id: `m${courierNumber}`,
      location: place.id,
      status: 'available' as CourierStatus,
      availableAt: 0,
      maxOrders: vehicle.maxOrders,
      maxWeightKg: vehicle.maxWeightKg,
      maxVolumeL: vehicle.maxVolumeL,
      capabilities,
      inProgress: [],
    }
  })

  if (options.includeInProgress && orders.length > 0) {
    const busyCouriers = Math.min(courierCount, Math.max(1, Math.min(2, orders.length)))
    for (let index = 0; index < busyCouriers; index += 1) {
      const courier = couriers[index]
      const progress: InProgress[] = [
        {
          orderId: orders[index].id,
          stage: index === 0 ? 'accepted' : 'picked_up',
        },
      ]
      courier.status = 'busy'
      courier.inProgress = progress
    }
  }

  const places = [...restaurants, ...courierPlaces, ...clientPlaces]
  const distanceMatrix = places.map((from) =>
    places.map((to) => Math.round(roadKm(from, to) * 1000)),
  )
  const timeMatrix = places.map((from, fromIndex) =>
    places.map((to, toIndex) =>
      fromIndex === toIndex ? 0 : round1((roadKm(from, to) / 25) * 60),
    ),
  )

  const request: OptimizeRequest = {
    locations: places.map(toLocation),
    timeMatrix,
    distanceMatrix,
    couriers,
    orders,
    config: {
      timeLimitMs,
      latePenaltyPerMinute: 10,
      unassignedPenalty: 1000,
      serviceMinutes,
    },
  }

  return {
    request,
    title: 'Simulación propia',
    goal: `${courierCount} mensajeros · ${orderCount} pedidos · ${restaurantCount} restaurantes`,
    tag: `Semilla ${options.seed}`,
  }
}
