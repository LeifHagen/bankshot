import parser from "@typescript-eslint/parser";

const layers = ["client", "multiplayer", "render", "simulation", "campaign"];
function boundary(layer, allowed) {
  const forbidden = layers.filter(
    (name) => name !== layer && !allowed.includes(name),
  );
  return {
    files: [`src/${layer}/**/*.{js,ts}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbidden.map((name) => `**/${name}/**`),
              message: `Keep ${layer} independent of ${forbidden.join(", ")}.`,
            },
          ],
        },
      ],
    },
  };
}
export default [
  {
    files: ["**/*.{js,cjs,ts}"],
    rules: {
      "no-unreachable": "error",
      "no-dupe-keys": "error",
      "no-constant-condition": "error",
      "no-fallthrough": "error",
      "no-redeclare": "error",
      "no-import-assign": "error",
    },
  },
  { files: ["**/*.ts"], languageOptions: { parser } },
  boundary("campaign", []),
  boundary("simulation", ["campaign"]),
  boundary("render", ["simulation", "campaign"]),
];
