import type { Server, IncomingMessage } from "node:http";
function port(server: Server) {
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No listening port");
  return address.port;
}
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";

function local(address: string) {
  return /^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(
    address,
  );
}
export function createRoom(html: Buffer, addresses: string[]) {
  const hostKey = randomBytes(24).toString("hex"),
    guestKey = randomBytes(16).toString("hex");
  const peers = new Map<string, WebSocket>();
  const server = createServer((req, res) => {
    if (!allowed(req) || req.method !== "GET" || req.url !== "/")
      return res.writeHead(404).end();
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
    });
    res.end(html);
  });
  const origin = (address: string) => `http://${address}:${port(server)}`;
  const links = () => addresses.map((ip) => `${origin(ip)}/#join=${guestKey}`);
  function allowed(req: IncomingMessage) {
    return (
      local(req.socket.remoteAddress ?? "") &&
      ["127.0.0.1", ...addresses].some(
        (ip) => req.headers.host === origin(ip).slice(7),
      )
    );
  }
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
    perMessageDeflate: false,
  });
  server.on("upgrade", (req, socket, head) => {
    const host = req.url === "/host";
    if (
      !allowed(req) ||
      (!host && req.url !== "/join") ||
      (host && req.socket.remoteAddress !== "127.0.0.1") ||
      !(
        req.headers.origin === `http://${req.headers.host}` ||
        (host && req.headers.origin === "null")
      )
    )
      return socket.destroy();
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const role = host ? "host" : "join",
        other = host ? "join" : "host";
      const timeout = setTimeout(() => ws.terminate(), 5000);
      ws.on("error", () => ws.terminate());
      ws.on("close", () => {
        clearTimeout(timeout);
        if (peers.get(role) !== ws) return;
        peers.delete(role);
        peers.get(other)?.send(JSON.stringify({ type: "left" }));
      });
      ws.once("message", (data) => {
        clearTimeout(timeout);
        if (data.toString() !== (host ? hostKey : guestKey))
          return ws.close(4001, "Invalid invite");
        if (peers.has(role)) return ws.close(4002, "Seat taken");
        peers.set(role, ws);
        ws.send(
          JSON.stringify({ type: "welcome", links: host ? links() : [] }),
        );
        if (peers.has(other))
          for (const peer of peers.values())
            peer.send(JSON.stringify({ type: "paired" }));
        ws.on("message", (bytes, binary) => {
          const peer = peers.get(other);
          if (
            !Buffer.isBuffer(bytes) ||
            !peer ||
            binary ||
            (!host && bytes.length > 512)
          )
            return;
          let packet: unknown;
          try {
            packet = JSON.parse(bytes.toString());
          } catch {
            return;
          }
          if (
            !packet ||
            typeof packet !== "object" ||
            !("type" in packet) ||
            packet.type !== (host ? "frame" : "input")
          )
            return;
          if (peer.bufferedAmount > 1024 * 1024) return peer.terminate();
          peer.send(bytes, { binary: false });
        });
      });
    });
  });
  const waiting = new WeakSet<WebSocket>();
  const timer = setInterval(() => {
    for (const ws of peers.values()) {
      if (waiting.has(ws)) {
        ws.terminate();
        continue;
      }
      waiting.add(ws);
      ws.once("pong", () => waiting.delete(ws));
      ws.ping();
    }
  }, 3000);
  timer.unref();
  server.on("close", () => clearInterval(timer));
  return { server, hostKey, links };
}

if (require.main === module) {
  const file = join(__dirname, "..", "Bankshot-Campaign.html");
  const loopback = process.argv.includes("--loopback");
  const ips = loopback
    ? ["127.0.0.1"]
    : Object.values(networkInterfaces())
        .flatMap((items) => items ?? [])
        .filter((n) => n.family === "IPv4" && !n.internal && local(n.address))
        .map((n) => n.address);
  if (!ips.length) {
    console.error("Connect to a private Wi-Fi network first.");
    process.exit(1);
  }
  const room = createRoom(readFileSync(file), ips);
  room.server.listen(0, loopback ? "127.0.0.1" : "0.0.0.0", () => {
    const host = `${pathToFileURL(file)}#host=${port(room.server)}:${room.hostKey}`;
    console.log(
      `Open on this computer only:\n${host}\n\nShare one guest link on your Wi-Fi:\n${room.links().join("\n")}\n\nLeave this window open. Press Ctrl+C to stop.`,
    );
    if (process.platform === "darwin" && !loopback)
      require("node:child_process").spawn("open", [host]);
  });
}
