#!/usr/bin/env python3
"""
Advanced XML Sitemap Generator for Sage-Code SCL
Generates SEO-optimized sitemaps with proper priority and changefreq values
Excludes template files, drafts, and non-indexable pages

Modes:
  full (default) : scan the whole source tree and rewrite sitemap.xml
  --update       : apply a diff (changed/deleted HTML files) to the existing
                   sitemap.xml, touching only the affected entries
"""

import argparse
import os
import re
import subprocess
import xml.etree.ElementTree as ET
from datetime import datetime
from urllib.parse import urljoin

# Configuration
BASE_URL = "https://sagecode.org"
OUTPUT_FILE = "sitemap.xml"
SOURCE_DIR = "./"
EXCLUDE_LIST_FILE = "sitemap_exclude.txt"

# Files and patterns to exclude from sitemap
EXCLUDE_PATTERNS = {
    "template.html",           # Template files
    "topic_template.html",     # Topic template
    "roadmap_template.html",   # Roadmap template
    "template.json",           # JSON templates
    "-content.html",           # Content fragment files
    "/components/",            # Non-route components folder
    "/layouts/",               # Shared HTML partials (not standalone pages)
    "/demo/",                  # Runnable demo snippets (not standalone search pages)
    "index.html" if os.path.exists("components") else None,  # components/index if exists
    # Add specific drafting/WIP pages if needed
}

# Remove None entries
EXCLUDE_PATTERNS = {p for p in EXCLUDE_PATTERNS if p}

# Used by has_noindex_meta(): a bare <meta ...> tag, then its attributes. Both
# must be parsed rather than matched as one pattern because attribute order is
# free in HTML: `content` may legally precede `name`.
META_TAG_RE = re.compile(r"<meta\b[^>]*>", re.IGNORECASE)
ATTRIBUTE_RE = re.compile(r"([a-zA-Z-]+)\s*=\s*[\"']([^\"']*)[\"']")

# URL priority and change frequency rules based on path patterns
# Organized by actual Sage-Code SCL structure: /roadmaps/<track>/<topic>
URL_PATTERNS = {
    # Homepage - highest priority
    "index.html": {"priority": 1.0, "changefreq": "weekly"},
    
    # Main roadmap hub - very high priority
    "/roadmaps/": {"priority": 0.95, "changefreq": "weekly"},
    "/roadmaps/index": {"priority": 0.95, "changefreq": "weekly"},
    
    # Roadmap track hubs (learning paths) - high priority
    "/roadmaps/cse/": {"priority": 0.9, "changefreq": "monthly"},
    "/roadmaps/": {"priority": 0.9, "changefreq": "monthly"},
    "/roadmaps/dsa/": {"priority": 0.9, "changefreq": "monthly"},
    "/roadmaps/dba/": {"priority": 0.9, "changefreq": "monthly"},
    "/roadmaps/dsl/": {"priority": 0.9, "changefreq": "monthly"},
    "/roadmaps/hpc/": {"priority": 0.8, "changefreq": "monthly"},
    "/roadmaps/tek/": {"priority": 0.8, "changefreq": "monthly"},
    "/roadmaps/sml/": {"priority": 0.8, "changefreq": "monthly"},
    "/roadmaps/osd/": {"priority": 0.8, "changefreq": "monthly"},
    
    # Popular programming languages (topics)
    "/roadmaps/python/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/javascript/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/svelte/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/react/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/typescript/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/rust/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/go/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/java/": {"priority": 0.8, "changefreq": "monthly"},
    "/roadmaps/cpp/": {"priority": 0.8, "changefreq": "monthly"},
    "/roadmaps/csharp/": {"priority": 0.8, "changefreq": "monthly"},
    
    # Core CSE topics
    "/roadmaps/cse/": {"priority": 0.9, "changefreq": "monthly"},
    
    # Standard DSA topics
    "/roadmaps/dsa/": {"priority": 0.9, "changefreq": "monthly"},
    
    # Database and infrastructure topics
    "/roadmaps/dba/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/hpc/": {"priority": 0.8, "changefreq": "monthly"},
    "/roadmaps/osd/": {"priority": 0.8, "changefreq": "monthly"},
    
    # Topic index pages - medium-high priority
    "/roadmaps/": {"priority": 0.85, "changefreq": "monthly"},
    "/roadmaps/html/": {"priority": 0.8, "changefreq": "monthly"},
    "/roadmaps/css/": {"priority": 0.8, "changefreq": "monthly"},
    "/roadmaps/script/": {"priority": 0.8, "changefreq": "monthly"},
    
    # Projects - medium priority
    "/projects/": {"priority": 0.8, "changefreq": "monthly"},
    "/projects/bee/": {"priority": 0.75, "changefreq": "yearly"},
    "/projects/eve/": {"priority": 0.75, "changefreq": "yearly"},
    "/projects/maj/": {"priority": 0.75, "changefreq": "yearly"},
    
    # Community section - medium priority
    "/community/": {"priority": 0.75, "changefreq": "monthly"},
    "/services/": {"priority": 0.75, "changefreq": "monthly"},
    
    # Utility pages - low priority
    "/legal": {"priority": 0.5, "changefreq": "yearly"},
    "/manifesto": {"priority": 0.5, "changefreq": "yearly"},
}


def should_exclude(file_path, relative_path, url):
    """Check if file should be excluded from sitemap"""
    
    # Exclude sitemap and robots files
    if file_path.endswith(("sitemap.xml", "robots.txt")):
        return True

    # Exclude pages that ask search engines to stay away. A sitemap entry for a
    # `noindex` URL is a contradictory signal, so the community contributor
    # profiles (/community/vcp/<member>.html) must never be advertised here.
    if file_path.endswith(".html") and has_noindex_meta(file_path):
        return True

    # Exclude template files and demo snippets (normalized to forward slashes)
    norm_rel = "/" + relative_path.replace("\\", "/").lstrip("./")
    for exclude_pattern in EXCLUDE_PATTERNS:
        if exclude_pattern in norm_rel or exclude_pattern in url:
            return True
    
    # Exclude files in excluded directories
    if "/node_modules/" in relative_path or "/__pycache__/" in relative_path:
        return True
    
    # Exclude via custom file
    if os.path.exists(EXCLUDE_LIST_FILE):
        with open(EXCLUDE_LIST_FILE, "r") as f:
            for line in f:
                pattern = line.strip()
                if pattern and pattern in url:
                    return True
    
    # Exclude hidden files/directories
    if "/.git" in relative_path or "/." in relative_path:
        return True
    
    # Exclude old structure routes that don't exist in current build
    old_routes = [
        "/engineering/",
        "/programming/",
        "/concepts/",
        "/paradigms/",
        "/structures/",
        "/algorithms/",
        "/components/",
    ]
    
    for old_route in old_routes:
        if old_route in url:
            return True
    
    return False


def to_canonical_url(base_url, relative_path):
    """Map a repo-relative HTML path to its Vercel clean-URL + trailing-slash form."""
    norm = relative_path.replace("\\", "/").lstrip("./")
    if norm == "index.html":
        return base_url.rstrip("/") + "/"
    if norm.endswith("/index.html"):
        return base_url.rstrip("/") + "/" + norm[:-len("index.html")]
    if norm.endswith(".html"):
        return base_url.rstrip("/") + "/" + norm[:-len(".html")] + "/"
    return urljoin(base_url.rstrip("/") + "/", norm)


def get_priority_and_freq(url_path):
    """Determine priority and changefreq based on URL patterns"""
    if url_path.rstrip("/") == BASE_URL.rstrip("/"):
        return 1.0, "weekly"

    default_priority = 0.6
    default_freq = "monthly"
    
    # Check for exact and pattern matches (longer patterns first for specificity)
    sorted_patterns = sorted(URL_PATTERNS.keys(), key=len, reverse=True)
    for pattern in sorted_patterns:
        if pattern in url_path:
            settings = URL_PATTERNS[pattern]
            return settings["priority"], settings["changefreq"]
    
    return default_priority, default_freq


def has_noindex_meta(file_path):
    """Return True when a page declares `noindex` in its robots meta tag.

    The check reads only the document head (first 4 KB) because the robots tag
    must appear there; a page that repeats the word "noindex" in its body does
    not opt out of indexing. Files that cannot be read are treated as indexable
    so a permission problem never silently drops a real page from the sitemap.
    """
    try:
        with open(file_path, encoding="utf-8", errors="ignore") as f:
            head = f.read(4096)
    except OSError:
        return False

    for tag in META_TAG_RE.findall(head):
        attributes = {name.lower(): value for name, value in ATTRIBUTE_RE.findall(tag)}
        if attributes.get("name", "").lower() == "robots":
            return "noindex" in attributes.get("content", "").lower()

    return False


def build_git_lastmod_map(source_dir):
    """Build a map of repo-relative HTML paths to their latest git commit date (YYYY-MM-DD).

    Dirty or untracked working-tree files are omitted so callers fall back to
    filesystem mtime for uncommitted edits.
    """
    lastmod_map = {}
    dirty_paths = set()
    try:
        status_proc = subprocess.run(
            ["git", "-C", source_dir, "status", "--porcelain"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=15,
        )
        if status_proc.returncode == 0:
            for line in status_proc.stdout.splitlines():
                if len(line) > 3:
                    path_part = line[3:].strip().split(" -> ")[-1].strip('"')
                    dirty_paths.add(path_part.replace("\\", "/"))

        log_proc = subprocess.run(
            ["git", "-C", source_dir, "log", "--name-only", "--format=__DATE__%cs", "--", "*.html"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=30,
        )
        if log_proc.returncode != 0:
            return lastmod_map

        current_date = None
        for raw_line in log_proc.stdout.splitlines():
            line = raw_line.strip()
            if not line:
                continue
            if line.startswith("__DATE__"):
                current_date = line[len("__DATE__"):]
                continue
            if current_date and line.endswith(".html"):
                norm_path = line.replace("\\", "/")
                if norm_path not in dirty_paths and norm_path not in lastmod_map:
                    lastmod_map[norm_path] = current_date
    except Exception:
        return {}
    return lastmod_map


def get_last_modified(file_path, relative_path=None, git_lastmod_map=None):
    """Get latest git commit date (falling back to filesystem mtime)."""
    if relative_path and git_lastmod_map:
        norm_rel = relative_path.replace("\\", "/").lstrip("./")
        if norm_rel in git_lastmod_map:
            return git_lastmod_map[norm_rel]
    try:
        timestamp = os.path.getmtime(file_path)
        mod_date = datetime.fromtimestamp(timestamp)
        return mod_date.strftime("%Y-%m-%d")
    except Exception:
        return datetime.now().strftime("%Y-%m-%d")


def generate_sitemap(base_url, source_dir, output_file):
    """Generate comprehensive XML sitemap with SEO optimization"""
    
    # Dictionary to store unique URLs (avoid duplicates)
    urls_dict = {}
    git_lastmod_map = build_git_lastmod_map(source_dir)
    
    print("[*] Scanning for HTML files...")
    excluded_count = 0
    
    # Walk through all directories
    skip_dirs = {'node_modules', '__pycache__', '.git', 'public', 'layouts', 'scripts', 'agents', 'manual', 'tracking', 'api', 'demo'}
    for root, dirs, files in os.walk(source_dir):
        # Skip hidden directories and non-public folders
        dirs[:] = [d for d in dirs if not d.startswith('.') and d not in skip_dirs]
        
        for file in sorted(files):
            if file.endswith(".html"):
                file_path = os.path.join(root, file)
                relative_path = os.path.relpath(file_path, source_dir).replace("\\", "/")
                
                # Convert to canonical clean-URL format (matches Vercel cleanUrls + trailingSlash)
                url = to_canonical_url(base_url, relative_path)
                
                # Check if file should be excluded
                if should_exclude(file_path, relative_path, url):
                    excluded_count += 1
                    print(f"  [SKIP] {relative_path}")
                    continue
                
                # Skip duplicate URLs
                if url not in urls_dict:
                    priority, changefreq = get_priority_and_freq(url)
                    lastmod = get_last_modified(file_path, relative_path, git_lastmod_map)
                    
                    urls_dict[url] = {
                        "priority": priority,
                        "changefreq": changefreq,
                        "lastmod": lastmod
                    }
                    print(f"  [ADD]  {relative_path} (priority: {priority}, freq: {changefreq})")
    
    print(f"\n[+] Found {len(urls_dict)} valid URLs")
    print(f"[+] Excluded {excluded_count} files (templates, drafts, etc.)")
    
    # Generate XML content
    sitemap_content = '<?xml version="1.0" encoding="UTF-8"?>\n'
    sitemap_content += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n\n'
    
    # Sort URLs for consistent output
    for url in sorted(urls_dict.keys()):
        data = urls_dict[url]
        sitemap_content += '  <url>\n'
        sitemap_content += f'    <loc>{url}</loc>\n'
        sitemap_content += f'    <lastmod>{data["lastmod"]}</lastmod>\n'
        sitemap_content += f'    <changefreq>{data["changefreq"]}</changefreq>\n'
        sitemap_content += f'    <priority>{data["priority"]}</priority>\n'
        sitemap_content += '  </url>\n\n'
    
    sitemap_content += '</urlset>\n'
    
    # Write to file
    try:
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(sitemap_content)
        print(f"\n[OK] Sitemap successfully generated: {output_file}")
        print(f"[OK] Total URLs in sitemap: {len(urls_dict)}")
    except IOError as e:
        print(f"[ERROR] Error writing sitemap: {e}")


SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9"


def render_sitemap(urls_dict):
    """Render the url mapping to sitemap XML (sorted for stable diffs)."""
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '',
    ]
    for url in sorted(urls_dict.keys()):
        data = urls_dict[url]
        lines.append("  <url>")
        lines.append(f"    <loc>{url}</loc>")
        lines.append(f"    <lastmod>{data['lastmod']}</lastmod>")
        lines.append(f"    <changefreq>{data['changefreq']}</changefreq>")
        lines.append(f"    <priority>{data['priority']}</priority>")
        lines.append("  </url>")
        lines.append("")
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


def parse_existing_sitemap(output_file):
    """Parse an existing sitemap.xml into the urls_dict shape. Missing/broken
    files yield an empty dict so the caller can fall back to a full scan."""
    urls = {}
    if not os.path.exists(output_file):
        return urls
    try:
        tree = ET.parse(output_file)
    except ET.ParseError:
        return urls
    for url_el in tree.getroot().findall(f"{{{SITEMAP_NS}}}url"):
        loc = url_el.findtext(f"{{{SITEMAP_NS}}}loc")
        if not loc:
            continue
        urls[loc] = {
            "lastmod": url_el.findtext(f"{{{SITEMAP_NS}}}lastmod") or datetime.now().strftime("%Y-%m-%d"),
            "changefreq": url_el.findtext(f"{{{SITEMAP_NS}}}changefreq") or "monthly",
            "priority": url_el.findtext(f"{{{SITEMAP_NS}}}priority") or "0.6",
        }
    return urls


def update_sitemap(base_url, source_dir, output_file, changed, deleted):
    """Apply a source diff to the existing sitemap instead of rescanning the tree.

    changed/deleted are repo-relative HTML paths (forward slashes). Entries for
    deleted files are removed; changed files are re-evaluated against the
    exclusion rules and either refreshed or dropped. Anything else in the
    sitemap is left untouched.
    """
    urls_dict = parse_existing_sitemap(output_file)
    if not urls_dict and os.path.exists(output_file) is False:
        print("[!] No existing sitemap found; run a full build first.")
        return

    touched = 0
    git_lastmod_map = build_git_lastmod_map(source_dir) if changed else {}

    for rel_path in deleted:
        url = to_canonical_url(base_url, rel_path)
        if urls_dict.pop(url, None) is not None:
            touched += 1
            print(f"  [DEL]  {rel_path}")

    for rel_path in changed:
        file_path = os.path.join(source_dir, rel_path)
        url = to_canonical_url(base_url, rel_path)
        if not os.path.exists(file_path):
            # Changed on disk but gone now (e.g. renamed) - treat as deletion.
            if urls_dict.pop(url, None) is not None:
                touched += 1
                print(f"  [DEL]  {rel_path}")
            continue
        if should_exclude(file_path, rel_path, url):
            if urls_dict.pop(url, None) is not None:
                touched += 1
                print(f"  [DROP] {rel_path} (now excluded)")
            continue
        priority, changefreq = get_priority_and_freq(url)
        entry = {
            "priority": priority,
            "changefreq": changefreq,
            "lastmod": get_last_modified(file_path, rel_path, git_lastmod_map),
        }
        if urls_dict.get(url) != entry:
            urls_dict[url] = entry
            touched += 1
            print(f"  [UPD]  {rel_path} (priority: {priority}, freq: {changefreq})")

    if touched == 0:
        print("[OK] Sitemap already up to date; no changes needed.")
        return

    try:
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(render_sitemap(urls_dict))
        print(f"[OK] Sitemap updated in place: {output_file} ({touched} entr(ies) touched, {len(urls_dict)} total)")
    except IOError as e:
        print(f"[ERROR] Error writing sitemap: {e}")


def parse_csv_arg(value):
    if not value:
        return []
    return [item.strip() for item in value.split(",") if item.strip()]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="SEO XML Sitemap Generator - Sage-Code SCL")
    parser.add_argument("--update", action="store_true",
                        help="Incremental mode: apply --changed/--deleted diffs to the existing sitemap")
    parser.add_argument("--changed", default="",
                        help="Comma-separated repo-relative HTML paths that changed")
    parser.add_argument("--deleted", default="",
                        help="Comma-separated repo-relative HTML paths that were deleted")
    args = parser.parse_args()

    print("=" * 70)
    print("SEO XML Sitemap Generator - Sage-Code SCL")
    print("=" * 70)
    if args.update:
        update_sitemap(BASE_URL, SOURCE_DIR, OUTPUT_FILE,
                       parse_csv_arg(args.changed), parse_csv_arg(args.deleted))
    else:
        generate_sitemap(BASE_URL, SOURCE_DIR, OUTPUT_FILE)
    print("=" * 70)

