import { execFile } from "node:child_process";

const port = Number(process.env.PORT || 5174);
const url = "http://127.0.0.1:" + port;
let running = false;

try {
  const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
  running = res.ok && (await res.text()).includes("<title>MiniNotion");
} catch {
  // No existing server. Start one below.
}

if (running) {
  console.log("MiniNotion is already running at", url);
  execFile("explorer.exe", [url], () => {});
} else {
  try {
    process.argv.push("--open");
    await import("./server.mjs");
  } catch (err) {
    console.error("[launch] Khong the khoi dong MiniNotion:", err.message);
    process.exit(1);
  }
}
