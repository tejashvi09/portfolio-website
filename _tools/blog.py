"""Keep the Writing pages in step: covers, the post list, contents boxes and read-next cards.

    python _tools/blog.py

POSTS below is the list of published posts, newest first. For each post it:
  - inlines blog/covers/<slug>.svg as an animated cover (styles: "Writing covers" in style.css),
  - gives every <h2> an id and adds an "On this page" box, with a jump link to the last section (the takeaways),
  - adds the reading-progress bar and two "Read next" cards,
and rebuilds the post list on blog/index.html and the Writing list on the home page.
Generated blocks sit between <!-- blog:NAME --> / <!-- /blog:NAME --> markers, so running it again is safe.

To publish a post: write blog/<slug>.html (copy an existing one), draw blog/covers/<slug>.svg, add it to POSTS, run this.
"""
import html, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BLOG = ROOT / "blog"
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from tech import chip   # noqa: E402

POSTS = [
    {"slug": "security-review", "title": "What I learned doing my first white-box security review",
     "desc": "Building a feature and reviewing it for security use different parts of your brain. Here's how I approached my first white-box review, explained with everyday examples, and the habits I'd keep.",
     "date": "2026-12-27", "read": 7, "topic": "Security", "tags": ["Security", "Code review", "OWASP"]},
    {"slug": "sms-compliance-india", "title": "How transactional SMS compliance works in India, from a developer's view",
     "desc": "Every OTP you receive in India has already passed a strict check against a pre-approved template. Here's how that system works, explained with everyday examples, and how it should shape your code.",
     "date": "2026-12-27", "read": 7, "topic": "Backend", "tags": ["Backend", "Compliance", "Messaging"]},
    {"slug": "calculator-parser", "title": "Writing a math expression parser in pure Python",
     "desc": "How I taught my command-line calculator BODMAS: turning a line of text into a small tree, and why keeping that tree is what makes solving, plotting and step-by-step working possible.",
     "date": "2026-12-27", "read": 8, "topic": "Python", "tags": ["Python", "Parsing", "Algorithms"]},
]
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def e(s):
    return html.escape(str(s), quote=True)


def month(iso):
    y, m, _ = iso.split("-")
    return f"{MONTHS[int(m) - 1]} {y}"


def cover(p, indent):
    svg = (BLOG / "covers" / f"{p['slug']}.svg").read_text(encoding="utf-8").strip()
    pad = " " * indent
    return f'{pad}<div class="cover">\n' + "\n".join(pad + "    " + l for l in svg.splitlines()) + f"\n{pad}</div>"


def tags(p):
    return '<ul class="tags">' + "".join(chip(t) for t in p["tags"]) + "</ul>"


def kicker(p):
    return f'<p class="kicker"><time datetime="{p["date"]}">{month(p["date"])}</time> · {p["read"]} min read</p>'


def put(s, name, block, anchor=None, before=True):
    """Replace the block between <!-- blog:name --> markers, or insert it next to `anchor` the first time."""
    start, end = f"<!-- blog:{name} -->", f"<!-- /blog:{name} -->"
    wrapped = f"{start}\n{block}\n{end}"
    if start in s:
        a, b = s.index(start), s.index(end) + len(end)
        return s[:a] + wrapped + s[b:]
    assert anchor and s.count(anchor) == 1, f"can't place {name}: anchor not found once"
    i = s.index(anchor)
    if before:
        line = s.rindex("\n", 0, i) + 1   # insert above the anchor's line, keeping its indentation intact
        return s[:line] + wrapped + "\n" + s[line:]
    return s[:i + len(anchor)] + "\n" + wrapped + s[i + len(anchor):]


def slugify(text):
    text = re.sub(r"<[^>]+>", "", html.unescape(text)).lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:48]


def index_card(p):
    return f"""            <article class="card post-card has-cover reveal">
{cover(p, 16)}
                <div class="post-body">
                    {kicker(p)}
                    <h2><a href="{p['slug']}.html">{e(p['title'])}</a></h2>
                    <p>{e(p['desc'])}</p>
                    {tags(p)}
                </div>
            </article>"""


def next_card(p):
    return f"""                <article class="card post-card has-cover">
{cover(p, 20)}
                    <div class="post-body">
                        {kicker(p)}
                        <h3><a href="{p['slug']}.html">{e(p['title'])}</a></h3>
                    </div>
                </article>"""


def post_page(p):
    path = BLOG / f"{p['slug']}.html"
    s = path.read_text(encoding="utf-8")
    # ids on the section headings
    def h2(m):
        attrs, text = m.group(1), m.group(2)
        if "id=" in attrs:
            return m.group(0)
        return f'<h2 id="{slugify(text)}"{attrs}>{text}</h2>'
    s = re.sub(r"<h2([^>]*)>(.*?)</h2>", h2, s)
    art_a = s.index('<article class="prose">'); art_b = s.index("</article>", art_a)
    heads = re.findall(r'<h2 id="([^"]+)"[^>]*>(.*?)</h2>', s[art_a:art_b])
    assert heads, f"{p['slug']}: no sections found"
    items = "".join(f'<li><a href="#{i}">{re.sub(r"^\d+\.\s*", "", re.sub(r"<[^>]+>", "", t))}</a></li>' for i, t in heads)   # the box numbers them
    toc = (f'        <nav class="card post-toc" aria-label="On this page">\n'
           f'            <p class="post-toc-title">On this page · {p["read"]} min read</p>\n'
           f'            <ol>{items}</ol>\n'
           f'            <a class="post-toc-skip" href="#{heads[-1][0]}">Short on time? Jump to the takeaways ↓</a>\n'
           f'        </nav>')
    s = put(s, "toc", toc, '<article class="prose">')
    s = put(s, "cover", '        <figure class="card post-cover" aria-hidden="true">\n' + cover(p, 12) + "\n        </figure>",
            '<!-- blog:toc -->' if "<!-- blog:cover -->" not in s else None)
    s = put(s, "progress", '    <div class="read-progress" aria-hidden="true"><i></i></div>', '<main class="page">', before=True)
    others = [o for o in POSTS if o is not p][:2]
    rn = ('        <section class="read-next" aria-label="Read next">\n            <h2 class="b-section-title">Read next</h2>\n'
          '            <div class="read-next-grid">\n' + "\n".join(next_card(o) for o in others) + "\n            </div>\n        </section>")
    s = put(s, "next", rn, '<footer class="page-foot">')
    # keep the hero in step with POSTS
    s = re.sub(r'(<header class="cs-hero post-hero">\s*)<p class="kicker">.*?</p>', lambda m: m.group(1) + kicker(p), s, count=1, flags=re.S)
    path.write_text(s, encoding="utf-8")


def index_page():
    path = BLOG / "index.html"
    s = path.read_text(encoding="utf-8")
    cards = "\n".join(index_card(p) for p in POSTS)
    if "<!-- blog:list -->" not in s:
        a = s.index('<div class="post-list">'); b = s.index("        </div>\n", a) + len("        </div>\n")
        s = s[:a] + '<div class="post-list">\n<!-- blog:list -->\n<!-- /blog:list -->\n        </div>\n' + s[b:]
    s = put(s, "list", cards)
    path.write_text(s, encoding="utf-8")


def home():
    path = ROOT / "index.html"
    s = path.read_text(encoding="utf-8")
    rows = "\n".join(f'                            <li><a class="post-link" href="blog/{p["slug"]}.html"><strong>{e(p["title"])}</strong>'
                     f'<span>{e(p["topic"])} · {p["read"]} min read</span></a></li>' for p in POSTS[:3])
    if "<!-- blog:home -->" not in s:
        a = s.index('<div class="card writing-posts reveal">\n                    <ol>') + len('<div class="card writing-posts reveal">\n                    <ol>')
        b = s.index("                    </ol>", a)
        s = s[:a] + "\n<!-- blog:home -->\n<!-- /blog:home -->\n" + s[b:]
    s = put(s, "home", rows)
    path.write_text(s, encoding="utf-8")


if __name__ == "__main__":
    for p in POSTS:
        assert (BLOG / f"{p['slug']}.html").exists(), f"missing blog/{p['slug']}.html"
        assert (BLOG / "covers" / f"{p['slug']}.svg").exists(), f"every post needs a cover: blog/covers/{p['slug']}.svg"
        post_page(p)
    index_page()
    home()
    print(f"updated {len(POSTS)} posts, blog/index.html and the home Writing list")
