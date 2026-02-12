# Atlas Docs Viewer

Atlas Docs Viewer is a lightweight markdown documentation app with a three-pane layout:

- Top menu for top-level doc sections.
- Left navigation tree for folders and files.
- Right "On this page" table of contents for the active document.

## Features

- Folder-aware docs explorer based on files under `docs/`.
- In-page heading navigation with active section tracking.
- Keyboard-friendly search (`Ctrl+K`) with quick open.
- Shareable page URLs using hash routing (`#doc=path/to/file.md`).
- Copy-to-clipboard actions for code blocks and current page URL.
- No frontend framework and no external markdown runtime dependency.

## Project Structure

```text
doc_viewer/
  docs/       # Markdown content
  frontend/   # index.html, app.js, styles.css
  README.md
```

## Run Locally

Prerequisite: Python 3 installed and available on your PATH.

```bash
python server.py --host 127.0.0.1 --port 8080
```

Then open:

```text
http://127.0.0.1:8080
```

## Usage

1. Pick a top-level section from the menu bar to scope docs.
2. Select a file from the left tree to open it.
3. Use the right TOC to jump through headings.
4. Press `Ctrl+K` to search, then use arrow keys + Enter to open a result.
5. Use "Copy page" to share the current URL, or copy buttons on code blocks.

## Add or Organize Docs

1. Add `.md` files under `docs/` (nested folders are supported).
2. Keep file names in kebab-case for clean URLs (example: `rate-limits.md`).
3. Refresh the browser to load new pages.
