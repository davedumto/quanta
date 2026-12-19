"use client";

import { useEffect, useRef } from "react";

/**
 * A wall of public-key hex, as it sits on the ledger forever. A quantum scan beam
 * sweeps across; characters that it or the pointer touches flare amber, flip, and cool back down.
 */
const HEX = "0123456789abcdef";

export function HexWall({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const font = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono") || "monospace";

    const CW = 11, CH = 17;
    let px = -1e4, py = -1e4; // pointer, in canvas pixels
    let cols = 0, rows = 0, w = 0, h = 0, dpr = 1;
    let chars: string[] = [];
    let heat = new Float32Array(0);
    let raf = 0, running = false, visible = true, t = 0, last = 0;

    function resize() {
      const r = canvas!.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas!.width = Math.round(w * dpr); canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CW); rows = Math.ceil(h / CH);
      chars = Array.from({ length: cols * rows }, () => HEX[(Math.random() * 16) | 0]);
      heat = new Float32Array(cols * rows);
      if (!running) draw();
    }

    function draw() {
      ctx!.clearRect(0, 0, w, h);
      ctx!.font = `500 12px ${font}, monospace`;
      ctx!.textBaseline = "top";
      const beam = ((t * 0.16) % 1.3 - 0.15) * w; // sweeps left → right
      for (let r = 0; r < rows; r++) {
        // Group into 64-char "keys" with a gap, like G-address pubkeys in a list.
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const x = c * CW, y = r * CH;
          const d = Math.abs(x - beam);
          const near = (x - px) ** 2 + (y - py) ** 2 < 8100; // within 90px of the pointer
          if (near && !reduce && Math.random() < 0.12) { heat[i] = 1; chars[i] = HEX[(Math.random() * 16) | 0]; }
          if (d < 14 && !reduce && Math.random() < 0.5) { heat[i] = 1; chars[i] = HEX[(Math.random() * 16) | 0]; }
          const k = heat[i];
          heat[i] = Math.max(0, k - 0.008);
          const base = 0.13 + 0.07 * Math.sin(r * 1.7 + c * 0.3);
          if (k > 0.02) {
            ctx!.fillStyle = `rgba(255,${Math.round(150 + 90 * k)},${Math.round(80 + 150 * k)},${0.15 + 0.85 * k})`;
          } else {
            ctx!.fillStyle = `rgba(233,237,241,${base})`;
          }
          ctx!.fillText(chars[i], x, y);
        }
      }
      // The beam itself.
      if (!reduce) {
        const g = ctx!.createLinearGradient(beam - 60, 0, beam + 8, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.85, "rgba(255,255,255,.1)");
        g.addColorStop(1, "rgba(169,214,255,.45)");
        ctx!.fillStyle = g;
        ctx!.fillRect(beam - 60, 0, 68, h);
        ctx!.fillStyle = "rgba(240,246,255,.9)";
        ctx!.fillRect(beam + 7, 0, 1.2, h);
      }
    }

    function frame(now: number) {
      t += Math.min(0.05, (now - last) / 1000); last = now;
      draw();
      raf = requestAnimationFrame(frame);
    }
    const start = () => { if (running || reduce || !visible || document.hidden) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    const onMove = (e: PointerEvent) => { const r = canvas!.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; };
    window.addEventListener("pointermove", onMove, { passive: true });
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); }); io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    resize(); start();
    return () => { stop(); window.removeEventListener("pointermove", onMove); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
