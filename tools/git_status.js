import { execFile } from "node:child_process"
import { promisify } from "node:util"

const run = promisify(execFile),
  // --no-optional-locks keeps git from rewriting the index as it looks, which would wake the
  // watcher on the git folder and have the repository read again for nothing.
  // -uall because git otherwise collapses a wholly untracked directory into a single
  // entry, leaving every file inside it unmarked.
  ARGUMENTS = [
    "--no-optional-locks",
    "status",
    "--porcelain=v2",
    "--branch",
    "--no-renames",
    "-uall",
    "-z"
  ],
  MAX_OUTPUT = 8 * 1024 * 1024,
  SHA_LENGTH = 7,
  ORDINARY_FIELDS = 8,
  UNMERGED_FIELDS = 10,
  HEADER = /^# (?<key>\S+) (?<value>.*)$/u,
  DIVERGENCE = /^\+(?<ahead>\d+) -(?<behind>\d+)$/u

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

async function readStatus(repoRoot) {
  // A stale worktree pointer leaves a .git that git itself refuses; browsing must not
  // stop because one repository cannot be read.
  const result = await run("git", ARGUMENTS, { cwd: repoRoot, maxBuffer: MAX_OUTPUT }).catch(
    () => null
  )

  return result && { root: repoRoot, ...parse(result.stdout) }
}

export default readStatus
