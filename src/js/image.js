import { formatSize, html } from "./lang"

const MAGNIFIED_TO = 320

function renderImage(path, entry) {
  const figure = document.createElement("figure")

  figure.className = "image"
  figure.innerHTML = html`<img />
    <figcaption></figcaption>`

  const image = figure.querySelector("img"),
    caption = figure.querySelector("figcaption"),
    size = formatSize(entry.size)

  image.addEventListener("load", function () {
    // A vector has no pixels to count, and one drawn from a viewBox alone is given a made-up
    // size by the browser, so it is simply drawn large and its size is not reported.
    if (entry.vector) {
      image.width = Math.max(image.naturalWidth, MAGNIFIED_TO)
      return
    }

    const width = image.naturalWidth,
      height = image.naturalHeight

    // A sprite a few pixels across is a speck at its own size, so a small image is enlarged,
    // and by a whole number so that every pixel stays square.
    const scale = Math.max(1, Math.floor(MAGNIFIED_TO / Math.max(width, height))),
      facts = [`${width} × ${height}`]

    if (scale > 1) {
      facts.push(`×${scale}`)
    }
    facts.push(size)

    image.width = width * scale
    image.classList.toggle("magnified", scale > 1)
    caption.textContent = facts.join(" · ")
  })

  image.alt = path.split("/").pop()
  image.src = entry.image
  caption.textContent = size

  return figure
}

export default renderImage
