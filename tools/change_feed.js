import { relative } from "node:path"

const GATHERING = 100

// Events arrive in bursts, a build's by the thousand, so they are gathered for a moment and sent
// as one message: the folders touched, and the repositories whose status now reads differently.
function createChangeFeed(server, root, repos) {
  const folders = new Set()

  let gathering = 0

  async function send() {
    const touched = [...folders].map(folder => relative(root, folder))

    gathering = 0
    folders.clear()

    // With no page to tell, no git is run; what was forgotten meanwhile is read when asked for.
    const changed = server.ws.clients.size ? await repos.settle() : []

    if (touched.length || changed.length) {
      const data = { folders: touched, repos: changed.map(repo => relative(root, repo)) }
      server.ws.send({ type: "custom", event: "viewer:change", data })
    }
  }

  function gather() {
    gathering ||= setTimeout(send, GATHERING)
  }

  return {
    folder(path) {
      folders.add(path)
      repos.forget(path)
      gather()
    },

    repository(path) {
      repos.forget(path)
      gather()
    }
  }
}

export default createChangeFeed
