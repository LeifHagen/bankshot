BANKSHOT | Two computers on the same trusted Wi-Fi

HOST (blue)
Unzip the entire folder. Keep lan next to Bankshot-Campaign.html. The host needs Node.js 22+; dependencies are already included. On macOS open lan/Start Wi-Fi.command, or from a terminal in the unzipped folder run:

  node lan/host.cjs

Keep the terminal open. If the game doesn't open at the Wi-Fi lobby, paste the private file:/// host URL from the terminal into Chrome's address bar. Allow local network access if prompted. Do not share the host URL. Select the starting level and click Start together once P2 joins.

GUEST (white)
Open the http:// guest link shown by the host and click Join as P2. No installation or download is needed. If multiple links are listed, use the one for the host's Wi-Fi adapter. Guest Wi-Fi isolation, VPNs and firewalls can block connections. Use a trusted network only: the LAN connection is not encrypted. Do not forward ports.

Both: WASD to drive, mouse to aim, hold left click to fire, Space to mine, Esc to pause. The host resumes, retries (R) and advances the campaign. If P2 disconnects, reopen the same guest link and rejoin, then have the host resume. The surviving player keeps their own tank. The host's file and browser determine campaign progress and difficulty. To keep an existing save, put the lan folder beside the updated HTML at its usual path before launching. Guest storage is specific to the temporary address.

Press Ctrl+C in the host terminal when finished. Every launch creates a new invite. For solo or CPU co-op just open Bankshot-Campaign.html; no helper needed.
