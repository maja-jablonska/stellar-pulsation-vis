// mesh.jsx — icosphere generation (like SPICE's IcosphereModel)

function buildIcosphere(subdivisions) {
  // Base icosahedron
  const t = (1 + Math.sqrt(5)) / 2;
  let vertices = [
    [-1,  t,  0], [ 1,  t,  0], [-1, -t,  0], [ 1, -t,  0],
    [ 0, -1,  t], [ 0,  1,  t], [ 0, -1, -t], [ 0,  1, -t],
    [ t,  0, -1], [ t,  0,  1], [-t,  0, -1], [-t,  0,  1],
  ].map(v => {
    const n = Math.hypot(v[0], v[1], v[2]);
    return [v[0]/n, v[1]/n, v[2]/n];
  });
  let faces = [
    [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
    [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
    [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
    [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1],
  ];

  for (let s = 0; s < subdivisions; s++) {
    const newFaces = [];
    const midCache = new Map();
    const midpoint = (a, b) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (midCache.has(key)) return midCache.get(key);
      const va = vertices[a], vb = vertices[b];
      const m = [(va[0]+vb[0])/2, (va[1]+vb[1])/2, (va[2]+vb[2])/2];
      const n = Math.hypot(m[0], m[1], m[2]);
      const mn = [m[0]/n, m[1]/n, m[2]/n];
      vertices.push(mn);
      const idx = vertices.length - 1;
      midCache.set(key, idx);
      return idx;
    };
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      newFaces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = newFaces;
  }
  return { vertices, faces };
}

// Precompute at modest subdivision for performance
const ICOSPHERE = buildIcosphere(3); // 642 verts, 1280 faces — good for 60fps

Object.assign(window, { buildIcosphere, ICOSPHERE });
