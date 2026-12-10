const html = String.raw,
  ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" },
  UNITS = ["B", "KB", "MB", "GB"]

function downloadUrl(path) {
  const query = new URLSearchParams({ path })
  return `/__viewer/download?${query}`
}

function escapeMarkup(text) {
  return text.replace(/[&<>"]/gu, character => ENTITIES[character])
}

function formatCount(count, noun) {
  return `${count} ${noun}${count == 1 ? "" : "s"}`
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

function parentOf(path) {
  const cut = path.lastIndexOf("/")
  return cut < 0 ? "" : path.slice(0, cut)
}

function rawUrl(path) {
  const query = new URLSearchParams({ path })
  return `/__viewer/raw?${query}`
}

// The root, named by the empty path, holds everything.
function within(path, folder) {
  return !folder || path == folder || path.startsWith(`${folder}/`)
}

export {
  downloadUrl,
  escapeMarkup,
  formatCount,
  formatSize,
  hashFor,
  html,
  parentOf,
  rawUrl,
  within
}
