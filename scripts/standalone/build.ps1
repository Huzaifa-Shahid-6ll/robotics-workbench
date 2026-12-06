param(
  [Parameter(Mandatory = $true)][string]$Checkout,
  [Parameter(Mandatory = $true)][string]$Tools,
  [switch]$SkipInstall,
  [switch]$Production
)
$ErrorActionPreference = 'Stop'
$rwbPin = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '../../standalone/upstream.json') | ConvertFrom-Json
$Checkout = (Resolve-Path -LiteralPath $Checkout).Path
$Tools = (Resolve-Path -LiteralPath $Tools).Path
if ((git -C $Checkout rev-parse HEAD) -ne $rwbPin.commit) { throw 'Wrong Arduino IDE revision.' }
$rwbNode = Join-Path $Tools "node-v$($rwbPin.buildNode)-win-x64"
$rwbYarn = Join-Path $Tools 'yarn.cmd'
foreach ($required in @("$rwbNode/node.exe", $rwbYarn, "$Tools/go/bin/go.exe")) {
  if (!(Test-Path -LiteralPath $required -PathType Leaf)) { throw "Missing portable build tool: $required" }
}
$rwbEnvironment = @{
  Path = "$Tools;$rwbNode;$Tools\go\bin;$env:Path"
  YARN_CACHE_FOLDER = $(if ($env:YARN_CACHE_FOLDER) { $env:YARN_CACHE_FOLDER } else { "$Tools\yarn-cache" })
  npm_config_cache = "$Tools\npm-cache"
  GOPATH = "$Tools\gopath"
  GOCACHE = "$Tools\gocache"
  npm_config_python = (Get-Command python.exe).Source
  npm_config_msvs_version = '2022'
}
$rwbPrevious = @{}
$rwbElectronPackagePath = Join-Path $Checkout 'electron-app/package.json'
$rwbOriginalElectronPackage = $null
Push-Location -LiteralPath $Checkout
try {
  foreach ($name in $rwbEnvironment.Keys) {
    $rwbPrevious[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
    [Environment]::SetEnvironmentVariable($name, $rwbEnvironment[$name], 'Process')
  }
  if ((node.exe --version) -ne "v$($rwbPin.buildNode)" -or (& $rwbYarn --version) -ne $rwbPin.yarn) {
    throw 'Portable host build tools do not match the pin.'
  }
  if (!$SkipInstall) {
    & $rwbYarn install --frozen-lockfile --non-interactive
    if ($LASTEXITCODE) { throw "Frozen Yarn install failed ($LASTEXITCODE)." }
  }
  & $rwbYarn --cwd arduino-ide-extension build
  if ($LASTEXITCODE) { throw "Arduino extension compilation failed ($LASTEXITCODE)." }
  if (!$SkipInstall) {
    & $rwbYarn --cwd electron-app rebuild
    if ($LASTEXITCODE) { throw "Electron native rebuild failed ($LASTEXITCODE)." }
  }
  if ($Production) {
    $rwbOriginalElectronPackage = [IO.File]::ReadAllBytes($rwbElectronPackagePath)
    $rwbElectronPackage = Get-Content -Raw -LiteralPath $rwbElectronPackagePath | ConvertFrom-Json
    $rwbElectronPackage.theia.frontend.config.applicationName = 'Robotics Workbench'
    $rwbElectronPackage.theia.frontend.config.electron.uriScheme = 'robotics-workbench'
    [IO.File]::WriteAllText($rwbElectronPackagePath, ($rwbElectronPackage | ConvertTo-Json -Depth 50))
    # Use the packaged layout without minifying the parity fixture on the target PC.
    & $rwbYarn --cwd electron-app build --mode development
  } else {
    & $rwbYarn --cwd electron-app build:dev
  }
  if ($LASTEXITCODE) { throw "Theia application build failed ($LASTEXITCODE)." }
} finally {
  if ($null -ne $rwbOriginalElectronPackage) {
    [IO.File]::WriteAllBytes($rwbElectronPackagePath, $rwbOriginalElectronPackage)
  }
  foreach ($name in $rwbPrevious.Keys) {
    [Environment]::SetEnvironmentVariable($name, $rwbPrevious[$name], 'Process')
  }
  Pop-Location
}
