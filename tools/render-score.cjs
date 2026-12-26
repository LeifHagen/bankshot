const fs = require("node:fs");
const chapter = Number(process.argv[2] ?? 1);
const rate = 32000,
  eighth = [0.2, 0.18, 0.155, 0.16][chapter - 1];
const chords = {
  F: [41, 48, 57, 60, 65],
  C: [36, 43, 55, 58, 64],
  Dm: [38, 45, 53, 57, 62],
  Bb: [34, 41, 53, 58, 62],
  Gm: [43, 38, 55, 58, 62],
  A: [33, 40, 55, 57, 61],
  Am: [45, 40, 52, 57, 60],
};
// Six eighths per bar. Dashes sustain a note, dots leave space.
const hook = [
  ["F", "A4 - C5 F5 - E5"],
  ["C", "D5 C5 - G4 - ."],
  ["Bb", "F4 - A4 D5 - C5"],
  ["F", "A4 - - . G4 A4"],
  ["Dm", "A4 - C5 F5 - E5"],
  ["Gm", "D5 C5 Bb4 G4 - D5"],
  ["C", "C5 - Bb4 G4 - E4"],
  ["F", "F4 - - . . ."],
];
const answer = [
  ...hook.slice(0, 4),
  ["Dm", "A4 - C5 F5 - A5"],
  ["Bb", "G5 F5 D5 Bb4 - D5"],
  ["C", "E5 - D5 C5 G4 E4"],
  ["F", "F4 - - . . C5"],
];
const bridge = [
  ["Dm", "D5 - - A4 - F4"],
  ["A", "E4 - G4 A4 - C#5"],
  ["Dm", "D5 - - F5 - D5"],
  ["Am", "C5 - B4 A4 - ."],
  ["Bb", "Bb4 - - D5 - F5"],
  ["F", "A5 - G5 F5 - C5"],
  ["Gm", "D5 - F5 Bb4 - D5"],
  ["C", "E5 - - . G4 -"],
];
const yard = [
  ["Bb", "D5 - F5 D5 C5 Bb4"],
  ["F", "A4 - - C5 - ."],
  ["Gm", "G4 Bb4 D5 G5 - F5"],
  ["C", "E5 - D5 C5 - ."],
  ["Bb", "D5 - F5 D5 C5 Bb4"],
  ["Dm", "A4 - D5 F5 - A5"],
  ["Gm", "G5 F5 D5 Bb4 - G4"],
  ["C", "C5 - - G4 - ."],
];
const patrol = [
  ["Dm", "F5 E5 D5 A4 - ."],
  ["Am", "E5 D5 C5 A4 - ."],
  ["Bb", "D5 - C5 Bb4 F4 G4"],
  ["F", "A4 - - F4 - A4"],
  ["Gm", "Bb4 - D5 G5 - D5"],
  ["Dm", "F5 - D5 A4 - F4"],
  ["C", "G4 - C5 E5 D5 C5"],
  ["F", "A4 - - . . C5"],
];
const jungle = [
  ["Dm", "D4 . A4 D5 - C5"],
  ["Dm", "A4 F4 . D4 - ."],
  ["Gm", "G4 . Bb4 D5 - F5"],
  ["A", "E5 C#5 . A4 - ."],
  ["Dm", "D4 . A4 D5 - C5"],
  ["Bb", "Bb4 D5 . F5 - D5"],
  ["A", "E5 . C#5 A4 G4 E4"],
  ["Dm", "D4 - . D5 - ."],
];
const ruins = [
  ["Bb", "F5 - D5 Bb4 . F4"],
  ["C", "G4 C5 - E5 . G5"],
  ["Dm", "A5 - F5 D5 - A4"],
  ["Dm", "F4 . A4 C5 D5 ."],
  ["Gm", "D5 - Bb4 G4 . D4"],
  ["Bb", "F4 Bb4 - D5 . F5"],
  ["A", "E5 C#5 - E5 C#5 -"],
  ["A", "A4 - - . E4 C#4"],
];
const forge = [
  ["Dm", "D4 - A4 . F4 E4"],
  ["Dm", "D4 - . D5 C5 A4"],
  ["Bb", "Bb4 - F4 . D4 F4"],
  ["A", "E4 - - . E4 C#4"],
  ["Dm", "D4 - A4 . F4 E4"],
  ["Gm", "G4 - . D5 Bb4 G4"],
  ["Bb", "F4 D4 - Bb4 - A4"],
  ["A", "E4 - C#4 A3 - ."],
];
const molten = [
  ["Gm", "D5 - - G4 Bb4 D5"],
  ["Dm", "F5 - E5 D5 - A4"],
  ["Bb", "Bb4 - - F4 D4 F4"],
  ["F", "A4 - C5 F5 - ."],
  ["Gm", "D5 - - G4 Bb4 D5"],
  ["Bb", "F5 E5 D5 Bb4 - F4"],
  ["A", "A4 - E5 C#5 - A4"],
  ["A", "G4 E4 - C#4 - ."],
];
const song =
  chapter === 4
    ? [...forge, ...forge, ...molten, ...forge]
    : chapter === 2
      ? [...yard, ...patrol, ...yard, ...patrol]
      : chapter === 3
        ? [...jungle, ...jungle, ...ruins, ...jungle]
        : [
            ...hook,
            ...answer,
            ...bridge,
            ...answer.slice(0, 7),
            ["F", "F4 - - . . ."],
          ];
const size = Math.round(rate * song.length * 6 * eighth),
  mix = new Float32Array(size);
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const note = (name) =>
  12 * (Number(name.at(-1)) + 1) +
  { C: 0, "C#": 1, D: 2, E: 4, F: 5, G: 7, A: 9, Bb: 10, B: 11 }[
    name.slice(0, -1)
  ];
const tau = Math.PI * 2,
  sin = Math.sin;
let seed = 87;
function noise() {
  seed = (seed * 16807) % 2147483647;
  return seed / 1073741824 - 1;
}
function voice(start, duration, volume, sample) {
  const offset = Math.round(start * rate);
  for (let i = 0; i < duration * rate; i++) {
    const t = i / rate,
      fade = Math.min(1, t / 0.003, (duration - t) / 0.012);
    mix[(offset + i) % size] += volume * fade * sample(t);
  }
}
function pluck(at, midi, volume, length) {
  const w = tau * hz(midi);
  voice(
    at,
    length,
    volume,
    (t) =>
      Math.exp((-4 * t) / length) *
      (sin(w * t) +
        0.43 * sin(2 * w * t) +
        0.26 * Math.exp(-17 * t) * sin(3.003 * w * t)),
  );
}
function lead(at, midi, beats, volume) {
  const length = beats * eighth - 0.025,
    w = tau * hz(midi);
  voice(at, length + 0.055, volume, (t) => {
    const phase = w * t + 0.08 * sin(tau * 5.2 * t) * Math.min(1, t * 6);
    const env =
      Math.min(1, t / 0.026) *
      Math.exp(-1.45 * t) *
      Math.min(1, (length + 0.055 - t) / 0.078);
    return (
      env *
      (sin(phase) +
        0.17 * sin(phase * 2) +
        0.29 * sin(phase * 3) +
        0.055 * sin(phase * 5))
    );
  });
}
song.forEach(([harmony, melody], bar) => {
  const [bass, fifth, ...chord] = chords[harmony],
    notes = melody.split(" ");
  const middle = bar >= 16 && bar < 24;
  if (notes.length !== 6) throw Error(`Bad bar ${bar}`);
  notes.forEach((key, i) => {
    const at = (bar * 6 + i) * eighth;
    if (chapter === 4) {
      if (i === 0 || i === 2 || i === 3 || i === 5)
        voice(
          at,
          0.28,
          i === 0 ? 0.21 : 0.115,
          (t) =>
            Math.exp(-14 * t) *
            sin(
              tau * ((i === 2 ? 118 : 74) * t + 1.45 * (1 - Math.exp(-40 * t))),
            ),
        );
      if (i === 0 || i === 3) {
        const w = tau * hz(chord[0]);
        voice(
          at,
          0.55,
          0.051,
          (t) =>
            Math.exp(-7 * t) *
            (sin(w * t) + 0.58 * sin(2.73 * w * t) + 0.21 * sin(5.42 * w * t)),
        );
      }
    }
    if (chapter === 3 && (i === 1 || i === 3 || i === 5))
      voice(
        at,
        0.16,
        0.11,
        (t) => Math.exp(-24 * t) * sin(tau * (i === 3 ? 153 : 226) * t),
      );
    if (chapter === 2 && (i === 2 || i === 5))
      pluck(at, chord[1] + 12, 0.066, 0.28);
    if (i === 0 || i === 3) {
      pluck(at, i ? fifth : bass, i ? 0.18 : 0.24, 0.62);
      voice(
        at,
        0.19,
        0.12,
        (t) =>
          Math.exp(-21 * t) *
          sin(tau * (65 * t + 1.9 * (1 - Math.exp(-28 * t)))),
      );
    }
    if (i === 1 || i === 4)
      chord.forEach((n, j) =>
        pluck(at + j * 0.009, n, 0.067, middle ? 0.52 : 0.34),
      );
    if (i === 3 && !middle) {
      let last = 0;
      voice(at, 0.145, 0.065, (t) => {
        const s = noise(),
          hit = s - last;
        last = s;
        return Math.exp(-32 * t) * (hit + 0.7 * sin(1100 * t));
      });
    }
    if (i === 2 || i === 5)
      voice(at, 0.075, 0.032, (t) => Math.exp(-55 * t) * noise());
    if (key === "." || key === "-") return;
    const pitch = note(key);
    let length = 1;
    while (notes[i + length] === "-") length++;
    if (chapter === 4) {
      lead(at, pitch, length, 0.157);
      pluck(at, pitch - 12, 0.15, 0.56);
      pluck(at, pitch + 12, 0.046, 0.19);
    } else if (chapter === 3) {
      pluck(at, pitch, 0.21, 0.39);
      pluck(at, pitch + 12, 0.084, 0.18);
      if (middle) lead(at, pitch, length, 0.091);
    } else if (chapter === 2) {
      lead(at, pitch - 12, length, 0.135);
      pluck(at, pitch, 0.15, 0.45);
    } else lead(at, pitch, length, 0.176);
    if (bar >= 8 && !middle && (i === 0 || i === 3))
      pluck(at, pitch + 12, 0.047, 0.39);
    if (bar >= 24) lead(at, pitch - 12, length, 0.062);
  });
});
const wave = Buffer.alloc(44 + size * 2);
wave.write("RIFF");
wave.writeUInt32LE(wave.length - 8, 4);
wave.write("WAVEfmt ", 8);
wave.writeUInt32LE(16, 16);
wave.writeUInt16LE(1, 20);
wave.writeUInt16LE(1, 22);
wave.writeUInt32LE(rate, 24);
wave.writeUInt32LE(rate * 2, 28);
wave.writeUInt16LE(2, 32);
wave.writeUInt16LE(16, 34);
wave.write("data", 36);
wave.writeUInt32LE(size * 2, 40);
for (let i = 0; i < size; i++) {
  let value = mix[i];
  for (const [delay, level] of [
    [1171, 0.12],
    [2361, 0.085],
    [4195, 0.065],
    [7519, 0.042],
  ])
    value += mix[(i + size - delay) % size] * level;
  if (!Number.isFinite(value)) throw Error("Invalid sample");
  wave.writeInt16LE(Math.round(30000 * Math.tanh(1.28 * value)), 44 + i * 2);
}
const filename = ["wooden-parade", "garden-patrol", "canopy-run", "ember-rift"][
  chapter - 1
];
fs.writeFileSync(`${__dirname}/../assets/${filename}.wav`, wave);
