"use strict";

const root = document.documentElement;
const $ = (sel) => document.querySelector(sel);
const GITHUB_USER = "tejashvi09";

// ---------- Footer year ----------
$("#year").textContent = new Date().getFullYear();

// ---------- Themes ----------
const THEMES = ["singularity", "nebula", "aurora"];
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

// ---------- Black hole background (canvas 2D) ----------
// Stars drift; particles orbit a dark core in a tilted accretion disk. In zen mode the
// core moves to the centre and grows, and clicks throw matter that spirals in.
// Colours come from the theme's CSS variables, so it re-tints with the theme.
const blackHole = (function () {
    const canvas = $("#space");
    const ctx = canvas.getContext("2d");
    let w, h, dpr, stars, disk;
    let home = { x: 0, y: 0, r: 0 }, zenPos = { x: 0, y: 0, r: 0 };
    let cx = 0, cy = 0, R = 0;          // current (animated) position and radius
    let mouseX = 0, mouseY = 0;
    let zen = false, pulse = 0, fed = 0;
    let infall = [];

    const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
    const rand = (a, b) => a + Math.random() * (b - a);

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = canvas.width = innerWidth * dpr;
        h = canvas.height = innerHeight * dpr;
        // Wide screens: right of the name. Narrow screens: tucked into the top-right corner.
        const wide = innerWidth > 900;
        home = { x: w * (wide ? 0.7 : 0.88), y: h * (wide ? 0.42 : 0.16), r: Math.min(w, h) * (wide ? 0.1 : 0.12) };
        zenPos = { x: w / 2, y: h / 2, r: Math.min(w, h) * 0.16 };
        const t = zen ? zenPos : home;
        if (!R) { cx = t.x; cy = t.y; R = t.r; }

        stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 5000) }, () => ({
            x: Math.random() * w, y: Math.random() * h,
            r: rand(0.3, 1.3) * dpr, tw: Math.random() * Math.PI * 2,
        }));
        disk = Array.from({ length: innerWidth > 700 ? 1600 : 700 }, () => {
            // Bias particles towards the inner edge so the disk is brightest near the core
            const d = 1.3 + Math.pow(Math.random(), 2.2) * 2.6; // distance in core radii
            return {
                d, a: Math.random() * Math.PI * 2,
                speed: 0.014 / Math.pow(d, 1.5),                 // closer = faster (Kepler-ish)
                size: rand(0.6, 1.8) * dpr,
                hot: Math.random(),
            };
        });
    }

    // Throw a clump of matter from (x, y) in CSS pixels; it falls in on a decaying orbit
    function feed(x, y) {
        x *= dpr; y *= dpr;
        const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy) || 1;
        const g = R * 0.005;
        const vOrb = Math.sqrt(g * (R / r) ** 2 * r);
        const dir = Math.random() < 0.5 ? 1 : -1;
        for (let i = 0; i < 40; i++) {
            const k = rand(0.55, 0.9);
            infall.push({
                x: x + rand(-8, 8) * dpr, y: y + rand(-8, 8) * dpr,
                vx: (-dy / r) * vOrb * k * dir + rand(-0.5, 0.5),
                vy: (dx / r) * vOrb * k * dir + rand(-0.5, 0.5),
                hot: Math.random(), px: x, py: y,
            });
        }
    }

    function frame(t) {
        const accent = css("--accent"), accent2 = css("--accent-2"), bg = css("--bg");

        // Ease towards the target spot (home or zen centre); grows a little as it's fed
        const target = zen ? zenPos : home;
        const ease = reduceMotion ? 1 : 0.06;
        cx += (target.x - cx) * ease;
        cy += (target.y - cy) * ease;
        R += (target.r * (1 + Math.min(fed, 600) / 2000) - R) * ease;
        pulse *= 0.94;

        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Parallax: the scene leans slightly towards the mouse (not in zen, where you aim)
        const lean = zen ? 0 : 12 * dpr;
        const px = mouseX * lean, py = mouseY * lean;

        // Stars
        ctx.fillStyle = "#ffffff";
        for (const s of stars) {
            ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 0.001 + s.tw);
            ctx.beginPath();
            ctx.arc(s.x + px * 0.3, s.y + py * 0.3, s.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        const x0 = cx + px, y0 = cy + py;

        // Outer glow (brightens briefly when matter falls in)
        const glow = ctx.createRadialGradient(x0, y0, R * 0.9, x0, y0, R * (5 + pulse * 2));
        glow.addColorStop(0, accent + "55");
        glow.addColorStop(0.35, accent + "14");
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        // Accretion disk, drawn as short streaks along each orbit.
        // Back half first, then the core, then the front half, so the core hides the back.
        const tilt = 0.24;
        ctx.lineCap = "round";
        const drawDisk = (front) => {
            for (const p of disk) {
                if (front && !reduceMotion) p.a += p.speed * (1 + pulse); // advance once per frame
                const sin = Math.sin(p.a);
                if ((sin > 0) !== front) continue;
                const a2 = p.a - p.speed * 6;                               // tail of the streak
                ctx.globalAlpha = Math.max(0.06, 1 - (p.d - 1.3) / 2.4);
                ctx.strokeStyle = p.hot > 0.65 ? accent2 : accent;
                ctx.lineWidth = p.size;
                ctx.beginPath();
                ctx.moveTo(x0 + Math.cos(a2) * p.d * R, y0 + Math.sin(a2) * p.d * R * tilt);
                ctx.lineTo(x0 + Math.cos(p.a) * p.d * R, y0 + sin * p.d * R * tilt);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
        };
        drawDisk(false);

        // Gravitational lensing: the far side of the disk appears bent over the top of the core
        const lens = ctx.createLinearGradient(x0, y0 - R * 1.6, x0, y0);
        lens.addColorStop(0, "transparent");
        lens.addColorStop(0.55, accent + "cc");
        lens.addColorStop(1, accent2);
        ctx.beginPath();
        ctx.ellipse(x0, y0, R * 1.32, R * 1.32, 0, Math.PI, 0);
        ctx.strokeStyle = lens;
        ctx.lineWidth = R * 0.08;
        ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Infalling matter: gravity towards the core plus a little drag, so it spirals in
        const g = R * 0.005;
        ctx.lineWidth = 1.6 * dpr;
        infall = infall.filter((m) => {
            const dx = x0 - m.x, dy = y0 - m.y, r = Math.hypot(dx, dy);
            if (r < R) { pulse = Math.min(pulse + 0.04, 1.5); fed++; return false; }
            const a = g * (R / r) ** 2;
            m.vx = (m.vx + (dx / r) * a) * 0.996;
            m.vy = (m.vy + (dy / r) * a) * 0.996;
            m.px = m.x; m.py = m.y;
            m.x += m.vx; m.y += m.vy;
            ctx.strokeStyle = m.hot > 0.5 ? accent2 : accent;
            ctx.beginPath();
            ctx.moveTo(m.px, m.py);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
            return r < Math.max(w, h) * 2; // drop anything flung far away
        });

        // Photon ring + event horizon
        ctx.beginPath();
        ctx.arc(x0, y0, R * 1.06, 0, Math.PI * 2);
        ctx.strokeStyle = accent2;
        ctx.lineWidth = (1.5 + pulse * 2) * dpr;
        ctx.shadowColor = accent;
        ctx.shadowBlur = (30 + pulse * 40) * dpr;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(x0, y0, R, 0, Math.PI * 2);
        ctx.fillStyle = "#000";
        ctx.fill();

        drawDisk(true);

        // With reduced motion, only keep animating while something is actually moving
        const settled = Math.abs(target.x - cx) < 0.5 && Math.abs(target.y - cy) < 0.5 && !infall.length;
        if (!reduceMotion || !settled) requestAnimationFrame(frame);
    }

    addEventListener("resize", resize);
    addEventListener("mousemove", (e) => {
        mouseX = e.clientX / innerWidth - 0.5;
        mouseY = e.clientY / innerHeight - 0.5;
    });
    resize();
    requestAnimationFrame(frame);

    return {
        setZen(on) {
            const was = zen;
            zen = on;
            if (reduceMotion && was !== on) requestAnimationFrame(frame);
        },
        feed(x, y) {
            feed(x, y);
            if (reduceMotion) requestAnimationFrame(frame);
        },
        get fed() { return fed; },
    };
})();

// ---------- Zen mode ----------
const zen = {
    on: false,
    toggle(force) {
        this.on = force ?? !this.on;
        document.body.classList.toggle("zen", this.on);
        blackHole.setZen(this.on);
    },
};
document.querySelector('[data-action="zen"]').addEventListener("click", (e) => {
    e.stopPropagation(); // don't let this click also throw matter
    zen.toggle(true);
});
addEventListener("click", (e) => { if (zen.on) blackHole.feed(e.clientX, e.clientY); });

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
        heatmap.innerHTML = `<p class="mono muted loading">signal lost. <a class="accent" href="https://github.com/${GITHUB_USER}" target="_blank" rel="noopener">view activity on GitHub ↗</a></p>`;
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
        whoami: ["", () => "guest. but you're curious, which counts for a lot."],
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
        zen: ["hide the page, play with the black hole", () => { close(); zen.toggle(true); return ""; }],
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
        sudo: ["", () => ["permission denied: nice try. this incident will be reported. 🛡️", "err"]],
        clear: ["clear the screen", () => { out.replaceChildren(); return ""; }],
        exit: ["close the terminal", () => { close(); return ""; }],
    };

    function run(raw) {
        const line = raw.trim();
        const prompt = document.createElement("span");
        prompt.innerHTML = '<span class="accent">guest@orbit</span>:<span class="accent-2">~</span>$ ';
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
            print("orbit-os v2.0 · connection established");
            print("type 'help' to see what you can do here.\n");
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
