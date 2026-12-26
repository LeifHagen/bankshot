const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once, on } = require("node:events");
const WebSocket = require("ws");
const { createOnlineServer } = require("../dist/server/online.cjs");

async function setup(t) {
  const server = createOnlineServer("<title>Bankshot</title>").listen(
    0,
    "127.0.0.1",
  );
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const clients = [];
  t.after(() => {
    for (const ws of clients) ws.terminate();
    server.close();
  });
  async function connect(key) {
    const ws = new WebSocket(origin.replace("http:", "ws:") + "/rooms/v1", {
      origin,
    });
    clients.push(ws);
    const stream = on(ws, "message");
    const closed = once(ws, "close");
    await once(ws, "open");
    ws.send(key);
    return {
      ws,
      closed,
      next: async () => JSON.parse((await stream.next()).value[0].toString()),
      send: (msg) => ws.send(JSON.stringify(msg)),
    };
  }
  return { origin, connect };
}
test(
  "the online page and two simultaneous rooms keep their own invites and traffic",
  { timeout: 4000 },
  async (t) => {
    const { origin, connect } = await setup(t);
    assert.match(await (await fetch(origin)).text(), /bankshot-online/);
    const a = await connect("new"),
      b = await connect("new");
    const codeA = (await a.next()).code,
      codeB = (await b.next()).code;
    assert.match(codeA, /^[A-HJ-NP-Z2-9]{6}$/);
    assert.notEqual(codeA, codeB);
    const one = await connect(codeA),
      two = await connect(codeB);
    for (const guest of [one, two])
      assert.equal((await guest.next()).type, "welcome");
    for (const peer of [one, two, a, b])
      assert.equal((await peer.next()).type, "paired");
    const full = await connect(codeA);
    assert.equal((await full.closed)[0], 4002);
    one.send({ type: "frame", fake: true });
    one.send({ type: "input", dx: 1 });
    two.send({ type: "input", dx: -1 });
    assert.deepEqual(await a.next(), { type: "input", dx: 1 });
    assert.deepEqual(await b.next(), { type: "input", dx: -1 });
    a.send({ type: "signal", description: { type: "offer" } });
    b.send({ type: "frame", round: 4 });
    assert.equal((await one.next()).description.type, "offer");
    assert.equal((await two.next()).round, 4);
  },
);
test(
  "guest can reconnect until the host leaves and invalidates the room",
  { timeout: 4000 },
  async (t) => {
    const { connect } = await setup(t);
    const host = await connect("new"),
      { code } = await host.next();
    const guest = await connect(code);
    assert.equal((await host.next()).type, "paired");
    guest.ws.close();
    assert.equal((await host.next()).type, "left");
    const back = await connect(code);
    assert.equal((await host.next()).type, "paired");
    host.ws.close();
    assert.equal((await back.closed)[0], 4003);
    const stale = await connect(code);
    assert.equal((await stale.closed)[0], 4001);
  },
);
