import {
  BufferGeometry, CustomBlending, Float32BufferAttribute, OneFactor, OneMinusDstAlphaFactor,
  Points, ShaderMaterial, type Vector2,
} from 'three';

// A single point cloud behind the ribbon. Seed positions once so the flecks
// follow the same path on reverse scroll and keep their own twinkle periods.
export function createSparkles(canvasSize: Vector2) {
  const count = 220;
  const geometry = new BufferGeometry();
  const seeds = Array.from({ length: count * 3 }, () => Math.random());
  geometry.setAttribute('position', new Float32BufferAttribute(seeds, 3));
  const time = { value: 0 };
  const lift = { value: 0 };
  const ratio = { value: 1 };
  const material = new ShaderMaterial({
    uniforms: { time, lift, ratio },
    transparent: true, depthTest: false, depthWrite: false,
    blending: CustomBlending, blendSrc: OneMinusDstAlphaFactor, blendDst: OneFactor,
    vertexShader: `
      uniform float time;
      uniform float lift;
      uniform float ratio;
      varying float glow;
      varying float size;
      void main() {
        vec2 p = position.xy;
        size = position.z * position.z;
        float phase = (time + lift * 0.9) * (0.55 + position.z * 0.6) + p.x * 47.0;
        p += vec2(0.005 * sin(phase * 0.39), 0.009 * cos(phase * 0.46));
        // Nearer sparks cross the viewport faster. Fade at the seam.
        p.y = fract(p.y + lift * (0.035 + size * 0.12));
        float fade = smoothstep(0.0, 0.045, min(p.y, 1.0 - p.y));
        // Keep the title and actions clear, even on narrow screens.
        float margin = smoothstep(0.19, 0.43, abs(p.x - 0.5));
        float shimmer = 0.5 + 0.5 * sin(phase);
        glow = margin * fade * (0.16 + 0.52 * shimmer * shimmer) * (0.68 + 0.32 * size);
        gl_PointSize = (4.0 + 9.0 * size) * ratio;
        gl_Position = vec4(p * 2.0 - 1.0, 0.999, 1.0);
      }
    `,
    fragmentShader: `
      varying float glow;
      varying float size;
      void main() {
        vec2 d = abs(gl_PointCoord - 0.5) * 2.0;
        float r = dot(d, d);
        float core = exp(-r * 27.0);
        float halo = 0.16 * exp(-r * 4.5);
        float glint = exp(-min(d.x, d.y) * 18.0 - r * 2.8) * smoothstep(0.77, 1.0, size);
        float alpha = min(1.0, core + halo + glint) * glow;
        gl_FragColor = vec4(1.0, 0.84 + 0.1 * core, 0.62 + 0.18 * core, 1.0) * alpha;
      }
    `,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.onBeforeRender = renderer => { ratio.value = renderer.getPixelRatio(); };
  return {
    points,
    draw(seconds: number, scrollDepth: number) {
      time.value = seconds;
      lift.value = scrollDepth;
      geometry.setDrawRange(0, Math.min(count, Math.ceil(canvasSize.x * canvasSize.y / 7800)));
    },
    dispose() {
      material.dispose();
      geometry.dispose();
    },
  };
}
