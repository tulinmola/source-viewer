import { escapeMarkup, html } from "./lang"

const dialog = document.getElementById("question")

function choiceMarkup([value, label]) {
  return html`<button value="${value}">${label}</button>`
}

function askQuestion(lines, choices) {
  const paragraphs = lines.map(line => html`<p>${escapeMarkup(line)}</p>`)

  dialog.innerHTML = html`
    <form method="dialog">
      ${paragraphs.join("")}
      <footer>
        <button value="">${choices.length ? "Cancel" : "Close"}</button>
        ${choices.map(choiceMarkup).join("")}
      </footer>
    </form>
  `
  // Escape closes a dialog without touching returnValue, which would still hold the last answer.
  dialog.returnValue = ""
  dialog.showModal()

  return new Promise(function (resolve) {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), { once: true })
  })
}

export default askQuestion
