// ---------- Footer year ----------
document.getElementById("year").textContent = new Date().getFullYear();

// ---------- Theme switcher ----------
const THEMES = ["singularity", "nebula", "aurora"];
const root = document.documentElement;
const themeName = document.getElementById("theme-name");
themeName.textContent = root.dataset.theme;
document.querySelector(".theme-btn").addEventListener("click", () => {
    const next = THEMES[(THEMES.indexOf(root.dataset.theme) + 1) % THEMES.length];
    root.dataset.theme = next;
    themeName.textContent = next;
    localStorage.setItem("theme", next);
});

// ---------- Mobile menu ----------
const menuBtn = document.querySelector(".menu-btn");
const links = document.querySelector(".nav-links");
menuBtn.addEventListener("click", () => {
    menuBtn.setAttribute("aria-expanded", links.classList.toggle("open"));
});
links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => {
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

// ---------- Black hole background (canvas 2D) ----------
// Stars drift slowly; particles orbit a dark core in a tilted accretion disk.
// Colours come from the current theme's CSS variables, so it re-tints with the theme.
(function blackHole() {
    const canvas = document.getElementById("space");
    const ctx = canvas.getContext("2d");
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w, h, dpr, cx, cy, R, stars, disk;
    let mouseX = 0, mouseY = 0;

    const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
    const rand = (a, b) => a + Math.random() * (b - a);

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = canvas.width = innerWidth * dpr;
        h = canvas.height = innerHeight * dpr;
        // Wide screens: right of the name. Narrow screens: tucked into the top-right corner.
        const wide = innerWidth > 900;
        cx = w * (wide ? 0.7 : 0.88);
        cy = h * (wide ? 0.42 : 0.16);
        R = Math.min(w, h) * (wide ? 0.1 : 0.12);

        stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 5000) }, () => ({
            x: Math.random() * w, y: Math.random() * h,
            r: rand(0.3, 1.3) * dpr, tw: Math.random() * Math.PI * 2,
        }));
        disk = Array.from({ length: innerWidth > 700 ? 1600 : 700 }, () => {
            // Bias particles towards the inner edge so the disk is brightest near the core
            const d = 1.3 + Math.pow(Math.random(), 2.2) * 2.6; // distance in core radii
            return {
                d, a: Math.random() * Math.PI * 2,
                speed: 0.014 / Math.pow(d, 1.5), // closer = faster (Kepler-ish)
                size: rand(0.6, 1.8) * dpr,
                hot: Math.random(),
            };
        });
    }

    function frame(t) {
        const accent = css("--accent"), accent2 = css("--accent-2"), bg = css("--bg");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Parallax: the whole scene leans slightly towards the mouse
        const px = mouseX * 12 * dpr, py = mouseY * 12 * dpr;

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

        // Outer glow
        const glow = ctx.createRadialGradient(x0, y0, R * 0.9, x0, y0, R * 5);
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
                if (front && !reduceMotion) p.a += p.speed; // advance once per frame
                const sin = Math.sin(p.a);
                if ((sin > 0) !== front) continue;
                const a2 = p.a - p.speed * 6;                // tail of the streak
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

        // Photon ring + event horizon
        ctx.beginPath();
        ctx.arc(x0, y0, R * 1.06, 0, Math.PI * 2);
        ctx.strokeStyle = accent2;
        ctx.lineWidth = 1.5 * dpr;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 30 * dpr;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(x0, y0, R, 0, Math.PI * 2);
        ctx.fillStyle = "#000";
        ctx.fill();

        drawDisk(true);

        if (!reduceMotion) requestAnimationFrame(frame);
    }

    addEventListener("resize", resize);
    addEventListener("mousemove", (e) => {
        mouseX = e.clientX / innerWidth - 0.5;
        mouseY = e.clientY / innerHeight - 0.5;
    });
    resize();
    requestAnimationFrame(frame);
})();
