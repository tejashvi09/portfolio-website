"""Render builds/index.html from builds/builds.json.

    python _tools/render_builds.py

builds.json is public (this repo is public), so it only ever holds what has been revealed:
shipped builds, at most one "building" (today's) and one "next". The full plan stays private, off GitHub.

Each build lives in its own repository and carries the GitHub topic "100-builds".
Each build also needs an animated cover: builds/covers/<cover>.svg, with its CSS in style.css
("100 Builds covers"). The script refuses to render a build without one.
It also rewrites the 100 Builds card on the home page (between the builds:teaser markers).
Day-to-day:
  - start of a build day: set today's build to "building" and add the following one as "next"
  - when it ships:        set it to "shipped" and fill in "date", "repo", and optionally "demo" and "notes"
Folders starting with "_" are not published by GitHub Pages.
"""
import html, json, pathlib, re
from datetime import date

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "builds" / "builds.json"
PAGE = ROOT / "builds" / "index.html"
USER = "tejashvi09"
ALL_REPOS = f"https://github.com/search?q=user%3A{USER}+topic%3A100-builds&type=repositories"


def code(s):
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", s)


def e(s):
    return html.escape(str(s), quote=True)


def links(b):
    parts = []
    if b.get("demo"): parts.append(f'<a href="{e(b["demo"])}" target="_blank" rel="noopener">Live demo</a>')
    if b.get("repo"): parts.append(f'<a href="{e(b["repo"])}" target="_blank" rel="noopener">Code</a>')
    if b.get("notes"): parts.append(f'<a href="{e(b["notes"])}">Notes</a>')
    return f'<span class="b-links">{" · ".join(parts)}</span>' if parts else ""


def chips(b):
    return "".join(f"<li>{e(a)}</li>" for a in b.get("areas", []))


COVERS = ROOT / "builds" / "covers"


def cover(b, indent):
    """Every revealed build has an animated cover: builds/covers/<cover>.svg, styled in style.css."""
    svg = (COVERS / f"{b['cover']}.svg").read_text(encoding="utf-8").strip()
    pad = " " * indent
    return f'{pad}<div class="cover">\n' + "\n".join(pad + "    " + line for line in svg.splitlines()) + f"\n{pad}</div>"


def feature(b, label, cls, wide):
    """Big card for the build in progress or the one up next."""
    return f"""            <article class="card project b-feature {cls}{' wide' if wide else ''} reveal">
{cover(b, 16)}
                <div class="project-body">
                    <p class="b-feature-label"><span class="dot" aria-hidden="true"></span>{label}</p>
                    <p class="b-feature-num">#{b['n']:03d}</p>
                    <h2>{e(b['name'])}</h2>
                    <p>{code(e(b.get('desc', '')))}</p>
                    <div class="b-meta"><ul class="b-areas">{chips(b)}</ul><span class="b-stack">{e(b.get('stack', ''))}</span>{links(b)}</div>
                </div>
            </article>"""


def card(b):
    title = e(b["name"])
    href = b.get("notes") or b.get("repo")
    if href:
        title = f'<a href="{e(href)}">{title}</a>'
    return f"""                <article class="card project b-card reveal" data-areas="{e(' '.join(b.get('areas', [])))}">
{cover(b, 20)}
                    <div class="project-body">
                        <p class="kicker">#{b['n']:03d} · Shipped {e(b.get('date', ''))}</p>
                        <h3>{title}</h3>
                        <p>{code(e(b.get('desc', '')))}</p>
                        <div class="b-meta"><ul class="b-areas">{chips(b)}</ul><span class="b-stack">{e(b.get('stack', ''))}</span>{links(b)}</div>
                    </div>
                </article>"""


def teaser(data):
    """The 100 Builds card on the home page, kept in sync between the builds:teaser markers in index.html."""
    builds = data["builds"]
    shipped = [b for b in builds if b["status"] == "shipped"]
    focus = next((b for b in builds if b["status"] == "building"), None)
    label = "Building today"
    if not focus:
        focus, label = next((b for b in builds if b["status"] == "next"), None), "Up next"
    if not focus and shipped:
        focus, label = max(shipped, key=lambda b: b["n"]), "Latest build"
    dots = "".join('<i class="on"></i>' if i < len(shipped) else "<i></i>" for i in range(data["total"]))
    head = f'{label}: #{focus["n"]:03d} {e(focus["name"])}' if focus else "100 Builds"
    body = code(e(focus.get("desc", ""))) if focus else ""
    return f"""                <div class="card project wide builds-teaser reveal">
{cover(focus, 20) if focus else ''}
                    <div class="project-body">
                        <p class="kicker">Series · one project every weekday · {len(shipped)} of {data['total']} shipped</p>
                        <h4><a href="builds/">{head}</a></h4>
                        <p>{body}</p>
                        <div class="b-dots" aria-hidden="true">{dots}</div>
                        <a class="cta" href="builds/">Follow the builds<svg class="ic" aria-hidden="true"><use href="#i-right"/></svg></a>
                    </div>
                </div>"""


def render(data):
    total = data["total"]
    builds = data["builds"]
    shipped = sorted((b for b in builds if b["status"] == "shipped"), key=lambda b: -b["n"])
    building = next((b for b in builds if b["status"] == "building"), None)
    upnext = next((b for b in builds if b["status"] == "next"), None)
    started = date.today() >= date.fromisoformat(data["start"]) or bool(shipped)
    pct = round(len(shipped) / total * 100)

    status_line = f"{len(shipped)} of {total} shipped" if started else "Starts Monday 28 December 2026"
    alone = not (building and upnext)
    features = "\n".join(x for x in [
        feature(building, "Building today", "is-building", alone) if building else "",
        feature(upnext, "Up next", "is-next", alone) if upnext else "",
    ] if x)

    if shipped:
        areas = sorted({a for b in shipped for a in b.get("areas", [])})
        filters = "".join(f'<button class="b-filter" data-area="{e(a)}" aria-pressed="false">{e(a)}</button>' for a in areas)
        filter_bar = f"""            <div class="b-filters" role="toolbar" aria-label="Filter by area">
                <button class="b-filter" data-area="" aria-pressed="true">All</button>{filters}
            </div>""" if len(areas) > 1 else ""
        shipped_html = f"""        <section class="b-shipped" aria-label="Shipped builds">
            <h2 class="b-section-title">Shipped</h2>
{filter_bar}
            <div class="b-grid">
{chr(10).join(card(b) for b in shipped)}
            </div>
        </section>"""
    else:
        shipped_html = """        <section class="b-shipped" aria-label="Shipped builds">
            <h2 class="b-section-title">Shipped</h2>
            <p class="b-empty card">Nothing shipped yet. The first build lands on Monday 28 December.</p>
        </section>"""

    return f"""<!DOCTYPE html>
<html lang="en" data-theme="cosmos">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>100 Builds · Tejashvi Tiwari</title>
    <meta name="description" content="One working project every weekday, 100 in total: security tools, AI and data science, algorithms, systems and full-stack, each in its own repository.">
    <meta name="theme-color" content="#06071a">
    <link rel="canonical" href="https://tejashvitiwari.com/builds/">
    <link rel="icon" href="../favicon.svg" type="image/svg+xml">
    <meta property="og:type" content="website">
    <meta property="og:title" content="100 Builds · Tejashvi Tiwari">
    <meta property="og:description" content="One working project every weekday, 100 in total, each in its own repository.">
    <meta property="og:url" content="https://tejashvitiwari.com/builds/">
    <meta property="og:image" content="https://tejashvitiwari.com/og.png">
    <meta name="twitter:card" content="summary_large_image">
    <script>document.documentElement.classList.add("js"); try {{ var t = localStorage.getItem("theme-choice"); if (t) document.documentElement.dataset.theme = t; }} catch (e) {{}}</script>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="../style.css">
</head>
<body>
    <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
    <canvas id="bg" aria-hidden="true"></canvas>
    <canvas id="life" aria-hidden="true"></canvas>
    <div class="spotlight" aria-hidden="true"></div>

    <!-- Generated by _tools/render_builds.py from builds/builds.json. Edit the JSON, not this file. -->
    <main class="page page-wide">
        <div class="page-top">
            <a class="back" href="../">← Tejashvi Tiwari</a>
            <div class="theme-picker down">
                <button class="theme-btn" aria-expanded="false" aria-haspopup="true">Theme · <b class="theme-name">Cosmos</b><svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg></button>
                <div class="theme-menu" role="menu" aria-label="Colour theme" hidden>
                    <button class="theme-opt" role="menuitemradio" data-set-theme="blossom"><span class="prev prev-blossom"></span>Blossom</button>
                    <button class="theme-opt" role="menuitemradio" data-set-theme="midnight"><span class="prev prev-midnight"></span>Midnight</button>
                    <button class="theme-opt" role="menuitemradio" data-set-theme="cosmos"><span class="prev prev-cosmos"></span>Cosmos</button>
                </div>
            </div>
        </div>

        <header class="cs-hero">
            <p class="kicker">Series · Weekdays · Dec 2026 – May 2027</p>
            <h1><span class="name-grad">100 Builds</span></h1>
            <p class="lede">One working project every weekday: security tools, AI and data science, algorithms, low-level design, systems and full-stack. Each build gets its own repository, with tests where they make sense and notes on what I learned. What comes next stays a surprise until it's up next.</p>
            <div class="b-progress card" role="group" aria-label="Progress">
                <div class="b-count"><strong>{len(shipped)}</strong><span>/ {total}</span></div>
                <div class="b-bar-wrap">
                    <p class="b-status-line">{e(status_line)}</p>
                    <div class="b-bar" role="progressbar" aria-valuemin="0" aria-valuemax="{total}" aria-valuenow="{len(shipped)}"><i style="width:{pct}%"></i></div>
                    <div class="b-dots" aria-hidden="true">{''.join('<i class="on"></i>' if i < len(shipped) else '<i></i>' for i in range(total))}</div>
                </div>
            </div>
        </header>

        <div class="b-features">
{features}
        </div>

{shipped_html}

        <footer class="page-foot">
            <a class="back" href="../">← Back to the portfolio</a>
            <a class="cta" href="{ALL_REPOS}" target="_blank" rel="noopener" style="margin-top:0">All build repositories<svg class="ic" aria-hidden="true"><use href="#i-right-cs"/></svg></a>
        </footer>
    </main>

    <svg width="0" height="0" style="position:absolute" aria-hidden="true">
        <symbol id="i-right-cs" viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></symbol>
    </svg>
    <script src="../script.js"></script>
</body>
</html>
"""


if __name__ == "__main__":
    data = json.loads(DATA.read_text(encoding="utf-8"))
    revealed = [b for b in data["builds"] if b["status"] in ("building", "next")]
    assert sum(b["status"] == "building" for b in data["builds"]) <= 1, "only one build can be in progress"
    assert sum(b["status"] == "next" for b in data["builds"]) <= 1, "only one build can be up next"
    assert all(b["status"] in ("shipped", "building", "next") for b in data["builds"]), "builds.json is public: no planned builds"
    missing = [b["name"] for b in data["builds"] if not b.get("cover") or not (COVERS / f"{b['cover']}.svg").exists()]
    assert not missing, f"every build needs an animated cover in builds/covers/: {missing}"
    PAGE.write_text(render(data), encoding="utf-8")
    home = ROOT / "index.html"
    s = home.read_text(encoding="utf-8")
    start, end = "<!-- builds:teaser:start -->", "<!-- builds:teaser:end -->"
    assert s.count(start) == 1 and s.count(end) == 1, "index.html needs the builds:teaser markers"
    a, b = s.index(start) + len(start), s.index(end)
    home.write_text(s[:a] + "\n" + teaser(data) + "\n                " + s[b:], encoding="utf-8")
    shipped = sum(b["status"] == "shipped" for b in data["builds"])
    print(f"rendered {PAGE.relative_to(ROOT)}: {shipped} shipped, {len(revealed)} in progress/next")
