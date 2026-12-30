import {
  ExtrudeGeometry, type Group, MathUtils, Mesh, MeshStandardMaterial, Path, Shape, SphereGeometry, type Texture,
} from 'three';
import { support } from './cake-support';

function numeral(value: 6 | 0, mobile: boolean) {
  const shape = new Shape();
  const hole = new Path();
  if (value === 6) {
    shape.moveTo(.13, .324);
    shape.bezierCurveTo(.115, .447, -.147, .481, -.147, .186);
    shape.bezierCurveTo(-.147, .049, -.088, 0, .003, 0);
    shape.bezierCurveTo(.089, 0, .145, .055, .145, .135);
    shape.bezierCurveTo(.145, .253, .009, .302, -.073, .223);
    shape.bezierCurveTo(-.067, .363, .034, .382, .058, .324);
    shape.lineTo(.13, .324);
    hole.absellipse(.002, .135, .076, .071, 0, Math.PI * 2, false, 0);
  } else {
    shape.absellipse(0, .204, .143, .204, 0, Math.PI * 2, false, 0);
    hole.absellipse(0, .204, .074, .139, 0, Math.PI * 2, false, 0);
  }
  shape.holes.push(hole);
  return new ExtrudeGeometry(shape, {
    depth: .055, bevelSize: .009, bevelThickness: .009,
    bevelSegments: mobile ? 2 : 4, curveSegments: mobile ? 10 : 18,
  }).translate(0, 0, -.0275);
}

// Twist a fluted piping tip as it rises, tapering to a curled peak.
function rosette(mobile: boolean) {
  const geo = new SphereGeometry(1, mobile ? 32 : 48, mobile ? 12 : 20);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 1) / 2;
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const r = Math.sin(Math.PI * t) ** .45 * (1.35 - t) * (1 + .21 * Math.cos(8 * a));
    const twist = a + t * 1.65;
    pos.setXYZ(i, r * Math.cos(twist) + .36 * t ** 5, 1.55 * t - .27, r * Math.sin(twist));
  }
  geo.computeVertexNormals();
  return geo;
}

export function createTopper(mobile: boolean, relief: Texture | null, cap: number) {
  const vanilla = new MeshStandardMaterial({
    color: 0xfff8ea, roughness: .63, emissive: 0x423626, bumpMap: relief, bumpScale: 1.4,
  });
  const honey = new MeshStandardMaterial({ color: 0xffb451, roughness: .46 });
  const six = new Mesh(numeral(6, mobile), [vanilla, honey]);
  const zero = new Mesh(numeral(0, mobile), [vanilla, honey]);
  const point = new Mesh(new SphereGeometry(.047, 16, 12), vanilla);
  const spacing = .196;
  // Keep the pivot of each numeral at its centre of rotation.
  six.geometry.translate(0, -.204, 0);
  zero.geometry.translate(0, -.204, 0);
  six.position.set(-spacing, .212, -.18);
  zero.position.set(spacing, .212, -.18);
  point.position.set(0, .045, -.15);

  const piping = rosette(mobile);
  function flower(x: number, z: number, size: number, color: number) {
    const mesh = new Mesh(piping, new MeshStandardMaterial({ color, roughness: .86 }));
    mesh.position.set(Math.sign(x) * spacing + x, 0, z);
    mesh.scale.setScalar(size);
    return mesh;
  }
  const decorations = [
    six, point, zero,
    flower(-.19, -.17, .086, 0xff6997), flower(-.096, -.075, .063, 0xffce52),
    flower(-.28, -.08, .045, 0xa284ff), flower(.174, -.14, .078, 0x55d6ba),
    flower(.087, -.066, .052, 0xff7595), flower(.248, -.215, .055, 0xffce52),
  ];
  for (const mesh of decorations) {
    mesh.position.y += cap;
    mesh.castShadow = mesh.receiveShadow = true;
  }
  // The explosion can be prepared mid-flip. Keep its pieces in the original pose.
  const fragments = decorations.map(mesh => mesh.clone());
  const supports = [
    support(six, .15, .14, .212),
    support(zero, .152, .212, .212),
    support(point, .047, .047, .045),
    ...decorations.slice(3).map(mesh => support(mesh, mesh.scale.x * .7, mesh.scale.x, 0)),
  ];
  let started: number | undefined;

  return {
    six,
    flip() {
      started ??= performance.now();
    },
    animate(now: number, progress: number, frameMs: number, depth: (x: number, z: number) => number) {
      const weight = 1 - MathUtils.smoothstep(progress, 0, 1);
      let moving = false;
      for (const step of supports) {
        if (step(depth, frameMs / 1000, weight)) moving = true;
      }
      if (started === undefined) return moving;
      const t = (now - started) / 1000;
      if (t >= 1.8 || progress >= 1) {
        started = undefined;
        return true;
      }
      // Hop over, pause at 9.0, then spring back. Fade the motion before
      // the intact upper tier hands off to the individual slices.
      const up = Math.min(t / .38, 1);
      const back = MathUtils.clamp((t - 1.04) / .4, 0, 1);
      const jump = 4 * (up * (1 - up) + back * (1 - back));
      const turn = MathUtils.smoothstep(up, 0, 1) - MathUtils.smoothstep(back, 0, 1);
      const settle = Math.max(0, t - 1.44);
      const spring = Math.sin(settle * 27) * Math.exp(-10 * settle);
      six.position.x -= weight * .037 * jump;
      six.position.y += weight * (.095 * jump + .032 * Math.abs(spring));
      six.rotation.z += weight * (Math.PI * turn - .25 * spring);
      const wobble = Math.max(0, t - .31);
      zero.rotation.z -= weight * .23 * Math.sin(wobble * 25) * Math.exp(-3.8 * wobble);
      return true;
    },
    addTo(group: Group, from: number, to: number, intact: boolean) {
      // Each decoration stays attached to the slice underneath its base.
      for (const mesh of intact ? decorations : fragments) {
        const { x, z } = mesh.position;
        const angle = Math.atan2(-z, x);
        if (angle < from || angle >= to) continue;
        group.add(mesh);
      }
    },
    dispose() {
      const materials = new Set(decorations.flatMap(mesh => mesh.material));
      for (const material of materials) material.dispose();
      const geometries = new Set(decorations.map(mesh => mesh.geometry));
      for (const geometry of geometries) geometry.dispose();
    },
  };
}
