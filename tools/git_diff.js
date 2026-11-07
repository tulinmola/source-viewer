import { execFile } from "node:child_process"
import { promisify } from "node:util"

const run = promisify(execFile),
  MAX_OUTPUT = 8 * 1024 * 1024,
  // An omitted count means one line: `@@ -6 +6,0 @@` is `-6,1 +6,0`.
  HUNK = /^@@ -\d+(?:,(?<removed>\d+))? \+(?<start>\d+)(?:,(?<added>\d+))? @@/u

function count(value) {
  return Number(value ?? 1)
}

function kindOf(removed, added) {
  if (removed == 0) {
    return "added"
  }

  return added == 0 ? "deleted" : "modified"
}

async function readDiff(repo, path) {
  // Without --no-optional-locks a diff may rewrite the index, waking the git folder's watcher.
  const result = await run("git", ["--no-optional-locks", "diff", "HEAD", "-U0", "--", path], {
    cwd: repo,
    maxBuffer: MAX_OUTPUT
  }).catch(() => null)

  if (!result) {
    return []
  }

  const marks = []
  let mark = null

  for (const line of result.stdout.split("\n")) {
    const header = line.match(HUNK)

    if (header) {
      const removed = count(header.groups.removed),
        added = count(header.groups.added)

      mark = {
        kind: kindOf(removed, added),
        start: Number(header.groups.start),
        count: added,
        removed: [],
        added: []
      }
      marks.push(mark)
    } else if (mark && line.startsWith("-")) {
      // The `--- a/file` header also starts with a dash, but it precedes every hunk.
      mark.removed.push(line.slice(1))
    } else if (mark && line.startsWith("+")) {
      mark.added.push(line.slice(1))
    }
  }

  return marks
}

export default readDiff
