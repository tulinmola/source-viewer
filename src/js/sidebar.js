import { escapeMarkup, hashFor, html } from "./lang"
import markMarkup from "./mark"

const expanded = new Set()

function fileMarkup(path, entry, selected) {
  const current = path == selected ? " selected" : ""

  return html`
    <li>
      <a class="file${current}" href="${hashFor(path)}" data-file="${escapeMarkup(path)}">
        <span class="chevron"></span>
        <span class="name">${escapeMarkup(entry.name)}</span>
        ${markMarkup(entry)}
      </a>
    </li>
  `
}

function directoryMarkup(path, entry, selected, children) {
  const open = expanded.has(path)

  return html`
    <li>
      <button class="dir" data-dir="${escapeMarkup(path)}" aria-expanded="${open}" draggable="true">
        <span class="chevron">${open ? "▾" : "▸"}</span>
        <span class="name">${escapeMarkup(entry.name)}</span>
        ${markMarkup(entry)}
      </button>
      ${
        open
          ? html`<ul>
              ${children()}
            </ul>`
          : ""
      }
    </li>
  `
}

function branchMarkup(prefix, entries, selected) {
  return entries
    .map(function (entry) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name

      if (!entry.dir) {
        return fileMarkup(path, entry, selected)
      }

      return directoryMarkup(path, entry, selected, () =>
        branchMarkup(path, entry.entries, selected)
      )
    })
    .join("")
}

function expandAncestors(path) {
  const names = path.split("/").filter(Boolean)
  let trail = ""

  for (const name of names) {
    trail = trail ? `${trail}/${name}` : name
    expanded.add(trail)
  }
}

function renderSidebar(entries, path) {
  const list = document.createElement("ul")

  list.className = "sidebar"
  expandAncestors(path)

  function draw() {
    list.innerHTML = branchMarkup("", entries, path)
  }

  list.addEventListener("click", function (event) {
    const toggle = event.target.closest("[data-dir]")

    if (!toggle) {
      return
    }

    const dir = toggle.dataset.dir

    if (expanded.has(dir)) {
      expanded.delete(dir)
    } else {
      expanded.add(dir)
    }

    draw()
  })

  draw()

  return list
}

export default renderSidebar
