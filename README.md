# Bankshot

A desktop browser tank game with 60 solo and 60 co-op arenas. Play [online](https://bankshot-n1kd.onrender.com/) or export a single offline HTML file.

## Develop

```sh
nix develop
npm ci --ignore-scripts
npm run dev
```

Open `http://127.0.0.1:8787` in two tabs to try Host Game and Join Game. Restart `npm run dev` after edits: the server loads the built files at startup.

`nix develop` uses the Node 22, zip and unzip packages in `flake.nix`. For the full devenv integration use `nix develop .#devenv --impure` from the repository root. Both use `flake.lock`. Without Nix, use Node 22.14 or newer and install zip and unzip for releases.

## Check and release

- `npm run check` checks formatting, import boundaries, types, tests and build budgets. The build rejects runtime import cycles and external page dependencies. GitHub Actions runs this on Node with the npm download cache. It doesn't build Nix, Docker or ZIPs.
- `npm run bench:network` reports simulation throughput and packet decode and validation times across all co-op arenas. CI logs timings without imposing machine-specific thresholds. Keep compact v1 field order stable for older tabs. Both WebRTC and relay traffic use `src/multiplayer/protocol.ts`.
- `npm run build` compiles the servers to `dist/server/` and writes `dist/site/` and `dist/Bankshot-Campaign.html`. The hosted page fetches content-hashed scripts and chapter audio. The offline file embeds the same code and assets.
- `npm run export` also creates and verifies the standalone, Wi-Fi and Render ZIPs under `dist/`. Share `Bankshot-Campaign.zip` for offline solo or CPU co-op. Never commit `dist/`.

Render is set to **After CI Checks Pass** for `main`. Failed or missing checks prevent automatic deployment. Keep the `push` trigger in `.github/workflows/check.yml` even if you also run checks on pull requests. The Docker build produces the site from source; only the hosted output, server and production dependency run in the final image. Restarts drop active rooms. See [online setup](ONLINE.txt).

## Code boundaries

| Directory | Responsibility |
| --- | --- |
| `src/campaign` | Typed layouts and chapter metadata. Import the complete roster through `index.ts`. |
| `src/simulation` | Strict TypeScript, no DOM. `arena()` creates a world; `tick()` advances it from inputs and emits effects. |
| `src/render` | Canvas drawing. Receives view state from the client, not the network. |
| `src/client` | Browser entry (`play.ts`), controls, menus, saves, sound and frame scheduling. |
| `src/multiplayer` | Lobby, transport, snapshots and guest prediction. The host owns combat. |
| `server` | Room signaling, relay, HTTP assets and separate LAN helper. |

The browser, simulation and servers use strict TypeScript. The core compiles separately without browser or Node globals. ESLint enforces the campaign, simulation and rendering import boundaries. `src/client/play.ts` wires the menu, audio and network modules together. Pass dependencies into their factories rather than importing the entry point.

## Adding content

- Keep `src/campaign/unit-id.ts` IDs stable. Saves and arena data use those numbers. Define stats, traits and counterplay together in `src/simulation/units.ts`.
- Assign each chapter a track in `src/campaign/chapters.ts`. Map that key to a WAV from `assets/audio/` in `src/client/tracks.ts`. The score renderer in `tools/` is not part of normal builds.
- Keep shared canvas colors in `src/render/palette.ts`, chapter colors in `src/render/themes/`, and one-off shading next to the drawing code. Branding lives in `assets/branding/`.
