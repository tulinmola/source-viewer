import { escapeMarkup, hashFor, html, parentOf, within } from "./lang"
import fetchEntry from "./api"
import markMarkup from "./mark"

const LOADING = html`<li class="loading">…</li>`,
  expanded = new Set(),
  aside = document.getElementById("sidebar"),
  list = document.createElement("ul")

let entries = null,
  selected = "",
  asked = 0

function fileMarkup(path, entry) {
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

function directoryMarkup(path, entry, children) {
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
              ${entry.entries ? children() : LOADING}
            </ul>`
          : ""
      }
    </li>
  `
}

function branchMarkup(prefix, branch) {
  return branch
    .map(function (entry) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name

      if (!entry.dir) {
        return fileMarkup(path, entry)
      }

      return directoryMarkup(path, entry, () => branchMarkup(path, entry.entries))
    })
    .join("")
}

function draw() {
  if (list.parentNode != aside) {
    aside.replaceChildren(list)
  }

  list.innerHTML = entries ? branchMarkup("", entries) : LOADING
}

function fail(error) {
  const notice = document.createElement("p")

  notice.className = "notice"
  notice.textContent = String(error.message)
  aside.replaceChildren(notice)
}

// What the tree read so far holds at a path, if it has been read that far.
function entryAt(path) {
  let level = entries,
    entry = null

  for (const name of path.split("/")) {
    entry = level?.find(candidate => candidate.name == name)
    level = entry?.entries
  }

  return entry
}

function unloaded(folder) {
  const entry = entryAt(folder)
  return Boolean(entry?.dir && !entry.entries)
}

// A folder left open beneath a closed one cannot be seen, so it is not asked for.
function visible(folder) {
  const parent = parentOf(folder)
  return !parent || (expanded.has(parent) && visible(parent))
}

function shownFolders() {
  return [...expanded].filter(visible)
}

// Reading a file opens it along with its folders; once the tree says it is a file, it is let go
// rather than named in every question after.
function forgetFiles() {
  for (const path of expanded) {
    if (entryAt(path)?.dir == false) {
      expanded.delete(path)
    }
  }
}

function expandAncestors(path) {
  const names = path.split("/").filter(Boolean)
  let trail = ""

  for (const name of names) {
    trail = trail ? `${trail}/${name}` : name
    expanded.add(trail)
  }
}

// A repository's change can move a mark anywhere inside it, and the count on the folder above.
function touchedBy(change) {
  const shown = ["", ...shownFolders()]

  return (
    change.folders.some(folder => shown.includes(folder)) ||
    change.repos.some(repo =>
      shown.some(folder => folder == parentOf(repo) || within(folder, repo))
    )
  )
}

function refresh() {
  const ticket = ++asked,
    tree = { open: shownFolders(), deep: [] }

  // A slower answer to an earlier question must not undo a later one.
  return fetchEntry("", tree).then(
    function (answer) {
      if (ticket == asked) {
        entries = answer.entries
        forgetFiles()
        draw()
      }
    },
    function (error) {
      if (ticket == asked) {
        fail(error)
      }
    }
  )
}

list.className = "sidebar"
list.addEventListener("click", function (event) {
  const toggle = event.target.closest("[data-dir]")

  if (!toggle) {
    return
  }

  const dir = toggle.dataset.dir,
    entry = entryAt(dir)

  if (expanded.has(dir)) {
    expanded.delete(dir)

    // A closed folder keeps nothing, so what it shows on opening again is what is there now.
    if (entry) {
      delete entry.entries
    }
  } else {
    expanded.add(dir)
  }

  draw()

  if (shownFolders().some(unloaded)) {
    refresh()
  }
})

// What changed decides whether the tree is asked for again. On a navigation nothing has, so only
// folders not yet read are asked for; null, when what changed cannot be known, asks for them all.
async function showSidebar(path, change) {
  const moved = path != selected

  if (moved) {
    selected = path
    expandAncestors(path)
    forgetFiles()
    draw()
  }

  if (!entries || !change || shownFolders().some(unloaded) || touchedBy(change)) {
    await refresh()
  }

  // The tree is where a file is usually chosen, so its place is kept; a file reached by a link
  // is scrolled to only if it is out of sight.
  if (moved) {
    list.querySelector(".selected")?.scrollIntoView({ block: "nearest" })
  }
}

export default showSidebar
