# Traelo Intelligence

Motor declarativo en Haskell para **asignar pedidos a mensajeros** y **optimizar sus rutas** de recogida y entrega. Es el proyecto de Programación Declarativa basado en la propuesta *Traelo Intelligence*.

El backend de Tráelo (Node.js) le envía al motor la situación actual por HTTP. El motor responde con la distribución de pedidos y la ruta de cada mensajero. El backend sigue siendo el responsable de validar y confirmar las asignaciones.

## Estructura

| Módulo (propuesta) | Archivo |
|---|---|
| Data & Domain Modeling (5.1) | `src/Traelo/Types.hs` (contrato JSON), `src/Traelo/Problem.hs`, `src/Traelo/Validation.hs` |
| Logistics Analysis Engine (5.2) | `src/Traelo/Analysis.hs` |
| Assignment Optimization Engine (6, 8, 9) | `src/Traelo/Assignment.hs`, `src/Traelo/Engine.hs` |
| Route Optimization Engine (7) | `src/Traelo/Route.hs` |
| Simulation & Evaluation Engine (11) | `src/Traelo/Simulation.hs`, `src/Traelo/Baselines.hs`, `src/Traelo/Metrics.hs`, `app/simulator/Main.hs` |
| API HTTP (12) | `app/server/Main.hs`, `src/Traelo/Response.hs` |

## Cómo funciona

**Objetivo:** que los clientes reciban sus pedidos lo más rápido posible. El coste de una solución se calcula así:

```
Σ prioridad × minutoDeEntrega                         (entregas rápidas, prioridad como peso)
+ Σ latePenalty × prioridad × minutosDeRetraso        (tiempo máximo = restricción blanda)
+ Σ unassignedPenalty × prioridad                     (pedidos no atendidos)
```

El **equilibrio de carga** es un criterio secundario. Solo desempata entre soluciones de igual coste, y gana la que termina antes (*makespan*).

**Branch & Bound en dos niveles** (sección 8 de la propuesta):

1. **Asignación** (`Assignment.hs`). Cada nivel del árbol decide qué hacer con un pedido: dárselo a un mensajero compatible o dejarlo sin asignar. Cada opción se evalúa con la **ruta óptima real** del mensajero, no con una estimación. La cota inferior es el coste actual más el coste mínimo posible de cada pedido que falta. Si esa cota no mejora la mejor solución encontrada, la rama se poda.
2. **Ruta** (`Route.hs`). Se elige parada por parada: recoger un pedido que quepa o entregar uno que va a bordo. Así la precedencia se cumple por construcción. La cota es el coste acumulado más la entrega más temprana posible de cada pedido pendiente.

**Solución de partida:** antes de buscar se calculan las tres estrategias tradicionales y la mejor sirve de cota inicial. Así, aunque se agote el tiempo, el coste nunca es peor que el de ellas.

**Límite de tiempo:** la búsqueda es una función pura que produce una **lista perezosa de eventos** ("exploré N nodos", "encontré una solución mejor"). El motor la consume hasta que se agota `timeLimitMs` y devuelve la mejor solución hallada. Si la búsqueda termina antes del límite, la solución es **óptima demostrada** (`"status": "optimal"`).

**Pedidos en curso:** quedan fijos con su mensajero. Los `picked_up` ya ocupan capacidad, y los `accepted` todavía hay que recogerlos. Los pedidos nuevos se intercalan en su ruta.

**Restricciones verificadas** (`verifyRoute`, independiente del algoritmo): precedencia, capacidad (cantidad, peso y volumen), ubicación inicial y tiempos, tiempo de preparación y tiempo máximo de entrega.

**Supuesto:** las matrices cumplen la desigualdad triangular, como ocurre con tiempos de ruta más corta. Las cotas del Branch & Bound dependen de ello.

## Dónde se ve la programación declarativa

| Concepto | Dónde | Para qué se usa |
|---|---|---|
| Tipos algebraicos | `Analysis.hs`, `data Incompatibility` | Un constructor por cada motivo de rechazo |
| Funciones puras | `Analysis.hs`, `deliveryCost` | El coste depende solo de sus argumentos |
| Listas por comprensión | `Route.hs`, `successors` | Describir las paradas posibles |
| Orden superior | `Assignment.hs`, `solutionFromRoutes` | Combinar las rutas con `map`, `sum` y `maximum` |
| Evaluación perezosa | `Assignment.hs`, `data Event` | La búsqueda se corta cuando se acaba el tiempo |
| Mónada `Either` | `Engine.hs`, `optimize` | Si la validación falla, no se busca |

La idea general es describir **qué** es una solución válida (restricciones y coste) y dejar la entrada/salida solo en los bordes del programa.

## Requisitos

- [GHCup](https://www.haskell.org/ghcup/) con **Stack**

## Compilar

Los comandos y rutas de este documento son relativos a `apps/motor`.

En Windows, usa el script. Configura Stack para usar el MSYS2 de GHCup y una carpeta temporal sin espacios, y luego compila:

```powershell
powershell -ExecutionPolicy Bypass -File .\compilar.ps1
```

La primera compilación descarga y compila unas 80 librerías, así que tarda. Las siguientes son rápidas. Si ya está configurado, basta con:

```powershell
stack build
```

## Servidor HTTP

```powershell
stack exec traelo-server
```

Escucha en `http://localhost:8080`; el puerto se cambia con la variable de entorno `PORT`.

El navegador puede llamarlo (CORS) desde `localhost` y `127.0.0.1` en cualquier puerto. Para permitir otro origen, usa la variable de entorno `CORS_ORIGIN`.

- `GET /health` responde `{"status":"ok"}`.
- `POST /optimize`: el cuerpo es la petición (ver abajo) y la respuesta trae las asignaciones y rutas.

Prueba con un ejemplo generado por el simulador:

```powershell
stack exec traelo-sim -- --export ejemplos
```

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8080/optimize -ContentType 'application/json' -InFile ejemplos/mas-pedidos.json | ConvertTo-Json -Depth 10
```

### Petición (`POST /optimize`)

Tiempos en **minutos relativos** al momento de la petición (t = 0) y distancias en **metros**.

```json
{
  "locations": [
    { "id": "rest-A", "name": "Restaurante A", "kind": "establecimiento" },
    { "id": "cli-1",  "kind": "cliente" },
    { "id": "pos-m1", "kind": "posicion-mensajero" }
  ],
  "timeMatrix":     [[0, 12, 5], [12, 0, 9], [5, 9, 0]],
  "distanceMatrix": [[0, 4200, 1800], [4200, 0, 3100], [1800, 3100, 0]],
  "couriers": [
    {
      "id": "m1",
      "location": "pos-m1",
      "status": "available",
      "availableAt": 0,
      "maxOrders": 3,
      "maxWeightKg": 15,
      "maxVolumeL": 45,
      "capabilities": ["refrigerado"],
      "inProgress": [ { "orderId": "p0", "stage": "picked_up" } ]
    }
  ],
  "orders": [
    {
      "id": "p1",
      "pickup": "rest-A",
      "dropoff": "cli-1",
      "weightKg": 2.5,
      "volumeL": 8,
      "priority": 1,
      "readyAt": 10,
      "deadline": 45,
      "requirements": [],
      "products": ["pizza"]
    }
  ],
  "config": {
    "timeLimitMs": 2000,
    "latePenaltyPerMinute": 10,
    "unassignedPenalty": 1000,
    "maxOrdersPerCourier": null,
    "serviceMinutes": 0
  }
}
```

| Campo | Significado |
|---|---|
| `locations` | El orden de la lista es el índice de filas y columnas de las matrices |
| `timeMatrix[i][j]` / `distanceMatrix[i][j]` | Minutos y metros de la ubicación *i* a la *j* (las calcula el backend) |
| `couriers[].status` | `available` recibe pedidos nuevos; `busy` solo termina los suyos; `offline` se ignora |
| `couriers[].availableAt` | Minuto en que el mensajero queda disponible |
| `couriers[].maxOrders` / `maxWeightKg` / `maxVolumeL` | Capacidad **simultánea** a bordo |
| `couriers[].capabilities` / `orders[].requirements` | Un pedido solo va a un mensajero que tenga todas sus `requirements` |
| `couriers[].inProgress` | Pedidos ya asignados: `accepted` (falta recogerlo) o `picked_up` (va a bordo). Esos pedidos también deben estar en `orders` |
| `orders[].priority` | Entero ≥ 1; es el peso en el coste |
| `orders[].readyAt` | Minuto en que el establecimiento lo tiene listo; si el mensajero llega antes, espera |
| `orders[].deadline` | Tiempo máximo de entrega (opcional); pasarse se penaliza, no se prohíbe |
| `config.maxOrdersPerCourier` | Tope opcional de pedidos **nuevos** por mensajero en una optimización |
| `config.serviceMinutes` | Minutos que toma cada recogida o entrega |

### Respuesta

```json
{
  "status": "optimal | time_limit_reached",
  "provenOptimal": true,
  "objective": { "cost": 123.4, "makespanMinutes": 41.2 },
  "assignments": [
    {
      "courierId": "m1",
      "newOrders": ["p1"],
      "inProgressOrders": ["p0"],
      "route": [ { "type": "dropoff", "orderId": "p0", "locationId": "...", "arrival": 9, "serviceStart": 9, "departure": 9, "waitMinutes": 0, "cumulativeDistanceM": 3100, "loadAfter": 0 } ],
      "pickupOrder": ["p1"],
      "deliveryOrder": ["p0", "p1"],
      "totalDistanceM": 0, "startAt": 0, "finishAt": 0, "totalMinutes": 0, "logisticCost": 0,
      "capacityUsed": { "maxSimultaneousOrders": 1, "maxOrders": 3, "maxWeightKg": 2.5, "weightCapacityKg": 15, "maxVolumeL": 8, "volumeCapacityL": 45 },
      "deliveries": [ { "orderId": "p1", "deliveredAt": 31, "deadline": 45, "lateMinutes": 0 } ],
      "constraints": [ { "name": "precedencia", "ok": true, "detail": "..." } ]
    }
  ],
  "unassigned": [ { "orderId": "p9", "reasons": ["..."] } ],
  "metrics": { "servedOrders": 1, "totalOrders": 1, "avgDeliveryMinutes": 0, "totalDistanceKm": 0, "lateOrders": 0, "...": "..." },
  "search": { "algorithm": "branch_and_bound", "nodesExplored": 0, "improvements": 0, "elapsedMs": 0 },
  "justification": ["Texto explicando la distribución elegida..."],
  "analysis": { "couriers": [ "..." ], "orders": [ "..." ] }
}
```

Errores: `400` si el JSON está mal formado y `422` si los datos son inválidos (por ejemplo, una ubicación desconocida, matrices de tamaño incorrecto o un mensajero que ya lleva a bordo más de lo que admite su vehículo). En ambos casos la respuesta incluye la lista `details` con **todos** los problemas encontrados.

## Simulador

```powershell
stack exec traelo-sim
```

Corre los 7 escenarios de la propuesta: más mensajeros que pedidos, más pedidos que mensajeros, pedidos cercanos, pedidos alejados, capacidades diferentes, prioridades diferentes y nuevos pedidos. En cada uno compara Traelo Intelligence con tres estrategias tradicionales:

- **Cola FIFO:** el pedido va al mensajero que queda libre antes (despacho por cola).
- **Más cercano:** el pedido va al mensajero más cercano al establecimiento.
- **Round-robin:** turnos fijos m1, m2, m3, …

Las estrategias tradicionales deciden pedido por pedido, y cada mensajero atiende sus pedidos de uno en uno. Los indicadores que se muestran son pedidos atendidos, entrega promedio y máxima, distancia, tardíos, retraso, desviación de carga, uso de capacidad, coste y tiempo de cálculo.

Opciones:

```powershell
stack exec traelo-sim -- --scenario capacidades --detail
```

```powershell
stack exec traelo-sim -- --seed 7 --time-limit 5000
```

`--help` muestra la lista completa.

## Cambios recientes

| Cambio | Antes | Ahora | Archivos |
|---|---|---|---|
| CORS | Un navegador no podía llamar al motor | Se permite desde `localhost`, `127.0.0.1` y `CORS_ORIGIN` | `app/server/Main.hs` |
| Solución de partida | En casos grandes podía agotarse el tiempo sin asignar ningún pedido | La búsqueda parte de la mejor estrategia tradicional | `Engine.hs`, `Assignment.hs` |
| Motivo de pedidos sin asignar | Decía que incluirlo empeoraba la solución, aunque la búsqueda no hubiera terminado | Indica cuándo se detuvo por el límite de tiempo | `Analysis.hs`, `Response.hs` |
| Carga a bordo | Se aceptaba una carga mayor que la capacidad | La validación la rechaza y `verifyRoute` revisa también la carga inicial | `Validation.hs`, `Route.hs` |

