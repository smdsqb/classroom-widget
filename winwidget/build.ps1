# ============================================================
#  Builds, signs and (optionally) installs the Classroom widget
#  MSIX for the real Windows 11 widgets board (Win+W).
#  Run on the Windows PC:  powershell -File build.ps1
#  Requirements: .NET 8 SDK + Windows SDK (makeappx / signtool)
# ============================================================
param([string]$Configuration = "Release")

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

Write-Host "=== Classroom Widget - Windows widgets board build ===" -ForegroundColor Cyan

# ---- 0. placeholder assets ----
powershell -NoProfile -ExecutionPolicy Bypass -File "$root\make-assets.ps1"

# ---- 1. publish ----
Write-Host "Publishing (dotnet, win-x64, self-contained)..." -ForegroundColor Yellow
dotnet publish "$root\ClassroomWidgetProvider.csproj" -c $Configuration -r win-x64 --self-contained true
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed - install the .NET 8 SDK" }

$pubExe = Get-ChildItem "$root\bin" -Recurse -Filter "ClassroomWidgetProvider.exe" |
          Where-Object { $_.FullName -like "*publish*" } | Select-Object -First 1
if (-not $pubExe) { throw "publish output not found" }
$pubDir = $pubExe.Directory.FullName

# ---- 2. assemble package folder ----
$pkg = Join-Path $root "pkg"
if (Test-Path $pkg) { Remove-Item $pkg -Recurse -Force }
New-Item -ItemType Directory -Path $pkg | Out-Null
Copy-Item "$root\AppxManifest.xml" $pkg
Copy-Item "$root\Assets" "$pkg\Assets" -Recurse
if (Test-Path "$root\Images") { Copy-Item "$root\Images" "$pkg\Images" -Recurse }
Get-ChildItem $pubDir | ForEach-Object { Copy-Item $_.FullName $pkg -Recurse -Force }

# ---- 3. pack MSIX ----
$kitBins = "C:\Program Files (x86)\Windows Kits\10\bin"
$makeappx = Get-ChildItem $kitBins -Recurse -Filter makeappx.exe |
            Where-Object { $_.FullName -match "x64" } | Select-Object -First 1 -ExpandProperty FullName
if (-not $makeappx) { throw "makeappx.exe not found - install the Windows SDK" }
& $makeappx pack /o /d $pkg /p "$root\ClassroomWidget.msix"
if ($LASTEXITCODE -ne 0) { throw "makeappx failed" }

# ---- 4. sign with a self-signed certificate ----
$pw = ConvertTo-SecureString -String "classroom" -Force -AsPlainText
$cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Subject -eq "CN=ClassroomWidget" } | Select-Object -First 1
if (-not $cert) {
    $cert = New-SelfSignedCertificate -Type Custom -Subject "CN=ClassroomWidget" `
        -KeyUsage DigitalSignature -FriendlyName "ClassroomWidget signing" `
        -CertStoreLocation "Cert:\CurrentUser\My" `
        -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
    Export-PfxCertificate -Cert $cert -FilePath "$root\ClassroomWidget.pfx" -Password $pw | Out-Null
    Write-Host "Created self-signed signing cert (CN=ClassroomWidget)." -ForegroundColor Yellow
}
$signtool = Get-ChildItem $kitBins -Recurse -Filter signtool.exe |
            Where-Object { $_.FullName -match "x64" } | Select-Object -First 1 -ExpandProperty FullName
& $signtool sign /fd SHA256 /f "$root\ClassroomWidget.pfx" /p classroom "$root\ClassroomWidget.msix"
if ($LASTEXITCODE -ne 0) { throw "signtool failed" }

Write-Host ""
Write-Host "Built and signed: $root\ClassroomWidget.msix" -ForegroundColor Green
Write-Host ""
Write-Host "ONE-TIME setup (run PowerShell AS ADMINISTRATOR):" -ForegroundColor Yellow
Write-Host "  Import-PfxCertificate -FilePath '$root\ClassroomWidget.pfx' -CertStoreLocation Cert:\LocalMachine\TrustedPeople -Password (ConvertTo-SecureString -String classroom -Force -AsPlainText)" -ForegroundColor White
Write-Host ""
Write-Host "INSTALL:" -ForegroundColor Yellow
Write-Host "  Add-AppxPackage -Path '$root\ClassroomWidget.msix'" -ForegroundColor White
Write-Host ""
Write-Host "THEN: press Win+W -> '+ Add widgets' -> 'Classroom News' -> pin it." -ForegroundColor Green
Write-Host "It reuses the Groq key from %LOCALAPPDATA%\ClassroomWidget\config.local.js." -ForegroundColor DarkGray
