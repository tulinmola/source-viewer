const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }

function escapeMarkup(text) {
  return text.replace(/[&<>"]/gu, character => ENTITIES[character])
}

export default escapeMarkup
