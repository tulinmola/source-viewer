async function fetchEntry(path) {
  const response = await fetch(`/__viewer?path=${encodeURIComponent(path)}`),
    entry = await response.json()

  if (!response.ok) {
    throw new Error(entry.error)
  }

  return entry
}

export default fetchEntry
