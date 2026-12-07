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

spawn("next", ["dev", "--port", String(port), ...process.argv.slice(2)], { stdio: "inherit" }).on("exit", (code) =>
  process.exit(code ?? 0),
);
