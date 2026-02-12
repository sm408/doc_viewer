#!/usr/bin/env python3
"""Local server for Atlas Docs Viewer.

Serves:
- Static frontend files from ./frontend
- GET /api/tree
- GET /api/doc?path=<relative markdown path>
"""

from __future__ import annotations

import argparse
import json
import mimetypes
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from typing import Dict, List, Optional, Tuple
from urllib.parse import parse_qs, unquote, urlparse

MARKDOWN_SUFFIXES = {".md", ".markdown"}


def prettify_segment(value: str) -> str:
    raw = value.replace("_", " ").replace("-", " ").strip()
    if not raw:
        return "Untitled"
    return " ".join(part.capitalize() for part in raw.split())


def iso_utc(mtime: float) -> str:
    return datetime.fromtimestamp(mtime, tz=timezone.utc).isoformat().replace("+00:00", "Z")


def extract_title(markdown: str, fallback_name: str) -> str:
    for line in markdown.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            title = stripped[2:].strip()
            if title:
                return title
    return prettify_segment(Path(fallback_name).stem)


def resolve_safe_path(root: Path, relative_path: str) -> Optional[Path]:
    rel = str(relative_path or "").replace("\\", "/").strip()
    if not rel:
        return None

    normalized = str(PurePosixPath("/" + rel)).lstrip("/")
    if not normalized or normalized.startswith(".."):
        return None

    candidate = (root / normalized).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        return None
    return candidate


def list_markdown_files(docs_dir: Path) -> List[Path]:
    if not docs_dir.exists():
        return []
    files = [
        path
        for path in docs_dir.rglob("*")
        if path.is_file() and path.suffix.lower() in MARKDOWN_SUFFIXES
    ]
    files.sort(key=lambda p: p.as_posix().lower())
    return files


def relative_posix_path(root: Path, path: Path) -> str:
    return path.relative_to(root).as_posix()


def build_file_node(docs_dir: Path, path: Path) -> Dict[str, str]:
    content = path.read_text(encoding="utf-8", errors="replace")
    rel_path = relative_posix_path(docs_dir, path)
    return {
        "type": "file",
        "name": path.name,
        "path": rel_path,
        "title": extract_title(content, path.name),
    }


def build_dir_node(docs_dir: Path, current_dir: Path) -> Optional[Dict[str, object]]:
    children: List[Dict[str, object]] = []

    subdirs = sorted([p for p in current_dir.iterdir() if p.is_dir()], key=lambda p: p.name.lower())
    files = sorted(
        [p for p in current_dir.iterdir() if p.is_file() and p.suffix.lower() in MARKDOWN_SUFFIXES],
        key=lambda p: p.name.lower(),
    )

    for subdir in subdirs:
        node = build_dir_node(docs_dir, subdir)
        if node and node.get("children"):
            children.append(node)

    for file_path in files:
        children.append(build_file_node(docs_dir, file_path))

    if current_dir == docs_dir:
        return {
            "type": "directory",
            "name": docs_dir.name,
            "path": "",
            "children": children,
        }

    return {
        "type": "directory",
        "name": current_dir.name,
        "path": relative_posix_path(docs_dir, current_dir),
        "children": children,
    }


def choose_default_doc_path(paths: List[str]) -> Optional[str]:
    if not paths:
        return None
    preferred = ["overview.md", "getting-started/introduction.md"]
    path_lookup = {path.lower(): path for path in paths}
    for candidate in preferred:
        found = path_lookup.get(candidate.lower())
        if found:
            return found
    return paths[0]


def build_tree_payload(docs_dir: Path) -> Dict[str, object]:
    if not docs_dir.exists():
        tree = {"type": "directory", "name": docs_dir.name, "path": "", "children": []}
        return {"tree": tree, "defaultDocPath": None}

    tree = build_dir_node(docs_dir, docs_dir) or {
        "type": "directory",
        "name": docs_dir.name,
        "path": "",
        "children": [],
    }

    paths: List[str] = []

    def walk(node: Dict[str, object]) -> None:
        if node.get("type") == "file":
            path = node.get("path")
            if isinstance(path, str) and path:
                paths.append(path)
            return
        for child in node.get("children", []):
            if isinstance(child, dict):
                walk(child)

    walk(tree)
    paths.sort(key=lambda p: p.lower())
    return {"tree": tree, "defaultDocPath": choose_default_doc_path(paths)}


class DocsHandler(BaseHTTPRequestHandler):
    server_version = "AtlasDocsServer/1.0"

    @property
    def docs_dir(self) -> Path:
        return self.server.docs_dir  # type: ignore[attr-defined]

    @property
    def frontend_dir(self) -> Path:
        return self.server.frontend_dir  # type: ignore[attr-defined]

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path or "/"

        if path == "/api/tree":
            self.handle_api_tree()
            return

        if path == "/api/doc":
            self.handle_api_doc(parsed.query)
            return

        self.handle_static(path)

    def handle_api_tree(self) -> None:
        payload = build_tree_payload(self.docs_dir)
        self.send_json(200, payload)

    def handle_api_doc(self, query: str) -> None:
        params = parse_qs(query or "")
        raw_path = params.get("path", [""])[0]
        safe_path = resolve_safe_path(self.docs_dir, raw_path)
        if not safe_path:
            self.send_json(400, {"error": "Invalid document path."})
            return
        if not safe_path.exists() or not safe_path.is_file() or safe_path.suffix.lower() not in MARKDOWN_SUFFIXES:
            self.send_json(404, {"error": "Document not found."})
            return

        content = safe_path.read_text(encoding="utf-8", errors="replace")
        rel_path = relative_posix_path(self.docs_dir, safe_path)
        payload = {
            "path": rel_path,
            "title": extract_title(content, safe_path.name),
            "content": content,
            "updatedAt": iso_utc(safe_path.stat().st_mtime),
        }
        self.send_json(200, payload)

    def handle_static(self, raw_path: str) -> None:
        target = unquote(raw_path or "/")
        if target == "/":
            target = "/index.html"

        safe_path = resolve_safe_path(self.frontend_dir, target)
        if not safe_path or not safe_path.exists() or not safe_path.is_file():
            self.send_json(404, {"error": "Not found."})
            return

        content_type = mimetypes.guess_type(str(safe_path))[0] or "application/octet-stream"
        body = safe_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, status: int, payload: Dict[str, object]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt: str, *args: object) -> None:
        # Keep logs concise while preserving request visibility.
        print(f"[{self.log_date_time_string()}] {self.address_string()} {fmt % args}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run Atlas Docs Viewer local server.")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface to bind.")
    parser.add_argument("--port", type=int, default=8080, help="Port to listen on.")
    parser.add_argument("--docs", default="docs", help="Docs directory path.")
    parser.add_argument("--frontend", default="frontend", help="Frontend directory path.")
    return parser.parse_args()


def resolve_root_path(base_dir: Path, value: str) -> Path:
    path = Path(value)
    if not path.is_absolute():
        path = base_dir / path
    return path.resolve()


def main() -> None:
    args = parse_args()
    base_dir = Path(__file__).resolve().parent
    docs_dir = resolve_root_path(base_dir, args.docs)
    frontend_dir = resolve_root_path(base_dir, args.frontend)

    if not frontend_dir.exists():
        raise SystemExit(f"Frontend directory not found: {frontend_dir}")

    server = ThreadingHTTPServer((args.host, args.port), DocsHandler)
    server.docs_dir = docs_dir  # type: ignore[attr-defined]
    server.frontend_dir = frontend_dir  # type: ignore[attr-defined]

    print(f"Atlas Docs Viewer server running at http://{args.host}:{args.port}")
    print(f"Docs directory: {docs_dir}")
    print(f"Frontend directory: {frontend_dir}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        print("Server stopped.")


if __name__ == "__main__":
    main()
