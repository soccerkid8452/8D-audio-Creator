# SHANES-GAME — Shane's Wheelie Life

Unity WebGL game build, uploaded to GitHub from Filebin bin `0vxhzpwbhf9m95k5`
(5 files, 104 MB total).

## Play the game

Open **`index.html`** in a browser via a local web server or static hosting
(GitHub Pages, Netlify, Vercel, etc.). The game cannot be loaded via
`file://` — Unity WebGL requires HTTP(S).

```bash
# Local preview (from this folder)
python3 -m http.server 8000
# then open http://localhost:8000/index.html
```

> `index-readable.html` is the original file as uploaded (with the
> Cloudflare beacon/challenge scripts from its previous host still in it).
> `index.html` is an identical copy with only those two Cloudflare scripts
> removed, so the game loads cleanly on GitHub Pages / any static host.
> Both files load the same game files below.

## File layout

The HTML (`loadEmbeddedGame()`) expects the Unity files in `Build/` and
`extracted/`, so the flat Filebin upload was organized to match:

```
.
├── index.html              # playable entry point (clean copy)
├── index-readable.html     # original as uploaded
├── Build/
│   ├── Web.loader.js       # Unity loader (28 kB)
│   └── Web.framework.js    # Unity framework (446 kB)
└── extracted/
    ├── Web.data            # Unity data (47 MB)
    └── Web.wasm            # WebAssembly game code (56 MB)
```

Do not rename or move files out of `Build/` / `extracted/` without also
updating the paths in `index.html` / `index-readable.html`
(`loader`, `framework`, `data`, `wasm` in `loadEmbeddedGame()`).

## Source

Downloaded from https://filebin.net/0vxhzpwbhf9m95k5 on 2026-12-15.
SHA-256 checksums of the downloaded files:

| File | Size | SHA-256 |
| --- | --- | --- |
| `index-readable.html` | 30,680 | `126ace71703d224c79bf3408b010cbad680d99b25bfba00cf344de769d29dc46` |
| `Build/Web.loader.js` | 27,675 | `71dbf8099e63cd7d2cc620f6c435c7849dde8dd6874c983b501d10b80f3bf503` |
| `Build/Web.framework.js` | 446,044 | `cefa3fd8976e44cbed7202b3ccca61bf38a4b0df33367006ff0b1eb81533228a` |
| `extracted/Web.data` | 47,331,380 | `7cf03057089086798f8499b839331e8b49b162e5f23165b86ac6a955f658c806` |
| `extracted/Web.wasm` | 55,766,480 | `19bc037fefc7560b698d9d81cabd924c6f02209ef277272c6535808e5ca6f958` |

## Hosting notes

- Serve `.wasm` as `application/wasm` (GitHub Pages, Netlify, Vercel, and
  Python's `http.server` do this by default). Without it the game still
  loads but WebAssembly streaming compilation falls back to slower mode.
- The host lock in the HTML is disabled (`if (false)`) in this portable
  copy, so the game runs on any host, not only soflogames.com.
- Repo size is ~104 MB (two files over 45 MB each, under GitHub's 100 MB
  per-file limit). Do not use Git LFS for these files if you host via
  GitHub Pages — Pages serves LFS pointer files instead of the real files.
