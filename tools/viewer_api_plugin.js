import { basename, relative, resolve, sep } from "node:path"
import { readFile, readdir, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import readDiff from "./git_diff.js"
import readRepo from "./git_status.js"

const DEFAULT_ROOT = resolve(fileURLToPath(import.meta.url), "../../.."),
  ROOT = resolve(process.env.VIEWER_ROOT ?? DEFAULT_ROOT),
  HIDDEN = new Set(["node_modules", ".git"]),
  MAX_BYTES = 1024 * 1024

function insideRoot(path) {
  const target = resolve(ROOT, path)

  if (target != ROOT && !target.startsWith(ROOT + sep)) {
    return null
  }

  return target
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

async function readSource(target, size) {
  if (size > MAX_BYTES) {
    return { reason: "too large to display" }
  }

  const data = await readFile(target)

  if (data.includes(0)) {
    return { reason: "binary file" }
  }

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

async function describeFile(path, target, size, repo) {
  const content = await readSource(target, size)

  if (!repo) {
    return { path, dir: false, size, ...content }
  }

  const inRepo = relative(repo.root, target),
    change = repo.changes.get(inRepo),
    marks = change && content.source ? await readDiff(repo.root, inRepo) : []

  return {
    path,
    dir: false,
    size,
    ...content,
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

  return describeFile(path, target, info.size, repo)
}

function json(res, status, value) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json")
  res.end(JSON.stringify(value))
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

      server.middlewares.use("/__viewer", function (req, res) {
        const url = new URL(req.url, "http://viewer"),
          path = url.searchParams.get("path") ?? "",
          recursive = url.searchParams.has("tree")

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
