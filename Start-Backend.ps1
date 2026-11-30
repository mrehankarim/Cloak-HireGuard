param([int]$Port = 8000)
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE." }
}

Invoke-Checked docker @("info", "--format", "{{.ServerVersion}}")
$containers = @(docker ps -a --format "{{.Names}}")
if ($LASTEXITCODE -ne 0) { throw "Could not list Docker containers." }
foreach ($service in @(
    @{ Name="hireguard-mongo"; Port="27017"; Image="mongo:8.0"; Storage="/data/db" },
    @{ Name="hireguard-qdrant"; Port="6333"; Image="qdrant/qdrant:v1.15.1"; Storage="/qdrant/storage" }
)) {
    $name = $service.Name
    if ($containers -contains $name) {
        Invoke-Checked docker @("start", $name)
    } else {
        $databasePort = $service.Port
        $mount = "${name}-data:" + $service.Storage
        Invoke-Checked docker @("run", "-d", "--name", $name, "-p", "127.0.0.1:${databasePort}:$databasePort", "-v", $mount, $service.Image)
    }
}

Set-Location -LiteralPath backend
$env:DEBUG = "false"
$env:PYTHONUTF8 = "1"
$python = ".\.venv\Scripts\python.exe"
if (!(Test-Path -LiteralPath $python)) { Invoke-Checked py @("-3.12", "-m", "venv", ".venv") }
& $python -c "import importlib.util,sys; sys.exit(0 if importlib.util.find_spec('pip') else 1)"
if ($LASTEXITCODE -ne 0) { Invoke-Checked $python @("-m", "ensurepip", "--upgrade") }
Invoke-Checked $python @("-m", "pip", "install", "-r", "requirements.txt")
if (!(Test-Path -LiteralPath ".env")) {
    $key = & $python -c "import secrets; print(secrets.token_urlsafe(48))"
    if ($LASTEXITCODE -ne 0 -or !$key) { throw "Could not create the signing key." }
    @("MONGODB_URI=mongodb://127.0.0.1:27017", "MONGODB_DB_NAME=hireguard", "QDRANT_CLUSTER_ENDPOINT=http://127.0.0.1:6333", "SECRET_KEY=$key") | Set-Content .env -Encoding ascii
}
Invoke-Checked $python @("seed.py")
Invoke-Checked $python @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$Port")
