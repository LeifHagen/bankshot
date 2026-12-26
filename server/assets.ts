import type {
  IncomingMessage,
  ServerResponse,
  OutgoingHttpHeaders,
} from "node:http";
interface Asset {
  audio: boolean;
  data: Buffer;
  compressed: Buffer;
}
import * as fs from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

export function loadAssets(dir: string) {
  const assets = new Map<string, Asset>();
  for (const file of fs.readdirSync(dir)) {
    if (!/^[\w-]+\.(js|wav)$/.test(file)) continue;
    const audio = file.endsWith(".wav");
    const data = fs.readFileSync(join(dir, file));
    assets.set(`/assets/v1/${file}`, {
      audio,
      data,
      compressed: gzipSync(data),
    });
  }
  return assets;
}
export function serveAsset(
  req: IncomingMessage,
  res: ServerResponse,
  { audio, data, compressed }: Asset,
) {
  const headers: OutgoingHttpHeaders = {
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Type": audio ? "audio/wav" : "text/javascript; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    Vary: "Accept-Encoding",
  };
  if (audio) headers["Accept-Ranges"] = "bytes";
  const range =
    audio &&
    req.method === "GET" &&
    /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  let status = 200;
  if (range && (range[1] || range[2])) {
    const size = data.length;
    const start = range[1]
      ? Number(range[1])
      : Math.max(0, size - Number(range[2]));
    const end =
      range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end)
      return res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
    status = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    data = data.subarray(start, end + 1);
  } else if (
    /(?:^|,)\s*gzip\s*(?:,|$)/i.test(
      String(req.headers["accept-encoding"] ?? ""),
    )
  ) {
    headers["Content-Encoding"] = "gzip";
    data = compressed;
  }
  res
    .writeHead(status, { ...headers, "Content-Length": data.length })
    .end(data);
}
