import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

/**
 * A slow, living network behind the works: one node per work around a red
 * centre, threads between them, signals running along the threads and dust
 * drifting. The node of the work on show (`active`) grows and lights in its
 * own colour, and its threads carry its colour. The pointer pulls the whole
 * net a little. Drawn on a canvas; it only runs while on screen, and with
 * "reduce motion" it is drawn once and left still. Decoration only.
 */
export function Constellation({ accents, active = -1, className }: { accents: readonly string[]; active?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(active);
  const calm = useReducedMotion();
  activeRef.current = active;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const n = accents.length;
    let w = 0;
    let h = 0;
    let raf = 0;
    let shown = false;
    const t0 = performance.now() - 4000;
    const aim = { x: 0, y: 0, gx: 0, gy: 0 };
    /* Same picture on every visit: a small fixed-seed random. */
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const nodes = accents.map((_, i) => ({ a: (i / n) * Math.PI * 2 - Math.PI / 2, r: 0.82 + rnd() * 0.22, ph: rnd() * 6.28, glow: 0 }));
    const dust = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), s: 0.4 + rnd() * 1.4, v: 0.004 + rnd() * 0.012, ph: rnd() * 6.28 }));
    /* Threads: centre to every node, each node to the next, and a few across. */
    const links: [number, number][] = [];
    for (let i = 0; i < n; i++) links.push([-1, i], [i, (i + 1) % n]);
    for (let i = 0; i < n; i += 2) links.push([i, (i + 3) % n]);
    const pulses = links.map(() => ({ p: rnd(), v: 0.12 + rnd() * 0.22 }));
    const rgb = accents.map((c) => {
      const v = parseInt(c.slice(1), 16);
      return `${(v >> 16) & 255},${(v >> 8) & 255},${v & 255}`;
    });

    const size = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = r.width;
      h = r.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const where = (i: number, time: number) => {
      const cx = w / 2 + aim.gx * w * 0.03;
      const cy = h / 2 + aim.gy * h * 0.03;
      if (i < 0) return [cx, cy] as const;
      const nd = nodes[i];
      const rx = Math.min(w * 0.42, h * 0.9) * nd.r;
      const ry = Math.min(h * 0.4, w * 0.3) * nd.r;
      const a = nd.a + time * 0.035;
      return [
        cx + Math.cos(a) * rx + Math.sin(time * 0.6 + nd.ph) * 6 + aim.gx * 14 * nd.r,
        cy + Math.sin(a) * ry + Math.cos(time * 0.5 + nd.ph) * 6 + aim.gy * 10 * nd.r,
      ] as const;
    };

    const draw = (now: number) => {
      const time = (now - t0) / 1000;
      const on = activeRef.current;
      aim.gx += (aim.x - aim.gx) * 0.05;
      aim.gy += (aim.y - aim.gy) * 0.05;
      ctx.clearRect(0, 0, w, h);

      for (const d of dust) {
        const y = (((d.y - time * d.v) % 1) + 1) % 1;
        ctx.fillStyle = `rgba(255,255,255,${0.12 + 0.18 * Math.sin(time + d.ph) ** 2})`;
        ctx.fillRect(d.x * w, y * h, d.s, d.s);
      }

      const pts = nodes.map((_, i) => where(i, time));
      const [cx, cy] = where(-1, time);
      links.forEach(([a, b], k) => {
        const [x1, y1] = a < 0 ? [cx, cy] : pts[a];
        const [x2, y2] = pts[b];
        const hot = a === on || b === on;
        ctx.strokeStyle = hot ? `rgba(${rgb[on]},0.55)` : "rgba(255,255,255,0.09)";
        ctx.lineWidth = hot ? 1.3 : 1;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        const pu = pulses[k];
        pu.p = (pu.p + pu.v * (calm ? 0 : 1 / 60) * (hot ? 2.2 : 1)) % 1;
        const px = x1 + (x2 - x1) * pu.p;
        const py = y1 + (y2 - y1) * pu.p;
        ctx.fillStyle = hot ? `rgba(${rgb[on]},0.95)` : "rgba(255,255,255,0.5)";
        ctx.beginPath();
        ctx.arc(px, py, hot ? 2.4 : 1.4, 0, Math.PI * 2);
        ctx.fill();
      });

      nodes.forEach((nd, i) => {
        nd.glow += ((i === on ? 1 : 0) - nd.glow) * 0.08;
        const [x, y] = pts[i];
        const r = 3.5 + nd.glow * 5;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 26 + nd.glow * 40);
        g.addColorStop(0, `rgba(${rgb[i]},${0.22 + nd.glow * 0.45})`);
        g.addColorStop(1, `rgba(${rgb[i]},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 26 + nd.glow * 40, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgb(${rgb[i]})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        /* A ring going out from the lit node. */
        if (nd.glow > 0.05) {
          const q = (time * 0.7) % 1;
          ctx.strokeStyle = `rgba(${rgb[i]},${(1 - q) * 0.6 * nd.glow})`;
          ctx.beginPath();
          ctx.arc(x, y, r + q * 34, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      const beat = 0.5 + 0.5 * Math.sin(time * 2.2);
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 60);
      cg.addColorStop(0, `rgba(201,0,0,${0.5 + beat * 0.25})`);
      cg.addColorStop(1, "rgba(201,0,0,0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff2a2a";
      ctx.beginPath();
      ctx.arc(cx, cy, 5 + beat * 1.5, 0, Math.PI * 2);
      ctx.fill();

      if (shown && !calm) raf = requestAnimationFrame(draw);
    };

    size();
    draw(performance.now());
    const ro = new ResizeObserver(() => {
      size();
      if (!shown || calm) draw(performance.now());
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      shown = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (shown && !calm) raf = requestAnimationFrame(draw);
    });
    io.observe(canvas);
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      aim.x = (e.clientX / window.innerWidth) * 2 - 1;
      aim.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", move);
    };
  }, [accents, calm]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
