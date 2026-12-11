/** Paleta compartida por el mapa y las tarjetas de ruta. */
export const ROUTE_COLORS = [
  '#ea580c',
  '#2563eb',
  '#0d9488',
  '#7c3aed',
  '#db2777',
  '#ca8a04',
  '#0891b2',
  '#16a34a',
  '#9333ea',
  '#dc2626',
  '#475569',
  '#65a30d',
]

export function routeColor(index: number): string {
  return ROUTE_COLORS[index % ROUTE_COLORS.length]
}
