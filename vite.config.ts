import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import path from "node:path";
export default defineConfig({
  define: {
    __HIDE_TASK_BOARD__: JSON.stringify(process.env["under_contruction"]?.trim().toLowerCase() === "true"),
  },
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: {
    host: "0.0.0.0",
    port: 8080,
    proxy: { "/api": { target: "http://127.0.0.1:3001", changeOrigin: false } },
  },
  build: { outDir: "dist", rollupOptions: { input: { main: path.resolve(import.meta.dirname, "index.html"), microsoftRedirect: path.resolve(import.meta.dirname, "microsoft-redirect.html") } } },
});
