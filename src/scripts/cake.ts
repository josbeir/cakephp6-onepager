import { asset } from '../asset';
import {
  ExtrudeGeometry, Group, MathUtils, type Material, NoBlending,
  Mesh, MeshStandardMaterial, OrthographicCamera,
  Scene, Shape, Vector3, WebGLRenderer, HemisphereLight, DirectionalLight,
  Float32BufferAttribute, MeshPhysicalMaterial, PCFShadowMap, PointLight,
  RepeatWrapping, SRGBColorSpace, TextureLoader,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { createBites } from './cake-bites';
import { createRibbon } from './ribbon';
import { createSparkles } from './sparkles';
import { createSplatters } from './splatter';
import { createDebris } from './cake-debris';
import { createToppings, thickness } from './toppings';

const start = -.71;
const end = 4.24;
const level = .36;
const burstDuration = 1.38;
const pixelsPerRadius = .433;

// Extrude the logo profile, then smooth the small bevels into the glaze.
function slice(from: number, to: number, bevel: number, lower: boolean) {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.lineTo((1 - bevel) * Math.cos(from), (1 - bevel) * Math.sin(from));
  shape.absarc(0, 0, 1 - bevel, from, to, false);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevel, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 5, curveSegments: Math.ceil((to - from) * 14),
  });
  geometry.translate(0, 0, -thickness / 2 + bevel).rotateX(-Math.PI / 2);
  geometry.deleteAttribute('uv');
  geometry.deleteAttribute('normal');
  const smooth = mergeVertices(geometry);
  smooth.computeVertexNormals();
  geometry.dispose();
  // Give the horizontal surfaces, rim and exposed sponge their own UVs.
  // Weld before splitting UVs so highlights remain continuous at the bevels.
  const result = smooth.toNonIndexed();
  smooth.dispose();
  const pos = result.getAttribute('position');
  const normal = result.getAttribute('normal');
  const uv: number[] = [], colors: number[] = [];
  const coating: number[] = [], crumb: number[] = [], icing: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const center = new Vector3();
    const direction = new Vector3();
    for (let j = i; j < i + 3; j++) {
      center.add(new Vector3().fromBufferAttribute(pos, j));
      direction.add(new Vector3().fromBufferAttribute(normal, j));
    }
    center.divideScalar(3);
    const horizontal = Math.abs(direction.normalize().y) > .69;
    const exposed = !horizontal && Math.hypot(center.x, center.z) < .96;
    (exposed ? crumb : center.y > thickness / 2 - .028 ? coating : icing).push(i, i + 1, i + 2);
    for (let j = i; j < i + 3; j++) {
      const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j);
      const r = Math.hypot(x, z);
      if (horizontal) uv.push(x * .5 + .5, z * .5 + .5);
      else if (exposed) uv.push(r, (lower ? .25 : .75) + y / (2 * thickness));
      else uv.push(r < .96 ? r : Math.atan2(z, x) / Math.PI, y * .5 + .5);
      const occlusion = horizontal ? 1 : .69 + .31 * r;
      colors.push(occlusion, occlusion, occlusion);
    }
  }
  result.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  result.setAttribute('color', new Float32BufferAttribute(colors, 3));
  result.setIndex([...coating, ...crumb, ...icing]);
  result.clearGroups();
  result.addGroup(0, coating.length, 0);
  if (crumb.length) result.addGroup(coating.length, crumb.length, 1);
  result.addGroup(coating.length + crumb.length, icing.length, 2);
  return result;
}

type Frame = {
  charge: number;
  progress: number;
  center: number;
  distance: number;
  scrollDepth: number;
  assembly: number;
  closingWidth: number;
};

export async function createCake(stage: HTMLElement, requestDraw: () => void, signal: AbortSignal) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;
  const loader = new TextureLoader();
  const [relief, sponge] = await Promise.all([
    loader.loadAsync(asset('glaze.webp')),
    loader.loadAsync(asset('sponge.webp')),
  ]);
  if (signal.aborted) return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 40);
  camera.position.z = 12;
  const cake = new Group();
  cake.rotation.set(Math.PI / 10, 0, Math.PI / 40, 'ZXY');
  scene.add(cake);
  relief.wrapS = relief.wrapT = RepeatWrapping;
  relief.anisotropy = 4;
  sponge.colorSpace = SRGBColorSpace;
  const glaze = new MeshPhysicalMaterial({
    color: 0xea2135, roughness: .43, clearcoat: .24, clearcoatRoughness: .39,
    bumpMap: relief, bumpScale: .42,
  });
  const filling = new MeshStandardMaterial({
    map: sponge, bumpMap: relief, bumpScale: 2.4, roughness: .94, vertexColors: true,
  });
  const icing = new MeshStandardMaterial({
    color: 0xffefd7, bumpMap: relief, bumpScale: 1.2, roughness: .8,
  });
  const materials = [glaze, filling, icing];
  const toppings = createToppings(glaze);
  const bevel = .017;
  const top = new Mesh(slice(start, end, bevel, false), materials);
  const base = new Mesh(slice(start, end, bevel, true), materials);
  top.position.y = level;
  base.position.y = -level;
  top.castShadow = top.receiveShadow = base.castShadow = base.receiveShadow = true;
  cake.add(top, base);

  // The shock travels down through the cake. Larger pieces from the bottom
  // layer get a smaller impulse and a different fracture pattern.
  const layers = [
    { center: level, delay: .06, cuts: [start, -.1, .65, 1.22, 1.99, 2.45, 3.13, 3.55, 3.92, end] },
    { center: -level, delay: .21, cuts: [start, .22, 1.18, 2.02, 2.93, 3.78, end] },
  ];
  const pieces = layers.flatMap(({ center, delay, cuts }) => cuts.slice(1).map((to, i) => {
    const from = cuts[i];
    const a = (from + to) / 2;
    const radial = new Vector3(Math.cos(a), 0, -Math.sin(a));
    const pivot = radial.clone().multiplyScalar(.63);
    const part = new Group();
    const mesh = new Mesh(slice(from, to, .008, center < 0), materials);
    const decoration = toppings.decorate(from, to, center < 0);
    decoration.position.copy(pivot).negate();
    part.add(decoration);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.copy(pivot).negate();
    part.add(mesh);
    // Fade the entire slice as one solid silhouette, including its toppings.
    // Keep depth writes so the back of a fading slice cannot show through.
    const finishes: Material[] = [];
    function finish(source: Material) {
      const material = source.clone();
      material.transparent = material.premultipliedAlpha = material.forceSinglePass = true;
      material.blending = NoBlending;
      finishes.push(material);
      return material;
    }
    part.traverse(child => {
      if (child instanceof Mesh) {
        child.material = Array.isArray(child.material) ? child.material.map(finish) : finish(child.material);
      }
    });
    cake.add(part);
    pivot.y = center;
    const velocity = radial.multiplyScalar(2.3 + (i % 3) * .5);
    velocity.y = 1.75 + (i * 7 % 5) * .43;
    if (center < 0) velocity.multiplyScalar(.67);
    const fadeEnd = .61 + (i * 7 % 5) * .021 + (center < 0 ? .045 : 0);
    // Leave the two end slices of the upper tier and one lower slice out.
    const served = to === end || (center > 0 && from === start);
    return { part, pivot, velocity, mesh, delay, finishes, fadeEnd, served };
  }));

  function makeWedge(lower: boolean) {
    return new Mesh(slice(0, .68, .01, lower).translate(-.6, 0, .2), materials);
  }
  const bites = createBites({
    cake, camera, sponge, relief, start, end, level, bevel, makeWedge, tiers: [top, base], requestDraw,
    button: stage.querySelector<HTMLButtonElement>('.cake-hit')!,
  });
  const debris = createDebris();
  cake.add(debris.crumbs, debris.confetti);
  const key = new DirectionalLight(0xfff3ea, 2.2);
  key.position.set(-3, 6, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: .1, far: 14 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .008;
  key.shadow.radius = 6;
  const rim = new PointLight(0xffdfd6, 6, 7);
  rim.position.set(1.7, 2, -2.7);
  const fill = new PointLight(0xfff0de, 2.2, 6);
  fill.position.set(-1.6, -.25, 2.2);
  const softbox = new PointLight(0xfff5ec, .85, 8);
  softbox.position.set(-.94, 2.5, -2.72);
  const front = new PointLight(0xfff6ea, 2.4, 6);
  front.position.set(.9, .4, 2.9);
  const ambient = new HemisphereLight(0xfff7f3, 0xffe6dc, 1.14);
  scene.add(key, rim, fill, softbox, front, ambient);

  const ribbon = createRibbon(requestDraw);
  const sparkles = createSparkles();
  scene.add(ribbon.group, sparkles.points);

  // Share the ambient clock. Pause it while scrolling through the explosion.
  let phaseTime = 0;
  let previousIdle = 0;
  function lightGlaze(charge: number, assembly: number, now: number) {
    const idle = charge < 1 || assembly === 1;
    if (idle && previousIdle) phaseTime += Math.min(200, now - previousIdle) / 1000;
    previousIdle = idle ? now : 0;
    // Let the reflection slide over the textured glaze without moving the key
    // light or the cake's shadows. Return to the fixed rig before the burst.
    const arc = phaseTime * 2 * Math.PI / 24 - .68;
    const weight = 1 - MathUtils.smoothstep(charge, 0, .55);
    softbox.position.x = -.94 + weight * (.64 + .71 * Math.sin(arc));
    softbox.position.y = 2.5 + weight * (.25 + .16 * Math.cos(arc));
    softbox.intensity = .85 + weight * .75;
    rim.intensity = 6 - weight * (.45 + .6 * Math.sin(arc));
  }

  const splatters = createSplatters(sponge, makeWedge);
  scene.add(splatters.group);
  let last: Frame | undefined;
  let fullRatio = 1;
  let motionRatio = 1;
  let slowFrames = 0;
  let radius = 1;
  let zoom = 1;
  let amplitude = 0;
  let gutter = 0;

  function draw(frame: Frame, frameMs: number) {
    if (frame.assembly === 1 && last?.assembly !== 1) renderer.shadowMap.needsUpdate = true;
    last = frame;
    const { charge, progress, center, distance, assembly, closingWidth } = frame;
    const now = performance.now();
    const phase = Math.PI * 2 * (4 * charge + 6 * charge ** 2);
    const strength = charge * (.3 + .7 * charge) * (1 - MathUtils.smoothstep(charge, .91, 1));
    cake.rotation.z = Math.PI / 40 - Math.sin(phase * .8) * strength * .029;
    const flying = bites.draw(progress * burstDuration <= layers[0].delay, now);
    lightGlaze(charge, assembly, now);
    const wind = ribbon.draw(phaseTime, charge, progress, assembly);
    cake.visible = progress < 1 || assembly > 0;
    splatters.group.visible = splatters.draw(distance, gutter);
    sparkles.draw(phaseTime, frame.scrollDepth);
    const dx = Math.sin(phase) * amplitude * strength;
    const dy = Math.sin(phase * 1.4) * amplitude * strength * .48;
    const pixels = assembly > 0 ? closingWidth * pixelsPerRadius
      : radius * MathUtils.lerp(1, zoom, MathUtils.smoothstep(charge, 0, 1));
    camera.left = -(innerWidth / 2 + dx) / pixels;
    camera.right = camera.left + innerWidth / pixels;
    camera.top = (center + dy) / pixels;
    camera.bottom = camera.top - innerHeight / pixels;
    camera.updateProjectionMatrix();
    // Model impacts in screen pixels on a plane between the cake and camera.
    splatters.group.position.set(camera.left, camera.top, 7);
    splatters.group.scale.setScalar(1 / pixels);

    if (charge === 0 || !cake.visible || assembly === 1) {
      slowFrames = 0;
      if (renderer.getPixelRatio() !== fullRatio) renderer.setPixelRatio(fullRatio);
    } else if (frameMs > 35) {
      if (++slowFrames === 2 && motionRatio < renderer.getPixelRatio()) renderer.setPixelRatio(motionRatio);
    } else {
      slowFrames = 0;
    }
    // The intact model can reuse its shadow map as the camera moves.
    renderer.shadowMap.autoUpdate = (progress > 0 && progress < .24) || (assembly > 0 && assembly < 1);
    if (assembly > 0) assemble(assembly);
    else if (cake.visible) drawCake(progress);
    renderer.render(scene, camera);
    return flying || wind;
  }

  function assemble(progress: number) {
    top.visible = base.visible = debris.crumbs.visible = debris.confetti.visible = false;
    key.shadow.intensity = MathUtils.smoothstep(progress, .45, 1);
    for (const [i, { part, pivot, velocity, mesh, finishes, served }] of pieces.entries()) {
      part.visible = !served;
      if (served) continue;
      mesh.visible = true;
      // Seat the bottom tier first, then let the upper pieces settle on it.
      const offset = (pivot.y > 0 ? .14 : 0) + (i % 4) * .04;
      const t = MathUtils.smoothstep(progress, offset, offset + .74);
      for (const material of finishes) material.opacity = MathUtils.smoothstep(t, 0, .35);
      const gap = 1 - t;
      part.position.copy(pivot).addScaledVector(velocity, gap * .32);
      part.position.y -= gap * 1.1;
      part.rotation.set(velocity.z * gap * .4, (i % 2 ? 1 : -1) * gap, -velocity.x * gap * .28);
    }
  }

  function drawCake(progress: number) {
    const time = progress * burstDuration;
    if (!top.visible && time <= layers[0].delay) renderer.shadowMap.needsUpdate = true;
    top.visible = time <= layers[0].delay;
    base.visible = time <= layers[1].delay;

    // Contact shadows disappear as the slices move away from one another.
    key.shadow.intensity = 1 - MathUtils.smoothstep(progress, .1, .24);
    for (const [i, { part, pivot, velocity, delay, mesh, finishes, fadeEnd }] of pieces.entries()) {
      const opacity = 1 - MathUtils.smoothstep(progress, fadeEnd - .24, fadeEnd);
      part.visible = opacity > 0;
      if (!part.visible) continue;
      for (const material of finishes) material.opacity = opacity;
      const t = Math.max(0, time - delay);
      mesh.visible = t > 0;
      const coast = (1 - Math.exp(-.5 * t)) * 2;
      part.position.copy(pivot).addScaledVector(velocity, coast);
      part.position.y -= 4.85 * t * t;
      part.rotation.set(-velocity.z * coast * 1.25, (i % 2 ? 2.3 : -1.6) * coast, velocity.x * coast * 1.2);
    }
    debris.draw(time);
    const opacity = 1 - MathUtils.smoothstep(progress, .82, 1);
    debris.crumbs.material.opacity = debris.confetti.material.opacity = opacity;
  }

  function resize(margin = gutter) {
    gutter = margin;
    radius = stage.clientWidth * pixelsPerRadius;
    zoom = Math.min(1, innerHeight * .72 / stage.offsetHeight);
    amplitude = Math.min(9, stage.offsetWidth * .012);
    const area = innerWidth * innerHeight;
    fullRatio = Math.min(1.5, devicePixelRatio, Math.sqrt(1_600_000 / area));
    motionRatio = Math.min(fullRatio, Math.sqrt(420_000 / area));
    renderer.setPixelRatio(fullRatio);
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.shadowMap.needsUpdate = true;
  }
  stage.prepend(canvas);
  canvas.addEventListener('webglcontextlost', () => stage.classList.remove('webgl'));
  canvas.addEventListener('webglcontextrestored', () => {
    resize();
    if (last) draw(last, 0);
    stage.classList.add('webgl');
  });
  return {
    draw, resize,
    dispose() {
      ribbon.dispose();
      sparkles.dispose();
      bites.dispose();
      splatters.dispose();
      stage.classList.remove('webgl');
      canvas.remove();
      for (const { mesh, finishes } of pieces) {
        mesh.geometry.dispose();
        finishes.forEach(material => material.dispose());
      }
      top.geometry.dispose();
      base.geometry.dispose();
      icing.dispose();
      toppings.dispose();
      filling.dispose();
      glaze.dispose();
      relief.dispose();
      sponge.dispose();
      key.shadow.dispose();
      debris.dispose();
      renderer.dispose();
    },
  };
}
