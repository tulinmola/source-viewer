function downloadUrl(path) {
  const query = new URLSearchParams({ path })
  return `${location.origin}/__viewer/download?${query}`
}

// Chrome turns a drag carrying DownloadURL into the file itself where it is dropped; elsewhere
// the drag carries the path, which is what a terminal in the workspace wants anyway.
function offerDrags(rootPath) {
  document.addEventListener("dragstart", function (event) {
    // A dragged selection starts from a text node, which is not an Element and has no closest().
    const row = event.target instanceof Element && event.target.closest("[data-file], [data-dir]")

    if (!row) {
      return
    }

    const path = row.dataset.dir ?? row.dataset.file,
      zipped = row.dataset.dir != null,
      name = path.split("/").pop(),
      type = zipped ? "application/zip" : "application/octet-stream",
      // Chrome splits the value at its first two colons, so one in the name would cut it short.
      saved = (zipped ? `${name}.zip` : name).replaceAll(":", "_"),
      address = downloadUrl(path)

    event.dataTransfer.setData("DownloadURL", `${type}:${saved}:${address}`)
    event.dataTransfer.setData("text/plain", `${rootPath}/${path}`)
  })
}

export default offerDrags
