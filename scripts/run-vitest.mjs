import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";

const temporaryDirectory = resolve(".tmp");
mkdirSync(temporaryDirectory, { recursive: true });

const executable = process.platform === "win32" ? "vitest.cmd" : "vitest";
const result = spawnSync(executable, process.argv.slice(2), {
  cwd: process.cwd(),
  env: {
    ...process.env,
    TMPDIR: temporaryDirectory,
    TEMP: temporaryDirectory,
    TMP: temporaryDirectory,
  },
  shell: process.platform === "win32",
  stdio: "inherit",
});

process.exit(result.status ?? 1);
