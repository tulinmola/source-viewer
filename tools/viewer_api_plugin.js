import { basename, extname, relative, resolve, sep } from "node:path"
import { open, readFile, readdir, stat } from "node:fs/promises"
import { Buffer } from "node:buffer"
import { createReadStream } from "node:fs"
import { fileURLToPath } from "node:url"
import readDiff from "./git_diff.js"
import readRepo from "./git_status.js"

const DEFAULT_ROOT = resolve(fileURLToPath(import.meta.url), "../../.."),
  ROOT = resolve(process.env.VIEWER_ROOT ?? DEFAULT_ROOT),
  ENDPOINT = "/__viewer",
  HIDDEN = new Set(["node_modules", ".git"]),
  MAX_BYTES = 1024 * 1024,
  HEX_BYTES = 64 * 1024,
  SVG = "image/svg+xml",
  IMAGE_TYPES = new Map([
    ["avif", "image/avif"],
    ["bmp", "image/bmp"],
    ["gif", "image/gif"],
    ["ico", "image/x-icon"],
    ["jpeg", "image/jpeg"],
    ["jpg", "image/jpeg"],
    ["png", "image/png"],
    ["svg", SVG],
    ["webp", "image/webp"]
  ])

function insideRoot(path) {
  const target = resolve(ROOT, path)

  if (target != ROOT && !target.startsWith(ROOT + sep)) {
    return null
  }

  return target
}

function imageTypeOf(target) {
  const extension = extname(target).slice(1).toLowerCase()
  return IMAGE_TYPES.get(extension)
}

// The modification time is in the address so that an image changed on disk gets a new one,
// which is all that stops a browser redrawing the old picture from memory.
function imageUrl(path, info) {
  const query = new URLSearchParams({ path, v: Math.round(info.mtimeMs) })
  return `${ENDPOINT}/raw?${query}`
}

function compareEntries(one, other) {
  if (one.dir != other.dir) {
    return one.dir ? -1 : 1
  }

  return one.name.localeCompare(other.name)
}

async function readDirectory(target) {
  const listing = await readdir(target, { withFileTypes: true }),
    visible = listing.filter(entry => !HIDDEN.has(entry.name)),
    entries = await Promise.all(
      visible.map(async function (entry) {
        if (entry.isDirectory()) {
          return { name: entry.name, dir: true, size: 0 }
        }

        const info = await stat(resolve(target, entry.name))
        return { name: entry.name, dir: false, size: info.size }
      })
    )

  return entries.sort(compareEntries)
}

async function readHead(target, length) {
  const handle = await open(target),
    head = Buffer.alloc(length)

  try {
    const { bytesRead } = await handle.read(head, 0, length, 0)
    return head.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

// What a file is, is decided by its head rather than its length: a dump of the first 64 KB is
// worth having whatever the size, while only text has to be read whole to be shown at all.
async function readSource(target, size) {
  const head = await readHead(target, HEX_BYTES)

  if (head.includes(0)) {
    return { bytes: head.toString("base64"), clipped: size > head.length }
  }

  if (size <= head.length) {
    return { source: head.toString("utf8") }
  }

  if (size > MAX_BYTES) {
    return { reason: "too large to display" }
  }

  const data = await readFile(target)

  return { source: data.toString("utf8") }
}

function countUnder(changes, prefix) {
  let count = 0

  for (const path of changes.keys()) {
    if (path.startsWith(prefix)) {
      count += 1
    }
  }

  return count
}

function markChanges(repo, target, entries) {
  const prefix = relative(repo.root, target)

  for (const entry of entries) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name

    if (entry.dir) {
      const changed = countUnder(repo.changes, `${path}/`)

      if (changed) {
        entry.changed = changed
      }
    } else {
      const change = repo.changes.get(path)

      if (change) {
        entry.git = change
      }
    }
  }
}

async function markChildRepos(target, entries) {
  const dirs = entries.filter(entry => entry.dir),
    repos = await Promise.all(
      dirs.map(function (entry) {
        const child = resolve(target, entry.name)
        return readRepo(ROOT, child).then(repo => (repo?.root == child ? repo : null))
      })
    )

  for (const [index, repo] of repos.entries()) {
    if (repo) {
      dirs[index].repo = { branch: repo.branch, dirty: repo.changes.size }
    }
  }
}

function summary(repo) {
  return {
    name: basename(repo.root),
    branch: repo.branch,
    sha: repo.sha,
    ahead: repo.ahead,
    behind: repo.behind,
    dirty: repo.changes.size
  }
}

// A directory that holds a .git of its own opens a new repository; below that the
// enclosing one is carried down, so git runs once per project rather than once per
// directory.
async function readTree(target, repo) {
  const own = repo ?? (await readRepo(ROOT, target)),
    entries = await readDirectory(target)

  if (own) {
    markChanges(own, target, entries)
  }

  const dirs = entries.filter(entry => entry.dir),
    branches = await Promise.all(dirs.map(entry => readTree(resolve(target, entry.name), own)))

  for (const [index, branch] of branches.entries()) {
    dirs[index].entries = branch.entries

    if (!own && branch.repo) {
      dirs[index].repo = { branch: branch.repo.branch, dirty: branch.repo.changes.size }
    }
  }

  return { entries, repo: own }
}

async function describeTree(path, target, repo) {
  const branch = await readTree(target, repo)
  return { path, dir: true, entries: branch.entries, ...(repo && { repo: summary(repo) }) }
}

async function describeDirectory(path, target, repo) {
  const entries = await readDirectory(target)

  if (repo) {
    markChanges(repo, target, entries)
  } else {
    await markChildRepos(target, entries)
  }

  return { path, dir: true, entries, ...(repo && { repo: summary(repo) }) }
}

async function describeFile(path, target, info, repo) {
  const type = imageTypeOf(target),
    raster = type && type != SVG,
    content = raster ? {} : await readSource(target, info.size),
    image = type ? { image: imageUrl(path, info), ...(type == SVG && { vector: true }) } : {},
    size = info.size

  if (!repo) {
    return { path, dir: false, size, ...content, ...image }
  }

  const inRepo = relative(repo.root, target),
    change = repo.changes.get(inRepo),
    marks = change && content.source ? await readDiff(repo.root, inRepo) : []

  return {
    path,
    dir: false,
    size,
    ...content,
    ...image,
    repo: summary(repo),
    ...(change && { git: change }),
    ...(marks.length && { marks })
  }
}

async function describe(path, recursive) {
  const target = insideRoot(path)

  if (!target) {
    return null
  }

  const info = await stat(target).catch(() => null)

  if (!info) {
    return null
  }

  const repo = await readRepo(ROOT, target)

  if (info.isDirectory()) {
    return recursive ? describeTree(path, target, repo) : describeDirectory(path, target, repo)
  }

  return describeFile(path, target, info, repo)
}

function json(res, status, value) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json")
  res.end(JSON.stringify(value))
}

async function sendImage(res, path) {
  const target = insideRoot(path),
    type = target && imageTypeOf(target),
    info = type && (await stat(target).catch(() => null))

  if (!info) {
    json(res, 404, { error: "no such image" })
    return
  }

  const stream = createReadStream(target)

  res.setHeader("Content-Type", type)
  res.setHeader("Content-Length", info.size)
  res.setHeader("Cache-Control", "no-cache")
  res.setHeader("X-Content-Type-Options", "nosniff")
  // An SVG opened at this address on its own would run its scripts in the viewer's origin,
  // and from there could read every file this server can.
  res.setHeader("Content-Security-Policy", "sandbox")
  stream.on("error", () => res.destroy())
  stream.pipe(res)
}

function announce(server, changed) {
  const path = relative(ROOT, changed)

  if (!path.startsWith("..")) {
    server.ws.send({ type: "custom", event: "viewer:change", data: { path } })
  }
}

function viewerApiPlugin() {
  return {
    name: "viewer-api",

    transformIndexHtml() {
      const name = basename(ROOT)
      return [{ tag: "meta", attrs: { name: "viewer-root", content: name }, injectTo: "head" }]
    },

    configureServer(server) {
      server.watcher.add(ROOT)
      server.watcher.on("all", (_event, changed) => announce(server, changed))

      server.middlewares.use(ENDPOINT, function (req, res) {
        const url = new URL(req.url, "http://viewer"),
          path = url.searchParams.get("path") ?? "",
          recursive = url.searchParams.has("tree")

        if (url.pathname == "/raw") {
          sendImage(res, path).catch(error => json(res, 500, { error: String(error) }))
          return
        }

        describe(path, recursive)
          .then(entry =>
            entry ? json(res, 200, entry) : json(res, 404, { error: "no such path" })
          )
          .catch(error => json(res, 500, { error: String(error) }))
      })
    }
  }
}

export default viewerApiPlugin
