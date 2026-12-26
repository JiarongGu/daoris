// Puts the Node that packs the window beside the host, with its licence. electron-builder takes a file from outside only by a path
// relative to this folder, and Node may be on another drive. And sees to it that all of the host is there: it leaves some out in silence.
import { copyFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

export default function packNode({ appOutDir }) {
  const host = join(appOutDir, "resources", "host"), missing = readdirSync(join(import.meta.dirname, "../host/dist"), { recursive: true }).filter(file => !existsSync(join(host, file)));
  if (missing.length) throw new Error(`left out of the package: ${missing.join(", ")}`);
  copyFileSync(process.execPath, join(host, "node.exe"));
  copyFileSync(join(dirname(process.execPath), "LICENSE"), join(host, "licenses", "node.txt"));
}
