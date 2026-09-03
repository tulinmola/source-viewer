import { html } from "./lang"

const MIN_BAND = 3,
  MIN_SLIDER = 20,
  header = document.querySelector("header"),
  ruler = document.getElementById("ruler")

let teardown = null

function place(element, top, height) {
  element.style.top = `${top}px`
  element.style.height = `${height}px`
}

function showRuler(marks, lines, scroller) {
  teardown?.abort()

  if (!scroller) {
    ruler.hidden = true
    ruler.replaceChildren()
    return
  }

  teardown = new AbortController()

  const bandsMarkup = marks.map(mark => html`<span class="band ${mark.kind}"></span>`)

  ruler.innerHTML = bandsMarkup.join("") + html`<span class="slider"></span>`

  const bands = [...ruler.querySelectorAll(".band")],
    slider = ruler.querySelector(".slider")

  function track() {
    const height = ruler.clientHeight,
      span = Math.max((scroller.clientHeight / scroller.scrollHeight) * height, MIN_SLIDER),
      top = (scroller.scrollTop / scroller.scrollHeight) * height

    place(slider, Math.min(top, height - span), span)
  }

  function layout() {
    const reaches = scroller.scrollHeight > scroller.clientHeight + 1

    ruler.hidden = !reaches

    if (!reaches) {
      return
    }

    ruler.style.top = `${header.offsetHeight}px`

    const height = ruler.clientHeight

    for (const [index, band] of bands.entries()) {
      const mark = marks[index],
        start = Math.max(mark.start, 1) - 1,
        // A single line is half a pixel in a long file, so a mark is given a floor and
        // reports its neighbourhood rather than its exact place.
        span = Math.max((Math.max(mark.count, 1) / lines) * height, MIN_BAND)

      place(band, (start / lines) * height, span)
    }

    track()
  }

  function jump(event) {
    const box = ruler.getBoundingClientRect(),
      reached = (event.clientY - box.top) / box.height,
      middle = reached * scroller.scrollHeight - scroller.clientHeight / 2

    scroller.scrollTo({ top: middle })
  }

  const source = scroller == document.documentElement ? window : scroller,
    watching = { signal: teardown.signal }

  source.addEventListener("scroll", track, { ...watching, passive: true })
  addEventListener("resize", layout, watching)

  ruler.addEventListener(
    "pointerdown",
    function (event) {
      ruler.setPointerCapture(event.pointerId)
      jump(event)
    },
    watching
  )

  ruler.addEventListener(
    "pointermove",
    function (event) {
      if (ruler.hasPointerCapture(event.pointerId)) {
        jump(event)
      }
    },
    watching
  )

  layout()
}

export default showRuler
