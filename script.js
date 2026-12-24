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

// ---------- GitHub activity heatmap ----------
(async function githubActivity() {
    const heatmap = $("#heatmap");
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
        for (const [date, n, level] of days) {
            const cell = document.createElement("i");
            cell.className = "l" + level;
            const nice = new Date(date + "T00:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
            cell.title = `${n || "No"} contribution${n === 1 ? "" : "s"} on ${nice}`;
            frag.appendChild(cell);
        }
        heatmap.replaceChildren(frag);
        total.textContent = count.toLocaleString();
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
            frag.append(`  ${text(li.querySelector(".when")).padEnd(20)}${text(li.querySelector("h4"))}`);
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
        projects: ["things I've built", () => entries("#projects .entry")],
        skills: ["tech stack", () => $$("#skills .skills div").map((d) => `  ${text(d.querySelector("dt")).padEnd(20)}${text(d.querySelector("dd"))}`).join("\n")],
        contact: ["how to reach me", () => {
            const frag = document.createDocumentFragment();
            $$(".socials a").forEach((a) => frag.append(`  ${a.getAttribute("aria-label").padEnd(10)}`, link(a.href.replace("mailto:", ""), a.href), "\n"));
            return frag;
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
            const pool = arg !== undefined ? (first === "cd" ? SECTIONS : []) : Object.keys(COMMANDS);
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
        if (term.isOpen) term.close();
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
