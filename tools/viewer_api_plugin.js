import { basename, dirname, extname, relative, resolve, sep } from "node:path"
import { createReadStream, createWriteStream, realpathSync } from "node:fs"
import { mkdir, open, readFile, readdir, realpath, rename, stat, unlink } from "node:fs/promises"
import { Buffer } from "node:buffer"
import { fileURLToPath } from "node:url"
import { pipeline } from "node:stream/promises"
import readDiff from "./git_diff.js"
import readRepo from "./git_status.js"
import { spawn } from "node:child_process"

const DEFAULT_ROOT = resolve(fileURLToPath(import.meta.url), "../../.."),
  ROOT = resolve(process.env.VIEWER_ROOT ?? DEFAULT_ROOT),
  REAL_ROOT = realpathSync(ROOT),
  ENDPOINT = "/__viewer",
  HIDDEN = new Set(["node_modules", ".git"]),
  MAX_BYTES = 1024 * 1024,
  HEX_BYTES = 64 * 1024,
  SVG = "image/svg+xml",
  PDF = "application/pdf",
  MARKDOWN = new Set(["markdown", "md"]),
  RAW_TYPES = new Map([
    ["avif", "image/avif"],
    ["bmp", "image/bmp"],
    ["gif", "image/gif"],
    ["ico", "image/x-icon"],
    ["jpeg", "image/jpeg"],
    ["jpg", "image/jpeg"],
    ["png", "image/png"],
    ["pdf", PDF],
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

function extensionOf(target) {
  return extname(target).slice(1).toLowerCase()
}

function rawTypeOf(target) {
  const extension = extensionOf(target)
  return RAW_TYPES.get(extension)
}

// The modification time is in the address so that an image changed on disk gets a new one,
// which is all that stops a browser redrawing the old picture from memory.
function rawAddress(path, info) {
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

function shownAs(path, info, type) {
  if (type == PDF) {
    return { pdf: rawAddress(path, info) }
  }

  if (!type) {
    return {}
  }

  return { image: rawAddress(path, info), ...(type == SVG && { vector: true }) }
}

async function describeFile(path, target, info, repo) {
  const type = rawTypeOf(target),
    read = !type || type == SVG,
    content = read ? await readSource(target, info.size) : {},
    shown = shownAs(path, info, type),
    markdown =
      MARKDOWN.has(extensionOf(target)) && content.source != null ? { markdown: true } : {},
    size = info.size

  if (!repo) {
    return { path, dir: false, size, ...content, ...shown, ...markdown }
  }

  const inRepo = relative(repo.root, target),
    change = repo.changes.get(inRepo),
    marks = change && content.source ? await readDiff(repo.root, inRepo) : []

  return {
    path,
    dir: false,
    size,
    ...content,
    ...shown,
    ...markdown,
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

// A manual of a hundred megabytes is unreadable if the whole of it must arrive before its
// first page, so the part a reader asks for is the part that is sent.
function rangeOf(header, size) {
  const match = /^bytes=(?<from>\d*)-(?<to>\d*)$/u.exec(header ?? "")

  if (!match || (!match.groups.from && !match.groups.to)) {
    return null
  }

  const { from, to } = match.groups,
    start = from ? Number(from) : Math.max(size - Number(to), 0),
    last = to ? Number(to) : size - 1,
    end = from ? Math.min(last, size - 1) : size - 1

  return { start, end }
}

function disposition(kind, name) {
  return `${kind}; filename*=UTF-8''${encodeURIComponent(name)}`
}

function sendBytes(req, res, target, info, type) {
  const range = rangeOf(req.headers.range, info.size)

  // A range that starts past the end asks for nothing, and answering it with the whole file
  // would send a hundred megabytes to a reader who asked for none of it.
  if (range && (range.start > range.end || range.start >= info.size)) {
    res.statusCode = 416
    res.setHeader("Content-Range", `bytes */${info.size}`)
    res.end()
    return
  }

  const stream = createReadStream(target, range ?? {})

  res.setHeader("Content-Type", type)
  res.setHeader("Accept-Ranges", "bytes")
  res.setHeader("Cache-Control", "no-cache")
  // Without a validator there is nothing for the browser to revalidate against, and an image
  // embedded in a document has no modification time in its address to fall back on.
  res.setHeader("Last-Modified", info.mtime.toUTCString())
  res.setHeader("X-Content-Type-Options", "nosniff")
  // An SVG opened at /raw on its own would run its scripts in the viewer's origin,
  // and from there could read every file this server can.
  res.setHeader("Content-Security-Policy", "sandbox")

  if (range) {
    res.statusCode = 206
    res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`)
    res.setHeader("Content-Length", range.end - range.start + 1)
  } else {
    res.setHeader("Content-Length", info.size)
  }

  stream.on("error", () => res.destroy())
  stream.pipe(res)
}

async function sendRaw(req, res, path) {
  const target = insideRoot(path),
    type = target && rawTypeOf(target),
    info = type && (await stat(target).catch(() => null))

  if (!info) {
    json(res, 404, { error: "no such file" })
    return
  }

  // A picture dragged out of the page, or a PDF saved from its viewer, takes its name from
  // here rather than from this address.
  res.setHeader("Content-Disposition", disposition("inline", basename(target)))
  sendBytes(req, res, target, info, type)
}

// The archive leaves out .git and node_modules as the tree does, and follows symlinks as
// reading does, so a folder linked in from another project arrives with its files.
function sendZip(res, target) {
  const excluded = [...HIDDEN].flatMap(name => [name, `${name}/*`, `*/${name}`, `*/${name}/*`]),
    zip = spawn("zip", ["-qr", "-", ".", "-x", ...excluded], {
      cwd: target,
      stdio: ["ignore", "pipe", "ignore"]
    })

  res.setHeader("Content-Type", "application/zip")
  res.setHeader("Content-Disposition", disposition("attachment", `${basename(target)}.zip`))
  // A download abandoned midway stops reading, and zip would wait on a full pipe for good.
  res.on("close", () => zip.kill())
  zip.on("error", () => res.destroy())
  zip.stdout.pipe(res)
}

async function sendDownload(req, res, path) {
  const target = insideRoot(path),
    info = target && (await stat(target).catch(() => null))

  if (!info) {
    json(res, 404, { error: "no such path" })
    return
  }

  if (info.isDirectory()) {
    sendZip(res, target)
    return
  }

  res.setHeader("Content-Disposition", disposition("attachment", basename(target)))
  sendBytes(req, res, target, info, "application/octet-stream")
}

function writable(target) {
  const names = relative(ROOT, target).split(sep)
  return !names.some(name => HIDDEN.has(name))
}

async function realFolderOf(target) {
  const folder = dirname(target),
    real = await realpath(folder).catch(() => null)

  return real ?? realFolderOf(folder)
}

// A symlink inside the tree may point out of it, so where a write lands is judged by the real
// path of the nearest folder that already exists rather than by the path as written.
async function landsInsideRoot(target) {
  const real = await realFolderOf(target)
  return real == REAL_ROOT || real.startsWith(REAL_ROOT + sep)
}

async function receiveFile(req, res, path, replace) {
  const target = insideRoot(path)

  if (!target || !writable(target) || !(await landsInsideRoot(target))) {
    json(res, 403, { error: "not writable from the viewer" })
    return
  }

  if (!replace && (await stat(target).catch(() => null))) {
    json(res, 409, { error: "already exists" })
    return
  }

  // Written beside its place and moved there whole, so an upload cut off midway neither
  // leaves half a file nor destroys the one it was replacing.
  const folder = dirname(target),
    partial = resolve(folder, `.${basename(target)}.part`)

  await mkdir(folder, { recursive: true })

  const written = createWriteStream(partial)

  try {
    await pipeline(req, written)
    await rename(partial, target)
  } catch (error) {
    await unlink(partial).catch(() => null)
    throw error
  }

  json(res, 201, { path })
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
      return [{ tag: "meta", attrs: { name: "viewer-root", content: ROOT }, injectTo: "head" }]
    },

    configureServer(server) {
      server.watcher.add(ROOT)
      server.watcher.on("all", (_event, changed) => announce(server, changed))

      server.middlewares.use(ENDPOINT, function (req, res) {
        const url = new URL(req.url, "http://viewer"),
          path = url.searchParams.get("path") ?? "",
          recursive = url.searchParams.has("tree"),
          replace = url.searchParams.has("replace")

        // Writing answers PUT alone. A page elsewhere can POST a form here unasked, but a PUT
        // must first pass Vite's CORS check, which admits no origin beyond localhost.
        if (req.method == "PUT") {
          receiveFile(req, res, path, replace).catch(error =>
            json(res, 500, { error: String(error) })
          )
          return
        }

        if (url.pathname == "/raw") {
          sendRaw(req, res, path).catch(error => json(res, 500, { error: String(error) }))
          return
        }

        if (url.pathname == "/download") {
          sendDownload(req, res, path).catch(error => json(res, 500, { error: String(error) }))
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
