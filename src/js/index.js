import { escapeMarkup, hashFor, html } from "./lang"
import fetchEntry from "./api"
import renderCode from "./code"
import renderTree from "./tree"

const REFRESH_DELAY = 60,
  breadcrumb = document.getElementById("breadcrumb"),
  repoLine = document.getElementById("repo"),
  view = document.getElementById("view")

let path = "",
  refreshing = 0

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
    root = html`<a href="#">projects</a>`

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

function renderNotice(text) {
  const notice = document.createElement("p")

  notice.className = "notice"
  notice.textContent = text

  return notice
}

function renderEntry(entry) {
  if (entry.dir) {
    return renderTree(path, entry.entries)
  }

  return entry.reason
    ? renderNotice(entry.reason)
    : renderCode(path, entry.source, entry.marks ?? [])
}

async function render(keepScroll) {
  const top = window.scrollY,
    entry = await fetchEntry(path)

  renderBreadcrumb()
  renderRepo(entry)
  view.replaceChildren(renderEntry(entry))
  window.scrollTo(0, keepScroll ? top : 0)
}

function show(keepScroll) {
  render(keepScroll).catch(function (error) {
    renderBreadcrumb()
    repoLine.hidden = true
    view.replaceChildren(renderNotice(String(error.message)))
  })
}

function onLocationChange() {
  path = pathFromLocation()
  show(false)
}

function affectsView(changed) {
  if (changed == path) {
    return true
  }

  const cut = changed.lastIndexOf("/")
  return (cut < 0 ? "" : changed.slice(0, cut)) == path
}

addEventListener("hashchange", onLocationChange)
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
