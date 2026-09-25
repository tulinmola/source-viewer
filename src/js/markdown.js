import { hashFor, rawUrl } from "./lang"
import MarkdownIt from "markdown-it"
import highlight from "./highlight"

// `html: false` escapes any markup written into a document rather than running it, which is
// the same rule `escapeMarkup` keeps everywhere else.
const markdown = new MarkdownIt({ html: false, highlight: (code, info) => highlight(info, code) }),
  ABSOLUTE = /^[a-z][a-z0-9+.-]*:|^\/\//iu,
  // A document's metadata is not its first heading, which is what a line of dashes under text
  // makes of it.
  FRONT_MATTER = /^---\r?\n.*?\r?\n---\r?\n/su

function slug(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/gu, "")
}

function within(dir, target) {
  const from = target.startsWith("/") ? "" : dir,
    parts = from ? from.split("/") : []

  for (const step of target.split("/")) {
    if (step == "..") {
      parts.pop()
    } else if (step && step != ".") {
      parts.push(step)
    }
  }

  return parts.join("/")
}

// markdown-it percent-encodes what it finds; a document may also hold a stray percent that
// decodes to nothing valid, and one bad link must not cost the whole page.
function plainPath(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function renderMarkdown(path, source) {
  const article = document.createElement("article"),
    dir = path.split("/").slice(0, -1).join("/"),
    // A template's contents belong to an inert document, so the images inside it do not start
    // arriving at the addresses they were written with before those are rewritten.
    parsed = document.createElement("template")

  article.className = "prose"
  parsed.innerHTML = markdown.render(source.replace(FRONT_MATTER, ""))

  for (const heading of parsed.content.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
    heading.id = slug(heading.textContent)
  }

  for (const image of parsed.content.querySelectorAll("img[src]")) {
    const src = image.getAttribute("src")

    if (!ABSOLUTE.test(src)) {
      const target = within(dir, plainPath(src))
      image.src = rawUrl(target)
    }
  }

  for (const link of parsed.content.querySelectorAll("a[href]")) {
    const href = link.getAttribute("href")

    if (href.startsWith("#")) {
      link.dataset.heading = plainPath(href.slice(1))
    } else if (!ABSOLUTE.test(href)) {
      const target = within(dir, plainPath(href.split("#")[0]))
      link.href = hashFor(target)
    }
  }

  article.append(parsed.content)

  // The address bar holds the path being read, so a link within the document must never reach
  // it. Only those are marked: every other link here was rewritten to a hash on purpose.
  article.addEventListener("click", function (event) {
    const link = event.target.closest("a[data-heading]")

    if (!link) {
      return
    }

    event.preventDefault()

    const name = link.dataset.heading,
      heading = name && article.querySelector(`#${CSS.escape(name)}`)

    heading?.scrollIntoView({ block: "start" })
  })

  return article
}

export default renderMarkdown
