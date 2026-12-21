"use client";

import { useEffect, useRef } from "react";

/** Signature sizes in bytes. Each byte is one dot on screen. */
export const ED_BYTES = 64;
export const ML_BYTES = 3309; // ML-DSA-65

export type Shot = { n: number; ok: boolean; amount: string } | null;

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const RINGS = [1, 0.87, 0.74, 0.61];
const SPIN = [0.07, -0.11, 0.16, -0.23]; // idle drift of each ring
const GAP = 0.62; // opening in each ring, rad

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The vault seen head-on: four broken rings that drift out of line. Signature
 * bytes orbit outside. When a spend is signed they dive at the door. If the policy
 * accepts them they fill the core, the gaps line up and the payment leaves
 * through the opening. If not, they break on the outer ring and scatter.
 */
export function VaultDoor({ ed, pq, strict, shot, className = "" }: {
  ed: boolean; pq: boolean; strict: boolean; shot: Shot; className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef({ ed, pq, strict, shot, at: 0 });
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    const prev = state.current;
    state.current = { ed, pq, strict, shot, at: shot && shot.n !== prev.shot?.n ? performance.now() : prev.at };
    redraw.current();
  }, [ed, pq, strict, shot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const css = getComputedStyle(document.documentElement);
    const color = (n: string) => css.getPropertyValue(n).trim();
    const C = { cl: color("--cl"), pq: color("--pq"), trap: color("--trap"), fg: color("--fg") };
    const font = css.getPropertyValue("--font-label") || "monospace";

    const rnd = new Float32Array(ED_BYTES + ML_BYTES).map(() => Math.random());
    let w = 0, h = 0, cx = 0, cy = 0, R = 0;
    let raf = 0, running = false, visible = false, last = 0, clock = 0;
    let showEd = state.current.ed ? 1 : 0, showPq = state.current.pq ? 1 : 0, open = 0;

    function resize() {
      const r = canvas!.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas!.width = Math.round(w * dpr); canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = w / 2; cy = h / 2;
      R = Math.min(w, h) * 0.295;
      if (!running) draw(0);
    }

    /** One signature: `count` dots between radii a and b, rotating slowly. */
    function cloud(from: number, count: number, a: number, b: number, size: number, tone: string, show: number, turn: number, t: number, ok: boolean) {
      if (show < 0.01) return;
      const flying = t >= 0;
      ctx!.fillStyle = flying && !ok && t > 0.5 && t < 2.1 ? C.trap : tone;
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count, u = rnd[from + i];
        let ang = (count === ED_BYTES ? f * TAU : i * GOLDEN) + turn;
        const home = R * Math.sqrt(a * a + (b * b - a * a) * f) * (1 - (1 - show) * 0.2 * (0.4 + u));
        let r = home, alpha = show * (count === ED_BYTES ? 1 : 0.5 + 0.5 * u);
        if (flying && ok) {
          const p = easeInOut(clamp(t - u * 0.55));
          r = home + (R * 0.46 * Math.sqrt(f) - home) * p;
          // Land in a sunflower packing: evenly filled, whatever the byte count.
          if (count === ED_BYTES) ang += wrap(i * GOLDEN - f * TAU) * p;
          ang += p * 2.4;
        } else if (flying) {
          const p = clamp((t - u * 0.25) / 0.5);
          if (p < 1) { r = home + (R * 1.03 - home) * p * p; ang += p * 0.5; }
          else {
            const q = t - u * 0.25 - 0.5; // seconds since this byte hit the door
            const burst = R * (1.03 + (0.15 + u * 0.75) * (1 - Math.exp(-2.6 * q)));
            const back = easeInOut(clamp((q - 1.5) / 1.1));
            r = burst + (home - burst) * back;
            ang += (0.5 + (u - 0.5) * 1.1 * (1 - Math.exp(-2 * q))) * (1 - back);
            alpha *= Math.max(0.12, Math.exp(-1.3 * q) * (1 - back) + back);
          }
        }
        ctx!.globalAlpha = alpha;
        ctx!.fillRect(cx + Math.cos(ang) * r - size / 2, cy + Math.sin(ang) * r - size / 2, size, size);
      }
      ctx!.globalAlpha = 1;
    }

    function draw(dt: number) {
      const s = state.current;
      const t = s.shot ? (reduce ? 99 : (performance.now() - s.at) / 1000) : -1;
      const ok = s.shot?.ok ?? false;
      const k = reduce ? 1 : 1 - Math.exp(-dt * 6);
      showEd += ((s.ed ? 1 : 0) - showEd) * k;
      showPq += ((s.pq ? 1 : 0) - showPq) * k;
      // Opening follows the clock, so it always lines up before the payment leaves.
      open = ok ? Math.max(open, easeInOut(clamp((t - 0.9) / 0.8))) : open * (1 - k);
      const jolt = t > 0.5 && !ok ? Math.exp(-(t - 0.5) * 3) : 0;

      ctx!.clearRect(0, 0, w + 1, h + 1);

      // Light through the aligned gaps.
      if (open > 0.02) {
        const g = ctx!.createLinearGradient(cx, 0, cx + R * 1.6, 0);
        g.addColorStop(0, s.strict ? C.pq : C.cl); g.addColorStop(1, "transparent");
        ctx!.globalAlpha = 0.3 * open; ctx!.fillStyle = g;
        ctx!.beginPath(); ctx!.moveTo(cx, cy);
        ctx!.arc(cx, cy, R * 1.6, -GAP * 0.4, GAP * 0.4); ctx!.closePath(); ctx!.fill();
        ctx!.globalAlpha = 1;
      }

      RINGS.forEach((m, i) => {
        const free = clock * SPIN[i] * 2 + i * 1.7 + 0.9;
        const a = wrap(free) * (1 - open) + jolt * 0.16 * (i % 2 ? -1 : 1) * Math.sin(t * 46);
        ctx!.strokeStyle = jolt > 0.05 ? C.trap : C.fg;
        ctx!.globalAlpha = jolt > 0.05 ? 0.4 + 0.6 * jolt : 0.85 - i * 0.14;
        ctx!.lineWidth = Math.max(1.5, R * (i === 0 ? 0.034 : 0.016));
        ctx!.beginPath(); ctx!.arc(cx, cy, R * m, a + GAP / 2, a + TAU - GAP / 2); ctx!.stroke();
      });
      // The clock ring: amber before the deadline, ice after it.
      ctx!.globalAlpha = 0.9; ctx!.strokeStyle = s.strict ? C.pq : C.cl; ctx!.lineWidth = 1.5;
      ctx!.beginPath(); ctx!.arc(cx, cy, R * 0.52, 0, TAU); ctx!.stroke();
      ctx!.globalAlpha = 1;

      cloud(0, ED_BYTES, 1.17, 1.17, Math.max(3, R * 0.016), C.cl, showEd, clock * 0.12, t, ok);
      cloud(ED_BYTES, ML_BYTES, 1.28, 1.62, Math.max(1.3, R * 0.0085), C.pq, showPq, -clock * 0.05, t, ok);

      // The payment leaves.
      if (ok && t > 1.5 && (t < 3.4 || reduce)) {
        const p = reduce ? 1 : easeInOut(clamp((t - 1.5) / 1.3));
        const x = cx + R * 1.4 * p;
        ctx!.globalAlpha = reduce ? 1 : 1 - clamp((t - 2.9) / 0.5);
        ctx!.fillStyle = "#fff";
        ctx!.beginPath(); ctx!.arc(x, cy, R * 0.045, 0, TAU); ctx!.fill();
        ctx!.font = `600 ${Math.max(11, R * 0.055)}px ${font}, monospace`;
        ctx!.textAlign = "center"; ctx!.fillText(s.shot!.amount, x, cy - R * 0.1);
        ctx!.globalAlpha = 1;
      }
    }

    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
      draw(dt);
      raf = requestAnimationFrame(frame);
    }
    const start = () => { if (running || reduce || !visible || document.hidden) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    redraw.current = () => { if (!running) draw(1); };
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); }); io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    return () => { stop(); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", onVis); redraw.current = () => {}; };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
