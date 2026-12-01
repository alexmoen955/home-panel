// Builds install/: everything that goes on Home Assistant for the first install.
//   install/index.html          the loader (stays; rarely changes)
//   install/local/              the copy of the panel that is bundled with it
//   install/config.example.json copy to config.json and edit
// Run `npm run build` first (npm run bundle does both).
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";

if (!existsSync("dist/app.js")) throw new Error("dist/ is missing: run npm run build first");
rmSync("install", { recursive: true, force: true });
mkdirSync("install/local", { recursive: true });
cpSync("loader/index.html", "install/index.html");
cpSync("config.example.json", "install/config.example.json");
for (const name of readdirSync("dist")) {
  if (name === "index.html") continue; // the loader is the page; dist/index.html is for running dist/ on its own
  cpSync(`dist/${name}`, `install/local/${name}`, { recursive: true });
}
console.log("install/ is ready");
