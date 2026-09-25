import { formatSize, html } from "./lang"

// Sixteen bytes to a row is 75 characters, which a phone cannot show without scrolling the
// characters out of sight, so a narrow screen is given half a row. The width is the one the
// layout turns on, because crossing that is what redraws the page.
const WIDE = "(min-width: 900px)"

function rowText(bytes, at, perRow) {
  const row = bytes.subarray(at, at + perRow),
    offset = at.toString(16).padStart(8, "0"),
    pairs = [...row].map(byte => byte.toString(16).padStart(2, "0")).join(" "),
    readable = [...row]
      .map(byte => (byte > 31 && byte < 127 ? String.fromCharCode(byte) : "."))
      .join("")

  return `${offset}  ${pairs.padEnd(perRow * 3 - 1)}  ${readable}`
}

function renderHex(entry) {
  const view = document.createElement("figure"),
    bytes = Uint8Array.from(atob(entry.bytes), character => character.charCodeAt(0)),
    perRow = matchMedia(WIDE).matches ? 16 : 8,
    rows = []

  for (let at = 0; at < bytes.length; at += perRow) {
    rows.push(rowText(bytes, at, perRow))
  }

  view.className = "hex"
  view.innerHTML = html`<pre></pre>
    <figcaption></figcaption>`
  view.querySelector("pre").textContent = rows.join("\n")

  const shown = entry.clipped ? `first ${formatSize(bytes.length)} of ` : ""

  view.querySelector("figcaption").textContent = `${shown}${formatSize(entry.size)}`

  return view
}

export default renderHex
