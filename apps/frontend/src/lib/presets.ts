import type { OptimizeRequest } from './types'
import { normalizeRequest } from './request'

import alejadosJson from '../data/presets/alejados.json'
import capacidadesJson from '../data/presets/capacidades.json'
import cercanosJson from '../data/presets/cercanos.json'
import masMensajerosJson from '../data/presets/mas-mensajeros.json'
import masPedidosJson from '../data/presets/mas-pedidos.json'
import nuevosPedidosJson from '../data/presets/nuevos-pedidos.json'
import prioridadesJson from '../data/presets/prioridades.json'

export interface PresetScenario {
  key: string
  title: string
  goal: string
  tag: string
  accent: string
  request: OptimizeRequest
}

function preset(
  key: string,
  title: string,
  goal: string,
  tag: string,
  accent: string,
  raw: unknown,
): PresetScenario {
  return {
    key,
    title,
    goal,
    tag,
    accent,
    request: normalizeRequest(raw as OptimizeRequest),
  }
}

export const PRESETS: PresetScenario[] = [
  preset(
    'mas-pedidos',
    'Más pedidos que mensajeros',
    'Aprovechar la capacidad operativa de la flota',
    'Demanda',
    '#ea580c',
    masPedidosJson,
  ),
  preset(
    'mas-mensajeros',
    'Más mensajeros que pedidos',
    'Seleccionar los mensajeros más adecuados',
    'Oferta',
    '#2563eb',
    masMensajerosJson,
  ),
  preset(
    'cercanos',
    'Pedidos cercanos',
    'Evaluar agrupación y optimización de rutas',
    'Proximidad',
    '#0d9488',
    cercanosJson,
  ),
  preset(
    'alejados',
    'Pedidos alejados',
    'Evitar asignaciones poco eficientes',
    'Distancia',
    '#7c3aed',
    alejadosJson,
  ),
  preset(
    'capacidades',
    'Capacidades diferentes',
    'Comparar bicicleta, moto y coche',
    'Capacidad',
    '#db2777',
    capacidadesJson,
  ),
  preset(
    'prioridades',
    'Prioridades diferentes',
    'Respetar los tiempos de entrega urgentes',
    'Urgencia',
    '#ca8a04',
    prioridadesJson,
  ),
  preset(
    'nuevos-pedidos',
    'Nuevos pedidos',
    'Recalcular asignaciones con pedidos entrantes',
    'Tiempo real',
    '#0891b2',
    nuevosPedidosJson,
  ),
]

export const DEFAULT_PRESET = PRESETS[0]

export function getPreset(key: string): PresetScenario {
  return PRESETS.find((item) => item.key === key) ?? DEFAULT_PRESET
}

export function presetCounts(request: OptimizeRequest): {
  couriers: number
  orders: number
  locations: number
} {
  return {
    couriers: request.couriers.length,
    orders: request.orders.length,
    locations: request.locations.length,
  }
}
