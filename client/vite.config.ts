import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { seo } from "./seo/plugin";

export default defineConfig({
  plugins: [react(), tailwindcss(), seo()],
  server: {
    port: 5173,
    // Listen on the local network too, so phones on the same Wi-Fi can open it.
    host: true,
    // On Windows, antivirus can briefly lock folders and crash the file watcher (EBUSY). Polling avoids that.
    watch: process.platform === "win32" ? { usePolling: true, interval: 300 } : undefined,
    // Same origin in dev, so the login cookie just works.
    proxy: {
      "/api": "http://localhost:4000",
      "/socket.io": { target: "http://localhost:4000", ws: true },
    },
  },
});
