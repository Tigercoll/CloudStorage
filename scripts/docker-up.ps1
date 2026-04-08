param(
  [switch]$NoBuild,
  [switch]$Foreground
)

$ErrorActionPreference = 'Stop'

function Write-Step([string]$Message) {
  Write-Host "[CloudStorage] $Message" -ForegroundColor Cyan
}

function Require-Command([string]$Name) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "未找到必需命令：$Name"
  }
}

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$StorageDir = Join-Path $ProjectRoot 'data\storage'

Require-Command 'docker'

Write-Step '检查 Docker Compose...'
docker compose version | Out-Null

if (-not (Test-Path $StorageDir)) {
  Write-Step "创建存储目录：$StorageDir"
  New-Item -ItemType Directory -Path $StorageDir -Force | Out-Null
}

Write-Step "项目根目录：$ProjectRoot"
if (Test-Path (Join-Path $ProjectRoot '.env')) {
  Write-Step '检测到 .env，将优先使用当前配置。'
} elseif (Test-Path (Join-Path $ProjectRoot '.env.example')) {
  Write-Step '未检测到 .env，将按 .env.example 启动默认配置。'
}

Push-Location $ProjectRoot
try {
  $Args = @('compose', 'up')
  if (-not $NoBuild) {
    $Args += '--build'
  }
  if (-not $Foreground) {
    $Args += '-d'
  }

  Write-Step "执行：docker $($Args -join ' ')"
  & docker @Args

  Write-Host ''
  Write-Host 'Docker 服务已启动。' -ForegroundColor Green
  Write-Host '用户端：http://localhost/' -ForegroundColor Yellow
  Write-Host '管理后台：http://localhost/admin/users' -ForegroundColor Yellow
  Write-Host '默认管理员账号：请查看 INITIAL_ADMIN_USERNAME / INITIAL_ADMIN_PASSWORD' -ForegroundColor Yellow
  Write-Host '健康检查命令：' -ForegroundColor Yellow
  Write-Host 'docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen(''http://127.0.0.1:8000/health'').read().decode())"' -ForegroundColor DarkYellow
}
finally {
  Pop-Location
}