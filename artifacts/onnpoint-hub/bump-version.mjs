import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const versionFile = join(__dirname, "src/version.ts");

const content = readFileSync(versionFile, "utf8");
const match = content.match(/APP_VERSION = "v(\d+)\.(\d+)"/);
if (!match) {
  console.log("Could not parse version, skipping bump.");
  process.exit(0);
}

const major = parseInt(match[1], 10);
const minor = parseInt(match[2], 10) + 1;
const newVersion = `v${major}.${minor}`;

writeFileSync(versionFile, `export const APP_VERSION = "${newVersion}";\n`);
console.log(`Version bumped to ${newVersion}`);
