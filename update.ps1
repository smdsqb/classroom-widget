# Classroom Widget - silent updater (run by the Scheduled Task every 15 min + at logon)
$ErrorActionPreference = "SilentlyContinue"
$Dest = Join-Path $env:LOCALAPPDATA "ClassroomWidget"

if (-not (Test-Path (Join-Path $Dest ".git"))) { exit }

$git = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $git) {
    $git = "$env:ProgramFiles\Git\cmd\git.exe"
    if (-not (Test-Path $git)) { exit }
}

$before = & $git -C $Dest rev-parse HEAD 2>$null
& $git -C $Dest fetch origin main 2>$null
$after = & $git -C $Dest rev-parse origin/main 2>$null

if ($before -and $after -and ($before -ne $after)) {
    & $git -C $Dest pull --ff-only origin main 2>$null
    # keep local-only config (Groq key) untouched; it is untracked
}
