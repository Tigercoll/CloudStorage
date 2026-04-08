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
$BackendDir = Join-Path $ProjectRoot 'backend'
$FrontendDir = Join-Path $ProjectRoot 'frontend'
$VenvPython = Join-Path $BackendDir '.venv\Scripts\python.exe'

Require-Command 'python'
Require-Command 'npm'

Write-Step "项目根目录：$ProjectRoot"

if (-not (Test-Path $VenvPython)) {
  Write-Step '创建后端虚拟环境...'
  Push-Location $BackendDir
  try {
    python -m venv .venv
  }
  finally {
    Pop-Location
  }
}

Write-Step '安装后端依赖...'
Push-Location $BackendDir
try {
  & $VenvPython -m pip install --upgrade pip
  & $VenvPython -m pip install -e '.[dev]'
}
finally {
  Pop-Location
}

Write-Step '安装前端依赖...'
Push-Location $FrontendDir
try {
  npm install
}
finally {
  Pop-Location
}

Write-Host ''
Write-Host '本地开发依赖安装完成。' -ForegroundColor Green
Write-Host '后端启动命令：' -ForegroundColor Yellow
Write-Host 'cd backend' -ForegroundColor DarkYellow
Write-Host '.\.venv\Scripts\activate' -ForegroundColor DarkYellow
Write-Host 'alembic upgrade head' -ForegroundColor DarkYellow
Write-Host 'uvicorn app.main:app --reload' -ForegroundColor DarkYellow
Write-Host ''
Write-Host '前端启动命令：' -ForegroundColor Yellow
Write-Host 'cd frontend' -ForegroundColor DarkYellow
Write-Host 'npm run dev' -ForegroundColor DarkYellow