$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$python = Join-Path $backend '.venv\Scripts\python.exe'
$node = 'C:\Program Files\nodejs\node.exe'

if (-not (Test-Path -LiteralPath $python)) {
    throw "Backend Python environment was not found: $python"
}
if (-not (Test-Path -LiteralPath (Join-Path $frontend 'node_modules\vite\bin\vite.js'))) {
    throw 'Frontend packages are missing. Run npm install in the frontend folder first.'
}
if (-not (Test-Path -LiteralPath $node)) {
    $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $nodeCommand) {
        throw 'Node.js was not found. Install Node.js, then run this script again.'
    }
    $node = $nodeCommand.Source
}

$backendProcess = Start-Process -FilePath $python -WorkingDirectory $backend -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000') -PassThru
$frontendProcess = Start-Process -FilePath $node -WorkingDirectory $frontend -ArgumentList @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5173', '--strictPort') -PassThru

Write-Host 'Starting MedVision AI locally...' -ForegroundColor Cyan
Write-Host 'Frontend: http://127.0.0.1:5173' -ForegroundColor Green
Write-Host 'API docs: http://127.0.0.1:8000/docs' -ForegroundColor Green
Write-Host "Backend process: $($backendProcess.Id) | Frontend process: $($frontendProcess.Id)"
