"use client";

import { useEffect, useRef } from "react";

/**
 * A slowly turning 3-D module lattice: the hard problem behind ML-DSA.
 * Canvas 2D, depth-bucketed strokes, paused off-screen and for reduced motion.
 */
type P3 = { x: number; y: number; z: number };

const N = 4; // coefficients −N..N per basis vector → 9³ = 729 points
const RMAX = 4.6; // lattice is cut to a ball of this radius
const BASIS: [P3, P3, P3] = [
  { x: 1, y: 0.12, z: 0.18 },
  { x: -0.22, y: 1, z: 0.1 },
  { x: 0.16, y: -0.08, z: 1 },
];

export function Lattice({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pts: P3[] = [];
    const idx = (a: number, b: number, c: number) => ((a + N) * (2 * N + 1) + (b + N)) * (2 * N + 1) + (c + N);
    for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) for (let c = -N; c <= N; c++) {
      pts.push({
        x: a * BASIS[0].x + b * BASIS[1].x + c * BASIS[2].x,
        y: a * BASIS[0].y + b * BASIS[1].y + c * BASIS[2].y,
        z: a * BASIS[0].z + b * BASIS[1].z + c * BASIS[2].z,
      });
    }
    const fade = new Float32Array(pts.length);
    pts.forEach((p, i) => {
      const r = Math.hypot(p.x, p.y, p.z) / RMAX;
      fade[i] = r >= 1 ? 0 : 1 - r * r * r;
    });
    const edges: [number, number][] = [];
    for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) for (let c = -N; c <= N; c++) {
      const i = idx(a, b, c);
      if (a < N) edges.push([i, idx(a + 1, b, c)]);
      if (b < N) edges.push([i, idx(a, b + 1, c)]);
      if (c < N) edges.push([i, idx(a, b, c + 1)]);
    }

    let w = 0, h = 0, dpr = 1, raf = 0, running = false, visible = true;
    let t = reduce ? 0.8 : 0;
    let mx = 0, my = 0, tmx = 0, tmy = 0;
    const proj = new Float32Array(pts.length * 3);
    let pulse = { i: Math.floor(pts.length / 2), born: 0 };

    function resize() {
      const r = canvas!.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!running) draw();
    }

    function draw() {
      mx += (tmx - mx) * 0.04; my += (tmy - my) * 0.04;
      const ry = t * 0.07 + mx * 0.5;
      const rx = -0.42 + Math.sin(t * 0.05) * 0.08 + my * 0.3;
      const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
      const wide = w > 900;
      const ox = wide ? w * 0.68 : w * 0.8;
      const oy = wide ? h * 0.36 : h * 0.2;
      const scale = wide ? Math.min(w * 0.6, h) * 0.072 : w * 0.085;
      const cam = 15;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const x1 = p.x * cy - p.z * sy;
        const z1 = p.x * sy + p.z * cy;
        const y1 = p.y * cx - z1 * sx;
        const z2 = p.y * sx + z1 * cx;
        const f = cam / (cam - z2);
        proj[i * 3] = ox + x1 * scale * f;
        proj[i * 3 + 1] = oy + y1 * scale * f;
        proj[i * 3 + 2] = z2;
      }

      ctx!.clearRect(0, 0, w, h);

      // Edges, bucketed by intensity (depth × radial fade) for few stroke calls.
      const buckets = 8;
      for (let bk = 1; bk < buckets; bk++) {
        ctx!.beginPath();
        for (let e = 0; e < edges.length; e++) {
          const [i, j] = edges[e];
          const v = (fade[i] + fade[j]) * 0.5 * (0.35 + 0.65 * (((proj[i * 3 + 2] + proj[j * 3 + 2]) * 0.5 + 5) / 10));
          if (Math.min(buckets - 1, Math.floor(v * buckets)) !== bk) continue;
          ctx!.moveTo(proj[i * 3], proj[i * 3 + 1]);
          ctx!.lineTo(proj[j * 3], proj[j * 3 + 1]);
        }
        ctx!.strokeStyle = `rgba(127,230,255,${(bk / buckets) * 0.34})`;
        ctx!.lineWidth = 0.6 + (bk / buckets) * 0.5;
        ctx!.stroke();
      }

      // Points.
      for (let i = 0; i < pts.length; i++) {
        if (fade[i] <= 0.01) continue;
        const d = Math.max(0, Math.min(1, (proj[i * 3 + 2] + 5) / 10));
        const r = 0.8 + d * 1.8;
        ctx!.fillStyle = `rgba(222,248,255,${(0.15 + d * 0.85) * fade[i]})`;
        ctx!.fillRect(proj[i * 3] - r / 2, proj[i * 3 + 1] - r / 2, r, r);
      }

      // Signature pulse: a short vector lighting up across the lattice.
      const age = t - pulse.born;
      if (!reduce && age > 2.6) {
        let i = 0;
        do i = Math.floor(Math.random() * pts.length); while (fade[i] < 0.5);
        pulse = { i, born: t };
      }
      const k = reduce ? 0.6 : Math.max(0, 1 - age / 2.6);
      const pi = pulse.i;
      const px = proj[pi * 3], py = proj[pi * 3 + 1];
      ctx!.save();
      ctx!.globalCompositeOperation = "lighter";
      for (const [i, j] of edges) {
        if (i !== pi && j !== pi) continue;
        const o = i === pi ? j : i;
        const g = ctx!.createLinearGradient(px, py, proj[o * 3], proj[o * 3 + 1]);
        g.addColorStop(0, `rgba(127,230,255,${0.9 * k})`);
        g.addColorStop(1, "rgba(127,230,255,0)");
        ctx!.strokeStyle = g;
        ctx!.lineWidth = 1.4;
        ctx!.beginPath(); ctx!.moveTo(px, py); ctx!.lineTo(proj[o * 3], proj[o * 3 + 1]); ctx!.stroke();
      }
      const halo = ctx!.createRadialGradient(px, py, 0, px, py, 26 + (1 - k) * 30);
      halo.addColorStop(0, `rgba(190,245,255,${0.85 * k})`);
      halo.addColorStop(1, "rgba(127,230,255,0)");
      ctx!.fillStyle = halo;
      ctx!.beginPath(); ctx!.arc(px, py, 56, 0, Math.PI * 2); ctx!.fill();
      ctx!.restore();
    }

    let last = performance.now();
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      draw();
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (running || reduce || !visible || document.hidden) return;
      running = true; last = performance.now(); raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; cancelAnimationFrame(raf); }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) start(); else stop(); });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    const onMove = (e: PointerEvent) => {
      tmx = (e.clientX / window.innerWidth - 0.5) * 2;
      tmy = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    if (!reduce) window.addEventListener("pointermove", onMove, { passive: true });

    resize();
    start();
    return () => {
      stop(); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
