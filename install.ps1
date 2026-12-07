# ============================================================
#  Classroom Widget - one-click installer for Windows
#  Run in PowerShell:
#    irm https://raw.githubusercontent.com/smdsqb/classroom-widget/main/install.ps1 | iex
#  What it does:
#    1. Installs Git (winget) if missing
#    2. Clones/updates the widget to %LOCALAPPDATA%\ClassroomWidget
#    3. Saves your Groq API key locally (config.local.js, never committed)
#    4. Registers a hidden Scheduled Task that auto-updates every 15 min + at logon
#    5. Creates a "Classroom Widget" desktop shortcut (Edge app window)
#    6. Launches the widget
# ============================================================

$ErrorActionPreference = "Stop"
$RepoUrl = "https://github.com/smdsqb/classroom-widget.git"
$Dest    = Join-Path $env:LOCALAPPDATA "ClassroomWidget"

Write-Host ""
Write-Host "=== Classroom Widget installer ===" -ForegroundColor Cyan

# ---- 1. Git ----
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "Installing Git (one time)..." -ForegroundColor Yellow
    winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements | Out-Null
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        Write-Host "Git installed but PATH not refreshed. Close this window, reopen PowerShell and run the installer again." -ForegroundColor Red
        exit 1
    }
}

# ---- 2. Clone or update ----
if (Test-Path (Join-Path $Dest ".git")) {
    Write-Host "Updating existing copy..." -ForegroundColor Yellow
    git -C $Dest pull --ff-only origin main 2>$null
} else {
    Write-Host "Downloading widget..." -ForegroundColor Yellow
    if (Test-Path $Dest) { Remove-Item $Dest -Recurse -Force }
    git clone --depth 1 $RepoUrl $Dest | Out-Null
}

# ---- 3. Groq API key (stored locally only, never in git) ----
$cfgPath = Join-Path $Dest "config.local.js"
$existingKey = ""
if (Test-Path $cfgPath) {
    $raw = Get-Content $cfgPath -Raw
    if ($raw -match 'groqApiKey"\s*:\s*"([^"]+)"') { $existingKey = $Matches[1] }
}
$prompt = "Paste your Groq API key"
if ($existingKey) { $prompt = "Groq API key [$($existingKey.Substring(0,6))...] - press Enter to keep, or paste a new one" }
$key = Read-Host $prompt
if (-not $key -and $existingKey) { $key = $existingKey }
if ($key) {
    $escaped = $key.Replace('\', '\\').Replace('"', '\"')
    Set-Content -Path $cfgPath -Value "window.LOCAL_CONFIG = { groqApiKey: `"$escaped`" };" -Encoding UTF8
    Write-Host "Groq key saved locally (config.local.js - git-ignored, never uploaded)." -ForegroundColor Green
} else {
    Write-Host "No key given - news will show headlines without AI summaries." -ForegroundColor Yellow
}

# ---- 4. Scheduled Task: auto-update every 15 min + at logon ----
Write-Host "Registering auto-update task..." -ForegroundColor Yellow
$updater = Join-Path $Dest "update.ps1"
$action  = New-ScheduledTaskAction -Execute "powershell.exe" `
           -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$updater`""
$trigLogon = New-ScheduledTaskTrigger -AtLogOn
$trigLoop  = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) `
             -RepetitionInterval (New-TimeSpan -Minutes 15) `
             -RepetitionDuration (New-TimeSpan -Days 3650)
Register-ScheduledTask -TaskName "ClassroomWidget Updater" -Action $action `
    -Trigger $trigLogon, $trigLoop -Force | Out-Null

# ---- 5. Desktop shortcut (Edge app window, no browser bars) ----
Write-Host "Creating desktop shortcut..." -ForegroundColor Yellow
$edgeCandidates = @(
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
)
$edge = $edgeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { $edge = "msedge.exe" }

$appUrl = "file:///" + ($Dest.Replace('\', '/')) + "/index.html"
$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut((Join-Path ([Environment]::GetFolderPath("Desktop")) "Classroom Widget.lnk"))
$sc.TargetPath   = $edge
$sc.Arguments    = "--app=`"$appUrl`" --window-size=1180,780"
$sc.IconLocation = "$edge,0"
$sc.Description  = "Classroom news + schedule widget"
$sc.Save()

# ---- 6. Launch ----
Write-Host "Launching widget..." -ForegroundColor Yellow
Start-Process $edge "--app=`"$appUrl`" --window-size=1180,780"

Write-Host ""
Write-Host "Done! The widget auto-updates every 15 minutes and at every logon." -ForegroundColor Green
Write-Host "Every time you push code to github.com/smdsqb/classroom-widget, the PC picks it up automatically." -ForegroundColor Green
Write-Host ""
