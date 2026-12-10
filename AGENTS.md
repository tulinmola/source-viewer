# AGENTS.md

## What this is

A dev-only reader for the directory above this one — or whatever `VIEWER_ROOT` names — served by
Vite and reached through a proxy's authenticated port URL. Files dropped on it are written into the
tree, and files dragged out of it are handed over, so it doubles as a plain file carrier. It has no
production mode and never will: `vite build` would produce a client with no server to answer it.

`VIEWER_PORT` moves it off 5478, so two can run at once over different trees. They share Vite's
dependency cache without trouble; that was checked with both serving, rather than guarded against
with a cache each.

## Architecture

`tools/viewer_api_plugin.js` is the whole server. `GET /__viewer?path=` answers with either a
directory's entries or a file's text, and the path is resolved against the root and refused if it
leaves it; `/__viewer/raw` beside it streams an image's bytes, and `/__viewer/download` any file's,
or a folder's as a zip. A `PUT` to `/__viewer?path=` writes a file. Vite's own file server cannot
stand in for the reads: it transforms what it serves and has no listing.

Freshness rides Vite's HMR socket as a custom event, because that socket is already open. A second
channel — SSE, polling, a socket of our own — would buy nothing. The socket needs no configuring:
Vite's client infers it from the page's own origin, which is right both on localhost and behind the
proxy. An `hmr` block naming `wss` and port 443 was tried and only broke localhost.
`tools/change_feed.js` gathers events for 100ms and sends one message naming the folders touched and
the repositories whose status changed; the page merges what arrives within 60ms, then asks again
only for what that touches.

The proxy's host is not in the config. Vite learns it from `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS`
in the environment, because the host is the workspace's and not the project's. The config once
derived it from a variable the proxy sets, and the server then refused its own address whenever
it was started from a shell without that variable — so do not add it back.

The tree is watched by `tools/folder_watcher.js`, not by Vite's watcher, which keeps a watch and a
record for every file: 95,000 watches and some 850 MB over the 104,000 entries of `~/projects`.
Linux reports a change to a file to the watch on the folder holding it, so a watch on each folder
sees the same events with 9,700 watches and about 14 MB. Nothing is left out beyond `node_modules`
and `.git`, so gitignored build output stays in the tree and is watched; skipping it was proposed to
save memory and refused, because those files must be visible, and with a watch a folder it saves
nothing worth having. A new folder is watched before it is listed, so a folder made inside it
meanwhile is caught by one or the other. Symlinks are not followed, as the tree does not follow
them.

`tools/repo_cache.js` walks up from the browsed path to the nearest `.git` — which may be a file, as
a worktree's is — and `tools/git_status.js` reads one `git status --porcelain=v2 --branch
--no-renames -uall -z` there. `-uall` is not optional: without it git collapses a wholly untracked
directory into a single entry and every file inside it goes unmarked. The call is ~20ms, and the
root of `~/projects` lists twenty-three repositories, so a status is kept per repository until the
watcher reports a change in its tree or in its git folders: its own, the one it shares if it is a
worktree, and the refs beneath that. A commit, a checkout or a push is seen as it happens.
`--no-optional-locks` keeps git from rewriting the index as it looks, which would wake that watcher
for nothing. After a burst, each forgotten repository is read again and compared, and only one that
now reads differently is announced: a build churning an ignored folder wakes the watcher thousands
of times and changes nothing a page shows. With no page connected, nothing is read.

`tools/git_diff.js` reads `git diff HEAD -U0` and turns each hunk into a mark. `HEAD` rather than the
index, so staged and unstaged changes arrive together and agree with the count in the header. A count
omitted from a hunk header means one line: `@@ -6 +6,0 @@` is `-6,1 +6,0`.

The marks are drawn in the gutter, never on the code itself, and that is not a stylistic choice.
highlight.js emits spans that cross line boundaries — a block comment opens on one line and closes on
another — so splitting its output on newlines yields rows with unbalanced markup. The gutter is
generated per line and holds no such markup, so it can carry per-line decoration for free. Tinting the
code rows themselves would first require reopening every span at each line break.

An image, a PDF, a sound or a video is not read as text. A describe answers with an address, and
`/__viewer/raw` streams the bytes — refusing any extension that is none of these, so it cannot
become a general file server on the viewer's origin. Its responses carry `nosniff` and a `sandbox`
policy: an SVG opened at that address would otherwise run script with the reach of the whole server,
and that policy was checked not to stop a browser drawing a PDF. A sound or a video goes without it:
neither carries script, and Chrome will not play one opened on its own under it. They also answer
byte ranges, without which a manual of a hundred megabytes must arrive whole before its first page.
A range carrying `If-Range` is honoured only while it names the file's `Last-Modified`, and is
otherwise answered with the whole file: a download resumed after its file changed would join the
new file's tail to the old one's head. The address carries the file's modification time, which is
what makes a changed image redraw rather than come back from the browser's memory. An image
embedded in a document has no such address to be given, so the responses carry `Last-Modified`
too: with a validator to revalidate against, `no-cache` is enough to keep a redrawn picture
current. They name their file in `Content-Disposition`, so a picture dragged out of the page, or a
PDF saved from its viewer, arrives under its own name rather than the address's.

`/__viewer/download` is the general file server `/__viewer/raw` refuses to be, and is safe to have
only because it answers as an attachment: nothing at that address is ever drawn on the viewer's
origin. A folder is zipped by the system's `zip` as it streams, leaving out `.git` and
`node_modules` as the tree does and following symlinks as reading does, so a folder linked in from
another project arrives with its files.

An SVG is both picture and source, and is marked `vector`: it has no pixels to count, and a browser
reports one drawn from a viewBox alone as 150 × 150. The ruler is withheld from it, because its
bands are placed by line against the whole scroll and the picture above would shift all of them. A
raster image a few pixels across is enlarged by a whole number towards 320px under
`image-rendering: pixelated`, so its pixels stay square.

A sound or a video is the browser's own player, drawn by `media.js`; a describe answers `media`, and
`video` beside it for a picture. The formats are those current browsers play, and `mkv`: only an
H.264 one plays, but the rest say so cleanly rather than arrive as a dump. `mov` is left out, since
Chrome refuses QuickTime, and `ogv`, since Chrome no longer plays Theora. Whatever a browser cannot
decode — a lossless master, an encode cut off before its index — says so rather than show a player
that never starts. `preload="metadata"` asks for the head of the file and holds the rest of the
request back: half a megabyte of a 300 MB wav, and a megabyte or two of a 400 MB mp4, arrive before
play, so unlike a large PDF neither needs a tap, and seeking asks for a range near the place. That
is enough for Chrome to draw a video's first frame. A video is held under three quarters of the
screen's height, so a vertical one fits rather than stand 1920px tall. The view is rebuilt on every
change beside the file and every return to the tab, which would stop and rewind what is playing, so
a player whose address is unchanged is kept; a file changed on disk has a new address, and a new
player. A player drops its request when the reader moves on, so a stream is destroyed when its
response closes — merely unpiped, it held its file open for as long as the server ran.

A markdown file is a document first. `markdown.js` renders it with markdown-it in the browser, from
the source already fetched, so switching back to source costs no request. `html: false` escapes
markup written into a document rather than running it. Links and images are resolved against the
file's own directory — images to `/__viewer/raw`, links into the tree to a hash — which is what
makes a doc's pictures appear and its cross-references work; one beginning with `/` is resolved
against the root instead, as a browser would. A link within the document is a different thing
again, and is marked as one: the hash is the path, so following it would ask for a file named
after a heading rather than move to it. It scrolls, and the headings are given slugs to scroll to.
The rendering happens in a template, whose document is inert, so the pictures do not start
arriving at the addresses they were written with before those are rewritten. Front matter is
dropped: a line of dashes under text is a heading to markdown, so a doc's metadata would otherwise
open it as its title. Which view is showing is held in
memory, like the tree's open folders, so it stays out of the URL. A preview has no lines, so the
gutter, the marks and the ruler belong to source alone. `highlight.js` takes a language rather than
a file name, because a fence names one directly, and `language.js` maps a file name to one.

A file holding a null byte arrives as `bytes`: the first 64 KB, in base64, drawn as hex and
characters. 64 KB rather than the megabyte a text file may have, because a megabyte of dump is some
five megabytes of text in the page. A PDF over 8 MB waits for a tap before it begins arriving, since
opening a file should not start a hundred-megabyte download.

Past 900px the layout becomes a grid: header across the top, the tree on the left, the file on the
right, each pane its own scroller. Below that width the page scrolls as one and the tree is never
built — `matchMedia` decides, so a phone pays nothing for a sidebar it cannot see. The tree is asked
for only as far as it is open: `?tree=1&open=` lists the root and, one level down, each folder
named, with no stat per file, since the tree shows no sizes. Sending the whole root was right at 770
files and wrong at 104,000: 6 MB and three to five seconds a request, made on every click, and
gigabytes of heap when several overlapped. Now opening a folder asks once, a file is drawn without
waiting for the tree, and a change asks again only when it touches a folder on screen or a
repository whose marks are; `~/projects` with seven folders open answers in about 10ms. A closed
folder forgets what it held, so opening it again shows what is there now. Which folders are open is
held in memory and seeded from the open file's ancestors, so it stays out of the URL.

`ruler.js` draws the overview: the marks it already has, placed by line against the file's length.
It is the one module that must know which element scrolls — `#view` on a wide screen, the document on
a narrow one — so the scroller is handed to it rather than found. Its listeners hang off an
`AbortController` that the next call aborts, because it is rebuilt on every render. A change of one
line is half a pixel in a long file, so bands have a floor of three: in a dense file two marks merge,
and the ruler reports a neighbourhood rather than a line.

The client is twenty modules and a stylesheet. `location.hash` is the path, which is the whole router.
Markup is built once from a template and filenames pass through `escapeMarkup` on the way in.

`lang/` holds the small helpers several modules share — `downloadUrl`, `escapeMarkup`,
`formatCount`, `formatSize`, `hashFor`, `html`, `parentOf`, `rawUrl` and `within`. One export a
file means one unit of behaviour; a six-line helper is not one, and a folder index is where such
helpers belong rather than in a file each.

A dropped file is written by `PUT /__viewer?path=` to a name beside its place and then moved over
it, so an upload cut off midway neither leaves half a file nor destroys the one it was replacing. A
name already taken answers 409 unless `replace` is given, and the page asks before giving it. Two
things are refused outright: anything inside `.git` or `node_modules`, and anything whose nearest
existing folder lies outside the root once its symlinks are followed — the trees hold symlinks
between projects, so following one is not itself refused. `.git` is not caution for its own sake:
its config can name a program for git to run, and this server runs git in every repository it shows.
Writing answers `PUT` alone because a page elsewhere can `POST` a form here unasked, while a `PUT`
must first pass Vite's CORS check, which runs ahead of our middleware and admits no origin beyond
localhost.

`drop.js` walks a dropped folder through `webkitGetAsEntry`, whose reader hands entries over in
batches until an empty one, and learns which names would clash from `?tree=1` on the folder dropped
into, each folder dropped named `deep` so that it alone is read all the way down. One question then
covers everything worth asking: clashes, a drop of more than 50 files or 100 MB, and what was left
out. A drop with none of those goes straight up. `upload.js` sends one file at a time through
`XMLHttpRequest`, because `fetch` cannot report how much of a body has gone. An empty folder carries
no files, so it does not arrive. A drag begun on the page is never taken for a drop, because Chrome
makes a dragged image carry itself as a file. Whether the proxy caps the size of a request has not
been measured through it; locally a gigabyte goes up in seconds without the server's memory moving,
because the body is streamed to disk.

A dragged entry carries its download address as `DownloadURL`, which Chromium alone turns into the
file where it is dropped, and its path in the workspace as text, which is what other browsers get
and what a terminal wants. That is why the root's meta tag holds the whole path rather than its name.

A phone has no drag, and the only ways off one besides the header's Download link are an image's
long-press and the ⋮ menu of Chrome's player, which is withheld from a recording with no length and
gone with a player that cannot decode its file. The link is there at every width, for the file
being read or the folder as a zip, so a desktop browser that ignores `DownloadURL` has a way too. A
click on it was checked to save the file despite the `sandbox` policy on the download's response.
It is left off the root, whose zip would be everything the viewer can reach.

## Deliberately absent

Search, blame, a diff view, editing in the page, tabs, a production build, virtualised rendering,
tests. Each was considered and left out; add one only when it is asked for.

## Attribution

A commit written with an AI assistant's help carries the trailer the kernel asks for:

```
Assisted-by: LLM
```

The model is deliberately not named. The kernel required `AGENT_NAME:MODEL_VERSION` until July 2026 and
dropped it: naming a model "provides free advertising to proprietary software companies while adding
little or no useful information" (torvalds/linux 816d9992d9ed). Only specialised analysis tools are
worth appending; Vite, ESLint and Prettier are basic development tools and are not listed.

An assistant never adds a `Signed-off-by` line: only a human can certify the DCO.

## Code style

- Prettier decides formatting: `npm run prettier:write`. ESLint decides the rest: `npm run lint`.
  `npm run check` is both.
- Avoid defensive guards that hide implementation errors; only add checks when the condition can
  legitimately occur at runtime.
- When multiple `const` values are tightly coupled, group them into a single declaration using
  commas.
- Prefer `function` over arrow functions when it is semantically a vanilla function; use an arrow
  only when it ends with much shorter one-line code.
- Avoid cryptic shortened variable and function names.
- One export a file.
- Avoid passing a call's result directly as an argument; hoist it to a named `const` first.
- Prefer self-documenting code over comments. A comment is warranted only where its absence would
  likely make a future editor introduce a bug.
- Avoid adding non-needed `.js` extension in imports.
- Prefer `==` over `===`. Use strict comparison only when strictly needed.
- Prefer `for...of` for plain value iteration; avoid `.forEach`.
