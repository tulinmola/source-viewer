import highlight from "./highlight"
import { html } from "./lang"
import languageFor from "./language"
import showDiff from "./diff_panel"

function gutterMarkup(count, marks) {
  const kinds = new Array(count).fill(null),
    flags = new Array(count).fill(null),
    rows = []

  for (const [index, mark] of marks.entries()) {
    if (mark.kind == "deleted") {
      flags[Math.max(mark.start, 1) - 1] = { index, top: mark.start == 0 }
    } else {
      for (let line = mark.start; line < mark.start + mark.count; line++) {
        kinds[line - 1] = { index, kind: mark.kind }
      }
    }
  }

  for (let line = 0; line < count; line++) {
    const kind = kinds[line],
      flag = flags[line],
      owner = kind ?? flag

    if (!owner) {
      rows.push(html`<span class="line">${line + 1}</span>`)
      continue
    }

    const names = ["line", kind?.kind, flag && (flag.top ? "flag top" : "flag")].filter(Boolean)
    rows.push(html`<span class="${names.join(" ")}" data-mark="${owner.index}">${line + 1}</span>`)
  }

  return rows.join("")
}

function renderCode(path, source, marks) {
  const view = document.createElement("div"),
    name = path.split("/").pop(),
    language = languageFor(name),
    body = source.replace(/\n$/u, ""),
    lines = body.split("\n").length

  view.className = "code"
  view.innerHTML = html`
    <pre class="gutter"></pre>
    <pre class="source"><code class="hljs"></code></pre>
  `

  const gutter = view.querySelector(".gutter")

  gutter.innerHTML = gutterMarkup(lines, marks)
  view.querySelector("code").innerHTML = highlight(language, body)

  gutter.addEventListener("click", function (event) {
    const line = event.target.closest("[data-mark]")

    if (line) {
      showDiff(marks[Number(line.dataset.mark)])
    }
  })

  return view
}

export default renderCode
