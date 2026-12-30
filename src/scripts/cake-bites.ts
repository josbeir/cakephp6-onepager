import {
  BackSide, Color, Group, IcosahedronGeometry, InstancedMesh, MathUtils,
  Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, Object3D,
  Raycaster, SphereGeometry, Vector2, Vector3, Vector4,
  type Material, type OrthographicCamera, type Texture,
} from 'three';
import { thickness } from './toppings';

const limit = 4;
const scoopsPerBite = 3;
const palette = [0xffedcd, 0xf62842, 0xffc333, 0x28cba8, 0x47c7ff, 0xb877fb];
const { randFloat, smoothstep } = MathUtils;

interface Options {
  cake: Group;
  tiers: Mesh[];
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
  const holes = Array.from({ length: limit * scoopsPerBite }, () => new Vector4(0, 0, 0, 0));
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
      shader.fragmentShader = `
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
            if (abs(abs(p.y) - tierLevel) > ${thickness / 2} || length(p.xz) > 1.0 ||
                max(left, right) < -${bevel}) discard;
          ` : ''}
          for (int i = 0; i < biteCount; ++i) {
            if (p.y * bites[i].y < 0.0) continue;
            vec3 d = p - bites[i].xyz;
            float radius = bites[i].w * ${wall ? '0.985' : '1.0'};
            if (dot(d, d) < radius * radius) discard;
          }
        }
      `);
    };
  }
  cake.traverse(obj => {
    if (obj instanceof Mesh) {
      const materials: Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) carve(material);
    }
  });

  const inside = new MeshStandardMaterial({
    map: sponge, bumpMap: relief, bumpScale: 3, roughness: 1, side: BackSide, color: 0xc3a198,
  });
  carve(inside, true);
  const scoops = holes.map(() => {
    const mesh = new Mesh(new SphereGeometry(1, 32, 24), inside);
    mesh.visible = false;
    return mesh;
  });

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
  let next = 0;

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

  function bite(event: MouseEvent) {
    const normal = new Vector3(0, 1, 0);
    if (event.detail === 0) {
      // Keyboard activation targets the top face, away from the missing wedge.
      const index = next / scoopsPerBite;
      origin.set((index % 2 ? 1 : -1) * .32, tiers[0].position.y + thickness / 2, index < 2 ? -.16 : -.51);
    } else {
      const hit = pick(event);
      if (!hit?.face) return;
      origin.copy(cake.worldToLocal(hit.point));
      normal.copy(hit.face.normal);
    }
    const across = new Vector3().crossVectors(normal, new Vector3(.1, 1, .6)).normalize();
    const along = new Vector3().crossVectors(normal, across);
    const lower = origin.y < 0;
    for (let i = 0; i < scoopsPerBite; i++) {
      const centre = origin.clone().addScaledVector(normal, .022);
      if (i) {
        centre.addScaledVector(across, (i === 1 ? 1 : -1) * randFloat(.093, .122));
        centre.addScaledVector(along, randFloat(-.045, .045));
      }
      scoopAt(centre, i ? randFloat(.063, .09) : randFloat(.111, .133), lower);
    }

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

  function scoopAt(centre: Vector3, radius: number, lower: boolean) {
    const scoop = scoops[next];
    const tier = tiers[lower ? 1 : 0];
    tier.add(scoop);
    scoop.position.copy(centre);
    scoop.position.y -= tier.position.y;
    holes[next].set(centre.x, centre.y, centre.z, radius);
    scoop.scale.setScalar(radius);
    scoop.visible = true;
    count.value = Math.min(holes.length, count.value + 1);
    next = (next + 1) % holes.length;
    // Continue the coloured bands at their original height into the dent.
    const { position, uv } = scoop.geometry.attributes;
    const v = (lower ? .25 : .75) + scoop.position.y / (2 * thickness);
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, .5 + radius * (position.getX(i) + .55 * position.getZ(i)), v + radius * position.getY(i) / (2 * thickness));
    }
    uv.needsUpdate = true;
  }
  button.addEventListener('pointermove', hover);
  button.addEventListener('pointerleave', hover);
  options.flipButton.addEventListener('pointerenter', hover);
  options.flipButton.addEventListener('pointerleave', hover);
  button.addEventListener('click', bite);

  function draw(intact: boolean, now: number) {
    if (button.hidden === intact) button.hidden = !intact;
    if (!intact) hovered = false;
    if (!intact && count.value) {
      crumbs.visible = false;
      for (const chunk of chunks) chunk.visible = false;
      count.value = next = 0;
      hitTime = -Infinity;
      for (const scoop of scoops) scoop.visible = false;
    }
    if (!count.value) return false;
    // The dent meshes move with their tiers. The shader cuts in cake coordinates.
    level.value = tiers[0].position.y;
    for (let i = 0; i < count.value; i++) {
      holes[i].y = scoops[i].position.y + scoops[i].parent!.position.y;
    }
    cake.updateWorldMatrix(true, false);
    viewToCake.copy(cake.matrixWorld).invert().multiply(camera.matrixWorld);
    const t = Math.max(0, (now - hitTime) / 1000);
    crumbs.visible = t < .92;
    for (const [i, chunk] of chunks.entries()) {
      chunk.visible = crumbs.visible;
      const direction = i ? -1 : 1;
      chunk.position.copy(origin);
      chunk.position.x += direction * (i ? 1.14 : .83) * t;
      chunk.position.y += t * ((i ? 2.45 : 1.87) - 4.6 * t);
      chunk.position.z += 1.9 * t;
      chunk.rotation.set(4 * t, direction * (1.2 + t * 5), direction * t * 8);
      chunk.scale.setScalar((i ? .21 : .145) * (1 - smoothstep(t, .5, .92)));
    }
    if (crumbs.visible) {
      for (const [i, velocity] of particles.entries()) {
        point.position.copy(origin).addScaledVector(velocity, t);
        point.position.y -= 4.5 * t * t;
        point.rotation.set(i + 8 * t, i * 4 - t * 10, t * 15);
        const size = (i < 3 ? .058 : .008 + i % 5 * .005) * (1 - smoothstep(t, .44, .92));
        point.scale.set(size, size * .72, size * .86);
        point.updateMatrix();
        crumbs.setMatrixAt(i, point.matrix);
      }
      crumbs.instanceMatrix.needsUpdate = true;
    }
    return crumbs.visible;
  }

  return {
    draw,
    get hovered() { return hovered; },
    dispose() {
      button.hidden = true;
      button.removeEventListener('pointermove', hover);
      button.removeEventListener('pointerleave', hover);
      options.flipButton.removeEventListener('pointerenter', hover);
      options.flipButton.removeEventListener('pointerleave', hover);
      button.removeEventListener('click', bite);
      for (const scoop of scoops) scoop.geometry.dispose();
      for (const chunk of chunks) chunk.geometry.dispose();
      inside.dispose();
      crumbs.dispose();
      crumbs.material.dispose();
      crumbs.geometry.dispose();
    },
  };
}
