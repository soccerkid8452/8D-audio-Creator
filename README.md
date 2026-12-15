<div align="center">

# 🏍️ SHANE'S WHEELIE LIFE

### *Christmas Update — Unity WebGL Edition*

**A portable, browser-playable Unity WebGL game build — hosted anywhere, no install required.**

![Unity](https://img.shields.io/badge/Engine-Unity%20WebGL-black?style=for-the-badge)
![WebAssembly](https://img.shields.io/badge/WebAssembly-WASM-654FF0?style=for-the-badge)
![GitHub Pages](https://img.shields.io/badge/Hosting-GitHub%20Pages%20Ready-2ea44f?style=for-the-badge)
![Size](https://img.shields.io/badge/Build-104%20MB-orange?style=for-the-badge)
![Platform](https://img.shields.io/badge/Platform-Desktop%20%7C%20Mobile%20%7C%20Tablet-lightgrey?style=for-the-badge)

**[▶ Play the Game](#-quick-start)** · **[📁 Project Structure](#-project-structure)** · **[🛠️ Troubleshooting](#-troubleshooting)** · **[📦 File Reference](#-file-reference)**

</div>

---

## 📑 Table of Contents

- [About](#-about)
- [✨ Features](#-features)
- [✅ Requirements](#-requirements)
- [🚀 Quick Start](#-quick-start)
- [🎮 How to Play](#-how-to-play)
- [📁 Project Structure](#-project-structure)
- [📦 File Reference](#-file-reference)
- [⚙️ Tech Stack](#️-tech-stack)
- [💾 Save Data & Privacy](#-save-data--privacy)
- [🌐 Hosting & Performance](#-hosting--performance)
- [🛠️ Troubleshooting](#-troubleshooting)
- [📜 Source & Credits](#-source--credits)

---

## ℹ️ About

**Shane's Wheelie Life** is a Unity WebGL game build (Christmas update) packaged as a fully static website. Everything needed to play runs in the browser — the game code compiles to WebAssembly, assets ship in a single Unity data file, and progress is saved locally in your browser.

This repository is the complete, ready-to-host copy of the build originally shared via Filebin. Clone it, serve it, or deploy it to GitHub Pages and play instantly on desktop, tablet, or phone.

> **Portable copy:** The original host lock (soflogames.com only) is disabled in this build (`if (false)` in `index.html`), so the game runs on any domain — localhost, GitHub Pages, Netlify, Vercel, or your own server.

---

## ✨ Features

| Feature | Details |
|---|---|
| 🏍️ **Unity WebGL build** | Full game compiled to WebAssembly (`Web.wasm`) + Unity data (`Web.data`) |
| 🎄 **Christmas update** | Seasonal update included in this build |
| 🪙 **50 starting coins** | One-time starting balance seeded into a fresh save on first launch |
| 📱 **Touch controls** | Auto-detected on phones/tablets — including iPadOS Safari in desktop mode |
| 🔄 **Landscape prompt** | "Turn your screen sideways" overlay with one-tap fullscreen + orientation lock (Android Chrome) |
| ⛶ **Fullscreen mode** | Fullscreen button, plus hold-`Escape` to exit when the browser allows keyboard lock |
| 🗑️ **Delete ALL data** | In-game button with confirmation dialog — wipes progress, purchases, unlocks, scores, settings & coins, then restarts with a fresh save + 50 coins |
| 💾 **Local saves** | Progress stored in the browser only (IndexedDB `/idbfs` + PlayerPrefs) — no account, no server |
| 🌐 **Host anywhere** | Static files only — GitHub Pages, Netlify, Vercel, or any HTTP server |
| 📖 **Readable HTML** | `index-readable.html` preserves the original formatted page; `index.html` is the clean hosting copy |

---

## ✅ Requirements

| Requirement | Notes |
|---|---|
| **Modern browser** | Chrome, Edge, Firefox, or Safari with **WebGL 2** + **WebAssembly** enabled |
| **HTTP(S) hosting** | The game **cannot** run from `file://` — serve it over HTTP (see Quick Start) |
| **Landscape screen** | Best played in landscape; portrait phones get a rotate prompt |
| **~104 MB download** | First load downloads the full build (cached by the browser afterwards) |

---

## 🚀 Quick Start

### Option A — Play locally (30 seconds)

```bash
# 1. Clone the repo
git clone https://github.com/soccerkid8452/SHANES-GAME.git
cd SHANES-GAME

# 2. Start a local web server
python3 -m http.server 8000

# 3. Open in your browser
#    http://localhost:8000/index.html
```

> Any static server works (`npx serve`, `php -S localhost:8000`, VS Code Live Server, …). Python's `http.server` already serves `.wasm` as `application/wasm`.

### Option B — Host on GitHub Pages (free)

1. Merge PR [#2](https://github.com/soccerkid8452/SHANES-GAME/pull/2) into `main` (or push these files to `main`).
2. In the repo: **Settings → Pages → Build and deployment**.
3. Set **Source** to `Deploy from a branch`, branch `main`, folder `/ (root)`.
4. Wait ~1 minute, then open `https://soccerkid8452.github.io/SHANES-GAME/`.

### Option C — Any static host

Upload the whole repo (or just `index.html`, `index-readable.html`, `Build/`, `extracted/`) to Netlify, Vercel, Cloudflare Pages, or your web server. No build step, no backend.

---

## 🎮 How to Play

1. Open `index.html` — the loading screen shows **Shane's Wheelie Life — Christmas update** while the build downloads.
2. **Desktop:** play with the keyboard using the in-game prompts. Click **Full screen** for an immersive view.
3. **Mobile / tablet:** turn your phone sideways when prompted. Touch controls appear automatically. On Android Chrome, **Play full screen** locks the screen to landscape for you.
4. **Fresh save?** You start with **50 coins** (applied once, automatically).
5. **Start over?** Use **Delete ALL data** in the footer — confirm, and the game restarts with a brand-new save.

---

## 📁 Project Structure

The HTML loads the game via `loadEmbeddedGame()`:

```js
loader:    'Build/Web.loader.js'
framework: 'Build/Web.framework.js'
data:      'extracted/Web.data'
wasm:      'extracted/Web.wasm'
```

```
SHANES-GAME/
├── index.html                  ← ▶ Playable entry point (clean hosting copy)
├── index-readable.html         ← Original page as uploaded (unchanged)
├── Build/
│   ├── Web.loader.js           ← Unity WebGL loader
│   └── Web.framework.js        ← Unity framework runtime
├── extracted/
│   ├── Web.data                ← Unity game data & assets
│   └── Web.wasm                ← Compiled WebAssembly game code
└── README.md
```

> ⚠️ **Don't move or rename** anything in `Build/` or `extracted/` without updating the four paths above in **both** `index.html` and `index-readable.html`.

**Which HTML should I use?**
- **`index.html`** — use this for hosting. Identical to the original except the two leftover Cloudflare beacon/challenge scripts (injected by its previous host) are removed, so it loads cleanly anywhere.
- **`index-readable.html`** — the untouched original, kept for reference.

---

## 📦 File Reference

| File | Size | SHA-256 |
|---|---:|---|
| `index-readable.html` | 30,680 B | `126ace71703d224c79bf3408b010cbad680d99b25bfba00cf344de769d29dc46` |
| `index.html` | 29,205 B | clean copy of the above (Cloudflare scripts removed) |
| `Build/Web.loader.js` | 27,675 B | `71dbf8099e63cd7d2cc620f6c435c7849dde8dd6874c983b501d10b80f3bf503` |
| `Build/Web.framework.js` | 446,044 B | `cefa3fd8976e44cbed7202b3ccca61bf38a4b0df33367006ff0b1eb81533228a` |
| `extracted/Web.data` | 47,331,380 B | `7cf03057089086798f8499b839331e8b49b162e5f23165b86ac6a955f658c806` |
| `extracted/Web.wasm` | 55,766,480 B | `19bc037fefc7560b698d9d81cabd924c6f02209ef277272c6535808e5ca6f958` |

**Total: ~104 MB** across 5 uploaded files (plus the `index.html` copy).

---

## ⚙️ Tech Stack

| Layer | Technology |
|---|---|
| Game engine | **Unity** (WebGL export) |
| Runtime | **WebAssembly** + WebGL 2 |
| Loader / framework | Unity `Web.loader.js` / `Web.framework.js` |
| Page | HTML5 + vanilla JavaScript (touch layout, fullscreen, save seeding) |
| Storage | Browser IndexedDB (`/idbfs`) + `localStorage` — local only |
| Hosting | Any static host (GitHub Pages recommended) |

---

## 💾 Save Data & Privacy

- **No account. No tracking. No server saves.** All progress lives in your browser's IndexedDB (`/idbfs`, Unity `PlayerPrefs`) and `localStorage`.
- Saves are **per-browser, per-device, per-host** — clearing site data or switching browsers starts fresh.
- The **Delete ALL data** button permanently removes the current save (progress, purchases, unlocks, scores, settings, coins). Close other game tabs first, or deletion may be blocked.
- First launch seeds **50 coins** into a new save (one-time, flagged in `localStorage`).

---

## 🌐 Hosting & Performance

- **Serve `.wasm` as `application/wasm`.** GitHub Pages, Netlify, Vercel, and Python's `http.server` do this by default. Without it, the game still loads but WebAssembly streaming compilation falls back to a slower mode (you'll see a warning in the console).
- **Don't enable Git LFS** for `Web.data` / `Web.wasm` if you host via GitHub Pages — Pages would serve LFS pointer files instead of the real game files. Both files are under GitHub's 100 MB per-file limit, so plain Git is fine.
- **First load is ~104 MB.** After that, the browser cache makes repeat visits fast. Hosts with long cache headers for `Build/` and `extracted/` will feel snappiest.
- **HTTPS recommended** — required for fullscreen orientation lock and best WebAssembly performance on some browsers.

---

## 🛠️ Troubleshooting

| Problem | Fix |
|---|---|
| *"Loading web pages via a file:// URL without a web server is not supported"* | Serve over HTTP — run `python3 -m http.server 8000` and open `http://localhost:8000/index.html` |
| *Black screen / stuck on loading* | Check the browser console (F12). Confirm all 4 files in `Build/` + `extracted/` return HTTP 200 and `.wasm` is served as `application/wasm` |
| *404 for `Build/Web.loader.js`* | Files were moved/renamed — restore the structure in [Project Structure](#-project-structure) |
| *Game says "Turn your screen sideways"* | Rotate your device to landscape. On iPhone, also switch off **Portrait Orientation Lock** in Control Center |
| *Touch controls missing on iPad* | Make sure the iPad is in landscape and reload — iPadOS Safari reports as "Macintosh", the page detects touch points automatically |
| *"Starting coins skipped: Unity save not found"* | Harmless on very first load — the save is created as the game initializes; coins are applied on the next check |
| *Can't delete data* | Close other tabs with the game open, then try again |
| *Slow first load* | Expected — ~104 MB. Keep the tab open; progress bar shows download status |

---

## 📜 Source & Credits

- **Game:** *Shane's Wheelie Life* (Christmas update) by **SoFlo** — Unity WebGL build.
- **Source files:** Downloaded from [Filebin bin `0vxhzpwbhf9m95k5`](https://filebin.net/0vxhzpwbhf9m95k5) on 2026-12-15 (5 files, 104 MB), verified by size and SHA-256 (see [File Reference](#-file-reference)).
- **This repo:** Static hosting copy organized to match the paths the HTML expects (`Build/` + `extracted/`), with a clean `index.html` entry point. The original `index-readable.html` is preserved unchanged.

---

<div align="center">

### 🏍️ Ride safe — have fun! 🏍️

**[⬆ Back to top](#-shanes-wheelie-life)**

</div>
