const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { gzipSync } = require("node:zlib");
const { createOnlineServer } = require("../dist/server/online.cjs");
const { loadAssets } = require("../dist/server/assets.cjs");

test("hosted scripts and tracks are cacheable; media byte ranges refer to the uncompressed WAV", async (t) => {
  const assets = loadAssets("assets");
  const script = Buffer.from("1+1");
  assets.set("/assets/v1/game.js", {
    data: script,
    compressed: gzipSync(script),
    audio: false,
  });
  const server = createOnlineServer("<title>Bankshot</title>", assets).listen(
    0,
    "127.0.0.1",
  );
  t.after(() => server.close());
  await once(server, "listening");
  const get = (path, opts) =>
    fetch(`http://127.0.0.1:${server.address().port}${path}`, opts);
  const js = await get("/assets/v1/game.js");
  assert.match(js.headers.get("content-type"), /javascript/);
  assert.match(js.headers.get("cache-control"), /immutable/);
  assert.equal(js.headers.get("content-encoding"), "gzip");
  assert.equal(await js.text(), "1+1");
  const wav = "/assets/v1/wooden-parade.wav";
  const head = await get(wav, {
    method: "HEAD",
    headers: { "accept-encoding": "identity" },
  });
  const size = assets.get(wav).data.length;
  assert.equal(head.headers.get("content-type"), "audio/wav");
  assert.equal(Number(head.headers.get("content-length")), size);
  for (const [range, start, end] of [
    ["0-3", 0, 3],
    ["-4", size - 4, size - 1],
    [`${size - 2}-`, size - 2, size - 1],
  ]) {
    const part = await get(wav, { headers: { range: `bytes=${range}` } });
    assert.equal(part.status, 206);
    assert.equal(
      part.headers.get("content-range"),
      `bytes ${start}-${end}/${size}`,
    );
    assert.deepEqual(
      Buffer.from(await part.arrayBuffer()),
      assets.get(wav).data.subarray(start, end + 1),
    );
  }
  assert.equal(
    (await get(wav, { headers: { range: `bytes=${size}-` } })).status,
    416,
  );
  assert.equal((await get("/assets/v1/online.cjs")).status, 404);
  assert.equal((await get(wav, { method: "POST" })).status, 404);
});
