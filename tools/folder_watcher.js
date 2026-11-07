import { lstat, readFile, readdir } from "node:fs/promises"
import { resolve, sep } from "node:path"
import { watch } from "node:fs"

const HIDDEN = new Set(["node_modules", ".git"]),
  GIT_POINTER = /^gitdir: (?<path>.+)$/mu

// A worktree's .git is a file naming a folder of its own, which in turn names the folder it
// shares with the repository it was made from; the branches live in the shared one.
async function gitFoldersOf(repo) {
  const marker = resolve(repo, ".git"),
    info = await lstat(marker)

  if (info.isDirectory()) {
    return { own: marker, common: marker }
  }

  const pointer = await readFile(marker, "utf8"),
    own = resolve(repo, pointer.match(GIT_POINTER).groups.path.trim()),
    shared = await readFile(resolve(own, "commondir"), "utf8").catch(() => null)

  return { own, common: shared ? resolve(own, shared.trim()) : own }
}

// A folder can vanish between being listed and being watched, and one can be unreadable;
// neither stops the rest of the tree from being watched.
function startWatching(folder, listener) {
  try {
    return watch(folder, listener)
  } catch (error) {
    if (error.code != "ENOENT") {
      console.warn(`viewer: not watching ${folder} (${error.code})`)
    }

    return null
  }
}

// One watch a folder, never one a file: Linux reports a change to a file to the watch on the
// folder holding it, which is what keeps a tree of a hundred thousand files to megabytes.
// Each repository's git folders are watched too, so a commit is seen without touching a file.
function watchTree(root, report) {
  const watched = new Map(),
    repositories = new Map()

  let stopped = false

  function unwatch(folder) {
    const node = watched.get(folder)

    if (!node) {
      return
    }

    watched.delete(folder)
    node.watcher.close()
    watched.get(node.parent)?.children.delete(folder)

    for (const child of node.children) {
      unwatch(child)
    }
  }

  function track(folder, watcher, parent, owners) {
    watched.set(folder, { watcher, parent, owners, children: new Set() })
    watched.get(parent)?.children.add(folder)
    watcher.on("error", () => unwatch(folder))
  }

  function dropRepository(repo) {
    for (const top of repositories.get(repo)) {
      const node = watched.get(top)

      node?.owners.delete(repo)

      if (node && !node.owners.size) {
        unwatch(top)
      }
    }

    repositories.delete(repo)
  }

  // A folder gone takes with it the repositories inside it, whose git folders may lie elsewhere.
  function release(folder) {
    for (const repo of [...repositories.keys()]) {
      if (repo == folder || repo.startsWith(folder + sep)) {
        dropRepository(repo)
      }
    }

    unwatch(folder)
  }

  // A name that came or went is a folder to start or stop watching.
  function follow(folder, name, start) {
    const target = resolve(folder, name)

    lstat(target).then(
      info => (info.isDirectory() ? start(target) : release(target)),
      () => release(target)
    )
  }

  async function subfoldersOf(folder) {
    const listing = await readdir(folder, { withFileTypes: true }).catch(() => [])
    return listing.filter(entry => entry.isDirectory()).map(entry => entry.name)
  }

  // The refs are a tree of their own, deepened by a branch named with a slash.
  async function watchGit(folder, owners, deep, parent) {
    if (stopped || watched.has(folder)) {
      return
    }

    const watcher = startWatching(folder, function (type, name) {
      for (const repo of owners) {
        report.repository(repo)
      }
      if (deep && type == "rename") {
        follow(folder, name, target => watchGit(target, owners, true, folder))
      }
    })

    if (!watcher) {
      return
    }

    track(folder, watcher, parent, owners)

    if (deep) {
      const names = await subfoldersOf(folder)
      await Promise.all(names.map(name => watchGit(resolve(folder, name), owners, true, folder)))
    }
  }

  async function addRepository(repo) {
    if (repositories.has(repo)) {
      return
    }

    repositories.set(repo, [])

    const folders = await gitFoldersOf(repo).catch(() => null)

    if (!folders) {
      return
    }

    const flat = [...new Set([folders.own, folders.common])],
      refs = resolve(folders.common, "refs")

    repositories.set(repo, [...flat, refs])

    for (const top of [...flat, refs]) {
      const node = watched.get(top)

      if (node) {
        node.owners.add(repo)
      } else {
        watchGit(top, new Set([repo]), top == refs, null)
      }
    }
  }

  async function settleRepository(folder) {
    if (repositories.has(folder)) {
      dropRepository(folder)
    }

    const present = await lstat(resolve(folder, ".git")).catch(() => null)

    if (present) {
      await addRepository(folder)
    }
  }

  // Watching begins before listing, so a folder made inside meanwhile is seen by one or the other.
  async function watchBranch(folder, parent) {
    if (stopped || watched.has(folder)) {
      return
    }

    const watcher = startWatching(folder, function (type, name) {
      report.folder(folder)

      if (type != "rename") {
        return
      }

      if (name == ".git") {
        settleRepository(folder)
      } else if (!HIDDEN.has(name)) {
        follow(folder, name, target => watchBranch(target, folder))
      }
    })

    if (!watcher) {
      return
    }

    track(folder, watcher, parent, null)

    const listing = await readdir(folder, { withFileTypes: true }).catch(() => [])

    await Promise.all(
      listing.map(function (entry) {
        if (entry.name == ".git") {
          return addRepository(folder)
        }
        if (HIDDEN.has(entry.name) || !entry.isDirectory()) {
          return null
        }

        return watchBranch(resolve(folder, entry.name), folder)
      })
    )
  }

  watchBranch(root, null)

  return function () {
    stopped = true

    for (const node of watched.values()) {
      node.watcher.close()
    }

    watched.clear()
    repositories.clear()
  }
}

export default watchTree
