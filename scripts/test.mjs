import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (key.startsWith("npm_config_workspace") || key === "npm_config_include_workspace_root") delete env[key];
}
execFileSync(process.execPath, ["scripts/build.mjs", "packages/proto", "packages/sdk"], { cwd: root, env, stdio: "inherit" });
const { workspaces } = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
let failed = false;
for (const workspace of workspaces) {
  console.log(`[test] ${workspace}`);
  try {
    execFileSync("npm", ["test"], { cwd: resolve(root, workspace), env, stdio: "inherit" });
  } catch {
    failed = true;
  }
}
process.exitCode = failed ? 1 : 0;
