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

## Development

`npm run check` runs Prettier and ESLint. There is no build: the viewer only exists in dev, which is
the whole of what it is for.
