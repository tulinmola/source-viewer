import { escapeMarkup, html } from "./lang"

function markMarkup(entry) {
  if (entry.repo) {
    const branch = html`<span class="branch">${escapeMarkup(entry.repo.branch)}</span>`,
      dirty = entry.repo.dirty

    return dirty ? html`${branch}<span class="mark modified">${dirty}</span>` : branch
  }

  if (entry.changed) {
    return html`<span class="mark modified">${entry.changed}</span>`
  }

  if (entry.git) {
    return html`<span class="mark ${entry.git.state}">${entry.git.letter}</span>`
  }

  return ""
}

export default markMarkup
