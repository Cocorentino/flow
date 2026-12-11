param([switch]$NoOpen, [int]$Port = 4173)
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot
if ($Port -lt 1024 -or $Port -gt 65535) { throw 'Port local invalide.' }
$url = 'http://127.0.0.1:' + $Port
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source } else { $null }
if (!$nodePath) {
  $runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1
  if ($runtime) { $nodePath = Join-Path $runtime.InstallLocation 'dependencies\node\bin\node.exe' }
}
if (!$nodePath -or !(Test-Path -LiteralPath $nodePath)) { throw 'Node.js est nécessaire. Installer Node.js 24 puis relancer ce fichier.' }
if (!(Test-Path -LiteralPath (Join-Path $project 'dist\index.html'))) { throw 'Version compilée absente. Consulter README.md pour lancer le build.' }
$running = $false
try { $health = Invoke-RestMethod -Uri "$url/__flow_health" -TimeoutSec 2; $running = $health.app -eq 'maribor-flow' } catch {}
if (!$running) {
  try { $manifest = Invoke-RestMethod -Uri "$url/manifest.webmanifest" -TimeoutSec 2; $running = $manifest.name -eq 'Maribor Flow' } catch {}
}
if (!$running) {
  $script = Join-Path $PSScriptRoot 'serve.mjs'
  $oldPort = $env:FLOW_PORT
  try { $env:FLOW_PORT = [string]$Port; Start-Process -FilePath $nodePath -ArgumentList ('"' + $script + '"') -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardOutput (Join-Path $project 'server.log') -RedirectStandardError (Join-Path $project 'server-error.log') | Out-Null } finally { $env:FLOW_PORT = $oldPort }
  $deadline = (Get-Date).AddSeconds(8)
  do { Start-Sleep -Milliseconds 200; try { $health = Invoke-RestMethod -Uri "$url/__flow_health" -TimeoutSec 1; $running = $health.app -eq 'maribor-flow' } catch {} } while (!$running -and (Get-Date) -lt $deadline)
  if (!$running) { throw ('Le serveur ne démarre pas. Le port ' + $Port + ' est peut-être déjà occupé ; consulter server-error.log.') }
}
if (!$NoOpen) { Start-Process $url }
Write-Output ('Maribor Flow prêt : ' + $url)
