import { basename, relative, resolve, sep } from "node:path"
import { readFile, readdir, stat } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import readRepo from "./git_status.js"

const ROOT = resolve(fileURLToPath(import.meta.url), "../../.."),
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

function markEntries(repo, target, entries) {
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

// Outside any repository — the projects root — each child that is a repository of its
// own carries its branch instead, which is what makes that first screen worth reading.
async function markRepos(target, entries) {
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

async function describe(path) {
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
    const entries = await readDirectory(target)

    if (repo) {
      markEntries(repo, target, entries)
    } else {
      await markRepos(target, entries)
    }

    return { path, dir: true, entries, ...(repo && { repo: summary(repo) }) }
  }

  const content = await readSource(target, info.size),
    change = repo?.changes.get(relative(repo.root, target))

  return {
    path,
    dir: false,
    size: info.size,
    ...content,
    ...(repo && { repo: summary(repo) }),
    ...(change && { git: change })
  }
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

    // Watching the sibling projects means watching their node_modules unless said otherwise:
    // Vite's own defaults are anchored to this project's root.
    config() {
      return {
        server: { watch: { ignored: [`${ROOT}/**/node_modules/**`, `${ROOT}/**/.git/**`] } }
      }
    },

    configureServer(server) {
      server.watcher.add(ROOT)
      server.watcher.on("all", (_event, changed) => announce(server, changed))

      server.middlewares.use("/__viewer", function (req, res) {
        const url = new URL(req.url, "http://viewer"),
          path = url.searchParams.get("path") ?? ""

        describe(path)
          .then(entry =>
            entry ? json(res, 200, entry) : json(res, 404, { error: "no such path" })
          )
          .catch(error => json(res, 500, { error: String(error) }))
      })
    }
  }
}

export default viewerApiPlugin
