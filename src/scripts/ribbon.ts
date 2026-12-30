import {
  BufferGeometry, CustomBlending, DoubleSide, Float32BufferAttribute, Group, MathUtils, Mesh,
  OneFactor, OneMinusDstAlphaFactor,
  PlaneGeometry, Points, ShaderMaterial,
} from 'three';

// Project into viewport coordinates so the folds stay independent of the cake's
// zoom and shake. Both the fabric and the flecks follow the same centre line.
const path = `
  uniform float time;
  uniform float portrait;
  uniform float lift;
  float spine(float x) {
    float wave = 0.035 * sin(8.0 * x - time) + 0.018 * sin(14.0 * x + time * 0.7);
    float slope = 0.39 * pow(max(x, 0.0), 4.0) + 0.07 * cos(x * 5.0 + 0.6);
    float landscape = 0.71 - slope + wave;
    float mobile = 0.53 - 0.1 * cos(5.5 * x + 0.65) + wave * 0.55;
    return mix(landscape, mobile, portrait) - lift;
  }
  vec4 project(float x, float y) {
    return vec4(x * 2.0 - 1.0, 1.0 - y * 2.0, 0.999, 1.0);
  }
`;

export function createRibbon() {
  const group = new Group();
  const uniforms = {
    time: { value: 0 }, opacity: { value: 0 }, lift: { value: 0 },
    portrait: { value: 0 }, pixelRatio: { value: 1 },
  };
  const fabric = new Mesh(new PlaneGeometry(2, 2, 160, 20), new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    vertexShader: path + `
      varying vec2 coord;
      varying float glint;
      void main() {
        coord = uv;
        float x = uv.x;
        float v = uv.y * 2.0 - 1.0;
        float twist = (12.0 - 5.0 * portrait) * x + 0.7 * sin(time - 3.0 * x) + 0.25;
        float fold = v * cos(twist) + 0.23 * (1.0 - v * v) * sin(twist * 1.7);
        float y = spine(x) + fold * (0.13 - 0.045 * portrait);
        glint = 0.5 + 0.5 * sin(10.0 * x - time * 1.2 + v);
        gl_Position = project(x, y);
      }
    `,
    fragmentShader: `
      uniform float opacity;
      varying vec2 coord;
      varying float glint;
      void main() {
        // Fade fine threads into a soft band where a fold compresses them.
        float thread = coord.y * 42.0;
        float lines = 0.5 + 0.5 * cos(6.283185 * thread);
        float weave = mix(lines * lines, 0.45, smoothstep(0.18, 0.5, fwidth(thread)));
        float rim = pow(abs(2.0 * coord.y - 1.0), 7.0);
        float alpha = (0.024 + 0.15 * weave + 0.12 * rim) * (0.65 + 0.55 * glint);
        gl_FragColor = vec4(1.0, 0.12 + 0.11 * glint, 0.21, 1.0) * (alpha * opacity);
      }
    `,
  }));

  const dust = new BufferGeometry();
  const seeds = Array.from({ length: 280 * 3 }, () => Math.random());
  dust.setAttribute('position', new Float32BufferAttribute(seeds, 3));
  const flecks = new Points(dust, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: path + `
      uniform float pixelRatio;
      varying float light;
      void main() {
        float phase = position.y * 40.0 + time * (0.6 + position.z);
        float x = position.x + 0.012 * sin(phase);
        float y = spine(x) + (position.y - 0.5) * 0.52 + 0.025 * cos(phase);
        light = (0.18 + 0.12 * sin(phase)) * (1.0 - portrait * 0.4);
        gl_PointSize = (1.5 + 3.0 * position.z * position.z) * pixelRatio;
        gl_Position = project(x, y);
      }
    `,
    fragmentShader: `
      uniform float opacity;
      varying float light;
      void main() {
        float glow = 1.0 - smoothstep(0.06, 0.5, distance(gl_PointCoord, vec2(0.5)));
        gl_FragColor = vec4(1.0, 0.24, 0.28, 1.0) * (glow * light * opacity);
      }
    `,
  }));
  // Composite behind the finished scene. Fading slices and splatters write
  // their own alpha, so drawing the ribbon first would leave holes in it.
  group.renderOrder = 1;
  for (const object of [fabric, flecks]) {
    object.frustumCulled = false;
    object.material.depthTest = false;
    object.material.blending = CustomBlending;
    object.material.blendSrc = OneMinusDstAlphaFactor;
    object.material.blendDst = OneFactor;
    group.add(object);
  }

  return {
    group,
    draw(seconds: number, charge: number, progress: number, assembly: number, ratio: number) {
      const fade = 1 - MathUtils.smoothstep(progress, 0, .34);
      group.visible = fade > 0 || assembly > 0;
      uniforms.time.value = seconds * .21;
      uniforms.opacity.value = fade + .6 * MathUtils.smoothstep(assembly, 0, 1);
      uniforms.portrait.value = MathUtils.smoothstep(innerHeight / innerWidth, .85, 1.7);
      uniforms.lift.value = (.13 * charge * fade + .1 * assembly) * (1 - uniforms.portrait.value);
      uniforms.pixelRatio.value = ratio;
    },
    dispose() {
      fabric.geometry.dispose();
      fabric.material.dispose();
      dust.dispose();
      flecks.material.dispose();
    },
  };
}
