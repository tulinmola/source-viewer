import { escapeMarkup, formatSize, hashFor, html } from "./lang"

function markMarkup(entry) {
  if (entry.repo) {
    const branch = html`<span class="branch">${escapeMarkup(entry.repo.branch)}</span>`,
      dirty = entry.repo.dirty

    return dirty ? html`${branch}<span class="mark modified">${dirty}</span>` : branch
  }

  if (entry.changed) {
    return html`<span class="mark modified">${entry.changed}</span>`
  }

  if (entry.git) {
    return html`<span class="mark ${entry.git.state}">${entry.git.letter}</span>`
  }

  return ""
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
