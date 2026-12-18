"""Render docs/thumbnail.png (1200x630) from tools/thumbnail.html."""
import os
import sys

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.sysroot/usr/lib/x86_64-linux-gnu")
from playwright.sync_api import sync_playwright  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
    pg.goto("file://" + os.path.join(ROOT, "tools", "thumbnail.html"))
    pg.wait_for_timeout(500)
    out = os.path.join(ROOT, "docs", "thumbnail.png")
    pg.screenshot(path=out)
    b.close()
print("wrote", out, os.path.getsize(out) // 1024, "KB")
