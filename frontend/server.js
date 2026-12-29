import { Server } from "node:http";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { trackServerRetirement } from "./retirement.js";

const { server: httpServer } = await import("./build/index.js");
if (!(httpServer instanceof Server)) throw new Error("adapter-node did not expose its HTTP server");

const directory = fileURLToPath(new URL("./build/client/assets/", import.meta.url));
const assets = new Set(new Bun.Glob("**/*").scanSync({ cwd: directory, onlyFiles: true }));
httpServer.prependListener("request", (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") return;
  const path = request.url.split("?", 1)[0];
  if (path.startsWith("/assets/") && assets.has(path.slice("/assets/".length))) {
    response.setHeader("cache-control", "public, max-age=300, s-maxage=86400");
  }
});

trackServerRetirement(httpServer, process, () => {
  try {
    process.emit("sveltekit:shutdown", "SIGUSR2");
  } finally {
    process.exit(0);
  }
});
