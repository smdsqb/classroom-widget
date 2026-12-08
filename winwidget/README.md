# Classroom Widget — real Windows 11 widgets-board widget

This is a **genuine** Windows 11 widgets-board widget: pin it from **Win+W →
+ Add widgets → "Classroom News"** and it appears on the board next to the
Microsoft cards (below "Discover"). This is the only supported way for
third-party widgets to enter the board — an app must implement the widget
provider API (`Microsoft.Windows.Widgets.Providers`, `IWidgetProvider`) and be
packaged as MSIX. Plain web pages cannot add themselves there, and the
"web widget" HTML mode is restricted to EEA devices — so this widget renders
as an Adaptive Card (photo background + headline + AI summary line) that the
provider refreshes.

## What it does

- Fetches the same 10 Google News RSS topics as the web widget (cricket, IPL,
  football, movies, box office, GTA 6, tech, politics, buzz, space) — directly,
  with no CORS proxies, because C# has no browser restrictions.
- Resolves each article's `og:image` (follows the Google News redirect to the
  publisher page) and shows it as the card's background photo.
- Groq one-line summaries — reuses the key from
  `%LOCALAPPDATA%\ClassroomWidget\config.local.js` (installed by the widget
  installer), so nothing to configure twice.
- Rotates stories every 10 seconds while the board is open; re-fetches feeds
  every 10 minutes. Medium and Large widget sizes supported.

## Requirements to build/install

- Windows 11 22H2 (build 22621) or newer — widgets board with third-party widgets.
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- Windows SDK (provides `makeappx.exe` / `signtool.exe`) — comes with Visual
  Studio or the standalone Windows SDK installer.
- One-time admin rights to trust the self-signed certificate (sideloading).

## Build (on the classroom PC)

```powershell
cd winwidget
powershell -ExecutionPolicy Bypass -File build.ps1
```

That publishes the app, packs `ClassroomWidget.msix` and signs it with a
self-signed cert (`CN=ClassroomWidget`).

## Install

1. **Once, as Administrator** (trust the signing cert):
   ```powershell
   Import-PfxCertificate -FilePath .\ClassroomWidget.pfx -CertStoreLocation Cert:\LocalMachine\TrustedPeople -Password (ConvertTo-SecureString -String classroom -Force -AsPlainText)
   ```
2. Then (normal PowerShell):
   ```powershell
   Add-AppxPackage -Path .\ClassroomWidget.msix
   ```
3. Press **Win+W**, click **+ Add widgets**, find **Classroom News**, pin it.
   Resize to Large for the full photo+headline look.

## Notes / honest limitations

- The Windows widgets board renders widgets only via Adaptive Cards or (EEA
  only) web content — so this card is simpler than the web widget: photo
  background, source/time line, headline, AI summary. No carousel arrows; it
  auto-advances every 10 seconds while the board is open.
- The provider exe starts only when a widget is pinned (COM activation by the
  widget host) and exits when all its widgets are unpinned — nothing runs in
  the background otherwise.
- If the Microsoft Store route is ever wanted, the same package can be
  submitted after replacing the self-signed cert with a Store code-signing cert.
