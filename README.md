# Bankshot

[Play Bankshot](https://bankshot-n1kd.onrender.com/) in a desktop browser. The solo and co-op campaigns each have 60 arenas and separate progress.

- **Solo or CPU partner:** Choose **1P · Solo → Play** or **2P · Co-op → Play with CPU**. Both work offline in `Bankshot-Campaign.html`.
- **Two computers:** On the hosted site, choose **2P · Co-op → Host Game**. Share the invite link with your partner. They select **Join as P2**. Choose a level and select **Start together**. No installation is needed.
- **Two computers without internet:** Use the [local Wi-Fi helper](server/README.txt) on a trusted network. The standalone HTML alone doesn't include the helper.

Use WASD to drive, mouse to aim, hold left click to fire and Space to lay a mine. Esc pauses, R retries, M toggles sound and P shows performance stats. In multiplayer the host controls retries, resuming and level selection. Browser saves don't sync between the hosted site and local files.

## Develop

```sh
nix develop
npm ci --ignore-scripts
npm run dev
```

Open `http://127.0.0.1:8787` in two tabs to try Host Game and Join Game. Restart `npm run dev` after edits: the server loads the built files at startup.

`nix develop` uses the Node 22, zip and unzip packages in `flake.nix`. For the full devenv integration use `nix develop .#devenv --impure` from the repository root. Both use `flake.lock`. Without Nix, use the same Node 22.x line (22.14 or later) as CI and Docker. Install `zip` and `unzip` for releases.

## Check and release

- `npm run check` checks formatting, import boundaries, types, tests and build budgets. The build rejects runtime import cycles and external page dependencies. GitHub Actions runs this on Node with the npm download cache. It doesn't build Nix, Docker or ZIPs.
- `npm run bench:network` reports simulation throughput and packet decode and validation times across all co-op arenas. CI logs timings without imposing machine-specific thresholds. Keep compact v1 field order stable for older tabs. Both WebRTC and relay traffic use `src/multiplayer/protocol.ts`.
- `npm run build` compiles the servers to `dist/server/` and writes `dist/site/` and `dist/Bankshot-Campaign.html`. The hosted page fetches content-hashed scripts and chapter audio. The offline file embeds the same code and assets.
- `npm run export` rebuilds the game and checks the integrity of three ZIPs in `dist/`. Don't commit generated files.

| Archive | How to use it |
| --- | --- |
| `Bankshot-Campaign.zip` | Extract and open `Bankshot-Campaign.html` for offline solo or CPU co-op. |
| `Bankshot-WiFi.zip` | Extract the whole archive. Run `node lan/host.cjs` from the extracted folder. From a source checkout, use `node dist/server/host.cjs` after `npm run build` instead. |
| `Bankshot-Online-Service.zip` | Build the included Dockerfile to [host a service](ONLINE.txt). Use the full repository for development and tests. |

For Render, connect the GitHub repository and use **After CI Checks Pass** on `main`. Keep the `push` trigger in `.github/workflows/check.yml`. Verify the live commit in Render after a merge. Deployments disconnect active rooms.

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
