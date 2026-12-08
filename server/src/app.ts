import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { publicRouter } from "./routes/public.js";
import { authRouter } from "./routes/auth.js";
import { adminRouter } from "./routes/admin.js";
import { memberRouter } from "./routes/member.js";
import { photosRouter } from "./routes/photos.js";
import cors from "cors";
import { allowedOrigins } from "./origins.js";

/** The HTTP API, without listening. Tests use it directly. */
export function createApp() {
const app = express();

app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
// The phone apps run from their own origin (capacitor://localhost, https://localhost) and sign in with a token.
app.use("/api", cors({ origin: allowedOrigins(), credentials: true, allowedHeaders: ["Content-Type", "Authorization"], maxAge: 600 }));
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
return app;
}
