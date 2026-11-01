import { escapeMarkup, formatSize, hashFor, html } from "./lang"
import markMarkup from "./mark"

function entryMarkup(path, entry) {
  const target = path ? `${path}/${entry.name}` : entry.name,
    icon = entry.dir ? "📁" : "📄",
    size = entry.dir ? "" : formatSize(entry.size),
    kind = entry.dir ? "dir" : "file",
    attribute = entry.dir ? "data-dir" : "data-file"

  return html`
    <li>
      <a class="${kind}" href="${hashFor(target)}" ${attribute}="${escapeMarkup(target)}">
        <span class="icon">${icon}</span>
        <span class="name">${escapeMarkup(entry.name)}</span>
        ${markMarkup(entry)}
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
