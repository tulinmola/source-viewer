import { defineConfig } from "vite"
import viewerApiPlugin from "./tools/viewer_api_plugin.js"

const PORT = 5478

// The proxy publishes every workspace port under this authenticated template.
function proxyHost() {
  const uri = process.env.VSCODE_PROXY_URI
  if (!uri) {
    return null
  }

  const url = new URL(uri.replace("{{port}}", PORT))
  return url.host
}

export default defineConfig(function () {
  const host = proxyHost()

  return {
    root: "./src",
    server: {
      port: PORT,
      strictPort: true,
      ...(host && { allowedHosts: [host], hmr: { protocol: "wss", clientPort: 443 } })
    },
    plugins: [viewerApiPlugin()]
  }
})
