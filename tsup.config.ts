import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: {
      core: "src/core.ts",
    },
    format: ["esm"],
    dts: true,
    clean: false,
    sourcemap: true,
    splitting: false,
    external: ["react", "react-dom"],
  },
  {
    entry: {
      react: "src/react.ts",
      index: "src/index.ts",
    },
    format: ["esm"],
    dts: true,
    clean: false,
    sourcemap: true,
    splitting: false,
    banner: {
      js: '"use client";',
    },
    external: ["react", "react-dom"],
  },
]);
