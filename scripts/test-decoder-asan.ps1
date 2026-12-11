$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot
$compiler = 'C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
if (!(Test-Path -LiteralPath $compiler)) { throw 'Visual Studio Build Tools 2019 avec AddressSanitizer est requis.' }
$output = Join-Path $project 'firmware\build'
New-Item -ItemType Directory -Path $output -Force | Out-Null
$command = '"' + $compiler + '" && cl /nologo /W4 /WX /utf-8 /Zi /fsanitize=address /D_CRT_SECURE_NO_WARNINGS /I"' + (Join-Path $project 'firmware\core') + '" "' + (Join-Path $project 'firmware\core\flow_json.c') + '" "' + (Join-Path $project 'firmware\core\flow_snapshot.c') + '" "' + (Join-Path $project 'firmware\tests\test_snapshot.c') + '" /Fe:flow_snapshot_asan.exe && flow_snapshot_asan.exe "' + (Join-Path $project 'firmware\tests\fixtures\dashboard.json') + '"'
Push-Location $output
try {
  & cmd.exe /d /s /c $command
  if ($LASTEXITCODE -ne 0) { throw 'Vérification mémoire du décodeur échouée.' }
} finally { Pop-Location }
