# Inicia el motor Haskell y la interfaz Vite en dos ventanas independientes.
# Uso: powershell -ExecutionPolicy Bypass -File .\iniciar-laboratorio.ps1
$ErrorActionPreference = 'Stop'

$frontend = $PSScriptRoot
$backend = Join-Path (Split-Path $PSScriptRoot -Parent) 'motor'
$url = 'http://localhost:5173'

if (-not (Test-Path $backend)) {
    Write-Error "No se encontro el proyecto del motor en: $backend"
    exit 1
}

Write-Host 'Iniciando Traelo Intelligence...'
Start-Process -FilePath 'powershell.exe' `
    -WorkingDirectory $backend `
    -ArgumentList '-NoExit', '-Command', 'stack exec traelo-server'

Start-Sleep -Seconds 2
Start-Process -FilePath 'powershell.exe' `
    -WorkingDirectory $frontend `
    -ArgumentList '-NoExit', '-Command', 'npm run dev'

Start-Sleep -Seconds 3
Start-Process $url

Write-Host ''
Write-Host 'Motor:   http://localhost:8080'
Write-Host "Interfaz: $url"
Write-Host 'Cierra las ventanas nuevas para detener los servidores.'
