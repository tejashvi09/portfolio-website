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
  - when it ships:        set it to "shipped" and fill in "date" (ISO, 2026-12-28), "repo", "hard" and "learned"
                          (one line each, from the README), "ci" (the repo's test workflow file, e.g. "test.yml"),
                          and optionally "demo" and "notes"
  - on Fridays:           add {"week": N, "theme": "..."} to "weeks" for the week that just finished
It also draws builds/og.jpg (the link preview) and, if ../github-profile/README.md exists,
refreshes the 100 Builds block in the GitHub profile README (between the builds:start/end markers).
Folders starting with "_" are not published by GitHub Pages.
"""
import html, json, pathlib, re, sys
from datetime import date, timedelta

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "builds" / "builds.json"
PAGE = ROOT / "builds" / "index.html"
USER = "tejashvi09"
SITE = "https://tejashvitiwari.com"
OG = ROOT / "builds" / "og.jpg"
PROFILE = ROOT.parent / "github-profile" / "README.md"
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from tech import TECH, SPRITE_URL, brand   # noqa: E402  logos for stack names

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


def ci(b):
    """The live GitHub Actions badge for the build's test workflow. It goes red by itself if the tests break."""
    if not (b.get("ci") and b.get("repo")):
        return ""
    run = f"{b['repo']}/actions/workflows/{b['ci']}"
    return f'<a class="b-ci" href="{e(run)}" target="_blank" rel="noopener"><img src="{e(run)}/badge.svg" alt="Test status" height="20" loading="lazy"></a>'


def tech_name(name, tag="span", cls="b-tech"):
    """A stack name with its logo, if Simple Icons has one."""
    label = e(name)
    if name not in TECH:
        return f'<{tag} class="{cls}">{label}</{tag}>'
    slug, hexcode = TECH[name]
    colour = brand(hexcode)
    style = f' style="--brand:{colour}"' if colour else ""
    return f'<{tag} class="{cls} has-logo"{style}><svg class="ti" aria-hidden="true"><use href="{SPRITE_URL}#t-{slug}"/></svg>{label}</{tag}>'


def stack_chips(b):
    return "".join(tech_name(x.strip()) for x in b.get("stack", "").split(",") if x.strip())


def chips(b):
    return "".join(f"<li>{e(a)}</li>" for a in b.get("areas", []))


# Skill tracks: every area a build lists must belong to one of these. Only counts are public, never the plan.
TRACKS = {
    "Security": ["Security"],
    "AI & data science": ["AI", "Data science", "ML"],
    "Algorithms": ["Algorithms", "DSA"],
    "Low-level design": ["Design", "OOP"],
    "Systems": ["Systems", "Backend", "DevOps"],
    "Full-stack": ["Full-stack", "Web"],
}
AREA_TRACK = {a: t for t, areas in TRACKS.items() for a in areas}
TRACK_SCALE = 16   # pips per meter: a fixed visual scale, not a target


def weekdays(start, n):
    out, d = [], start
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d += timedelta(days=1)
    return out


def next_weekday(d):
    d += timedelta(days=1)
    while d.weekday() >= 5:
        d += timedelta(days=1)
    return d


def day(b):
    """Builds store their ship date as ISO (2026-12-28); pages show it as 28 Dec."""
    return date.fromisoformat(b["date"])


def short(d):
    return f"{d.day} {d:%b}"


def wrapups(data, shipped):
    """Friday wrap-ups: one line per finished week. Themes are added after the week is done, so nothing leaks early."""
    days = weekdays(date.fromisoformat(data["start"]), data["total"])
    done = {day(b) for b in shipped}
    rows = []
    for w in sorted(data.get("weeks", []), key=lambda w: w["week"]):
        week_days = days[(w["week"] - 1) * 5: w["week"] * 5]
        n = sum(d in done for d in week_days)
        rows.append(f'<li><b>Week {w["week"]}</b><span>{e(w["theme"])}</span><em>{n}/{len(week_days)} built</em></li>')
    return f'\n                    <ul class="b-weeks" aria-label="Weekly wrap-ups">{"".join(rows)}</ul>' if rows else ""


def calendar(data, shipped):
    """Every weekday of the series as a contribution-style grid: weeks are columns, Mon to Fri are rows.
    script.js marks today and the days already behind us."""
    days = weekdays(date.fromisoformat(data["start"]), data["total"])
    by_day = {}
    for b in shipped:
        by_day.setdefault(day(b), []).append(b)
    weeks = [days[i:i + 5] for i in range(0, len(days), 5)]
    months, last = [], None
    for i, w in enumerate(weeks):
        m = w[0].strftime("%b")
        if m != last:
            if months and i - months[-1][0] < 3:
                months.pop()   # a month with only a week or two would crowd the next label
            months.append((i, m))
            last = m
    months = [f'<span style="grid-column:{i + 1}">{m}</span>' for i, m in months]
    cells = []
    for d in days:
        iso, label = d.isoformat(), f"{d:%a} {short(d)}"
        if d in by_day:
            bs = by_day[d]
            names = ", ".join(f"#{b['n']:03d} {b['name']}" for b in bs)
            href = bs[0].get("demo") or bs[0].get("repo") or "#"
            cells.append(f'<a class="d on" data-d="{iso}" href="{e(href)}" target="_blank" rel="noopener" title="{e(label)} · {e(names)}" aria-label="{e(label)}: {e(names)}"></a>')
        else:
            cells.append(f'<i class="d" data-d="{iso}" title="{e(label)}"></i>')
    return f"""<div class="b-cal">
                        <div class="b-cal-months" aria-hidden="true">{''.join(months)}</div>
                        <div class="b-cal-body">
                            <div class="b-cal-days" aria-hidden="true"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span></div>
                            <div class="b-cal-grid">{''.join(cells)}</div>
                        </div>
                        <div class="b-cal-legend" aria-hidden="true"><span><i class="d on"></i>Built</span><span><i class="d today"></i>Today</span><span><i class="d"></i>Ahead</span></div>{wrapups(data, shipped)}
                    </div>"""


def tracks(shipped):
    counts = {t: 0 for t in TRACKS}
    for b in shipped:
        for t in {AREA_TRACK[a] for a in b.get("areas", [])}:
            counts[t] += 1
    rows = []
    for t, n in counts.items():
        pips = "".join('<i class="on"></i>' if i < n else "<i></i>" for i in range(TRACK_SCALE))
        rows.append(f'<li class="b-track{" on" if n else ""}"><span class="b-track-name">{e(t)}</span>'
                    f'<span class="b-track-bar" aria-hidden="true">{pips}</span>'
                    f'<span class="b-track-n">{n if n else "soon"}</span></li>')
    stack = []
    for b in sorted(shipped, key=lambda b: b["n"]):
        for s in b.get("stack", "").split(","):
            s = s.strip()
            if s and s not in stack:
                stack.append(s)
    stack_html = (f'<p class="b-stack-so-far"><span>Stack so far</span>{"".join(tech_name(x, "b", "b-tech") for x in stack)}</p>'
                  if stack else "")
    return f"""<div class="card b-tracks" role="group" aria-label="Skill tracks">
                <p class="b-panel-title">Skill tracks</p>
                <ul>{''.join(rows)}</ul>
                {stack_html}
            </div>"""


LOCK_SVG = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'


def locked(data, builds, shipped, building):
    """A teaser card for the first build that isn't public yet: no name, no area, just when it unlocks."""
    n = max((b["n"] for b in builds), default=0) + 1
    if n > data["total"]:
        return ""
    if building:
        base = date.today()
    elif shipped:
        base = max(day(b) for b in shipped)
    else:
        base = date.fromisoformat(data["start"]) - timedelta(days=1)
    reveal = next_weekday(base)
    junk = ["▒▒▒▒ ▒▒▒▒▒▒ ▒▒▒", "▒▒▒▒▒▒▒ ▒▒ ▒▒▒▒▒▒▒", "▒▒▒ ▒▒▒▒▒ ▒▒▒▒", "▒▒▒▒▒▒ ▒▒▒▒▒▒▒▒", "▒▒ ▒▒▒▒▒ ▒▒▒▒▒▒"]
    return f"""            <article class="card project b-locked reveal" aria-label="Build #{n:03d}, not revealed yet">
                <div class="cover b-lock-art" aria-hidden="true">
                    <div class="b-lock-junk">{''.join(f'<span>{j}</span>' for j in junk)}</div>
                    <div class="b-lock-badge">{LOCK_SVG}<span>Classified</span></div>
                </div>
                <div class="project-body">
                    <p class="b-feature-label is-locked">{LOCK_SVG}Locked</p>
                    <p class="b-feature-num">#{n:03d}</p>
                    <h2><span class="b-redact" aria-hidden="true">▒▒▒▒▒▒ ▒▒▒▒▒▒▒</span><span class="sr-only">Not revealed yet</span></h2>
                    <p>Name, idea and stack stay under wraps until it's up next.</p>
                    <p class="b-countdown" data-reveal="{reveal.isoformat()}">Unlocks {reveal:%a} {short(reveal)}</p>
                </div>
            </article>"""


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
                    <div class="b-meta"><ul class="b-areas">{chips(b)}</ul><span class="b-stack">{stack_chips(b)}</span>{links(b)}</div>
                </div>
            </article>"""


def notes(b):
    """The two lines a recruiter actually reads: what was hard, and what I took away."""
    rows = [(k, b[f]) for k, f in (("Hard part", "hard"), ("Learned", "learned")) if b.get(f)]
    if not rows:
        return ""
    inner = "".join(f'<div><dt>{k}</dt><dd>{code(e(v))}</dd></div>' for k, v in rows)
    return f'                        <dl class="b-notes">{inner}</dl>'


def card(b):
    title = e(b["name"])
    href = b.get("demo") or b.get("notes") or b.get("repo")
    if href:
        ext = ' target="_blank" rel="noopener"' if href.startswith("http") else ""
        title = f'<a class="b-card-link" href="{e(href)}"{ext}>{title}</a>'
    return f"""                <article class="card project b-card reveal" data-areas="{e(' '.join(b.get('areas', [])))}">
{cover(b, 20)}
                    <div class="project-body">
                        <p class="kicker">#{b['n']:03d} · Built {short(day(b))}</p>
                        <h3>{title}</h3>
                        <p>{code(e(b.get('desc', '')))}</p>
{notes(b)}
                        <div class="b-meta"><ul class="b-areas">{chips(b)}</ul><span class="b-stack">{stack_chips(b)}</span>{links(b)}{ci(b)}</div>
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
                        <p class="kicker">Series · one project every weekday · {len(shipped)} of {data['total']} built</p>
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

    status_line = f"{len(shipped)} of {total} built" if started else "Starts Monday 28 December 2026"
    cal_days = weekdays(date.fromisoformat(data["start"]), total)
    span_line = f"One every weekday · {short(cal_days[0])} to {short(cal_days[-1])} {cal_days[-1].year}"
    alone = not (building and upnext)
    features = "\n".join(x for x in [
        feature(building, "Building today", "is-building", alone) if building else "",
        feature(upnext, "Up next", "is-next", alone) if upnext else "",
        locked(data, builds, shipped, building),
    ] if x)

    if shipped:
        areas = sorted({a for b in shipped for a in b.get("areas", [])})
        filters = "".join(f'<button class="b-filter" data-area="{e(a)}" aria-pressed="false">{e(a)}</button>' for a in areas)
        filter_bar = f"""            <div class="b-filters" role="toolbar" aria-label="Filter by area">
                <button class="b-filter" data-area="" aria-pressed="true">All</button>{filters}
            </div>""" if len(areas) > 1 else ""
        shipped_html = f"""        <section class="b-shipped" aria-label="Built so far">
            <h2 class="b-section-title">Built so far</h2>
{filter_bar}
            <div class="b-grid">
{chr(10).join(card(b) for b in shipped)}
            </div>
        </section>"""
    else:
        shipped_html = """        <section class="b-shipped" aria-label="Built so far">
            <h2 class="b-section-title">Built so far</h2>
            <p class="b-empty card">Nothing built yet. The first build lands on Monday 28 December.</p>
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
    <meta property="og:image" content="{SITE}/builds/og.jpg?v={len(shipped)}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="100 Builds: {len(shipped)} of {total} built">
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
        </header>

        <div class="b-dash">
            <div class="b-progress card" role="group" aria-label="Progress">
                <div class="b-progress-head">
                    <div class="b-count"><strong>{len(shipped)}</strong><span>/ {total}</span></div>
                    <p class="b-status-line">{e(status_line)}<span>{e(span_line)}</span></p>
                </div>
                <div class="b-bar" role="progressbar" aria-label="Builds completed" aria-valuemin="0" aria-valuemax="{total}" aria-valuenow="{len(shipped)}"><i style="width:{pct}%"></i></div>
                {calendar(data, shipped)}
            </div>
            {tracks(shipped)}
        </div>

{shipped_html}

        <section class="b-ahead" aria-label="Coming up">
            <h2 class="b-section-title">Coming up</h2>
            <div class="b-features">
{features}
            </div>
        </section>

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


def font(names, size):
    from PIL import ImageFont
    for n in names:
        for d in ("C:/Windows/Fonts", "/usr/share/fonts/truetype/dejavu", "/Library/Fonts", "/System/Library/Fonts/Supplemental"):
            try:
                return ImageFont.truetype(f"{d}/{n}", size)
            except OSError:
                pass
    return ImageFont.load_default(size)


def og_image(data, shipped, upnext):
    """The link preview for /builds/: progress, the calendar and the latest build, redrawn on every render."""
    import random
    from PIL import Image, ImageDraw, ImageFilter
    W, H = 1200, 630
    BG, TEXT, MUTED, LINE, ACCENT, ACCENT2 = (6, 7, 26), (238, 237, 248), (130, 132, 170), (34, 38, 82), (245, 184, 74), (255, 225, 161)
    bold = lambda s: font(["segoeuib.ttf", "DejaVuSans-Bold.ttf", "Arial Bold.ttf"], s)
    reg = lambda s: font(["segoeui.ttf", "DejaVuSans.ttf", "Arial.ttf"], s)
    mono = lambda s: font(["consolab.ttf", "DejaVuSansMono-Bold.ttf", "Courier New Bold.ttf"], s)

    img = Image.new("RGB", (W, H), BG)
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse((760, -260, 1460, 380), fill=(70, 50, 150))
    g.ellipse((-300, 380, 380, 900), fill=(90, 60, 20))
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(140)), 0.55)
    d = ImageDraw.Draw(img)
    rnd = random.Random(100)
    for _ in range(140):
        x, y, r = rnd.randrange(W), rnd.randrange(H), rnd.choice((1, 1, 1, 2))
        c = rnd.randrange(90, 200)
        d.ellipse((x, y, x + r, y + r), fill=(c, c, c + 30))

    X = 72
    d.text((X, 64), "SERIES  ·  ONE PROJECT EVERY WEEKDAY", font=mono(20), fill=ACCENT)
    d.text((X, 98), "100 Builds", font=bold(92), fill=TEXT)
    n, total = len(shipped), data["total"]
    d.text((X, 222), str(n), font=mono(64), fill=ACCENT)
    nw = d.textlength(str(n), font=mono(64))
    d.text((X + nw + 12, 248), f"/ {total} built", font=mono(30), fill=MUTED)

    # calendar: 20 weeks x 5 weekdays
    days = weekdays(date.fromisoformat(data["start"]), total)
    done = {day(b) for b in shipped}
    cell, gap, top = 30, 8, 330
    halo = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    for i, dd in enumerate(days):
        cx, cy = X + (i // 5) * (cell + gap), top + (i % 5) * (cell + gap)
        if dd in done:
            hd.rounded_rectangle((cx - 3, cy - 3, cx + cell + 3, cy + cell + 3), 8, fill=ACCENT + (150,))
    img = Image.alpha_composite(img.convert("RGBA"), halo.filter(ImageFilter.GaussianBlur(9))).convert("RGB")
    d = ImageDraw.Draw(img)
    for i, dd in enumerate(days):
        cx, cy = X + (i // 5) * (cell + gap), top + (i % 5) * (cell + gap)
        d.rounded_rectangle((cx, cy, cx + cell, cy + cell), 6, fill=ACCENT if dd in done else LINE)

    # right column: latest and next
    RX = X + 20 * (cell + gap) + 40
    latest = max(shipped, key=lambda b: b["n"]) if shipped else None
    y = 322
    def block(label, b, color, y):
        d.text((RX, y), label, font=mono(18), fill=color)
        name_font = bold(32)
        name = b["name"]
        while d.textlength(name, font=name_font) > W - RX - 40 and name_font.size > 20:
            name_font = bold(name_font.size - 2)
        d.text((RX, y + 24), name, font=name_font, fill=TEXT)
        d.text((RX, y + 68), f"#{b['n']:03d} · {b.get('stack', '')}", font=reg(19), fill=MUTED)
    if latest:
        block("LATEST BUILD", latest, ACCENT, y)
        y += 112
    if upnext:
        block("UP NEXT", upnext, ACCENT2, y)
    d.line((X, H - 74, W - X, H - 74), fill=LINE, width=1)
    d.text((X, H - 56), "Tejashvi Tiwari", font=bold(24), fill=TEXT)
    url = "tejashvitiwari.com/builds"
    d.text((W - X - d.textlength(url, font=mono(22)), H - 53), url, font=mono(22), fill=ACCENT)
    img.save(OG, "JPEG", quality=88, optimize=True, progressive=True)


def profile_block(data, shipped, building, upnext):
    """The 100 Builds block in the GitHub profile README, kept in step with the site."""
    n, total = len(shipped), data["total"]
    filled = max(round(n / total * 20), 1 if n else 0)   # the first build still lights a segment
    bar = "▰" * filled + "▱" * (20 - filled)
    lines = [f"[![100 Builds: {n} of {total} built]({SITE}/builds/og.jpg?v={n})]({SITE}/builds/)", "",
             f"**[100 Builds]({SITE}/builds/)** · one working project every weekday · `{bar}` **{n}/{total}**", ""]
    for b in sorted(shipped, key=lambda b: -b["n"])[:3]:
        bits = [f"[live]({b['demo']})" if b.get("demo") else "", f"[code]({b['repo']})" if b.get("repo") else ""]
        lines.append(f"- **#{b['n']:03d} {b['name']}** ({b.get('stack', '')}): {b.get('desc', '').split('. ')[0].rstrip('.')}. {' · '.join(x for x in bits if x)}")
    for label, b in (("Building today", building), ("Up next", upnext)):
        if b:
            lines.append(f"- *{label}:* #{b['n']:03d} {b['name']}")
    return "\n".join(lines)


def sync_profile(data, shipped, building, upnext):
    if not PROFILE.exists():
        return False
    s = PROFILE.read_text(encoding="utf-8")
    start, end = "<!-- builds:start -->", "<!-- builds:end -->"
    assert s.count(start) == 1 and s.count(end) == 1, "the profile README needs the builds:start/end markers"
    a, b = s.index(start) + len(start), s.index(end)
    PROFILE.write_text(s[:a] + "\n" + profile_block(data, shipped, building, upnext) + "\n" + s[b:], encoding="utf-8")
    return True


if __name__ == "__main__":
    data = json.loads(DATA.read_text(encoding="utf-8"))
    revealed = [b for b in data["builds"] if b["status"] in ("building", "next")]
    assert sum(b["status"] == "building" for b in data["builds"]) <= 1, "only one build can be in progress"
    assert sum(b["status"] == "next" for b in data["builds"]) <= 1, "only one build can be up next"
    assert all(b["status"] in ("shipped", "building", "next") for b in data["builds"]), "builds.json is public: no planned builds"
    unknown = sorted({a for b in data["builds"] for a in b.get("areas", []) if a not in AREA_TRACK})
    assert not unknown, f"areas must map to a skill track (TRACKS): {unknown}"
    assert all(day(b) for b in data["builds"] if b["status"] == "shipped"), "shipped builds need an ISO date"
    assert all(1 <= w["week"] <= data["total"] // 5 and w.get("theme") for w in data.get("weeks", [])), "weeks need a number and a theme"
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
    done = [b for b in data["builds"] if b["status"] == "shipped"]
    building = next((b for b in data["builds"] if b["status"] == "building"), None)
    upnext = next((b for b in data["builds"] if b["status"] == "next"), None)
    og_image(data, done, upnext)
    print(f"drew {OG.relative_to(ROOT)}")
    if sync_profile(data, done, building, upnext):
        print(f"updated {PROFILE}")
