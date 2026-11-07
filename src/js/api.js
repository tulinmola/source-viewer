// A tree is asked for only as far as it is open: each open folder one level down, each deep one
// all the way.
async function fetchEntry(path, tree) {
  const query = new URLSearchParams({ path })

  if (tree) {
    query.set("tree", "1")

    for (const folder of tree.open) {
      query.append("open", folder)
    }
    for (const folder of tree.deep) {
      query.append("deep", folder)
    }
  }

  const response = await fetch(`/__viewer?${query}`),
    entry = await response.json()

  if (!response.ok) {
    throw new Error(entry.error)
  }

  return entry
}

export default fetchEntry
