import { fileURLToPath } from "node:url";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  build: { manifest: true }, // avoids an EBUSY race on Windows, same as personal-site
  server: { port: 3400 },
  resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
});
