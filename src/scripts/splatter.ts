import {
  BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh,
  MathUtils, Mesh, MeshStandardMaterial, NoBlending, Object3D, SphereGeometry,
  type Texture, type Vector2,
} from 'three';

const { smoothstep, randFloat } = MathUtils;

// A soft, domed centre with irregular fingers and a rounded outer lip.
// The cut sponge uses the same texture coordinates as one tier of the cake.
function puddle(fingers: number, lower: boolean) {
  const arms = Array.from({ length: fingers }, (_, i) => ({
    angle: (i + Math.random() * .5) * 2 * Math.PI / fingers,
    length: randFloat(.22, 1.15), width: randFloat(50, 170),
  }));
  const vertices: number[] = [0, 0, .24], uv = [.5, lower ? .25 : .75], faces: number[] = [];
  const count = 128;
  const rings = [[.38, .2], [.76, .12], [.96, .08], [1, .045], [.98, 0]];
  for (const [j, [radius, z]] of rings.entries()) {
    for (let i = 0; i < count; i++) {
      const a = i * 2 * Math.PI / count;
      let r = 1 + .09 * Math.sin(5 * a) + .06 * Math.cos(9 * a);
      for (const arm of arms) {
        r += arm.length * Math.exp((Math.cos(a - arm.angle) - 1) * arm.width);
      }
      const x = Math.cos(a) * r * radius, y = Math.sin(a) * r * radius;
      vertices.push(x, y, z + .016 * Math.sin(13 * a) * radius);
      uv.push(.5 + x * .34, (lower ? .25 : .75) + y * .21);
      const b = 1 + j * count + i, c = 1 + j * count + (i + 1) % count;
      if (j === 0) faces.push(0, b, c);
      else faces.push(b - count, b, c, b - count, c, c - count);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

function impact(sponge: Texture, lower: boolean, wedge: Mesh) {
  const group = new Group();
  const cream = new Mesh(puddle(11, lower), new MeshStandardMaterial({ color: 0xffe6c6, roughness: .36 }));
  const glaze = new Mesh(puddle(7, lower), new MeshStandardMaterial({ color: 0xe82039, roughness: .24 }));
  const crumb = new Mesh(puddle(0, lower), new MeshStandardMaterial({ map: sponge }));
  glaze.scale.setScalar(.78);
  glaze.position.z = .12;
  crumb.scale.setScalar(.62);
  crumb.position.z = .21;
  const drops = new InstancedMesh(new SphereGeometry(1, 8, 6), new MeshStandardMaterial({ roughness: .32 }), 38);
  drops.frustumCulled = false;
  const palette = [0xffe6c6, 0xf62641, 0xffd351, 0x38d6ab, 0x71bcff, 0xc07dff];
  const paths = Array.from({ length: drops.count }, (_, i) => {
    const a = Math.random() * 2 * Math.PI;
    const r = randFloat(.8, 2.8);
    drops.setColorAt(i, new Color(palette[i % 3 ? i % 2 : Math.floor(Math.random() * palette.length)]));
    return { x: r * Math.cos(a), y: r * Math.sin(a), size: randFloat(.026, .118), fall: randFloat(.3, 3.6) };
  });
  const point = new Object3D();
  const parts = [cream, glaze, crumb, drops];
  const frosting = new Group();
  frosting.add(cream, glaze, crumb);
  group.add(frosting, drops, wedge);
  for (const { material } of parts) {
    material.transparent = material.premultipliedAlpha = true;
    material.blending = NoBlending;
  }

  function draw(t: number, x: number, y: number, size: number, angle: number, left: boolean) {
    group.visible = t > 0 && t < 1;
    if (!group.visible) return;
    const flight = 1 - smoothstep(t, 0, .19);
    const spread = 1 - (1 - smoothstep(t, .17, .32)) ** 2;
    const slide = smoothstep(t, .28, 1);
    const opacity = 1 - smoothstep(t, .65, 1);
    const direction = left ? 1 : -1;
    group.position.set(x + direction * size * 1.4 * flight,
      -y + size * (Math.sin(flight * Math.PI) - .55 * slide), 0);
    group.scale.setScalar(size);
    wedge.visible = spread < .65;
    wedge.rotation.set(flight * 2.6, flight * 3, angle + flight * 2);
    wedge.scale.setScalar((1 - flight) * (1 - spread) * 1.6);
    wedge.position.z = -flight * 4;
    for (const { material } of parts) material.opacity = opacity;
    frosting.visible = spread > 0;
    frosting.rotation.z = angle;
    frosting.scale.set(spread, spread + slide * .22, (2 - spread) * spread);
    drops.visible = spread > 0;
    if (!drops.visible) return;
    for (const [i, p] of paths.entries()) {
      const r = p.size * spread;
      const drip = i % 4 === 0 ? slide * p.fall * .25 : 0;
      point.position.set(p.x * spread, p.y * spread - slide * p.fall + drip, .18);
      point.scale.set(r, r + drip, r * .7);
      point.updateMatrix();
      drops.setMatrixAt(i, point.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  }
  return {
    group, draw,
    dispose() {
      wedge.geometry.dispose();
      drops.dispose();
      for (const part of parts) {
        part.geometry.dispose();
        part.material.dispose();
      }
    },
  };
}

export function createSplatters(sponge: Texture, makeWedge: (lower: boolean) => Mesh, canvasSize: Vector2) {
  const group = new Group();
  const pool = [true, false, true].map(lower => impact(sponge, lower, makeWedge(lower)));
  group.add(...pool.map(p => p.group));
  // Store the layout of each throw for the lifetime of the scene. The same
  // scroll position always produces the same frame, even on reverse scroll.
  function layout(start: number) {
    const left = Math.random() < .5, high = Math.random() < .5;
    const count = (start === 0 ? 2 : 1) + (Math.random() < .3 ? 1 : 0);
    return {
      start,
      hits: pool.slice(0, count).map((_, i) => ({
        left: i === 1 ? !left : left,
        top: (high === (i === 0) ? .28 : .66) + randFloat(-.08, .08),
        inset: randFloat(.4, .52), angle: randFloat(-1.3, 1.3),
        size: i === 0 ? randFloat(.78, 1.12) : randFloat(.33, .64),
        delay: i * randFloat(.06, .12),
      })),
    };
  }
  const throws = [layout(0)];
  function draw(distance: number, gutter: number) {
    if (distance < 0) return false;
    while (throws.at(-1)!.start <= distance) {
      throws.push(layout(throws.at(-1)!.start + randFloat(2.6, 3.8)));
    }
    const burst = throws.findLast(item => item.start <= distance)!;
    const age = distance - burst.start;
    // Keep the frosting inside the actual page margins on wide layouts.
    const size = Math.min(54, canvasSize.x * .028, Math.max(12, gutter * .245));
    for (const [i, piece] of pool.entries()) {
      const hit = burst.hits[i];
      if (!hit) { piece.group.visible = false; continue; }
      const x = gutter * hit.inset;
      piece.draw(age - hit.delay, hit.left ? x : canvasSize.x - x, hit.top * canvasSize.y, size * hit.size, hit.angle, hit.left);
    }
    return pool.some(piece => piece.group.visible);
  }
  return { group, draw, dispose: () => pool.forEach(p => p.dispose()) };
}
