import {
  BufferGeometry, CapsuleGeometry, Color, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Shape,
} from 'three';
import type { Material } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const thickness = .52;
const cap = thickness / 2;
const palette = [0xffe445, 0x43d2ff, 0xff627c, 0xfff3dc, 0xff9a22, 0x57f7b0, 0xb885ff];

// A pressed layer of buttercream with a rounded, piped edge. Sample the
// same scallops on the whole cake and the individual exploding slices.
function buttercream(from: number, to: number, mobile: boolean) {
  const ripple = (a: number) => Math.sin(34 * a + .7 * Math.sin(7 * a));
  const shape = new Shape();
  shape.moveTo(0, 0);
  const steps = Math.ceil((to - from) * (mobile ? 54 : 86));
  for (let i = 0; i <= steps; i++) {
    const a = from + (to - from) * i / steps;
    const r = .991 + .018 * ripple(a) + .005 * Math.cos(11 * a);
    shape.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  shape.closePath();
  const surface = new ExtrudeGeometry(shape, {
    depth: .024, bevelThickness: .022, bevelSize: .017, bevelSegments: mobile ? 3 : 5,
  });
  surface.rotateX(-Math.PI / 2).translate(0, cap + .012, 0);
  surface.deleteAttribute('normal');
  surface.deleteAttribute('uv');
  const geo = mergeVertices(surface);
  surface.dispose();
  const pos = geo.getAttribute('position');
  const uv: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const a = Math.atan2(-z, x);
    const dip = .009 * (1 - ripple(a)) + .003 * Math.sin(9 * a);
    pos.setY(i, pos.getY(i) - dip * Math.min(1, Math.hypot(x, z)));
    uv.push(x * .5 + .5, z * .5 + .5);
  }
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

// A continuous curved lip with narrow, rounded drips at irregular intervals.
// Evaluate in cake coordinates so the outlines match across slice boundaries.
function dripEdge(from: number, to: number, mobile: boolean) {
  const count = Math.ceil((mobile ? 78 : 130) * (to - from));
  const vertices: number[] = [], indices: number[] = [], uv: number[] = [];
  for (let i = 0; i <= count; i++) {
    const a = from + (to - from) * i / count;
    const wave = 22 * a + .6 * Math.sin(a * 9);
    const depth = .065 + .18 * (.5 + .5 * Math.sin(13 * a));
    const low = cap - .079 - depth * ((1 + Math.cos(wave)) / 2) ** 5 - .018 * Math.sin(11 * a);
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
  const fillings: BufferGeometry[] = [];

  // Reuse the same sprinkles when an intact tier splits into separate slices.
  function scatter() {
    const count = Math.ceil((end - start) * 130 * (mobile ? .72 : 1));
    const rod = new Object3D();
    return Array.from({ length: count }, () => {
      const a = start + random() * (end - start);
      const size = .77 + .55 * random();
      const side = random() < .26;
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
  const upper = scatter();

  function decorate(from: number, to: number) {
    const group = new Group();
    const edge = new Mesh(dripEdge(from, to, mobile), syrup);
    edge.castShadow = edge.receiveShadow = true;
    const rods = upper.filter(rod => rod.angle >= from && rod.angle < to);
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
    fill(from: number, to: number, cream: Material) {
      const geometry = buttercream(from, to, mobile);
      fillings.push(geometry);
      const layer = new Mesh(geometry, cream);
      layer.castShadow = layer.receiveShadow = true;
      return layer;
    },
    dispose() {
      for (const geometry of fillings) geometry.dispose();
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
