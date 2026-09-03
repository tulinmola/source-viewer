import { escapeMarkup, html } from "./lang"

const panel = document.getElementById("diff")

function titleFor(mark) {
  if (mark.kind == "deleted") {
    const where = mark.start == 0 ? "at the top" : `after line ${mark.start}`
    return `${mark.removed.length} removed ${where}`
  }

  const last = mark.start + mark.count - 1,
    range = mark.count == 1 ? `Line ${mark.start}` : `Lines ${mark.start}–${last}`

  return mark.kind == "added" ? `${range} added` : `${range} changed`
}

function lineMarkup(sign, kind, text) {
  return html`<span class="${kind}">${sign}${escapeMarkup(text)}</span>`
}

function showDiff(mark) {
  const removed = mark.removed.map(text => lineMarkup("-", "removed", text)),
    added = mark.added.map(text => lineMarkup("+", "added", text))

  panel.innerHTML = html`
    <header>
      <span>${escapeMarkup(titleFor(mark))}</span>
      <form method="dialog"><button>Close</button></form>
    </header>
    <div class="hunk"><div class="rows">${[...removed, ...added].join("")}</div></div>
  `
  panel.showModal()
}

panel.addEventListener("click", function (event) {
  if (event.target == panel) {
    panel.close()
  }
})

export default showDiff
