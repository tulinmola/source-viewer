import { relative, resolve, sep } from "node:path"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { stat } from "node:fs/promises"

const run = promisify(execFile),
  // -uall because git otherwise collapses a wholly untracked directory into a single
  // entry, leaving every file inside it unmarked.
  ARGUMENTS = ["status", "--porcelain=v2", "--branch", "--no-renames", "-uall", "-z"],
  MAX_OUTPUT = 8 * 1024 * 1024,
  SHA_LENGTH = 7,
  ORDINARY_FIELDS = 8,
  UNMERGED_FIELDS = 10,
  HEADER = /^# (?<key>\S+) (?<value>.*)$/u,
  DIVERGENCE = /^\+(?<ahead>\d+) -(?<behind>\d+)$/u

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

function readHeader(repo, line) {
  const { key, value } = line.match(HEADER).groups

  if (key == "branch.head") {
    repo.branch = value
  } else if (key == "branch.oid") {
    repo.sha = value.startsWith("(") ? "" : value.slice(0, SHA_LENGTH)
  } else if (key == "branch.ab") {
    const counts = value.match(DIVERGENCE).groups
    repo.ahead = Number(counts.ahead)
    repo.behind = Number(counts.behind)
  }
}

function changeOf(code) {
  const staged = code[0],
    unstaged = code[1]

  return {
    letter: staged == "." ? unstaged : staged,
    state: staged == "." ? "modified" : "staged"
  }
}

function pathOf(line, fields) {
  return line.split(" ").slice(fields).join(" ")
}

function parse(output) {
  const changes = new Map(),
    repo = { branch: "", sha: "", ahead: 0, behind: 0, changes }

  for (const line of output.split("\0")) {
    if (line.startsWith("# ")) {
      readHeader(repo, line)
    } else if (line.startsWith("? ")) {
      changes.set(line.slice(2), { letter: "?", state: "untracked" })
    } else if (line.startsWith("1 ")) {
      changes.set(pathOf(line, ORDINARY_FIELDS), changeOf(line.slice(2, 4)))
    } else if (line.startsWith("u ")) {
      changes.set(pathOf(line, UNMERGED_FIELDS), { letter: "U", state: "conflict" })
    }
  }

  return repo
}

async function readRepo(root, target) {
  const found = await findRoot(root, target)

  if (!found) {
    return null
  }

  // A stale worktree pointer leaves a .git that git itself refuses; browsing must not
  // stop because one repository cannot be read.
  const result = await run("git", ARGUMENTS, { cwd: found, maxBuffer: MAX_OUTPUT }).catch(
    () => null
  )

  return result && { root: found, ...parse(result.stdout) }
}

export default readRepo
