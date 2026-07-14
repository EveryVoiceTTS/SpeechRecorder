import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  optimizeDeps: {
    exclude: ["@speech-recorder/storage-adaptor"],
  },
  plugins: [react(), tailwindcss()],
  build: {
    commonjsOptions: {
      include: [/@speech-recorder\/storage-adaptor/, /node_modules/],
    },
  },
});
