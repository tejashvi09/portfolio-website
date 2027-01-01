"""Keep the Writing pages in step: covers, the post list, contents boxes and read-next cards.

    python _tools/blog.py

POSTS below is the list of published posts, newest first. For each post it:
  - inlines blog/covers/<slug>.svg as an animated cover (styles: "Writing covers" in style.css),
  - gives every <h2> an id and adds an "On this page" box, with a jump link to the last section (the takeaways),
  - adds the reading-progress bar, a short "Check yourself" quiz from QUIZ, and two "Read next" cards,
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
    {"slug": "what-a-password-cracker-sees", "title": "What does a password cracker see when it looks at yours?",
     "desc": "Your password manager says 'strong,' yet P@ssw0rd falls in under a second. The trick is to stop counting characters and start counting guesses — and to notice the shortcuts a real cracker tries first. From building Password Strength Lab, Build #005 of my 100 Builds series.",
     "date": "2027-01-01", "read": 8, "topic": "Security", "tags": ["Security", "JavaScript", "Passwords"]},
    {"slug": "why-the-internet-tells-you-to-slow-down", "title": "Why does the internet keep telling you to slow down?",
     "desc": "Click too fast and a site hits you with '429 Too Many Requests'. Behind that message are four classic ways to count — a forgetful tally, a rolling log, a jar of arcade tokens, and a bucket with a hole — and they disagree the moment traffic comes in a burst. From building Rate-limit Lab, Build #004 of my 100 Builds series.",
     "date": "2026-12-31", "read": 8, "topic": "Backend", "tags": ["Backend", "TypeScript", "Algorithms"]},
    {"slug": "your-deleted-password-is-still-in-the-repo", "title": "Your deleted password is still in the repo",
     "desc": "You committed a key, noticed, and deleted the line. It's still there — git keeps every old commit forever. What deletion really does, what purging history costs, and why rotating the key is the only real fix. From building Secret Sniffer, Build #003 of my 100 Builds series.",
     "date": "2026-12-30", "read": 7, "topic": "Security", "tags": ["Security", "Git", "TypeScript"]},
    {"slug": "spot-a-secret-without-reading-it", "title": "How to spot a secret without reading it",
     "desc": "You can tell a real API key from the word 'password' by measuring how random it is — no idea what the key is required. Entropy, redaction, and why git never forgets. From building Secret Sniffer, Build #003 of my 100 Builds series.",
     "date": "2026-12-30", "read": 7, "topic": "Security", "tags": ["Security", "TypeScript", "Git"]},
    {"slug": "jwt-grades-its-own-exam", "title": "The token that grades its own exam",
     "desc": "A JSON Web Token carries the instructions for how to check it — and a careless server takes its word for it. How 'none' and a borrowed key let someone forge a login. From building JWT X-ray, Build #002 of my 100 Builds series.",
     "date": "2026-12-29", "read": 8, "topic": "Security", "tags": ["Security", "TypeScript", "Authentication"]},
    {"slug": "why-logout-doesnt-log-you-out", "title": "Why logging out doesn't log you out",
     "desc": "Most login tokens are stateless: the server forgets you the instant it signs one. So 'log out' can't do what you think, a leaked token keeps working, and 'never expires' is a quiet disaster. From building JWT X-ray, Build #002 of my 100 Builds series.",
     "date": "2026-12-29", "read": 7, "topic": "Security", "tags": ["Security", "TypeScript", "Authentication"]},
    {"slug": "every-website-starts-in-1999", "title": "Every website still starts in 1999",
     "desc": "Browsers keep the early web's trusting defaults so old sites don't break, and every security header is a site opting out. Notes from building Header Doctor, Build #001 of my 100 Builds series.",
     "date": "2026-12-28", "read": 9, "topic": "Security", "tags": ["Security", "JavaScript", "Node.js"]},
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
# "Check yourself" quiz at the end of each post: (question, right answer, [two wrong answers], why).
# Only ask what the post itself explains.
QUIZ = {
    "what-a-password-cracker-sees": [
        ("Why is \"8 characters, a number and a symbol\" a poor test of a password?",
         "It measures the shape of a password, not how surprising it is — and only surprise makes it hard to guess",
         ["It's a fine test; the real problem is people reusing passwords", "It's too strict, so people pick shorter passwords to compensate"],
         "The rules check what a password looks like, not how many guesses it would take. P@ssw0rd passes every rule and is still guessed almost instantly."),
        ("Why does swapping letters for look-alikes — P@ssw0rd instead of password — barely help?",
         "A cracker expects the common swaps and undoes them before checking its word list, so the disguise is no surprise",
         ["It helps a lot; the symbols make it much longer to brute-force", "It only helps if you also add a number on the end"],
         "Everyone does the same @-for-a, 0-for-o substitutions, so crackers try them automatically. De-disguised, P@ssw0rd is just 'password' at the top of the list."),
        ("Why does \"how long would it take to crack?\" have two wildly different answers for the same password?",
         "It depends where the attacker is: a rate-limited login allows a few tries, but a stolen password database is cracked offline at billions of guesses a second",
         ["Because different passwords hash to different lengths", "Because older computers guess far slower than new ones, and that's the whole gap"],
         "Guessing against a live login is slow and risky; guessing against a leaked database on a rack of GPUs is private and astronomically fast. Same password, completely different stakes."),
    ],
    "why-the-internet-tells-you-to-slow-down": [
        ("A limiter allows \"five per minute\" with a fixed window. How can a client get ten requests through in about a second?",
         "Send five at the end of one minute and five at the start of the next — the tally resets in between",
         ["It can't — a fixed window counts every request in any sixty-second span", "By sending them all inside a single network packet"],
         "The fixed window resets on the clock, not relative to you. A burst straddling the reset is counted as two separate windows, so twice the limit slips through."),
        ("What makes the token bucket friendly to a normal user who clicks around in a flurry?",
         "Unused capacity builds up, so a quiet user can spend a burst of tokens at once, then is throttled to the refill rate",
         ["It never rejects a request, it only ever slows them down", "It counts clicks per page rather than requests per second"],
         "Tokens accumulate up to the jar's size while you're idle. That lets a short human burst through, while a script that keeps hammering runs the jar dry and gets throttled."),
        ("Measured only by how many requests it admits, a leaky bucket matches a token bucket. So what's the real difference?",
         "The leaky bucket releases admitted requests slowly, one at a time, smoothing a bursty input into a steady output",
         ["The leaky bucket allows far more requests through overall", "The leaky bucket never adds any delay to a request"],
         "Both admit the same count; the leaky bucket adds a small delay to each so the output trickles out evenly. That smoothing is the whole reason to pick it over a token bucket."),
    ],
    "your-deleted-password-is-still-in-the-repo": [
        ("You committed an API key, then pushed a commit deleting the line. Where is the key now?",
         "Still in history — git keeps every old snapshot, so the earlier commit still contains it",
         ["Gone, because the latest commit no longer has it", "Gone, as long as you also deleted the branch"],
         "A commit is a full snapshot, and git keeps them all. Deleting the line only changes the newest snapshot; `git show` on the old commit still prints the key."),
        ("What does truly purging a secret from history (git filter-repo / BFG) cost?",
         "Every later commit gets a new hash, so everyone must re-clone and forks / open PRs can break",
         ["Nothing — it quietly edits the one old commit in place", "It only works if the repo has never been pushed"],
         "Rewriting history replaces the whole commit chain. It's the right move sometimes, but it's a disruptive, repo-wide event, not a quiet one-line fix."),
        ("A secret was briefly exposed, and copies may be in forks, clones and CI caches. What actually fixes it?",
         "Rotate the credential — revoke the old key and issue a new one, so every copy becomes worthless",
         ["Rewrite your repository's history and you're safe", "Make the repo private so no one can read it"],
         "You can't reach every copy by editing your repo. Rotation changes the thing being copied, so the leaked value stops working everywhere at once."),
    ],
    "spot-a-secret-without-reading-it": [
        ("How can a scanner tell a real API key from an ordinary word without knowing what the key is?",
         "By measuring entropy — how random the characters are; a real key looks close to random, a word doesn't",
         ["By checking the value against a list of every known password", "By asking the server whether the key is valid"],
         "A machine-generated key has no pattern, so its entropy is high; a word like 'password' is full of pattern, so its entropy is low. The gap gives it away."),
        ("Why does Secret Sniffer redact the secret (AKIA••••••MPLE) even in its JSON output?",
         "Printing the full key would just leak it somewhere new — a terminal, a CI log, a pasted bug report",
         ["JSON can't store long strings safely", "The redacted form is faster to compare"],
         "CI logs in particular are seen by far more people than your source. A scanner that reprinted keys would move the leak, not stop it."),
        ("You committed an API key, then pushed a later commit deleting the line. Is the key safe?",
         "No — git keeps the old commit forever, so you must rotate (revoke and reissue) the key",
         ["Yes, deleting the line removes it from the repository", "Yes, as long as you also delete the branch"],
         "Deleting the line only changes the current version; the secret still sits in history. A leaked key is handled when it stops working, not when it's deleted."),
    ],
    "jwt-grades-its-own-exam": [
        ("A JWT is \"signed, not encrypted.\" What does that actually mean?",
         "Anyone holding it can read every field; the signature only proves it wasn't changed",
         ["The contents are scrambled so only the server can read them", "The signature hides the payload until you log in"],
         "A JWT is like a postcard with a wax seal. The seal stops tampering, but it hides nothing — the payload is readable by anyone who has the token."),
        ("Why is a token with \"alg\": \"none\" dangerous if the server honours it?",
         "The server skips the signature check, so an attacker can rewrite the payload freely",
         ["It makes the token impossible to decode", "It doubles the length of the signature"],
         "'none' tells the verifier not to check the seal. An attacker can then change 'role' to 'admin', drop the signature, and the server trusts it — a student grading their own exam."),
        ("What's the single rule that prevents alg:none and algorithm-confusion attacks?",
         "The server pins the algorithm and never trusts the method named in the token's header",
         ["Use a longer token so it's harder to copy", "Encrypt the token as well as signing it"],
         "Every one of these attacks works because the token got to say how it should be checked. The fix is for the server, not the token, to decide the verification method."),
    ],
    "why-logout-doesnt-log-you-out": [
        ("With a stateless JWT, what does clicking \"log out\" usually do?",
         "Deletes your own copy of the token; the token itself stays valid until it expires",
         ["Tells the server to delete its record of your session", "Immediately invalidates the token everywhere"],
         "A stateless server keeps no session list, so there's nothing to cross off. Logout removes your ticket, but a copied token keeps working until exp."),
        ("Why are good access tokens given a short expiry (and paired with a refresh token)?",
         "The expiry is the only built-in off-switch, so a leaked token's damage window stays small",
         ["Short tokens are faster for the server to verify", "Long tokens can't store a user's role"],
         "Since the server won't remember to revoke a stateless token, the printed expiry is the only automatic way it ever stops working. Short expiry + refresh keeps you logged in without a long-lived key."),
        ("You need to force-revoke a stolen token before it expires. What does that require?",
         "Giving the server back some memory — a denylist, a token version, or a key rotation",
         ["Asking the user to click log out again", "Waiting, because stateless tokens can't be revoked at all"],
         "Early revocation means re-introducing a little server-side state — the very thing JWTs avoid. That trade-off between memory and control is the real design decision."),
    ],
    "every-website-starts-in-1999": [
        ("Why do browsers still allow plain HTTP, framing by any site and file-type guessing by default?",
         "Switching those defaults off would break millions of old sites",
         ["Those behaviours make pages load faster", "Browser makers don't consider them risky"],
         "Old pages still depend on the early web's trusting behaviour, so the safer behaviour is something each site has to opt in to."),
        ("A Content-Security-Policy lists both 'unsafe-inline' and a nonce. What does a modern browser do?",
         "Ignores 'unsafe-inline' and only runs inline scripts carrying the nonce",
         ["Runs every inline script, because 'unsafe-inline' wins", "Throws the whole policy away as contradictory"],
         "Since CSP Level 2, a nonce or hash in the same list makes the browser ignore 'unsafe-inline'. Same keyword, harmless or fatal depending on its neighbours."),
        ("Why can't a <meta> tag lift a GitHub Pages site out of an F?",
         "HTTPS enforcement and frame-ancestors must arrive with the response, before the page is read",
         ["GitHub strips meta tags from every page", "Browsers no longer read meta tags at all"],
         "It's \"fragile\" taped inside the box: by the time the page is read, it's too late. The fix is a server or proxy that can set real headers."),
    ],
    "security-review": [
        ("A user changes /orders/1041 to /orders/1042 in the URL and sees someone else's order. What is this?",
         "Broken object-level authorisation",
         ["SQL injection", "Clickjacking"],
         "The app checked that they were logged in, but not that the record was theirs. It's number one on the OWASP API Security Top 10."),
        ("What's the best first step in a white-box review?",
         "Map the system: its parts, roles, inputs and what's worth protecting",
         ["Run a scanner and forward everything it reports", "Read every file in alphabetical order"],
         "The map turns \"review the code\" into concrete questions and tells you where to spend your hours."),
        ("Which problem will a scanner like OWASP ZAP never notice on its own?",
         "A user being able to approve their own request",
         ["A missing security header", "A cookie without the Secure flag"],
         "Scanners are great at mechanical checks, but they know nothing about your business rules. That's what reading the code is for."),
    ],
    "sms-compliance-india": [
        ("An OTP template has a digits-only blank, and your code fills it with \"15,000\". What happens?",
         "The message is rejected, because the comma counts as a separator",
         ["It's delivered exactly as typed", "The operator quietly removes the comma"],
         "Typed blanks are stricter than they look: each box takes one token. Clean values in your own code, before calling the provider."),
        ("You switch to a new SMS provider and every message starts getting rejected. What's the likely cause?",
         "The PE–TM delivery chain wasn't updated to include the new provider",
         ["OTPs suddenly need explicit consent", "The sender name has to be registered again for every message"],
         "Messages arriving by an undeclared route are refused at the door, like a parcel from a courier you never authorised."),
        ("Where should DLT template IDs live in your code?",
         "In configuration, set per environment",
         ["Hard-coded next to each message string", "Inside the message text itself"],
         "Template IDs differ between environments and change whenever a template is re-approved, so they belong in config."),
    ],
    "calculator-parser": [
        ("What should -2^2 evaluate to?",
         "-4",
         ["4", "An error"],
         "The power happens first, then the minus: it means minus (two squared). Unary minus sits below power in the parser's chain."),
        ("What should 2^3^2 evaluate to?",
         "512",
         ["64", "12"],
         "Powers group from the right, so it's 2^9. Reading the right-hand side of ^ with unary() is what makes that happen."),
        ("Why does the parser build a tree instead of calculating while it reads?",
         "So the same expression can be evaluated again and again for plotting, solving and step-by-step working",
         ["A tree uses less memory than a number", "Python can't evaluate maths without one"],
         "Writing the recipe down first means you can cook it many times. Every feature beyond plain arithmetic is built on that."),
    ],
}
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


def quiz(p):
    qs = QUIZ.get(p["slug"])
    if not qs:
        return None
    items = []
    for n, (ask, right, wrong, why) in enumerate(qs):
        opts = list(wrong)
        opts.insert((n * 2 + len(p["slug"])) % 3, right)   # the right answer moves around, the same way on every build
        buttons = "".join(f'<button type="button" class="quiz-opt"{" data-ok" if o == right else ""}>{e(o)}</button>' for o in opts)
        items.append(f'                <li class="quiz-q">\n                    <p class="quiz-ask">{e(ask)}</p>\n'
                     f'                    <div class="quiz-opts">{buttons}</div>\n'
                     f'                    <p class="quiz-why" hidden>{e(why)}</p>\n                </li>')
    return (f'        <section class="card post-quiz" aria-labelledby="quiz-title">\n'
            f'            <p class="post-toc-title">Check yourself · {len(qs)} questions</p>\n'
            f'            <h2 id="quiz-title" class="quiz-title">Did it stick?</h2>\n'
            f'            <ol class="quiz-list">\n' + "\n".join(items) + "\n            </ol>\n"
            f'            <div class="quiz-end"><p class="quiz-score" aria-live="polite"></p>'
            f'<button type="button" class="quiz-retry" hidden>Try again</button></div>\n'
            f'        </section>')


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
    q = quiz(p)
    if q:
        s = put(s, "quiz", q, "<!-- blog:next -->")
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
                     f'<span>{month(p["date"])} · {e(p["topic"])} · {p["read"]} min read</span></a></li>' for p in POSTS[:3])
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
