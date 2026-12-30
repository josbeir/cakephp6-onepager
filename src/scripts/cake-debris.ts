import {
  Color, DoubleSide, IcosahedronGeometry, InstancedMesh, MeshLambertMaterial,
  Object3D, PlaneGeometry, Vector3,
} from 'three';

const colors = [0xff394a, 0xffe6c6, 0xff9827, 0xffdb51, 0x41cfab, 0x33aaf4, 0xca81fb];

// All random values are sampled once. Scrubbing back over the burst always
// produces the same paths, including the orientation of individual strips.
export function createDebris(level: number) {
  const crumbs = new InstancedMesh(new IcosahedronGeometry(1), new MeshLambertMaterial({ transparent: true }), 225);
  const paper = new PlaneGeometry(1, 1, 1, 4);
  const points = paper.getAttribute('position');
  for (let i = 0; i < points.count; i++) points.setZ(i, points.getY(i) ** 2 * .64);
  paper.computeVertexNormals();
  const confetti = new InstancedMesh(paper, new MeshLambertMaterial({ side: DoubleSide, transparent: true, forceSinglePass: true }), 105);
  const particle = new Object3D();
  const paths = [crumbs, confetti].map(batch => {
    batch.frustumCulled = false;
    const light = batch === confetti;
    return Array.from({length: batch.count}, (_, i) => {
      const lower = i % 3 === 0;
      const a = Math.random() * Math.PI * 2;
      const radial = new Vector3(Math.cos(a), 0, Math.sin(a));
      const origin = radial.clone().multiplyScalar(.16 + Math.random() * .69);
      origin.y = (lower ? -level : level) + Math.random() * .32 - .16;
      const velocity = radial.multiplyScalar(1.7 + Math.random() * 4.4);
      velocity.y = (light ? 2.4 : 1) + Math.random() * 4;
      batch.setColorAt(i, new Color(colors[i % colors.length]));
      return {
        batch, i, light, origin, velocity,
        delay: (lower ? .21 : .06) + Math.random() * (light ? .32 : .17),
        size: light ? .012 + Math.random() * .021 : .005 + Math.random() ** 2 * .032,
        spin: (6 + Math.random() * 15) * (i % 2 ? -1 : 1),
        fall: 1.25 + Math.random() * 1.5,
      };
    });
  }).flat();

  function draw(time: number) {
    crumbs.visible = confetti.visible = time > .06;
    if (!crumbs.visible) return;
    for (const {batch, i, light, origin, velocity, delay, size, spin, fall} of paths) {
      const t = Math.max(0, time - delay);
      // Linear air resistance slows thin paper much sooner than dense crumbs.
      const drag = light ? 3.2 : .68;
      const coast = (1 - Math.exp(-drag * t)) / drag;
      const terminal = light ? fall : 13 / drag;
      const turn = t * spin;
      particle.position.copy(origin).addScaledVector(velocity, coast);
      particle.position.y -= terminal * (t - coast);
      if (light) {
        particle.position.x += .13 * Math.sin(turn * .48) * coast * 3;
        particle.position.z += .22 * Math.sin(turn * .3) * coast;
        particle.rotation.set(turn * .52, turn, .85 * Math.sin(turn) + i);
      } else {
        particle.rotation.set(turn, turn * .76 + i, turn * .42);
      }
      const r = size * Math.min(1, t * 18);
      particle.scale.set(r, r * (light ? 2.6 : 1.3), r * .8);
      particle.updateMatrix();
      batch.setMatrixAt(i, particle.matrix);
    }
    crumbs.instanceMatrix.needsUpdate = confetti.instanceMatrix.needsUpdate = true;
  }

  return {
    crumbs, confetti, draw,
    dispose() {
      for (const batch of [crumbs, confetti]) {
        batch.dispose();
        batch.geometry.dispose();
        batch.material.dispose();
      }
    },
  };
}
