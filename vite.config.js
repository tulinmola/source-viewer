import { defineConfig } from "vite"
import viewerApiPlugin from "./tools/viewer_api_plugin.js"

const PORT = Number(process.env.VIEWER_PORT ?? 5478)

export default defineConfig({
  root: "./src",
  server: {
    port: PORT,
    strictPort: true
  },
  plugins: [viewerApiPlugin()]
})
