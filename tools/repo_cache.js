import { relative, resolve, sep } from "node:path"
import readStatus from "./git_status.js"
import { stat } from "node:fs/promises"

function ancestors(root, target) {
  const parts = relative(root, target).split(sep).filter(Boolean),
    dirs = []

  for (let depth = parts.length; depth >= 0; depth--) {
    dirs.push(resolve(root, ...parts.slice(0, depth)))
  }

  return dirs
}

async function findRoot(root, target) {
  const dirs = ancestors(root, target),
    marks = await Promise.all(
      dirs.map(dir =>
        stat(resolve(dir, ".git")).then(
          () => dir,
          () => null
        )
      )
    )

  return marks.find(Boolean) ?? null
}

function fingerprint(repo) {
  return JSON.stringify(repo && [repo.branch, repo.sha, repo.ahead, repo.behind, [...repo.changes]])
}

// A repository's status is kept until the watcher reports a change in its tree or its git
// folder, which is what lets a tree of twenty repositories answer without running git twenty
// times. What is kept is the promise, so requests arriving together share one run.
function createRepoCache(root) {
  const known = new Map(),
    stale = new Map()

  function readFound(found) {
    if (!known.has(found)) {
      known.set(found, readStatus(found))
    }

    return known.get(found)
  }

  async function read(target) {
    const found = await findRoot(root, target)
    return found && readFound(found)
  }

  function forget(changed) {
    for (const [repo, status] of known) {
      if (changed == repo || changed.startsWith(repo + sep)) {
        known.delete(repo)

        if (!stale.has(repo)) {
          stale.set(repo, status)
        }
      }
    }
  }

  // Which forgotten repositories now read differently: a build churning an ignored folder wakes
  // the watcher thousands of times and changes nothing a page shows.
  async function settle() {
    const forgotten = [...stale]

    stale.clear()

    const verdicts = await Promise.all(
      forgotten.map(async function ([repo, before]) {
        const [then, now] = await Promise.all([before, readFound(repo)])
        return fingerprint(then) == fingerprint(now) ? null : repo
      })
    )

    return verdicts.filter(Boolean)
  }

  return { read, forget, settle }
}

export default createRepoCache
