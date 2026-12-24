"use strict";

const root = document.documentElement;
const $ = (sel) => document.querySelector(sel);
const GITHUB_USER = "tejashvi09";

// ---------- Footer year ----------
$("#year").textContent = new Date().getFullYear();

// ---------- Themes ----------
const THEMES = ["scarlet", "hex", "ember"];
const themeName = $("#theme-name");
themeName.textContent = root.dataset.theme;
function setTheme(name) {
    root.dataset.theme = name;
    themeName.textContent = name;
    localStorage.setItem("theme", name);
}
$(".theme-btn").addEventListener("click", () =>
    setTheme(THEMES[(THEMES.indexOf(root.dataset.theme) + 1) % THEMES.length])
);

// ---------- Mobile menu ----------
const menuBtn = $(".menu-btn");
const links = $(".nav-links");
menuBtn.addEventListener("click", () => {
    menuBtn.setAttribute("aria-expanded", links.classList.toggle("open"));
});
links.querySelectorAll("a, button").forEach((el) =>
    el.addEventListener("click", () => {
        if (el.classList.contains("theme-btn")) return; // keep menu open while cycling themes
        links.classList.remove("open");
        menuBtn.setAttribute("aria-expanded", false);
    })
);

// ---------- Reveal sections on scroll ----------
const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); }
    }),
    { threshold: 0.1 }
);
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Typing role line ----------
(function typing() {
    const el = $("#typed");
    const roles = el.dataset.roles.split("|").map((r) => r.trim()).filter(Boolean);
    if (reduceMotion || roles.length < 2) return;
    let i = 0, len = roles[0].length, deleting = true;
    (function tick() {
        const word = roles[i];
        len += deleting ? -1 : 1;
        el.textContent = word.slice(0, len);
        let delay = deleting ? 45 : 85;
        if (!deleting && len === word.length) { deleting = true; delay = 1800; }
        else if (deleting && len === 0) { deleting = false; i = (i + 1) % roles.length; delay = 350; }
        setTimeout(tick, delay);
    })();
})();

// ---------- Chaos-magic background (canvas 2D) ----------
// A rotating sigil (hexagram + rune rings), energy wisps that flow
// around the sigil and lean towards the cursor, and rising embers. In trance mode the sigil
// moves to the centre and grows; clicks cast bursts of chaos energy.
// Colours come from the theme's CSS variables, so everything re-tints with the theme.
// Performance: the glowing sigil layers are drawn once to offscreen canvases (re-made on resize
// or theme change) and each frame only rotates and stamps them. The drifting mist and the edge
// vignette are CSS layers (.mist, .vignette), which the browser composites cheaply.
const magic = (function () {
    const canvas = $("#space");
    const ctx = canvas.getContext("2d");
    let w, h, dpr, wisps, embers;
    let home = { x: 0, y: 0, r: 0 }, trancePos = { x: 0, y: 0, r: 0 };
    let cx = 0, cy = 0, R = 0;
    let mouse = { x: -1e4, y: -1e4, active: false };
    let zen = false, pulse = 0;
    let bursts = [];
    let colors = {}, layers = null, mistSprite = null, SR = 0;

    const rand = (a, b) => a + Math.random() * (b - a);
    const offscreen = (cw, ch) => { const c = document.createElement("canvas"); c.width = cw; c.height = ch; return c; };

    function readColors() {
        const s = getComputedStyle(root);
        colors = { accent: s.getPropertyValue("--accent").trim(), accent2: s.getPropertyValue("--accent-2").trim(), bg: s.getPropertyValue("--bg").trim() };
    }

    // Seeded random so the runes look the same on every visit
    function seeded(seed) {
        return function () {
            seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    // Each rune is 2–4 strokes on a small 3x3 grid: angular, invented letters
    function makeRunes(n, seed) {
        const r = seeded(seed);
        return Array.from({ length: n }, () =>
            Array.from({ length: 2 + Math.floor(r() * 3) }, () =>
                [0, 0, 0, 0].map(() => Math.floor(r() * 3) - 1)));
    }
    const RUNES_OUTER = makeRunes(28, 7), RUNES_INNER = makeRunes(18, 42);

    // Draw each independently rotating part of the sigil once, at the largest size it is shown
    function buildLayers() {
        SR = Math.round(trancePos.r);                 // sprite radius in device pixels
        const pad = Math.round(SR * 0.3), size = (SR + pad) * 2, c = size / 2;
        const { accent, accent2 } = colors;
        const make = (draw) => {
            const cv = offscreen(size, size), g = cv.getContext("2d");
            g.translate(c, c);
            g.shadowColor = accent;
            g.shadowBlur = 14 * dpr;
            g.lineCap = "round";
            g.lineJoin = "round";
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
        const runeRing = (g, runes, radius, sz) => {
            runes.forEach((strokes, i) => {
                const a = (i / runes.length) * Math.PI * 2;
                g.save();
                g.translate(Math.cos(a) * radius, Math.sin(a) * radius);
                g.rotate(a + Math.PI / 2);
                g.beginPath();
                for (const [x1, y1, x2, y2] of strokes) { g.moveTo(x1 * sz, y1 * sz * 1.4); g.lineTo(x2 * sz, y2 * sz * 1.4); }
                g.stroke();
                g.restore();
            });
        };
        layers = {
            size, c,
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

        // One soft glow, stamped for the aura and the heart of the sigil
        mistSprite = offscreen(256, 256);
        const mg = mistSprite.getContext("2d");
        const grad = mg.createRadialGradient(128, 128, 0, 128, 128, 128);
        grad.addColorStop(0, accent + "ff");
        grad.addColorStop(1, accent + "00");
        mg.fillStyle = grad;
        mg.fillRect(0, 0, 256, 256);

    }

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = canvas.width = innerWidth * dpr;
        h = canvas.height = innerHeight * dpr;
        const wide = innerWidth > 900;
        home = { x: w * (wide ? 0.72 : 0.86), y: h * (wide ? 0.44 : 0.17), r: Math.min(w, h) * 0.2 };
        trancePos = { x: w / 2, y: h / 2, r: Math.min(w, h) * 0.3 };
        const t = zen ? trancePos : home;
        cx = t.x; cy = t.y; R = t.r;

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

    // Flow field: swirl around the sigil, plus a wavy "chaos" term, plus a pull towards the cursor
    function flow(x, y, t) {
        const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1;
        const swirl = 1.6 * Math.min(1, (R * 1.4) / d);
        let vx = (-dy / d) * swirl, vy = (dx / d) * swirl;
        const k = 0.0021 / dpr;
        vx += Math.sin(y * k + t * 0.0004) * 0.9 + Math.cos((x + y) * k * 0.7 - t * 0.0003) * 0.5;
        vy += Math.cos(x * k - t * 0.0005) * 0.9 + Math.sin((x - y) * k * 0.6 + t * 0.0002) * 0.5;
        const out = Math.max(0, d / (R * 2.5) - 1) * 0.25;   // pull stragglers back in
        vx -= (dx / d) * out; vy -= (dy / d) * out;
        if (mouse.active) {
            const mx = mouse.x - x, my = mouse.y - y, md = Math.hypot(mx, my) || 1, reach = 180 * dpr;
            if (md < reach) { const f = 1.4 * (1 - md / reach); vx += (mx / md) * f; vy += (my / md) * f; }
        }
        return [vx * dpr, vy * dpr];
    }

    function cast(x, y) {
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

    function trail(points) {
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);
        for (let j = 2; j < points.length; j += 2) ctx.lineTo(points[j], points[j + 1]);
        ctx.stroke();
    }

    function frame(t) {
        const { accent, accent2 } = colors;
        const target = zen ? trancePos : home;
        const ease = reduceMotion ? 1 : 0.05;
        cx += (target.x - cx) * ease;
        cy += (target.y - cy) * ease;
        R += (target.r - R) * ease;
        pulse *= 0.95;
        const time = reduceMotion ? 0 : t;
        // Fade the sigil once the hero has scrolled away, so it doesn't fight the text
        const presence = zen ? 1 : Math.max(0.3, 1 - scrollY / (innerHeight * 0.9));

        // The canvas is transparent: the mist and vignette are CSS layers around it (cheaper)
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";

        // Aura behind the sigil
        ctx.globalAlpha = presence * ((zen ? 0.35 : 0.55) + pulse * 0.25);
        const ar = R * (2.2 + pulse * 0.6);
        ctx.drawImage(mistSprite, cx - ar, cy - ar, ar * 2, ar * 2);

        // Sigil layers, each turning at its own pace
        const rot = time * 0.00008;
        stamp(layers.orbit, rot * 2, presence);
        stamp(layers.rings, 0, presence);
        stamp(layers.starOuter, rot, presence);
        stamp(layers.starInner, -rot * 1.7, presence);
        stamp(layers.runesOuter, -rot * 0.6, presence * 0.9);
        stamp(layers.runesInner, rot * 1.3, presence * 0.9);
        if (pulse > 0.02) {   // flare: stamp the bright parts again on top
            stamp(layers.rings, 0, Math.min(1, pulse * 0.6));
            stamp(layers.starOuter, rot, Math.min(1, pulse * 0.6));
        }
        // Heart of the sigil
        ctx.globalAlpha = presence * (0.5 + 0.2 * Math.sin(time * 0.002) + pulse * 0.2);
        const cr = R * 0.3;
        ctx.drawImage(mistSprite, cx - cr, cy - cr, cr * 2, cr * 2);
        ctx.globalAlpha *= 0.6;
        ctx.fillStyle = accent2;
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.05, 0, Math.PI * 2); ctx.fill();

        // Energy wisps: batch into two paths (one per colour) to keep draw calls low
        ctx.lineCap = "round";
        const speed = 1 + pulse * 0.8;
        for (let i = 0; i < wisps.length; i++) {
            const p = wisps[i];
            if (reduceMotion) continue;
            const [vx, vy] = flow(p.x, p.y, t);
            p.x += vx * p.dir * speed;
            p.y += vy * p.dir * speed;
            p.trail.push(p.x, p.y);
            if (p.trail.length > 24) p.trail.splice(0, 2);
            if (++p.age > p.life || p.x < -50 || p.x > w + 50 || p.y < -50 || p.y > h + 50) wisps[i] = newWisp(false);
        }
        for (const [hot, color, width] of [[false, accent, 1.6], [true, accent2, 1.1]]) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width * dpr;
            ctx.globalAlpha = 0.5;
            ctx.beginPath();
            for (const p of wisps) {
                if ((p.hot > 0.75) !== hot || p.trail.length < 6) continue;
                // fade in/out by trimming the trail instead of per-wisp alpha
                const keep = Math.max(4, Math.floor(p.trail.length * Math.sin(Math.PI * Math.min(1, p.age / p.life)) / 2) * 2);
                const start = p.trail.length - keep;
                ctx.moveTo(p.trail[start], p.trail[start + 1]);
                for (let j = start + 2; j < p.trail.length; j += 2) ctx.lineTo(p.trail[j], p.trail[j + 1]);
            }
            ctx.stroke();
        }

        // Cast bursts: tendrils that spray out and curl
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
            trail(b.trail);
            return b.age < b.life;
        });

        // Embers rising and swaying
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

        const settled = Math.abs(target.x - cx) < 0.5 && Math.abs(target.r - R) < 0.5 && !bursts.length;
        if (!reduceMotion || !settled) requestAnimationFrame(frame);
    }

    addEventListener("resize", resize);
    addEventListener("pointermove", (e) => { mouse = { x: e.clientX * dpr, y: e.clientY * dpr, active: true }; });
    document.addEventListener("pointerleave", () => { mouse.active = false; });
    // Re-draw the cached layers in the new colours when the theme changes
    new MutationObserver(() => {
        readColors();
        buildLayers();
        if (reduceMotion) requestAnimationFrame(frame);
    }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    if (reduceMotion) addEventListener("scroll", () => requestAnimationFrame(frame), { passive: true });

    resize();
    requestAnimationFrame(frame);

    return {
        setZen(on) {
            const was = zen;
            zen = on;
            if (reduceMotion && was !== on) requestAnimationFrame(frame);
        },
        cast(x, y) {
            cast(x, y);
            if (reduceMotion) requestAnimationFrame(frame);
        },
        castAtCentre() { this.cast(innerWidth / 2, innerHeight / 2); },
    };
})();

// ---------- Trance mode ----------
const zen = {
    on: false,
    toggle(force) {
        this.on = force ?? !this.on;
        document.body.classList.toggle("zen", this.on);
        magic.setZen(this.on);
    },
};
document.querySelector('[data-action="zen"]').addEventListener("click", (e) => {
    e.stopPropagation(); // don't let this click also cast a spell
    zen.toggle(true);
});
addEventListener("click", (e) => { if (zen.on) magic.cast(e.clientX, e.clientY); });

// ---------- GitHub activity ----------
(async function githubActivity() {
    const heatmap = $("#heatmap");
    const CACHE_KEY = "gh-activity-v1", TTL = 6 * 3600 * 1000;

    async function load() {
        try {
            const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
            if (cached && Date.now() - cached.at < TTL) return cached;
        } catch { /* ignore bad cache */ }
        const [contrib, user] = await Promise.all([
            fetch(`https://github-contributions-api.jogruber.de/v4/${GITHUB_USER}?y=last`).then((r) => r.ok ? r.json() : Promise.reject(r.status)),
            fetch(`https://api.github.com/users/${GITHUB_USER}`).then((r) => r.ok ? r.json() : null).catch(() => null),
        ]);
        const data = {
            at: Date.now(),
            total: contrib.total?.lastYear ?? 0,
            days: contrib.contributions.map((d) => [d.date, d.count, d.level]),
            repos: user?.public_repos ?? null,
            since: user?.created_at ? new Date(user.created_at).getFullYear() : null,
        };
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        return data;
    }

    try {
        const { total, days, repos, since } = await load();
        const frag = document.createDocumentFragment();
        // Pad the first column so each column runs Sunday → Saturday
        const firstDay = new Date(days[0][0] + "T00:00:00Z").getUTCDay();
        for (let i = 0; i < firstDay; i++) {
            const pad = document.createElement("i");
            pad.style.visibility = "hidden";
            frag.appendChild(pad);
        }
        let streak = 0, longest = 0, best = days[0];
        for (const day of days) {
            const [date, count, level] = day;
            const cell = document.createElement("i");
            cell.className = "l" + level;
            const nice = new Date(date + "T00:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
            cell.title = `${count || "No"} contribution${count === 1 ? "" : "s"} on ${nice}`;
            frag.appendChild(cell);
            streak = count > 0 ? streak + 1 : 0;
            longest = Math.max(longest, streak);
            if (count > best[1]) best = day;
        }
        heatmap.replaceChildren(frag);
        $("#contrib-total").textContent = total.toLocaleString();
        $("#gh-streak").textContent = longest;
        $("#gh-best").textContent = best[1];
        $("#gh-best").title = best[0];
        if (repos != null) $("#gh-repos").textContent = repos;
        if (since != null) $("#gh-since").textContent = since;
    } catch {
        heatmap.innerHTML = `<p class="mono muted loading">the threads are tangled. <a class="accent" href="https://github.com/${GITHUB_USER}" target="_blank" rel="noopener">view activity on GitHub ↗</a></p>`;
        $("#contrib-total").textContent = "–";
    }
})();

// ---------- Terminal ----------
const term = (function () {
    const backdrop = $(".term-backdrop");
    const out = $("#term-out");
    const input = $("#term-in");
    const history = [];
    let hIndex = 0, booted = false;

    const text = (el) => el ? el.textContent.replace(/\s+/g, " ").trim() : "";

    function print(content, cls = "res") {
        const line = document.createElement("div");
        line.className = cls;
        if (content instanceof Node) line.appendChild(content);
        else line.textContent = content;
        out.appendChild(line);
        out.scrollTop = out.scrollHeight;
    }
    function link(label, href) {
        const a = document.createElement("a");
        a.href = href; a.textContent = label;
        if (!href.startsWith("#") && !href.startsWith("mailto:")) { a.target = "_blank"; a.rel = "noopener"; }
        return a;
    }
    function goTo(id) {
        close();
        document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    }

    // Content is read from the page itself, so editing the HTML updates the terminal too
    const SECTIONS = ["about", "stack", "projects", "activity", "journey", "contact"];
    const COMMANDS = {
        help: ["list commands", () => {
            const rows = Object.entries(COMMANDS).filter(([, v]) => v[0]).map(([k, v]) => `  ${k.padEnd(12)}${v[0]}`);
            return "available commands:\n" + rows.join("\n") + "\n\ntip: ↑/↓ for history, tab to complete";
        }],
        about: ["who is this?", () => text($("#about .panel"))],
        whoami: ["", () => "a seeker. curiosity is the first spell anyone learns."],
        skills: ["tech stack", () =>
            [...document.querySelectorAll("#stack .panel")].map((p) =>
                text(p.querySelector("h3")).replace("// ", "") + ": " +
                [...p.querySelectorAll("li")].map(text).join(", ")
            ).join("\n")],
        projects: ["things I've built", () => {
            const frag = document.createDocumentFragment();
            document.querySelectorAll("#projects .project").forEach((p) => {
                const a = p.querySelector("a.more");
                frag.append(`  ${text(p.querySelector("h3")).padEnd(18)}`, a ? link(a.href, a.href) : "", "\n");
            });
            return frag;
        }],
        github: ["open my GitHub", () => { open(`https://github.com/${GITHUB_USER}`, "_blank", "noopener"); return "opening github…"; }],
        contact: ["how to reach me", () => {
            const frag = document.createDocumentFragment();
            document.querySelectorAll(".hero .socials a").forEach((a) =>
                frag.append(`  ${text(a).replace(" ↗", "").padEnd(10)}`, link(a.href.replace("mailto:", ""), a.href), "\n"));
            return frag;
        }],
        resume: ["download my resume", () => { open("resume.pdf", "_blank", "noopener"); return "opening resume.pdf…"; }],
        theme: ["theme [name]: switch colours", (arg) => {
            if (!arg) return `current: ${root.dataset.theme}\navailable: ${THEMES.join(", ")}`;
            if (!THEMES.includes(arg)) return [`unknown theme "${arg}". try: ${THEMES.join(", ")}`, "err"];
            setTheme(arg);
            return `theme set to ${arg}`;
        }],
        trance: ["hide the page and cast spells", () => { close(); zen.toggle(true); return ""; }],
        cast: ["unleash a burst of chaos magic", () => { close(); zen.toggle(true); setTimeout(() => magic.castAtCentre(), 600); return ""; }],
        hex: ["", () => ["you can't hex the grimoire. it hexes back. ✦", "err"]],
        ls: ["list sections", () => SECTIONS.map((s) => s + "/").join("  ")],
        cd: ["cd [section]: jump to a section", (arg) => {
            const id = (arg || "").replace(/\/$/, "");
            if (!id || id === "~" || id === "..") { close(); scrollTo({ top: 0, behavior: "smooth" }); return ""; }
            if (!SECTIONS.includes(id)) return [`cd: no such section: ${id}`, "err"];
            goTo(id);
            return "";
        }],
        date: ["", () => new Date().toString()],
        echo: ["", (arg) => arg],
        history: ["", () => history.map((c, i) => `  ${String(i + 1).padStart(3)}  ${c}`).join("\n")],
        sudo: ["", () => ["your magic is not strong enough for that. the wards hold. 🔮", "err"]],
        clear: ["clear the screen", () => { out.replaceChildren(); return ""; }],
        exit: ["close the terminal", () => { close(); return ""; }],
    };

    function run(raw) {
        const line = raw.trim();
        const prompt = document.createElement("span");
        prompt.innerHTML = '<span class="accent">seeker@grimoire</span>:<span class="accent-2">~</span>$ ';
        const cmdLine = document.createDocumentFragment();
        cmdLine.append(prompt, line);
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
        backdrop.hidden = false;
        if (!booted) {
            booted = true;
            print("✦ the grimoire stirs. its pages turn on their own…");
            print("type 'help' to read the spells it holds.\n");
        }
        setTimeout(() => input.focus(), 0);
    }
    function close() { backdrop.hidden = true; }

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
            const pool = arg !== undefined ? (first === "theme" ? THEMES : first === "cd" ? SECTIONS : []) : Object.keys(COMMANDS);
            const partial = arg !== undefined ? arg : first;
            const hits = pool.filter((c) => c.startsWith(partial));
            if (hits.length === 1) input.value = arg !== undefined ? `${first} ${hits[0]}` : hits[0] + " ";
            else if (hits.length > 1) print(hits.join("  "));
        }
    });
    $(".term-close").addEventListener("click", close);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });
    document.querySelector('[data-action="terminal"]').addEventListener("click", openTerm);

    return { open: openTerm, close, get isOpen() { return !backdrop.hidden; } };
})();

// ---------- Keyboard shortcuts ----------
addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (e.key === "Escape") {
        if (term.isOpen) term.close();
        else if (zen.on) zen.toggle(false);
        return;
    }
    if (typing) return;
    if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        if (zen.on) zen.toggle(false);
        term.open();
    } else if (e.key.toLowerCase() === "z" && !e.ctrlKey && !e.metaKey && !e.altKey && !term.isOpen) {
        zen.toggle();
    }
});
