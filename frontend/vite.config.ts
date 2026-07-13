import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Backend origin to proxy API calls to. Keeping all browser traffic on the Vite
// origin makes the session cookie first-party (SameSite=Lax works in dev).
const BACKEND = process.env.VITE_BACKEND_ORIGIN ?? "http://localhost:8000";

const proxy = Object.fromEntries(
  ["/auth", "/clusters", "/healthz"].map((p) => [
    p,
    { target: BACKEND, changeOrigin: true },
  ]),
);

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { port: 5173, proxy },
});
