#!/usr/bin/env python3
"""`npm run check` helper — verify GENERATED output in public/.

Checks (fail the run):
- Every public/roadmap/**/data/*.json parses and is hierarchical.
- Every full HTML page under public/roadmap and public/projects contains
  exactly one <footer> (build-time injection integrity).
- Every full HTML page is readable and properly closed.

Prerequisite: `npm run build` must have produced public/.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from validation_lib import read_text, sidebar_issues, validate_json_syntax  # noqa: E402

PUBLIC_DIR = ROOT / "public"
FOOTER_RE = re.compile(r"<footer\b", re.IGNORECASE)
FOOTER_SCOPES = [PUBLIC_DIR / "roadmaps", PUBLIC_DIR / "projects"]
CANONICAL_RE = re.compile(
    r'<link\b[^>]*\brel\s*=\s*["\']canonical["\'][^>]*\bhref\s*=\s*["\']([^"\']+)["\'][^>]*>',
    re.IGNORECASE,
)
JSONLD_RE = re.compile(
    r'<script\b[^>]*\btype\s*=\s*["\']application/ld\+json["\'][^>]*>([\s\S]*?)</script>',
    re.IGNORECASE,
)
ROBOTS_NOINDEX_RE = re.compile(
    r'<meta\b[^>]*\bname\s*=\s*["\']robots["\'][^>]*\bcontent\s*=\s*["\'][^"\']*noindex',
    re.IGNORECASE,
)

failures: list[str] = []
warnings: list[str] = []


def fail(msg: str) -> None:
    failures.append(msg)
    print(f"[FAIL] {msg}")


def warn(msg: str) -> None:
    warnings.append(msg)
    print(f"[WARN] {msg}")


def check_json(path: Path) -> None:
    rel = path.relative_to(ROOT).as_posix()
    err, data = validate_json_syntax(read_text(path))
    if err:
        fail(f"{rel}: {err}")
        return
    if "/data/" in rel:
        for level, msg in sidebar_issues(data, rel):
            warn(msg) if level == "warn" else fail(msg)


def check_html(path: Path) -> None:
    rel = path.relative_to(ROOT).as_posix()
    text = read_text(path)
    if "<html" not in text.lower():
        return  # fragment
    if "</html>" not in text.lower():
        fail(f"{rel}: missing closing </html> tag")
    if any(path.is_relative_to(scope) for scope in FOOTER_SCOPES):
        footer_count = len(FOOTER_RE.findall(text))
        if footer_count != 1:
            fail(f"{rel}: expected exactly one <footer> (found {footer_count})")

        is_demo = "/demo/" in rel
        is_redirect = 'http-equiv="refresh"' in text.lower() or "http-equiv='refresh'" in text.lower()
        is_noindex = bool(ROBOTS_NOINDEX_RE.search(text))
        if not is_demo and not is_redirect and not is_noindex:
            canonical_match = CANONICAL_RE.search(text)
            if not canonical_match:
                fail(f"{rel}: missing <link rel=\"canonical\">")
            else:
                canonical_href = canonical_match.group(1)
                if not canonical_href.startswith("https://sagecode.org/") or not canonical_href.endswith("/"):
                    fail(f"{rel}: canonical URL must start with https://sagecode.org/ and end with '/' (got {canonical_href})")

            jsonld_matches = JSONLD_RE.findall(text)
            if not jsonld_matches:
                fail(f"{rel}: missing application/ld+json structured data")
            else:
                for idx, raw_json in enumerate(jsonld_matches, start=1):
                    try:
                        json.loads(raw_json)
                    except json.JSONDecodeError as exc:
                        fail(f"{rel}: invalid JSON-LD block #{idx} ({exc})")


def check_sitemap() -> None:
    sitemap_path = PUBLIC_DIR / "sitemap.xml"
    if not sitemap_path.is_file():
        fail("public/sitemap.xml: missing generated sitemap")
        return
    sitemap_text = read_text(sitemap_path)
    demo_urls = re.findall(r"<loc>([^<]*/demo/[^<]*)</loc>", sitemap_text, re.IGNORECASE)
    if demo_urls:
        fail(f"public/sitemap.xml: contains {len(demo_urls)} /demo/ URL(s) (e.g., {demo_urls[0]})")


def main() -> int:
    if not PUBLIC_DIR.exists():
        print("public/ not found. Run `npm run build` first.")
        return 1

    print("Verifying generated output in public/...")
    checked = 0

    for path in sorted(PUBLIC_DIR.rglob("*.json")):
        check_json(path)
        checked += 1
    for path in sorted(PUBLIC_DIR.rglob("*.html")):
        check_html(path)
        checked += 1
    check_sitemap()

    print(f"Checked {checked} generated file(s).")

    if failures:
        print(f"\n{len(failures)} public check failure(s) found.")
        return 1
    if warnings:
        print(f"\n{len(warnings)} content warning(s) — see above.")
    print("All public checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
