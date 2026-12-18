"use client";

import { useEffect, useRef } from "react";

/**
 * A slowly turning cubic lattice, drawn in perspective on a 2D canvas.
 * ML-DSA's security rests on lattice problems, so this is the product's own
 * object, not decoration. Every few seconds a short walk through the lattice
 * lights up in the accent colour, the way a signature traces a path.
 *
 * Pauses when off screen or in a hidden tab, caps device pixel ratio, uses a
 * smaller lattice on narrow screens and draws one still frame for users who
 * prefer reduced motion.
 */
export function Lattice({ className = "", intensity = 1 }: { className?: string; intensity?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let n = 0, pts: Float32Array = new Float32Array(0);
    let w = 0, h = 0, dpr = 1, raf = 0, running = false, visible = true, t = 0, last = 0;
    let px = 0, py = 0, tx = 0, ty = 0;
    // The lit path: a list of lattice indices and the time it started.
    let path: number[] = [], pathT = -10;

    const idx = (x: number, y: number, z: number) => (x * n + y) * n + z;

    function build() {
      n = w < 640 ? 6 : 8;
      pts = new Float32Array(n * n * n * 3);
      const s = 2 / (n - 1);
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) {
        const i = idx(x, y, z) * 3;
        pts[i] = -1 + x * s; pts[i + 1] = -1 + y * s; pts[i + 2] = -1 + z * s;
      }
    }

    function newPath() {
      let x = (Math.random() * n) | 0, y = (Math.random() * n) | 0, z = (Math.random() * n) | 0;
      path = [idx(x, y, z)];
      for (let k = 0; k < 11; k++) {
        const axis = (Math.random() * 3) | 0, dir = Math.random() < 0.5 ? -1 : 1;
        if (axis === 0) x = Math.min(n - 1, Math.max(0, x + dir));
        else if (axis === 1) y = Math.min(n - 1, Math.max(0, y + dir));
        else z = Math.min(n - 1, Math.max(0, z + dir));
        const next = idx(x, y, z);
        if (next !== path[path.length - 1]) path.push(next);
      }
      pathT = t;
    }

    function resize() {
      const r = canvas!.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas!.width = Math.round(w * dpr); canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      newPath();
    }

    const proj = new Float32Array(0);
    let screen = proj;

    function draw() {
      ctx!.clearRect(0, 0, w, h);
      px += (tx - px) * 0.04; py += (ty - py) * 0.04;
      const ay = t * 0.08 + px * 0.35, ax = -0.42 + py * 0.2;
      const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
      const scale = Math.min(w, h) * 0.235, cxs = w / 2, cys = h / 2, cam = 4.6;
      const count = n * n * n;
      if (screen.length !== count * 3) screen = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        const X = pts[i * 3], Y = pts[i * 3 + 1], Z = pts[i * 3 + 2];
        const x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy;
        const y2 = Y * cx - z1 * sx, z2 = Y * sx + z1 * cx;
        const f = cam / (cam + z2);
        screen[i * 3] = cxs + x1 * f * scale;
        screen[i * 3 + 1] = cys + y2 * f * scale;
        screen[i * 3 + 2] = (1 - z2) / 2; // 0 far … 1 near
      }

      // Edges between axis neighbours, fainter with depth.
      ctx!.lineWidth = 1;
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) {
        const a = idx(x, y, z);
        const nb = [x + 1 < n ? idx(x + 1, y, z) : -1, y + 1 < n ? idx(x, y + 1, z) : -1, z + 1 < n ? idx(x, y, z + 1) : -1];
        for (const b of nb) {
          if (b < 0) continue;
          const d = (screen[a * 3 + 2] + screen[b * 3 + 2]) / 2;
          ctx!.strokeStyle = `rgba(233,237,241,${(0.03 + d * 0.09) * intensity})`;
          ctx!.beginPath();
          ctx!.moveTo(screen[a * 3], screen[a * 3 + 1]);
          ctx!.lineTo(screen[b * 3], screen[b * 3 + 1]);
          ctx!.stroke();
        }
      }

      for (let i = 0; i < count; i++) {
        const d = screen[i * 3 + 2];
        ctx!.fillStyle = `rgba(233,237,241,${(0.18 + d * 0.62) * intensity})`;
        ctx!.beginPath();
        ctx!.arc(screen[i * 3], screen[i * 3 + 1], 0.7 + d * 1.6, 0, Math.PI * 2);
        ctx!.fill();
      }

      // The lit path draws on over ~1.6 s, holds, then fades.
      const age = t - pathT;
      const grow = Math.min(1, age / 1.6);
      const fade = age < 3 ? 1 : Math.max(0, 1 - (age - 3) / 1.2);
      const steps = Math.max(1, Math.floor(grow * (path.length - 1)));
      if (fade > 0) {
        ctx!.strokeStyle = `rgba(169,214,255,${0.9 * fade * intensity})`;
        ctx!.lineWidth = 1.6;
        ctx!.beginPath();
        for (let k = 0; k <= steps; k++) {
          const p = path[k];
          if (k === 0) ctx!.moveTo(screen[p * 3], screen[p * 3 + 1]);
          else ctx!.lineTo(screen[p * 3], screen[p * 3 + 1]);
        }
        ctx!.stroke();
        ctx!.fillStyle = `rgba(169,214,255,${fade * intensity})`;
        for (let k = 0; k <= steps; k++) {
          const p = path[k];
          ctx!.beginPath();
          ctx!.arc(screen[p * 3], screen[p * 3 + 1], 2.4, 0, Math.PI * 2);
          ctx!.fill();
        }
      }
      if (!reduce && age > 5.2) newPath();
    }

    function frame(now: number) {
      if (!running) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now; t += dt;
      draw();
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (running || reduce || !visible || document.hidden) return;
      running = true; last = 0; raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; cancelAnimationFrame(raf); }

    resize();
    if (reduce) { t = 2; pathT = 0; draw(); }
    else start();

    const ro = new ResizeObserver(() => { resize(); if (reduce) draw(); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      stop(); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
    };
  }, [intensity]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
