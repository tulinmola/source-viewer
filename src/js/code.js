import highlight from "./highlight"
import { html } from "./lang"

function renderCode(path, source) {
  const view = document.createElement("div"),
    name = path.split("/").pop(),
    body = source.replace(/\n$/u, ""),
    numbers = body.split("\n").map((_line, index) => index + 1)

  view.className = "code"
  view.innerHTML = html`
    <pre class="gutter"></pre>
    <pre class="source"><code class="hljs"></code></pre>
  `
  view.querySelector(".gutter").textContent = numbers.join("\n")
  view.querySelector("code").innerHTML = highlight(name, body)

  return view
}

export default renderCode
