# Traelo Intelligence · Laboratorio visual

Interfaz de pruebas para **Traelo Intelligence**, el motor declarativo en Haskell que
asigna pedidos a mensajeros y optimiza rutas. La app genera escenarios, los envía a
`POST /optimize` y presenta la respuesta del motor de forma visual.

## Qué permite probar

- **Siete escenarios del motor** exportados por el simulador de Haskell (más pedidos,
  más mensajeros, cercanos, alejados, capacidades, prioridades y nuevos pedidos).
- **Generador sintético reproducible**: semilla, restaurantes, mensajeros, pedidos,
  zona de la ciudad, flota variada, prioridades, cadena de frío, pedidos en curso,
  tiempo de servicio y límite de búsqueda.
- **Editor JSON** con validación, formateo, copia y descarga. Cualquier petición se
  puede enviar mientras respete el contrato del motor.
- **Visualización de la solución**: mapa de rutas con paradas numeradas, indicadores,
  detalle por mensajero, capacidad, entregas, restricciones verificadas, pedidos sin
  asignar, justificación del motor y análisis de compatibilidad.
- **Diagnóstico de integración**: estado de conexión con el motor, CORS, códigos
  HTTP 200/400/422, errores de red, cuerpo crudo de la respuesta y tiempos.
- **Comparación de estados**: solución óptima, límite de tiempo agotado, pedidos en
  curso y pedidos sin asignar.

## Requisitos

- Node.js 20 o superior (el proyecto se probó con Node 24).
- El servidor Haskell `traelo-server` compilado. Ver el
  [documento del motor](motor.md).

## Arranque

La forma más rápida, desde `apps/frontend`:

```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar-laboratorio.ps1
```

El script abre el motor y Vite en dos ventanas nuevas y lanza el navegador. Para
hacerlo manualmente, sigue los dos pasos siguientes.

### 1. Motor Haskell

En una terminal:

```powershell
cd "..\motor"
stack build
stack exec traelo-server
```

El motor escucha en `http://localhost:8080`. La versión incluida ya responde con
cabeceras CORS y admite el preflight `OPTIONS` que necesita el navegador.

### 2. Interfaz

En otra terminal:

```powershell
npm install
npm run dev
```

Abre `http://localhost:5173`. El campo **Motor** de la cabecera permite cambiar la URL
del backend sin recompilar. También se puede fijar una URL inicial:

```powershell
$env:VITE_API_BASE_URL = "http://localhost:8080"
npm run dev
```

La URL elegida se guarda en `localStorage`.

## Flujo de uso

1. Elige un escenario del motor, genera uno sintético o edita el JSON.
2. Pulsa **Optimizar reparto** (o **Enviar al motor** en la vista previa).
3. Revisa las pestañas **Mapa**, **Rutas**, **Análisis** y **JSON**.
4. Pulsa una ruta en la leyenda para aislarla en el mapa; en **Rutas** puedes ver
   cada parada, espera, carga a bordo y restricción verificada.

Si el motor no está arrancado, la app muestra el comando de inicio y el error de
conexión. Si el motor rechaza los datos, muestra el código HTTP y todos los detalles
de validación devueltos por el backend.

## Comandos

```powershell
npm run dev       # servidor de desarrollo Vite
npm run build     # comprobación TypeScript + build de producción
npm run preview   # sirve el build de producción
npm run lint      # Oxlint
```

## Estructura

```
src/
  App.tsx                 orquestación de estado, envío y pestañas
  components/
    ScenarioPanel.tsx     escenarios, generador y editor JSON
    Header.tsx            marca, URL del motor y estado de conexión
    PreviewView.tsx       vista previa de la instantánea
    MapView.tsx           mapa SVG, rutas y leyenda interactiva
    ResultsView.tsx       indicadores, mapa, análisis y JSON
    AssignmentCard.tsx    timeline detallado de cada mensajero
    LoadingPanel.tsx      estado de cálculo
    ErrorPanel.tsx        errores de red, validación y respuesta
  lib/
    types.ts              contrato JSON del motor
    api.ts                health check, POST /optimize y errores
    simulator.ts          generador determinista de escenarios
    presets.ts            escenarios exportados por el simulador Haskell
    request.ts            normalización, coordenadas y resumen
    format.ts             formato es-ES
  data/presets/           JSON de los siete escenarios del motor
```

## Notas de integración

- Las matrices de tiempos y distancias las calcula el consumidor; el frontend genera
  ambas localmente con el mismo supuesto del simulador (ciudad ficticia, factor de
  calle 1.3 y 25 km/h).
- Los ejemplos del motor incluyen `lat`/`lon` opcionales para dibujar el mapa. Si un
  JSON antiguo solo trae las coordenadas dentro de `name` (`(5.1 km, 10.9 km)`), el
  frontend las recupera.
- Las restricciones de tiempo máximo son **blandas**: un retraso aparece como aviso y
  penaliza el coste, pero no invalida la ruta. La interfaz lo indica explícitamente.
- La demo no guarda datos en el servidor; todo el estado vive en el navegador.
