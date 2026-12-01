import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev: run `netlify dev` from the repo root to get the /api functions locally.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist", sourcemap: false },
});
