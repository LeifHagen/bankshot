Bankshot | Two-player co-op

Play online at https://bankshot-n1kd.onrender.com/ from two computers.
Choose 2P · Co-op, then Host Game. Share the link with your partner.
They select Join as P2. You choose the level and select Start together.
Neither player needs Node.js or a download.

Local play without internet

Use Bankshot-WiFi.zip on a trusted private network. Only the host needs
Node.js (use Node 22.14 or later in the 22.x series). The guest needs
just a browser. For solo or Play with CPU, open Bankshot-Campaign.html
without starting the helper.

Host (blue)
1. Extract the entire Wi-Fi ZIP. Keep lan/ next to Bankshot-Campaign.html.
2. From the extracted folder, run:

   node lan/host.cjs

   On macOS you can open lan/Start Wi-Fi.command instead. If you have the
   source checkout rather than the ZIP, run npm ci --ignore-scripts and
   npm run build from the repository root, then node dist/server/host.cjs.
3. Keep the terminal open. If the lobby doesn't open automatically, open
   the private file:/// link from the terminal on the host computer only.
   Allow local network access if prompted.
4. Share only the http:// guest link for your Wi-Fi adapter. Once P2
   connects, choose a level and select Start together.

Guest (white)
Open the guest link and select Join as P2. If disconnected, reopen that
link and rejoin. The host can then resume the game.

The host controls difficulty, retries and level progression. Local file
saves are separate from online saves. Keep the same browser and file path
when updating the game. Browser support for local file storage varies.

Press Ctrl+C in the host terminal to stop the helper. Each launch creates
new links. The local connection is unencrypted. Don't forward ports.
Guest network isolation, VPNs and firewalls can block local connections.
