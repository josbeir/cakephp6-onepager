import {
  CatmullRomCurve3, CustomBlending, DoubleSide, Float32BufferAttribute, Group,
  InstancedMesh, MathUtils, Mesh, OneFactor, OneMinusDstAlphaFactor, PlaneGeometry, ShaderMaterial,
  Vector2, Vector3,
} from 'three';

// Each station describes the centre, projected half-width and light on the
// fabric. The edges trade places where the ribbon doubles back on itself.
const stations = [
  //   x      y      dx     dy     light
  [.145, -.12, .035, .022, .45],
  [.123,  .02, .033, .031, .58],
  [.073,  .13, .022, .041, .26],
  [.067,  .18, .016, .047, .45],
  [.097,  .23, .013, .046, .94],
  [.154,  .29, .014, .042, .60],
  [.168,  .34, .018, .046, .23],
  [.151,  .41, .020, .048, .44],
  [.084,  .50, .016, .048, .83],
  [-.048, .59, .008, .053, 1],
  [-.15,  .87, .024, .044, .38],
  [-.08, 1.29, .017, .051, .47],
  [.184, 1.32, .013, .053, .82],
  [.40,  1.35, .012, .052, .5],
  [.58,  1.24, .023, .044, .38],
  [.644, 1.01, .032, .014, .77],
  [.674,  .824,.034,-.012, .54],
  [.715,  .731,.031,-.025, .24],
  [.759,  .712,.029,-.032, .45],
  [.807,  .754,.026,-.036, .87],
  [.859,  .803,.025,-.037, 1],
  [.9,    .81, .027,-.036, .65],
  [.923,  .757,.032,-.023, .27],
  [.921,  .672,.034,-.012, .58],
  [.894,  .568,.034,-.012, .98],
  [.876,  .481,.032,-.022, .72],
  [.89,   .422,.028,-.033, .28],
  [.939,  .39, .02, -.041, .54],
  [1.017, .39, .006,-.049, .86],
  [1.12,  .435,.006,-.049, .93],
];

const segments = 440;
const curve = (points: Vector3[]) =>
  new CatmullRomCurve3(points, false, 'catmullrom').getPoints(segments);
const path = curve(stations.map(([x, y, , , light]) => new Vector3(x, y, light)));
const widths = curve(stations.map(([, , x, y]) => new Vector3(x, y, 0)));

export function createRibbon(requestDraw: () => void, canvasSize: Vector2) {
  const group = new Group();
  const geometry = new PlaneGeometry(1, 1, segments, 1);
  const position = geometry.getAttribute('position');
  const light = path.map(p => p.z);
  // Both edges use the same lighting along the length of the ribbon.
  geometry.setAttribute('light', new Float32BufferAttribute([...light, ...light], 1));
  const opacity = { value: 1 };
  // Composite behind the cake and its fading pieces using destination alpha.
  const behind = {
    transparent: true, depthTest: false, depthWrite: false, side: DoubleSide,
    forceSinglePass: true, blending: CustomBlending,
    blendSrc: OneMinusDstAlphaFactor, blendDst: OneFactor,
  } as const;
  const fabric = new Mesh(geometry, new ShaderMaterial({
    ...behind, uniforms: { opacity },
    vertexShader: `
      attribute float light;
      varying float brightness;
      varying float across;
      void main() {
        across = uv.y * 2.0 - 1.0;
        brightness = light;
        gl_Position = vec4(position.xy * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.999, 1.0);
      }
    `,
    fragmentShader: `
      uniform float opacity;
      varying float brightness;
      varying float across;
      void main() {
        float edge = smoothstep(0.95, 1.0, abs(across));
        float satin = brightness * (0.95 + 0.05 * across) + 0.04 * edge;
        vec3 red = mix(vec3(0.18, 0.014, 0.04), vec3(0.82, 0.112, 0.16), satin);
        gl_FragColor = vec4(red, 1.0) * opacity;
      }
    `,
  }));

  // Sample a small area light with offset copies of the actual silhouette.
  // This keeps the shadow soft even where the strip turns edge-on.
  const pixel = { value: new Vector2() };
  const samples = 24;
  const shadow = new InstancedMesh(geometry, new ShaderMaterial({
    ...behind, uniforms: { opacity, pixel }, defines: { SAMPLES: samples },
    vertexShader: `
      uniform vec2 pixel;
      void main() {
        float i = float(gl_InstanceID);
        float angle = 2.399963 * i;
        vec2 disk = sqrt((i + 0.5) / float(SAMPLES)) * vec2(cos(angle), sin(angle));
        vec2 point = position.xy + (vec2(4.0, 7.0) + 12.0 * disk) * pixel;
        gl_Position = vec4(point * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.999, 1.0);
      }
    `,
    fragmentShader: `
      uniform float opacity;
      void main() {
        gl_FragColor = vec4(0.0, 0.0, 0.0, opacity * 0.66 / float(SAMPLES));
      }
    `,
  }), samples);
  fabric.frustumCulled = shadow.frustumCulled = false;
  fabric.renderOrder = 1;
  shadow.renderOrder = 2;
  group.add(fabric, shadow);
  const pointer = new Vector2(Infinity, Infinity);
  const breeze = new Float32Array(segments + 1);
  const wind = new Float32Array(segments + 1);
  let previous = 0;
  let active = false;

  function move(event: PointerEvent) {
    if (event.pointerType === 'touch' || !active) return;
    pointer.set(event.clientX, event.clientY);
    requestDraw();
  }
  function leave() {
    pointer.set(Infinity, Infinity);
  }
  window.addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave);
  window.addEventListener('blur', leave);

  function draw(seconds: number, charge: number, progress: number, assembly: number) {
    const fade = 1 - MathUtils.smoothstep(progress, 0, .28);
    group.visible = fade > 0 || assembly > 0;
    active = charge < 1 || assembly === 1;
    if (!active) {
      wind.fill(0);
      breeze.fill(0);
      leave();
    }
    if (!group.visible) return false;
    const dt = MathUtils.clamp(seconds - previous, 0, .1);
    previous = seconds;
    opacity.value = fade + .53 * MathUtils.smoothstep(assembly, 0, 1);
    const { x: w, y: h } = canvasSize;
    const portrait = Math.max(MathUtils.smoothstep(h / w, .86, 1.42), 1 - MathUtils.smoothstep(w, 700, 1000));
    const inset = w <= 960 ? .075 * MathUtils.smoothstep(w, 460, 750) : 0;
    const size = Math.min(w, h * 1.5);
    pixel.value.set(1 / w, 1 / h).multiplyScalar(Math.min(1, size / 1000));
    const time = seconds * .24;
    const response = (1 - charge + assembly * .5) * (1 - .5 * portrait);
    let moving = false;
    for (let i = 0; i <= segments; i++) {
      const centre = path[i];
      const width = widths[i];
      const phase = i / segments * 14;

      // On phones wrap around the corners, leaving the full width for copy.
      const left = centre.x < .5;
      const x = centre.x + portrait * (left ? -.038 : .015) - (left ? inset : 0);
      const corner = left
        ? centre.y * .235 + .036 + MathUtils.smoothstep(centre.y, .62, 1.24)
        : centre.y * .425 + .53;
      const y = MathUtils.lerp(centre.y, corner, portrait) - .16 * charge * fade;
      // Measure against the resting strip, so the wind can't chase its own
      // displacement and flicker in and out underneath a stationary pointer.
      const px = x * w - pointer.x;
      const py = y * h - pointer.y;
      // Each point reacts independently. A broad falloff catches the nearby
      // curl across the hero, and a narrow one lifts the fabric on contact.
      const nearby = 1 - MathUtils.smoothstep(Math.hypot(px / w, py / h * .7), .06, .68);
      const touch = 1 - MathUtils.smoothstep(Math.hypot(px, py) / size, .026, .15);
      breeze[i] = MathUtils.damp(breeze[i], nearby, nearby > breeze[i] ? 5 : 3.5, dt);
      wind[i] = MathUtils.damp(wind[i], touch, touch > wind[i] ? 6 : 2.6, dt);
      moving ||= Math.abs(nearby - breeze[i]) > .01 || Math.abs(touch - wind[i]) > .015;
      const gust = wind[i] * response;
      const drift = breeze[i] * response;
      const turn = .12 * Math.sin(time + phase) + gust * (.54 + .22 * Math.sin(time * 6 - phase))
        + drift * .32 * Math.sin(phase + .3);
      const dx = (width.x * Math.cos(turn) - width.y * Math.sin(turn) / 1.5) * size / w;
      const dy = (width.y * Math.cos(turn) / 1.5 + width.x * Math.sin(turn)) * size / h;
      const cx = x + size / w * (.012 * Math.sin(time + phase)
        + (left ? 1 : -1) * (.02 * gust + .018 * drift));
      const cy = y + size / h * (.016 * Math.cos(time - phase)
        - .033 * drift - gust * (.025 + .014 * Math.sin(time * 5 - phase)));
      for (let edge = 0; edge < 2; edge++) {
        const j = i + edge * (segments + 1);
        const sign = edge ? -1 : 1;
        position.setXY(j, cx + sign * dx, cy + sign * dy);
      }
    }
    position.needsUpdate = true;
    return moving;
  }

  return {
    group, draw,
    dispose() {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('blur', leave);
      geometry.dispose();
      fabric.material.dispose();
      shadow.material.dispose();
      shadow.dispose();
    },
  };
}
