async function fetchEntry(path, recursive) {
  const query = new URLSearchParams({ path })

  if (recursive) {
    query.set("tree", "1")
  }

  const response = await fetch(`/__viewer?${query}`),
    entry = await response.json()

  if (!response.ok) {
    throw new Error(entry.error)
  }

  return entry
}

export default fetchEntry
