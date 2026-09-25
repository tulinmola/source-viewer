import { formatSize, html } from "./lang"

// A document of a hundred megabytes should not begin arriving because a file was tapped.
const SHOW_AT_ONCE = 8 * 1024 * 1024

function frameFor(entry, size) {
  const wrapper = document.createElement("div")

  wrapper.innerHTML = html`<embed type="application/pdf" />
    <figcaption><a>Open it on its own</a> · <span></span></figcaption>`
  wrapper.querySelector("embed").src = entry.pdf
  wrapper.querySelector("a").href = entry.pdf
  wrapper.querySelector("a").target = "_blank"
  wrapper.querySelector("span").textContent = size

  return wrapper
}

function renderPdf(entry) {
  const view = document.createElement("figure"),
    size = formatSize(entry.size)

  view.className = "pdf"

  if (entry.size > SHOW_AT_ONCE) {
    view.innerHTML = html`<button></button>`
    const button = view.querySelector("button")

    button.textContent = `Show this document (${size})`
    button.addEventListener("click", () => view.replaceChildren(frameFor(entry, size)))

    return view
  }

  view.append(frameFor(entry, size))

  return view
}

export default renderPdf
