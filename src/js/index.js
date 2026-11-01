import { escapeMarkup, hashFor, html, parentOf } from "./lang"
import acceptDrops from "./drop"
import fetchEntry from "./api"
import offerDrags from "./drag_out"
import renderCode from "./code"
import renderHex from "./hex"
import renderImage from "./image"
import renderMarkdown from "./markdown"
import renderPdf from "./pdf"
import renderSidebar from "./sidebar"
import renderTree from "./tree"
import showRuler from "./ruler"

const REFRESH_DELAY = 60,
  wide = matchMedia("(min-width: 900px)"),
  rootPath = document.querySelector('meta[name="viewer-root"]').content,
  rootName = rootPath.split("/").pop(),
  breadcrumb = document.getElementById("breadcrumb"),
  mode = document.getElementById("mode"),
  repoLine = document.getElementById("repo"),
  sidebar = document.getElementById("sidebar"),
  view = document.getElementById("view")

let path = "",
  refreshing = 0,
  sourceMode = false,
  showing = null

function pathFromLocation() {
  return location.hash
    .slice(1)
    .split("/")
    .filter(Boolean)
    .map(segment => decodeURIComponent(segment))
    .join("/")
}

function crumbMarkup(names, index) {
  const target = names.slice(0, index + 1).join("/")
  return html`<a href="${hashFor(target)}">${escapeMarkup(names[index])}</a>`
}

function renderBreadcrumb() {
  const names = path ? path.split("/") : [],
    crumbs = names.map((_name, index) => crumbMarkup(names, index)),
    root = html`<a href="#">${escapeMarkup(rootName)}</a>`

  breadcrumb.innerHTML = [root, ...crumbs].join(html`<span>/</span>`)
  breadcrumb.scrollLeft = breadcrumb.scrollWidth
}

function renderRepo(entry) {
  const repo = entry.repo

  repoLine.hidden = !repo

  if (!repo) {
    return
  }

  const parts = [html`<span class="branch">${escapeMarkup(repo.branch)}</span>`]

  if (repo.sha) {
    parts.push(html`<span class="sha">${repo.sha}</span>`)
  }
  if (repo.ahead) {
    parts.push(html`<span class="ahead">&uarr;${repo.ahead}</span>`)
  }
  if (repo.behind) {
    parts.push(html`<span class="behind">&darr;${repo.behind}</span>`)
  }
  if (repo.dirty) {
    parts.push(html`<span class="dirty">${repo.dirty} changed</span>`)
  }
  if (entry.git) {
    parts.push(html`<span class="mark ${entry.git.state}">${entry.git.letter}</span>`)
  }

  repoLine.innerHTML = parts.join("")
}

function scroller() {
  return wide.matches ? view : document.documentElement
}

function renderNotice(text) {
  const notice = document.createElement("p")

  notice.className = "notice"
  notice.textContent = text

  return notice
}

// Only a document has two worth reading, and the choice holds while you move between them.
function renderMode(entry) {
  mode.hidden = !entry.markdown
  mode.textContent = sourceMode ? "Preview" : "Source"
}

function renderEntry(entry) {
  if (entry.dir) {
    return [renderTree(path, entry.entries)]
  }

  const parts = []

  if (entry.image) {
    parts.push(renderImage(path, entry))
  }
  if (entry.pdf) {
    parts.push(renderPdf(entry))
  }
  if (entry.bytes) {
    parts.push(renderHex(entry))
  }

  if (entry.source != null) {
    const reading =
      entry.markdown && !sourceMode
        ? renderMarkdown(path, entry.source)
        : renderCode(path, entry.source, entry.marks ?? [])

    parts.push(reading)
  } else if (entry.reason) {
    parts.push(renderNotice(entry.reason))
  }

  return parts
}

// The tree is where the file was chosen, so its place is kept even on a navigation;
// a file reached by link instead is scrolled to only if it is off screen.
function settleScroll(resting, keepScroll) {
  sidebar.scrollTop = resting.aside
  view.scrollTop = keepScroll ? resting.main : 0
  window.scrollTo(0, keepScroll ? resting.page : 0)
  sidebar.querySelector(".selected")?.scrollIntoView({ block: "nearest" })
}

function places() {
  return { page: window.scrollY, aside: sidebar.scrollTop, main: view.scrollTop }
}

function paint(entry, resting, keepScroll) {
  // The button takes width from the trail, so it appears before the trail scrolls to its tail.
  renderMode(entry)
  renderBreadcrumb()
  renderRepo(entry)
  view.replaceChildren(...renderEntry(entry))

  const lines = view.querySelectorAll(".gutter .line").length

  // Bands are placed by line against the whole scroll, so a picture above an SVG's source
  // would shift every one of them.
  showRuler(entry.marks ?? [], lines, lines && !entry.image ? scroller() : null)
  settleScroll(resting, keepScroll)
}

async function render(keepScroll) {
  const resting = places(),
    [entry, tree] = await Promise.all([
      fetchEntry(path),
      wide.matches ? fetchEntry("", true) : null
    ])

  showing = entry

  if (tree) {
    sidebar.replaceChildren(renderSidebar(tree.entries, path))
  }

  paint(entry, resting, keepScroll)
}

function show(keepScroll) {
  render(keepScroll).catch(function (error) {
    renderBreadcrumb()
    repoLine.hidden = true
    mode.hidden = true
    view.replaceChildren(renderNotice(String(error.message)))
    showRuler([], 0, null)
  })
}

function onLocationChange() {
  path = pathFromLocation()
  show(false)
}

function affectsView(changed) {
  return wide.matches || changed == path || parentOf(changed) == path
}

// Files dropped on no folder in particular go to the one being read, or the one holding it.
function folderShown() {
  return showing && !showing.dir ? parentOf(path) : path
}

document.title = `${rootName} · Source Viewer`
// Both views come from the source already fetched, so turning between them asks for nothing
// and keeps the place the reader had.
mode.addEventListener("click", function () {
  const resting = places()

  sourceMode = !sourceMode
  paint(showing, resting, true)
})
addEventListener("hashchange", onLocationChange)
wide.addEventListener("change", () => show(true))
acceptDrops(folderShown, rootName)
offerDrags(rootPath)
onLocationChange()

// A single save reaches the watcher as several events, so the last one wins.
import.meta.hot.on("viewer:change", function (change) {
  if (affectsView(change.path)) {
    clearTimeout(refreshing)
    refreshing = setTimeout(() => show(true), REFRESH_DELAY)
  }
})

// A commit or a checkout changes the repository without touching a watched file, so
// returning to the tab is the moment to ask again.
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState == "visible") {
    show(true)
  }
})
