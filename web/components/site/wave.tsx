"use client";

import { useEffect, useRef } from "react";

/**
 * WebGL particle ocean. Points flow from amber (classical Ed25519) on the left,
 * through the deadline at screen centre, to ice/violet (ML-DSA) on the right.
 * Paused off-screen, single frame for reduced motion, CSS glow fallback without WebGL.
 */
const COLS = 150;
const ROWS = 56;

const VERT = `
attribute vec2 aGrid;
uniform float uTime;
uniform float uAspect;
uniform float uDpr;
uniform float uMouse;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float z = 1.6 + aGrid.y * 15.0;
  float x = aGrid.x * z * 0.62 * uAspect;
  float t = uTime;
  float y = sin(x * 0.38 + t * 0.55 + uMouse * 0.6) * 0.55
          + sin(z * 0.42 - t * 0.7 + x * 0.16) * 0.7
          + sin((x - z) * 0.2 + t * 0.3) * 0.45;
  // The deadline: a standing ridge along the centre line.
  float ridge = exp(-aGrid.x * aGrid.x * 160.0);
  y += ridge * (0.6 + 0.25 * sin(z * 0.8 - t * 2.0));
  vec2 p = vec2(x / uAspect, y - 1.9) / z * 1.65;
  gl_Position = vec4(p.x, p.y + 0.12, 0.0, 1.0);

  float near = 1.0 - aGrid.y;
  gl_PointSize = (1.6 + 5.0 * near * near) * uDpr;

  vec3 amber = vec3(1.25, 0.72, 0.36);
  vec3 ice = vec3(0.50, 0.90, 1.0);
  vec3 violet = vec3(0.56, 0.42, 1.0);
  float side = smoothstep(-0.10, 0.10, aGrid.x);
  vec3 c = mix(amber, ice, side);
  c = mix(c, violet, smoothstep(0.25, 1.0, aGrid.y) * (0.25 + 0.55 * side));
  c = mix(c, vec3(1.0), ridge * 0.85);
  c += smoothstep(0.4, 1.5, y) * 0.45;
  vColor = c;
  float edge = smoothstep(1.0, 0.7, abs(aGrid.x));
  vAlpha = (0.10 + 0.9 * near) * edge * smoothstep(1.0, 0.8, aGrid.y) * (0.45 + 0.55 * smoothstep(-0.6, 1.2, y));
}`;

const FRAG = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  a = a * a * 0.6 + a * 0.4;
  a *= vAlpha * 1.35;
  gl_FragColor = vec4(vColor * a, a);
}`;

export function Wave({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: true, alpha: true });
    if (!gl) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const data = new Float32Array(COLS * ROWS * 2);
    let k = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      data[k++] = (c / (COLS - 1)) * 2 - 1;
      data[k++] = r / (ROWS - 1);
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aGrid");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uAspect = gl.getUniformLocation(prog, "uAspect");
    const uDpr = gl.getUniformLocation(prog, "uDpr");
    const uMouse = gl.getUniformLocation(prog, "uMouse");
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0, 0, 0, 0);

    let raf = 0, running = false, visible = true, t = reduce ? 3 : 0, last = 0, mouse = 0, target = 0;
    let dpr = 1;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const r = canvas!.getBoundingClientRect();
      canvas!.width = Math.max(1, Math.round(r.width * dpr));
      canvas!.height = Math.max(1, Math.round(r.height * dpr));
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
      gl!.uniform1f(uAspect, Math.max(1, r.width / Math.max(1, r.height)));
      gl!.uniform1f(uDpr, dpr);
      if (!running) draw();
    }
    function draw() {
      mouse += (target - mouse) * 0.03;
      gl!.uniform1f(uTime, t);
      gl!.uniform1f(uMouse, mouse);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      gl!.drawArrays(gl!.POINTS, 0, COLS * ROWS);
    }
    function frame(now: number) {
      t += Math.min(0.05, (now - last) / 1000);
      last = now;
      draw();
      raf = requestAnimationFrame(frame);
    }
    const start = () => {
      if (running || reduce || !visible || document.hidden) return;
      running = true; last = performance.now(); raf = requestAnimationFrame(frame);
    };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    const onMove = (e: PointerEvent) => { target = (e.clientX / window.innerWidth - 0.5) * 2; };
    window.addEventListener("pointermove", onMove, { passive: true });
    canvas.dataset.ready = "1";

    resize();
    start();
    return () => {
      stop(); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      gl.deleteBuffer(buf); gl.deleteProgram(prog);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
