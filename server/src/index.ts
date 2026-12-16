import "dotenv/config";
import { createServer } from "node:http";
import { createApp } from "./app.js";
import { attachSockets } from "./live/socket.js";
import { assertEnv } from "./env.js";

assertEnv();

// A failed request (e.g. Redis or the database briefly unreachable) should never take the whole server down.
process.on("unhandledRejection", (err) => console.error("[unhandled]", err));

const server = createServer(createApp());
attachSockets(server);

const port = Number(process.env.PORT ?? 4000);
server.listen(port, () => {
  console.log(`API on http://localhost:${port}`);
});
