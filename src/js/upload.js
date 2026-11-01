import { formatCount, formatSize } from "./lang"

const SHOWN_FOR = 4000,
  transfer = document.getElementById("transfer")

let hiding = 0

function report(text, lasting) {
  clearTimeout(hiding)
  transfer.textContent = text
  transfer.hidden = false

  if (!lasting) {
    hiding = setTimeout(function () {
      transfer.hidden = true
    }, SHOWN_FOR)
  }
}

// XMLHttpRequest rather than fetch, which cannot tell how much of a body has gone.
function sendFile(upload, onProgress) {
  const query = new URLSearchParams({ path: upload.path }),
    request = new XMLHttpRequest()

  if (upload.replace) {
    query.set("replace", "1")
  }

  request.open("PUT", `/__viewer?${query}`)
  request.responseType = "json"
  request.upload.addEventListener("progress", event => onProgress(event.loaded))

  return new Promise(function (resolve, reject) {
    request.addEventListener("load", function () {
      if (request.status < 300) {
        resolve()
        return
      }

      // A proxy refusing the body answers in its own words, which are not JSON.
      const reason = request.response?.error ?? `${request.status} ${request.statusText}`
      reject(new Error(reason))
    })
    request.addEventListener("error", () => reject(new Error("the connection failed")))
    request.send(upload.file)
  })
}

async function sendFrom(uploads, index, tally) {
  if (index == uploads.length) {
    return tally
  }

  const upload = uploads[index]

  function progress(loaded) {
    const sent = formatSize(tally.sent + loaded),
      total = formatSize(tally.total)

    report(`Uploading ${index + 1} of ${uploads.length} · ${sent} of ${total}`, true)
  }

  progress(0)
  await sendFile(upload, progress).catch(function (error) {
    tally.failures.push(`${upload.path} (${error.message})`)
  })
  tally.sent += upload.file.size

  return sendFrom(uploads, index + 1, tally)
}

async function uploadFiles(uploads) {
  const total = uploads.reduce((sum, upload) => sum + upload.file.size, 0),
    tally = await sendFrom(uploads, 0, { sent: 0, total, failures: [] }),
    failed = tally.failures.length

  if (failed) {
    const done = uploads.length - failed
    report(`Uploaded ${done} of ${uploads.length}. Failed: ${tally.failures.join(", ")}`, true)
  } else {
    report(`Uploaded ${formatCount(uploads.length, "file")}`, false)
  }
}

transfer.addEventListener("click", function () {
  transfer.hidden = true
})

export default uploadFiles
