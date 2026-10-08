param(
    [ValidateSet('refresh', 'query')][string]$Action = 'query',
    [string]$Question,
    [ValidateRange(200, 3000)][int]$Budget = 800
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$cli = Join-Path $projectRoot '.tools\graphify\Scripts\graphify.exe'
if (!(Test-Path -LiteralPath $cli)) { throw 'Graphify local ausente. Consulte docs/GRAPHIFY.md.' }
Push-Location $projectRoot
try {
    if ($Action -eq 'refresh') {
        & $cli extract . --code-only --no-cluster --max-workers 2
    } else {
        if ([string]::IsNullOrWhiteSpace($Question)) { throw 'Informe -Question com um simbolo ou arquivo.' }
        & $cli query $Question --budget $Budget
    }
    if ($LASTEXITCODE -ne 0) { throw "Graphify terminou com codigo $LASTEXITCODE." }
} finally { Pop-Location }
