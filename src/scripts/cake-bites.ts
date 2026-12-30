import {
  BackSide, Color, Group, IcosahedronGeometry, InstancedMesh, MathUtils,
  Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, Object3D,
  Raycaster, SphereGeometry, Vector2, Vector3, Vector4,
  type Material, type OrthographicCamera, type Texture,
} from 'three';
import { thickness } from './toppings';

const limit = 24;
const scoopsPerBite = 3;
const previewDelay = 130;
const fullPress = 1200;
const palette = [0xffedcd, 0xf62842, 0xffc333, 0x28cba8, 0x47c7ff, 0xb877fb];
const { randFloat, smoothstep } = MathUtils;

interface Options {
  cake: Group;
  tiers: Mesh[];
  surfaces: Material[];
  camera: OrthographicCamera;
  canvasSize: Vector2;
  sponge: Texture;
  relief: Texture;
  makeWedge: (lower: boolean) => Mesh;
  bevel: number;
  start: number;
  end: number;
  button: HTMLButtonElement;
  flipButton: HTMLButtonElement;
  requestDraw: () => void;
}

export function createBites(options: Options) {
  const { cake, tiers, camera, sponge, relief, start, end, bevel, button, requestDraw } = options;
  const level = { value: tiers[0].position.y };
  let hovered = false;
  const viewToCake = new Matrix4();
  const holes = Array.from({ length: (limit + 1) * scoopsPerBite }, () => new Vector4(0, 0, 0, 0));
  const count = { value: 0 };

  // Subtract the same volumes from the sponge, icing and instanced sprinkles.
  // The inward-facing walls are only visible inside the original cake profile.
  function carve(material: Material, wall = false) {
    material.customProgramCacheKey = () => wall ? 'bite-wall' : 'bite-surface';
    material.onBeforeCompile = shader => {
      shader.uniforms.bites = { value: holes };
      shader.uniforms.biteCount = count;
      shader.uniforms.viewToCake = { value: viewToCake };
      shader.uniforms.tierLevel = level;
      if (wall) {
        // Map each instanced wall back to the coloured bands of its own tier.
        shader.vertexShader = `
          uniform float tierLevel;
          varying float tierSide;
        ` + shader.vertexShader.replace('#include <uv_vertex>', `
          #include <uv_vertex>
          vec3 centre = instanceMatrix[3].xyz;
          vec3 local = mat3(instanceMatrix) * position;
          tierSide = sign(centre.y);
          vMapUv = vec2(.5 + local.x + .55 * local.z,
            .5 + tierSide * .25 + (centre.y + local.y - tierSide * tierLevel) / ${2 * thickness});
        `);
      }
      shader.fragmentShader = `
        ${wall ? 'varying float tierSide;' : ''}
        uniform vec4 bites[${holes.length}];
        uniform int biteCount;
        uniform mat4 viewToCake;
        uniform float tierLevel;
      ` + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        if (biteCount > 0) {
          vec3 p = (viewToCake * vec4(-vViewPosition, 1.0)).xyz;
          ${wall ? `
            // The extrusion bevel extends the two cut faces beyond their radii.
            float right = dot(p.xz, vec2(${-Math.sin(start)}, ${-Math.cos(start)}));
            float left = dot(p.xz, vec2(${Math.sin(end)}, ${Math.cos(end)}));
            if (p.y * tierSide < 0.0 || abs(abs(p.y) - tierLevel) > ${thickness / 2} || length(p.xz) > 1.0 ||
                max(left, right) < -${bevel}) discard;
          ` : ''}
          for (int i = 0; i < biteCount; i += ${scoopsPerBite}) {
            // The side scoops fit within twice the main scoop's radius.
            vec4 mainScoop = bites[i];
            if (p.y * mainScoop.y < 0.0) continue;
            vec3 delta = p - mainScoop.xyz;
            if (dot(delta, delta) > 4.0 * mainScoop.w * mainScoop.w) continue;
            for (int j = 0; j < ${scoopsPerBite}; ++j) {
              vec3 d = p - bites[i + j].xyz;
              float radius = bites[i + j].w * ${wall ? '0.985' : '1.0'};
              if (dot(d, d) < radius * radius) discard;
            }
          }
        }
      `);
    };
  }
  for (const material of options.surfaces) carve(material);

  const inside = new MeshStandardMaterial({
    map: sponge, bumpMap: relief, bumpScale: 3, roughness: 1, side: BackSide, color: 0xc3a198,
  });
  carve(inside, true);
  const walls = new InstancedMesh(new SphereGeometry(1, 32, 24), inside, holes.length);
  walls.frustumCulled = walls.visible = false;
  cake.add(walls);

  const crumbs = new InstancedMesh(new IcosahedronGeometry(1), new MeshLambertMaterial(), 40);
  crumbs.frustumCulled = false;
  crumbs.visible = false;
  cake.add(crumbs);
  const chunks = [options.makeWedge(false), options.makeWedge(true)];
  for (const chunk of chunks) {
    chunk.visible = false;
    cake.add(chunk);
  }
  const point = new Object3D();
  const particles = Array.from({ length: crumbs.count }, () => new Vector3());
  const ray = new Raycaster();
  const pointer = new Vector2();
  const origin = new Vector3();
  let hitTime = -Infinity;
  let impactScale = 1;
  let keyboardIndex = 0;
  let dirty = false;
  type Bite = ReturnType<typeof makeBite>;
  const bites: Bite[] = [];
  let press: { id: number; x: number; y: number; start: number; bite: Bite } | undefined;

  function pick(event: MouseEvent) {
    pointer.set(event.clientX / options.canvasSize.x * 2 - 1, 1 - event.clientY / options.canvasSize.y * 2);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(tiers, false)[0];
  }

  function hover(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    const hit = event.type !== 'pointerleave' && (event.target === options.flipButton || !!pick(event));
    button.style.cursor = hit ? 'pointer' : 'default';
    if (hovered === hit) return;
    hovered = hit;
    requestDraw();
  }

  // Store the cut relative to the tier so lifting the cake never detaches a dent.
  function makeBite(tier: Mesh, centre: Vector3, normal: Vector3) {
    const across = new Vector3().crossVectors(normal, new Vector3(.1, 1, .6)).normalize();
    const along = new Vector3().crossVectors(normal, across);
    const scoops = Array.from({ length: scoopsPerBite }, (_, i) => {
      const offset = normal.clone().multiplyScalar(.022);
      if (i) {
        offset.addScaledVector(across, (i === 1 ? 1 : -1) * randFloat(.093, .122));
        offset.addScaledVector(along, randFloat(-.045, .045));
      }
      return { offset, radius: i ? randFloat(.063, .09) : randFloat(.111, .133) };
    });
    return { tier, centre, normal, scoops, size: 0 };
  }

  function commit(bite: Bite) {
    bites.push(bite);
    if (bites.length > limit) bites.shift();
    dirty = true;
    const { centre, tier, normal } = bite;
    origin.copy(centre).add(tier.position);
    impactScale = Math.sqrt(bite.size);
    for (const [i, velocity] of particles.entries()) {
      velocity.set(randFloat(-1.5, 1.5), randFloat(.6, 2.2), randFloat(.6, 1.9));
      velocity.addScaledVector(normal, .9);
      crumbs.setColorAt(i, new Color(i % 3 ? palette[i % 2] : palette[MathUtils.randInt(2, palette.length - 1)]));
    }
    crumbs.instanceColor!.needsUpdate = true;
    hitTime = performance.now();
    button.dispatchEvent(new Event('cake-bite'));
    requestDraw();
  }

  function pressSize(start: number, now: number) {
    return 1 + 1.15 * smoothstep(now - start, previewDelay, fullPress);
  }

  function begin(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || press) return;
    const hit = pick(event);
    if (!hit?.face) return;
    const tier = hit.object;
    if (!(tier instanceof Mesh)) return;
    const bite = makeBite(tier, tier.worldToLocal(hit.point), hit.face.normal);
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, start: performance.now(), bite };
    button.setPointerCapture(event.pointerId);
    requestDraw();
  }

  function cancel() {
    if (!press) return;
    press = undefined;
    dirty = true;
    requestDraw();
  }

  function move(event: PointerEvent) {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) cancel();
    hover(event);
  }

  function release(event: PointerEvent) {
    if (!press || press.id !== event.pointerId) return;
    const { bite, start } = press;
    press = undefined;
    bite.size = pressSize(start, performance.now());
    commit(bite);
  }

  function activate(event: MouseEvent) {
    // Pointer releases are handled above, including long taps with no synthetic click.
    if (event.detail !== 0) return;
    const index = keyboardIndex++ % 4;
    const centre = new Vector3((index % 2 ? 1 : -1) * .32, thickness / 2, index < 2 ? -.16 : -.51);
    const bite = makeBite(tiers[0], centre, new Vector3(0, 1, 0));
    bite.size = 1;
    commit(bite);
  }

  // One spare slot previews the press without evicting an old bite on cancellation.
  const matrix = new Matrix4();
  const centre = new Vector3();
  function updateWalls() {
    let index = 0;
    function write(bite: Bite) {
      for (const { offset, radius } of bite.scoops) {
        centre.copy(bite.centre).addScaledVector(offset, bite.size);
        centre.y = MathUtils.clamp(centre.y, -thickness / 2 - .05, thickness / 2 + .05);
        centre.add(bite.tier.position);
        const r = radius * bite.size;
        holes[index].set(centre.x, centre.y, centre.z, r);
        walls.setMatrixAt(index++, matrix.makeScale(r, r, r).setPosition(centre));
      }
    }
    for (const bite of bites) write(bite);
    if (press?.bite.size) write(press.bite);
    count.value = walls.count = index;
    walls.visible = index > 0;
    walls.instanceMatrix.needsUpdate = true;
    dirty = false;
  }

  // Follow the connected cut from the icing down. A hollow underneath
  // unbroken icing still supports the decoration above it.
  function depthAt(x: number, z: number) {
    const surface = level.value + thickness / 2;
    let y = surface;
    let previous;
    do {
      previous = y;
      for (let i = 0; i < count.value; i++) {
        const hole = holes[i];
        if (hole.y < 0) continue;
        const span = hole.w ** 2 - (hole.x - x) ** 2 - (hole.z - z) ** 2;
        if (span > (hole.y - y) ** 2) y = Math.min(y, hole.y - Math.sqrt(span));
      }
    } while (previous > y);
    return Math.min(thickness, surface - y);
  }

  const events = new AbortController();
  const { signal } = events;
  button.addEventListener('pointerdown', begin, { signal });
  button.addEventListener('pointermove', move, { signal });
  button.addEventListener('pointerup', release, { signal });
  button.addEventListener('pointercancel', cancel, { signal });
  button.addEventListener('lostpointercapture', cancel, { signal });
  button.addEventListener('pointerleave', hover, { signal });
  button.addEventListener('click', activate, { signal });
  button.addEventListener('contextmenu', event => { if (press) event.preventDefault(); }, { signal });
  options.flipButton.addEventListener('pointerenter', hover, { signal });
  options.flipButton.addEventListener('pointerleave', hover, { signal });
  window.addEventListener('blur', cancel, { signal });
  window.addEventListener('scroll', cancel, { signal, passive: true });

  function draw(intact: boolean, now: number) {
    if (button.hidden === intact) button.hidden = !intact;
    if (!intact) {
      hovered = false;
      press = undefined;
      if (bites.length || count.value) {
        bites.length = keyboardIndex = 0;
        crumbs.visible = false;
        for (const chunk of chunks) chunk.visible = false;
        hitTime = -Infinity;
        dirty = true;
      }
    }
    if (press && now - press.start >= previewDelay) {
      const size = pressSize(press.start, now);
      if (size !== press.bite.size) dirty = true;
      press.bite.size = size;
    }
    const growing = !!press && now - press.start < fullPress;
    if (dirty || (count.value && level.value !== tiers[0].position.y)) updateWalls();
    if (!count.value) return growing;
    level.value = tiers[0].position.y;
    cake.updateWorldMatrix(true, false);
    viewToCake.copy(cake.matrixWorld).invert().multiply(camera.matrixWorld);
    const t = Math.max(0, (now - hitTime) / 1000);
    crumbs.visible = t < .92;
    for (const [i, chunk] of chunks.entries()) {
      chunk.visible = crumbs.visible;
      if (!crumbs.visible) continue;
      const direction = i ? -1 : 1;
      chunk.position.copy(origin);
      chunk.position.x += direction * (i ? 1.14 : .83) * t;
      chunk.position.y += t * ((i ? 2.45 : 1.87) - 4.6 * t);
      chunk.position.z += 1.9 * t;
      chunk.rotation.set(4 * t, direction * (1.2 + t * 5), direction * t * 8);
      chunk.scale.setScalar(impactScale * (i ? .21 : .145) * (1 - smoothstep(t, .5, .92)));
    }
    if (crumbs.visible) {
      for (const [i, velocity] of particles.entries()) {
        point.position.copy(origin).addScaledVector(velocity, t);
        point.position.y -= 4.5 * t * t;
        point.rotation.set(i + 8 * t, i * 4 - t * 10, t * 15);
        const size = (i < 3 ? .058 : .008 + i % 5 * .005) * (1 - smoothstep(t, .44, .92));
        point.scale.set(size, size * .72, size * .86).multiplyScalar(impactScale);
        point.updateMatrix();
        crumbs.setMatrixAt(i, point.matrix);
      }
      crumbs.instanceMatrix.needsUpdate = true;
    }
    return crumbs.visible || growing;
  }

  return {
    draw,
    depthAt,
    get hovered() { return hovered; },
    dispose() {
      button.hidden = true;
      events.abort();
      walls.dispose();
      walls.geometry.dispose();
      for (const chunk of chunks) chunk.geometry.dispose();
      inside.dispose();
      crumbs.dispose();
      crumbs.material.dispose();
      crumbs.geometry.dispose();
    },
  };
}
