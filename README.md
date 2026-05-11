# 🍅 Tomato Clock — Desktop Pomodoro Timer

A lightweight desktop Pomodoro timer built with Electron. Lives in your menu bar, sends system notifications, and helps you build long-term focus habits.

![Focus Mode](https://img.shields.io/badge/Focus-25min-e83558?style=flat-square) ![Break](https://img.shields.io/badge/Break-5min-f0607a?style=flat-square) ![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows-lightgrey?style=flat-square)

---

## Features

- **Floating Timer** — compact window with circular progress ring, always accessible
- **System Notifications** — automatic popup alerts when focus or break ends
- **Task Manager** — add tasks with estimated pomodoro counts and track progress
- **Statistics** — daily/weekly charts, streak counter, total focus hours
- **System Tray** — lives in the macOS menu bar; shows live countdown
- **Settings** — fully configurable durations, auto-start, always-on-top, sound
- **Local Storage** — all data saved locally, no account needed
- **Achievements** — unlock badges as you build your focus habit

---

## Tech Stack

- [Electron](https://www.electronjs.org/) — desktop framework
- Vanilla JS + CSS — no build step required

---

## Getting Started

### Prerequisites

Make sure you have **Node.js** and **npm** installed.

```bash
# Check Node.js version (v16+ recommended)
node -v

# Check npm version
npm -v
```

If not installed, download from https://nodejs.org

### Installation & Running

```bash
# 1. Clone the repo
git clone https://github.com/YichenZhang678/tomato-clock.git

# 2. Enter the project folder
cd tomato-clock

# 3. Install dependencies
npm install

# 4. Launch the app
npm start
```

The app window will appear and a 🍅 icon will show in your menu bar (macOS) or system tray (Windows).

---

## How to Use

| Action | How |
|--------|-----|
| Start / Pause | Click the big center button |
| Reset session | Click the ↺ button |
| Skip phase | Click the ⏭ button |
| Add a task | Go to Tasks tab → + Add Task |
| Select current task | Click any task in the list |
| View stats | Go to Stats tab |
| Change durations | Go to Settings tab → Save Settings |
| Hide to tray | Click — or ✕ in the title bar |
| Quit completely | Right-click tray icon → Quit |

---

## Default Timer Settings

| Phase | Duration |
|-------|----------|
| Focus | 25 minutes |
| Short Break | 5 minutes |
| Long Break | 15 minutes |
| Long Break every | 4 sessions |

All durations are configurable in the Settings tab.

---

## Achievements

| Badge | Condition |
|-------|-----------|
| 🍅 First Tomato | Complete your first session |
| 🔟 Getting Started | Complete 10 sessions |
| 🏅 Bronze Focuser | Complete 50 sessions |
| 🥇 Gold Focuser | Complete 100 sessions |
| 🏃 Marathon | 8+ sessions in one day |
| 📅 Week Warrior | 7-day focus streak |
| 🌟 Deep Worker | 30-day focus streak |
| 🦉 Night Owl | Focus after 22:00 |
| 🐦 Early Bird | Focus before 07:00 |

---

## License

MIT
