import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The AstroNaut illustrations gallery: one standalone page (astronauts.html).
// It reads the built-in clan from ../goblins, so the dev server may look there.
export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: [".."] } },
  build: {
    outDir: "dist-astronauts",
    emptyOutDir: true,
    rollupOptions: { input: { astronauts: "astronauts.html" } },
  },
});
