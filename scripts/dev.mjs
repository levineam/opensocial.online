import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env, VITE_OSP_NETWORK: process.env.VITE_OSP_NETWORK || "mainnet" };
for (const key of Object.keys(env)) {
  if (key.startsWith("npm_config_workspace") || key === "npm_config_include_workspace_root") delete env[key];
}
execFileSync(process.execPath, ["scripts/build.mjs", "packages/proto", "packages/sdk"], { cwd: root, env, stdio: "inherit" });
execFileSync("npm", ["run", "dev", "--", ...process.argv.slice(2)], { cwd: resolve(root, "apps/web"), env, stdio: "inherit" });
