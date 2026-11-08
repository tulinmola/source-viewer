import { formatSize, html } from "./lang"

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

function renderAudio(entry) {
  const figure = document.createElement("figure")

  figure.className = "audio"
  figure.innerHTML = html`<audio controls preload="metadata"></audio>
    <figcaption></figcaption>`

  const audio = figure.querySelector("audio"),
    caption = figure.querySelector("figcaption"),
    size = formatSize(entry.size)

  audio.addEventListener("loadedmetadata", function () {
    // A recording made in a browser is often written without its length, which then reads as
    // infinite.
    if (Number.isFinite(audio.duration)) {
      caption.textContent = `${formatDuration(audio.duration)} · ${size}`
    }
  })
  audio.addEventListener("error", function () {
    audio.hidden = true
    caption.textContent = `This browser cannot play it · ${size}`
  })

  audio.src = entry.audio
  caption.textContent = size

  return figure
}

export default renderAudio
