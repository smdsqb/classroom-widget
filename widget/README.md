# Classroom Widget

Windows 11 widgets-board style widget for the classroom monitor, designed with an
Apple-inspired visual language (SF-style typography, frosted glass, continuous
corners, soft light): a big auto-rotating news card (cricket, IPL, football,
movies, box office, GTA 6, tech, politics, buzz — with one-line Groq AI summaries,
LIVE badge and article photos) plus a live class/break schedule card with
countdowns and alerts for every break, meal and juice of the day. When the news
card finishes a full revolution of the queue, it instantly fetches a fresh batch
of headlines.

## Install (one short command)

On the classroom PC, open PowerShell and run:

```powershell
irm is.gd/cwidget | iex
```

(that is a short link to `raw.githubusercontent.com/smdsqb/classroom-widget/main/install.ps1`)

The installer asks for your Groq API key once (right-click to paste, or press
Enter to skip / keep an existing key — it echoes the key length so you can
confirm the whole key landed), saves it locally (`config.local.js`,
git-ignored, never uploaded), sets the PowerShell execution policy to
RemoteSigned for your user (fixes "running scripts is disabled"), installs Git
if needed, clones the app to `%LOCALAPPDATA%\ClassroomWidget`, registers a
hidden auto-update task (one UAC prompt; if admin rights are declined it falls
back to a Startup-folder updater), creates a **Classroom Widget** desktop
shortcut, installs a policy-proof `cw` command (`cw.cmd` on your PATH) and
opens the widget in an Edge app window (1600×900, no browser bars). The widget
only exists while that window is open — nothing runs or shows otherwise.

## Auto-updates

A hidden Scheduled Task ("ClassroomWidget Updater") runs `update.ps1` every
15 minutes and at logon (or a Startup-folder shortcut at logon if the UAC
prompt was declined). Whenever you push code to this repo from anywhere,
the classroom PC pulls it and the widget reloads itself (it also checks the
version tag on GitHub every 10 minutes). To ship an update, bump
`version.js` and push.

## Layout

The news card sits on top, full width, with big photos, headline, LIVE badge and
AI summary; the schedule card runs horizontally below it (current class +
countdown on the left, next-break row and the rest-of-today pills on the right).
Article images come from the feed when available, otherwise the widget resolves
the article's `og:image` in the background (with prefetching for the next cards
and a 30-minute back-off for pages that fail) and caches it. The news pipeline
renders the first card as soon as any feed responds — no long "Connecting…"
waits — and cached headlines show instantly on startup.

## Recent news only

Every Google News query is sent with `when:2d` (last two days) and every item is
also checked locally: anything older than `maxNewsAgeHours` (36 h) or without a
parseable date is dropped, including cached items on startup. No more
"1028 days ago" stories.

## Manual update (any time)

Open PowerShell on the classroom PC and run any ONE of these:

```powershell
# 1. the normal way (after the one-time policy fix below, 'cw' works too)
irm https://raw.githubusercontent.com/smdsqb/classroom-widget/main/install.ps1 | iex

# 2. fastest - just pull the latest code into the local copy
git -C "$env:LOCALAPPDATA\ClassroomWidget" pull

# 3. silent updater script
irm https://raw.githubusercontent.com/smdsqb/classroom-widget/main/update.ps1 | iex
```

Then close the widget window and reopen the **Classroom Widget** desktop
shortcut (or wait ~10 min — the open widget reloads itself when it sees a new
`version.js`).

If PowerShell once showed *"running scripts is disabled on this system"* and
`cw` was "not recognized", the execution policy blocked your profile. Fix it
once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned -Force
```

(or just re-run the installer — it now sets this itself and installs a
`cw.cmd` on your PATH that works regardless of policy).

## Breaks & meals

The break row tracks every break of the day, not just lunch: Juice Break, Lunch
Break, Snack Break, Dinner and Short Break all get a countdown before ("Snack in
12 min"), an "ends in" timer while on, and a "done for today" state afterwards.
Milestone alerts (30/15/10/5/2/0 min) fire for each break by name.

## Windows widgets board app (real Win+W widget)

`winwidget/` contains a genuine Windows 11 widgets-board widget (shows up under
Add widgets next to the Microsoft cards, like below "Discover"). It is a C#
widget provider (`Microsoft.Windows.Widgets.Providers` / `IWidgetProvider`)
packaged as MSIX, because that is the only way third-party widgets can enter the
Windows widgets board. Build and install instructions: `winwidget/README.md`.

## Timetable (built in)

- **Until Thursday 10 Dec 2026** — current schedule with Zero Hour exams:
  7 Dec Math A, 8 Dec Math B, 9 Dec Physics, 10 Dec Chemistry.
  Language slot 1:45 pm = French (Mon–Wed), Math A (Thu–Sat).
- **From Friday 11 Dec 2026** — normal days:
  classes run 9:10 am – 5:00 pm; juice break 10:40–10:50 am;
  lunch 1:25–2:00 pm; short break 3:00–3:10 pm.
  All study hours (morning 7:30–8:40, evening 6–8 pm, night 8:30–9:30 pm) unchanged.
- Sundays show a holiday card.

All times live in `js/schedule.js` — edit, bump `version.js`, push, done.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Widget shell (Windows widgets-board look, left rail + cards) |
| `css/styles.css` | Windows 11 dark Fluent theme with Apple design language |
| `js/config.js` | Topics, rotation speed, proxies, freshness window, Groq model |
| `js/schedule.js` | Timetable engine (edit schedules here) |
| `js/app.js` | News fetch/rotate, Groq summaries, countdowns, auto-update check |
| `install.ps1` / `register-task.ps1` / `update.ps1` | Installer + task registration + silent updater |
| `version.js` | Version tag the updater watches |
