# ============================================================
#  Classroom Widget - one-click installer for Windows
#  Run in PowerShell (raw link - always works):
#    irm https://raw.githubusercontent.com/smdsqb/classroom-widget/main/install.ps1 | iex
#  Alternatives: irm tinyurl.com/295qwvkx | iex   or   irm is.gd/cwidget | iex
#  After the first install, just type: cw
#  What it does:
#    1. Installs Git (winget) if missing
#    2. Clones/updates the widget to %LOCALAPPDATA%\ClassroomWidget
#    3. Saves your Groq API key locally (config.local.js, never committed)
#    4. Registers the auto-update task (UAC prompt; falls back to
#       a Startup-folder shortcut if admin rights are declined)
#    5. Creates a "Classroom Widget" desktop shortcut (Edge app window)
#    6. Launches the widget
# ============================================================

$ErrorActionPreference = "Stop"
$RepoUrl = "https://github.com/smdsqb/classroom-widget.git"
$Dest    = Join-Path $env:LOCALAPPDATA "ClassroomWidget"

function KeyHint([string]$k) {
    if ($k.Length -gt 14) { return ("{0}...{1}" -f $k.Substring(0, 8), $k.Substring($k.Length - 4)) }
    return $k
}

Write-Host ""
Write-Host "=== Classroom Widget installer ===" -ForegroundColor Cyan

# ---- 1. Git ----
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "Installing Git (one time)..." -ForegroundColor Yellow
    winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements | Out-Null
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        Write-Host "Git installed but PATH not refreshed. Close this window, reopen PowerShell and run: irm https://raw.githubusercontent.com/smdsqb/classroom-widget/main/install.ps1 | iex" -ForegroundColor Red
        exit 1
    }
}

# ---- 2. Clone or update ----
# (git writes progress to stderr; wrap it so PowerShell never paints it red)
$eapSave = $ErrorActionPreference
$ErrorActionPreference = "Continue"
if (Test-Path (Join-Path $Dest ".git")) {
    Write-Host "Updating existing copy..." -ForegroundColor Yellow
    git -C $Dest pull --ff-only --quiet origin main 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Host "Pull failed (offline?) - using local copy." -ForegroundColor Yellow }
} else {
    Write-Host "Downloading widget..." -ForegroundColor Yellow
    if (Test-Path $Dest) { Remove-Item $Dest -Recurse -Force }
    git clone --depth 1 --quiet $RepoUrl $Dest 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Host "Clone failed - check your internet and run again." -ForegroundColor Red; $ErrorActionPreference = $eapSave; exit 1 }
}
$ErrorActionPreference = $eapSave

# ---- 3. Groq API key (stored locally only, never in git) ----
Write-Host ""
Write-Host "Groq API key (optional - powers the AI one-line summaries)." -ForegroundColor Yellow
Write-Host "To paste: right-click inside this window (or Ctrl+V in Windows Terminal)." -ForegroundColor DarkGray
$cfgPath = Join-Path $Dest "config.local.js"
$existingKey = ""
if (Test-Path $cfgPath) {
    $raw = Get-Content $cfgPath -Raw
    if ($raw -match 'groqApiKey\s*:\s*"([^"]+)"') { $existingKey = $Matches[1] }
}
if ($existingKey) {
    Write-Host "A key is already saved ($(KeyHint $existingKey)). Press Enter to keep it." -ForegroundColor DarkGray
}
$key = (Read-Host "Paste the full key and press Enter  (or just Enter to skip)").Trim()
if (-not $key -and $existingKey) { $key = $existingKey }
if ($key) {
    if ($key -notmatch '^gsk_') {
        Write-Host "Heads up: Groq keys normally start with 'gsk_'. Saving anyway." -ForegroundColor Yellow
    }
    $escaped = $key.Replace('\', '\\').Replace('"', '\"')
    Set-Content -Path $cfgPath -Value "window.LOCAL_CONFIG = { groqApiKey: `"$escaped`" };" -Encoding UTF8
    Write-Host "Key saved: $(KeyHint $key) ($($key.Length) chars) - local file only, never uploaded." -ForegroundColor Green
    Write-Host "If that char count looks too short, the paste got cut - edit the key with:" -ForegroundColor Yellow
    Write-Host "    notepad `"$cfgPath`"" -ForegroundColor Yellow
} else {
    Write-Host "Skipped - summaries stay off until a key is set (same notepad command above)." -ForegroundColor Yellow
}

# ---- 4. Auto-update task: UAC prompt for admin, Startup fallback without ----
Write-Host "Setting up auto-update..." -ForegroundColor Yellow
$updater = Join-Path $Dest "update.ps1"
$taskOk = $false
try {
    Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden `
        -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$Dest\register-task.ps1`""
    $taskOk = [bool](Get-ScheduledTask -TaskName "ClassroomWidget Updater" -ErrorAction SilentlyContinue)
} catch { }
if ($taskOk) {
    Write-Host "Auto-update task registered (every 15 min + at logon)." -ForegroundColor Green
} else {
    $wsh2 = New-Object -ComObject WScript.Shell
    $lnk = $wsh2.CreateShortcut((Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Startup\ClassroomWidget Update.lnk"))
    $lnk.TargetPath = "powershell.exe"
    $lnk.Arguments  = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$updater`""
    $lnk.Save()
    Write-Host "Admin prompt declined - updater will run at every logon instead (Startup folder)." -ForegroundColor Yellow
}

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

# ---- 7. 'cw' command: from now on just type cw in any PowerShell window ----
try {
    $prof = $PROFILE.CurrentUserAllHosts
    $profDir = Split-Path $prof -Parent
    if (-not (Test-Path $profDir)) { New-Item -ItemType Directory -Path $profDir -Force | Out-Null }
    if (-not ((Test-Path $prof) -and (Select-String -Path $prof -Pattern "function cw" -Quiet))) {
        Add-Content -Path $prof -Value "function cw { irm 'https://raw.githubusercontent.com/smdsqb/classroom-widget/main/install.ps1' | iex }"
        Write-Host "Added 'cw' command - in a NEW PowerShell window just type: cw" -ForegroundColor Green
        Write-Host "(to use it right now, run:  . \$PROFILE  first)" -ForegroundColor DarkGray
    }
} catch { }

Write-Host ""
Write-Host "Done! The widget auto-updates every 15 minutes and at every logon." -ForegroundColor Green
Write-Host "Every push to github.com/smdsqb/classroom-widget lands on this PC automatically." -ForegroundColor Green
Write-Host "Re-run install any time - in a new PowerShell window just type: cw" -ForegroundColor Green
Write-Host ""
