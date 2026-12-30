import {
  ExtrudeGeometry, Group, MathUtils, type Material, NoBlending,
  Mesh, MeshStandardMaterial, OrthographicCamera,
  Scene, Shape, Vector2, Vector3, WebGLRenderer, HemisphereLight, DirectionalLight,
  Float32BufferAttribute, MeshPhysicalMaterial, PCFShadowMap, PointLight,
  RepeatWrapping, SRGBColorSpace, Texture,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { createBites } from './cake-bites';
import { createRibbon } from './ribbon';
import { createSparkles } from './sparkles';
import { createSplatters } from './splatter';
import { createDebris } from './cake-debris';
import { createToppings, thickness } from './toppings';

// In the logo, the cut runs from the front centre to 78% of the radius on the right.
const start = -.68;
const end = 1.5 * Math.PI;
const tilt = Math.PI / 80;
const restingLevel = thickness / 2 + .06;
const level = thickness / 2 + .125; // Tier centres at the start of the explosion.
const burstDuration = 1.38;
const pixelsPerRadius = .433;

// Extrude the logo profile, then smooth the small bevels into the glaze.
function slice(from: number, to: number, bevel: number, lower: boolean, mobile: boolean) {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.lineTo((1 - bevel) * Math.cos(from), (1 - bevel) * Math.sin(from));
  shape.absarc(0, 0, 1 - bevel, from, to, false);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevel, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: mobile ? 3 : 5, curveSegments: Math.ceil((to - from) * (mobile ? 10 : 14)),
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

interface SceneAssets {
  mobile: boolean;
  glaze: HTMLImageElement;
  sponge: HTMLImageElement;
}

export function createCake(stage: HTMLElement, viewportBox: HTMLElement, requestDraw: () => void, assets: SceneAssets) {
  const { mobile } = assets;
  const canvasSize = new Vector2();
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;
  const relief = new Texture(assets.glaze);
  const sponge = new Texture(assets.sponge);
  relief.needsUpdate = sponge.needsUpdate = true;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 40);
  camera.position.z = 12;
  const cake = new Group();
  cake.rotation.set(Math.PI / 10, 0, tilt, 'ZXY');
  scene.add(cake);
  relief.wrapS = relief.wrapT = RepeatWrapping;
  relief.anisotropy = mobile ? 2 : 4;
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
  // Spread the buttercream directly on the lower face, flush with the icing.
  const cream = icing.clone();
  cream.color.setHex(0xffeed6);
  cream.roughness = .86;
  cream.bumpScale = 2;
  const shadedCream = cream.clone();
  const upperMaterials = [glaze, filling, icing];
  const lowerMaterials = [cream, filling, icing];
  const toppings = createToppings(glaze, start, end, mobile);
  const bevel = .017;
  const top = new Mesh(slice(start, end, bevel, false, mobile), upperMaterials);
  const base = new Mesh(slice(start, end, bevel, true, mobile), [shadedCream, filling, icing]);
  top.position.y = restingLevel;
  base.position.y = -restingLevel;
  top.castShadow = top.receiveShadow = base.castShadow = base.receiveShadow = true;
  top.add(toppings.decorate(start, end));
  cake.add(top, base);

  // The shock travels down through the cake. Larger pieces from the bottom
  // layer get a smaller impulse and a different fracture pattern.
  const layers = [
    { center: level, delay: .06, cuts: [start, -.1, .65, 1.22, 1.99, 2.45, 3.13, 3.68, 4.17, end] },
    { center: -level, delay: .21, cuts: [start, .22, 1.18, 2.02, 2.93, 3.98, end] },
  ];
  function makePiece({ center, delay, cuts }: typeof layers[number], i: number) {
    const to = cuts[i + 1];
    const from = cuts[i];
    const a = (from + to) / 2;
    const radial = new Vector3(Math.cos(a), 0, -Math.sin(a));
    const pivot = radial.clone().multiplyScalar(.63);
    const part = new Group();
    const mesh = new Mesh(slice(from, to, .008, center < 0, mobile), center < 0 ? lowerMaterials : upperMaterials);
    if (center > 0) mesh.add(toppings.decorate(from, to));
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
    part.visible = false;
    cake.add(part);
    pivot.y = center;
    const velocity = radial.multiplyScalar(2.3 + (i % 3) * .5);
    velocity.y = 1.75 + (i * 7 % 5) * .43;
    if (center < 0) velocity.multiplyScalar(.67);
    const fadeEnd = .61 + (i * 7 % 5) * .021 + (center < 0 ? .045 : 0);
    // Leave the two end slices of the upper tier and one lower slice out.
    const served = to === end || (center > 0 && from === start);
    return { part, pivot, velocity, mesh, delay, finishes, fadeEnd, served };
  }

  // The hero needs just two intact tiers. Allocate fragments after first paint,
  // or immediately for a deep link that starts inside the blast or finale.
  let pieces: ReturnType<typeof makePiece>[] = [];
  let debris: ReturnType<typeof createDebris> | undefined;
  function prepareBurst() {
    if (pieces.length) return;
    pieces = layers.flatMap(layer => layer.cuts.slice(1).map((_, i) => makePiece(layer, i)));
    debris = createDebris(level);
    debris.crumbs.visible = debris.confetti.visible = false;
    cake.add(debris.crumbs, debris.confetti);
  }

  function makeWedge(lower: boolean) {
    return new Mesh(slice(0, .68, .01, lower, mobile).translate(-.6, 0, .2), lower ? lowerMaterials : upperMaterials);
  }
  const flipButton = stage.querySelector<HTMLButtonElement>('.flip-hit')!;
  const projected = new Vector3();
  function flip() {
    toppings.topper.flip();
    requestDraw();
  }
  flipButton.addEventListener('click', flip);

  // Match a keyboard- and touch-accessible target to the rendered numeral,
  // including when the canvas extends behind the mobile browser controls.
  function placeFlipButton(intact: boolean, pixels: number) {
    if (flipButton.hidden === intact) flipButton.hidden = !intact;
    if (!intact) return;
    projected.setFromMatrixPosition(toppings.topper.six.matrixWorld).project(camera);
    const x = (1 + projected.x) * canvasSize.x / 2;
    const y = (1 - projected.y) * canvasSize.y / 2;
    flipButton.style.width = pixels * .31 + 'px';
    flipButton.style.height = pixels * .42 + 'px';
    flipButton.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }

  const bites = createBites({
    surfaces: [...upperMaterials, shadedCream, ...toppings.surfaces],
    cake, camera, canvasSize, sponge, relief, start, end, bevel, makeWedge, tiers: [top, base], requestDraw, flipButton,
    button: stage.querySelector<HTMLButtonElement>('.cake-hit')!,
  });
  const key = new DirectionalLight(0xfff3ea, 2.2);
  key.position.set(-3, 6, 3);
  key.castShadow = !mobile;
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

  const ribbon = createRibbon(requestDraw, canvasSize);
  const sparkles = createSparkles(canvasSize);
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

  let splatters: ReturnType<typeof createSplatters> | undefined;
  let last: Frame | undefined;
  let fullRatio = 1;
  let motionRatio = 1;
  let slowFrames = 0;
  let radius = 1;
  let zoom = 1;
  let amplitude = 0;
  let gutter = 0;
  let hover = 0;

  function separateTiers(charge: number, frameMs: number) {
    // Hover previews part of the lift. Scrolling takes over continuously and
    // reaches the slice pivots before the first pieces break loose.
    hover = charge === 1 ? 0 : MathUtils.clamp(hover + (bites.hovered ? 1 : -1) * frameMs / 420, 0, 1);
    const preview = .68 * MathUtils.smoothstep(hover, 0, 1);
    const lift = MathUtils.lerp(preview, 1, MathUtils.smoothstep(charge, 0, .82));
    const height = MathUtils.lerp(restingLevel, level, lift);
    if (top.position.y !== height) {
      top.position.y = height;
      base.position.y = -height;
      renderer.shadowMap.needsUpdate = true;
    }
    return hover > 0 && hover < 1;
  }

  function draw(frame: Frame, frameMs: number) {
    if (frame.assembly === 1 && last?.assembly !== 1) renderer.shadowMap.needsUpdate = true;
    last = frame;
    const { charge, progress, center, distance, assembly, closingWidth } = frame;
    const now = performance.now();
    const phase = Math.PI * 2 * (4 * charge + 6 * charge ** 2);
    const strength = charge * (.3 + .7 * charge) * (1 - MathUtils.smoothstep(charge, .91, 1));
    cake.rotation.z = tilt - Math.sin(phase * .8) * strength * .029;
    const lifting = separateTiers(charge, frameMs);
    const fracture = progress * burstDuration / layers[0].delay;
    const flying = bites.draw(fracture <= 1, now);
    const moving = toppings.topper.animate(now, fracture, frameMs, bites.depthAt);
    if (moving) renderer.shadowMap.needsUpdate = true;
    lightGlaze(charge, assembly, now);
    const wind = ribbon.draw(phaseTime, charge, progress, assembly);
    cake.visible = progress < 1 || assembly > 0;
    if (distance >= 0 && !splatters) {
      splatters = createSplatters(sponge, makeWedge, canvasSize);
      scene.add(splatters.group);
    }
    if (splatters) splatters.group.visible = splatters.draw(distance, gutter);
    sparkles.draw(phaseTime, frame.scrollDepth);
    const dx = Math.sin(phase) * amplitude * strength;
    const dy = Math.sin(phase * 1.4) * amplitude * strength * .48;
    const pixels = assembly > 0 ? closingWidth * pixelsPerRadius
      : radius * MathUtils.lerp(1, zoom, MathUtils.smoothstep(charge, 0, 1));
    camera.left = -(canvasSize.x / 2 + dx) / pixels;
    camera.right = camera.left + canvasSize.x / pixels;
    camera.top = (center + dy) / pixels;
    camera.bottom = camera.top - canvasSize.y / pixels;
    camera.updateProjectionMatrix();
    // Model impacts in screen pixels on a plane between the cake and camera.
    splatters?.group.position.set(camera.left, camera.top, 7);
    splatters?.group.scale.setScalar(1 / pixels);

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
    if (assembly > 0 || (charge > 0 && progress < 1)) prepareBurst();
    if (assembly > 0) assemble(assembly);
    else if (cake.visible) drawCake(progress);
    renderer.render(scene, camera);
    placeFlipButton(fracture < 1, pixels);
    return flying || wind || lifting || moving;
  }

  function assemble(progress: number) {
    top.visible = base.visible = false;
    if (debris) debris.crumbs.visible = debris.confetti.visible = false;
    key.shadow.intensity = MathUtils.smoothstep(progress, .45, 1);
    for (const [i, { part, pivot, velocity, finishes, served }] of pieces.entries()) {
      part.visible = !served;
      if (served) continue;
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
    // The top tier blocks ambient light until the gap opens and the slices lift.
    const lift = MathUtils.smoothstep(top.position.y, restingLevel, level);
    const shade = MathUtils.lerp(.32, .68, lift);
    shadedCream.color.copy(cream.color).multiplyScalar(MathUtils.lerp(shade, 1, MathUtils.smoothstep(time, .06, .21)));
    for (const [i, { part, pivot, velocity, delay, finishes, fadeEnd }] of pieces.entries()) {
      const opacity = 1 - MathUtils.smoothstep(progress, fadeEnd - .24, fadeEnd);
      part.visible = time > delay && opacity > 0;
      if (!part.visible) continue;
      for (const material of finishes) material.opacity = opacity;
      const t = time - delay;
      const coast = (1 - Math.exp(-.5 * t)) * 2;
      part.position.copy(pivot).addScaledVector(velocity, coast);
      part.position.y -= 4.85 * t * t;
      part.rotation.set(-velocity.z * coast * 1.25, (i % 2 ? 2.3 : -1.6) * coast, velocity.x * coast * 1.2);
    }
    if (!debris) return;
    debris.draw(time);
    const opacity = 1 - MathUtils.smoothstep(progress, .82, 1);
    debris.crumbs.material.opacity = debris.confetti.material.opacity = opacity;
  }

  function resize(margin = gutter) {
    gutter = margin;
    radius = stage.clientWidth * pixelsPerRadius;
    zoom = Math.min(1, viewportBox.clientHeight * .72 / stage.offsetHeight);
    amplitude = Math.min(9, stage.offsetWidth * .012);
    canvasSize.set(canvas.clientWidth, canvas.clientHeight);
    const area = canvasSize.x * canvasSize.y;
    fullRatio = Math.min(mobile ? 1.35 : 1.5, devicePixelRatio, Math.sqrt((mobile ? 540_000 : 1_600_000) / area));
    motionRatio = Math.min(fullRatio, Math.sqrt((mobile ? 260_000 : 420_000) / area));
    renderer.setPixelRatio(fullRatio);
    renderer.setSize(canvasSize.x, canvasSize.y, false);
    renderer.shadowMap.needsUpdate = true;
  }
  viewportBox.append(canvas);
  canvas.addEventListener('webglcontextlost', () => stage.classList.replace('webgl', 'unavailable'));
  canvas.addEventListener('webglcontextrestored', () => {
    resize();
    if (last) draw(last, 0);
    stage.classList.replace('unavailable', 'webgl');
  });
  return {
    draw, resize, prepareBurst,
    dispose() {
      flipButton.hidden = true;
      flipButton.removeEventListener('click', flip);
      ribbon.dispose();
      sparkles.dispose();
      bites.dispose();
      splatters?.dispose();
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
      cream.dispose();
      shadedCream.dispose();
      glaze.dispose();
      relief.dispose();
      sponge.dispose();
      key.shadow.dispose();
      debris?.dispose();
      renderer.dispose();
    },
  };
}
