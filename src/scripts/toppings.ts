import {
  BufferGeometry, CapsuleGeometry, Color, DoubleSide, Float32BufferAttribute,
  Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D,
} from 'three';
import type { Material } from 'three';

export const thickness = .52;
const cap = thickness / 2;
const palette = [0xffe445, 0x43d2ff, 0xff627c, 0xfff3dc, 0xff9a22, 0x57f7b0, 0xb885ff];

// A continuous curved lip with narrow, rounded drips at irregular intervals.
// Evaluate in cake coordinates so the outlines match across slice boundaries.
function dripEdge(from: number, to: number, lower: boolean, mobile: boolean) {
  const count = Math.ceil((mobile ? 78 : 130) * (to - from));
  const vertices: number[] = [], indices: number[] = [], uv: number[] = [];
  for (let i = 0; i <= count; i++) {
    const a = from + (to - from) * i / count;
    const phase = a + (lower ? .124 : 0);
    const wave = 22 * phase + .6 * Math.sin(phase * 9);
    const depth = .065 + .18 * (.5 + .5 * Math.sin(13 * phase));
    const low = cap - .079 - depth * ((1 + Math.cos(wave)) / 2) ** 5 - .018 * Math.sin(11 * phase);
    const profile = [
      [.964, cap - .002], [.988, cap - .002], [1.006, cap - .011], [1.014, cap - .032],
      [1.015, low + .025], [1.019, low + .012], [1.015, low + .003],
      [1.006, low], [.995, low + .004],
    ];
    for (const [j, [r,y]] of profile.entries()) {
      vertices.push(Math.cos(a) * r, y, -Math.sin(a) * r);
      uv.push(a / Math.PI, y * .5 + .5);
      if (i && j) {
        const b = i * profile.length + j;
        const prev = b - profile.length;
        indices.push(prev - 1, prev, b, prev - 1, b, b - 1);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createToppings(glaze: Material, start: number, end: number, mobile: boolean) {
  let seed = 60;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sugar = new CapsuleGeometry(.007, .023, 1, mobile ? 4 : 5);
  const candy = new MeshStandardMaterial({ roughness: .48 });
  const syrup = glaze.clone();
  syrup.side = DoubleSide;
  const parts: { edge: Mesh; sprinkles: InstancedMesh }[] = [];

  // Reuse the same sprinkles when an intact tier splits into separate slices.
  function scatter(lower: boolean) {
    const count = Math.ceil((end - start) * (lower ? 78 : 130) * (mobile ? .72 : 1));
    const rod = new Object3D();
    return Array.from({ length: count }, () => {
      const a = start + random() * (end - start);
      const size = .77 + .55 * random();
      const side = random() < (lower ? .65 : .26);
      const r = side ? 1.005 : .96 - random() ** 2 * .18;
      const y = side ? -cap + .043 + .26 * random() ** 2 : cap + size * .007 + random() * .009;
      rod.position.set(Math.cos(a) * r, y, -Math.sin(a) * r);
      if (side) rod.rotation.set(random() * Math.PI, a, 0, 'YXZ');
      else rod.rotation.set(Math.PI / 2, random() * Math.PI, 0, 'YXZ');
      rod.scale.setScalar(size);
      rod.updateMatrix();
      const color = new Color(palette[Math.floor(random() * palette.length)]);
      return { angle: a, matrix: rod.matrix.clone(), color };
    });
  }
  const upper = scatter(false);
  const bottom = scatter(true);

  function decorate(from: number, to: number, lower: boolean) {
    const group = new Group();
    const edge = new Mesh(dripEdge(from, to, lower, mobile), syrup);
    edge.castShadow = edge.receiveShadow = true;
    const rods = (lower ? bottom : upper).filter(rod => rod.angle >= from && rod.angle < to);
    const sprinkles = new InstancedMesh(sugar, candy, rods.length);
    sprinkles.castShadow = sprinkles.receiveShadow = true;
    rods.forEach(({ matrix, color }, i) => {
      sprinkles.setMatrixAt(i, matrix);
      sprinkles.setColorAt(i, color);
    });
    group.add(edge, sprinkles);
    parts.push({ edge, sprinkles });
    return group;
  }

  return {
    decorate,
    dispose() {
      for (const { edge, sprinkles } of parts) {
        edge.geometry.dispose();
        sprinkles.dispose();
      }
      sugar.dispose();
      candy.dispose();
      syrup.dispose();
    },
  };
}
