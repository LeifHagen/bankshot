const { buildSync } = require("esbuild");
const { resolve } = require("node:path");

// Each VM represents a fresh browser tab with its own module state.
exports.bundle = (contents, external = []) =>
  buildSync({
    stdin: { contents, resolveDir: resolve(__dirname, "..") },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "gameModules",
    external,
    footer: { js: "gameModules;" },
  }).outputFiles[0].text;
