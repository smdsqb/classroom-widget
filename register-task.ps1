# ============================================================
#  Registers the "ClassroomWidget Updater" scheduled task.
#  Called by install.ps1 in an elevated (UAC) PowerShell window,
#  because Register-ScheduledTask requires admin rights.
# ============================================================

$updater = Join-Path $PSScriptRoot "update.ps1"
$action    = New-ScheduledTaskAction -Execute "powershell.exe" `
             -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$updater`""
$trigLogon = New-ScheduledTaskTrigger -AtLogOn
$trigLoop  = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) `
             -RepetitionInterval (New-TimeSpan -Minutes 15) `
             -RepetitionDuration (New-TimeSpan -Days 3650)
Register-ScheduledTask -TaskName "ClassroomWidget Updater" -Action $action `
    -Trigger $trigLogon, $trigLoop -Force | Out-Null
