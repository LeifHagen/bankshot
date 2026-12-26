const test = require("node:test");
const assert = require("node:assert/strict");
const { bundle } = require("./modules.cjs");
const vm = require("node:vm");
const {
  arena,
  tick,
  move,
  shoot,
  advance,
  mine,
  touches,
  maps,
  bankAngle,
  geckoHidden,
  duoMaps,
  previewInputs,
} = vm.runInNewContext(
  bundle(`
 export * from './src/simulation/arena';
 export * from './src/simulation/combat';
 export * from './src/simulation/enemies';
 export * from './src/simulation/geometry';
 export * from './src/simulation/tick';
 export * from './src/simulation/wingman';
 export * from './src/campaign/index';`),
);
const quiet = () => {};
const guideCode = bundle(
  `export * from './src/client/profile'; export * from './src/client/traits'; export * from './src/simulation/units';`,
);
function guideSave(saved) {
  return vm.runInNewContext(guideCode, {
    localStorage: { getItem: () => JSON.stringify(saved) },
  });
}
test("discoveries include cleared levels in both campaigns without revealing the next arena", () => {
  const { profile, discover } = guideSave({ cleared: 1, duoCleared: 2 });
  const expected = new Set(
    [...maps[0][2], ...duoMaps[0].enemies, ...duoMaps[1].enemies].map(
      (e) => e[0],
    ),
  );
  assert.deepEqual(new Set(profile.seen), expected);
  assert.equal(discover(profile, [0, 21, 21]), true);
  assert.equal(discover(profile, [21]), false);
  assert.deepEqual(
    new Set(guideSave(profile).profile.seen),
    new Set([...expected, 21]),
  );
  assert.equal(guideSave({}).profile.seen.length, 0);
});
test("the compendium covers every enemy with the health used in both campaigns", () => {
  const { profile, types, bossIds, bossTraits, tactics, unitHealth } =
    guideSave({ cleared: 60 });
  assert.equal(new Set(profile.seen).size, types.length - 1);
  for (const id of profile.seen)
    assert(tactics[id] || bossTraits[bossIds.indexOf(id)]);
  for (const coop of [false, true])
    for (const i of maps.keys())
      for (const tank of arena(i, 1, coop).tanks)
        assert.equal(unitHealth(tank.id, coop), tank.maxHp);
});
function run(g, seconds, input = {}, emit = quiet) {
  for (let i = 0; i < seconds * 120; i++) {
    const state = tick(
      g,
      { dx: 0, dy: 0, x: 950, y: 275, ...input },
      1 / 120,
      emit,
    );
    if (state !== "playing") return state;
  }
  return "playing";
}
test("all spawns are clear and terrain does not overlap", () => {
  for (const i of maps.keys()) {
    const g = arena(i);
    for (const t of g.tanks)
      assert(
        ![...g.walls, ...g.pits].some((w) => touches(t.x, t.y, 21, w)),
        maps[i][0],
      );
    for (const p of g.pits)
      for (const w of g.walls)
        assert(
          p.x >= w.x + w.width ||
            w.x >= p.x + p.width ||
            p.y >= w.y + w.height ||
            w.y >= p.y + p.height,
          maps[i][0],
        );
  }
});
for (const coop of [false, true])
  test(`${coop ? "Co-op" : "Solo"}: four complete chapters with connected spawns`, () => {
    const levels = coop ? duoMaps : maps;
    assert.equal(levels.length, 60);
    for (const i of levels.keys()) {
      const g = arena(i, 1, coop),
        name = g.mission?.name ?? maps[i][0];
      if (coop) {
        assert.equal(g.players.length, 2, name);
        assert.equal(g.mission.chapter, g.chapter, name);
        assert.equal(
          new Set(g.tanks.map((t) => t.x + t.y * g.width)).size,
          g.tanks.length,
          name,
        );
        if (g.challenge) assert(g.tanks.length >= 18, name);
        if (g.boss) {
          assert.equal(g.tanks.length, 3, name);
          assert.equal(g.boss.id, [12, 13, 14, 21][g.chapter], name);
        }
      }
      assert.equal(g.width, 1000 + 200 * Math.floor(i / 15));
      const blocks = [...g.pits, ...g.walls];
      for (const b of [...blocks, ...g.terrain])
        assert(
          b.x >= 0 &&
            b.y >= 0 &&
            b.x + b.width <= g.width &&
            b.y + b.height <= g.height,
          name,
        );
      const seen = new Set(),
        queue = [g.player];
      for (const { x, y } of queue) {
        const key = x + g.width * y;
        if (
          seen.has(key) ||
          x < 0 ||
          x > g.width ||
          y < 0 ||
          y > g.height ||
          blocks.some((w) => touches(x, y, 21, w))
        )
          continue;
        seen.add(key);
        queue.push(
          { x: x + 50, y },
          { x: x - 50, y },
          { x, y: y - 50 },
          { x, y: y + 50 },
        );
      }
      for (const t of g.tanks) assert(seen.has(t.x + g.width * t.y), name);
      if (coop) {
        for (let n = 0; n < 180; n++) {
          const [a, b] = previewInputs(g, { dx: 0, dy: 0, x: 500, y: 200 });
          if (tick(g, a, 1 / 120, quiet, b) !== "playing") break;
        }
      } else run(g, 3);
      for (const t of g.tanks) assert(Number.isFinite(t.x + t.y + t.aim), name);
    }
  });
test("both slots accept independent commands, with separate ammunition and mines", () => {
  const g = arena(0, 1, true),
    [p, q] = g.players;
  tick(g, { dx: 1, dy: 0, x: 500, y: 125, fire: true }, 1 / 120, quiet, {
    dx: -1,
    dy: 0,
    x: 0,
    y: 425,
    mine: true,
  });
  assert(p.x > 125 && q.x < 125);
  assert.equal(p.ammo, 2);
  assert.equal(q.ammo, 3);
  assert.equal(g.mines[0].owner, q);
  assert.equal(g.shots[0].owner, p);
  assert(
    g.tanks.some((t) => t.focus === p) && g.tanks.some((t) => t.focus === q),
  );
});
test("one surviving player keeps the round alive and inherits preview controls", () => {
  const g = arena(0, 1, true),
    [p, q] = g.players;
  const command = { dx: 0, dy: 1, x: 100, y: 425 };
  p.alive = false;
  const [a, b] = previewInputs(g, command);
  assert.equal(b, command);
  assert.equal(tick(g, a, 1 / 120, quiet, b), "playing");
  assert(q.y > 425);
  assert(g.tanks.filter((t) => t.id).every((t) => t.focus === q));
  q.alive = false;
  assert.equal(tick(g, null, 1 / 120, quiet), "lost");
});
test("allied fire passes through a partner, but their own ricochet still counts", () => {
  const g = arena(0, 1, true),
    [p, q] = g.players;
  q.x = p.x + 60;
  q.y = p.y;
  p.aim = 0;
  shoot(g, p, quiet);
  const s = g.shots[0];
  for (let i = 0; i < 25; i++) advance(g, s, 1 / 120, quiet);
  assert(q.alive && !s.dead);
  s.dx *= -1;
  s.armed = true;
  for (let i = 0; i < 25 && !s.dead; i++) advance(g, s, 1 / 120, quiet);
  assert(!p.alive && q.alive);
});
function reachesShot(g) {
  const partner = g.players[1];
  for (let n = 0; n < 1200; n++) {
    const [, plan] = previewInputs(g, {});
    if (plan.fire) return true;
    move(g, partner, plan.dx, plan.dy, 1 / 120);
    g.time += 1 / 120;
  }
  return false;
}
test("wingman can reach a firing lane from every co-op start against stationary defenders", () => {
  for (const i of duoMaps.keys()) {
    const g = arena(i, 1, true);
    assert(reachesShot(g), g.mission.name);
  }
});
test("wingman can back out of a rounded wall corner and turn into a one-tile passage", () => {
  const g = arena(0, 1, true);
  g.tanks.length = 3;
  g.walls = [{ x: 250, y: 50, width: 50, height: 350 }];
  Object.assign(g.players[1], { x: 234, y: 415 });
  Object.assign(g.tanks[2], { x: 375, y: 125 });
  g.pits = [{ x: 200, y: 450, width: 200, height: 100 }];
  assert(reachesShot(g));
});
test("grass slows tracks and gold lanes accelerate them", () => {
  for (const [level, factor] of [
    [15, 0.58],
    [30, 1.55],
  ]) {
    const g = arena(level),
      t = g.player;
    t.x = g.terrain[0].x + 25;
    t.y = g.terrain[0].y + 25;
    const x = t.x;
    move(g, t, 1, 0, 0.05);
    assert(Math.abs(t.x - x - 190 * 0.05 * factor) < 0.001);
  }
});
function duel(index) {
  const g = arena(index);
  g.tanks.length = 2;
  g.pits = [];
  g.terrain = [];
  g.walls = [];
  const foe = g.tanks[1];
  foe.x = g.player.x + 400;
  foe.y = g.player.y;
  foe.cool = 0;
  return g;
}
test("Jack gets one speed boost on the first ricochet", () => {
  const g = duel(7),
    t = g.tanks[1];
  t.aim = Math.PI / 2;
  shoot(g, t, quiet);
  const s = g.shots[0],
    speed = Math.abs(s.dy);
  for (let i = 0; i < 180 && !s.armed; i++) advance(g, s, 1 / 120, quiet);
  assert(s.armed && Math.abs(s.dy) > speed * 2);
});
test("Sprinkler shoots rotating groups of four without cancelling its own shells", () => {
  const g = duel(21);
  run(g, 0.1);
  assert.equal(g.shots.length, 4);
  const first = g.shots[0];
  run(g, 0.32);
  assert.equal(g.shots.length, 8);
  assert.notEqual(g.shots[4].dy, first.dy);
});
test("difficulty scales enemy but not player movement and fire", () => {
  for (const speed of [0.75, 1, 1.25]) {
    const g = arena(1, speed),
      enemy = g.tanks[1];
    for (const t of [g.player, enemy]) {
      const start = t.x;
      t.cool = 0;
      move(g, t, 1, 0, 0.02);
      shoot(g, t, quiet);
      const ratio = t.id ? speed : 1;
      assert(Math.abs(t.x - start - (t.id ? 295 : 190) * 0.02 * ratio) < 0.001);
      assert.equal(Math.abs(g.shots.at(-1).dx), (t.id ? 245 : 385) * ratio);
    }
  }
});
test("Mirage marks a safe landing before blinking", () => {
  const jungle = duel(35),
    foe = jungle.tanks[1];
  foe.mine = 0;
  foe.cool = 10;
  run(jungle, 0.1);
  const spot = foe.destination;
  assert(spot);
  assert.notEqual(foe.x, spot.x);
  run(jungle, 1);
  assert.equal(foe.x, spot.x);
  assert.equal(foe.y, spot.y);
});
test("Anvil needs two hits and hot vents punish lingering", () => {
  const g = duel(47),
    foe = g.tanks[1];
  foe.cool = 10;
  foe.x = 250;
  for (const hp of [1, 0]) {
    g.player.cool = 0;
    shoot(g, g.player, quiet);
    const s = g.shots.at(-1);
    while (!s.dead) advance(g, s, 1 / 120, quiet);
    assert.equal(foe.hp, hp);
    assert.equal(foe.alive, hp > 0);
  }
  const vent = duel(45);
  vent.tanks[1].cool = 10;
  vent.terrain = [{ x: 100, y: 400, width: 50, height: 50 }];
  assert.equal(run(vent, 1), "playing");
  assert.equal(run(vent, 1), "lost");
});
test("Ram commits to its telegraph, so stepping aside evades it", () => {
  const g = duel(15);
  run(g, 0.1);
  assert(g.tanks[1].locked);
  run(g, 0.6, { dy: -1 });
  assert(g.tanks[1].charging);
  assert.equal(run(g, 1), "playing");
  assert.equal(run(duel(15), 1.6), "lost");
});
test("Bastion blocks frontal hits until it opens to fire", () => {
  for (const closed of [true, false]) {
    const g = duel(18),
      enemy = g.tanks[1];
    enemy.x = g.player.x + 180;
    enemy.cool = closed ? 2 : 0;
    run(g, 0.6, { fire: true });
    assert.equal(enemy.alive, closed);
  }
});
test("Gecko hides between attacks until a living player is within 85 pixels", () => {
  const g = arena(30, 1, true),
    foe = g.tanks.find((t) => t.id === 10);
  g.tanks = [...g.players, foe];
  const ally = g.players[1];
  Object.assign(foe, { x: ally.x + 100, y: ally.y });
  assert(geckoHidden(g, foe));
  assert.equal(previewInputs(g, {})[1], null);
  foe.x = ally.x + 85;
  assert(!geckoHidden(g, foe));
  ally.alive = false;
  assert(geckoHidden(g, foe));
  foe.locked = true;
  assert(!geckoHidden(g, foe));
  foe.locked = false;
  foe.recoil = 0.1;
  assert(!geckoHidden(g, foe));
});
test("a landing triggers one eruption instead of unmasked explosion particles", () => {
  const g = duel(59);
  g.boss.mine = 0;
  let count = 0;
  run(g, 1.5, { dy: 1 }, (kind) => {
    if (kind === "eruption") count++;
  });
  assert.equal(count, 1);
});
test("Gecko leaves a trail while stalking and Tempest fires a seven-shot sweep", () => {
  const g = duel(30);
  g.tanks[1].cool = 1;
  run(g, 0.25);
  assert(g.tracks.length > 0);
  const volley = duel(33);
  let shots = 0;
  run(volley, 1.3, {}, (kind) => {
    if (kind === "fire") shots++;
  });
  assert.equal(shots, 7);
});
test("a full swarm precedes each solo boss", () => {
  for (let chapter = 0; chapter < 4; chapter++) {
    const g = arena(chapter * 15 + 13);
    assert(g.challenge);
    assert.equal(g.tanks.length - 1, [16, 18, 20, 20][chapter]);
    assert.equal(
      new Set(g.tanks.map((t) => t.x + g.width * t.y)).size,
      g.tanks.length,
    );
    const fight = arena(g.index + 1);
    assert.equal(fight.tanks.length, 2);
    assert.equal(fight.boss.hp, 8 + chapter * 2);
  }
});
test("boss armor takes one damage per shot, three per mine and only clears at zero", () => {
  const g = arena(14);
  g.walls = [];
  g.pits = [];
  const b = g.boss;
  b.x = 340;
  b.y = g.player.y;
  for (let i = 0; i < 2; i++) {
    g.player.cool = 0;
    shoot(g, g.player, quiet);
    const s = g.shots.at(-1);
    while (!s.dead) advance(g, s, 1 / 120, quiet);
  }
  assert.equal(b.hp, 6);
  for (const expected of ["playing", "won"]) {
    g.mines.push({ x: b.x, y: b.y, life: 0, arm: 0, owner: g.player });
    assert.equal(run(g, 1 / 120), expected);
  }
  assert.equal(b.hp, 0);
  assert.equal(arena(14).boss.hp, 8);
});
test("boss attacks combine each chapter’s elite mechanics", () => {
  const king = duel(14);
  king.boss.mine = 0;
  run(king, 0.7);
  assert(king.mines.length);
  assert.equal(king.shots[0].banks, 2);
  const yard = duel(29);
  run(yard, 0.8);
  assert(yard.boss.charging);
  run(yard, 1, { dy: -1 });
  assert(yard.boss.recovering);
  const jungle = duel(44);
  let fired = 0;
  run(jungle, 1.5, {}, (kind) => {
    if (kind === "fire") fired++;
  });
  assert.equal(fired, 7);
});
test("jungle boss clears the narrow bend and attacks the starting lane", () => {
  const g = arena(44);
  let shots = 0;
  run(g, 5, {}, (kind) => {
    if (kind === "fire") shots++;
  });
  assert(shots >= 7);
  assert(g.boss.x < 1000);
});
test("a mine opens a traversable shortcut inside each switchback", () => {
  for (const i of [3, 20, 37]) {
    const g = arena(i),
      crate = g.walls.find((w) => w.crate),
      p = g.player;
    const start = crate.x - 25;
    p.x = start;
    p.y = crate.y + 25;
    for (let n = 0; n < 80; n++) move(g, p, 1, 0, 1 / 120);
    assert(p.x < crate.x);
    mine(g, p);
    g.mines[0].life = 0;
    p.x = 25;
    run(g, 1 / 120);
    p.x = start;
    for (let n = 0; n < 80; n++) move(g, p, 1, 0, 1 / 120);
    assert(p.x > crate.x + crate.width);
  }
});
test("jungle turret turns continuously and holds through a sweep", () => {
  const g = arena(44);
  let locked = false;
  for (let i = 0; i < 400; i++) {
    const before = g.boss.aim;
    const shooting = g.boss.locked;
    if (run(g, 1 / 120) !== "playing") break;
    assert(Math.abs(g.boss.aim - before) <= 5 / 120 + 0.0001);
    if (shooting) {
      assert.equal(g.boss.aim, before);
      locked = true;
    }
  }
  assert(locked);
});
test("Cinder leaves a temporary lethal trail but not over pits", () => {
  const g = duel(45);
  const t = g.tanks[1];
  t.aim = Math.PI;
  t.cool = 0;
  g.pits = [{ x: 350, y: 0, width: 50, height: 850 }];
  shoot(g, t, quiet);
  run(g, 0.75);
  assert(g.zones.length > 0);
  assert(!g.zones.some((z) => z.x >= 350 && z.x <= 400));
  g.shots = [];
  t.cool = 10;
  g.player.x = g.zones[0].x;
  assert.equal(run(g, 0.1), "lost");
  const safe = duel(45);
  safe.tanks[1].cool = 10;
  safe.zones = [
    { kind: "ember", delay: 0, life: 0.2, x: 300, y: 100, radius: 11 },
  ];
  run(safe, 0.3);
  assert.equal(safe.zones.length, 0);
});
test("Crucible telegraphs every live fire lane and drops its shield between attacks", () => {
  for (const [hp, count, windup] of [
    [14, 3, 0.62],
    [7, 5, 0.46],
  ]) {
    const g = duel(59),
      b = g.boss;
    b.hp = hp;
    b.mine = 10;
    run(g, 0.1);
    assert(b.shield && b.locked);
    assert.equal(g.shots.length, 0);
    const lanes = b.lanes.map((a) => b.aim + a);
    assert.equal(lanes.length, count);
    run(g, windup);
    assert(!b.shield);
    assert.equal(g.shots.length, count);
    g.shots.forEach((s, i) =>
      assert(Math.abs(s.dy - 355 * Math.sin(lanes[i])) < 0.001),
    );
    run(g, 0.35, { dy: 1 });
    assert.equal(b.attack, "strike");
    assert(b.locked);
    const aim = b.aim;
    assert(aim < Math.PI && aim > Math.PI / 2);
    run(g, 0.2, { dy: -1 });
    assert.equal(b.aim, aim);
    run(g, 0.26, { dy: -1 });
    assert.equal(b.attack, "recover");
    assert(!b.shield);
    assert(g.shots.some((s) => Math.abs(Math.hypot(s.dx, s.dy) - 505) < 0.01));
  }
});
test("Crucible pressures the other gunner with eruptions and switches to a lone survivor", () => {
  const g = arena(59, 1, true),
    boss = g.boss;
  boss.mine = 0;
  tick(g, null, 1 / 120, quiet);
  const other = g.players.find((p) => p !== boss.focus);
  assert.equal(g.zones[0].x, other.x);
  assert.equal(g.zones[0].y, other.y);
  other.alive = false;
  boss.mine = 0;
  tick(g, null, 1 / 120, quiet);
  assert.equal(g.zones[1].x, boss.focus.x);
  assert.equal(g.zones[1].y, boss.focus.y);
});
test("the lava boss combines eruptions and incendiary fire", () => {
  const g = duel(59);
  g.boss.mine = 0;
  run(g, 0.95);
  assert(g.zones.some((z) => z.kind === "blast"));
  assert(g.zones.some((z) => z.kind === "ember"));
});
test("holding fire exhausts three rounds, then reloads", () => {
  const g = arena(0);
  g.walls = [];
  for (const t of g.tanks.slice(1)) t.cool = 10;
  let shots = 0;
  const fire = (kind) => {
    if (kind === "fire") shots++;
  };
  run(g, 2.3, { fire: true }, fire);
  assert.equal(shots, 3);
  assert.equal(g.player.ammo, 0);
  run(g, 0.3, { fire: true }, fire);
  assert.equal(shots, 4);
});
test("pits stop both factions but allow a shell through", () => {
  const g = arena(0);
  g.walls = [];
  g.pits = [{ x: 200, y: 0, width: 50, height: 550 }];
  const enemy = g.tanks[1];
  enemy.id = 2;
  enemy.x = 325;
  enemy.y = 275;
  for (let i = 0; i < 120; i++) {
    move(g, g.player, 1, 0, 1 / 120);
    move(g, enemy, -1, 0, 1 / 120);
  }
  assert(g.player.x <= 179 && enemy.x >= 271);
  shoot(g, g.player, quiet);
  const shell = g.shots[0];
  while (!shell.dead) advance(g, shell, 1 / 120, quiet);
  assert(!enemy.alive);
});
test("hound rounds cover and rams a stationary player", () => {
  assert.equal(run(arena(2), 4), "lost");
});
test("a mine catches the pursuing hound after the player escapes", () => {
  const g = arena(2);
  run(g, 1.6);
  mine(g, g.player);
  run(g, 1, { dy: -1 });
  run(g, 2);
  assert(!g.tanks[1].alive);
  assert(g.player.alive);
});
test("front shield stops direct fire but not rear hits", () => {
  for (const front of [true, false]) {
    const g = arena(2),
      hound = g.tanks[1];
    hound.x = 200;
    hound.aim = front ? Math.PI : 0;
    shoot(g, g.player, quiet);
    const shell = g.shots[0];
    while (!shell.dead) advance(g, shell, 1 / 120, quiet);
    assert.equal(hound.alive, front);
  }
});
test("Prism can bank a shot past the center wall", () => {
  const g = arena(4),
    prism = g.tanks[1];
  assert(Number.isFinite(bankAngle(g, prism)));
});
test("returning shells spare Prism but not the player", () => {
  for (const id of [0, 3]) {
    const g = arena(4),
      t = g.tanks.find((t) => t.id === id);
    t.aim = id ? 0 : Math.PI;
    t.cool = 0;
    shoot(g, t, quiet);
    const shell = g.shots[0];
    for (let i = 0; i < 115 && !shell.dead; i++)
      advance(g, shell, 1 / 120, quiet);
    assert(shell.armed);
    assert.equal(t.alive, id === 3);
  }
});
test("Mortar warns before a mine lands behind cover and lets the player escape", () => {
  const g = arena(8);
  run(g, 1.5);
  assert(g.mines[0].flight > 0);
  assert.equal(g.mines[0].x, g.player.x);
  assert.equal(run(g, 1.5, { dy: -1 }), "playing");
  assert(g.mines[0].arm < 0);
  assert.equal(run(arena(8), 3), "lost");
});
test("movement leaves temporary tracks for both factions", () => {
  const g = arena(8);
  run(g, 0.4, { dy: -1 });
  assert(g.tracks.some((m) => m.x === 125));
  assert(g.tracks.some((m) => m.x > 500));
  g.time += 13;
  run(g, 1 / 120);
  assert(g.tracks.every((m) => m.time > 13));
});
test("opening arena punishes standing still", () =>
  assert.equal(run(arena(0), 6), "lost"));
