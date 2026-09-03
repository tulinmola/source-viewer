import bash from "highlight.js/lib/languages/bash"
import c from "highlight.js/lib/languages/c"
import cpp from "highlight.js/lib/languages/cpp"
import css from "highlight.js/lib/languages/css"
import escapeMarkup from "./escape_markup"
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
  },
  EXTENSIONS = {
    asm: "x86asm",
    bash: "bash",
    c: "c",
    cc: "cpp",
    cjs: "javascript",
    cpp: "cpp",
    css: "css",
    h: "c",
    hpp: "cpp",
    htm: "xml",
    html: "xml",
    ini: "ini",
    js: "javascript",
    json: "json",
    md: "markdown",
    mjs: "javascript",
    py: "python",
    rs: "rust",
    s: "x86asm",
    scss: "scss",
    sh: "bash",
    svg: "xml",
    toml: "ini",
    xml: "xml",
    yaml: "yaml",
    yml: "yaml"
  },
  NAMES = {
    ".prettierrc": "json",
    Dockerfile: "bash",
    Makefile: "makefile"
  }

for (const [name, language] of Object.entries(LANGUAGES)) {
  hljs.registerLanguage(name, language)
}

function languageFor(name) {
  const extension = name.split(".").pop().toLowerCase()
  return NAMES[name] ?? EXTENSIONS[extension]
}

function highlight(name, source) {
  const language = languageFor(name)

  if (!language) {
    return escapeMarkup(source)
  }

  return hljs.highlight(source, { language }).value
}

export default highlight
