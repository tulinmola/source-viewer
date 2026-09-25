import bash from "highlight.js/lib/languages/bash"
import c from "highlight.js/lib/languages/c"
import cpp from "highlight.js/lib/languages/cpp"
import css from "highlight.js/lib/languages/css"
import { escapeMarkup } from "./lang"
import hljs from "highlight.js/lib/core"
import ini from "highlight.js/lib/languages/ini"
import javascript from "highlight.js/lib/languages/javascript"
import json from "highlight.js/lib/languages/json"
import makefile from "highlight.js/lib/languages/makefile"
import markdown from "highlight.js/lib/languages/markdown"
import python from "highlight.js/lib/languages/python"
import rust from "highlight.js/lib/languages/rust"
import scss from "highlight.js/lib/languages/scss"
import x86asm from "highlight.js/lib/languages/x86asm"
import xml from "highlight.js/lib/languages/xml"
import yaml from "highlight.js/lib/languages/yaml"

const LANGUAGES = {
  bash,
  c,
  cpp,
  css,
  ini,
  javascript,
  json,
  makefile,
  markdown,
  python,
  rust,
  scss,
  x86asm,
  xml,
  yaml
}

for (const [name, language] of Object.entries(LANGUAGES)) {
  hljs.registerLanguage(name, language)
}

// A fenced code block names its language directly, and hljs knows each one's aliases, so
// what it does not recognise is shown as plain text rather than refused.
function highlight(language, source) {
  if (!language || !hljs.getLanguage(language)) {
    return escapeMarkup(source)
  }

  return hljs.highlight(source, { language }).value
}

export default highlight
