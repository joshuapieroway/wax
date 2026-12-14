# Wax

A quiet, offline-first desktop app for rating the albums and songs you actually
care about. Every score is a single decimal from **1.0** to **10.0** — no stars,
no half-points, no ambiguity.

Wax is built with Tauri 2, React 19, TypeScript, and Tailwind CSS v4, with a
dark Material Design 3 interface and eight switchable color themes.

## Highlights

- One-decimal scoring (`1.0`–`10.0`) for albums and individual tracks, `0` meaning
  unrated. Scroll over a score field to nudge it by a tenth.
- An empty library on first launch — nothing is pre-filled for you.
- Paste a Spotify album link in the creator to pull in the title, artist, year,
  cover art, accent colour, and full tracklist.
- Album pages with a centred score, per-track ratings, score spread, notes, and
  record details.
- A cross-album Songs view with filtering and sorting, plus an Insights page.
- Everything is stored on your machine. Export your library to JSON any time.

## Stack

| Layer      | Choice                                              |
| ---------- | --------------------------------------------------- |
| Shell      | Tauri 2 (Rust)                                      |
| UI         | React 19 + TypeScript                               |
| Styling    | Tailwind CSS v4 + Material Design 3 tokens          |
| Icons      | lucide-react                                        |
| Storage    | SQLite via `rusqlite` (browser dev: `localStorage`) |
| Networking | `ureq` for Spotify import; `tiny_http` + UDP for LAN sync |

## Commands

```bash
pnpm install          # install dependencies
pnpm dev              # run the web UI at http://localhost:1420
pnpm tauri dev        # run the full desktop app
pnpm build            # type-check + production web build
./run.sh              # install (if needed) and launch the desktop app
```

The desktop app requires the usual Tauri prerequisites for your platform
(Rust toolchain, and the system WebKit/WebView packages).

## Where your data lives

The desktop build keeps a single SQLite database in the Tauri app-data directory:

- Linux: `~/.local/share/com.wax.app/wax.sqlite3` (or similar, based on the bundle identifier)
- macOS: `~/Library/Application Support/<bundle identifier>/wax.sqlite3`
- Windows: `%APPDATA%\<bundle identifier>\wax.sqlite3`

Albums are stored as JSON payloads, so the schema stays simple and portable.
In the browser dev build, the same data falls back to the `wax.library.v1`
`localStorage` key. **Export library** writes a `wax-library.json` file.

To reset the desktop library for a fresh first launch, delete the SQLite file.
On the web, clear the `wax.library.v1` key.

## Adding an album

1. Open **Add album**.
2. Optionally paste a Spotify album link and press **Import** — Wax fills in the
   metadata and tracklist.
3. Adjust the title, artist, year, format, genre, label, and artwork.
4. Rate tracks and the album, then **Add to shelf**.

Imported artwork is downloaded and re-encoded as a compressed WebP data URL so
the library stays self-contained. If the download fails, the remote cover URL is
kept as a fallback.

## Syncing with your phone

Wax can keep the desktop library and the Android app in step over your own
Wi-Fi. There is no cloud account and nothing leaves the local network; if you
never turn it on, the app behaves exactly as before.

1. On the computer, open **Settings → Sync** and turn on **Share this library**.
   The panel shows a six-digit pairing code, the computer's Wi-Fi address, and
   the paired-device count.
2. On the phone, open **Settings → Sync**, tap **Find my PC**, pick the computer,
   and type the code. Pairing is needed once per computer. Android 17+ asks for
   nearby-device access the first time (its local-network permission); allow it
   so Wax can reach the computer.
3. After that, tap **Sync now** whenever you want to exchange changes. Each run
   sends only records this device changed and pulls back everything the
   computer has recorded since the last run.

If discovery cannot find the computer (some Wi-Fi networks drop broadcasts),
type the address shown on the computer into **PC address** on the phone.

Only one request per sync is made: `POST /v1/sync` carries the dirty albums and
deletions, and the computer replies with the changes the phone has not applied
yet. Pairing uses `POST /v1/pair`; discovery uses a UDP broadcast on port
`47822`. The HTTP port is `47821`, so allow both through the computer's firewall
(and keep both devices on the same subnet).

Files are merged per album, last write wins, using each record's `updatedAt`
stamp. A deletion is kept as a tombstone and beats any older copy of that album;
saving the album again clears the tombstone. Two devices editing different
tracks of the same album while offline is still one album-level choice: the
later save wins. The phone remembers the computer's change position, so a
dropped connection replays rather than skips records, and merging the same
record twice is harmless.

The pairing token and change position live in the phone's `localStorage` under
`wax.sync.peers.v1`; the computer stores paired tokens in its SQLite database.

The Android build declares Android's `ACCESS_LOCAL_NETWORK` permission in the
generated `src-tauri/gen/android/app/src/main/AndroidManifest.xml`. Android 17
blocks local sockets without it, so add it back if you regenerate the Android
project.

## Spotify import

- **Desktop:** the `import_spotify_album` Tauri command fetches the album embed
  (for the tracklist and artwork) and the album page (for the release year) with
  a short timeout, then returns structured data to the frontend.
- **Browser dev:** a Vite proxy (`/api/spotify` and `/api/spotify-meta`) stands in
  for the Rust command.

Release years come from Spotify's JSON-LD `datePublished`; the embed payload
reports `releaseDate` as `null`, so the browser proxy also requests the meta page
with a crawler user agent to recover the year.

## Theming

Wax ships eight curated dark palettes — **Mint**, **Sky**, **Violet**, **Rose**,
**Amber**, **Lagoon**, **Coral**, and **Graphite** — plus a **System colors** mode
that follows the phone's Material You wallpaper palette. Each preset defines the
same set of MD3 tokens, so every surface, accent, and rating tone follows the
choice.

The default tokens live in `src/styles.css`; the palette definitions and runtime
application live in `src/lib/theme.ts`. The appearance choice is saved under the
`wax.color-mode` and `wax.color-theme` `localStorage` keys.

Ratings paint themselves from `scoreTone()` in `src/lib/utils.ts`: each score maps
to a hue, and the control uses a soft background, matching-hue text, and a glow
instead of outlines. Scores in the UI share this tone so a `9.4` always feels the
same wherever it appears.

## Project layout

```
src/
  components/     # TopBar, AlbumCard, ScoreRating, UI primitives
  pages/          # Library, Album, Songs, Insights, CreateAlbum
  lib/            # api bridge, Spotify parsing, score helpers, utilities
  styles.css      # Tailwind + MD3 theme tokens
src-tauri/
  src/db.rs       # SQLite storage, schema migration, last-write-wins merge
  src/sync.rs     # LAN host, discovery, pairing, and the phone's sync client
  src/lib.rs      # Tauri commands + Spotify import
```
