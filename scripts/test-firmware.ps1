$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot
$compiler = 'C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
if (!(Test-Path -LiteralPath $compiler)) { throw 'Installer Visual Studio Build Tools C++ ou utiliser CMake avec un compilateur C99.' }
$output = Join-Path $project 'firmware\build'
New-Item -ItemType Directory -Path $output -Force | Out-Null
# Compiler invocation only; no filesystem mutation is delegated across shells.
$compile = '"' + $compiler + '" && cl /nologo /W4 /WX /D_CRT_SECURE_NO_WARNINGS /I"' + (Join-Path $project 'firmware\core') + '" "' + (Join-Path $project 'firmware\core\flow_client.c') + '" "' + (Join-Path $project 'firmware\tests\test_flow.c') + '" /Fe:flow_core_tests.exe'
Push-Location $output
try {
  & cmd.exe /d /s /c $compile
  if ($LASTEXITCODE -ne 0) { throw 'Compilation échouée.' }
  & (Join-Path $output 'flow_core_tests.exe')
  if ($LASTEXITCODE -ne 0) { throw 'Tests échoués.' }
  $decode = '"' + $compiler + '" && cl /nologo /W4 /WX /utf-8 /D_CRT_SECURE_NO_WARNINGS /I"' + (Join-Path $project 'firmware\core') + '" "' + (Join-Path $project 'firmware\core\flow_json.c') + '" "' + (Join-Path $project 'firmware\core\flow_snapshot.c') + '" "' + (Join-Path $project 'firmware\tests\test_snapshot.c') + '" /Fe:flow_snapshot_tests.exe'
  & cmd.exe /d /s /c $decode
  if ($LASTEXITCODE -ne 0) { throw 'Compilation du décodeur échouée.' }
  & (Join-Path $output 'flow_snapshot_tests.exe') (Join-Path $project 'firmware\tests\fixtures\dashboard.json')
  if ($LASTEXITCODE -ne 0) { throw 'Tests du décodeur échoués.' }
  $adapter = '"' + $compiler + '" && cl /nologo /W4 /WX /c /I"' + (Join-Path $project 'firmware\core') + '" "' + (Join-Path $project 'firmware\ports\flow_network_task.c') + '" /Fo:flow_network_task.obj'
  & cmd.exe /d /s /c $adapter
  if ($LASTEXITCODE -ne 0) { throw 'Vérification de la boucle réseau échouée.' }
} finally { Pop-Location }
