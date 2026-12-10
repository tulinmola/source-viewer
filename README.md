# Source Viewer

A browser for the projects sitting beside this one, served by Vite's dev server and reached
through the workspace's own authenticated URL — so the phone in your pocket can read the code on
your desk. Files can be dropped into it and dragged out of it, which makes it a plain file carrier
as well.

## What it serves, and to whom

Every readable file in every directory beside this one, over plain HTTP, with no login of its own.
It is written for a workspace whose ports already sit behind an authenticating proxy, and it borrows
that proxy's authentication entirely. It writes as well as reads: whoever reaches the port can add
files to the tree and replace them.

`npm start` binds to localhost and nothing should be added to it. Vite's `--host` binds every
interface, which on a shared network hands your source tree to everyone on it. The proxy does not
need it: it reaches the port from inside the workspace, against a server listening on localhost
alone. Expose the port by any other means and you have published the directory above this one.

## Running it

Clone it beside the projects you mean to read, because `..` is what it shows:

```
~/projects/
  a-project/
  another-project/
  source-viewer/     <- here
```

```sh
npm install
npm start
```

It listens on port 5478 and reads the directory above it. `VIEWER_PORT` and `VIEWER_ROOT` change
either, which is also how a second viewer runs beside the first over another tree:

```sh
VIEWER_ROOT=~/elsewhere VIEWER_PORT=5479 npm start
```

Each names its root in the breadcrumb and the tab, so two open side by side can be told apart.

A proxy that gives each port a host name of its own finds Vite refusing those names, because Vite
answers only hosts it has been told about. The names belong to the workspace rather than to this
project, so they are allowed from the environment — once, for every Vite server on the workspace
and on any port:

```sh
export __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.<your-proxy-domain>
```

The leading dot admits the host of every port under that domain. Do not reach for
`server.allowedHosts: true` instead: it lets any website reach the server through DNS rebinding,
and this server hands out your source.

## What it shows

Everything under `..` — the directory holding this project and its siblings — minus `node_modules`
and `.git`. Tap a folder to descend, tap a file to read it. The address bar carries the path, so a
file can be bookmarked and the back button walks back up.

Files are watched. Editing a file you are reading redraws it where you left off; adding or removing
one redraws the listing you are looking at. Nothing is polled: the notice travels down the same
socket Vite already keeps open for hot reloading.

A markdown file opens as a document — tables laid out, the images beside it drawn, links into the
tree still working — and a button in the header turns it back into source, where its change marks
are. That choice holds as you move from file to file.

A file holding a null byte is dumped as hex and characters, the first 64 KB of it. A PDF is shown
where it stands, and a large one waits for a tap before it begins arriving. An image is shown rather
than refused: PNG, JPEG, GIF, WebP, AVIF, BMP, ICO and SVG. One only a few pixels across is enlarged
by a whole number, so pixel art keeps its pixels square, and an SVG is drawn above its own source,
which keeps its diff marks. Anything else over a megabyte is reported rather than rendered.

Where a directory belongs to a git repository, a line under the breadcrumb names the branch, the
head, how far it has drifted from its upstream, and how many files are changed; entries carry their
own status, a folder carrying the count of what has changed beneath it. The projects root belongs to
no repository, so each project there names its own branch instead, which makes that first screen the
one worth opening.

A changed file carries its changes in the gutter: a green bar beside added lines, amber beside
changed ones, a red flag where lines were removed. Tapping any of them shows that hunk as a real
diff. An untracked file has none, because git has nothing to compare it against.

The repository follows a file being edited, and a commit, a checkout or a push as well, because each
repository's git folder is watched along with its files. Returning to the tab asks again, which
catches up a phone that slept through the news.

A file long enough to scroll gets an overview ruler down the right edge: a band per change in its
place in the whole file, and a slider showing the part you are reading. Press or drag it to travel.

## On a desktop

Past 900px the page becomes two panes: the tree of every project on the left, each folder read as
you open it, the file on the right, each scrolling on its own under a header that no longer moves.
Folders open and close in the tree without navigating; only a file changes the address. The phone
keeps its drill-down — the tree is not built at all on a narrow screen.

## Moving files in and out

Drop files or whole folders on the page to upload them. They go into the folder under the pointer,
which lights up, or else the folder you are in; a banner names the destination before you let go.
Nothing is asked when every file is new, so a single file goes straight up. A name that already
exists, more than 50 files or 100 MB in one drop, or anything left out is asked about first, with
the choice to replace what is there, skip it, or cancel. Nothing is ever written inside `.git` or
`node_modules`, nor anywhere a symlink would carry it outside the tree. An empty folder does not
arrive, since it carries no files.

Drag a file or a folder out of the tree to take it with you. In Chrome and Edge it lands as the file
itself, a folder as a zip without its `.git` or `node_modules`, made by the workspace's own `zip`,
which must be installed. Every other browser drops its path in the workspace instead, which is what
a terminal there wants.

A phone has no drag, so the header carries a Download link for whatever is open: the file itself,
or a folder as the same zip. It is there in every browser and at every width, and left off the
root, whose zip would be everything the viewer can reach. A file's download cut off midway can be
resumed where it stopped, unless the file has changed meanwhile, in which case it starts over; a
zip, made as it streams, always starts over.

## Development

`npm run check` runs Prettier and ESLint. There is no build: the viewer only exists in dev, which is
the whole of what it is for.
