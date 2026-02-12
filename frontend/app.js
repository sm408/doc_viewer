(function () {
  "use strict";

  const state = {
    tree: null,
    flatDocs: [],
    topSections: [],
    currentScope: "all",
    currentPath: null,
    docCache: new Map(),
    ignoreHashChange: false,
    searchMatches: [],
    searchFocusIndex: -1,
    scrollTicking: false,
    requestId: 0,
  };

  const elements = {
    topMenu: document.getElementById("topMenu"),
    treeView: document.getElementById("treeView"),
    docMeta: document.getElementById("docMeta"),
    docContent: document.getElementById("docContent"),
    toc: document.getElementById("toc"),
    scopeBadge: document.getElementById("scopeBadge"),
    navToggle: document.getElementById("navToggle"),
    mobileBackdrop: document.getElementById("mobileBackdrop"),
    searchInput: document.getElementById("searchInput"),
    searchResults: document.getElementById("searchResults"),
    scrollProgress: document.getElementById("scrollProgress"),
  };

  const dateFormatter = new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });

  const COPY_ICON_SVG =
    '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M14.25 5.25H7.25C6.14543 5.25 5.25 6.14543 5.25 7.25V14.25C5.25 15.3546 6.14543 16.25 7.25 16.25H14.25C15.3546 16.25 16.25 15.3546 16.25 14.25V7.25C16.25 6.14543 15.3546 5.25 14.25 5.25Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>' +
    '<path d="M2.80103 11.998L1.77203 5.07397C1.61003 3.98097 2.36403 2.96397 3.45603 2.80197L10.38 1.77297C11.313 1.63397 12.19 2.16297 12.528 3.00097" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>' +
    "</svg>";
  const CHECK_ICON_SVG =
    '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M3.75 9.25L7 12.5L14.25 5.25" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"></path>' +
    "</svg>";

  function setCopyIcon(button, iconSvg) {
    if (!button) {
      return;
    }
    const holder = button.querySelector(".copy-btn-icon");
    if (!holder) {
      return;
    }
    holder.innerHTML = iconSvg;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replaceAll("\n", " ");
  }

  function prettifySegment(value) {
    return value
      .replace(/\.(md|markdown)$/i, "")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\b\w/g, function (match) {
        return match.toUpperCase();
      });
  }

  function normalizePath(inputPath) {
    const parts = String(inputPath || "").replaceAll("\\", "/").split("/");
    const stack = [];
    for (const part of parts) {
      if (!part || part === ".") {
        continue;
      }
      if (part === "..") {
        stack.pop();
      } else {
        stack.push(part);
      }
    }
    return stack.join("/");
  }

  function topKeyFromPath(path) {
    if (!path) {
      return "__root__";
    }
    if (!path.includes("/")) {
      return "__root__";
    }
    return path.split("/")[0];
  }

  function buildFlatDocs(tree) {
    const docs = [];

    function walk(node, topKey, crumbs) {
      if (!node) {
        return;
      }

      if (node.type === "file") {
        const title = node.title || prettifySegment(node.name || node.path || "Untitled");
        docs.push({
          path: node.path,
          title: title,
          topKey: topKey,
          breadcrumb: crumbs.concat([title]).join(" / "),
        });
        return;
      }

      if (node.type !== "directory") {
        return;
      }

      if (node.path === "") {
        for (const child of node.children || []) {
          if (child.type === "file") {
            walk(child, "__root__", ["General"]);
          } else {
            const childTopKey = child.path ? child.path.split("/")[0] : child.name;
            walk(child, childTopKey, []);
          }
        }
        return;
      }

      const nextCrumbs = crumbs.concat([prettifySegment(node.name || node.path)]);
      for (const child of node.children || []) {
        walk(child, topKey, nextCrumbs);
      }
    }

    walk(tree, "all", []);
    docs.sort(function (left, right) {
      return left.path.localeCompare(right.path);
    });
    return docs;
  }

  function buildTopSections(tree) {
    const sections = [{ key: "all", label: "All Docs" }];
    const children = (tree && tree.children) || [];
    const hasRootDocs = children.some(function (node) {
      return node.type === "file";
    });

    if (hasRootDocs) {
      sections.push({ key: "__root__", label: "General" });
    }

    for (const node of children) {
      if (node.type !== "directory") {
        continue;
      }
      const key = node.path ? node.path.split("/")[0] : node.name;
      sections.push({ key: key, label: prettifySegment(node.name || key) });
    }

    return sections;
  }

  function docIsInScope(path, scope) {
    const doc = state.flatDocs.find(function (item) {
      return item.path === path;
    });
    if (!doc) {
      return false;
    }

    if (scope === "all") {
      return true;
    }
    if (scope === "__root__") {
      return doc.topKey === "__root__";
    }
    return doc.topKey === scope;
  }

  function firstDocInScope(scope) {
    for (const doc of state.flatDocs) {
      if (scope === "all") {
        return doc.path;
      }
      if (scope === "__root__" && doc.topKey === "__root__") {
        return doc.path;
      }
      if (scope !== "__root__" && scope !== "all" && doc.topKey === scope) {
        return doc.path;
      }
    }
    return null;
  }

  function hasPathInTree(path) {
    return state.flatDocs.some(function (doc) {
      return doc.path === path;
    });
  }

  function parseHashPath() {
    if (!window.location.hash) {
      return null;
    }

    const hash = window.location.hash;
    if (hash.startsWith("#doc=")) {
      return normalizePath(decodeURIComponent(hash.slice(5)));
    }
    if (hash.startsWith("#/")) {
      return normalizePath(decodeURIComponent(hash.slice(2)));
    }
    return null;
  }

  function writeHash(path) {
    const nextHash = "#doc=" + encodeURIComponent(path);
    if (window.location.hash === nextHash) {
      return;
    }
    state.ignoreHashChange = true;
    window.location.hash = nextHash;
  }

  function closeMobileNav() {
    document.body.classList.remove("nav-open");
  }

  function openMobileNav() {
    document.body.classList.add("nav-open");
  }

  function updateScopeBadge() {
    if (!elements.scopeBadge) {
      return;
    }
    const section = state.topSections.find(function (item) {
      return item.key === state.currentScope;
    });
    elements.scopeBadge.textContent = section ? section.label : "All docs";
  }

  function renderTopMenu() {
    const fragment = document.createDocumentFragment();

    for (const section of state.topSections) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = section.label;
      button.className = section.key === state.currentScope ? "active" : "";
      button.addEventListener("click", function () {
        setScope(section.key, true);
      });
      fragment.appendChild(button);
    }

    elements.topMenu.replaceChildren(fragment);
    updateScopeBadge();
  }

  function nodeContainsPath(node, targetPath) {
    if (!node) {
      return false;
    }
    if (node.type === "file") {
      return node.path === targetPath;
    }
    for (const child of node.children || []) {
      if (nodeContainsPath(child, targetPath)) {
        return true;
      }
    }
    return false;
  }

  function renderTree() {
    if (!state.tree) {
      return;
    }

    const rootChildren = state.tree.children || [];
    let scopedNodes = [];

    if (state.currentScope === "all") {
      scopedNodes = rootChildren;
    } else if (state.currentScope === "__root__") {
      scopedNodes = rootChildren.filter(function (node) {
        return node.type === "file";
      });
    } else {
      const topNode = rootChildren.find(function (node) {
        return node.type === "directory" && (node.path ? node.path.split("/")[0] : node.name) === state.currentScope;
      });
      if (topNode) {
        scopedNodes = [topNode];
      }
    }

    if (!scopedNodes.length) {
      const empty = document.createElement("p");
      empty.className = "toc-empty";
      empty.textContent = "No docs in this section.";
      elements.treeView.replaceChildren(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const node of scopedNodes) {
      fragment.appendChild(createTreeNode(node, 0));
    }
    elements.treeView.replaceChildren(fragment);
  }

  function createTreeNode(node, depth) {
    if (node.type === "file") {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tree-file" + (node.path === state.currentPath ? " active" : "");
      button.textContent = node.title || prettifySegment(node.name || node.path || "Untitled");
      button.dataset.path = node.path;
      button.addEventListener("click", function () {
        openDoc(node.path, true);
      });
      return button;
    }

    const details = document.createElement("details");
    details.className = "tree-dir";
    details.open = nodeContainsPath(node, state.currentPath) || depth < 1 || state.currentScope !== "all";

    const summary = document.createElement("summary");
    summary.textContent = prettifySegment(node.name || node.path || "Folder");
    details.appendChild(summary);

    const content = document.createElement("div");
    content.className = "tree-dir-content";
    for (const child of node.children || []) {
      content.appendChild(createTreeNode(child, depth + 1));
    }
    details.appendChild(content);

    return details;
  }

  function setScope(scope, ensureDoc) {
    state.currentScope = scope;
    renderTopMenu();
    renderTree();

    if (!ensureDoc) {
      return;
    }

    if (!state.currentPath || !docIsInScope(state.currentPath, scope)) {
      const next = firstDocInScope(scope);
      if (next) {
        openDoc(next, true);
      }
    }
  }

  async function fetchJson(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      let message = "Request failed.";
      try {
        const payload = await response.json();
        if (payload && payload.error) {
          message = payload.error;
        }
      } catch (_error) {
        message = response.status + " " + response.statusText;
      }
      throw new Error(message);
    }
    return response.json();
  }

  function sanitizeUrl(href) {
    const value = String(href || "").trim().replace(/^<|>$/g, "");
    if (!value) {
      return "";
    }
    if (/^(javascript|data):/i.test(value)) {
      return "";
    }
    return value;
  }

  function stripMarkdown(value) {
    return String(value || "")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, "$1")
      .replace(/~~([^~]+)~~/g, "$1")
      .trim();
  }

  function slugify(input) {
    const base = stripMarkdown(input)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return base || "section";
  }

  function renderInline(value) {
    const codeChunks = [];
    let text = String(value || "").replace(/`([^`]+)`/g, function (_match, code) {
      const token = "%%CODE_" + codeChunks.length + "%%";
      codeChunks.push("<code>" + escapeHtml(code) + "</code>");
      return token;
    });

    text = escapeHtml(text);
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, function (_match, label, href) {
      const safeHref = sanitizeUrl(href);
      if (!safeHref) {
        return label;
      }
      const external = /^https?:\/\//i.test(safeHref);
      const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : "";
      return '<a href="' + escapeAttr(safeHref) + '"' + attrs + ">" + label + "</a>";
    });

    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    text = text.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    codeChunks.forEach(function (chunk, index) {
      text = text.replace("%%CODE_" + index + "%%", chunk);
    });
    return text;
  }

  function isTableSeparator(line) {
    return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
  }

  function splitTableRow(line) {
    return line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map(function (cell) {
        return cell.trim();
      });
  }

  function renderTable(headers, rows) {
    const columnCount = headers.length;
    const headHtml = headers
      .map(function (cell) {
        return "<th>" + renderInline(cell) + "</th>";
      })
      .join("");

    const rowHtml = rows
      .map(function (row) {
        const padded = row.slice(0, columnCount);
        while (padded.length < columnCount) {
          padded.push("");
        }
        return (
          "<tr>" +
          padded
            .map(function (cell) {
              return "<td>" + renderInline(cell) + "</td>";
            })
            .join("") +
          "</tr>"
        );
      })
      .join("");

    return "<table><thead><tr>" + headHtml + "</tr></thead><tbody>" + rowHtml + "</tbody></table>";
  }

  function renderMarkdown(markdown) {
    const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
    const html = [];
    const toc = [];
    const slugCounts = new Map();

    let paragraphLines = [];
    let listType = null;
    let listItems = [];
    let quoteLines = [];
    let inCode = false;
    let codeLang = "";
    let codeLines = [];

    function flushParagraph() {
      if (!paragraphLines.length) {
        return;
      }
      html.push("<p>" + renderInline(paragraphLines.join(" ")) + "</p>");
      paragraphLines = [];
    }

    function flushList() {
      if (!listItems.length || !listType) {
        return;
      }
      const items = listItems
        .map(function (item) {
          return "<li>" + renderInline(item) + "</li>";
        })
        .join("");
      html.push("<" + listType + ">" + items + "</" + listType + ">");
      listType = null;
      listItems = [];
    }

    function flushQuote() {
      if (!quoteLines.length) {
        return;
      }
      html.push("<blockquote><p>" + renderInline(quoteLines.join(" <br /> ")) + "</p></blockquote>");
      quoteLines = [];
    }

    function flushCode() {
      const languageClass = codeLang ? ' class="lang-' + escapeAttr(codeLang) + '"' : "";
      const languageAttr = codeLang ? ' data-lang="' + escapeAttr(codeLang) + '"' : "";
      html.push("<pre" + languageAttr + "><code" + languageClass + ">" + escapeHtml(codeLines.join("\n")) + "</code></pre>");
      codeLang = "";
      codeLines = [];
    }

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];

      if (inCode) {
        if (/^```/.test(line.trim())) {
          flushCode();
          inCode = false;
        } else {
          codeLines.push(line);
        }
        continue;
      }

      const codeStart = line.match(/^```([\w-]*)\s*$/);
      if (codeStart) {
        flushParagraph();
        flushList();
        flushQuote();
        inCode = true;
        codeLang = codeStart[1] || "";
        codeLines = [];
        continue;
      }

      if (!line.trim()) {
        flushParagraph();
        flushList();
        flushQuote();
        continue;
      }

      if (line.includes("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
        flushParagraph();
        flushList();
        flushQuote();

        const headers = splitTableRow(line);
        const rows = [];
        index += 2;
        while (index < lines.length && lines[index].trim() && lines[index].includes("|")) {
          rows.push(splitTableRow(lines[index]));
          index += 1;
        }
        index -= 1;
        html.push(renderTable(headers, rows));
        continue;
      }

      const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
      if (headingMatch) {
        flushParagraph();
        flushList();
        flushQuote();

        const level = headingMatch[1].length;
        const rawText = headingMatch[2].trim();
        const plainText = stripMarkdown(rawText);
        const baseSlug = slugify(plainText);
        const seen = slugCounts.get(baseSlug) || 0;
        slugCounts.set(baseSlug, seen + 1);
        const slug = seen ? baseSlug + "-" + seen : baseSlug;

        html.push("<h" + level + ' id="' + escapeAttr(slug) + '">' + renderInline(rawText) + "</h" + level + ">");
        if (level >= 2 && level <= 4) {
          toc.push({ id: slug, level: level, text: plainText });
        }
        continue;
      }

      if (/^(---+|\*\*\*+|___+)\s*$/.test(line.trim())) {
        flushParagraph();
        flushList();
        flushQuote();
        html.push("<hr />");
        continue;
      }

      const quoteMatch = line.match(/^\s*>\s?(.*)$/);
      if (quoteMatch) {
        flushParagraph();
        flushList();
        quoteLines.push(quoteMatch[1]);
        continue;
      }
      flushQuote();

      const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
      if (unordered) {
        flushParagraph();
        if (listType !== "ul") {
          flushList();
          listType = "ul";
        }
        listItems.push(unordered[1]);
        continue;
      }

      const ordered = line.match(/^\s*\d+\.\s+(.+)$/);
      if (ordered) {
        flushParagraph();
        if (listType !== "ol") {
          flushList();
          listType = "ol";
        }
        listItems.push(ordered[1]);
        continue;
      }

      paragraphLines.push(line.trim());
    }

    flushParagraph();
    flushList();
    flushQuote();
    if (inCode) {
      flushCode();
    }

    return { html: html.join("\n"), toc: toc };
  }

  function normalizeLangLabel(rawLang) {
    const lang = String(rawLang || "").trim();
    if (!lang) {
      return "text";
    }
    return lang.slice(0, 22);
  }

  function resolveHighlightLanguage(rawLang) {
    const lang = String(rawLang || "")
      .trim()
      .toLowerCase();

    if (!lang || lang === "text" || lang === "plain" || lang === "plaintext") {
      return "text";
    }
    if (["js", "javascript", "jsx", "ts", "typescript", "tsx", "node"].includes(lang)) {
      return "javascript";
    }
    if (["py", "python"].includes(lang)) {
      return "python";
    }
    if (["json", "jsonc"].includes(lang)) {
      return "json";
    }
    if (["sh", "bash", "zsh", "shell", "powershell", "ps1", "pwsh"].includes(lang)) {
      return "bash";
    }
    if (["sql", "postgres", "postgresql", "mysql", "sqlite"].includes(lang)) {
      return "sql";
    }
    if (["http", "https", "rest", "curl"].includes(lang)) {
      return "http";
    }
    return "text";
  }

  function spanToken(className, value) {
    return '<span class="' + className + '">' + escapeHtml(value) + "</span>";
  }

  function renderHighlightedByRegex(source, regex, classPicker) {
    regex.lastIndex = 0;
    let output = "";
    let cursor = 0;

    while (true) {
      const match = regex.exec(source);
      if (!match) {
        break;
      }

      const token = match[0] || "";
      const start = match.index || 0;
      output += escapeHtml(source.slice(cursor, start));
      const className = classPicker(match);
      output += className ? spanToken(className, token) : escapeHtml(token);
      cursor = start + token.length;

      if (!token.length) {
        regex.lastIndex += 1;
        cursor = regex.lastIndex;
      }
    }

    output += escapeHtml(source.slice(cursor));
    return output;
  }

  function highlightHttpSource(source) {
    const lines = source.split("\n");
    return lines
      .map(function (line) {
        const requestMatch = line.match(/^([A-Z]+)(\s+)(\S+)(\s+)(HTTP\/\d(?:\.\d)?)$/);
        if (requestMatch) {
          return (
            spanToken("tok-keyword", requestMatch[1]) +
            escapeHtml(requestMatch[2]) +
            spanToken("tok-string", requestMatch[3]) +
            escapeHtml(requestMatch[4]) +
            spanToken("tok-constant", requestMatch[5])
          );
        }

        const statusMatch = line.match(/^(HTTP\/\d(?:\.\d)?)(\s+)(\d{3})(.*)$/);
        if (statusMatch) {
          return (
            spanToken("tok-constant", statusMatch[1]) +
            escapeHtml(statusMatch[2]) +
            spanToken("tok-number", statusMatch[3]) +
            escapeHtml(statusMatch[4])
          );
        }

        const headerMatch = line.match(/^([A-Za-z-]+)(:\s*)(.*)$/);
        if (headerMatch) {
          return (
            spanToken("tok-key", headerMatch[1]) +
            escapeHtml(headerMatch[2]) +
            spanToken("tok-string", headerMatch[3])
          );
        }

        return escapeHtml(line);
      })
      .join("\n");
  }

  function highlightCodeSource(source, language) {
    if (!source) {
      return "";
    }
    if (source.length > 80000) {
      return escapeHtml(source);
    }

    const lang = resolveHighlightLanguage(language);

    if (lang === "json") {
      const jsonRegex =
        /(?<comment>\/\/.*$|\/\*[\s\S]*?\*\/)|(?<key>"(?:\\.|[^"\\])*"(?=\s*:))|(?<string>"(?:\\.|[^"\\])*")|(?<number>-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|(?<keyword>\b(?:true|false|null)\b)/gim;
      return renderHighlightedByRegex(source, jsonRegex, function (match) {
        const groups = match.groups || {};
        if (groups.comment) return "tok-comment";
        if (groups.key) return "tok-key";
        if (groups.string) return "tok-string";
        if (groups.number) return "tok-number";
        if (groups.keyword) return "tok-keyword";
        return "";
      });
    }

    if (lang === "python") {
      const pythonRegex =
        /(?<comment>#.*$)|(?<string>'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(?<decorator>@[A-Za-z_][A-Za-z0-9_]*)|(?<keyword>\b(?:and|as|assert|break|class|continue|def|del|elif|else|except|finally|for|from|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b)|(?<constant>\b(?:True|False|None|self)\b)|(?<number>\b\d+(?:\.\d+)?\b)/gm;
      return renderHighlightedByRegex(source, pythonRegex, function (match) {
        const groups = match.groups || {};
        if (groups.comment) return "tok-comment";
        if (groups.string) return "tok-string";
        if (groups.decorator) return "tok-decorator";
        if (groups.keyword) return "tok-keyword";
        if (groups.constant) return "tok-constant";
        if (groups.number) return "tok-number";
        return "";
      });
    }

    if (lang === "javascript") {
      const jsRegex =
        /(?<comment>\/\/.*$|\/\*[\s\S]*?\*\/)|(?<string>`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(?<keyword>\b(?:const|let|var|function|return|if|else|for|while|switch|case|break|continue|new|try|catch|finally|throw|class|extends|import|from|export|default|async|await)\b)|(?<constant>\b(?:true|false|null|undefined|NaN|Infinity)\b)|(?<number>\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)/gim;
      return renderHighlightedByRegex(source, jsRegex, function (match) {
        const groups = match.groups || {};
        if (groups.comment) return "tok-comment";
        if (groups.string) return "tok-string";
        if (groups.keyword) return "tok-keyword";
        if (groups.constant) return "tok-constant";
        if (groups.number) return "tok-number";
        return "";
      });
    }

    if (lang === "bash") {
      const bashRegex =
        /(?<comment>#.*$)|(?<string>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(?<variable>\$\{?[A-Za-z_][A-Za-z0-9_]*\}?|\$\d+)|(?<keyword>\b(?:if|then|fi|for|in|do|done|case|esac|while|until|function|local|export|return)\b)|(?<number>\b\d+\b)/gm;
      return renderHighlightedByRegex(source, bashRegex, function (match) {
        const groups = match.groups || {};
        if (groups.comment) return "tok-comment";
        if (groups.string) return "tok-string";
        if (groups.variable) return "tok-variable";
        if (groups.keyword) return "tok-keyword";
        if (groups.number) return "tok-number";
        return "";
      });
    }

    if (lang === "sql") {
      const sqlRegex =
        /(?<comment>--.*$|\/\*[\s\S]*?\*\/)|(?<string>'(?:''|[^'])*')|(?<keyword>\b(?:select|from|where|group|by|order|having|limit|offset|join|left|right|inner|outer|on|as|and|or|not|null|insert|into|values|update|set|delete|create|table|alter|drop|case|when|then|else|end|distinct)\b)|(?<number>\b\d+(?:\.\d+)?\b)/gim;
      return renderHighlightedByRegex(source, sqlRegex, function (match) {
        const groups = match.groups || {};
        if (groups.comment) return "tok-comment";
        if (groups.string) return "tok-string";
        if (groups.keyword) return "tok-keyword";
        if (groups.number) return "tok-number";
        return "";
      });
    }

    if (lang === "http") {
      return highlightHttpSource(source);
    }

    return escapeHtml(source);
  }

  function applySyntaxHighlight(codeElement, language) {
    if (!codeElement) {
      return;
    }
    const source = codeElement.textContent || "";
    codeElement.innerHTML = highlightCodeSource(source, language);
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "readonly");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();

    let success = false;
    try {
      success = document.execCommand("copy");
    } catch (_error) {
      success = false;
    } finally {
      document.body.removeChild(textarea);
    }
    return success;
  }

  function decorateCodeBlocks() {
    const blocks = Array.from(elements.docContent.querySelectorAll("pre"));
    blocks.forEach(function (preElement) {
      if (preElement.parentElement && preElement.parentElement.classList.contains("code-shell")) {
        return;
      }

      const codeElement = preElement.querySelector("code");
      if (!codeElement) {
        return;
      }

      const langFromData = normalizeLangLabel(preElement.getAttribute("data-lang"));
      const classLang = Array.from(codeElement.classList).find(function (className) {
        return className.startsWith("lang-");
      });
      const language = classLang ? normalizeLangLabel(classLang.slice(5)) : langFromData;
      applySyntaxHighlight(codeElement, language);

      const shell = document.createElement("div");
      shell.className = "code-shell";

      const toolbar = document.createElement("div");
      toolbar.className = "code-toolbar";

      const langLabel = document.createElement("span");
      langLabel.className = "code-lang";
      langLabel.textContent = language;

      const copyButton = document.createElement("button");
      copyButton.type = "button";
      copyButton.className = "code-copy-btn";
      copyButton.innerHTML = '<span class="copy-btn-icon" aria-hidden="true">' + COPY_ICON_SVG + "</span>";
      copyButton.setAttribute("aria-label", "Copy code");
      copyButton.title = "Copy code";

      copyButton.addEventListener("click", async function () {
        const text = codeElement.textContent || "";
        let copied = false;
        try {
          copied = await copyTextToClipboard(text);
        } catch (_error) {
          copied = false;
        }

        if (!copied) {
          copyButton.title = "Copy failed";
          setCopyIcon(copyButton, COPY_ICON_SVG);
          copyButton.classList.remove("copied");
          copyButton.classList.add("failed");
          window.setTimeout(function () {
            copyButton.title = "Copy code";
            copyButton.classList.remove("failed");
          }, 1100);
          return;
        }

        copyButton.title = "Copied";
        setCopyIcon(copyButton, CHECK_ICON_SVG);
        copyButton.classList.add("copied");
        copyButton.classList.remove("failed");
        window.setTimeout(function () {
          copyButton.title = "Copy code";
          setCopyIcon(copyButton, COPY_ICON_SVG);
          copyButton.classList.remove("copied");
        }, 1100);
      });

      toolbar.appendChild(langLabel);
      toolbar.appendChild(copyButton);

      const parent = preElement.parentNode;
      if (!parent) {
        return;
      }

      parent.insertBefore(shell, preElement);
      shell.appendChild(toolbar);
      shell.appendChild(preElement);
    });
  }

  function applyDocEntryAnimation() {
    const children = Array.from(elements.docContent.children);
    children.forEach(function (child, index) {
      child.style.setProperty("--stagger", String(index));
    });
    elements.docContent.classList.add("is-ready");
  }

  function updateScrollProgress() {
    if (!elements.scrollProgress) {
      return;
    }

    const pageHeight = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
    const viewportHeight = window.innerHeight;
    const maxScrollable = pageHeight - viewportHeight;
    const canScroll = maxScrollable > 2;

    if (!canScroll) {
      elements.scrollProgress.style.display = "none";
      elements.scrollProgress.style.transform = "scaleX(0)";
      elements.scrollProgress.style.opacity = "0";
      return;
    }

    elements.scrollProgress.style.display = "block";
    const ratio = maxScrollable > 0 ? Math.min(Math.max(window.scrollY / maxScrollable, 0), 1) : 0;
    elements.scrollProgress.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
    elements.scrollProgress.style.opacity = "1";
  }

  function currentDocHeadingElements() {
    return Array.from(elements.docContent.querySelectorAll("h2[id], h3[id], h4[id]"));
  }

  function updateActiveToc() {
    const headings = currentDocHeadingElements();
    const tocButtons = Array.from(elements.toc.querySelectorAll("button[data-id]"));

    if (!headings.length || !tocButtons.length) {
      return;
    }

    let activeId = headings[0].id;
    const threshold = 140;
    const nearPageBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;

    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= threshold) {
        activeId = heading.id;
      } else {
        break;
      }
    }

    if (nearPageBottom) {
      activeId = headings[headings.length - 1].id;
    }

    for (const button of tocButtons) {
      button.classList.toggle("active", button.dataset.id === activeId);
    }
  }

  function renderToc(entries) {
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "toc-empty";
      empty.textContent = "No section headings.";
      elements.toc.replaceChildren(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const item of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.text;
      button.dataset.id = item.id;
      button.style.paddingLeft = String(0.4 + (item.level - 2) * 0.8) + "rem";
      button.addEventListener("click", function () {
        const heading = document.getElementById(item.id);
        if (heading) {
          heading.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      fragment.appendChild(button);
    }
    elements.toc.replaceChildren(fragment);
    updateActiveToc();
  }

  function resolveMarkdownHref(basePath, href) {
    const value = String(href || "").trim();
    if (!value || value.startsWith("#")) {
      return null;
    }
    if (/^[a-z]+:/i.test(value) || value.startsWith("//")) {
      return null;
    }

    const pathOnly = value.split("#")[0].split("?")[0];
    let merged = "";
    if (pathOnly.startsWith("/")) {
      merged = pathOnly.slice(1);
    } else {
      const baseDir = basePath && basePath.includes("/") ? basePath.slice(0, basePath.lastIndexOf("/") + 1) : "";
      merged = baseDir + pathOnly;
    }

    const normalized = normalizePath(merged);
    if (!/\.(md|markdown)$/i.test(normalized)) {
      return null;
    }
    return normalized;
  }

  function setMetaFromDoc(docData) {
    const topKey = topKeyFromPath(docData.path);
    const section = state.topSections.find(function (item) {
      return item.key === topKey;
    });
    const sectionLabel = section ? section.label : "Document";
    const updated = docData.updatedAt ? dateFormatter.format(new Date(docData.updatedAt)) : "";

    elements.docMeta.innerHTML =
      '<div class="doc-meta-top">' +
      '<div class="eyebrow">' +
      escapeHtml(sectionLabel) +
      "</div>" +
      '<button type="button" class="copy-page-btn" data-copy-page>' +
      '<span class="copy-btn-icon" aria-hidden="true">' +
      COPY_ICON_SVG +
      '</span><span class="copy-btn-label">Copy page</span></button>' +
      "</div>" +
      "<h1>" +
      escapeHtml(docData.title || "Untitled") +
      "</h1>" +
      '<div class="stamp">Updated ' +
      escapeHtml(updated) +
      "</div>";
  }

  function highlightActiveTreeFile() {
    const buttons = elements.treeView.querySelectorAll(".tree-file");
    buttons.forEach(function (button) {
      button.classList.toggle("active", button.dataset.path === state.currentPath);
    });
  }

  async function openDoc(path, writeToHash) {
    const normalizedPath = normalizePath(path);
    if (!normalizedPath || !hasPathInTree(normalizedPath)) {
      return;
    }

    state.currentPath = normalizedPath;
    const expectedScope = topKeyFromPath(normalizedPath);
    if (state.currentScope !== "all" && state.currentScope !== expectedScope && !(state.currentScope === "__root__" && expectedScope === "__root__")) {
      state.currentScope = expectedScope;
      renderTopMenu();
      renderTree();
    } else {
      highlightActiveTreeFile();
    }

    if (writeToHash) {
      writeHash(normalizedPath);
    }

    closeMobileNav();
    elements.docContent.classList.remove("is-ready");
    elements.docContent.innerHTML = "<p>Loading document...</p>";

    const requestId = state.requestId + 1;
    state.requestId = requestId;

    try {
      let payload = state.docCache.get(normalizedPath);
      if (!payload) {
        payload = await fetchJson("/api/doc?path=" + encodeURIComponent(normalizedPath));
        state.docCache.set(normalizedPath, payload);
      }

      if (requestId !== state.requestId) {
        return;
      }

      setMetaFromDoc(payload);
      const rendered = renderMarkdown(payload.content || "");
      elements.docContent.innerHTML = rendered.html || "<p>This document is empty.</p>";
      decorateCodeBlocks();
      applyDocEntryAnimation();
      renderToc(rendered.toc);
      highlightActiveTreeFile();
      updateActiveToc();
      updateScrollProgress();
      document.title = (payload.title || "Doc") + " | Atlas Docs Viewer";
    } catch (error) {
      if (requestId !== state.requestId) {
        return;
      }
      elements.docMeta.innerHTML = '<div class="eyebrow">Error</div><h1>Unable to load document</h1>';
      elements.docContent.innerHTML = "<p>" + escapeHtml(error.message || "Unknown error") + "</p>";
      elements.toc.replaceChildren();
      updateScrollProgress();
    }
  }

  function scoreSearch(doc, query) {
    const q = query.toLowerCase();
    const title = doc.title.toLowerCase();
    const path = doc.path.toLowerCase();

    if (title === q) {
      return 200;
    }
    if (title.startsWith(q)) {
      return 140;
    }
    if (title.includes(q)) {
      return 110;
    }
    if (path.includes(q)) {
      return 80;
    }
    return 0;
  }

  function renderSearchResults(query) {
    const text = query.trim().toLowerCase();
    if (!text) {
      elements.searchResults.classList.add("hidden");
      elements.searchResults.replaceChildren();
      state.searchMatches = [];
      state.searchFocusIndex = -1;
      return;
    }

    const matches = state.flatDocs
      .map(function (doc) {
        return { doc: doc, score: scoreSearch(doc, text) };
      })
      .filter(function (entry) {
        return entry.score > 0;
      })
      .sort(function (left, right) {
        if (right.score !== left.score) {
          return right.score - left.score;
        }
        return left.doc.title.localeCompare(right.doc.title);
      })
      .slice(0, 12)
      .map(function (entry) {
        return entry.doc;
      });

    state.searchMatches = matches;
    state.searchFocusIndex = matches.length ? 0 : -1;

    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "toc-empty";
      empty.textContent = "No matching docs.";
      elements.searchResults.replaceChildren(empty);
      elements.searchResults.classList.remove("hidden");
      return;
    }

    const fragment = document.createDocumentFragment();
    matches.forEach(function (doc, index) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = index === state.searchFocusIndex ? "active" : "";
      button.dataset.path = doc.path;
      button.innerHTML = escapeHtml(doc.title) + "<small>" + escapeHtml(doc.path) + "</small>";
      button.addEventListener("click", function () {
        elements.searchResults.classList.add("hidden");
        openDoc(doc.path, true);
      });
      fragment.appendChild(button);
    });

    elements.searchResults.replaceChildren(fragment);
    elements.searchResults.classList.remove("hidden");
  }

  function refreshSearchFocus() {
    const resultButtons = elements.searchResults.querySelectorAll("button[data-path]");
    resultButtons.forEach(function (button, index) {
      button.classList.toggle("active", index === state.searchFocusIndex);
    });
  }

  function handleSearchKeydown(event) {
    if (elements.searchResults.classList.contains("hidden") || !state.searchMatches.length) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      state.searchFocusIndex = (state.searchFocusIndex + 1) % state.searchMatches.length;
      refreshSearchFocus();
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      state.searchFocusIndex = (state.searchFocusIndex - 1 + state.searchMatches.length) % state.searchMatches.length;
      refreshSearchFocus();
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      if (state.searchFocusIndex >= 0) {
        const selected = state.searchMatches[state.searchFocusIndex];
        elements.searchResults.classList.add("hidden");
        openDoc(selected.path, true);
      }
      return;
    }

    if (event.key === "Escape") {
      elements.searchResults.classList.add("hidden");
    }
  }

  function bindEvents() {
    elements.navToggle.addEventListener("click", function () {
      if (document.body.classList.contains("nav-open")) {
        closeMobileNav();
      } else {
        openMobileNav();
      }
    });

    elements.mobileBackdrop.addEventListener("click", closeMobileNav);

    window.addEventListener("hashchange", function () {
      if (state.ignoreHashChange) {
        state.ignoreHashChange = false;
        return;
      }
      const path = parseHashPath();
      if (path && hasPathInTree(path)) {
        openDoc(path, false);
      }
    });

    document.addEventListener("keydown", function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        elements.searchInput.focus();
        elements.searchInput.select();
      }
    });

    elements.searchInput.addEventListener("input", function () {
      renderSearchResults(elements.searchInput.value);
    });

    elements.searchInput.addEventListener("keydown", handleSearchKeydown);

    document.addEventListener("click", function (event) {
      const shell = elements.searchInput.closest(".search-shell");
      if (shell && !shell.contains(event.target)) {
        elements.searchResults.classList.add("hidden");
      }
    });

    elements.docContent.addEventListener("click", function (event) {
      const link = event.target.closest("a");
      if (!link) {
        return;
      }

      const href = link.getAttribute("href");
      const resolvedDoc = resolveMarkdownHref(state.currentPath, href);
      if (!resolvedDoc) {
        return;
      }

      if (!hasPathInTree(resolvedDoc)) {
        return;
      }

      event.preventDefault();
      openDoc(resolvedDoc, true);
    });

    elements.docMeta.addEventListener("click", async function (event) {
      const copyButton = event.target.closest("[data-copy-page]");
      if (!copyButton) {
        return;
      }

      const label = copyButton.querySelector(".copy-btn-label");
      const original = label ? label.textContent : "Copy page";
      let copied = false;
      try {
        copied = await copyTextToClipboard(window.location.href);
      } catch (_error) {
        copied = false;
      }

      if (label) {
        label.textContent = copied ? "Copied" : "Failed";
      }
      setCopyIcon(copyButton, copied ? CHECK_ICON_SVG : COPY_ICON_SVG);
      copyButton.classList.toggle("copied", copied);
      copyButton.classList.toggle("failed", !copied);
      window.setTimeout(function () {
        if (label) {
          label.textContent = original || "Copy page";
        }
        setCopyIcon(copyButton, COPY_ICON_SVG);
        copyButton.classList.remove("copied");
        copyButton.classList.remove("failed");
      }, 1100);
    });

    window.addEventListener(
      "scroll",
      function () {
        if (state.scrollTicking) {
          return;
        }
        state.scrollTicking = true;
        window.requestAnimationFrame(function () {
          updateActiveToc();
          updateScrollProgress();
          state.scrollTicking = false;
        });
      },
      { passive: true }
    );

    window.addEventListener("resize", updateScrollProgress, { passive: true });
  }

  async function init() {
    bindEvents();
    elements.docMeta.innerHTML = '<div class="eyebrow">Loading</div><h1>Preparing docs</h1>';
    elements.docContent.innerHTML = "<p>Scanning markdown files...</p>";

    try {
      const treePayload = await fetchJson("/api/tree");
      state.tree = treePayload.tree;
      state.flatDocs = buildFlatDocs(treePayload.tree);
      state.topSections = buildTopSections(treePayload.tree);

      if (!state.flatDocs.length) {
        elements.docMeta.innerHTML = '<div class="eyebrow">Empty</div><h1>No markdown files found</h1>';
        elements.docContent.innerHTML = "<p>Add .md files inside the docs folder.</p>";
        renderTopMenu();
        renderTree();
        return;
      }

      let initialPath = parseHashPath();
      if (!initialPath || !hasPathInTree(initialPath)) {
        initialPath = treePayload.defaultDocPath || state.flatDocs[0].path;
      }

      state.currentScope = topKeyFromPath(initialPath);
      renderTopMenu();
      renderTree();
      await openDoc(initialPath, true);
      updateScrollProgress();
    } catch (error) {
      elements.docMeta.innerHTML = '<div class="eyebrow">Error</div><h1>Unable to initialize app</h1>';
      elements.docContent.innerHTML = "<p>" + escapeHtml(error.message || "Unknown error") + "</p>";
    }
  }

  init();
})();
