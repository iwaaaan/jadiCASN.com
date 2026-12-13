import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: false,
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:3000",
      "/storage": "http://127.0.0.1:3000",
    },
  },
  build: {
    outDir: "public",
    emptyOutDir: false,
    assetsDir: "assets/dist",
  },
});
