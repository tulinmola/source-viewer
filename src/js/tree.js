import escapeMarkup from "./escape_markup"
import hashFor from "./hash_for"

const html = String.raw,
  UNITS = ["B", "KB", "MB", "GB"]

function formatSize(bytes) {
  let size = bytes,
    unit = 0

  while (size >= 1024 && unit < UNITS.length - 1) {
    size /= 1024
    unit += 1
  }

  return unit == 0 ? `${size} B` : `${size.toFixed(1)} ${UNITS[unit]}`
}

function entryMarkup(path, entry) {
  const target = path ? `${path}/${entry.name}` : entry.name,
    icon = entry.dir ? "📁" : "📄",
    size = entry.dir ? "" : formatSize(entry.size)

  return html`
    <li>
      <a class="${entry.dir ? "dir" : "file"}" href="${hashFor(target)}">
        <span class="icon">${icon}</span>
        <span class="name">${escapeMarkup(entry.name)}</span>
        <span class="size">${size}</span>
      </a>
    </li>
  `
}

function renderTree(path, entries) {
  const list = document.createElement("ul")

  list.className = "tree"
  list.innerHTML = entries.map(entry => entryMarkup(path, entry)).join("")

  return list
}

export default renderTree
