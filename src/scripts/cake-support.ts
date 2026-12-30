import { MathUtils, type Mesh } from 'three';

type Depth = (x: number, z: number) => number;

// The lower outline of each numeral is rounded. Sample that arc against the
// carved surface and let the unsupported side tip into the bite.
export function support(mesh: Mesh, width: number, radius: number, height: number) {
  const rest = mesh.position.clone();
  const arc = Array.from({ length: 19 }, (_, i) => {
    const a = (i / 18 - .5) * Math.PI;
    return { x: width * Math.sin(a), y: radius * (1 - Math.cos(a)) - height };
  });
  let drop = 0, speed = 0;
  let roll = 0, spin = 0;

  return (depth: Depth, dt: number, weight: number) => {
    if (!weight) {
      drop = speed = roll = spin = 0;
    } else {
      const left = depth(rest.x - width * .45, rest.z);
      const right = depth(rest.x + width * .45, rest.z);
      const slope = MathUtils.clamp((left - right) * 2.4, -.34, .34);
      // Integrate in short steps so a slow frame can't destabilise the spring.
      const steps = Math.ceil(dt / .012);
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        spin += ((slope - roll) * 180 - spin * 19) * h;
        roll += spin * h;
      }

      const sin = Math.sin(roll), cos = Math.cos(roll);
      let floor = Infinity;
      for (const point of arc) {
        const x = rest.x + point.x * cos - point.y * sin;
        const clearance = height + point.x * sin + point.y * cos;
        floor = Math.min(floor, depth(x, rest.z) + clearance);
      }
      speed += 6 * dt;
      drop += speed * dt;
      if (drop >= floor) {
        drop = floor;
        speed = speed > .32 ? -speed * .19 : 0;
      }
    }
    mesh.position.copy(rest);
    mesh.position.y -= weight * drop;
    mesh.rotation.z = weight * roll;
    return speed !== 0 || Math.abs(spin) > .005;
  };
}
