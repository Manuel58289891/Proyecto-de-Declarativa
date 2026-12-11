# Compila Traelo Intelligence desde una terminal normal de Windows.
#
# Uso:   powershell -ExecutionPolicy Bypass -File .\compilar.ps1
#
# Hace tres cosas antes de compilar:
#   1. Pone las herramientas de GHCup (ghc, stack) en el PATH de esta sesión si faltan.
#   2. Configura Stack para usar el MSYS2 que instaló GHCup (lo necesita el paquete
#      "network", que usa el servidor web). Solo se agrega una vez.
#   3. Usa una carpeta temporal sin espacios (C:\stacktmp), porque el nombre de usuario
#      tiene un espacio y eso rompe el script ./configure de "network".

$ErrorActionPreference = 'Stop'

if (-not (Get-Command stack -ErrorAction SilentlyContinue)) {
    $env:Path = "C:\ghcup\bin;$env:Path"
}

$cfgDir = Join-Path $env:APPDATA 'stack'
$cfg = Join-Path $cfgDir 'config.yaml'
New-Item -ItemType Directory -Force $cfgDir | Out-Null
$already = (Test-Path $cfg) -and (Select-String -Path $cfg -Pattern '^skip-msys' -Quiet)
if (-not $already) {
    $snippet = @'

# --- Usar el MSYS2 instalado por GHCup (necesario para paquetes con ./configure) ---
skip-msys: true
extra-path:
  - C:\ghcup\msys64\usr\bin
  - C:\ghcup\msys64\mingw64\bin
extra-include-dirs:
  - C:\ghcup\msys64\mingw64\include
extra-lib-dirs:
  - C:\ghcup\msys64\mingw64\lib
'@
    [IO.File]::AppendAllText($cfg, $snippet)   # UTF-8 sin BOM
    Write-Host "Configuración de MSYS2 agregada a $cfg"
}

New-Item -ItemType Directory -Force 'C:\stacktmp' | Out-Null
$env:TEMP = 'C:\stacktmp'
$env:TMP = 'C:\stacktmp'

Set-Location $PSScriptRoot
stack build
if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "Listo. Ejecuta:"
    Write-Host "  stack exec traelo-sim      (simulador)"
    Write-Host "  stack exec traelo-server   (API en http://localhost:8080)"
}
