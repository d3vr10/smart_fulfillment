import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/web": { target: "http://127.0.0.1:8069", changeOrigin: true },
      "/api": { target: "http://127.0.0.1:8069", changeOrigin: true },
      "/smart_fulfillment": { target: "http://127.0.0.1:8069", changeOrigin: true },
    },
  },
});
