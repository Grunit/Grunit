$ErrorActionPreference = "Stop"

$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$imageName = "nexus-android-builder:offline"

Write-Host "NEXUS DEV: подготовка локальной среды Android-сборки" -ForegroundColor Cyan
Write-Host "Для первого создания образа потребуется интернет и несколько гигабайт свободного места."
Write-Host "После установки сама сборка проектов выполняется офлайн."

$docker = Get-Command docker -ErrorAction SilentlyContinue
if (-not $docker) {
    throw "Docker не найден. Установи Docker Desktop и включи Linux containers."
}

$engine = & docker info --format '{{.OSType}}' 2>$null
if ($LASTEXITCODE -ne 0 -or $engine.Trim() -ne "linux") {
    throw "Docker Engine недоступен или работает не в режиме Linux containers. Запусти Docker Desktop и переключи движок на Linux containers."
}

& docker build --pull --tag $imageName --file (Join-Path $scriptRoot "Dockerfile.android-builder") $scriptRoot
if ($LASTEXITCODE -ne 0) {
    throw "Не удалось создать образ $imageName. Проверь подключение к интернету, свободное место и журнал Docker."
}

& docker image inspect $imageName *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Docker не подтвердил наличие образа $imageName после сборки."
}

Write-Host ""
Write-Host "Готово: $imageName" -ForegroundColor Green
Write-Host "Теперь NEXUS DEV может собирать Android-проекты в изолированном офлайн-контейнере."
