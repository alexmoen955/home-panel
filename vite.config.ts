import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// One stamp per build; the release workflow sets PANEL_VERSION to the release tag.
const build = new Date().toISOString();

export default defineConfig(({ command }) => ({
  base: "./", // relative URLs: works from /local/home-panel/, from a CDN folder or anywhere else
  define: {
    __BUILD__: JSON.stringify(build),
    __VERSION__: JSON.stringify(process.env.PANEL_VERSION ?? (command === "build" ? `v${pkg.version}` : "dev")),
  },
  build: {
    target: "es2020",
    outDir: "dist",
    sourcemap: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        // Fixed names: loader/index.html loads app.js and app.css from a release folder.
        entryFileNames: "app.js",
        chunkFileNames: "chunk-[hash].js",
        assetFileNames: (asset: { names?: string[]; name?: string }) => {
          const name = asset.names?.[0] ?? asset.name ?? "";
          return name.endsWith(".css") ? "app.css" : "assets/[name]-[hash][extname]";
        },
      },
    },
  },
  plugins: [
    {
      name: "version-json",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: JSON.stringify({ build, version: process.env.PANEL_VERSION ?? `v${pkg.version}` }),
        });
      },
    },
  ],
}));
