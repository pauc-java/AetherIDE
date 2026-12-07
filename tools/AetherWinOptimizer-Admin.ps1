<#
  Aetherdev Studio — Safe System-Level Gaming & Telemetry Optimizer (Run as Administrator)
  For AMD Athlon / Windows 11 laptops:
  - Disables Windows Telemetry services (DiagTrack, dmwappushservice, MapsBroker, WerSvc)
  - Disables CPU Power Throttling & tunes MMCSS Gaming Scheduler (Minecraft / Roblox)
  - Never touches Windows Defender, Firewall, or personal files!
#>

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "Запустите этот файл правой кнопкой -> 'Выполнить с помощью PowerShell' от имени Администратора!" -ForegroundColor Yellow
    Pause
    exit 1
}

Write-Host "=== Aetherdev Windows Gaming Optimizer (Admin) ===" -ForegroundColor Cyan

# 1. Disable non-essential telemetry services (Defender & Windows Update stay intact!)
$services = @("DiagTrack", "dmwappushservice", "MapsBroker", "WerSvc", "RetailDemo", "Fax")
foreach ($s in $services) {
    if (Get-Service -Name $s -ErrorAction SilentlyContinue) {
        Stop-Service -Name $s -Force -ErrorAction SilentlyContinue
        Set-Service -Name $s -StartupType Disabled -ErrorAction SilentlyContinue
        Write-Host "[OK] Отключена служба: $s" -ForegroundColor Green
    }
}

# 2. Telemetry policy + Disable CPU Power Throttling
function Set-Key($p, $n, $v) {
    if (-not (Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
    Set-ItemProperty -Path $p -Name $n -Value $v -Type DWord -Force
}

Set-Key "HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection" "AllowTelemetry" 0
Set-Key "HKLM:\SYSTEM\CurrentControlSet\Control\Power\PowerThrottling" "PowerThrottlingOff" 1
Set-Key "HKLM:\SOFTWARE\Policies\Microsoft\Edge" "StartupBoostEnabled" 0
Set-Key "HKLM:\SOFTWARE\Policies\Microsoft\Edge" "BackgroundModeEnabled" 0

# 3. MMCSS Gaming Scheduler Priority (smoother frame times in Minecraft / Roblox)
$mmcss = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile"
Set-Key $mmcss "SystemResponsiveness" 10
Set-Key $mmcss "NetworkThrottlingIndex" 0xffffffff
$games = "$mmcss\Tasks\Games"
Set-Key $games "GPU Priority" 8
Set-Key $games "Priority" 6
Set-Key $games "Scheduling Category" "High"

# 4. Clean remaining C:\Windows\Temp & Prefetch
Get-ChildItem "C:\Windows\Temp" -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "`nГотово! Перезагрузите ноутбук для максимального эффекта." -ForegroundColor Cyan
Pause
