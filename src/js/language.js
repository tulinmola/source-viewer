const EXTENSIONS = {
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

function languageFor(name) {
  const extension = name.split(".").pop().toLowerCase()
  return NAMES[name] ?? EXTENSIONS[extension]
}

export default languageFor
