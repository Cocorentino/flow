param([string]$Release = (Get-Date -Format 'yyyy-MM-dd'))
$ErrorActionPreference = 'Stop'
if ($Release -notmatch '^\d{4}-\d{2}-\d{2}$') { throw 'Date de livraison invalide.' }
$project = [System.IO.Path]::GetFullPath((Split-Path $PSScriptRoot))
$destination = Split-Path $project
$version = (Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Version de livraison invalide.' }
if (!(Test-Path -LiteralPath (Join-Path $project 'dist\sw.js'))) { throw 'Compiler le projet avant de préparer les archives.' }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

# A fixed allowlist excludes private environment files, local logs, installed
# dependencies and hardware credentials even if they are present on the PC.
$folders = @('src', 'api', 'tests', 'supabase', 'firmware', 'docs', 'public', 'scripts', 'dist')
$rootFiles = @('.env.example', '.gitignore', '.nvmrc', '.prettierrc.json',
  'Demarrer-Maribor-Flow.cmd', 'index.html', 'NEXT_STEPS.md', 'package.json',
  'playwright.config.ts', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'PROGRESS.md',
  'README.md', 'tsconfig.json', 'vite.config.ts')
$files = @()
foreach ($folder in $folders) {
  $files += Get-ChildItem -LiteralPath (Join-Path $project $folder) -Recurse -File |
    Where-Object {
      $relative = $_.FullName.Substring($project.Length + 1).Replace('\', '/')
      $relative -notmatch '(^|/)(node_modules|build|\.tools|\.git|test-results|playwright-report)(/|$)' -and
      $relative -notmatch '(^|/)\.env($|\.)' -and
      $relative -notmatch '\.(log|tsbuildinfo)$' -and
      $relative -ne 'firmware/config/flow_config.h'
    }
}
foreach ($file in $rootFiles) { $files += Get-Item -LiteralPath (Join-Path $project $file) }

function Write-Archive([string]$Path, [object[]]$Files, [string]$Base, [string]$Prefix) {
  if (Test-Path -LiteralPath $Path) { throw ('Archive existante conservée : ' + $Path) }
  $archive = [System.IO.Compression.ZipFile]::Open($Path, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($file in ($Files | Sort-Object FullName)) {
      $relative = $file.FullName.Substring($Base.Length + 1).Replace('\', '/')
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName,
        ($Prefix + $relative), [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $archive.Dispose() }
  $hash = Get-FileHash -LiteralPath $Path -Algorithm SHA256
  Write-Output ($hash.Hash + '  ' + [System.IO.Path]::GetFileName($Path))
}

$bundle = Join-Path $destination ('Maribor_Flow_Livraison_v' + $version + '_' + $Release + '.zip')
$pwa = Join-Path $destination ('Maribor_Flow_PWA_v' + $version + '_' + $Release + '.zip')
Write-Archive $bundle $files $project 'maribor-flow/'
$dist = Join-Path $project 'dist'
Write-Archive $pwa @(Get-ChildItem -LiteralPath $dist -Recurse -File) $dist ''
