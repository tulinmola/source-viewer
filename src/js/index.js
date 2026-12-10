import { downloadUrl, escapeMarkup, hashFor, html, parentOf, within } from "./lang"
import acceptDrops from "./drop"
import fetchEntry from "./api"
import offerDrags from "./drag_out"
import renderCode from "./code"
import renderHex from "./hex"
import renderImage from "./image"
import renderMarkdown from "./markdown"
import renderMedia from "./media"
import renderPdf from "./pdf"
import renderTree from "./tree"
import showRuler from "./ruler"
import showSidebar from "./sidebar"

const REFRESH_DELAY = 60,
  UNCHANGED = { folders: [], repos: [] },
  wide = matchMedia("(min-width: 900px)"),
  rootPath = document.querySelector('meta[name="viewer-root"]').content,
  rootName = rootPath.split("/").pop(),
  breadcrumb = document.getElementById("breadcrumb"),
  mode = document.getElementById("mode"),
  download = document.getElementById("download"),
  repoLine = document.getElementById("repo"),
  view = document.getElementById("view")

let path = "",
  refreshing = 0,
  pending = { folders: new Set(), repos: new Set() },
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

// A phone has no drag, so this is its only way to take a file. The root has none: its zip would
// be everything the viewer can reach.
function renderDownload(entry) {
  download.hidden = !path
  download.href = downloadUrl(path)
  download.textContent = entry.dir ? "Download zip" : "Download"
}

// The view is rebuilt on every change beside the file and every return to the tab, which would
// stop and rewind what is playing; a file changed on disk has a new address, and a new player.
function keptPlayer(entry) {
  const player = view.querySelector(".media :is(audio, video)")
  return player?.getAttribute("src") == entry.media ? player.closest("figure") : null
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
  if (entry.media) {
    parts.push(keptPlayer(entry) ?? renderMedia(entry))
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

function settleScroll(resting, keepScroll) {
  view.scrollTop = keepScroll ? resting.main : 0
  window.scrollTo(0, keepScroll ? resting.page : 0)
}

function places() {
  return { page: window.scrollY, main: view.scrollTop }
}

function paint(entry, resting, keepScroll) {
  // The button takes width from the trail, so it appears before the trail scrolls to its tail.
  renderMode(entry)
  renderDownload(entry)
  renderBreadcrumb()
  renderRepo(entry)
  view.replaceChildren(...renderEntry(entry))

  const lines = view.querySelectorAll(".gutter .line").length

  // Bands are placed by line against the whole scroll, so a picture above an SVG's source
  // would shift every one of them.
  showRuler(entry.marks ?? [], lines, lines && !entry.image ? scroller() : null)
  settleScroll(resting, keepScroll)
}

// The file is drawn as soon as it arrives; the tree beside it is asked for on its own.
async function render(keepScroll) {
  const resting = places(),
    entry = await fetchEntry(path)

  showing = entry
  paint(entry, resting, keepScroll)
}

function showEntry(keepScroll) {
  render(keepScroll).catch(function (error) {
    renderBreadcrumb()
    repoLine.hidden = true
    mode.hidden = true
    download.hidden = true
    view.replaceChildren(renderNotice(String(error.message)))
    showRuler([], 0, null)
  })
}

function showTree(change) {
  if (wide.matches) {
    showSidebar(path, change)
  }
}

function onLocationChange() {
  path = pathFromLocation()
  showEntry(false)
  showTree(UNCHANGED)
}

// A folder's listing shows the marks of its repository, and the branch of each one inside it.
function touchesEntry(change) {
  return (
    change.folders.includes(path) ||
    change.folders.includes(parentOf(path)) ||
    change.repos.some(repo => within(path, repo) || parentOf(repo) == path)
  )
}

function refresh() {
  const change = { folders: [...pending.folders], repos: [...pending.repos] }

  pending = { folders: new Set(), repos: new Set() }

  if (touchesEntry(change)) {
    showEntry(true)
  }

  showTree(change)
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
wide.addEventListener("change", function () {
  showEntry(true)
  showTree(null)
})
acceptDrops(folderShown, rootName)
offerDrags(rootPath)
onLocationChange()

// The server gathers a burst into one message; those arriving close together here are merged
// too, and only what they touch is asked for again.
import.meta.hot.on("viewer:change", function (change) {
  for (const folder of change.folders) {
    pending.folders.add(folder)
  }
  for (const repo of change.repos) {
    pending.repos.add(repo)
  }

  clearTimeout(refreshing)
  refreshing = setTimeout(refresh, REFRESH_DELAY)
})

// A phone asleep misses what the socket said meanwhile, so returning to the tab asks again.
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState == "visible") {
    showEntry(true)
    showTree(null)
  }
})
