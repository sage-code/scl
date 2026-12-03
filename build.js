const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execSync } = require("node:child_process");

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const BUILD_CACHE_PATH = path.join(ROOT, "manual", "build-cache.json");
const BUILD_CACHE_VERSION = 2; // v2 adds publishedFileCount; v1 caches lack it and are discarded
const ROOT_PAGES_DIR = ROOT;
const ROADMAP_LABS_DIR = path.join(ROOT, "roadmaps", "labs");
const ROADMAP_DIR = path.join(ROOT, "roadmaps");
const PROJECTS_DIR = path.join(ROOT, "projects");
const COMMUNITY_DIR = path.join(ROOT, "community");
const SERVICES_DIR = path.join(ROOT, "services");
const LAYOUTS_DIR = path.join(ROOT, "layouts");
const ASSETS_DIR = path.join(ROOT, "assets");

const SYSTEM_RUNTIME_FILES = ["robots.txt", "sitemap.xml"];
const PROGRAMMING_TOPIC_FOLDERS = [
  "ada",
  "assembly",
  "bash",
  "c",
  "cpp",
  "csharp",
  "css",
  "dart",
  "flutter",
  "fortran",
  "go",
  "html",
  "java",
  "julia",
  "nim",
  "odin",
  "php",
  "plsql",
  "python",
  "react",
  "ruby",
  "rust",
  "scala",
  "script",
  "svelte",
  "swift",
  "wasm",
  "tscript",
  "zig"
];

const LAB_ROUTE_MAP = {
  engineering: "cse",
  programming: "csp",
  videos: "videos"
};

const ASSET_PATH_REWRITES = [
  { pattern: /(["'])\/(carousel\.css)\1/g, replacement: "$1/assets/css/carousel.css$1" },
  { pattern: /(["'])\/(manifesto\.css)\1/g, replacement: "$1/assets/css/manifesto.css$1" },
  { pattern: /(["'])\/(prism\.css)\1/g, replacement: "$1/assets/css/prism.css$1" },
  { pattern: /(["'])\/(sage\.js)\1/g, replacement: "$1/assets/js/sage.js$1" },
  { pattern: /(["'])\/(sidebar\.js)\1/g, replacement: "$1/assets/js/sidebar.js$1" },
  { pattern: /(["'])\/(home\.js)\1/g, replacement: "$1/assets/js/home.js$1" },
  { pattern: /(["'])\/(prism\.js)\1/g, replacement: "$1/assets/js/prism.js$1" },
  { pattern: /(["'])\/common\/([^"']+\.js)\1/g, replacement: "$1/assets/js/$2$1" },
  { pattern: /(["'])\.\.\/\.\.\/common\/([^"']+\.js)\1/g, replacement: "$1/assets/js/$2$1" },
  { pattern: /(["'])\.\.\/common\/([^"']+\.js)\1/g, replacement: "$1/assets/js/$2$1" },
  { pattern: /(["'])\.\/common\/([^"']+\.js)\1/g, replacement: "$1/assets/js/$2$1" },
  { pattern: /(["'])common\/([^"']+\.js)\1/g, replacement: "$1/assets/js/$2$1" },
  { pattern: /(["'])\/(images\/)\1/g, replacement: "$1/assets/images/$1" },
  { pattern: /(["'])\.\.\/\.\.\/images\//g, replacement: "$1/assets/images/" },
  { pattern: /(["'])\.\.\/images\//g, replacement: "$1/assets/images/" },
  { pattern: /(["'])\.\/images\//g, replacement: "$1/assets/images/" },
  { pattern: /(["'])images\//g, replacement: "$1/assets/images/" },
  { pattern: /(["'])\.\.\/\.\.\/prism\.css\1/g, replacement: "$1/assets/css/prism.css$1" },
  { pattern: /(["'])\.\.\/prism\.css\1/g, replacement: "$1/assets/css/prism.css$1" },
  { pattern: /(["'])\.\/prism\.css\1/g, replacement: "$1/assets/css/prism.css$1" },
  { pattern: /(["'])prism\.css\1/g, replacement: "$1/assets/css/prism.css$1" },
  { pattern: /(["'])\.\.\/\.\.\/prism\.js\1/g, replacement: "$1/assets/js/prism.js$1" },
  { pattern: /(["'])\.\.\/prism\.js\1/g, replacement: "$1/assets/js/prism.js$1" },
  { pattern: /(["'])\.\/prism\.js\1/g, replacement: "$1/assets/js/prism.js$1" },
  { pattern: /(["'])prism\.js\1/g, replacement: "$1/assets/js/prism.js$1" },
  { pattern: /(["'])\.\.\/\.\.\/sage\.js\1/g, replacement: "$1/assets/js/sage.js$1" },
  { pattern: /(["'])\.\.\/sage\.js\1/g, replacement: "$1/assets/js/sage.js$1" },
  { pattern: /(["'])\.\/sage\.js\1/g, replacement: "$1/assets/js/sage.js$1" },
  { pattern: /(["'])sage\.js\1/g, replacement: "$1/assets/js/sage.js$1" }
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function isPathInside(filePath, directoryPath) {
  const relative = path.relative(directoryPath, filePath);
  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function hashFileContent(filePath) {
  return crypto.createHash("sha1").update(fs.readFileSync(filePath)).digest("hex");
}

function collectFilesRecursive(dir, result = []) {
  if (!fs.existsSync(dir)) {
    return result;
  }

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursive(fullPath, result);
    } else if (entry.isFile()) {
      result.push(fullPath);
    }
  }

  return result;
}

function collectBuildInputFiles() {
  const sourceFiles = new Set();

  sourceFiles.add(__filename);

  for (const fileName of SYSTEM_RUNTIME_FILES) {
    const filePath = path.join(ROOT, fileName);
    if (fs.existsSync(filePath)) {
      sourceFiles.add(filePath);
    }
  }

  for (const htmlPath of collectTopLevelHtmlFiles(ROOT_PAGES_DIR)) {
    sourceFiles.add(htmlPath);
  }

  for (const filePath of collectFilesRecursive(LAYOUTS_DIR)) {
    sourceFiles.add(filePath);
  }

  for (const filePath of collectFilesRecursive(ASSETS_DIR)) {
    sourceFiles.add(filePath);
  }

  for (const filePath of collectFilesRecursive(ROADMAP_DIR)) {
    sourceFiles.add(filePath);
  }

  for (const filePath of collectFilesRecursive(PROJECTS_DIR)) {
    sourceFiles.add(filePath);
  }

  for (const filePath of collectFilesRecursive(COMMUNITY_DIR)) {
    sourceFiles.add(filePath);
  }

  for (const filePath of collectFilesRecursive(SERVICES_DIR)) {
    sourceFiles.add(filePath);
  }

  return Array.from(sourceFiles).sort();
}

function createSourceHashMap(files) {
  const hashes = {};
  for (const filePath of files) {
    hashes[filePath] = hashFileContent(filePath);
  }
  return hashes;
}

function loadBuildCache() {
  if (!fs.existsSync(BUILD_CACHE_PATH)) {
    return null;
  }

  try {
    const parsed = JSON.parse(readTextOrEmpty(BUILD_CACHE_PATH));
    if (!parsed || parsed.version !== BUILD_CACHE_VERSION || typeof parsed.sourceHashes !== "object") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveBuildCache(sourceHashes, mode, publishedFileCount) {
  const payload = {
    version: BUILD_CACHE_VERSION,
    generatedAtUtc: new Date().toISOString(),
    mode,
    // How many files the build left in public/. The next build compares this with the real tree:
    // a much smaller count means the output was wiped or truncated behind our back, and the
    // cached source hashes can no longer be trusted as proof that everything is published.
    publishedFileCount: typeof publishedFileCount === "number" ? publishedFileCount : 0,
    sourceHashes
  };

  ensureDir(path.dirname(BUILD_CACHE_PATH));
  fs.writeFileSync(BUILD_CACHE_PATH, JSON.stringify(payload, null, 2), "utf8");
}

function diffSourceHashes(previousHashes, currentHashes) {
  const changed = [];
  const deleted = [];

  const previous = previousHashes || {};
  const current = currentHashes || {};

  for (const [filePath, currentHash] of Object.entries(current)) {
    if (!Object.prototype.hasOwnProperty.call(previous, filePath) || previous[filePath] !== currentHash) {
      changed.push(filePath);
    }
  }

  for (const filePath of Object.keys(previous)) {
    if (!Object.prototype.hasOwnProperty.call(current, filePath)) {
      deleted.push(filePath);
    }
  }

  return { changed, deleted };
}

function cleanPublicDir() {
  if (fs.existsSync(PUBLIC_DIR)) {
    try {
      fs.rmSync(PUBLIC_DIR, { recursive: true, force: true });
    } catch (err) {
      if (err && (err.code === "EPERM" || err.code === "EBUSY")) {
        for (const entry of fs.readdirSync(PUBLIC_DIR)) {
          fs.rmSync(path.join(PUBLIC_DIR, entry), { recursive: true, force: true });
        }
      } else {
        throw err;
      }
    }
  }
  ensureDir(PUBLIC_DIR);
}

// The published output is the ground truth of the build cache. The cache stores source hashes,
// so after public/ is wiped (npm run clean, rm -rf public, git clean) every hash still matches
// and a differential build would publish nothing at all. Two cheap checks catch that:
//   1. public/index.html exists  - buildContentPages() runs in both modes and always writes it;
//   2. the published file count has not shrunk - a wipe can leave index.html behind (clean runs
//      from the previous build's cache still describe thousands of files that are now gone).
// Anything suspicious forces a full build instead of publishing into a half-empty tree.
function isPublishedOutputPresent(cachedPublishedFileCount) {
  if (!fs.existsSync(PUBLIC_DIR)) {
    return false;
  }

  if (!fs.existsSync(path.join(PUBLIC_DIR, "index.html"))) {
    return false;
  }

  if (typeof cachedPublishedFileCount === "number" && cachedPublishedFileCount > 0) {
    const actualCount = collectFilesRecursive(PUBLIC_DIR).length;
    if (actualCount < cachedPublishedFileCount) {
      return false;
    }
  }

  return true;
}

function readTextOrEmpty(filePath) {
  if (!fs.existsSync(filePath)) {
    return "";
  }
  return fs.readFileSync(filePath, "utf8");
}

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    return;
  }

  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    ensureDir(dest);
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
    return;
  }

  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
}

function copyHtmlOnlyRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    return;
  }

  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const sourcePath = path.join(src, entry.name);
    const targetPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyHtmlOnlyRecursive(sourcePath, targetPath);
      continue;
    }

    if (
      entry.isFile() &&
      entry.name.toLowerCase().endsWith(".html") &&
      entry.name.toLowerCase() !== "template.html"
    ) {
      ensureDir(path.dirname(targetPath));
      fs.copyFileSync(sourcePath, targetPath);
    }
  }
}

function shouldCopyLabStaticAsset(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  const staticAssetExtensions = new Set([
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".svg",
    ".webp",
    ".bmp",
    ".ico",
    ".avif",
    ".mp3",
    ".wav",
    ".ogg",
    ".mp4",
    ".webm",
    ".mov",
    ".m4v",
    ".css",
    ".js",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".eot",
    ".json"
  ]);

  return staticAssetExtensions.has(ext);
}

function copyLabStaticAssetsRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    return;
  }

  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const sourcePath = path.join(src, entry.name);
    const targetPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      // Allow recursion into subdirectories like 'data'
      copyLabStaticAssetsRecursive(sourcePath, targetPath);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    // Allow any file within a "demo" directory to be copied
    const isInDemoDir = sourcePath.split(path.sep).includes("demo");

    // Always copy .json files in roadmap/labs or roadmap/*/data
    if (!isInDemoDir && !shouldCopyLabStaticAsset(entry.name) && path.extname(entry.name) !== ".json") {
      continue;
    }

    ensureDir(path.dirname(targetPath));
    fs.copyFileSync(sourcePath, targetPath);
  }
}

function collectHtmlFiles(dir, result = []) {
  if (!fs.existsSync(dir)) {
    return result;
  }

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectHtmlFiles(fullPath, result);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) {
      result.push(fullPath);
    }
  }
  return result;
}

function collectTopLevelHtmlFiles(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".html"))
    .map((entry) => path.join(dir, entry.name));
}

function sanitizeTitle(raw) {
  return raw
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function detectTitle(content, sourcePath) {
  const explicitMatch = content.match(/<!--\s*@page-title:\s*(.*?)\s*-->/i);
  if (explicitMatch) {
    return explicitMatch[1].trim();
  }

  const h1Match = content.match(/<h1[^>]*>(.*?)<\/h1>/i);
  if (h1Match) {
    return h1Match[1].replace(/<[^>]+>/g, "").trim();
  }

  const fileName = path.basename(sourcePath, ".html");
  return sanitizeTitle(fileName || "Sage-Code");
}

function buildMaintenanceBanner() {
  if ((process.env.MIGRATION_MAINTENANCE_MODE || "").toLowerCase() !== "true") {
    return "";
  }

  return [
    '<div class="migration-banner" role="status" aria-live="polite">',
    "  Maintenance: this page is being migrated to the new static architecture.",
    "</div>"
  ].join("\n");
}

function renderFromTemplate(content, sourcePath, templates) {
  const { baseTemplate, headerTemplate, footerTemplate } = templates;
  const title = detectTitle(content, sourcePath);
  const maintenanceBanner = buildMaintenanceBanner();
  const description = "Sage-Code static page";

  return baseTemplate
    .replace("{{title}}", title)
    .replace("{{meta_description}}", description)
    .replace("{{head_extra}}", "")
    .replace("{{maintenance_banner}}", maintenanceBanner)
    .replace("{{header}}", headerTemplate)
    .replace("{{content}}", content)
    .replace("{{footer}}", footerTemplate);
}

function rewritePublishedRoutePrefix(html, sourcePrefix, publishedPrefix) {
  const pattern = new RegExp(`(["'])\\/${sourcePrefix}\\/`, "gi");
  return html.replace(pattern, `$1/${publishedPrefix}/`);
}

function rewriteAssetPaths(html) {
  let transformed = html;
  for (const rule of ASSET_PATH_REWRITES) {
    transformed = transformed.replace(rule.pattern, rule.replacement);
  }

  // Normalize roadmap publish routes under /roadmaps and standalone project routes under /projects.
  transformed = rewritePublishedRoutePrefix(transformed, "engineering", "roadmaps/cse");
  transformed = rewritePublishedRoutePrefix(transformed, "programming", "roadmaps");
  transformed = rewritePublishedRoutePrefix(transformed, "cse", "roadmaps/cse");
  transformed = rewritePublishedRoutePrefix(transformed, "csp", "roadmaps");
  transformed = rewritePublishedRoutePrefix(transformed, "csa", "roadmaps/csa");
  transformed = rewritePublishedRoutePrefix(transformed, "dsa", "roadmaps/dsa");
  transformed = rewritePublishedRoutePrefix(transformed, "itc", "roadmaps/hpc");
  transformed = rewritePublishedRoutePrefix(transformed, "hpc", "roadmaps/hpc");
  transformed = rewritePublishedRoutePrefix(transformed, "tek", "roadmaps/tek");
  transformed = rewritePublishedRoutePrefix(transformed, "ops", "roadmaps/tek");
  transformed = rewritePublishedRoutePrefix(transformed, "dba", "roadmaps/dba");
  transformed = rewritePublishedRoutePrefix(transformed, "sml", "roadmaps/sml");
  transformed = rewritePublishedRoutePrefix(transformed, "osd", "roadmaps/osd");
  transformed = rewritePublishedRoutePrefix(transformed, "dsk", "roadmaps/dsk");
  transformed = rewritePublishedRoutePrefix(transformed, "das", "roadmaps/sml");
  transformed = rewritePublishedRoutePrefix(transformed, "csd", "roadmaps/sml");
  transformed = rewritePublishedRoutePrefix(transformed, "pro", "projects");

  // MAJ assets and media now live under the standalone /projects namespace.
  transformed = transformed.replace(/(["'])\/maj\/\.\.\/projects\//gi, "$1/projects/");
  transformed = transformed.replace(/(["'])\/content\/maj\//gi, "$1/projects/maj/");
  transformed = transformed.replace(/(["'])\/maj\//gi, "$1/projects/maj/");
  transformed = transformed.replace(/(["'])\/maj\/img\//gi, "$1/projects/maj/img/");
  transformed = transformed.replace(/(["'])((?:\.\.\/)+)maj\/img\//gi, "$1$2projects/maj/img/");

  // Normalize legacy image roots to the centralized assets folder.
  transformed = transformed.replace(/(["'])\/images\//g, "$1/assets/images/");

  // Several legacy references use .jpg while only .svg diagrams exist in assets/images.
  transformed = transformed.replace(/assets\/images\/(array|decision|ladder|for-loop|while|switch|function)\.jpg/gi, "assets/images/$1.svg");

  return transformed;
}

function getRelativeRootPrefix(sourcePath) {
  const relativePath = path.relative(PUBLIC_DIR, sourcePath);
  if (!relativePath || relativePath.startsWith("..")) {
    return "./";
  }

  const depth = relativePath.split(path.sep).length - 1;
  if (depth <= 0) {
    return "./";
  }

  return "../".repeat(depth);
}

function relativizeInternalRootLinks(html, sourcePath) {
  const prefix = getRelativeRootPrefix(sourcePath);

  let transformed = html;

  // Convert exact site-root links first (e.g., href="/").
  transformed = transformed.replace(/\b(href|src)=(["'])\/\2/gi, (match, attr, quote) => {
    return `${attr}=${quote}${prefix}${quote}`;
  });

  // Convert root-relative href/src links to page-relative paths for local /public serving.
  return transformed.replace(/\b(href|src)=(["'])\/([^"']*)\2/gi, (match, attr, quote, value) => {
    // Keep protocol-relative URLs unchanged.
    if (value.startsWith("/")) {
      return match;
    }

    // Anchor-only references remain unchanged.
    if (value.startsWith("#")) {
      return match;
    }

    const relative = `${prefix}${value}`;
    return `${attr}=${quote}${relative}${quote}`;
  });
}

function normalizeSharedBrandAssets(html, sourcePath) {
  // Keep shared brand assets rooted at /assets so they resolve on clean-url routes.
  const logoPath = `/assets/images/sage-logo.svg`;
  const faviconPath = `/assets/images/favicon.ico`;

  let transformed = html;
  transformed = transformed.replace(/\bsrc=(['"])(?:[^"']*\/)?sage-logo\.svg\1/gi, (match, quote) => {
    return `src=${quote}${logoPath}${quote}`;
  });

  transformed = transformed.replace(/\bhref=(['"])(?:[^"']*\/)?favicon\.ico\1/gi, (match, quote) => {
    return `href=${quote}${faviconPath}${quote}`;
  });

  return transformed;
}

function shouldRelativizeRootLinks(sourcePath) {
  const normalized = sourcePath.replace(/\\/g, "/").toLowerCase();
  if (normalized.includes("/public/roadmaps/")) {
    return false;
  }

  // Project subpages are served by Vercel as clean directory URLs (for
  // example, /projects/bee/features/). Their virtual route depth differs
  // from the published .html path, so page-relative shared asset URLs break.
  if (normalized.includes("/public/projects/")) {
    return false;
  }

  // Community pages follow the same rule: /community/vcp/<member>.html is
  // published at the clean directory route /community/vcp/<member>/, one
  // level deeper than the file itself. Page-relative shared stylesheets,
  // runtime scripts, member photos and certificate links would resolve one
  // folder too high and 404, so keep root-absolute links for the whole
  // community namespace (including /community/index.html).
  if (normalized.includes("/public/community/")) {
    return false;
  }

  if (normalized.includes("/public/services/")) {
    return false;
  }

  // Vercel's cleanUrls + trailingSlash config serves top-level pages like
  // /legal.html and /manifesto.html at a virtual /legal/ and /manifesto/
  // route (one directory level deeper than the file actually sits in
  // /public). Page-relative "./assets/..." links resolve incorrectly under
  // that virtual route, so keep root-absolute links for every top-level
  // page except index.html, whose clean route is "/" itself.
  if (path.dirname(sourcePath) === PUBLIC_DIR && path.basename(sourcePath).toLowerCase() !== "index.html") {
    return false;
  }

  return true;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSourceRouteForPublicRoute(publicRoute) {
  for (const [sourceRoute, publishedRoute] of Object.entries(LAB_ROUTE_MAP)) {
    if (publishedRoute === publicRoute) {
      return sourceRoute;
    }
  }
  return publicRoute;
}

function resolveContentRouteSourceDir(publicRoute) {
  const directRouteDir = path.join(ROADMAP_DIR, publicRoute);
  if (fs.existsSync(directRouteDir)) {
    return directRouteDir;
  }

  const sourceTopLevelRoute = getSourceRouteForPublicRoute(publicRoute);
  const legacyRouteDir = path.join(ROADMAP_LABS_DIR, sourceTopLevelRoute);
  if (fs.existsSync(legacyRouteDir)) {
    return legacyRouteDir;
  }

  return null;
}

// Sidebar JSONs live either beside the topic page (legacy) or in a sibling
// "data/" folder (current architecture, see migrate_to_data_architecture.py).
// topic-loader.js fetches from data/ at runtime, so the build must resolve the
// same location or it silently skips sidebar injection and runtime scripts.
function resolveExistingSidebarJson(jsonPath) {
  if (fs.existsSync(jsonPath)) {
    return jsonPath;
  }

  const dataJsonPath = path.join(path.dirname(jsonPath), "data", path.basename(jsonPath));
  return fs.existsSync(dataJsonPath) ? dataJsonPath : null;
}

function resolveSidebarJsonPath(publicHtmlPath) {
  const relativePath = path.relative(PUBLIC_DIR, publicHtmlPath);
  if (!relativePath || relativePath.startsWith("..")) {
    return null;
  }

  const publicPathParts = relativePath.split(path.sep);
  if (publicPathParts[0].toLowerCase() === "projects") {
    if (publicPathParts.length < 3) {
      return null;
    }

    const projectDir = path.join(PROJECTS_DIR, publicPathParts[1]);
    const relativeJsonPath = publicPathParts.slice(2).join(path.sep).replace(/\.html$/i, ".json");
    return resolveExistingSidebarJson(path.join(projectDir, relativeJsonPath));
  }

  if (publicPathParts.length < 2) {
    return null;
  }

  const contentRootOffset = publicPathParts[0].toLowerCase() === "roadmaps" ? 1 : 0;
  if (publicPathParts.length < contentRootOffset + 2) {
    return null;
  }

  const topLevelRoute = publicPathParts[contentRootOffset].toLowerCase();

  const contentRouteDir = resolveContentRouteSourceDir(topLevelRoute);
  if (!contentRouteDir) {
    return null;
  }

  const relativeJsonPath = publicPathParts.slice(contentRootOffset + 1).join(path.sep).replace(/\.html$/i, ".json");
  return resolveExistingSidebarJson(path.join(contentRouteDir, relativeJsonPath));
}

function resolveRoadmapTopicContext(publicHtmlPath) {
  const relativePath = path.relative(PUBLIC_DIR, publicHtmlPath);
  if (!relativePath || relativePath.startsWith("..")) {
    return null;
  }

  const publicPathParts = relativePath.split(path.sep);
  const rootNamespace = (publicPathParts[0] || "").toLowerCase();
  const isProjectTopic = rootNamespace === "projects";
  if (publicPathParts.length < (isProjectTopic ? 3 : 3)) {
    return null;
  }

  const contentRootOffset = rootNamespace === "roadmaps" || isProjectTopic ? 1 : 0;
  if (publicPathParts.length < contentRootOffset + 2) {
    return null;
  }

  const topLevelRoute = publicPathParts[contentRootOffset].toLowerCase();
  const hasProjectRoute = isProjectTopic && fs.existsSync(path.join(PROJECTS_DIR, topLevelRoute));
  if (!hasProjectRoute && !resolveContentRouteSourceDir(topLevelRoute)) {
    return null;
  }

  const fileName = publicPathParts[publicPathParts.length - 1] || "";
  const topicId = path.basename(fileName, path.extname(fileName));
  if (!topicId || topicId.toLowerCase() === "index") {
    return null;
  }

  const sidebarJsonPath = resolveSidebarJsonPath(publicHtmlPath);
  if (!sidebarJsonPath) {
    return null;
  }

  return {
    namespace: isProjectTopic ? "projects" : "roadmaps",
    topLevelRoute,
    topicId
  };
}

function getLabIdFromRoute(route) {
  if (route === "cse") {
    return "engineering";
  }

  if (route === "csp") {
    return "programming";
  }

  if (PROGRAMMING_TOPIC_FOLDERS.includes(route)) {
    return "programming";
  }

  return route;
}

// Hand-authored heading glyph for the LEGACY sidebar page-title leaf
// (`role: "title"` on un-migrated tracks). The single-root model needs no glyph:
// there the page title is an ordinary folder and wears the standard toggle. The
// glyph is a bold top rule over two lighter, shorter rules — the page title / "back
// to top" reading — with no page outline, so it is never mistaken for the
// `bi-file-earmark-text` leaf icon.
const TITLE_ICON =
  '<span class="nav-title-icon"><svg class="bi-nav-title" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false"><rect x="1.5" y="3" width="13" height="2.6" rx="0.6"></rect><rect x="1.5" y="7.6" width="9" height="1.7" rx="0.5" opacity="0.62"></rect><rect x="1.5" y="11.2" width="6" height="1.7" rx="0.5" opacity="0.62"></rect></svg></span>';

// Sidebar expansion state, mirrored by topic-loader.js
// (isTreeLevelExpandedByDefault): the page title (level 0) and its chapters
// (level 1) render open, so title -> chapter -> sub-section is browsable without a
// single click, and every deeper level starts folded. The runtime re-applies the
// same rule on load, so the static markup ships already correct.
function isSidebarLevelExpanded(level) {
  return level <= 1;
}

function renderSidebarItems(items, state = { index: 0 }, level = 0) {
  let html = "";

  for (const item of items) {
    const title = escapeHtml(item.title || "Untitled");
    const link = item.link || (item.target ? `#${item.target}` : "#");
    const safeLink = escapeHtml(link);
    const isAnchorLink = link.startsWith("#");

    if (!isAnchorLink) {
      if (Array.isArray(item.children) && item.children.length > 0) {
        html += renderSidebarItems(item.children, state, level);
      }
      continue;
    }

    const itemId = `sidebar-item-${state.index}`;
    state.index += 1;
    const sectionKey = escapeHtml(link.slice(1));
    const nodeId = `node-${sectionKey}-static-${state.index}`;
    const hasChildren = Array.isArray(item.children) && item.children.length > 0;
    const isTitle = item.role === "title";
    const expanded = hasChildren && isSidebarLevelExpanded(level);
    const icon = hasChildren
      ? `<button type="button" class="nav-tree-toggle" data-node-id="${nodeId}" aria-expanded="${expanded ? "true" : "false"}" aria-label="${expanded ? "Collapse topic folder" : "Expand topic folder"}"><i class="bi ${expanded ? "bi-folder2-open" : "bi-folder-fill"}" aria-hidden="true"></i></button>`
      : isTitle
        ? TITLE_ICON
        : '<span class="nav-file-icon"><i class="bi bi-file-earmark-text" aria-hidden="true"></i></span>';

    html += `<li class="nav-item mb-2 nav-tree-item${isTitle ? " nav-title-item" : ""}" id="${itemId}" data-sidebar-level="${level}" data-tree-level="${level}" data-node-id="${nodeId}" data-section-key="${sectionKey}"${isTitle ? ' data-role="title"' : ""}${hasChildren ? ' data-has-children="true"' : ""}>`;
    html += `<div class="nav-node-row" data-node-id="${nodeId}" data-section-key="${sectionKey}">`;
    html += `${icon}`;
    html += `<a href="${safeLink}" class="nav-tree-link text-decoration-none" data-section-key="${sectionKey}" role="treeitem" aria-level="${level + 1}" tabindex="-1">${title}</a>`;
    html += `</div>`;

    if (hasChildren) {
      html += `<ul class="list-unstyled ms-4 mt-1 nav-tree-children${expanded ? "" : " is-collapsed"}" data-sidebar-group="children" data-sidebar-level="${level + 1}" data-parent-node-id="${nodeId}" role="group">`;
      html += renderSidebarItems(item.children, state, level + 1);
      html += "</ul>";
    }

    html += "</li>";
  }

  return html;
}

// Clean URLs + trailing slashes serve topic pages from a virtual directory, so a
// relative "./index.html" resolves back onto the current page instead of the track index.
function resolveReturnToRoadmapHref(sourcePath) {
  const context = resolveRoadmapTopicContext(sourcePath);
  if (context) {
    if (context.namespace === "projects") {
      return `/projects/${context.topLevelRoute}/#topic-${context.topicId}`;
    }

    return `/roadmaps/${context.topLevelRoute}/#topic-${context.topicId}`;
  }

  const parentRoute = path
    .relative(PUBLIC_DIR, path.dirname(sourcePath))
    .split(path.sep)
    .filter(Boolean)
    .join("/");

  return parentRoute ? `/${parentRoute}/` : "/";
}

function renderReturnToRoadmapItem(sourcePath) {
  const href = escapeHtml(resolveReturnToRoadmapHref(sourcePath));
  return `<li class="nav-item mb-2 return-roadmap-link"><a href="${href}" class="text-info text-decoration-none">Return to Roadmap</a></li>`;
}

function findBookmarkListBounds(html) {
  const openTagRegex = /<ul[^>]*id=["']bookmark-list["'][^>]*>/i;
  const openMatch = openTagRegex.exec(html);
  if (!openMatch) {
    return null;
  }

  const openStart = openMatch.index;
  const openTag = openMatch[0];
  const openEnd = openStart + openTag.length;

  const ulTagRegex = /<\/?ul\b[^>]*>/gi;
  ulTagRegex.lastIndex = openEnd;
  let depth = 1;

  for (let match = ulTagRegex.exec(html); match; match = ulTagRegex.exec(html)) {
    const token = match[0].toLowerCase();
    if (token.startsWith("</ul")) {
      depth -= 1;
      if (depth === 0) {
        return {
          openStart,
          openEnd,
          closeStart: match.index,
          closeEnd: ulTagRegex.lastIndex,
          openTag
        };
      }
    } else {
      depth += 1;
    }
  }

  return null;
}

function markBookmarkListAsStatic(openTag) {
  if (/\bdata-static-sidebar\s*=\s*["']true["']/i.test(openTag)) {
    return openTag;
  }

  return openTag.replace(/>$/, ' data-static-sidebar="true">');
}

function ensureReturnToRoadmapLink(html, sourcePath) {
  const bounds = findBookmarkListBounds(html);
  if (!bounds) {
    return html;
  }

  const inner = html.slice(bounds.openEnd, bounds.closeStart);
  if (/return-roadmap-link|Return to Roadmap/i.test(inner)) {
    return html;
  }

  const trimmedInner = inner.trimEnd();
  const separator = trimmedInner.length > 0 ? "\n" : "";
  const updatedInner = `${trimmedInner}${separator}${renderReturnToRoadmapItem(sourcePath)}\n`;

  return `${html.slice(0, bounds.openEnd)}${updatedInner}${html.slice(bounds.closeStart)}`;
}

function injectStaticSidebar(html, sourcePath) {
  const bounds = findBookmarkListBounds(html);
  if (!bounds) {
    return html;
  }

  if (/\bdata-static-sidebar\s*=\s*["']true["']/i.test(bounds.openTag)) {
    return html;
  }

  const jsonPath = resolveSidebarJsonPath(sourcePath);
  if (!jsonPath) {
    return html;
  }

  let navItems = [];
  try {
    navItems = JSON.parse(readTextOrEmpty(jsonPath));
  } catch {
    return html;
  }

  if (!Array.isArray(navItems) || navItems.length === 0) {
    return html;
  }

  let transformed = html;
  transformed = transformed.replace(
    /<aside class=["']side-bar\b([^"']*)["']/i,
    '<aside id="topic-sidebar" class="side-bar$1"'
  );

  const refreshedBounds = findBookmarkListBounds(transformed);
  if (!refreshedBounds) {
    return transformed;
  }

  const staticOpenTag = markBookmarkListAsStatic(refreshedBounds.openTag);
  const renderedList = `${renderSidebarItems(navItems)}\n${renderReturnToRoadmapItem(sourcePath)}`;
  transformed =
    `${transformed.slice(0, refreshedBounds.openStart)}` +
    `${staticOpenTag}\n${renderedList}\n` +
    `${transformed.slice(refreshedBounds.closeStart)}`;

  return transformed;
}

function injectInlineHeader(html, headerTemplate) {
  if (!headerTemplate.trim()) {
    return html;
  }

  const headerWithPlaceholderRegex = /<header[^>]*id=["']dynamic-header["'][^>]*>\s*<\/header>/i;
  if (headerWithPlaceholderRegex.test(html)) {
    return html.replace(headerWithPlaceholderRegex, headerTemplate);
  }

  return html;
}

function injectInlineFooter(html, footerTemplate, enforceCommonFooter = false) {
  if (!footerTemplate.trim()) {
    return html;
  }

  const normalizedFooter = footerTemplate.trim();

  const footerWithPlaceholderRegex = /<footer[^>]*id=["']dynamic-footer["'][^>]*>\s*<\/footer>/i;
  if (footerWithPlaceholderRegex.test(html)) {
    return html.replace(footerWithPlaceholderRegex, normalizedFooter);
  }

  if (!enforceCommonFooter) {
    if (/<footer[\s>]/i.test(html)) {
      return html;
    }

    if (/<\/body>/i.test(html)) {
      return html.replace(/<\/body>/i, `${normalizedFooter}\n</body>`);
    }

    return `${html}\n${normalizedFooter}`;
  }

  if (/<footer[\s>]/i.test(html)) {
    return html.replace(/<footer\b[\s\S]*?<\/footer>/i, normalizedFooter);
  }

  const bodyCloseWithContainerEndRegex = /(\s*<\/div>\s*)(<\/body>)/i;
  if (bodyCloseWithContainerEndRegex.test(html)) {
    return html.replace(bodyCloseWithContainerEndRegex, `\n${normalizedFooter}\n$1$2`);
  }

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${normalizedFooter}\n</body>`);
  }

  return `${html}\n${normalizedFooter}`;
}

function ensureBootstrapIconsForTopic(html) {
  if (!/<ul[^>]*id=["']bookmark-list["']/i.test(html) || /bootstrap-icons/i.test(html)) {
    return html;
  }

  const iconStylesheet = '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">';
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${iconStylesheet}\n</head>`);
  }

  return html;
}

function shouldEnforceCommonFooter(sourcePath) {
  const normalized = sourcePath.replace(/\\/g, "/").toLowerCase();
  return normalized.includes("/public/") && normalized.endsWith(".html");
}

function shouldInjectRoadmapProgressScripts(html) {
  return /window\.TOPIC_CONFIG\s*=|data-sage-roadmap=/i.test(html);
}

function injectRoadmapProgressScripts(html) {
  if (!shouldInjectRoadmapProgressScripts(html)) {
    return html;
  }

  const needsAuthStack = !/scl-api\.js/i.test(html) || !/roadmap-state\.js/i.test(html);
  const needsProgressSync = !/roadmap-progress-sync\.js/i.test(html);

  if (!needsAuthStack && !needsProgressSync) {
    return html;
  }

  const scripts = [];

  if (needsAuthStack) {
    scripts.push(
      '<script src="/assets/js/scl-api.js"></script>',
      '<script src="/assets/js/roadmap-state.js"></script>'
    );
  }

  if (needsProgressSync) {
    scripts.push('<script src="/assets/js/roadmap-progress-sync.js"></script>');
  }

  return html.replace(/<\/body>/i, `${scripts.join("\n")}\n</body>`);
}

function removeLegacySidebarRuntimeScript(html) {
  return html.replace(/\s*<script\b[^>]*src=["'][^"']*sidebar\.js["'][^>]*><\/script>\s*/gi, "\n");
}

function hasTopicRuntimeMarker(html) {
  return /<body\b[^>]*\bdata-topic-runtime-injected\s*=\s*["']true["']/i.test(html);
}

function addTopicRuntimeMarker(html) {
  if (hasTopicRuntimeMarker(html)) {
    return html;
  }

  return html.replace(/<body\b/i, '<body data-topic-runtime-injected="true"');
}

function ensureTopicConfigScript(html, sourcePath) {
  if (hasTopicRuntimeMarker(html)) {
    return html;
  }

  if (/window\.TOPIC_CONFIG\s*=/.test(html)) {
    return html;
  }

  if (!/<ul[^>]*id=["']bookmark-list["']/i.test(html)) {
    return html;
  }

  const context = resolveRoadmapTopicContext(sourcePath);
  if (!context) {
    return html;
  }

  const labId = getLabIdFromRoute(context.topLevelRoute);
  const homeLink = context.namespace === "projects"
    ? `/projects/${context.topLevelRoute}/#topics`
    : `/roadmaps/${context.topLevelRoute}/#topics`;
  const labHomeLink = context.namespace === "projects"
    ? `/projects/${context.topLevelRoute}/`
    : resolveReturnToRoadmapHref(sourcePath);
  const configScript = [
    "<script>",
    "  window.TOPIC_CONFIG = {",
    `    labId: ${JSON.stringify(labId)},`,
    `    topicId: ${JSON.stringify(context.topicId)},`,
    `    homeLink: ${JSON.stringify(homeLink)},`,
    `    labHomeLink: ${JSON.stringify(labHomeLink)},`,
    "    inlineContent: true",
    "  };",
    "</script>"
  ].join("\n");

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${configScript}\n</body>`);
  }

  return `${html}\n${configScript}`;
}

function ensureTopicRuntimeScripts(html, sourcePath) {
  const context = resolveRoadmapTopicContext(sourcePath);
  if (!context) {
    return html;
  }

  let transformed = removeLegacySidebarRuntimeScript(html);

  if (hasTopicRuntimeMarker(transformed)) {
    return transformed;
  }

  transformed = ensureTopicConfigScript(transformed, sourcePath);

  // Topic pages are navigation + save-position only: no sidebar progress
  // checkboxes, so neither progress.js nor lab-progress-bridge.js is injected.
  // The roadmap index keeps lab-progress-bridge.js for its own row completion.
  const requiredScripts = [];
  if (!/\btopic-loader\.js\b/i.test(transformed)) {
    requiredScripts.push('<script src="/assets/js/topic-loader.js" defer></script>');
  }

  if (requiredScripts.length === 0) {
    return addTopicRuntimeMarker(transformed);
  }

  const scriptsBlock = requiredScripts.join("\n");
  if (/<\/body>/i.test(transformed)) {
    transformed = transformed.replace(/<\/body>/i, `${scriptsBlock}\n</body>`);
    return addTopicRuntimeMarker(transformed);
  }

  transformed = `${transformed}\n${scriptsBlock}`;
  return addTopicRuntimeMarker(transformed);
}

function makeInlineScriptFileName(sourcePath, index, scriptBody) {
  const relativePath = path.relative(PUBLIC_DIR, sourcePath).replace(/\\/g, "/");
  const sourceStub = relativePath
    .replace(/\.html$/i, "")
    .replace(/[^a-zA-Z0-9/_-]/g, "-")
    .replace(/\//g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  const hash = crypto
    .createHash("sha1")
    .update(`${relativePath}:${index}:${scriptBody}`)
    .digest("hex")
    .slice(0, 12);

  return `${sourceStub || "page"}-${index}-${hash}.js`;
}

function externalizeInlineScripts(html, sourcePath) {
  let scriptIndex = 0;
  const scriptTagRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;

  return html.replace(scriptTagRegex, (fullMatch, attrs = "", body = "") => {
    const attrsLower = attrs.toLowerCase();
    if (/\bsrc\s*=/.test(attrsLower)) {
      return fullMatch;
    }

    if (/\btype\s*=\s*["']application\/ld\+json["']/.test(attrsLower)) {
      return fullMatch;
    }

    if (!body.trim()) {
      return "";
    }

    scriptIndex += 1;
    const outputFileName = makeInlineScriptFileName(sourcePath, scriptIndex, body);
    const inlineJsRelative = path.posix.join("assets", "js", "inline", outputFileName);
    const inlineJsAbsolute = path.join(PUBLIC_DIR, ...inlineJsRelative.split("/"));

    ensureDir(path.dirname(inlineJsAbsolute));
    fs.writeFileSync(inlineJsAbsolute, `${body.trim()}\n`, "utf8");

    const preserveTypeModule = /\btype\s*=\s*["']module["']/.test(attrsLower) ? ' type="module"' : "";
    const preserveNoModule = /\bnomodule\b/.test(attrsLower) ? " nomodule" : "";
    return `<script${preserveTypeModule}${preserveNoModule} src="/${inlineJsRelative}"></script>`;
  });
}

function canonicalizeRoadmapTrackIndexTopicLinks(html, sourcePath) {
  const normalizedPath = sourcePath.replace(/\\/g, "/").toLowerCase();
  const match = normalizedPath.match(/\/public\/roadmaps\/([a-z0-9_-]+)\/index\.html$/i);
  if (!match) {
    return html;
  }

  const trackId = match[1].toLowerCase();
  return html.replace(
    /(<tr\b[^>]*\bdata-topic=["']([^"']+)["'][^>]*>[\s\S]*?<a\b[^>]*\bhref=["'])([^"']*)(["'])/gi,
    (fullMatch, prefix, topicId, currentHref, suffix) => {
      const normalizedTopicId = String(topicId || "").trim();
      if (!normalizedTopicId) {
        return fullMatch;
      }

      return `${prefix}/roadmaps/${trackId}/${normalizedTopicId}.html${suffix}`;
    }
  );
}

// Gives each track index row a stable anchor so topic pages can scroll back to their row.
function addRoadmapTrackIndexTopicAnchors(html, sourcePath) {
  const normalizedPath = sourcePath.replace(/\\/g, "/").toLowerCase();
  const match = normalizedPath.match(/\/public\/roadmaps\/([a-z0-9_-]+)\/index\.html$/i);
  if (!match) {
    return html;
  }

  const trackId = match[1].toLowerCase();
  const topicHrefRegex = new RegExp(`href=["'][^"']*/roadmaps/${trackId}/([a-z0-9_-]+)(?:\\.html|/)`, "i");

  const addAnchor = (rowMarkup, tagName, attributes, rowInner) => {
    if (/\bid\s*=/i.test(attributes)) {
      return rowMarkup;
    }

    const dataTopicMatch = attributes.match(/\bdata-topic=["']([^"']+)["']/i);
    const topicId = dataTopicMatch ? dataTopicMatch[1] : (rowInner.match(topicHrefRegex) || [])[1];

    const anchorId = String(topicId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "-");
    if (!anchorId || anchorId.toLowerCase() === "index") {
      return rowMarkup;
    }

    return `<${tagName} id="topic-${anchorId}"${attributes}>${rowInner}</${tagName}>`;
  };

  let transformed = html.replace(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi, (rowMarkup, attributes, rowInner) =>
    addAnchor(rowMarkup, "tr", attributes, rowInner)
  );

  transformed = transformed.replace(/<li\b([^>]*)>((?:(?!<li\b)[\s\S])*?)<\/li>/gi, (rowMarkup, attributes, rowInner) =>
    addAnchor(rowMarkup, "li", attributes, rowInner)
  );

  return transformed;
}

function addProjectIndexTopicAnchors(html, sourcePath) {
  const normalizedPath = sourcePath.replace(/\\/g, "/").toLowerCase();
  const match = normalizedPath.match(/\/public\/projects\/([a-z0-9_-]+)\/index\.html$/i);
  if (!match) {
    return html;
  }

  const addAnchor = (rowMarkup, attributes) => {
    if (/\bid\s*=\s*/i.test(attributes)) {
      return rowMarkup;
    }

    const topicMatch = attributes.match(/\bdata-topic=["']([^"']+)["']/i);
    const topicId = topicMatch ? topicMatch[1].trim() : "";
    if (!topicId || topicId.toLowerCase() === "index") {
      return rowMarkup;
    }

    const anchorId = topicId.replace(/[^a-zA-Z0-9_-]/g, "-");
    return rowMarkup.replace(/^(<tr\b)([^>]*)>/i, `$1$2 id="topic-${anchorId}">`);
  };

  return html.replace(/<tr\b([^>]*)>/gi, (rowMarkup, attributes) => addAnchor(rowMarkup, attributes));
}

const SITE_ORIGIN = "https://sagecode.org";
const DEFAULT_SOCIAL_IMAGE = `${SITE_ORIGIN}/assets/images/SageCode.jpg`;

function escapeHtmlAttr(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function toCanonicalSiteUrl(sourcePath) {
  if (!sourcePath || !isPathInside(sourcePath, PUBLIC_DIR)) {
    return null;
  }

  const relPosix = path.relative(PUBLIC_DIR, sourcePath).replace(/\\/g, "/");
  if (!relPosix || relPosix.startsWith("..")) {
    return null;
  }

  if (relPosix === "index.html") {
    return `${SITE_ORIGIN}/`;
  }

  if (relPosix.endsWith("/index.html")) {
    return `${SITE_ORIGIN}/${relPosix.slice(0, -"index.html".length)}`;
  }

  if (relPosix.endsWith(".html")) {
    return `${SITE_ORIGIN}/${relPosix.slice(0, -".html".length)}/`;
  }

  return `${SITE_ORIGIN}/${relPosix}`;
}

function formatSegmentLabel(segment) {
  const special = {
    cpp: "C++",
    csharp: "C#",
    css: "CSS",
    html: "HTML",
    javascript: "JavaScript",
    tscript: "TypeScript",
    plsql: "PL/SQL",
    wasm: "WebAssembly",
    cse: "Computer Science & Engineering",
    dsa: "Data Structures & Algorithms",
    dba: "Database Administration",
    hpc: "High Performance Computing",
    tek: "Tech & DevOps",
    sml: "Statistics & Machine Learning",
    osd: "Operating Systems & Design",
    dsk: "Desktop & Systems",
    csa: "Computer Architecture"
  };

  const lower = String(segment || "").toLowerCase();
  if (special[lower]) {
    return special[lower];
  }

  return lower
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function buildSeoJsonLdGraph(relPosix, canonicalUrl, titleText, descriptionText) {
  const parts = relPosix.split("/").filter(Boolean);
  const items = [{ name: "Home", item: `${SITE_ORIGIN}/` }];

  if (parts[0] === "roadmaps") {
    items.push({ name: "Roadmaps", item: `${SITE_ORIGIN}/roadmaps/` });
    if (parts.length >= 2 && parts[1] !== "index.html") {
      const track = parts[1];
      if (parts.length === 2 && track.endsWith(".html")) {
        items.push({ name: titleText || formatSegmentLabel(track.replace(/\.html$/i, "")), item: canonicalUrl });
      } else {
        const trackUrl = `${SITE_ORIGIN}/roadmaps/${track}/`;
        items.push({ name: formatSegmentLabel(track), item: trackUrl });
        if (parts.length >= 3 && parts[2] !== "index.html") {
          items.push({ name: titleText || formatSegmentLabel(parts[parts.length - 1].replace(/\.html$/i, "")), item: canonicalUrl });
        }
      }
    }
  } else if (parts[0] === "projects") {
    items.push({ name: "Projects", item: `${SITE_ORIGIN}/projects/` });
    if (parts.length >= 2 && parts[1] !== "index.html") {
      const project = parts[1];
      if (parts.length === 2 && project.endsWith(".html")) {
        items.push({ name: titleText || formatSegmentLabel(project.replace(/\.html$/i, "")), item: canonicalUrl });
      } else {
        const projectUrl = `${SITE_ORIGIN}/projects/${project}/`;
        items.push({ name: formatSegmentLabel(project), item: projectUrl });
        if (parts.length >= 3 && parts[2] !== "index.html") {
          items.push({ name: titleText || formatSegmentLabel(parts[parts.length - 1].replace(/\.html$/i, "")), item: canonicalUrl });
        }
      }
    }
  } else if (parts.length >= 1 && parts[0] !== "index.html") {
    items.push({ name: titleText || formatSegmentLabel(parts[0].replace(/\.html$/i, "")), item: canonicalUrl });
  }

  const graph = [
    {
      "@type": "BreadcrumbList",
      itemListElement: items.map((entry, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: entry.name,
        item: entry.item
      }))
    }
  ];

  const isTrackIndex = parts[0] === "roadmaps" && parts.length === 3 && parts[2] === "index.html";
  const isTrackTopic = parts[0] === "roadmaps" && parts.length === 3 && parts[2] !== "index.html";

  if (isTrackIndex) {
    graph.push({
      "@type": "Course",
      name: titleText || `${formatSegmentLabel(parts[1])} Roadmap`,
      description: descriptionText || `Structured ${formatSegmentLabel(parts[1])} learning roadmap on Sage-Code.`,
      url: canonicalUrl,
      isAccessibleForFree: true,
      provider: {
        "@type": "Organization",
        name: "Sage-Code Laboratory",
        sameAs: `${SITE_ORIGIN}/`
      }
    });
  } else if (isTrackTopic) {
    graph.push({
      "@type": "LearningResource",
      name: titleText || formatSegmentLabel(parts[2].replace(/\.html$/i, "")),
      description: descriptionText || `${formatSegmentLabel(parts[1])} tutorial on Sage-Code.`,
      url: canonicalUrl,
      learningResourceType: "Tutorial",
      isAccessibleForFree: true,
      provider: {
        "@type": "Organization",
        name: "Sage-Code Laboratory",
        sameAs: `${SITE_ORIGIN}/`
      }
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph
  };
}

function optimizeSeoMetadata(html, sourcePath) {
  let transformed = html;

  // Fix legacy absolute /images/ URLs in social/schema tags (assets live under /assets/images/).
  transformed = transformed.replace(/https:\/\/sagecode\.org\/images\//gi, `${SITE_ORIGIN}/assets/images/`);

  // Defer synchronous Prism script in <head> so HTML parsing is not blocked (improves FCP/LCP).
  transformed = transformed.replace(
    /<script\b([^>]*\bsrc=["'][^"']*\/prism\.js["'][^>]*)><\/script>/gi,
    (fullMatch, attrs) => {
      if (/\b(?:defer|async)\b/i.test(attrs)) {
        return fullMatch;
      }
      return `<script${attrs} defer></script>`;
    }
  );

  if (!sourcePath || !isPathInside(sourcePath, PUBLIC_DIR) || !sourcePath.toLowerCase().endsWith(".html")) {
    return transformed;
  }

  const relPosix = path.relative(PUBLIC_DIR, sourcePath).replace(/\\/g, "/");
  if (!relPosix || /(^|\/)demo\//i.test(relPosix)) {
    return transformed;
  }

  const headMatch = transformed.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  if (!headMatch) {
    return transformed;
  }

  const headContent = headMatch[1];
  if (/http-equiv\s*=\s*["']refresh["']/i.test(headContent)) {
    return transformed;
  }
  if (/<meta\b[^>]*name\s*=\s*["']robots["'][^>]*noindex/i.test(headContent) ||
      /<meta\b[^>]*noindex[^>]*name\s*=\s*["']robots["']/i.test(headContent)) {
    return transformed;
  }

  const canonicalUrl = toCanonicalSiteUrl(sourcePath);
  if (!canonicalUrl) {
    return transformed;
  }

  const titleMatch = headContent.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const titleText = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : "Sage-Code Laboratory";

  const descMatch =
    headContent.match(/<meta\b[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["']([^"']*)["'][^>]*>/i) ||
    headContent.match(/<meta\b[^>]*content\s*=\s*["']([^"']*)["'][^>]*name\s*=\s*["']description["'][^>]*>/i);
  const descriptionText = descMatch ? descMatch[1].replace(/\s+/g, " ").trim() : "";

  const additions = [];

  if (/<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i.test(headContent)) {
    transformed = transformed.replace(
      /(<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*\bhref\s*=\s*["'])([^"']*)(["'][^>]*>)/i,
      `$1${canonicalUrl}$3`
    );
  } else {
    additions.push(`  <link rel="canonical" href="${canonicalUrl}">`);
  }

  if (/<meta\b[^>]*property\s*=\s*["']og:url["'][^>]*>/i.test(headContent)) {
    transformed = transformed.replace(
      /(<meta\b[^>]*property\s*=\s*["']og:url["'][^>]*\bcontent\s*=\s*["'])([^"']*)(["'][^>]*>)/i,
      `$1${canonicalUrl}$3`
    );
  } else {
    additions.push(`  <meta property="og:url" content="${canonicalUrl}">`);
  }

  const isIndexPage = relPosix === "index.html" || relPosix.endsWith("/index.html");
  if (!/<meta\b[^>]*property\s*=\s*["']og:type["']/i.test(headContent)) {
    additions.push(`  <meta property="og:type" content="${isIndexPage ? "website" : "article"}">`);
  }
  if (!/<meta\b[^>]*property\s*=\s*["']og:title["']/i.test(headContent) && titleText) {
    additions.push(`  <meta property="og:title" content="${escapeHtmlAttr(titleText)}">`);
  }
  if (!/<meta\b[^>]*property\s*=\s*["']og:description["']/i.test(headContent) && descriptionText) {
    additions.push(`  <meta property="og:description" content="${escapeHtmlAttr(descriptionText)}">`);
  }
  if (!/<meta\b[^>]*property\s*=\s*["']og:image["']/i.test(headContent)) {
    additions.push(`  <meta property="og:image" content="${DEFAULT_SOCIAL_IMAGE}">`);
  }
  if (!/<meta\b[^>]*property\s*=\s*["']og:site_name["']/i.test(headContent)) {
    additions.push('  <meta property="og:site_name" content="Sage-Code Laboratory">');
  }

  if (!/<meta\b[^>]*name\s*=\s*["']twitter:card["']/i.test(headContent)) {
    additions.push('  <meta name="twitter:card" content="summary_large_image">');
  }
  if (!/<meta\b[^>]*name\s*=\s*["']twitter:title["']/i.test(headContent) && titleText) {
    additions.push(`  <meta name="twitter:title" content="${escapeHtmlAttr(titleText)}">`);
  }
  if (!/<meta\b[^>]*name\s*=\s*["']twitter:description["']/i.test(headContent) && descriptionText) {
    additions.push(`  <meta name="twitter:description" content="${escapeHtmlAttr(descriptionText)}">`);
  }
  if (!/<meta\b[^>]*name\s*=\s*["']twitter:image["']/i.test(headContent)) {
    additions.push(`  <meta name="twitter:image" content="${DEFAULT_SOCIAL_IMAGE}">`);
  }

  if (!/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["']/i.test(transformed)) {
    const schemaPayload = JSON.stringify(
      buildSeoJsonLdGraph(relPosix, canonicalUrl, titleText, descriptionText)
    ).replace(/</g, "\\u003c");
    additions.push(`  <script type="application/ld+json">${schemaPayload}</script>`);
  }

  if (additions.length > 0) {
    transformed = transformed.replace(/<\/head>/i, `${additions.join("\n")}\n</head>`);
  }

  return transformed;
}

function optimizeHtmlOutput(html, headerTemplate, footerTemplate, sourcePath) {
  let transformed = html;
  const enforceCommonFooter = shouldEnforceCommonFooter(sourcePath);
  transformed = ensureBootstrapIconsForTopic(transformed);
  transformed = injectInlineHeader(transformed, headerTemplate);
  transformed = injectInlineFooter(transformed, footerTemplate, enforceCommonFooter);
  transformed = injectStaticSidebar(transformed, sourcePath);
  transformed = ensureTopicRuntimeScripts(transformed, sourcePath);
  transformed = injectRoadmapProgressScripts(transformed);
  transformed = ensureReturnToRoadmapLink(transformed, sourcePath);
  transformed = rewriteAssetPaths(transformed);
  if (shouldRelativizeRootLinks(sourcePath)) {
    transformed = relativizeInternalRootLinks(transformed, sourcePath);
  }
  transformed = normalizeSharedBrandAssets(transformed, sourcePath);
  transformed = canonicalizeRoadmapTrackIndexTopicLinks(transformed, sourcePath);
  transformed = addRoadmapTrackIndexTopicAnchors(transformed, sourcePath);
  transformed = addProjectIndexTopicAnchors(transformed, sourcePath);

  // Enforce folder-style routes for top-level hubs.
  transformed = transformed.replace(/\b(href|src)=(['"])([^"']*?)roadmap\.html\2/gi, "$1=$2$3roadmaps/$2");
  transformed = transformed.replace(/\b(href|src)=(['"])([^"']*?)community\.html\2/gi, "$1=$2$3community/$2");

  transformed = optimizeSeoMetadata(transformed, sourcePath);
  transformed = externalizeInlineScripts(transformed, sourcePath);
  return transformed;
}

function copyAssets() {
  copyRecursive(ASSETS_DIR, path.join(PUBLIC_DIR, "assets"));
}

function copySystemRuntimeFiles() {
  for (const fileName of SYSTEM_RUNTIME_FILES) {
    publishSystemRuntimeFile(fileName);
  }
}

// Full builds wipe public/, so the sitemap must be rebuilt from a complete tree scan.
// Differential builds already know exactly which source files changed, so the sitemap
// only needs those entries added, refreshed, or removed instead of a full regeneration.
function regenerateSitemap() {
  try {
    console.log("[*] Generating fresh sitemap...");
    execSync("python scripts/tools/sitemap.py", { stdio: "inherit" });
  } catch (e) {
    console.error("[!] Error generating sitemap:", e);
    process.exit(1);
  }
}

function updateSitemapIncremental(changedFiles, deletedFiles) {
  const toRepoRelative = (filePath) => path.relative(ROOT, filePath).split(path.sep).join("/");

  const isSitemapCandidate = (filePath) => {
    const rel = toRepoRelative(filePath);
    if (!rel.endsWith(".html")) {
      return false;
    }
    // sitemap.py scans the same source roots; files outside them never appear in the sitemap.
    return (
      !rel.startsWith("public/") &&
      !rel.startsWith("layouts/") &&
      !rel.startsWith("assets/") &&
      !rel.startsWith("scripts/") &&
      !rel.startsWith("manual/")
    );
  };

  const changed = changedFiles.filter(isSitemapCandidate).map(toRepoRelative);
  const deleted = deletedFiles.filter(isSitemapCandidate).map(toRepoRelative);

  if (changed.length === 0 && deleted.length === 0) {
    console.log("[*] Sitemap: no HTML route changes, skipping update.");
    return;
  }

  const args = ["scripts/tools/sitemap.py", "--update"];
  if (changed.length > 0) {
    args.push("--changed", changed.join(","));
  }
  if (deleted.length > 0) {
    args.push("--deleted", deleted.join(","));
  }

  try {
    console.log(`[*] Updating sitemap (${changed.length} changed, ${deleted.length} deleted)...`);
    execSync(`python ${args.map((a) => `"${a}"`).join(" ")}`, { stdio: "inherit" });
  } catch (e) {
    console.error("[!] Error updating sitemap:", e);
    process.exit(1);
  }

  // Republish the refreshed sitemap into public/ (applies the legacy-route rewrites).
  publishSystemRuntimeFile("sitemap.xml");
}

function publishSystemRuntimeFile(fileName) {
  const source = path.join(ROOT, fileName);
  const destination = path.join(PUBLIC_DIR, fileName);

  if (!fs.existsSync(source)) {
    return;
  }

  if (fileName === "sitemap.xml") {
    let sitemap = readTextOrEmpty(source);
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/engineering\//gi, "https://sagecode.org/roadmaps/cse/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/programming\//gi, "https://sagecode.org/roadmaps/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/cse\//gi, "https://sagecode.org/roadmaps/cse/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/csp\//gi, "https://sagecode.org/roadmaps/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/csa\//gi, "https://sagecode.org/roadmaps/csa/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/dsa\//gi, "https://sagecode.org/roadmaps/dsa/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/itc\//gi, "https://sagecode.org/roadmaps/hpc/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/hpc\//gi, "https://sagecode.org/roadmaps/hpc/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/tek\//gi, "https://sagecode.org/roadmaps/tek/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/ops\//gi, "https://sagecode.org/roadmaps/tek/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/dba\//gi, "https://sagecode.org/roadmaps/dba/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/sml\//gi, "https://sagecode.org/roadmaps/sml/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/osd\//gi, "https://sagecode.org/roadmaps/osd/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/dsk\//gi, "https://sagecode.org/roadmaps/dsk/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/das\//gi, "https://sagecode.org/roadmaps/sml/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/csd\//gi, "https://sagecode.org/roadmaps/sml/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/roadmap\/csp\//gi, "https://sagecode.org/roadmaps/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/roadmaps\/csp\//gi, "https://sagecode.org/roadmaps/");
    sitemap = sitemap.replace(/https:\/\/sagecode\.org\/pro\//gi, "https://sagecode.org/projects/");
    ensureDir(path.dirname(destination));
    fs.writeFileSync(destination, sitemap, "utf8");
    return;
  }

  copyRecursive(source, destination);
}

function copyLabHtml() {
  if (!fs.existsSync(ROADMAP_LABS_DIR)) {
    return;
  }

  for (const [sourceDirName, publicDirName] of Object.entries(LAB_ROUTE_MAP)) {
    const sourceDir = path.join(ROADMAP_LABS_DIR, sourceDirName);
    const destinationDir = path.join(PUBLIC_DIR, publicDirName);
    copyHtmlOnlyRecursive(sourceDir, destinationDir);
  }
}

function copyLabStaticAssets() {
  if (!fs.existsSync(ROADMAP_LABS_DIR)) {
    return;
  }

  for (const [sourceDirName, publicDirName] of Object.entries(LAB_ROUTE_MAP)) {
    const sourceDir = path.join(ROADMAP_LABS_DIR, sourceDirName);
    const destinationDir = path.join(PUBLIC_DIR, publicDirName);
    copyLabStaticAssetsRecursive(sourceDir, destinationDir);
  }
}

function shouldCopyProjectStaticAsset(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  const staticAssetExtensions = new Set([
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".svg",
    ".webp",
    ".bmp",
    ".ico",
    ".avif",
    ".mp3",
    ".wav",
    ".ogg",
    ".mp4",
    ".webm",
    ".mov",
    ".m4v",
    ".css",
    ".js",
    ".json",
    ".pdf",
    ".eve",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".eot"
  ]);

  return staticAssetExtensions.has(ext);
}

function copyCommunityContent() {
  if (!fs.existsSync(COMMUNITY_DIR)) {
    return;
  }

  const destinationDir = path.join(PUBLIC_DIR, "community");
  copyHtmlOnlyRecursive(COMMUNITY_DIR, destinationDir);
  copyProjectStaticAssetsRecursive(COMMUNITY_DIR, destinationDir);
}

function copyServicesContent() {
  if (!fs.existsSync(SERVICES_DIR)) {
    return;
  }

  const destinationDir = path.join(PUBLIC_DIR, "services");
  copyHtmlOnlyRecursive(SERVICES_DIR, destinationDir);
  copyProjectStaticAssetsRecursive(SERVICES_DIR, destinationDir);
}

function copyProjectStaticAssetsRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    return;
  }

  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const sourcePath = path.join(src, entry.name);
    const targetPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyProjectStaticAssetsRecursive(sourcePath, targetPath);
      continue;
    }

    if (!entry.isFile() || !shouldCopyProjectStaticAsset(entry.name)) {
      continue;
    }

    ensureDir(path.dirname(targetPath));
    fs.copyFileSync(sourcePath, targetPath);
  }
}

function copyProjectContent() {
  if (!fs.existsSync(PROJECTS_DIR)) {
    return;
  }

  const destinationDir = path.join(PUBLIC_DIR, "projects");
  copyHtmlOnlyRecursive(PROJECTS_DIR, destinationDir);
  copyProjectStaticAssetsRecursive(PROJECTS_DIR, destinationDir);
}

function copyRoadmapDirectories() {
  if (!fs.existsSync(ROADMAP_DIR)) {
    return;
  }

  const skipFolders = new Set(["labs"]);

  for (const entry of fs.readdirSync(ROADMAP_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }

    const dirName = entry.name.toLowerCase();
    if (skipFolders.has(dirName) || dirName.startsWith(".")) {
      continue;
    }

    const sourceDir = path.join(ROADMAP_DIR, entry.name);
    const destinationDir = path.join(PUBLIC_DIR, "roadmaps", entry.name);
    copyHtmlOnlyRecursive(sourceDir, destinationDir);
    copyLabStaticAssetsRecursive(sourceDir, destinationDir);
  }
}

function copyRoadmapLandingPage() {
  const sourceIndex = path.join(ROADMAP_DIR, "index.html");
  if (!fs.existsSync(sourceIndex)) {
    return;
  }

  const destinationIndex = path.join(PUBLIC_DIR, "roadmaps", "index.html");
  ensureDir(path.dirname(destinationIndex));
  fs.copyFileSync(sourceIndex, destinationIndex);
}

function copyRoadmapTopLevelPages() {
  if (!fs.existsSync(ROADMAP_DIR)) {
    return;
  }

  for (const entry of fs.readdirSync(ROADMAP_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".html")) {
      continue;
    }

    if (entry.name.toLowerCase() === "index.html") {
      continue;
    }

    const sourcePath = path.join(ROADMAP_DIR, entry.name);
    const destinationPath = path.join(PUBLIC_DIR, "roadmaps", entry.name);
    ensureDir(path.dirname(destinationPath));
    fs.copyFileSync(sourcePath, destinationPath);
  }
}

function buildContentPages() {
  const baseTemplate = readTextOrEmpty(path.join(LAYOUTS_DIR, "base.html"));
  const headerTemplate = readTextOrEmpty(path.join(LAYOUTS_DIR, "header.html"));
  const footerTemplate = readTextOrEmpty(path.join(LAYOUTS_DIR, "footer.html"));

  if (!baseTemplate.trim()) {
    return { pageCount: 0, renderedPages: [] };
  }

  const sourceFiles = collectTopLevelHtmlFiles(ROOT_PAGES_DIR);
  const renderedPages = [];

  for (const sourceFile of sourceFiles) {
    const content = readTextOrEmpty(sourceFile);
    const relativePath = path.basename(sourceFile);
    const destinationPath = path.join(PUBLIC_DIR, relativePath);

    const isFullDocument = /<html[\s>]/i.test(content) && /<body[\s>]/i.test(content);
    const output = isFullDocument
      ? content
      : renderFromTemplate(content, sourceFile, {
          baseTemplate,
          headerTemplate,
          footerTemplate
        });

    const optimizedOutput = optimizeHtmlOutput(output, headerTemplate, footerTemplate, destinationPath);

    ensureDir(path.dirname(destinationPath));
    fs.writeFileSync(destinationPath, optimizedOutput, "utf8");
    renderedPages.push(relativePath);
  }

  return {
    pageCount: renderedPages.length,
    renderedPages
  };
}

function sourcePathToPublishedPath(sourcePath) {
  if (isPathInside(sourcePath, ASSETS_DIR)) {
    return path.join(PUBLIC_DIR, "assets", path.relative(ASSETS_DIR, sourcePath));
  }

  if (isPathInside(sourcePath, PROJECTS_DIR)) {
    return path.join(PUBLIC_DIR, "projects", path.relative(PROJECTS_DIR, sourcePath));
  }

  if (isPathInside(sourcePath, COMMUNITY_DIR)) {
    return path.join(PUBLIC_DIR, "community", path.relative(COMMUNITY_DIR, sourcePath));
  }

  if (isPathInside(sourcePath, SERVICES_DIR)) {
    return path.join(PUBLIC_DIR, "services", path.relative(SERVICES_DIR, sourcePath));
  }

  if (isPathInside(sourcePath, ROADMAP_LABS_DIR)) {
    const relative = path.relative(ROADMAP_LABS_DIR, sourcePath);
    const parts = relative.split(path.sep);
    const sourceRoute = parts.shift();
    const publishedRoute = LAB_ROUTE_MAP[sourceRoute];
    if (!publishedRoute) {
      return null;
    }
    return path.join(PUBLIC_DIR, publishedRoute, ...parts);
  }

  if (isPathInside(sourcePath, ROADMAP_DIR)) {
    const relative = path.relative(ROADMAP_DIR, sourcePath);
    const parts = relative.split(path.sep);
    if (!parts.length) {
      return null;
    }

    if (parts[0].toLowerCase() === "labs") {
      return null;
    }

    if (parts.length === 1) {
      const fileName = parts[0];
      if (fileName.toLowerCase() === "index.html") {
        return path.join(PUBLIC_DIR, "roadmaps", "index.html");
      }
      return path.join(PUBLIC_DIR, "roadmaps", fileName);
    }

    return path.join(PUBLIC_DIR, "roadmaps", ...parts);
  }

  return null;
}

function isRootRuntimeSourceFile(sourcePath) {
  const fileName = path.basename(sourcePath);
  return path.dirname(sourcePath) === ROOT && SYSTEM_RUNTIME_FILES.includes(fileName);
}

function isRootContentHtmlFile(sourcePath) {
  if (path.dirname(sourcePath) !== ROOT) {
    return false;
  }

  const lower = sourcePath.toLowerCase();
  return lower.endsWith(".html");
}

function shouldPublishSourceAsset(sourcePath) {
  const ext = path.extname(sourcePath).toLowerCase();

  if (isPathInside(sourcePath, PROJECTS_DIR) || isPathInside(sourcePath, COMMUNITY_DIR) || isPathInside(sourcePath, SERVICES_DIR)) {
    return shouldCopyProjectStaticAsset(sourcePath);
  }

  if (isPathInside(sourcePath, ROADMAP_DIR) || isPathInside(sourcePath, ROADMAP_LABS_DIR) || isPathInside(sourcePath, ASSETS_DIR)) {
    return shouldCopyLabStaticAsset(sourcePath);
  }

  return false;
}

function shouldPublishHtmlFromSource(sourcePath) {
  const lower = sourcePath.toLowerCase();
  if (!lower.endsWith(".html")) {
    return false;
  }

  if (path.basename(lower) === "template.html") {
    return false;
  }

  if (isRootContentHtmlFile(sourcePath)) {
    return false;
  }

  return true;
}

function publishChangedSourceFile(sourcePath, optimizedHtmlTargets) {
  if (isRootRuntimeSourceFile(sourcePath)) {
    publishSystemRuntimeFile(path.basename(sourcePath));
    return;
  }

  if (isRootContentHtmlFile(sourcePath)) {
    return;
  }

  if (isPathInside(sourcePath, LAYOUTS_DIR)) {
    return;
  }

  const destinationPath = sourcePathToPublishedPath(sourcePath);
  if (!destinationPath) {
    return;
  }

  if (shouldPublishHtmlFromSource(sourcePath)) {
    ensureDir(path.dirname(destinationPath));
    fs.copyFileSync(sourcePath, destinationPath);
    optimizedHtmlTargets.add(destinationPath);
    return;
  }

  // Any file inside a roadmap demo/ folder is published as-is (matches the
  // full-build rule in copyLabStaticAssetsRecursive). Keeps incremental
  // builds in sync when demo files are added/edited.
  if (isPathInside(sourcePath, ROADMAP_DIR) && sourcePath.split(path.sep).includes("demo")) {
    ensureDir(path.dirname(destinationPath));
    fs.copyFileSync(sourcePath, destinationPath);
    return;
  }

  if (shouldPublishSourceAsset(sourcePath)) {
    ensureDir(path.dirname(destinationPath));
    fs.copyFileSync(sourcePath, destinationPath);
    return;
  }

  if (sourcePath.toLowerCase().endsWith(".json") && (isPathInside(sourcePath, ROADMAP_DIR) || isPathInside(sourcePath, PROJECTS_DIR))) {
    // Sidebar JSONs may sit beside the topic page or in a sibling "data/"
    // folder; re-optimize the matching published HTML so the injected sidebar
    // reflects the edited JSON.
    const siblingHtmlSource = sourcePath.replace(/\.json$/i, ".html");
    const candidates = [siblingHtmlSource];
    if (path.basename(path.dirname(sourcePath)).toLowerCase() === "data") {
      candidates.push(path.join(path.dirname(path.dirname(sourcePath)), path.basename(siblingHtmlSource)));
    }

    for (const candidate of candidates) {
      const siblingPublishedPath = sourcePathToPublishedPath(candidate);
      if (siblingPublishedPath && fs.existsSync(siblingPublishedPath)) {
        optimizedHtmlTargets.add(siblingPublishedPath);
      }
    }
  }
}

function deletePublishedSourceTarget(sourcePath) {
  if (isRootRuntimeSourceFile(sourcePath)) {
    const destination = path.join(PUBLIC_DIR, path.basename(sourcePath));
    if (fs.existsSync(destination)) {
      fs.rmSync(destination, { force: true });
    }
    return;
  }

  if (isRootContentHtmlFile(sourcePath) || isPathInside(sourcePath, LAYOUTS_DIR)) {
    return;
  }

  const destinationPath = sourcePathToPublishedPath(sourcePath);
  if (!destinationPath || !fs.existsSync(destinationPath)) {
    return;
  }

  fs.rmSync(destinationPath, { force: true });
}

function optimizePublishedHtmlTargets(targetPaths) {
  if (!targetPaths || targetPaths.size === 0) {
    return;
  }

  const headerTemplate = readTextOrEmpty(path.join(LAYOUTS_DIR, "header.html"));
  const footerTemplate = readTextOrEmpty(path.join(LAYOUTS_DIR, "footer.html"));

  for (const filePath of targetPaths) {
    if (!fs.existsSync(filePath)) {
      continue;
    }

    const current = readTextOrEmpty(filePath);
    const transformed = optimizeHtmlOutput(current, headerTemplate, footerTemplate, filePath);
    if (transformed !== current) {
      fs.writeFileSync(filePath, transformed, "utf8");
    }
  }
}

function optimizePublishedHtmlFiles() {
  const headerTemplate = readTextOrEmpty(path.join(LAYOUTS_DIR, "header.html"));
  const footerTemplate = readTextOrEmpty(path.join(LAYOUTS_DIR, "footer.html"));
  const htmlFiles = collectHtmlFiles(PUBLIC_DIR);
  for (const filePath of htmlFiles) {
    const current = readTextOrEmpty(filePath);
    const transformed = optimizeHtmlOutput(current, headerTemplate, footerTemplate, filePath);
    if (transformed !== current) {
      fs.writeFileSync(filePath, transformed, "utf8");
    }
  }
}

function writeBuildManifest(contentResult) {
  const manifest = {
    generatedAtUtc: new Date().toISOString(),
    pageCount: contentResult.pageCount,
    renderedPages: contentResult.renderedPages,
    maintenanceMode: (process.env.MIGRATION_MAINTENANCE_MODE || "false").toLowerCase() === "true",
    strategy: "incremental-static-migration"
  };

  fs.writeFileSync(
    path.join(ROOT, "manual", "build-manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
}

function generateRoadmapIndex() {
  try {
    // Detect Python executable (python, python3, or py)
    let pythonCmd = "python";
    try {
      execSync(`${pythonCmd} --version`, { stdio: "pipe" });
    } catch {
      try {
        pythonCmd = "python3";
        execSync(`${pythonCmd} --version`, { stdio: "pipe" });
      } catch {
        pythonCmd = "py";
        execSync(`${pythonCmd} --version`, { stdio: "pipe" });
      }
    }

    // Run roadmap.py
    execSync(`${pythonCmd} scripts/tools/roadmap.py`, { stdio: "inherit" });

  } catch (error) {
    console.error("[WARN] Failed to generate roadmap index:", error.message);
  }
}

function runFullBuild() {
  cleanPublicDir();
  copyAssets();
  copySystemRuntimeFiles();
  copyLabHtml();
  copyLabStaticAssets();
  copyProjectContent();
  copyCommunityContent();
  copyServicesContent();
  copyRoadmapDirectories();
  copyRoadmapTopLevelPages();
  copyRoadmapLandingPage();
  const contentResult = buildContentPages();
  optimizePublishedHtmlFiles();
  return contentResult;
}

function runIncrementalBuild(changedFiles, deletedFiles, options = {}) {
  ensureDir(PUBLIC_DIR);

  const optimizedHtmlTargets = new Set();

  for (const sourcePath of deletedFiles) {
    deletePublishedSourceTarget(sourcePath);
  }

  for (const sourcePath of changedFiles) {
    publishChangedSourceFile(sourcePath, optimizedHtmlTargets);
  }

  const contentResult = buildContentPages();

  if (options.forceGlobalHtmlOptimization) {
    optimizePublishedHtmlFiles();
  } else {
    optimizePublishedHtmlTargets(optimizedHtmlTargets);
  }

  return contentResult;
}

function main() {
  generateRoadmapIndex();

  const previousCache = loadBuildCache();
  const sourceFiles = collectBuildInputFiles();
  const currentHashes = createSourceHashMap(sourceFiles);
  const diff = diffSourceHashes(previousCache ? previousCache.sourceHashes : {}, currentHashes);

  const baseTemplatePath = path.join(LAYOUTS_DIR, "base.html");
  const headerPath = path.join(LAYOUTS_DIR, "header.html");
  const footerPath = path.join(LAYOUTS_DIR, "footer.html");
  const buildScriptChanged = diff.changed.includes(__filename) || diff.deleted.includes(__filename);
  const forceFullBuild = (process.env.BUILD_MODE || "").toLowerCase() === "full";
  const hasCache = Boolean(previousCache);
  const publicReady = isPublishedOutputPresent(previousCache ? previousCache.publishedFileCount : undefined);
  const baseTemplateChanged =
    diff.changed.includes(baseTemplatePath) || diff.deleted.includes(baseTemplatePath);
  const headerOrFooterChanged =
    diff.changed.includes(headerPath) ||
    diff.changed.includes(footerPath) ||
    diff.deleted.includes(headerPath) ||
    diff.deleted.includes(footerPath);

  const requiresFullBuild = forceFullBuild || !hasCache || !publicReady || baseTemplateChanged || buildScriptChanged;

  if (requiresFullBuild && !forceFullBuild) {
    const reasons = [];
    if (!hasCache) {
      reasons.push("no build cache");
    }
    if (!publicReady) {
      reasons.push("published output missing or incomplete");
    }
    if (baseTemplateChanged) {
      reasons.push("layouts/base.html changed");
    }
    if (buildScriptChanged) {
      reasons.push("build.js changed");
    }
    console.log(`[INFO] Full build required: ${reasons.join(", ")}.`);
  }

  if (requiresFullBuild) {
    regenerateSitemap();
  } else {
    updateSitemapIncremental(diff.changed, diff.deleted);
  }

  const contentResult = requiresFullBuild
    ? runFullBuild()
    : runIncrementalBuild(diff.changed, diff.deleted, {
        forceGlobalHtmlOptimization: headerOrFooterChanged
      });

  const modeLabel = requiresFullBuild ? "full" : "differential";
  writeBuildManifest(contentResult);
  saveBuildCache(currentHashes, modeLabel, collectFilesRecursive(PUBLIC_DIR).length);

  console.log(
    `Build complete (${modeLabel}). Rendered ${contentResult.pageCount} page(s) from roadmap root.`
  );
  console.log(
    "Validation is a separate step: run `npm run check` (or `./run.sh check`) to verify the generated public/ folder."
  );
}

main();

