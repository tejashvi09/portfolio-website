"use strict";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const GITHUB_USER = "tejashvi09";
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Highlight the current section in the left nav ----------
(function activeNav() {
    const links = new Map($$(".toc a").map((a) => [a.getAttribute("href").slice(1), a]));
    const visible = new Set();
    const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => (e.isIntersecting ? visible.add(e.target.id) : visible.delete(e.target.id)));
        // The first section (in page order) that is on screen wins
        const current = [...links.keys()].find((id) => visible.has(id));
        links.forEach((a, id) => a.classList.toggle("active", id === current));
    }, { rootMargin: "-20% 0px -55% 0px" });
    links.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
})();

const school = [];   // the koi (see the pond below); the background brightens a wake around them

// ---------- Live halftone background ----------
// A grid of dots whose size comes from a per-theme "shape" field, a soft moving texture and the
// cursor. Blossom has a flower and Midnight the old scarlet sigil; Cosmos keeps it to faint star-dust.
// Throttled to ~30 fps and paused when the tab is hidden.
const bg = (function () {
    const canvas = $("#bg");
    if (!canvas) return { setTheme() {} };
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, S = 13, colors = {}, preset = null, mouse = { x: -1e4, y: -1e4 }, raf = 0, last = 0;
    const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

    // Shapes take coordinates relative to the centerpiece (u, v in units of its radius) and return 0..1
    const bloom = (u, v, r, a) => {
        if (r > 1.3) return 0;
        let I = 0;
        for (const [k, scale, rot] of [[2.5, 1, 0], [2.5, .58, Math.PI / 5]]) {
            const rr = r / scale, edge = .92 * Math.abs(Math.cos(k * (a + rot)));
            I = Math.max(I, rr < edge ? .1 + .9 * Math.pow(rr / edge, 9) : Math.max(0, 1 - (rr - edge) * 9));
        }
        if (r < .11) I = 1 - r * 3;
        return I * (r > 1 ? 1 - (r - 1) / .3 : 1);
    };
    const sigil = (u, v, r) => {
        if (r > 1.25) return 0;
        let I = 0;
        for (const k of [1, .9, .62]) I = Math.max(I, 1 - Math.abs(r - k) / .035);
        if (r < .9) for (let k = 0; k < 6; k++) {
            const f = Math.PI / 2 + k * Math.PI / 3;
            I = Math.max(I, 1 - Math.abs(u * Math.cos(f) + v * Math.sin(f) - .44) / .03);
        }
        if (Math.abs(r - 1.18) < .03 && Math.cos(Math.atan2(v, u) * 48) > .4) I = Math.max(I, .8);
        if (r < .08) I = 1;
        return I;
    };
    const PRESETS = {
        blossom:  { shape: bloom,  cx: .2,  cy: .86, r: .36, spin: .05, alpha: .5,  base: .13 },
        midnight: { shape: sigil,  cx: .2,  cy: .84, r: .32,  spin: .03, alpha: .55, base: .1 },
        cosmos:   { screen: () => 0, alpha: .45, base: .07 },   // just a faint star-dust of dots; the solar system lives on #life
    };

    // Performance: the canvas holds one pixel per dot (about 110 x 70 for a laptop screen). The browser
    // scales it up without smoothing and a CSS dot mask (#bg in style.css) turns each pixel into a dot,
    // so a frame costs one small putImageData instead of thousands of circles.
    let cols = 0, rows = 0, img = null;
    const hasSidebar = !!document.querySelector(".side");
    const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

    function resize() {
        S = innerWidth < 700 ? 15 : 13;
        cols = Math.ceil(innerWidth / S); rows = Math.ceil(innerHeight / S);
        canvas.width = cols; canvas.height = rows;
        canvas.style.width = cols * S + "px"; canvas.style.height = rows * S + "px";
        document.documentElement.style.setProperty("--dot", S + "px");
        img = ctx.createImageData(cols, rows);
        w = innerWidth; h = innerHeight;
    }

    function draw(time) {
        if (!preset || !img) return;
        const t = reduceMotion ? 0 : time / 1000;
        const p = preset, wide = innerWidth >= 1024;
        // On pages without the sidebar (case study, posts) keep the centerpiece at the edge, clear of the text
        const cx = (wide ? (hasSidebar ? p.cx : .02) : .8) * w, cy = (wide ? p.cy : .22) * h, R = Math.min(w, h) * (wide ? p.r : .3);
        const rot = t * (p.spin || 0) + scrollY * .0006;
        const cr = Math.cos(rot), sr = Math.sin(rot), reach = 150;
        const [r1, g1, b1] = colors.a, [r2, g2, b2] = colors.b, data = img.data, A = p.alpha * 255;
        for (let j = 0, i = 0; j < rows; j++) {
            const y = (j + .5) * S;
            for (let k = 0; k < cols; k++, i += 4) {
                const x = (k + .5) * S;
                const n = .5 + .5 * Math.sin(x * .006 + t * .5) * Math.sin(y * .008 - t * .35);
                let I = p.base * (.35 + .65 * n);
                if (p.screen) I = Math.max(I, p.screen(x / w, y / h, t));
                else {
                    const dx = (x - cx) / R, dy = (y - cy) / R;
                    if (dx * dx + dy * dy < 2.4) {
                        const u = dx * cr + dy * sr, v = -dx * sr + dy * cr;
                        const sh = p.shape(u, v, Math.hypot(u, v), Math.atan2(v, u), t);
                        if (sh > I) I = sh;
                    }
                }
                const dm = Math.hypot(x - mouse.x, y - mouse.y);
                if (dm < reach) I = Math.min(1, I + (1 - dm / reach) ** 2 * .65);
                for (let f = 0; school.active && f < school.length; f++) {
                    const sp = school[f].spine, hx = sp[2].x, hy = sp[2].y;
                    const dx2 = x - hx, dy2 = y - hy;
                    if (dx2 > -60 && dx2 < 60 && dy2 > -60 && dy2 < 60) {
                        const d2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
                        if (d2 < 60) I = Math.min(1, I + (1 - d2 / 60) ** 2 * .45);
                    }
                }
                const hot = I > .62;
                data[i] = hot ? r2 : r1; data[i + 1] = hot ? g2 : g1; data[i + 2] = hot ? b2 : b1;
                data[i + 3] = I * A;
            }
        }
        ctx.putImageData(img, 0, 0);
    }

    function loop(time) {
        raf = requestAnimationFrame(loop);
        if (document.hidden || document.body.classList.contains("magic") || time - last < 33) return;
        last = time;
        draw(time);
    }
    const redraw = () => requestAnimationFrame((t) => draw(t));

    addEventListener("resize", () => { resize(); redraw(); });
    addEventListener("pointermove", (e) => { mouse = { x: e.clientX, y: e.clientY }; }, { passive: true });
    document.addEventListener("pointerleave", () => { mouse = { x: -1e4, y: -1e4 }; });
    if (reduceMotion) addEventListener("scroll", redraw, { passive: true });
    resize();

    return {
        setTheme(name) {
            const s = getComputedStyle(document.documentElement);
            colors = { a: hex(s.getPropertyValue("--accent").trim()), b: hex(s.getPropertyValue("--accent-2").trim()) };
            preset = PRESETS[name] || PRESETS.cosmos;
            if (reduceMotion) redraw();
            else if (!raf) raf = requestAnimationFrame(loop);
        },
    };
})();

// ---------- Koi pond: a few fish swim behind the page ----------
// Each fish is a chain of points: the head steers, the body follows, and the tail swishes. They wander,
// scatter from a fast cursor, and race to food dropped with a click or tap on empty space.
// The halftone background reads `school` to brighten a wake around each fish.
const pond = (function () {
    const canvas = $("#life");
    if (!canvas || reduceMotion) return { setTheme() {}, shower() {} };
    const ctx = canvas.getContext("2d");
    const SEG = 5.2, PROFILE = [6.2, 8.4, 9.4, 9.6, 9.2, 8.3, 7, 5.6, 4.2, 3, 2.1, 1.5];
    let w = 0, h = 0, dpr = 1, colors = {}, glow = false, last = 0, bodyAlpha = .6, scene = "koi";
    const food = [], ripples = [];
    const pointer = { x: -1e4, y: -1e4, speed: 0, t: 0 };
    const wisps = [], sparks = [], pops = [];
    let wispKind = "midnight", lastSolar = null;
    // A 30-second catching game in every theme: click the theme's creature to start
    const GAMES = {
        koi:      { name: "Koi fishing",  noun: "points",         hint: "Click a koi to go fishing · click the water to feed them", secs: 45 },
        solar:    { name: "Command stars", noun: "correct", hint: "Click a planet or a shooting star to play Command stars, a quick developer quiz", secs: 120, quiz: true },
        midnight: { name: "Firefly hunt", noun: "fireflies", hint: "Click a glowing firefly to play a game" },
    };
    const game = { on: false, score: 0, end: 0, left: 0, key: "koi", nextSpawn: 0 };
    // Koi fishing (Blossom): a bobber follows the pointer (or drops where you tap). A koi swims up and nibbles,
    // the bobber twitches; then it bites and the bobber plunges. Strike in that short window to reel it in.
    // Strike too early and it bolts; too late and it steals the bait; drag the line fast and the koi scatter.
    const fishing = { x: 0, y: 0, tx: 0, ty: 0, speed: 0, state: "idle", f: null, until: 0, t0: 0, sx: 0, sy: 0, rest: 0, caught: 0, touch: false, streak: 0, perfect: false, biteAt: 0 };
    const BITE_MS = 1100, PERFECT_MS = 350;
    const fishingOn = () => game.on && scene === "koi";
    // Command stars: a task appears, four shooting stars fly past with an answer each; click the right one.
    // Short, familiar tasks with near-miss wrong answers, plus a one-line why after each answer.
    const QUESTIONS = [
        ["Undo the last commit, keep its changes", "git reset --soft HEAD~1", "git revert HEAD", "git reset --hard HEAD~1", "git commit --amend", "--soft moves the branch back; your changes stay staged"],
        ["Create a branch and switch to it", "git switch -c feat", "git branch -d feat", "git merge feat", "git fetch feat", "-c creates the branch, switch moves you onto it"],
        ["Put unfinished work aside for later", "git stash", "git reset", "git clean -fd", "git commit -n", "stash shelves your changes; git stash pop brings them back"],
        ["Who last changed each line of a file?", "git blame", "git log", "git diff", "git show", "blame annotates every line with its commit and author"],
        ["Fix the last commit's message", "git commit --amend", "git rebase", "git reset HEAD", "git tag -a", "--amend rewrites the latest commit"],
        ["Copy one commit onto this branch", "git cherry-pick", "git merge", "git rebase", "git revert", "cherry-pick replays a single commit here"],
        ["See staged changes before committing", "git diff --staged", "git diff", "git status -s", "git log -p", "plain git diff only shows unstaged changes"],
        ["Follow a log file as it grows", "tail -f app.log", "cat app.log", "head app.log", "less app.log", "-f keeps the file open and prints new lines"],
        ["Search every file here for TODO", "grep -r TODO .", "find . TODO", "locate TODO", "ls -R TODO", "grep -r searches file contents recursively"],
        ["Make a script executable", "chmod +x run.sh", "chown run.sh", "sudo run.sh", "export run.sh", "+x adds the execute permission"],
        ["What's listening on port 3000?", "lsof -i :3000", "ps aux", "kill 3000", "ping :3000", "lsof lists open files, and sockets count as files"],
        ["Jump back to the previous folder", "cd -", "cd ..", "cd ~", "pwd -", "cd - toggles between your last two folders"],
        ["Count the lines in a file", "wc -l data.csv", "head data.csv", "sort data.csv", "du data.csv", "wc counts words; -l counts lines"],
        ["Status code: logged in, but not allowed", "403", "401", "404", "400", "401 means who are you?, 403 means I know you, and no"],
        ["Status code: the resource was created", "201", "200", "204", "202", "201 Created, ideally with a Location header"],
        ["Status code: slow down, too many requests", "429", "503", "418", "409", "429 Too Many Requests, the rate limiter's answer"],
        ["HTTP method to partly update a resource", "PATCH", "PUT", "POST", "GET", "PUT replaces the whole thing; PATCH changes part of it"],
        ["Stop other sites framing your page", "frame-ancestors", "X-XSS-Protection", "Referrer-Policy", "nosniff", "the CSP frame-ancestors directive blocks clickjacking"],
        ["typeof null in JavaScript", "\"object\"", "\"null\"", "\"undefined\"", "\"number\"", "a bug from JavaScript's first version, kept forever"],
        ["\"5\" + 3 in JavaScript", "\"53\"", "8", "NaN", "\"8\"", "+ with a string joins text; \"5\" - 3 would be 2"],
        ["0.1 + 0.2 === 0.3 in JavaScript", "false", "true", "NaN", "TypeError", "binary floating point gives 0.30000000000000004"],
        ["[1, 2, 3].map(x => x * 2)", "[2, 4, 6]", "[1, 2, 3]", "12", "undefined", "map returns a new array and leaves the old one alone"],
        ["SQL: filter groups after GROUP BY", "HAVING", "WHERE", "ORDER BY", "LIMIT", "WHERE filters rows before grouping; HAVING filters groups"],
        ["SQL: drop duplicate rows from a result", "SELECT DISTINCT", "SELECT UNIQUE", "GROUP ALL", "DROP DUPES", "DISTINCT keeps one copy of each row"],
        ["List only the running containers", "docker ps", "docker ps -a", "docker images", "docker run", "-a would include the stopped ones too"],
        ["Open a shell in a running container", "docker exec -it api sh", "docker run -it api sh", "docker logs api", "docker start api", "run starts a new container; exec joins a running one"],
        ["Install exact versions in CI", "npm ci", "npm install", "npm update", "npm audit fix", "npm ci installs straight from the lockfile, nothing newer"],
        ["Binary search on a sorted list", "O(log n)", "O(n)", "O(1)", "O(n log n)", "each step halves what is left"],
        ["Hash map lookup, on average", "O(1)", "O(log n)", "O(n)", "O(n²)", "the hash points straight at the bucket"],
        ["Best structure for undo history", "Stack", "Queue", "Heap", "Graph", "last in, first out: undo the newest change first"],
        ["Best structure for a print queue", "Queue", "Stack", "Tree", "Set", "first in, first out: whoever printed first goes first"],
        ["Sorting algorithm with O(n log n) guaranteed", "Merge sort", "Quick sort", "Bubble sort", "Insertion sort", "quicksort can hit O(n²) on bad pivots"],
    ];
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const QUIZ_LEN = 8;
    const quiz = { qs: [], i: 0, stars: [], state: "ask", until: 0, streak: 0 };
    const coarse = matchMedia("(pointer: coarse)").matches;
    const hintFor = (k) => coarse ? GAMES[k].hint.replace(/Click/g, "Tap").replace(/click/g, "tap") : GAMES[k].hint;
    const gameKey = () => scene === "wisps" ? wispKind : scene;
    const rand = (a, b) => a + Math.random() * (b - a);

    function resize() {
        dpr = Math.min(devicePixelRatio || 1, 2);
        w = innerWidth; h = innerHeight;
        canvas.width = w * dpr; canvas.height = h * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function spawn() {
        const size = rand(.85, 1.25), x = rand(.1, .9) * w, y = rand(.1, .9) * h, a = rand(0, Math.PI * 2);
        return { size, a, speed: rand(.6, 1), phase: rand(0, 6), target: null, retarget: 0,
                 spine: Array.from({ length: PROFILE.length }, (_, i) => ({ x: x - Math.cos(a) * i * SEG * size, y: y - Math.sin(a) * i * SEG * size })) };
    }
    function pickTarget(f) {
        f.target = { x: rand(.08, .92) * w, y: rand(.1, .9) * h };
        f.retarget = performance.now() + rand(6000, 12000);
    }

    function steer(f, now) {
        const head = f.spine[0];
        let tx, ty, boost = 1;
        // Food first: the nearest pellet within reach
        let best = null, bd = 420;
        for (const p of food) { const d = Math.hypot(p.x - head.x, p.y - head.y); if (d < bd) { bd = d; best = p; } }
        if (best) {
            tx = best.x; ty = best.y; boost = 2.2;
            if (bd < 10 * f.size) { food.splice(food.indexOf(best), 1); ripples.push({ x: best.x, y: best.y, r: 4, a: .6 }); }
        } else {
            if (!f.target || now > f.retarget || Math.hypot(f.target.x - head.x, f.target.y - head.y) < 40) pickTarget(f);
            tx = f.target.x; ty = f.target.y;
        }
        if (fishingOn() && !(fishing.state === "reel" && f === fishing.f)) {
            const hd = Math.hypot(fishing.x - head.x, fishing.y - head.y);
            if (f.spook > now) { tx = head.x + (head.x - fishing.x) * 3; ty = head.y + (head.y - fishing.y) * 3; boost = 2.6; }
            else if ((fishing.state === "nibble" || fishing.state === "bite") && f === fishing.f) { tx = fishing.x; ty = fishing.y; boost = .3; }
            else if (fishing.state === "idle" && now > fishing.rest && hd < 360 && !best) { tx = fishing.x; ty = fishing.y; boost = 1.6; }
        }
        // Scatter from a cursor that moves fast and close
        const pd = Math.hypot(pointer.x - head.x, pointer.y - head.y);
        if (!fishingOn() && pd < 120 && pointer.speed > 6 && now - pointer.t < 200) {
            tx = head.x + (head.x - pointer.x) * 3; ty = head.y + (head.y - pointer.y) * 3; boost = 3;
        }
        // Keep a little distance from the other fish
        for (const o of school) {
            if (o === f) continue;
            const d = Math.hypot(o.spine[0].x - head.x, o.spine[0].y - head.y);
            if (d < 50) { tx += (head.x - o.spine[0].x) * 2; ty += (head.y - o.spine[0].y) * 2; }
        }
        let want = Math.atan2(ty - head.y, tx - head.x) - f.a;
        want = Math.atan2(Math.sin(want), Math.cos(want));       // shortest turn
        f.a += Math.max(-.06, Math.min(.06, want * .08)) * (boost > 1 ? 1.6 : 1);
        f.speed += ((boost * (game.on && scene !== "koi" ? 1.8 : 1) * (.75 + .25 * Math.sin(now / 900 + f.phase))) - f.speed) * .05;
    }

    function move(f, dt) {
        const head = f.spine[0];
        f.phase += .09 * f.speed * dt;
        const v = f.speed * dt * 1.1;
        // A gentle side-to-side sway on the head: the body chain turns it into a swimming motion
        const sway = Math.sin(f.phase) * .6;
        head.x += Math.cos(f.a) * v + Math.cos(f.a + Math.PI / 2) * sway * .4;
        head.y += Math.sin(f.a) * v + Math.sin(f.a + Math.PI / 2) * sway * .4;
        // Wrap softly at the edges
        const m = 80;
        if (head.x < -m) shift(f, w + 2 * m, 0); else if (head.x > w + m) shift(f, -w - 2 * m, 0);
        if (head.y < -m) shift(f, 0, h + 2 * m); else if (head.y > h + m) shift(f, 0, -h - 2 * m);
        follow(f);
    }
    function follow(f) {
        const seg = SEG * f.size;
        for (let i = 1; i < f.spine.length; i++) {
            const p = f.spine[i], q = f.spine[i - 1];
            const ang = Math.atan2(p.y - q.y, p.x - q.x);
            p.x = q.x + Math.cos(ang) * seg; p.y = q.y + Math.sin(ang) * seg;
        }
    }
    function shift(f, dx, dy) { f.spine.forEach((p) => { p.x += dx; p.y += dy; }); f.target = null; }

    function drawFish(f) {
        const s = f.spine, k = f.size;
        // Tail fin: two lobes that swish with the swimming phase
        const tail = s[s.length - 1], prev = s[s.length - 2];
        const ta = Math.atan2(tail.y - prev.y, tail.x - prev.x) + Math.sin(f.phase - 1.5) * .35;
        const fin = (side) => {
            const a = ta + side * .72;
            ctx.moveTo(tail.x, tail.y);
            ctx.quadraticCurveTo(tail.x + Math.cos(ta) * 12 * k, tail.y + Math.sin(ta) * 12 * k, tail.x + Math.cos(a) * 22 * k, tail.y + Math.sin(a) * 22 * k);
            ctx.quadraticCurveTo(tail.x + Math.cos(ta) * 6 * k, tail.y + Math.sin(ta) * 6 * k, tail.x, tail.y);
        };
        ctx.globalAlpha = .55;
        ctx.fillStyle = colors.accent2;
        ctx.beginPath(); fin(1); fin(-1); ctx.fill();
        // Side fins, flapping
        const p2 = s[2], a2 = Math.atan2(s[1].y - s[3].y, s[1].x - s[3].x), flap = Math.sin(f.phase * 1.3) * .3;
        ctx.beginPath();
        for (const side of [1, -1]) {
            const fa = a2 + side * (2.2 + flap);
            ctx.ellipse(p2.x + Math.cos(fa) * 10 * k, p2.y + Math.sin(fa) * 10 * k, 8 * k, 3.4 * k, fa, 0, Math.PI * 2);
        }
        ctx.fill();
        // Body: one union of circles, so the alpha stays even
        ctx.globalAlpha = f.golden ? .85 : bodyAlpha;
        ctx.fillStyle = f.golden ? "#f2b233" : colors.accent;
        ctx.beginPath();
        s.forEach((p, i) => { ctx.moveTo(p.x + PROFILE[i] * k, p.y); ctx.arc(p.x, p.y, PROFILE[i] * k, 0, Math.PI * 2); });
        ctx.fill();
        // Koi markings
        ctx.globalAlpha = .55;
        ctx.fillStyle = f.golden ? "#fff1c2" : colors.accent2;
        ctx.beginPath();
        for (const i of [1, 4, 5]) { const p = s[i]; ctx.moveTo(p.x + PROFILE[i] * .5 * k, p.y); ctx.arc(p.x, p.y, PROFILE[i] * .5 * k, 0, Math.PI * 2); }
        ctx.fill();
        // Eyes
        const a0 = Math.atan2(s[0].y - s[1].y, s[0].x - s[1].x);
        ctx.globalAlpha = .8;
        ctx.fillStyle = colors.eye;
        ctx.beginPath();
        for (const side of [1, -1]) {
            const ex = s[0].x + Math.cos(a0 + side * 1.0) * 4.4 * k, ey = s[0].y + Math.sin(a0 + side * 1.0) * 4.4 * k;
            ctx.moveTo(ex + 1.4 * k, ey); ctx.arc(ex, ey, 1.4 * k, 0, Math.PI * 2);
        }
        ctx.fill();
    }

    // ----- Solar system scene (Cosmos theme) -----
    // Tilted orbits around a glowing sun. Planets behind the sun are drawn first, smaller and dimmer,
    // so they pass behind and in front of it. Scrolling speeds time up; hovering a planet names it.
    const PLANETS = [
        { name: "Mercury", fact: "a year lasts 88 days",              r: 1,    size: 2.6, color: "#b9b2aa", period: .24 },
        { name: "Venus",   fact: "hotter than Mercury",               r: 1.45, size: 4.2, color: "#e9c88f", period: .62 },
        { name: "Earth",   fact: "you are here",                      r: 1.95, size: 4.6, color: "#4f8fe8", period: 1, moon: true },
        { name: "Mars",    fact: "home of Olympus Mons",              r: 2.5,  size: 3.4, color: "#dd6a43", period: 1.88 },
        { name: "Jupiter", fact: "a storm bigger than Earth",         r: 3.75, size: 10,  color: "#d9a46a", period: 11.86, bands: true },
        { name: "Saturn",  fact: "light enough to float",             r: 4.85, size: 8.4, color: "#e6cf8e", period: 29.4, ring: true },
        { name: "Uranus",  fact: "rolls around the sun on its side",  r: 5.85, size: 6,   color: "#93e2e6", period: 84 },
        { name: "Neptune", fact: "winds of 2,000 km/h",               r: 6.75, size: 5.8, color: "#5a78f2", period: 164.8 },
    ].map((p) => ({ ...p, a: rand(0, Math.PI * 2) }));
    const stars = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), s: rand(.4, 1.4), ph: rand(0, 6), sp: rand(.6, 1.8) }));
    const belt = Array.from({ length: 150 }, () => ({ a: rand(0, Math.PI * 2), r: rand(3.02, 3.32), s: rand(.5, 1.3) }));
    const comets = [];
    let warp = 1, lastScroll = scrollY, nextComet = 0;
    const TILT = .36;

    function geometry() {
        const wide = w >= 1024;
        return wide ? { cx: w * .16, cy: h * .76, R0: Math.min(w, h) * .105 }
                    : { cx: w * .86, cy: h * .16, R0: Math.min(w, h) * .085 };
    }
    function shade(x, y, rad, color, sx, sy) {
        // Lit from the sun: bright on the near side, dark on the far side
        const dx = sx - x, dy = sy - y, d = Math.hypot(dx, dy) || 1;
        const g = ctx.createRadialGradient(x + dx / d * rad * .5, y + dy / d * rad * .5, rad * .1, x, y, rad * 1.15);
        g.addColorStop(0, "#ffffff"); g.addColorStop(.18, color); g.addColorStop(1, "#05060c");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    function solar(dt, now) {
        const { cx, cy, R0 } = geometry();
        // Time warp from scrolling
        const sv = Math.abs(scrollY - lastScroll); lastScroll = scrollY;
        warp += (1 + Math.min(sv, 80) * .35 - warp) * .08;
        const t = now / 1000;

        // Stars
        ctx.fillStyle = "#ffffff";
        for (const s of stars) {
            ctx.globalAlpha = .25 + .55 * (.5 + .5 * Math.sin(t * s.sp + s.ph));
            ctx.fillRect(s.x * w, s.y * h, s.s, s.s);
        }
        // Orbits
        ctx.globalAlpha = .22; ctx.strokeStyle = colors.accent2; ctx.lineWidth = 1;
        for (const p of PLANETS) { ctx.beginPath(); ctx.ellipse(cx, cy, p.r * R0, p.r * R0 * TILT, 0, 0, Math.PI * 2); ctx.stroke(); }
        // Asteroid belt
        ctx.fillStyle = colors.accent2;
        for (const b of belt) {
            b.a += .0016 * warp * dt / Math.pow(b.r, 1.1);
            const x = cx + Math.cos(b.a) * b.r * R0, y = cy + Math.sin(b.a) * b.r * R0 * TILT;
            ctx.globalAlpha = .25 + .25 * Math.sin(b.a);
            ctx.fillRect(x, y, b.s, b.s);
        }
        // Planet positions (Earth goes round in about 40 s; outer planets are compressed so they still move)
        const base = (Math.PI * 2 / 40) / 60;
        const pos = PLANETS.map((p) => {
            p.a += base * warp * dt / Math.pow(p.period, .55);
            const depth = Math.sin(p.a);
            return { p, x: cx + Math.cos(p.a) * p.r * R0, y: cy + depth * p.r * R0 * TILT, depth, k: .78 + .22 * (depth + 1) / 2 };
        });
        const drawPlanet = (q) => {
            const { p, x, y, k } = q, rad = p.size * k * (R0 / 95);
            ctx.globalAlpha = .55 + .45 * (q.depth + 1) / 2;
            if (p.ring) {   // back half of the ring
                ctx.strokeStyle = "#e9d9a8"; ctx.lineWidth = rad * .35;
                ctx.beginPath(); ctx.ellipse(x, y, rad * 2.1, rad * .7, -.35, Math.PI, Math.PI * 2); ctx.stroke();
            }
            shade(x, y, rad, p.color, cx, cy);
            if (p.bands) {
                ctx.save(); ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.clip();
                ctx.fillStyle = "#8a5a35"; ctx.globalAlpha *= .45;
                for (const o of [-.45, -.1, .3]) ctx.fillRect(x - rad, y + o * rad, rad * 2, rad * .16);
                ctx.restore();
            }
            if (p.ring) {   // front half
                ctx.strokeStyle = "#f3e6bd"; ctx.lineWidth = rad * .35;
                ctx.beginPath(); ctx.ellipse(x, y, rad * 2.1, rad * .7, -.35, 0, Math.PI); ctx.stroke();
            }
            if (p.moon) {
                const ma = t * 1.6 * warp, mx = x + Math.cos(ma) * rad * 2.6, my = y + Math.sin(ma) * rad * 2.6 * .5;
                ctx.fillStyle = "#cfcfd6"; ctx.beginPath(); ctx.arc(mx, my, Math.max(1, rad * .3), 0, Math.PI * 2); ctx.fill();
            }
            q.rad = rad;
        };
        pos.filter((q) => q.depth < 0).sort((a, b) => a.depth - b.depth).forEach(drawPlanet);
        // The sun
        const pulse = 1 + .04 * Math.sin(t * 1.3), sr = R0 * .34;
        let g = ctx.createRadialGradient(cx, cy, sr * .5, cx, cy, sr * 4.2 * pulse);
        g.addColorStop(0, "rgba(255, 196, 110, .55)"); g.addColorStop(.35, "rgba(255, 150, 70, .16)"); g.addColorStop(1, "rgba(255, 120, 60, 0)");
        ctx.globalAlpha = 1; ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, sr * 4.2 * pulse, 0, Math.PI * 2); ctx.fill();
        g = ctx.createRadialGradient(cx - sr * .25, cy - sr * .25, sr * .1, cx, cy, sr);
        g.addColorStop(0, "#fff6dc"); g.addColorStop(.45, "#ffc35e"); g.addColorStop(1, "#ff7a2f");
        ctx.fillStyle = g; ctx.shadowColor = "#ffb347"; ctx.shadowBlur = 30;
        ctx.beginPath(); ctx.arc(cx, cy, sr, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        pos.filter((q) => q.depth >= 0).sort((a, b) => a.depth - b.depth).forEach(drawPlanet);

        lastSolar = { pos, cx, cy, sr };
        // Shooting stars: every few seconds, the odd shower, one per click, and a stream of slow ones to catch in the game
        if (game.on) {
            quizScene(dt, now);
        } else if (now > nextComet) {
            if (Math.random() < .18) shower(); else launch(rand(.3, 1) * w, rand(0, .4) * h);
            nextComet = now + rand(2500, 6000);
        }
        ctx.lineCap = "round";
        for (let i = comets.length - 1; i >= 0; i--) {
            const c = comets[i];
            c.x += c.vx * dt; c.y += c.vy * dt; c.life -= dt;
            if (c.life <= 0 || c.x < -200 || c.y > h + 200) { comets.splice(i, 1); continue; }
            const a = Math.min(1, c.life / 30), L = c.tail;
            const tg = ctx.createLinearGradient(c.x, c.y, c.x - c.vx * L, c.y - c.vy * L);
            tg.addColorStop(0, `rgba(${c.col},${a})`); tg.addColorStop(1, `rgba(${c.col},0)`);
            ctx.globalAlpha = 1; ctx.strokeStyle = tg; ctx.lineWidth = c.w;
            ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x - c.vx * L, c.y - c.vy * L); ctx.stroke();
            // A bright head
            ctx.globalAlpha = a; ctx.fillStyle = `rgb(${c.col})`; ctx.shadowColor = `rgb(${c.col})`; ctx.shadowBlur = c.target ? 16 : 8;
            ctx.beginPath(); ctx.arc(c.x, c.y, c.w * .9, 0, Math.PI * 2); ctx.fill();
            ctx.shadowBlur = 0;
        }
        // Hover a planet: name + a short fact
        const hit = pos.find((q) => Math.hypot(pointer.x - q.x, pointer.y - q.y) < (q.rad || 4) + 10);
        if (hit) {
            const label = `${hit.p.name} · ${hit.p.fact}`;
            ctx.font = "600 11px 'JetBrains Mono', monospace";
            const tw = ctx.measureText(label).width, lx = hit.x + hit.rad + 10, ly = hit.y - hit.rad - 8;
            ctx.globalAlpha = .9; ctx.fillStyle = colors.bg2;
            ctx.fillRect(lx - 6, ly - 13, tw + 12, 20);
            ctx.globalAlpha = 1; ctx.fillStyle = colors.accent2; ctx.fillText(label, lx, ly + 1);
            ctx.strokeStyle = colors.accent2; ctx.globalAlpha = .6; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(hit.x, hit.y, hit.rad + 5, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }
    function launch(x, y, o = {}) {
        const a = o.a ?? rand(2.3, 2.8), sp = o.sp ?? rand(7, 11);     // heading down and to the left
        const col = Math.random() < .35 ? "255,222,160" : Math.random() < .2 ? "170,200,255" : "255,255,255";
        comets.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: o.life ?? rand(40, 70), w: o.w ?? 2,
                      tail: o.target ? 22 : o.tail ?? 14, col, target: !!o.target });
    }
    function shower() {
        const n = 5 + Math.floor(Math.random() * 4), x0 = rand(.55, 1) * w, y0 = rand(0, .25) * h, a = rand(2.4, 2.7);
        for (let i = 0; i < n; i++) setTimeout(() => launch(x0 + rand(-160, 160), y0 + rand(-60, 60), { a: a + rand(-.05, .05), sp: rand(9, 13) }), i * rand(120, 260));
    }
    // A long shooting star as each section scrolls into view, and one across the top when the page opens
    function sectionStar(el) {
        if (scene !== "solar" || game.on) return;
        const r = el.getBoundingClientRect(), y = Math.max(24, Math.min(h * .5, r.top - 30));
        launch(rand(.65, 1) * w, y, { a: rand(2.6, 2.8), sp: rand(12, 15), life: 75, w: 2.6, tail: 18 });
    }

    function quizRound() {
        const q = quiz.qs[quiz.i];
        if (!q) return endGame();
        const lanes = shuffle(w < 700 ? [.3, .44, .58, .72] : [.28, .42, .56, .7]);
        const frames = (w < 700 ? 10 : 12) * 60;
        quiz.stars = shuffle([q[1], q[2], q[3], q[4]]).map((t, k) => ({
            t, ok: t === q[1], x: w + 40 + k * rand(40, 110), y: lanes[k] * h, vx: -(w + 520) / frames, vy: .06, state: "fly" }));
        quiz.state = "ask";
        setQuestion(`Q${quiz.i + 1}/${quiz.qs.length} · ${q[0]}`);
    }
    function quizNext(now, delay, msg, cls) {
        quiz.state = "reveal"; quiz.until = now + delay;
        if (msg) setQuestion(msg, cls);
    }
    function quizScene(dt, now) {
        if (quiz.state === "reveal" && now > quiz.until) { quiz.i++; return quizRound(); }
        let onScreen = false;
        ctx.font = (w < 700 ? "600 13px" : "600 14.5px") + " 'JetBrains Mono', monospace";
        ctx.lineCap = "round";
        for (const s of quiz.stars) {
            if (s.state === "fly" || s.state === "show") { s.x += s.vx * dt; s.y += s.vy * dt; }
            if (s.x > -40) onScreen = true;
            const fade = s.state === "gone" ? 0 : quiz.state === "reveal" && s.state === "fly" ? .25 : 1;
            if (!fade) continue;
            const col = s.state === "wrong" ? "248,113,113" : s.state === "show" || s.state === "hit" ? "74,222,128" : "255,226,160";
            // Tail and head
            const tg = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 40, s.y - s.vy * 40);
            tg.addColorStop(0, `rgba(${col},${.9 * fade})`); tg.addColorStop(1, `rgba(${col},0)`);
            ctx.globalAlpha = 1; ctx.strokeStyle = tg; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 40, s.y - s.vy * 40); ctx.stroke();
            ctx.globalAlpha = fade; ctx.fillStyle = `rgb(${col})`; ctx.shadowColor = `rgb(${col})`; ctx.shadowBlur = 16;
            ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
            // Command label in a pill just above the head
            const tw = ctx.measureText(s.t).width, px = s.x - 12, py = s.y - 38, pw = tw + 22, ph = 28;
            s.box = { x: px, y: py, w: pw, h: ph };
            ctx.globalAlpha = .92 * fade; ctx.fillStyle = colors.bg2;
            ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px, py, pw, ph, 8) : ctx.rect(px, py, pw, ph); ctx.fill();
            ctx.globalAlpha = fade; ctx.strokeStyle = `rgba(${col},.7)`; ctx.lineWidth = 1; ctx.stroke();
            ctx.fillStyle = `rgb(${col})`; ctx.fillText(s.t, px + 11, py + 19);
        }
        ctx.globalAlpha = 1;
        if (quiz.state === "ask" && !onScreen) {
            const q = quiz.qs[quiz.i];
            quiz.streak = 0;
            quizNext(now, 3000, `⌛ Too slow · it was  ${q[1]}  · ${q[5]}`, "miss");
        }
    }
    function quizAnswer(s, now) {
        if (quiz.state !== "ask") return;
        const q = quiz.qs[quiz.i];
        if (s.ok) {
            game.score++; quiz.streak++; s.state = "hit"; burst(s.x, s.y, "#4ade80");
            quizNext(now, 2000, `✓ ${q[1]}${quiz.streak >= 2 ? `  · 🔥 ${quiz.streak} in a row` : ""}  · ${q[5]}`, "ok");
        } else {
            s.state = "wrong"; burst(s.x, s.y, "#f87171"); pops.pop();
            quiz.stars.forEach((o) => { if (o.ok) o.state = "show"; });
            quiz.streak = 0;
            quizNext(now, 3000, `✗ It was  ${q[1]}  · ${q[5]}`, "bad");
        }
        hudRender();
    }

    // ----- Wisps: the fireflies of the Midnight theme -----
    function makeWisp(anywhere) {
        return { x: rand(0, w), y: rand(0, h), vx: rand(-.5, .5), vy: rand(-.5, .5),
                 r: rand(2.2, 3.8), ph: rand(0, 6) };
    }
    function wispScene(dt, now) {
        const t = now / 1000, fast = game.on ? 2.3 : 1, max = .7 * fast;
        ctx.fillStyle = colors.accent;
        for (const p of wisps) {
            p.ph += .02 * dt;
            p.vx += rand(-.06, .06); p.vy += rand(-.06, .06);
            const v = Math.hypot(p.vx, p.vy); if (v > max) { p.vx *= max / v; p.vy *= max / v; }
            p.x += p.vx * dt * fast; p.y += p.vy * dt * fast;
            if (p.x < -20) p.x = w + 20; else if (p.x > w + 20) p.x = -20;
            if (p.y < -20) p.y = h + 20; else if (p.y > h + 20) p.y = -20;
            const glowA = .35 + .65 * Math.max(0, Math.sin(t * 1.7 + p.ph * 3));
            ctx.globalAlpha = glowA * .22;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3.4, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = glowA * .9; ctx.shadowColor = colors.accent; ctx.shadowBlur = 12;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
            ctx.shadowBlur = 0;
        }
        ctx.globalAlpha = 1;
    }

    // ----- The game -----
    const near = (x, y, px, py, r) => Math.hypot(x - px, y - py) < r;
    function hitTest(x, y) {
        if (scene === "koi") return school.find((f) => f.spine.some((p, i) => near(x, y, p.x, p.y, PROFILE[i] * f.size + 9)));
        if (scene === "wisps") return wisps.find((p) => near(x, y, p.x, p.y, p.r + 16));
        if (scene === "solar") {
            if (game.on) return quiz.stars.find((s) => s.state === "fly" && (near(x, y, s.x, s.y, 24) ||
                (s.box && x >= s.box.x - 6 && x <= s.box.x + s.box.w + 6 && y >= s.box.y - 6 && y <= s.box.y + s.box.h + 6)));
            const c = comets.find((c) => near(x, y, c.x, c.y, 30) || near(x, y, c.x - c.vx * 4, c.y - c.vy * 4, 22));
            if (c) return c;
            if (!lastSolar) return null;
            if (near(x, y, lastSolar.cx, lastSolar.cy, lastSolar.sr * 1.3)) return "sun";
            return lastSolar.pos.find((q) => near(x, y, q.x, q.y, (q.rad || 4) + 12));
        }
        return null;
    }
    function burst(x, y, color) {
        for (let i = 0; i < 14; i++) {
            const a = rand(0, Math.PI * 2), v = rand(1.2, 3.6);
            sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(24, 42), color });
        }
        pops.push({ x, y, age: 0 });
    }
    function respawnEdge(f) {
        const n = spawn(), side = Math.random() < .5;
        const x = side ? (Math.random() < .5 ? -60 : w + 60) : rand(0, w), y = side ? rand(0, h) : (Math.random() < .5 ? -60 : h + 60);
        n.a = Math.atan2(h / 2 - y, w / 2 - x);
        n.spine.forEach((p, i) => { p.x = x - Math.cos(n.a) * i * SEG * n.size; p.y = y - Math.sin(n.a) * i * SEG * n.size; });
        Object.assign(f, n);
    }
    function catchIt(target, x, y) {
        if (scene === "solar") return quizAnswer(target, performance.now());
        game.score++;
        if (scene === "koi") { burst(x, y, colors.accent); ripples.push({ x, y, r: 3, a: .8 }); respawnEdge(target); }
        else if (scene === "wisps") { burst(target.x, target.y, colors.accent); Object.assign(target, makeWisp(false)); target.x = Math.random() < .5 ? -20 : w + 20; }
        hudRender();
    }
    function effects(dt) {
        for (let i = sparks.length - 1; i >= 0; i--) {
            const p = sparks[i];
            p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .95; p.vy *= .95; p.life -= dt;
            if (p.life <= 0) { sparks.splice(i, 1); continue; }
            ctx.globalAlpha = Math.min(1, p.life / 20); ctx.fillStyle = p.color;
            ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        }
        ctx.font = "700 15px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
        for (let i = pops.length - 1; i >= 0; i--) {
            const p = pops[i];
            p.age += dt;
            if (p.age > 50) { pops.splice(i, 1); continue; }
            ctx.globalAlpha = 1 - p.age / 50; ctx.fillStyle = colors.accent2;
            ctx.fillText(p.txt || "+1", p.x, p.y - 14 - p.age * .6);
        }
        ctx.textAlign = "start"; ctx.globalAlpha = 1;
    }

    // ----- Koi fishing -----
    const fishValue = (f) => f.golden ? [5, "golden koi"] : f.size >= 1.08 ? [2, "big koi"] : [1, "koi"];
    function fishStart(now) {
        const x = pointer.x > -1e3 ? pointer.x : w / 2, y = pointer.y > -1e3 ? pointer.y : h / 2;
        Object.assign(fishing, { x, y: -30, tx: x, ty: y, speed: 0, state: "idle", f: null, rest: now + 700, caught: 0, touch: lastTouch, streak: 0 });
        school.forEach((f) => { f.golden = false; f.spook = 0; });
        school[Math.floor(Math.random() * school.length)].golden = true;
        document.body.classList.add("fishing");
        setQuestion(coarse ? "Tap to drop the bobber near a koi. When it plunges, tap! Golden koi add time." : "Hold the bobber near a koi. When it plunges, click! Golden koi add time.", "miss");
        setTimeout(() => { if (fishingOn()) qline.hidden = true; }, 4500);
    }
    function fishStop() {
        document.body.classList.remove("fishing");
        fishing.state = "idle"; fishing.f = null;
        school.forEach((f) => { f.golden = false; f.spook = 0; });
    }
    function fishMiss(text, now, gentle) {
        if (fishing.f) fishing.f.spook = now + (gentle ? 700 : 1600);
        pops.push({ x: fishing.x, y: fishing.y - 6, age: 0, txt: text });
        if (fishing.streak >= 3) pops.push({ x: fishing.x, y: fishing.y + 18, age: 0, txt: "streak lost" });
        Object.assign(fishing, { state: "idle", f: null, rest: now + (gentle ? 250 : 500), streak: gentle ? fishing.streak : 0 });
    }
    function fishUpdate(dt, now) {
        const F = fishing;
        if (F.state === "reel") {
            const t = Math.min(1, (now - F.t0) / 800), e = t * t;
            F.x = F.sx + (F.sx < w / 2 ? 40 : -40) * e; F.y = F.sy + (-80 - F.sy) * e;
            const f = F.f, head = f.spine[0];
            head.x = F.x + Math.sin(now / 45) * 4; head.y = F.y + 8; f.phase += .6 * dt; follow(f);
            if (t >= 1) {
                let [pts, label] = fishValue(f);
                F.caught++; F.streak++;
                const extras = [];
                if (F.perfect) { pts += 1; extras.push("perfect"); }
                if (F.streak >= 3) { pts += 1; extras.push(`🔥 ${F.streak} streak`); }
                if (f.golden) { game.end += 5000; extras.push("+5s"); }
                game.score += pts;
                pops.push({ x: F.sx, y: Math.max(40, F.sy * .35), age: 0, txt: `+${pts} ${label}` });
                if (extras.length) pops.push({ x: F.sx, y: Math.max(40, F.sy * .35) + 22, age: 0, txt: extras.join(" · ") });
                respawnEdge(f); f.golden = Math.random() < .14; f.spook = 0;
                Object.assign(F, { state: "idle", f: null, rest: now + 500, y: -30 });
                hudRender();
            }
            return;
        }
        if (!F.touch) { F.tx = Math.max(10, Math.min(w - 10, pointer.x)); F.ty = Math.max(30, Math.min(h - 10, pointer.y)); }
        const ox = F.x, oy = F.y, k = Math.min(1, .16 * dt);
        F.x += (F.tx - F.x) * k; F.y += (F.ty - F.y) * k;
        F.speed = Math.hypot(F.x - ox, F.y - oy) / dt;
        // Dragging the line fast spooks every koi close by
        if (F.speed > 32 && now > F.rest) {
            for (const f of school) if (Math.hypot(f.spine[0].x - F.x, f.spine[0].y - F.y) < 90) f.spook = now + 900;
            if (F.state !== "idle") fishMiss("easy, too fast", now, true);
        }
        if (F.state === "idle" && now > F.rest) {
            const f = school.find((f) => !(f.spook > now) && Math.hypot(f.spine[0].x - F.x, f.spine[0].y - F.y) < 26 * f.size);
            if (f) Object.assign(F, { state: "nibble", f, until: now + rand(350, 1000) });
        } else if (F.state === "nibble") {
            if (Math.hypot(F.f.spine[0].x - F.x, F.f.spine[0].y - F.y) > 70) Object.assign(F, { state: "idle", f: null });
            else if (now > F.until) {
                Object.assign(F, { state: "bite", until: now + BITE_MS, biteAt: now });
                ripples.push({ x: F.x, y: F.y, r: 3, a: .9 }, { x: F.x, y: F.y, r: 10, a: .6 });
                pops.push({ x: F.x, y: F.y - 22, age: 0, txt: coarse ? "TAP!" : "CLICK!" });
            }
        } else if (F.state === "bite" && now > F.until) fishMiss("stole the bait!", now);
    }
    function fishStrike(e, now) {
        const F = fishing;
        F.touch = e.pointerType !== "mouse";
        if (F.state === "bite") {
            Object.assign(F, { state: "reel", t0: now, sx: F.x, sy: F.y, perfect: now - F.biteAt < PERFECT_MS });
            burst(F.x, F.y, colors.accent); ripples.push({ x: F.x, y: F.y, r: 4, a: .9 });
            qline.hidden = true;
        } else if (F.state === "nibble") fishMiss("too early, wait for the plunge", now, true);
        else if (F.state === "idle") {
            if (F.touch) { F.tx = e.clientX; F.ty = Math.max(30, e.clientY); }
            ripples.push({ x: F.touch ? e.clientX : F.x, y: F.touch ? e.clientY : F.y, r: 2, a: .4 });
        }
    }
    function drawTackle(now) {
        const F = fishing;
        if (!fishingOn()) return;
        let bob = 0, sink = 0;
        if (F.state === "nibble") bob = Math.sin(now / 55) * 1.6 + (Math.sin(now / 230) > .7 ? 2.5 : 0);
        if (F.state === "bite") { bob = 5 + Math.sin(now / 40) * 1.5; sink = .45; }
        const bx = F.x, by = F.y + bob, tipX = bx + (bx < w / 2 ? 70 : -70), tipY = -8;
        ctx.globalAlpha = .75; ctx.strokeStyle = colors.accent; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(tipX, tipY);
        ctx.quadraticCurveTo((tipX + bx) / 2, by * .6 + 24, bx, by - 6); ctx.stroke();
        // The bobber: a two-tone float, half under when a koi bites
        ctx.globalAlpha = 1 - sink * .6;
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = colors.accent; ctx.beginPath(); ctx.arc(bx, by, 6, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = colors.accent; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx, by - 6); ctx.lineTo(bx, by - 10); ctx.stroke();
        if (F.state === "bite") {
            const left = Math.max(0, (F.until - now) / BITE_MS);
            ctx.globalAlpha = .85; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.arc(bx, by, 16 + Math.sin(now / 70) * 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
            ctx.lineWidth = 1.2;
        }
        if (F.state === "bite" || F.state === "nibble") {
            ctx.globalAlpha = F.state === "bite" ? .6 : .25;
            ctx.beginPath(); ctx.ellipse(bx, by + 4, 12 + Math.sin(now / 90) * 2, 4, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    const hud = document.createElement("div");
    hud.className = "game-hud"; hud.hidden = true; hud.setAttribute("role", "status");
    hud.innerHTML = `<b class="g-name"></b><span class="g-score"></span><span class="g-time"></span><span class="g-best"></span>` +
        `<button class="g-again" type="button" hidden>Play again</button><button class="g-x" type="button" aria-label="Close the game">✕</button>`;
    document.body.appendChild(hud);
    const qline = document.createElement("div");
    qline.className = "game-q"; qline.hidden = true; qline.setAttribute("aria-live", "polite");
    document.body.appendChild(qline);
    function setQuestion(text, cls) { qline.textContent = text; qline.className = "game-q" + (cls ? " " + cls : ""); qline.hidden = false; }
    const chip = document.createElement("button");
    chip.type = "button"; chip.className = "game-chip"; chip.hidden = true;
    document.body.appendChild(chip);
    const bestOf = (k) => { try { return +localStorage.getItem("game-best-" + k) || 0; } catch { return 0; } };
    function hudRender(over) {
        const g = GAMES[game.key], best = bestOf(game.key);
        hud.querySelector(".g-name").textContent = over ? (g.quiz && quiz.i >= quiz.qs.length ? "Done!" : "Time!") : g.name;
        hud.querySelector(".g-score").textContent = g.quiz ? `${game.score}/${quiz.qs.length} ${g.noun}` : `${game.score} ${g.noun}`;
        hud.querySelector(".g-time").textContent = over ? "" : `${Math.floor(game.left / 60)}:${String(game.left % 60).padStart(2, "0")}`;
        hud.querySelector(".g-best").textContent = over && game.score > 0 && game.score >= best ? "new best!" : `best ${best}`;
    }
    let hideTimer = 0, tickTimer = 0;
    function startGame() {
        clearTimeout(hideTimer); clearInterval(tickTimer);
        tickTimer = setInterval(() => gameTick(performance.now()), 250);
        game.key = gameKey();
        const secs = GAMES[game.key].secs || 30;
        Object.assign(game, { on: true, score: 0, end: performance.now() + secs * 1000, left: secs, nextSpawn: 0 });
        qline.hidden = true;
        if (GAMES[game.key].quiz) { quiz.qs = shuffle(QUESTIONS.slice()).slice(0, QUIZ_LEN); quiz.i = 0; quiz.streak = 0; comets.length = 0; quizRound(); }
        food.length = 0;
        if (game.key === "koi") fishStart(performance.now());
        hud.hidden = false; hud.classList.remove("over"); hud.querySelector(".g-again").hidden = true;
        document.body.classList.add("playing");
        chip.hidden = true;
        try { localStorage.setItem("game-seen", "1"); } catch { /* private mode */ }
        hudRender();
    }
    function endGame() {
        game.on = false; clearInterval(tickTimer);
        document.body.classList.remove("playing");
        const best = bestOf(game.key);
        if (game.score > best) try { localStorage.setItem("game-best-" + game.key, String(game.score)); } catch { /* private mode */ }
        hudRender(true);
        if (game.score > best) hud.querySelector(".g-best").textContent = "new best!";
        hud.classList.add("over"); hud.querySelector(".g-again").hidden = false;
        if (game.key === "koi") { setQuestion(fishing.caught ? `${fishing.caught} koi landed for ${game.score} points.` : "No bites this time. The koi are patient. Try again?", "miss"); fishStop(); }
        if (GAMES[game.key].quiz) setQuestion(game.score === quiz.qs.length ? "Perfect run. Every command right." : game.score >= quiz.qs.length / 2 ? "Nice. You know your stuff." : "Every round mixes new questions. Try another?");
        quiz.stars = [];
        setTimeout(() => { if (!game.on) qline.hidden = true; }, 5000);
        hideTimer = setTimeout(() => { hud.hidden = true; }, 12000);
    }
    function quitGame() {
        game.on = false; clearTimeout(hideTimer); clearInterval(tickTimer);
        document.body.classList.remove("playing");
        hud.hidden = true; qline.hidden = true; quiz.stars = [];
        fishStop();
    }
    function gameTick(now) {
        const left = Math.max(0, Math.ceil((game.end - now) / 1000));
        if (left !== game.left) { game.left = left; hudRender(); }
        if (game.on && now >= game.end) endGame();
    }
    hud.querySelector(".g-again").addEventListener("click", startGame);
    hud.querySelector(".g-x").addEventListener("click", quitGame);
    chip.addEventListener("click", () => { chip.hidden = true; if (scene !== "none") startGame(); });
    document.addEventListener("click", (e) => { if (e.target.closest(".egg-play")) { e.preventDefault(); startGame(); } });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && (game.on || !hud.hidden)) quitGame(); });

    function koiScene(dt, now) {
        if (glow) { ctx.shadowColor = colors.accent; ctx.shadowBlur = 12; } else ctx.shadowBlur = 0;
        if (fishingOn()) fishUpdate(dt, now);
        for (const f of school) {
            if (!(fishingOn() && fishing.state === "reel" && f === fishing.f)) { steer(f, now); move(f, dt); }
            drawFish(f);
        }
        ctx.shadowBlur = 0;
        drawTackle(now);
        // Food pellets bob and slowly fade
        for (let i = food.length - 1; i >= 0; i--) {
            const p = food[i];
            p.age += dt;
            if (p.age > 600) { food.splice(i, 1); continue; }
            ctx.globalAlpha = .9 * (1 - p.age / 600);
            ctx.fillStyle = colors.accent2;
            ctx.beginPath(); ctx.arc(p.x, p.y + Math.sin(p.age / 12) * 1.5, 2.6, 0, Math.PI * 2); ctx.fill();
        }
        // Ripples
        ctx.lineWidth = 1.2;
        for (let i = ripples.length - 1; i >= 0; i--) {
            const r = ripples[i];
            r.r += 1.1 * dt; r.a -= .012 * dt;
            if (r.a <= 0) { ripples.splice(i, 1); continue; }
            ctx.globalAlpha = r.a;
            ctx.strokeStyle = colors.accent;
            ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
            if (r.r > 14) { ctx.globalAlpha = r.a * .5; ctx.beginPath(); ctx.arc(r.x, r.y, r.r * .6, 0, Math.PI * 2); ctx.stroke(); }
        }
        ctx.globalAlpha = 1;
    }
    function frame(now) {
        requestAnimationFrame(frame);
        if (document.hidden || document.body.classList.contains("magic")) { last = now; return; }
        const dt = Math.min(3, (now - (last || now)) / 16.7); last = now;
        ctx.clearRect(0, 0, w, h);
        if (scene === "solar") solar(dt, now);
        else if (scene === "koi") koiScene(dt, now);
        else if (scene === "wisps") wispScene(dt, now);
        effects(dt);
    }

    addEventListener("resize", resize);
    addEventListener("pointermove", (e) => {
        const now = performance.now();
        pointer.speed = Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
        pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = now;
        // A pointer cursor over a creature you can click
        const can = !game.on && e.pointerType === "mouse" && !e.target.closest("a, button, input, " + TEXTY) && !!hitTest(e.clientX, e.clientY);
        document.body.classList.toggle("can-play", can);
    }, { passive: true });
    // Click a creature to start the game; during the game, click them to catch them.
    // Otherwise a click or tap on empty space (not a link, button or text you may be selecting) feeds the fish.
    const TEXTY = "p, li, h1, h2, h3, h4, dd, dt, pre";
    addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || e.target.closest("a, button, input, .terminal, .quest, .theme-menu, .game-hud, .quest-toast, .game-q")) return;
        const hit = hitTest(e.clientX, e.clientY);
        if (fishingOn()) return fishStrike(e, performance.now());
        if (game.on) { if (hit) catchIt(hit, e.clientX, e.clientY); else if (scene === "koi") ripples.push({ x: e.clientX, y: e.clientY, r: 2, a: .35 }); return; }
        if (e.pointerType !== "mouse") { if (!hit && !e.target.closest(TEXTY)) feedOrLaunch(e); return; }
        if (e.target.closest(TEXTY)) return;
        if (hit) return startGame();
        feedOrLaunch(e);
    });
    addEventListener("click", (e) => {
        if (game.on || !lastTouch || e.target.closest("a, button, input, .terminal, .quest, .theme-menu, .game-hud, .quest-toast, .game-q")) return;
        if (hitTest(e.clientX, e.clientY)) startGame();
    });
    let lastTouch = false;
    addEventListener("pointerdown", (e) => { lastTouch = e.pointerType !== "mouse"; }, true);
    function feedOrLaunch(e) {
        if (scene === "solar") return launch(e.clientX, e.clientY);
        if (scene !== "koi") return;
        for (let i = 0; i < 3; i++) food.push({ x: e.clientX + rand(-14, 14), y: e.clientY + rand(-10, 10), age: 0 });
        ripples.push({ x: e.clientX, y: e.clientY, r: 2, a: .7 });
        if (food.length > 18) food.splice(0, food.length - 18);
    }
    resize();
    for (let i = 0; i < (innerWidth < 700 ? 4 : 7); i++) school.push(spawn());
    requestAnimationFrame(frame);
    const seenSections = new WeakSet();
    const secIO = new IntersectionObserver((entries) => entries.forEach((en) => {
        if (!en.isIntersecting || seenSections.has(en.target)) return;
        seenSections.add(en.target);
        sectionStar(en.target);
    }), { threshold: .2 });
    setTimeout(() => {
        $$("main section").forEach((el) => secIO.observe(el));
        if (scene === "solar") launch(w * .95, h * .06, { a: 2.72, sp: 14, life: 90, w: 2.8, tail: 20 });
    }, 1200);
    setTimeout(() => {
        let seen = false;
        try { seen = !!localStorage.getItem("game-seen"); } catch { /* private mode */ }
        if (seen || game.on || scene === "none") return;
        chip.textContent = "🎮 " + hintFor(gameKey()) + (coarse ? " · or tap here" : " · or click here");
        chip.hidden = false;
        setTimeout(() => { chip.hidden = true; }, 9000);
    }, 6000);

    return {
        setTheme(name) {
            const s = getComputedStyle(document.documentElement);
            colors = { accent: s.getPropertyValue("--accent").trim(), accent2: s.getPropertyValue("--accent-2").trim(),
                       eye: name === "blossom" ? "#ffffff" : s.getPropertyValue("--bg").trim() };
            glow = name !== "blossom";
            bodyAlpha = glow ? .62 : .55;
            colors.bg2 = s.getPropertyValue("--bg-2").trim();
            // Each theme's living scene: koi in Blossom, the solar system in Cosmos, wisps elsewhere
            if (game.on) quitGame();
            scene = name === "blossom" ? "koi" : name === "cosmos" ? "solar" : name === "midnight" ? "wisps" : "none";
            school.active = scene === "koi";
            wispKind = name;
            wisps.length = 0;
            if (scene === "wisps") for (let i = 0; i < (innerWidth < 700 ? 7 : 11); i++) wisps.push(makeWisp(true));
            const egg = $(".egg");
            if (egg) egg.innerHTML = `${hintFor(gameKey())} · <button class="egg-play" type="button">play now</button>` + (coarse ? "" : ` · press <kbd>/</kbd> for something else`);
        },
        shower() { if (scene === "solar") shower(); },
    };
})();

// ---------- Themes: a picker with previews; the new theme grows as a circle from the click ----------
const THEMES = ["blossom", "midnight", "cosmos"];
const root = document.documentElement;
// A theme saved before Aurora and Ember were retired falls back to the default
function allowed(name) { return THEMES.includes(name); }
function currentTheme() { return allowed(root.dataset.theme) ? root.dataset.theme : "cosmos"; }
function applyTheme(name, save) {
    root.dataset.theme = name;
    // Only remember a theme the visitor picked, so the default can change later
    if (save) try { localStorage.setItem("theme-choice", name); } catch { /* private mode */ }
    $$(".theme-opt[data-set-theme]").forEach((o) => o.setAttribute("aria-checked", String(o.dataset.setTheme === name)));
    $$(".theme-name").forEach((el) => { el.textContent = name[0].toUpperCase() + name.slice(1); });
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(root).getPropertyValue("--bg").trim();
    bg.setTheme(name);
    pond.setTheme(name);
}
function setTheme(name, from) {
    if (!allowed(name) || name === currentTheme()) return;
    if (!document.startViewTransition || reduceMotion) return applyTheme(name, true);
    const x = from ? from.x : innerWidth / 2, y = from ? from.y : innerHeight / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(() => applyTheme(name, true)).ready.then(() => {
        root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
                     { duration: 700, easing: "cubic-bezier(.2,.7,.2,1)", pseudoElement: "::view-transition-new(root)" });
    });
}
applyTheme(currentTheme());

const themeMenu = (function () {
    const pickers = $$(".theme-picker");
    const close = () => pickers.forEach((p) => { p.querySelector(".theme-menu").hidden = true; p.querySelector(".theme-btn").setAttribute("aria-expanded", "false"); });
    pickers.forEach((p) => {
        const btn = p.querySelector(".theme-btn"), menu = p.querySelector(".theme-menu");
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const open = menu.hidden;
            close();
            menu.hidden = !open;
            btn.setAttribute("aria-expanded", String(open));
        });
        menu.querySelectorAll(".theme-opt").forEach((o) => o.addEventListener("click", (e) => {
            e.stopPropagation();
            const r = o.getBoundingClientRect();
            close();
            setTheme(o.dataset.setTheme, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
        }));
    });
    document.addEventListener("click", close);
    return { close, get isOpen() { return pickers.some((p) => !p.querySelector(".theme-menu").hidden); } };
})();

// ---------- Scroll quest: a comet rides the track and collects each section ----------
(function quest() {
    const nav = $(".quest");
    if (!nav) return;
    const track = nav.querySelector(".quest-track"), fill = nav.querySelector(".quest-fill"), sprite = nav.querySelector(".quest-sprite");
    const countEl = nav.querySelector(".quest-count b"), toast = $(".quest-toast");
    const stops = $$("main section[id]").map((sec) => {
        const label = (sec.querySelector(".section-label")?.textContent || sec.id).trim();
        const b = document.createElement("button");
        b.className = "quest-stop";
        b.dataset.label = label;
        b.setAttribute("aria-label", `Go to ${label}`);
        b.addEventListener("click", () => sec.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" }));
        track.appendChild(b);
        return { sec, b, label, p: 0, got: false };
    });
    nav.querySelector(".quest-count span").textContent = stops.length;
    let got = 0, lastY = scrollY, done = false;
    const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);

    function layout() {
        const max = maxScroll();
        stops.forEach((s) => {
            const top = s.sec.getBoundingClientRect().top + scrollY - innerHeight * .35;
            s.p = Math.min(1, Math.max(0, top / max));
            s.b.style.setProperty("--p", s.p * 100 + "%");
        });
        update();
    }
    function popLabel(s) {
        const r = s.b.getBoundingClientRect();
        const el = document.createElement("span");
        el.className = "quest-pop";
        el.textContent = `+1 ${s.label}`;
        if (innerWidth < 1024) {     // bottom bar: pop up above the checkpoint
            el.classList.add("h");
            el.style.left = r.left + r.width / 2 + "px";
            el.style.top = r.top - 6 + "px";
        } else {
            el.style.left = r.left - 10 + "px";
            el.style.top = r.top + r.height / 2 + "px";
        }
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 1500);
    }
    function celebrate() {
        toast.hidden = false;
        pond.shower();
        const r = toast.getBoundingClientRect(), s = getComputedStyle(root);
        const palette = ["--accent", "--accent-2", "--glow-2"].map((v) => s.getPropertyValue(v).trim());
        if (!reduceMotion) for (let i = 0; i < 36; i++) {
            const c = document.createElement("i");
            c.className = "confetti";
            const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 160;
            c.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top}px;background:${palette[i % 3]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 120}px;--rot:${Math.random() * 720}deg`;
            document.body.appendChild(c);
            setTimeout(() => c.remove(), 1400);
        }
        setTimeout(() => { toast.hidden = true; }, 8000);
    }
    function update() {
        const p = Math.min(1, scrollY / maxScroll());
        nav.style.setProperty("--qp", p * 100 + "%");
        const v = scrollY - lastY;
        if (Math.abs(v) > 2) nav.dataset.dir = v > 0 ? "down" : "up";
        lastY = scrollY;
        // On phones, tuck the bar away while the on-screen keyboard or the terminal is up
        nav.classList.toggle("tucked", !!document.querySelector(".term-backdrop:not([hidden])"));
        stops.forEach((s) => {
            if (s.got || p < s.p - .002) return;
            s.got = true;
            s.b.classList.add("got");
            countEl.textContent = ++got;
            if (got > 1) popLabel(s);     // the first section is collected on arrival, quietly
        });
        if (got === stops.length && !done) { done = true; setTimeout(celebrate, 400); }
    }
    addEventListener("scroll", update, { passive: true });   // scroll events already arrive once per frame
    addEventListener("resize", layout);
    addEventListener("load", layout);
    setTimeout(layout, 1500);     // the GitHub calendar changes the page height once it loads
    toast.querySelector("button").addEventListener("click", () => { toast.hidden = true; });
    layout();
})();

// ---------- Reveal on scroll (staggered within each group) ----------
(function reveal() {
    const items = $$(".reveal");
    if (!("IntersectionObserver" in window) || reduceMotion) return items.forEach((el) => el.classList.add("in"));
    const io = new IntersectionObserver((entries) => {
        entries.filter((e) => e.isIntersecting).forEach((e, i) => {
            e.target.style.setProperty("--rd", `${Math.min(i, 6) * 70}ms`);
            e.target.classList.add("in");
            io.unobserve(e.target);
        });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    items.forEach((el) => io.observe(el));
})();

// ---------- Writing: reading progress, the current section in "On this page", copy buttons on code ----------
(function reading() {
    const article = $(".prose");
    if (!article) return;
    const bar = $(".read-progress i");
    const links = $$(".post-toc li a");
    const heads = links.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean);
    let ticking = false;
    const update = () => {
        ticking = false;
        const r = article.getBoundingClientRect(), total = r.height - innerHeight * .6;
        if (bar) bar.style.width = Math.max(0, Math.min(100, (-r.top / Math.max(1, total)) * 100)) + "%";
        let cur = -1;
        heads.forEach((h, i) => { if (h.getBoundingClientRect().top < innerHeight * .35) cur = i; });
        links.forEach((a, i) => a.classList.toggle("on", i === cur));
    };
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener("resize", update);
    update();
    $$(".prose pre").forEach((pre) => {
        const btn = document.createElement("button");
        btn.type = "button"; btn.className = "copy-btn"; btn.textContent = "Copy";
        btn.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText((pre.querySelector("code") || pre).innerText);
                btn.textContent = "Copied"; btn.classList.add("done");
            } catch { btn.textContent = "Press Ctrl+C"; }
            setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("done"); }, 1800);
        });
        pre.appendChild(btn);
    });
    // "Check yourself" quiz: one try per question, the why appears after every answer
    const quiz = $(".post-quiz");
    if (!quiz) return;
    const in_ = (root, sel) => [...root.querySelectorAll(sel)];   // the page-wide $ / $$ helpers take no root
    const qs = in_(quiz, ".quiz-q"), score = quiz.querySelector(".quiz-score"), retry = quiz.querySelector(".quiz-retry");
    let got = 0, done = 0;
    qs.forEach((q) => q.addEventListener("click", (ev) => {
        const pick = ev.target.closest(".quiz-opt");
        if (!pick || q.classList.contains("answered")) return;
        q.classList.add("answered");
        const ok = pick.hasAttribute("data-ok");
        in_(q, ".quiz-opt").forEach((b) => { b.disabled = true; if (b.hasAttribute("data-ok")) b.classList.add("right"); });
        if (!ok) pick.classList.add("wrong");
        const why = q.querySelector(".quiz-why");
        why.dataset.verdict = ok ? "Right." : "Not quite.";
        why.hidden = false;
        got += ok; done++;
        if (done === qs.length) {
            score.textContent = `${got} / ${qs.length}. ` + (got === qs.length ? "Every one. That stuck." : got ? "Nearly there. The why under each answer fills the gap." : "Worth another read, then try again.");
            retry.hidden = false;
        }
    }));
    retry.addEventListener("click", () => {
        got = done = 0; score.textContent = ""; retry.hidden = true;
        qs.forEach((q) => {
            q.classList.remove("answered");
            in_(q, ".quiz-opt").forEach((b) => { b.disabled = false; b.classList.remove("right", "wrong"); });
            q.querySelector(".quiz-why").hidden = true;
        });
        quiz.scrollIntoView({ behavior: "smooth", block: "start" });
    });
})();

// ---------- 100 Builds page: mark today on the calendar, count down to the next reveal ----------
(function buildsCalendar() {
    const cells = $$(".b-cal-grid .d");
    const count = $(".b-countdown[data-reveal]");
    if (!cells.length && !count) return;
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const today = iso(new Date());
    cells.forEach((c) => {
        if (c.dataset.d === today) c.classList.add("today");
        else if (c.dataset.d < today && !c.classList.contains("on")) c.classList.add("past");
    });
    if (!count) return;
    const [y, m, d] = count.dataset.reveal.split("-").map(Number);
    const at = new Date(y, m - 1, d);   // midnight, the viewer's time
    const tick = () => {
        const ms = at - Date.now();
        if (ms <= 0) { count.textContent = "Unlocking today"; return; }
        const h = Math.floor(ms / 3.6e6), min = Math.floor((ms % 3.6e6) / 6e4);
        count.textContent = "Unlocks in " + (h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${min}m` : `${min}m`);
        setTimeout(tick, 30000);
    };
    tick();
})();

// ---------- 100 Builds page: hide a test badge that can't load (new repo, workflow not run yet) ----------
$$(".b-ci img").forEach((img) => {
    const hide = () => { img.parentElement.hidden = true; };
    if (img.complete && !img.naturalWidth) hide(); else img.addEventListener("error", hide);
});

// ---------- 100 Builds page: filter shipped builds by area ----------
(function buildFilters() {
    const buttons = $$(".b-filter");
    if (!buttons.length) return;
    const apply = (area) => {
        buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.area === area)));
        $$(".b-grid .b-card").forEach((row) => {
            row.hidden = !!area && !row.dataset.areas.split(" ").includes(area);
            if (!row.hidden) row.classList.add("in");   // skip the fade-in for rows a filter brings back
        });
    };
    buttons.forEach((b) => b.addEventListener("click", () => apply(b.dataset.area)));
})();

// ---------- Cursor spotlight + card glow that follows the pointer ----------
(function pointerLight() {
    if (!matchMedia("(hover: hover)").matches) return;
    const spot = $(".spotlight");
    let raf = 0, px = 0, py = 0;
    addEventListener("pointermove", (e) => {
        px = e.clientX; py = e.clientY;
        if (raf) return;
        raf = requestAnimationFrame(() => {
            raf = 0;
            if (spot) { spot.style.setProperty("--sx", px + "px"); spot.style.setProperty("--sy", py + "px"); spot.classList.add("on"); }
        });
    }, { passive: true });
    document.addEventListener("pointerleave", () => spot?.classList.remove("on"));
    $$(".card").forEach((card) => card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", e.clientX - r.left + "px");
        card.style.setProperty("--my", e.clientY - r.top + "px");
    }, { passive: true }));

    // 3D tilt on project cards (the ones with animated covers) and the bento tiles at the top: the card
    // leans toward the pointer and its art drifts the other way, so it reads as sitting deeper inside.
    // Not on cards full of links or hover targets (heatmap, writing list, contact), where moving targets get in the way.
    if (reduceMotion) return;
    $$(".project, .bento .card").forEach((card) => {
        const max = card.classList.contains("project") ? (card.offsetWidth > 700 ? 4 : 7) : 5;   // wide cards and tiles tilt less
        card.addEventListener("pointermove", (e) => {
            const r = card.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;   // -0.5 … 0.5
            card.style.setProperty("--ry", (x * max * 2).toFixed(2) + "deg");
            card.style.setProperty("--rx", (-y * max * 2).toFixed(2) + "deg");
            card.style.setProperty("--px", (-x * 14).toFixed(1) + "px");
            card.style.setProperty("--py", (-y * 10).toFixed(1) + "px");
            card.classList.add("tilting");
        }, { passive: true });
        card.addEventListener("pointerleave", () => {
            card.classList.remove("tilting");
            ["--rx", "--ry", "--px", "--py"].forEach((p) => card.style.removeProperty(p));
        });
    });
})();

// ---------- Count-up numbers in the bento ----------
function countUp(el, to, decimals = 0) {
    if (reduceMotion) { el.textContent = to.toFixed(decimals); return; }
    const start = performance.now(), dur = 1400;
    (function tick(now) {
        const t = Math.min(1, (now - start) / dur), eased = 1 - Math.pow(1 - t, 4);
        el.textContent = (to * eased).toFixed(decimals);
        if (t < 1) requestAnimationFrame(tick);
    })(start);
}
(function counters() {
    const els = $$("[data-count]");
    if (!els.length) return;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        countUp(e.target, parseFloat(e.target.dataset.count), +(e.target.dataset.decimals || 0));
        io.unobserve(e.target);
    }), { threshold: 0.6 });
    els.forEach((el) => io.observe(el));
})();

// ---------- CLI Calculator demo: types real commands and prints the calculator's real output ----------
(function calcDemo() {
    const pre = $("#calc-demo");
    if (!pre || reduceMotion) return;
    const SCRIPT = [
        ["solve x^2 - 5x + 6 = 0", "x = 2\nx = 3"],
        ["exact 1.618033988749895", '1.61803398875 = <span class="x">(1 + sqrt(5))/2</span>'],
        ["integrate exp(-x^2) from -inf to inf", '1.772453851  <span class="x">(= sqrt(pi))</span>'],
        ["derive x^3 at 2", "d/dx [x^3] at x = 2  is  12"],
    ];
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let visible = false, running = false;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !running) loop(); }).observe(pre);

    async function loop() {
        running = true;
        let html = "";
        for (let i = 0; visible; i = (i + 1) % SCRIPT.length) {
            const [cmd, out] = SCRIPT[i];
            const lines = html.split("\n");
            if (lines.length > 4) html = lines.slice(-3).join("\n") + "\n";   // keep the last result on screen
            const prompt = html + '<span class="p">calc&gt;</span> ';
            for (let c = 1; c <= cmd.length; c++) {
                pre.innerHTML = prompt + esc(cmd.slice(0, c)) + '<span class="caret"></span>';
                await wait(38 + Math.random() * 40);
            }
            await wait(350);
            html = prompt + esc(cmd) + "\n" + out + "\n";
            pre.innerHTML = html + '<span class="p">calc&gt;</span> <span class="caret"></span>';
            await wait(2200);
        }
        running = false;
    }
})();

// ---------- GitHub activity: heatmap, totals and the bento sparkline ----------
(async function githubActivity() {
    const heatmap = $("#heatmap");
    if (!heatmap) return;
    const total = $("#contrib-total");
    const CACHE_KEY = "gh-activity-v2", TTL = 6 * 3600 * 1000;

    async function load() {
        try {
            const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
            if (cached && Date.now() - cached.at < TTL) return cached;
        } catch { /* ignore bad cache */ }
        const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${GITHUB_USER}?y=last`);
        if (!res.ok) throw new Error(res.status);
        const contrib = await res.json();
        const data = {
            at: Date.now(),
            total: contrib.total?.lastYear ?? 0,
            days: contrib.contributions.map((d) => [d.date, d.count, d.level]),
        };
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
        return data;
    }

    function sparkline(days) {
        const svg = $("#spark");
        if (!svg) return;
        const weeks = [];
        for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7).reduce((s, d) => s + d[1], 0));
        const max = Math.max(1, ...weeks), W = 300, H = 48;
        const pts = weeks.map((v, i) => [(i / (weeks.length - 1)) * W, H - 4 - (v / max) * (H - 10)]);
        // Smooth the line with simple midpoint curves
        let d = `M${pts[0][0]},${pts[0][1]}`;
        for (let i = 1; i < pts.length; i++) {
            const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2;
            d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
        }
        svg.querySelector(".spark-line").setAttribute("d", d);
        svg.querySelector(".spark-fill").setAttribute("d", `${d} L${W},${H} L0,${H} Z`);
    }

    try {
        const { total: count, days } = await load();
        const frag = document.createDocumentFragment();
        // Pad the first column so every column runs Sunday → Saturday
        const firstDay = new Date(days[0][0] + "T00:00:00Z").getUTCDay();
        for (let i = 0; i < firstDay; i++) {
            const pad = document.createElement("i");
            pad.style.visibility = "hidden";
            frag.appendChild(pad);
        }
        days.forEach(([date, n, level], i) => {
            const cell = document.createElement("i");
            cell.className = "l" + level;
            cell.style.setProperty("--c", Math.floor(i / 7) * 7 + (i % 7));
            const nice = new Date(date + "T00:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
            cell.title = `${n || "No"} contribution${n === 1 ? "" : "s"} on ${nice}`;
            frag.appendChild(cell);
        });
        heatmap.replaceChildren(frag);
        // Cells pop in, sweeping left to right, the first time the calendar scrolls into view
        if (!reduceMotion) new IntersectionObserver(([e], io) => {
            if (e.isIntersecting) { heatmap.classList.add("pop"); io.disconnect(); }
        }, { threshold: 0.3 }).observe(heatmap);
        total.textContent = count.toLocaleString();
        const bento = $("#bento-contrib");
        if (bento) countUp(bento, count);
        sparkline(days);
    } catch {
        heatmap.innerHTML = `<p class="loading">Activity couldn't load right now. <a href="https://github.com/${GITHUB_USER}" target="_blank" rel="noopener">View it on GitHub ↗</a></p>`;
        total.textContent = "–";
    }
})();

// =====================================================================
// Everything below is a hidden easter egg: press "/" to open a terminal.
// =====================================================================

// ---------- Magic mode (canvas 2D) ----------
// A rotating sigil (hexagram + rings of invented runes), energy wisps on a flow field that lean
// towards the cursor, rising embers, and bursts on click. It does no work at all until started:
// the animation loop only runs while magic mode is on.
const magic = (function () {
    const canvas = $("#space");
    if (!canvas) return { on: false, start() {}, stop() {}, burstAtCentre() {} };
    const ctx = canvas.getContext("2d");
    let w, h, dpr, cx, cy, R, SR = 0;
    let wisps = [], embers = [], bursts = [];
    let mouse = { x: -1e4, y: -1e4, active: false };
    let pulse = 0, running = false, ready = false, raf = 0;
    let colors = {}, layers = null, glow = null;

    const rand = (a, b) => a + Math.random() * (b - a);
    const offscreen = (cw, ch) => { const c = document.createElement("canvas"); c.width = cw; c.height = ch; return c; };

    function readColors() {
        const s = getComputedStyle(document.documentElement);
        // Must be 6-digit hex: alpha suffixes are appended below
        colors = { accent: s.getPropertyValue("--accent").trim(), accent2: s.getPropertyValue("--accent-2").trim() };
    }

    // Seeded random so the runes look the same every time
    function seeded(seed) {
        return function () {
            seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function makeRunes(n, seed) {
        const r = seeded(seed);
        return Array.from({ length: n }, () =>
            Array.from({ length: 2 + Math.floor(r() * 3) }, () => [0, 0, 0, 0].map(() => Math.floor(r() * 3) - 1)));
    }
    const RUNES_OUTER = makeRunes(28, 7), RUNES_INNER = makeRunes(18, 42);

    // Draw each independently rotating part of the sigil once; frames only rotate and stamp them
    function buildLayers() {
        SR = Math.round(R);
        const size = Math.round(SR * 1.3) * 2, c = size / 2;
        const { accent, accent2 } = colors;
        const make = (draw) => {
            const cv = offscreen(size, size), g = cv.getContext("2d");
            g.translate(c, c);
            g.shadowColor = accent; g.shadowBlur = 14 * dpr;
            g.lineCap = "round"; g.lineJoin = "round";
            draw(g);
            return cv;
        };
        const star = (g, radius) => {
            for (let tri = 0; tri < 2; tri++) {
                g.beginPath();
                for (let i = 0; i <= 3; i++) {
                    const a = tri * Math.PI / 3 + (i / 3) * Math.PI * 2 - Math.PI / 2;
                    i ? g.lineTo(Math.cos(a) * radius, Math.sin(a) * radius) : g.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
                }
                g.stroke();
            }
        };
        const runeRing = (g, runes, radius, sz) => runes.forEach((strokes, i) => {
            const a = (i / runes.length) * Math.PI * 2;
            g.save();
            g.translate(Math.cos(a) * radius, Math.sin(a) * radius);
            g.rotate(a + Math.PI / 2);
            g.beginPath();
            for (const [x1, y1, x2, y2] of strokes) { g.moveTo(x1 * sz, y1 * sz * 1.4); g.lineTo(x2 * sz, y2 * sz * 1.4); }
            g.stroke();
            g.restore();
        });
        layers = {
            size,
            rings: make((g) => {
                g.strokeStyle = accent; g.lineWidth = 1.6 * dpr; g.globalAlpha = 0.9;
                for (const k of [1, 0.9, 0.62]) { g.beginPath(); g.arc(0, 0, SR * k, 0, Math.PI * 2); g.stroke(); }
                g.strokeStyle = accent2; g.globalAlpha = 0.5; g.lineWidth = 1.2 * dpr;
                g.beginPath(); g.arc(0, 0, SR * 0.3, 0, Math.PI * 2); g.stroke();
            }),
            starOuter: make((g) => { g.strokeStyle = accent; g.lineWidth = 1.4 * dpr; g.globalAlpha = 0.9; star(g, SR * 0.88); }),
            starInner: make((g) => { g.strokeStyle = accent2; g.lineWidth = 1.2 * dpr; g.globalAlpha = 0.55; star(g, SR * 0.6); }),
            runesOuter: make((g) => { g.strokeStyle = accent2; g.lineWidth = 1.3 * dpr; runeRing(g, RUNES_OUTER, SR * 0.95, SR * 0.022); }),
            runesInner: make((g) => { g.strokeStyle = accent; g.lineWidth = 1.3 * dpr; runeRing(g, RUNES_INNER, SR * 0.45, SR * 0.02); }),
            orbit: make((g) => {
                g.shadowBlur = 0; g.strokeStyle = accent; g.globalAlpha = 0.6; g.lineWidth = 1.2 * dpr;
                g.setLineDash([2 * dpr, 10 * dpr]);
                g.beginPath(); g.arc(0, 0, SR * 1.18, 0, Math.PI * 2); g.stroke();
            }),
        };
        glow = offscreen(256, 256);
        const gg = glow.getContext("2d"), grad = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
        grad.addColorStop(0, accent + "ff");
        grad.addColorStop(1, accent + "00");
        gg.fillStyle = grad;
        gg.fillRect(0, 0, 256, 256);
    }

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = canvas.width = innerWidth * dpr;
        h = canvas.height = innerHeight * dpr;
        cx = w / 2; cy = h / 2; R = Math.min(w, h) * 0.3;
        const area = innerWidth * innerHeight;
        wisps = Array.from({ length: Math.min(380, Math.round(area / 3400)) }, () => newWisp(true));
        embers = Array.from({ length: Math.round(area / 14000) }, () => newEmber(true));
        readColors();
        buildLayers();
    }

    function newWisp(anywhere) {
        const a = Math.random() * Math.PI * 2, d = R * rand(0.6, anywhere ? 3.5 : 1.4);
        return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, life: rand(120, 360), age: anywhere ? rand(0, 300) : 0,
                 trail: [], hot: Math.random(), dir: Math.random() < 0.85 ? 1 : -1 };
    }
    function newEmber(anywhere) {
        return { x: Math.random() * w, y: anywhere ? Math.random() * h : h + 10, vy: -rand(0.2, 0.8) * dpr,
                 sway: Math.random() * Math.PI * 2, r: rand(0.5, 1.8) * dpr, hot: Math.random() };
    }

    // Flow field: swirl around the sigil, a wavy "chaos" term, and a pull towards the cursor
    function flow(x, y, t) {
        const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
        const swirl = 1.6 * Math.min(1, (R * 1.4) / d);
        let vx = (-dy / d) * swirl, vy = (dx / d) * swirl;
        const k = 0.0021 / dpr;
        vx += Math.sin(y * k + t * 0.0004) * 0.9 + Math.cos((x + y) * k * 0.7 - t * 0.0003) * 0.5;
        vy += Math.cos(x * k - t * 0.0005) * 0.9 + Math.sin((x - y) * k * 0.6 + t * 0.0002) * 0.5;
        const out = Math.max(0, d / (R * 2.5) - 1) * 0.25;
        vx -= (dx / d) * out; vy -= (dy / d) * out;
        if (mouse.active) {
            const mx = mouse.x - x, my = mouse.y - y, md = Math.hypot(mx, my) || 1, reach = 180 * dpr;
            if (md < reach) { const f = 1.4 * (1 - md / reach); vx += (mx / md) * f; vy += (my / md) * f; }
        }
        return [vx * dpr, vy * dpr];
    }

    function burst(x, y) {
        x *= dpr; y *= dpr;
        pulse = Math.min(pulse + 0.8, 2);
        for (let i = 0; i < 46; i++) {
            const a = (i / 46) * Math.PI * 2 + rand(-0.1, 0.1), sp = rand(2, 7) * dpr;
            bursts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, curl: rand(-0.09, 0.09),
                          life: rand(50, 95), age: 0, trail: [], hot: Math.random() });
        }
    }

    function stamp(layer, angle, alpha) {
        const s = (R / SR) * layers.size;
        ctx.globalAlpha = alpha;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.drawImage(layer, -s / 2, -s / 2, s, s);
        ctx.restore();
    }

    function frame(t) {
        if (!running) return;
        const { accent, accent2 } = colors;
        const time = reduceMotion ? 0 : t;
        pulse *= 0.95;

        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";

        ctx.globalAlpha = 0.35 + pulse * 0.25;
        const ar = R * (2.2 + pulse * 0.6);
        ctx.drawImage(glow, cx - ar, cy - ar, ar * 2, ar * 2);

        const rot = time * 0.00008;
        stamp(layers.orbit, rot * 2, 1);
        stamp(layers.rings, 0, 1);
        stamp(layers.starOuter, rot, 1);
        stamp(layers.starInner, -rot * 1.7, 1);
        stamp(layers.runesOuter, -rot * 0.6, 0.9);
        stamp(layers.runesInner, rot * 1.3, 0.9);
        if (pulse > 0.02) {
            stamp(layers.rings, 0, Math.min(1, pulse * 0.6));
            stamp(layers.starOuter, rot, Math.min(1, pulse * 0.6));
        }
        ctx.globalAlpha = 0.5 + 0.2 * Math.sin(time * 0.002) + pulse * 0.2;
        const cr = R * 0.3;
        ctx.drawImage(glow, cx - cr, cy - cr, cr * 2, cr * 2);
        ctx.globalAlpha *= 0.6;
        ctx.fillStyle = accent2;
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.05, 0, Math.PI * 2); ctx.fill();

        // Wisps, batched into one path per colour
        ctx.lineCap = "round";
        if (!reduceMotion) {
            const speed = 1 + pulse * 0.8;
            for (let i = 0; i < wisps.length; i++) {
                const p = wisps[i];
                const [vx, vy] = flow(p.x, p.y, t);
                p.x += vx * p.dir * speed; p.y += vy * p.dir * speed;
                p.trail.push(p.x, p.y);
                if (p.trail.length > 24) p.trail.splice(0, 2);
                if (++p.age > p.life || p.x < -50 || p.x > w + 50 || p.y < -50 || p.y > h + 50) wisps[i] = newWisp(false);
            }
        }
        for (const [hot, color, width] of [[false, accent, 1.6], [true, accent2, 1.1]]) {
            ctx.strokeStyle = color; ctx.lineWidth = width * dpr; ctx.globalAlpha = 0.5;
            ctx.beginPath();
            for (const p of wisps) {
                if ((p.hot > 0.75) !== hot || p.trail.length < 6) continue;
                const keep = Math.max(4, Math.floor(p.trail.length * Math.sin(Math.PI * Math.min(1, p.age / p.life)) / 2) * 2);
                const start = p.trail.length - keep;
                ctx.moveTo(p.trail[start], p.trail[start + 1]);
                for (let j = start + 2; j < p.trail.length; j += 2) ctx.lineTo(p.trail[j], p.trail[j + 1]);
            }
            ctx.stroke();
        }

        // Bursts: tendrils that spray out and curl
        ctx.lineWidth = 2 * dpr;
        bursts = bursts.filter((b) => {
            b.age++;
            const c = Math.cos(b.curl), s = Math.sin(b.curl);
            [b.vx, b.vy] = [(b.vx * c - b.vy * s) * 0.965, (b.vx * s + b.vy * c) * 0.965];
            b.x += b.vx; b.y += b.vy;
            b.trail.push(b.x, b.y);
            if (b.trail.length > 30) b.trail.splice(0, 2);
            ctx.strokeStyle = b.hot > 0.6 ? accent2 : accent;
            ctx.globalAlpha = Math.max(0, 1 - b.age / b.life);
            ctx.beginPath();
            ctx.moveTo(b.trail[0], b.trail[1]);
            for (let j = 2; j < b.trail.length; j += 2) ctx.lineTo(b.trail[j], b.trail[j + 1]);
            ctx.stroke();
            return b.age < b.life;
        });

        for (let i = 0; i < embers.length; i++) {
            const e = embers[i];
            if (!reduceMotion) {
                e.y += e.vy; e.sway += 0.02; e.x += Math.sin(e.sway) * 0.3 * dpr;
                if (e.y < -10) { embers[i] = newEmber(false); continue; }
            }
            ctx.globalAlpha = 0.4 + 0.4 * Math.sin(e.sway * 2);
            ctx.fillStyle = e.hot > 0.7 ? accent2 : accent;
            ctx.fillRect(e.x - e.r, e.y - e.r, e.r * 2, e.r * 2);
        }

        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        // With reduced motion, draw a single still frame (plus any burst) instead of looping
        if (!reduceMotion || bursts.length) raf = requestAnimationFrame(frame);
    }

    function kick() { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }

    addEventListener("resize", () => { if (ready) resize(); if (running) kick(); });
    addEventListener("pointermove", (e) => { if (running) mouse = { x: e.clientX * dpr, y: e.clientY * dpr, active: true }; });
    document.addEventListener("pointerleave", () => { mouse.active = false; });
    canvas.addEventListener("click", (e) => { if (running) { burst(e.clientX, e.clientY); kick(); } });

    return {
        get on() { return running; },
        start() {
            if (running) return;
            if (!ready) { ready = true; resize(); }   // first use: build everything lazily
            else { readColors(); buildLayers(); }      // pick up the current theme's colours
            running = true;
            document.body.classList.add("magic");
            kick();
        },
        stop() {
            running = false;
            cancelAnimationFrame(raf);
            document.body.classList.remove("magic");
        },
        burstAtCentre() { if (running) { burst(innerWidth / 2, innerHeight / 2); kick(); } },
    };
})();

// ---------- Terminal ----------
const term = (function () {
    const backdrop = $(".term-backdrop");
    if (!backdrop) return { open() {}, close() {}, isOpen: false };
    const out = $("#term-out");
    const input = $("#term-in");
    const history = [];
    let hIndex = 0, booted = false, lastFocus = null;

    const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
    const SECTIONS = $$("main section[id]").map((s) => s.id);

    function print(content, cls = "res") {
        const line = document.createElement("div");
        line.className = cls;
        if (content instanceof Node) line.appendChild(content); else line.textContent = content;
        out.appendChild(line);
        out.scrollTop = out.scrollHeight;
    }
    function link(label, href) {
        const a = document.createElement("a");
        a.href = href; a.textContent = label;
        if (!href.startsWith("#") && !href.startsWith("mailto:")) { a.target = "_blank"; a.rel = "noopener"; }
        return a;
    }
    // Lists of entries (experience, projects, leadership) read straight from the page
    function entries(sel) {
        const frag = document.createDocumentFragment();
        $$(sel).forEach((li) => {
            const a = li.querySelector("h4 a");
            frag.append(`  ${text(li.querySelector(".when, .kicker")).replace(" · Case study", "").padEnd(20)}${text(li.querySelector("h4"))}`);
            if (a) frag.append("\n  ".padEnd(23), link(a.href, a.href));
            frag.append("\n");
        });
        return frag;
    }

    // Content comes from the page itself, so editing the HTML updates the terminal too
    const COMMANDS = {
        help: ["list commands", () => {
            const rows = Object.entries(COMMANDS).filter(([, v]) => v[0]).map(([k, v]) => `  ${k.padEnd(12)}${v[0]}`);
            return "available commands:\n" + rows.join("\n") + "\n\ntip: ↑/↓ for history, tab to complete, esc to close";
        }],
        about: ["who I am", () => $$("#about p").map(text).join("\n\n")],
        experience: ["where I've worked", () => entries("#experience .entry")],
        projects: ["things I've built", () => entries("#projects .project")],
        skills: ["tech stack", () => $$("#skills .skills div").map((d) => `  ${text(d.querySelector("dt")).padEnd(20)}${text(d.querySelector("dd"))}`).join("\n")],
        contact: ["how to reach me", () => {
            const frag = document.createDocumentFragment();
            $$(".socials a").forEach((a) => frag.append(`  ${a.getAttribute("aria-label").padEnd(10)}`, link(a.href.replace("mailto:", ""), a.href), "\n"));
            return frag;
        }],
        theme: ["theme [name]: switch colours", (arg) => {
            if (!arg) return `current: ${currentTheme()}\navailable: ${THEMES.join(", ")}`;
            if (!THEMES.includes(arg)) return [`unknown theme "${arg}". try: ${THEMES.join(", ")}`, "err"];
            setTheme(arg);
            return `theme set to ${arg}`;
        }],
        resume: ["open my résumé", () => { open("resume.pdf", "_blank", "noopener"); return "opening resume.pdf…"; }],
        ls: ["list sections", () => SECTIONS.map((s) => s + "/").join("  ")],
        cd: ["cd [section]: jump to a section", (arg) => {
            const id = (arg || "").replace(/\/$/, "");
            if (!id || id === "~" || id === "..") { close(); scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); return ""; }
            if (!SECTIONS.includes(id)) return [`cd: no such section: ${id}`, "err"];
            close();
            document.getElementById(id).scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
            return "";
        }],
        magic: ["✦ something a little different", () => {
            close();
            magic.start();
            setTimeout(() => magic.burstAtCentre(), 500);
            return "";
        }],
        whoami: ["", () => "a visitor with good taste. thanks for poking around."],
        sudo: ["", () => ["nice try. permission denied.", "err"]],
        hire: ["", () => { const f = document.createDocumentFragment(); f.append("great choice. email me at ", link("tejashviwork@gmail.com", "mailto:tejashviwork@gmail.com")); return f; }],
        date: ["", () => new Date().toString()],
        echo: ["", (arg) => arg],
        history: ["", () => history.map((c, i) => `  ${String(i + 1).padStart(3)}  ${c}`).join("\n")],
        clear: ["clear the screen", () => { out.replaceChildren(); return ""; }],
        exit: ["close the terminal", () => { close(); return ""; }],
    };

    function run(raw) {
        const line = raw.trim();
        const cmdLine = document.createDocumentFragment();
        const prompt = document.createElement("span");
        prompt.className = "accent";
        prompt.textContent = "guest@portfolio";
        cmdLine.append(prompt, ":~$ " + line);
        print(cmdLine, "cmd");
        if (!line) return;
        history.push(line);
        hIndex = history.length;
        const [name, ...rest] = line.split(/\s+/);
        const cmd = COMMANDS[name.toLowerCase()];
        if (!cmd) return print(`command not found: ${name}. type 'help' for a list.`, "err");
        let result = cmd[1](rest.join(" "));
        let cls = "res";
        if (Array.isArray(result)) [result, cls] = result;
        if (result !== "" && result != null) print(result, cls);
    }

    function openTerm() {
        lastFocus = document.activeElement;
        backdrop.hidden = false;
        if (!booted) {
            booted = true;
            print("you found the terminal. 👋");
            print("type 'help' to see what it can do.\n");
        }
        setTimeout(() => input.focus(), 0);
    }
    function close() {
        if (backdrop.hidden) return;
        backdrop.hidden = true;
        lastFocus?.focus?.();
    }

    $("#term-form").addEventListener("submit", (e) => {
        e.preventDefault();
        run(input.value);
        input.value = "";
    });
    input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowUp" && hIndex > 0) { input.value = history[--hIndex]; e.preventDefault(); }
        else if (e.key === "ArrowDown") {
            hIndex = Math.min(hIndex + 1, history.length);
            input.value = history[hIndex] ?? "";
            e.preventDefault();
        } else if (e.key === "Tab") {
            e.preventDefault();
            const [first, arg] = input.value.split(/\s+/, 2);
            const pool = arg !== undefined ? (first === "cd" ? SECTIONS : first === "theme" ? THEMES : []) : Object.keys(COMMANDS);
            const partial = arg !== undefined ? arg : first;
            const hits = pool.filter((c) => c.startsWith(partial));
            if (hits.length === 1) input.value = arg !== undefined ? `${first} ${hits[0]}` : hits[0] + " ";
            else if (hits.length > 1) print(hits.join("  "));
        }
    });
    $(".term-close").addEventListener("click", close);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });

    return { open: openTerm, close, get isOpen() { return !backdrop.hidden; } };
})();

// ---------- Keyboard shortcuts ----------
addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        if (themeMenu.isOpen) themeMenu.close();
        else if (term.isOpen) term.close();
        else if (magic.on) magic.stop();
        return;
    }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        if (magic.on) magic.stop();
        term.open();
    }
});
