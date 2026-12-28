"""Technology logos for skill chips and project tags.

    python _tools/tech.py sprite <simple-icons-folder>   # rebuild assets/tech.svg from Simple Icons SVGs
    python _tools/tech.py apply                           # turn plain tags and skill lists into logo chips

Logos come from Simple Icons (https://simpleicons.org, CC0). They are drawn in the theme colour and take
the brand colour on hover. Only real tools get a logo; concepts (REST APIs, RBAC, Parsing...) stay plain text.
Java has no logo because Oracle doesn't allow it in Simple Icons.
To add a tool: add it to TECH (name as written on the site -> Simple Icons slug and hex), then run both commands.
"""
import html, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPRITE = ROOT / "assets" / "tech.svg"
SPRITE_URL = "/assets/tech.svg"

# name on the site -> (Simple Icons slug, brand hex). Aliases share a slug.
TECH = {
    "TypeScript": ("typescript", "3178C6"), "JavaScript": ("javascript", "F7DF1E"), "Python": ("python", "3776AB"),
    "C": ("c", "A8B9CC"), "C++": ("cplusplus", "00599C"),
    "Node.js": ("nodedotjs", "5FA04E"), "Node": ("nodedotjs", "5FA04E"),
    "Fastify": ("fastify", "000000"), "Express": ("express", "0A0A0A"), "FastAPI": ("fastapi", "009688"),
    "React": ("react", "61DAFB"), "React Router": ("reactrouter", "CA4245"), "Next.js": ("nextdotjs", "000000"),
    "Tailwind CSS": ("tailwindcss", "06B6D4"), "HTML5": ("html5", "E34F26"), "CSS3": ("css", "663399"),
    "PostgreSQL": ("postgresql", "4169E1"), "MySQL": ("mysql", "4479A1"), "MongoDB": ("mongodb", "47A248"),
    "Firebase": ("firebase", "DD2C00"),
    "Docker": ("docker", "6172FF"), "Kubernetes": ("kubernetes", "326CE5"), "Nginx": ("nginx", "009639"),
    "Caddy": ("caddy", "1F88C0"), "Linux": ("linux", "FCC624"), "GCP": ("googlecloud", "4285F4"),
    "Cloudflare": ("cloudflare", "F38020"), "GitHub Actions": ("githubactions", "2088FF"), "Jenkins": ("jenkins", "D24939"),
    "JWT": ("jsonwebtokens", "000000"), "Zod": ("zod", "408AFF"), "OWASP ZAP": ("zap", "00549E"), "OWASP": ("owasp", "000000"),
    "Vitest": ("vitest", "00FF74"),
    "TensorFlow": ("tensorflow", "FF6F00"), "PyTorch": ("pytorch", "EE4C2C"), "scikit-learn": ("scikitlearn", "F7931E"),
    "Android": ("android", "3DDC84"),
}


def brand(hexcode):
    """Near-black brand colours vanish on the dark themes, so those fall back to the text colour."""
    r, g, b = (int(hexcode[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return None if lum < 0.12 else f"#{hexcode}"


def chip(name, base=SPRITE_URL):
    """<li> for a tag or skill: logo + name if we have one, plain text otherwise."""
    label = html.escape(name)
    if name not in TECH:
        return f"<li>{label}</li>"
    slug, hexcode = TECH[name]
    colour = brand(hexcode)
    style = f' style="--brand:{colour}"' if colour else ""
    return f'<li class="tech"{style}><svg class="ti" aria-hidden="true"><use href="{base}#t-{slug}"/></svg>{label}</li>'


def sprite(folder):
    folder = pathlib.Path(folder)
    symbols = []
    for slug in sorted({s for s, _ in TECH.values()}):
        svg = (folder / f"{slug}.svg").read_text(encoding="utf-8")
        d = re.search(r'<path d="([^"]+)"', svg).group(1)
        assert re.fullmatch(r"[0-9MmLlHhVvCcSsQqTtAaZz .,\-e]+", d), f"unexpected path data in {slug}"
        symbols.append(f'<symbol id="t-{slug}" viewBox="0 0 24 24"><path d="{d}"/></symbol>')
    SPRITE.parent.mkdir(exist_ok=True)
    SPRITE.write_text('<svg xmlns="http://www.w3.org/2000/svg">\n<!-- Simple Icons (CC0), simpleicons.org. Built by _tools/tech.py -->\n'
                      + "\n".join(symbols) + "\n</svg>\n", encoding="utf-8")
    print(f"wrote {SPRITE.relative_to(ROOT)}: {len(symbols)} logos")


def apply():
    """Rewrite plain <li>Name</li> inside tag lists, and comma lists inside the Skills section, as chips."""
    plain = re.compile(r"<li>([^<]+)</li>")
    for page in [ROOT / "index.html", *sorted((ROOT / "blog").glob("*.html")), *sorted((ROOT / "work").glob("*.html"))]:
        s = page.read_text(encoding="utf-8")
        out = re.sub(r'<ul class="tags">(.*?)</ul>',
                     lambda m: '<ul class="tags">' + plain.sub(lambda li: chip(html.unescape(li.group(1))), m.group(1)) + "</ul>", s)

        def skills_row(m):
            dt, dd = m.group(1), m.group(2)
            if dt.startswith("Languages spoken") or "<ul" in dd:
                return m.group(0)
            items = [x.strip() for x in re.split(r",|·", html.unescape(dd)) if x.strip()]
            return f'<div><dt>{dt}</dt><dd><ul class="tech-list">{"".join(chip(x) for x in items)}</ul></dd></div>'
        out = re.sub(r'<div><dt>(.*?)</dt><dd>(.*?)</dd></div>', skills_row, out)
        if out != s:
            page.write_text(out, encoding="utf-8")
            print(f"updated {page.relative_to(ROOT)}")


if __name__ == "__main__":
    if sys.argv[1:2] == ["sprite"]:
        sprite(sys.argv[2])
    elif sys.argv[1:2] == ["apply"]:
        apply()
    else:
        print(__doc__)
