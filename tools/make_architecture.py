"""Generate docs/architecture.svg and docs/architecture.png (system diagram)."""
import os

os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.sysroot/usr/lib/x86_64-linux-gnu")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1200, 700

SANS = "'Noto Sans CJK KR', sans-serif"
MONO = "'Noto Sans Mono CJK KR', monospace"
SERIF = "'Noto Serif CJK KR', Georgia, serif"


def box(x, y, w, h, fill="#fffdf7", stroke="#d9cfba", rx=14, dash=None, sw=1.5):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>'


def txt(x, y, s, size=13, fill="#1d1c19", weight=400, font=SANS, anchor="start", ls=0):
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return (f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill}" text-anchor="{anchor}" letter-spacing="{ls}">{s}</text>')


parts = []
parts.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">')
parts.append('<defs>'
             '<marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
             '<path d="M0 0 L10 5 L0 10 z" fill="#2b3d59"/></marker>'
             '<marker id="ar2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
             '<path d="M0 0 L10 5 L0 10 z" fill="#c0392b"/></marker>'
             '</defs>')
parts.append(f'<rect width="{W}" height="{H}" fill="#f1ecdf"/>')

# header
parts.append(txt(40, 44, "JeonseGuard — system architecture", 26, "#101a2b", 800, SERIF))
parts.append(txt(40, 66, "Everything below happens inside one browser tab: no server, no API key, no request after page load.", 13.5, "#6c6557"))
parts.append(box(880, 20, 286, 40, "#101a2b", "#101a2b", 999))
parts.append(txt(1023, 45, "● 100% on-device · 0 network calls", 13, "#cfe8d9", 700, SANS, "middle"))

# browser container
parts.append(box(30, 88, 1140, 416, "#fffdf7", "#c9bda3", 18, sw=2))
parts.append(txt(50, 112, "BROWSER TAB — static site on GitHub Pages (index.html + style.css + src/*.js)", 12, "#6c6557", 800, SANS, "start", 1.2))

# inputs
inputs = [
    (50, "① Registry text", "등기사항전부증명서 (표제부 · 갑구 · 을구)", "#25597f"),
    (432, "② Deal numbers", "시세 · 보증금 · 지역 · 주택 유형 · 단계", "#25597f"),
    (814, "③ Special clauses", "계약서 특약사항 문장들", "#25597f"),
]
for x, title, sub, col in inputs:
    parts.append(box(x, 126, 356, 66, "#f3f8fd", "#b8cee0", 12))
    parts.append(txt(x + 16, 152, title, 15, "#1c3f5e", 800))
    parts.append(txt(x + 16, 174, sub, 12.5, "#4a5a6e"))

# arrows inputs -> engines
for x in (228, 610, 992):
    parts.append(f'<line x1="{x}" y1="192" x2="{x}" y2="216" stroke="#2b3d59" stroke-width="2" marker-end="url(#ar)"/>')

# engines
engines = [
    (50, "Registry reader", "deterministic information extraction", "#2b3d59", [
        "split 표제부 / 갑구 / 을구 (tolerant to copy-paste)",
        "ownership timeline · transfers · recent-transfer flag",
        "mortgages, 전세권, 임차권등기, seizure, trust",
        "Korean amount parser: 금일억팔천만원 → 180,000,000",
        "every value keeps its source line as evidence",
    ]),
    (432, "Clause classifier", "LEARNED AI · multinomial logistic regression", "#96251b", [
        "4,096-bucket FNV-1a hashing, word unigrams + char 2-grams",
        "11 classes: safe + 10 risk types (R1–R10)",
        "class-balanced Adam · L2 λ = 1e-3 · weights baked in JS",
        "5-fold grouped CV: risky/safe F1 0.82, macro-F1 0.66",
        "28 unseen probes: 24/28 exact · token-level evidence",
    ]),
    (814, "Risk engine", "transparent additive log-odds model", "#1e6a50", [
        "13 evidence features → logit → 0–99 score + band",
        "HUG 반환보증 checklist (9 items, 2025-07 criteria)",
        "small-tenant priority repayment (지역별 최우선변제)",
        "forced-sale stress test: 0, −10, −20, −30, −40%",
        "each factor's log-odds contribution shown as a bar",
    ]),
]
for x, title, sub, col, bullets in engines:
    parts.append(box(x, 222, 356, 214, "#fffdf7", col, 14, sw=2))
    parts.append(f'<rect x="{x}" y="222" width="356" height="46" rx="14" fill="{col}"/>')
    parts.append(f'<rect x="{x}" y="254" width="356" height="14" fill="{col}"/>')
    parts.append(txt(x + 16, 247, title, 16, "#fffdf7", 800))
    parts.append(txt(x + 16, 265, sub, 10.5, "#e9e2d2", 600, SANS, "start", 0.6))
    for i, b in enumerate(bullets):
        parts.append(txt(x + 18, 296 + i * 27, "• " + b, 12.5, "#2a2a26"))
    # arrow down to outputs
    parts.append(f'<line x1="{x + 178}" y1="436" x2="{x + 178}" y2="456" stroke="#2b3d59" stroke-width="2" marker-end="url(#ar)"/>')

# outputs strip
parts.append(box(50, 462, 1100, 34, "#101a2b", "#101a2b", 10))
outs = ["Risk score 0–99", "KPI ratios", "HUG verdict", "Factor bars", "Clause cards + fixes", "Stress table", "Action checklist"]
widths = [130, 96, 108, 96, 150, 96, 130]
x = 70
for o, w in zip(outs, widths):
    parts.append(txt(x, 484, o, 12.5, "#f4efe4", 700))
    parts.append(txt(x + w - 22, 484, "·", 12.5, "#d8b36a", 700))
    x += w + 24

# offline training strip
parts.append(box(30, 528, 1140, 146, "#fbf8f1", "#c9bda3", 18, dash="8 6", sw=2))
parts.append(txt(52, 556, "OFFLINE TRAINING PIPELINE — reproducible from the repository (tools/)", 12, "#6c6557", 800, SANS, "start", 1.2))
steps = [
    (52, "tools/corpus_build.py", ["1,373 Korean clauses written for", "this project · 268 template families", "10 risk types + 96 safe groups", "synonym variants stay in-group"]),
    (318, "tools/train.py", ["grouped 5-fold CV (no template", "straddles train/test)", "Adam, full batch, 700 iters", "grid over hashing buckets & L2"]),
    (584, "src/model-weights.js", ["289 KB weight table exported", "as plain JavaScript", "inference = one dot product", "per class, in the browser"]),
    (850, "tools/check.py", ["Playwright smoke test walks all", "3 cases + EN toggle", "fails on console errors, NaN,", "external requests, overflow"]),
]
for x, head, lines in steps:
    parts.append(txt(x, 584, head, 13.5, "#101a2b", 800, MONO))
    for i, ln in enumerate(lines):
        parts.append(txt(x, 604 + i * 17, ln, 11.5, "#5a5447"))
for x in (286, 552, 818):
    parts.append(f'<line x1="{x}" y1="596" x2="{x + 26}" y2="596" stroke="#c0392b" stroke-width="2.2" marker-end="url(#ar2)"/>')

# arrow from training to classifier
parts.append(f'<path d="M 610 528 L 610 506 L 610 484" stroke="none"/>')
parts.append(f'<path d="M 610 528 L 610 500 L 610 440" fill="none" stroke="#c0392b" stroke-width="2.4" stroke-dasharray="6 4" marker-end="url(#ar2)"/>')
parts.append(txt(622, 520, "weights baked into the page (no model download)", 11.5, "#96251b", 700))

parts.append("</svg>")
svg = "\n".join(parts)

svg_path = os.path.join(ROOT, "docs", "architecture.svg")
with open(svg_path, "w", encoding="utf-8") as f:
    f.write(svg)

html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;width:{W}px;height:{H}px;overflow:hidden;background:#f1ecdf}}
</style></head><body>{svg}</body></html>"""
hn = os.path.join(ROOT, "docs", "_arch.html")
with open(hn, "w", encoding="utf-8") as f:
    f.write(html)

from playwright.sync_api import sync_playwright  # noqa: E402
with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
    pg.goto("file://" + hn)
    pg.wait_for_timeout(400)
    png = os.path.join(ROOT, "docs", "architecture.png")
    pg.screenshot(path=png)
    b.close()
os.remove(hn)
print("wrote", svg_path, png)
