<#
.SYNOPSIS
  Registra (o quita) una tarea diaria que refresca los datos de empleo-it-canarias.

.DESCRIPTION
  La app es una foto fija: sin esto, las convocatorias envejecen hasta que
  alguien ejecuta `npm run ingest`. La tarea corre `npm run refresh` (ingesta +
  build) y deja el registro en logs/refresh.log.

  No se ejecuta sola desde el agente: requiere que la persona la instale.
  No necesita administrador: se registra en el usuario actual.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/install-task.ps1
  powershell -ExecutionPolicy Bypass -File scripts/install-task.ps1 -Hour 7 -Minute 30
  powershell -ExecutionPolicy Bypass -File scripts/install-task.ps1 -Uninstall
#>
[CmdletBinding()]
param(
  [int]$Hour = 8,
  [int]$Minute = 0,
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$taskName = 'EmpleoITCanarias-Refresh'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'

if ($Uninstall) {
  if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Host "Tarea '$taskName' eliminada."
  } else {
    Write-Host "La tarea '$taskName' no existía."
  }
  return
}

if (-not (Test-Path (Join-Path $root 'package.json'))) {
  throw "No encuentro package.json en $root. Ejecuta el script desde el repositorio."
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logFile = Join-Path $logDir 'refresh.log'
# La redireccion la hace cmd.exe, no PowerShell: asi el registro queda en UTF-8
# y los `npm notice` (stderr) no aparecen como falsos NativeCommandError.
$command = "Set-Location -LiteralPath '$root'; Add-Content -LiteralPath '$logFile' -Encoding UTF8 ('=== ' + (Get-Date -Format s)); cmd.exe /d /c 'npm run refresh >> ""$logFile"" 2>&1'"

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -Command `"$command`"" `
  -WorkingDirectory $root

$trigger = New-ScheduledTaskTrigger -Daily -At (Get-Date -Hour $Hour -Minute $Minute -Second 0)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopOnIdleEnd `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1) -MultipleInstances IgnoreNew

if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
}

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings `
  -Description 'Refresca las convocatorias TIC (BOE, BOC, Cabildo y BOP) y reconstruye la app.' | Out-Null

Write-Host "Tarea '$taskName' registrada: todos los días a las $('{0:D2}:{1:D2}' -f $Hour, $Minute)."
Write-Host "Registro: $logFile"
Write-Host "Ejecutar ahora:  Start-ScheduledTask -TaskName $taskName"
Write-Host "Quitar:          powershell -ExecutionPolicy Bypass -File scripts/install-task.ps1 -Uninstall"
