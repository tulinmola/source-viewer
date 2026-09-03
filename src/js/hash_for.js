function hashFor(path) {
  const segments = path.split("/").filter(Boolean)
  return `#${segments.map(encodeURIComponent).join("/")}`
}

export default hashFor
