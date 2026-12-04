#!/usr/bin/env python3
"""Update ?v= cache-busting query strings for all local CSS/JS imports across HTML files."""
import re
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HTML_FILES = ["index.html", "store.html", "cart.html", "account.html", "hub.html", "seller.html"]
VERSION = time.strftime("%Y%m%d%H%M")

PATTERN = re.compile(
    r'((?:href|src)=["\'])(?!https?:|//|data:)([^"\']+\.(?:css|js))(?:\?v=[^"\']*)?(["\'])'
)

for name in HTML_FILES:
    path = ROOT / name
    if not path.exists():
        continue
    text = path.read_text(encoding="utf-8")
    updated = PATTERN.sub(rf"\g<1>\g<2>?v={VERSION}\g<3>", text)
    if updated != text:
        path.write_text(updated, encoding="utf-8")
        print(f"Updated {name} -> ?v={VERSION}")
    else:
        print(f"No changes in {name}")
