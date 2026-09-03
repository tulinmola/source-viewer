# Source Viewer

A read-only browser for the projects sitting beside this one, served by Vite's dev server and
reached through the workspace's own authenticated URL — so the phone in your pocket can read the
code on your desk.

## Running it

```sh
npm install
npm start
```

The server listens on port 5478, and the proxy in front of the workspace publishes that port at an
address of its own, which is where the viewer answers.

That address is the proxy's, and the proxy authenticates it. The viewer adds no login of its own
and does not need one.

## What it shows

Everything under `..` — the directory holding this project and its siblings — minus `node_modules`
and `.git`. Tap a folder to descend, tap a file to read it. The address bar carries the path, so a
file can be bookmarked and the back button walks back up.

Files are watched. Editing a file you are reading redraws it where you left off; adding or removing
one redraws the listing you are looking at. Nothing is polled: the notice travels down the same
socket Vite already keeps open for hot reloading.

A file over a megabyte, or one holding a null byte, is reported rather than rendered.

Where a directory belongs to a git repository, a line under the breadcrumb names the branch, the
head, how far it has drifted from its upstream, and how many files are changed; entries carry their
own status, a folder carrying the count of what has changed beneath it. The projects root belongs to
no repository, so each project there names its own branch instead, which makes that first screen the
one worth opening.

A changed file carries its changes in the gutter: a green bar beside added lines, amber beside
changed ones, a red flag where lines were removed. Tapping any of them shows that hunk as a real
diff. An untracked file has none, because git has nothing to compare it against.

The repository is read afresh on every request, so it follows a file being edited. It cannot follow a
commit: the watcher is blind to `.git` and a commit touches no watched file. Returning to the tab
asks again, which is when it matters from a phone.

A file long enough to scroll gets an overview ruler down the right edge: a band per change in its
place in the whole file, and a slider showing the part you are reading. Press or drag it to travel.

## On a desktop

Past 900px the page becomes two panes: the whole tree of every project on the left, the file on the
right, each scrolling on its own under a header that no longer moves. Folders open and close in the
tree without navigating; only a file changes the address. The phone keeps its drill-down — the tree
is not built at all on a narrow screen.

## Development

`npm run check` runs Prettier and ESLint. There is no build: the viewer only exists in dev, which is
the whole of what it is for.
