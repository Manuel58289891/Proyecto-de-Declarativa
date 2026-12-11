# Proyecto de Declarativa · Traelo Intelligence

Motor declarativo en Haskell que asigna pedidos a mensajeros y optimiza sus rutas,
con una interfaz web para probarlo.

## Estructura

```
apps/
  motor/       motor en Haskell (API HTTP y simulador)
  frontend/    interfaz web de pruebas (React + Vite)
documentacion/
  motor.md     cómo funciona, API, simulador y programación declarativa
  frontend.md  cómo usar la interfaz para probar
  uso-de-ia.md uso de la IA en el proyecto
```

## Arranque rápido

Requisitos: GHCup con Stack y Node.js 20 o superior.

1. Compila el motor desde `apps/motor`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\compilar.ps1
   ```

2. Instala las dependencias de la interfaz desde `apps/frontend`:

   ```powershell
   npm install
   ```

3. Arranca todo desde `apps/frontend`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\iniciar-laboratorio.ps1
   ```

## Documentación

- [Motor](documentacion/motor.md)
- [Interfaz de pruebas](documentacion/frontend.md)
- [Uso de la IA](documentacion/uso-de-ia.md)
