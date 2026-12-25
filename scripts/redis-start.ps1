# Starts Memurai (Redis-compatible) for local development, reachable only from this computer.
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'Memurai-portable'
$bin = Join-Path $root 'Memurai'
$data = Join-Path $root 'data'

if (-not (Test-Path (Join-Path $bin 'memurai.exe'))) {
    Write-Host "Memurai was not found in $bin. See 'Redis setup' in README.md."
    exit 1
}
if (Get-NetTCPConnection -State Listen -LocalPort 6379 -ErrorAction SilentlyContinue) {
    Write-Host 'Port 6379 is already in use, so Redis is probably running.'
} else {
    New-Item -ItemType Directory -Force $data | Out-Null
    $options = '--bind 127.0.0.1 --port 6379 --protected-mode yes --maxmemory 128mb --maxmemory-policy allkeys-lru --save "" --appendonly no --logfile memurai.log'
    Start-Process (Join-Path $bin 'memurai.exe') -ArgumentList $options -WorkingDirectory $data -WindowStyle Hidden
    Start-Sleep -Seconds 2
}
$reply = & (Join-Path $bin 'memurai-cli.exe') -h 127.0.0.1 ping
Write-Host "Redis replied: $reply"
if ($reply -ne 'PONG') { exit 1 }
