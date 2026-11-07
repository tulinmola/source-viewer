import { formatCount, formatSize, parentOf } from "./lang"
import askQuestion from "./question"
import fetchEntry from "./api"
import uploadFiles from "./upload"

const MANY_FILES = 50,
  MANY_BYTES = 100 * 1024 * 1024,
  NAMES_SHOWN = 6,
  LINGER = 1000,
  // The server refuses to write inside these, so they are left out rather than sent to be refused.
  LEFT_OUT = new Set([".git", "node_modules"]),
  banner = document.getElementById("drop")

let fromPage = false,
  lit = null,
  lingering = 0

function joined(prefix, name) {
  return prefix ? `${prefix}/${name}` : name
}

function fileOf(entry) {
  return new Promise(function (resolve, reject) {
    entry.file(resolve, reject)
  })
}

function batchOf(reader) {
  return new Promise(function (resolve, reject) {
    reader.readEntries(resolve, reject)
  })
}

// A folder's reader hands its entries over a batch at a time, and an empty batch is the end.
async function childrenOf(reader, children) {
  const batch = await batchOf(reader)
  return batch.length ? childrenOf(reader, [...children, ...batch]) : children
}

async function gather(entry, prefix, found) {
  const name = joined(prefix, entry.name)

  if (LEFT_OUT.has(entry.name)) {
    found.leftOut.push(name)
    return
  }

  if (entry.isFile) {
    const file = await fileOf(entry)
    found.files.push({ name, file })
    return
  }

  const reader = entry.createReader(),
    children = await childrenOf(reader, [])

  await Promise.all(children.map(child => gather(child, name, found)))
}

// Beneath the folder dropped into, only the folders dropped are read, and no other could clash.
function filesIn(prefix, entries) {
  return entries.flatMap(function (entry) {
    const name = joined(prefix, entry.name)

    if (!entry.dir) {
      return [name]
    }

    return entry.entries ? filesIn(name, entry.entries) : []
  })
}

function listed(names) {
  const shown = names.slice(0, NAMES_SHOWN).join(", "),
    more = names.length - NAMES_SHOWN

  return more > 0 ? `${shown} and ${more} more` : shown
}

function linesFor(found, clashing, bytes, place) {
  const count = found.files.length,
    lines = [
      count
        ? `Upload ${formatCount(count, "file")} (${formatSize(bytes)}) into ${place}?`
        : `Nothing to upload into ${place}.`
    ]

  if (clashing.length) {
    lines.push(`Already there: ${listed(clashing)}.`)
  }
  if (found.leftOut.length) {
    const refused = [...LEFT_OUT].join(" or ")
    lines.push(`Left out, as nothing is written inside ${refused}: ${listed(found.leftOut)}.`)
  }

  return lines
}

function choicesFor(found, clashing) {
  if (!found.files.length) {
    return []
  }

  return clashing.length
    ? [
        ["skip", "Skip existing"],
        ["replace", "Replace existing"]
      ]
    : [["upload", "Upload"]]
}

async function receive(folder, entries, place) {
  const found = { files: [], leftOut: [] }

  await Promise.all(entries.map(entry => gather(entry, "", found)))
  found.files.sort((one, other) => one.name.localeCompare(other.name))

  const deep = entries.filter(entry => entry.isDirectory).map(entry => joined(folder, entry.name)),
    tree = await fetchEntry(folder, { open: [], deep }),
    names = filesIn("", tree.entries),
    existing = new Set(names),
    clashing = found.files
      .filter(dropped => existing.has(dropped.name))
      .map(dropped => dropped.name),
    bytes = found.files.reduce((sum, dropped) => sum + dropped.file.size, 0),
    large = found.files.length > MANY_FILES || bytes > MANY_BYTES,
    asking = clashing.length || large || found.leftOut.length,
    lines = linesFor(found, clashing, bytes, place),
    choices = choicesFor(found, clashing),
    chosen = asking ? await askQuestion(lines, choices) : "upload"

  if (!chosen) {
    return
  }

  const uploads = found.files
    .filter(dropped => chosen != "skip" || !existing.has(dropped.name))
    .map(dropped => ({
      path: joined(folder, dropped.name),
      file: dropped.file,
      replace: chosen == "replace" && existing.has(dropped.name)
    }))

  if (uploads.length) {
    await uploadFiles(uploads)
  }
}

// A drag begun on this page is something leaving it, even when it carries an image as a file.
function carriesFiles(event) {
  return !fromPage && event.dataTransfer.types.includes("Files")
}

function folderUnder(element, folderShown) {
  const row = element.closest("[data-dir], [data-file]")

  if (!row) {
    return folderShown()
  }

  return row.dataset.dir ?? parentOf(row.dataset.file)
}

function hideDestination() {
  lit?.classList.remove("lit")
  lit = null
  banner.hidden = true
}

function showDestination(element, place) {
  const row = element.closest("[data-dir]")

  if (row != lit) {
    lit?.classList.remove("lit")
    row?.classList.add("lit")
    lit = row
  }

  banner.textContent = `Drop to upload into ${place}`
  banner.hidden = false

  // A drag cancelled over the page can end without a single event, but while it lasts it
  // keeps sending dragover, so their stopping is what ends it.
  clearTimeout(lingering)
  lingering = setTimeout(hideDestination, LINGER)
}

function acceptDrops(folderShown, rootName) {
  document.addEventListener("dragstart", function () {
    fromPage = true
  })
  document.addEventListener("dragend", function () {
    fromPage = false
  })

  document.addEventListener("dragover", function (event) {
    if (!carriesFiles(event)) {
      return
    }

    const folder = folderUnder(event.target, folderShown)

    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
    showDestination(event.target, folder || rootName)
  })

  // Moving between elements fires a leave too; only one with nowhere to go has left the window.
  document.addEventListener("dragleave", function (event) {
    if (!event.relatedTarget) {
      hideDestination()
    }
  })

  document.addEventListener("drop", function (event) {
    if (!carriesFiles(event)) {
      return
    }

    // The items are only readable while the drop is being handled, so they are taken now.
    const folder = folderUnder(event.target, folderShown),
      items = [...event.dataTransfer.items],
      entries = items.map(item => item.webkitGetAsEntry()).filter(Boolean)

    event.preventDefault()
    hideDestination()
    receive(folder, entries, folder || rootName).catch(error => askQuestion([error.message], []))
  })
}

export default acceptDrops
