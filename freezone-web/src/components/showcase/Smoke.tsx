import { useEffect, useRef } from "react";
import { useInView, useReducedMotion } from "framer-motion";

type Rgb = readonly [number, number, number];

const VERTEX = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";

/** Slow drifting smoke between two colours: value noise summed over five octaves, bent by a second layer of itself. */
const FRAGMENT = `
precision mediump float;
uniform vec2 r; uniform float t; uniform vec3 a; uniform vec3 b;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, s = 0.5; for (int i = 0; i < 5; i++) { v += s * n(p); p = p * 2.03 + vec2(1.7, 9.2); s *= 0.5; } return v; }
void main(){
  vec2 p = gl_FragCoord.xy / r.y * 2.4;
  float q = fbm(p + vec2(t * 0.05, -t * 0.03));
  float w = fbm(p * 1.4 + q * 2.4 + vec2(-t * 0.04, t * 0.07));
  vec3 c = mix(a, b, smoothstep(0.28, 0.82, w));
  c *= 0.8 + 0.34 * fbm(p * 0.6 - t * 0.02);
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * A moving background: smoke drifting between two colours, drawn by the
 * graphics card (WebGL) at a third of the screen's size and stretched — it is
 * soft by nature, so the small size costs nothing to the eye. Drawn only while
 * on screen; one still frame with "reduce motion"; nothing at all where WebGL
 * is not available (the section's own background colour shows instead).
 */
export function Smoke({ from, to, className }: { from: Rgb; to: Rgb; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const onScreen = useInView(ref, { margin: "120px 0px" });
  const calm = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !onScreen) return;
    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      powerPreference: "low-power",
    });
    if (!gl) return;
    const shader = (type: number, source: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      return s;
    };
    const program = gl.createProgram();
    const vs = shader(gl.VERTEX_SHADER, VERTEX);
    const fs = shader(gl.FRAGMENT_SHADER, FRAGMENT);
    if (!program || !vs || !fs) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    /* One triangle that covers the whole canvas. */
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3f(gl.getUniformLocation(program, "a"), from[0], from[1], from[2]);
    gl.uniform3f(gl.getUniformLocation(program, "b"), to[0], to[1], to[2]);
    const uSize = gl.getUniformLocation(program, "r");
    const uTime = gl.getUniformLocation(program, "t");

    const size = () => {
      canvas.width = Math.max(2, Math.round(canvas.clientWidth / 3));
      canvas.height = Math.max(2, Math.round(canvas.clientHeight / 3));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uSize, canvas.width, canvas.height);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);

    let raf = 0;
    const draw = (now: number) => {
      gl.uniform1f(uTime, now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!calm) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [onScreen, calm, from, to]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
