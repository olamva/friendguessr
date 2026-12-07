import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";

const port = Number(process.env.PORT ?? 3000);
const server = createServer().listen(port);
try {
  await once(server, "listening");
  server.close();
} catch {
  console.error(`Port ${port} is in use. Run PORT=<free port> pnpm dev.`);
  process.exit(1);
}

spawn("node", ["server.ts"], { stdio: "inherit", env: { ...process.env, PORT: String(port) } }).on("exit", (code) =>
  process.exit(code ?? 0),
);
