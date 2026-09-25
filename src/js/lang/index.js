const html = String.raw,
  ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" },
  UNITS = ["B", "KB", "MB", "GB"]

function escapeMarkup(text) {
  return text.replace(/[&<>"]/gu, character => ENTITIES[character])
}

function formatSize(bytes) {
  let size = bytes,
    unit = 0

  while (size >= 1024 && unit < UNITS.length - 1) {
    size /= 1024
    unit += 1
  }

  return unit == 0 ? `${size} B` : `${size.toFixed(1)} ${UNITS[unit]}`
}

function hashFor(path) {
  const segments = path.split("/").filter(Boolean)
  return `#${segments.map(encodeURIComponent).join("/")}`
}

function rawUrl(path) {
  const query = new URLSearchParams({ path })
  return `/__viewer/raw?${query}`
}

export { escapeMarkup, formatSize, hashFor, html, rawUrl }
