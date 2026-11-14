import { formatSize, html } from "./lang"

const AUDIO = html`<audio controls preload="metadata"></audio>`,
  VIDEO = html`<video controls playsinline preload="metadata"></video>`

// A click or a blip lasts a fraction of a second, which the player's own clock shows as 0:00.
function formatDuration(seconds) {
  if (seconds < 60) {
    return `${seconds.toFixed(1)} s`
  }

  const whole = Math.round(seconds),
    hours = Math.floor(whole / 3600),
    minutes = Math.floor((whole % 3600) / 60),
    rest = String(whole % 60).padStart(2, "0")

  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`
}

function factsOf(player, size) {
  const facts = []

  if (player.videoWidth) {
    facts.push(`${player.videoWidth} × ${player.videoHeight}`)
  }
  // A recording made in a browser is often written without its length, which then reads as
  // infinite.
  if (Number.isFinite(player.duration)) {
    const duration = formatDuration(player.duration)
    facts.push(duration)
  }
  facts.push(size)

  return facts.join(" · ")
}

function renderMedia(entry) {
  const figure = document.createElement("figure")

  figure.className = "media"
  figure.innerHTML = html`${entry.video ? VIDEO : AUDIO}
    <figcaption></figcaption>`

  const player = figure.querySelector("audio, video"),
    caption = figure.querySelector("figcaption"),
    size = formatSize(entry.size)

  player.addEventListener("loadedmetadata", function () {
    caption.textContent = factsOf(player, size)
  })
  player.addEventListener("error", function () {
    player.hidden = true
    caption.textContent = `This browser cannot play it · ${size}`
  })

  player.src = entry.media
  caption.textContent = size

  return figure
}

export default renderMedia
