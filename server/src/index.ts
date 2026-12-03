import "dotenv/config";
import { createServer } from "node:http";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { publicRouter } from "./routes/public.js";
import { authRouter } from "./routes/auth.js";
import { adminRouter } from "./routes/admin.js";
import { memberRouter } from "./routes/member.js";
import { photosRouter } from "./routes/photos.js";
import { attachSockets } from "./live/socket.js";

const app = express();

app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Login cookies are SameSite=lax; also require JSON on writes so plain HTML forms
// on other sites can't post to the API. The one exception is the photo upload.
app.use((req, res, next) => {
  const write = !["GET", "HEAD", "OPTIONS", "DELETE"].includes(req.method);
  const photoUpload = req.method === "POST" && req.path === "/api/me/photos" && req.is("multipart/form-data");
  if (write && !photoUpload && !req.is("application/json")) {
    res.status(415).json({ error: "Send JSON" });
    return;
  }
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.use("/api", publicRouter);
app.use("/api", authRouter);
app.use("/api/admin", adminRouter);
app.use("/api", photosRouter);
app.use("/api", memberRouter);

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
};
app.use(onError);

// A failed request (e.g. Redis or the database briefly unreachable) should never take the whole server down.
process.on("unhandledRejection", (err) => console.error("[unhandled]", err));

const server = createServer(app);
attachSockets(server);

const port = Number(process.env.PORT ?? 4000);
server.listen(port, () => {
  console.log(`API on http://localhost:${port}`);
});
