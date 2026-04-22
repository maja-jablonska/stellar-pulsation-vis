// star_view.jsx — main 3D star visualization canvas

const { useRef, useEffect, useMemo } = React;

function StarView({
  viewState, // { l, m, aR, aS, aT, tiltAxis, tiltAngle, rotInc, time, modes, colorMode, showVectors, showMesh, showWireframe }
  width, height,
  overlays = true,
}) {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStar(ctx, width, height, viewState);
  }, [viewState, width, height]);

  return <canvas ref={canvasRef} style={{display:'block'}} />;
}

function amplitudesAtTime(mode, t) {
  // Simple cos parametrization: a(t) = A * cos(2π t / P + phase)
  const w = (2 * Math.PI) / mode.period;
  return {
    r: mode.amp.r * Math.cos(w * t + mode.phase.r),
    s: mode.amp.s * Math.cos(w * t + mode.phase.s),
    tor: mode.amp.t * Math.cos(w * t + mode.phase.t),
    // Time derivatives for velocity
    dr: -mode.amp.r * w * Math.sin(w * t + mode.phase.r),
    ds: -mode.amp.s * w * Math.sin(w * t + mode.phase.s),
    dtor: -mode.amp.t * w * Math.sin(w * t + mode.phase.t),
  };
}

// Color ramp for bipolar scalar field (symmetric around 0)
function bipolarColor(v, vmax = 1) {
  const x = Math.max(-1, Math.min(1, v / vmax));
  if (x >= 0) {
    // 0 -> ink, +1 -> amber
    const L = 0.18 + x * 0.55;
    const C = x * 0.14;
    return `oklch(${L} ${C} 60)`;
  } else {
    const L = 0.18 + (-x) * 0.55;
    const C = (-x) * 0.14;
    return `oklch(${L} ${C} 200)`;
  }
}

// Color ramp for LOS velocity (km/s scale)
function losColor(v, vmax = 1) {
  const x = Math.max(-1, Math.min(1, v / vmax));
  if (x >= 0) {
    // approaching (negative LOS convention varies; here x>0 = amber)
    return `oklch(${0.22 + x * 0.56} ${x * 0.15} 60)`;
  } else {
    return `oklch(${0.22 + (-x) * 0.56} ${(-x) * 0.15} 200)`;
  }
}

// Temperature ramp for "brightness" when colorMode = temperature
function tempColor(v, vmax = 1) {
  const x = Math.max(-1, Math.min(1, v / vmax));
  // base warm star color shifted by radial amplitude
  const L = 0.55 + x * 0.25;
  return `oklch(${L} 0.09 60)`;
}

function drawStar(ctx, W, H, v) {
  ctx.clearRect(0, 0, W, H);
  // background stars
  drawBackdrop(ctx, W, H);

  const cx = W / 2, cy = H / 2;
  const scale = Math.min(W, H) * 0.36;

  const { vertices, faces } = ICOSPHERE;
  const { l, m, time, modes, rotInc, colorMode } = v;
  const inclination = (v.inclination !== undefined) ? v.inclination : Math.PI / 2;
  const rotSpeed = v.rotSpeed || 0;

  // Build combined displacement per vertex
  const displaced = new Array(vertices.length);
  const scalarField = new Array(vertices.length); // for coloring
  const velocityField = new Array(vertices.length);

  // The currently edited mode parameters come as `modes[0]` (primary),
  // additional modes are superposed.
  const activeModes = modes.filter(md => md.active);

  for (let i = 0; i < vertices.length; i++) {
    const p0 = vertices[i];
    let dx = 0, dy = 0, dz = 0;
    let vx = 0, vy = 0, vz = 0;
    let scalar = 0;
    for (const md of activeModes) {
      const amp = amplitudesAtTime(md, time);
      // Apply tilt: rotate vertex into mode's tilted frame, compute VSH,
      // then rotate displacement back.
      let p = p0;
      if (md.tiltAngle) {
        p = rotateVec(p0, md.tiltAxis, -md.tiltAngle);
      }
      const res = vshDisplacement(p[0], p[1], p[2], md.l, md.m, amp.r, amp.s, amp.tor);
      let dvec = [res[0], res[1], res[2]];
      const vvec_local = vshDisplacement(p[0], p[1], p[2], md.l, md.m, amp.dr, amp.ds, amp.dtor);
      let vvec = [vvec_local[0], vvec_local[1], vvec_local[2]];
      if (md.tiltAngle) {
        dvec = rotateVec(dvec, md.tiltAxis, md.tiltAngle);
        vvec = rotateVec(vvec, md.tiltAxis, md.tiltAngle);
      }
      dx += dvec[0]; dy += dvec[1]; dz += dvec[2];
      vx += vvec[0]; vy += vvec[1]; vz += vvec[2];
      scalar += res[3] * (amp.r + 0.5 * amp.s); // weight for viz
    }

    // Apply solid-body rotation around z-axis (rotInc radians)
    const ct = Math.cos(rotInc), st = Math.sin(rotInc);
    const bx = p0[0] + dx, by = p0[1] + dy, bz = p0[2] + dz;
    let rx = ct * bx - st * by;
    let ry = st * bx + ct * by;
    let rz = bz;

    // Rotate rotation velocity into world frame too (for LOS from rotation)
    let vRotX = -rotSpeed * (st * bx + ct * by); // -omega * y_rot
    let vRotY =  rotSpeed * (ct * bx - st * by); //  omega * x_rot
    let vRotZ = 0;

    // Then apply inclination: rotate the whole world about x-axis so
    // the rotation axis (z) tilts toward the observer (+z camera looking down -z).
    // inclination i: i = 90° -> equator-on; i = 0° -> pole-on.
    // We tilt the scene by angle (pi/2 - i) around the x-axis.
    const incAngle = Math.PI / 2 - inclination;
    const ci = Math.cos(incAngle), si = Math.sin(incAngle);
    // Rotate position
    const rx2 = rx;
    const ry2 = ci * ry - si * rz;
    const rz2 = si * ry + ci * rz;
    rx = rx2; ry = ry2; rz = rz2;
    // Rotate pulsation velocity
    const vx2 = vx;
    const vy2 = ci * vy - si * vz;
    const vz2 = si * vy + ci * vz;
    // Rotate rotational velocity
    const vrx2 = vRotX;
    const vry2 = ci * vRotY - si * vRotZ;
    const vrz2 = si * vRotY + ci * vRotZ;

    displaced[i] = [rx, ry, rz];
    scalarField[i] = scalar;
    velocityField[i] = [vx2, vy2, vz2];
    // Store world-frame rotation velocity per-vertex for LOS color
    velocityField[i].vRot = [vrx2, vry2, vrz2];
  }

  // Compute per-face data and z-sort
  const faceData = [];
  for (let i = 0; i < faces.length; i++) {
    const [a, b, c] = faces[i];
    const pa = displaced[a], pb = displaced[b], pc = displaced[c];
    const cxz = (pa[2] + pb[2] + pc[2]) / 3;
    // face normal
    const e1 = [pb[0]-pa[0], pb[1]-pa[1], pb[2]-pa[2]];
    const e2 = [pc[0]-pa[0], pc[1]-pa[1], pc[2]-pa[2]];
    const nx = e1[1]*e2[2] - e1[2]*e2[1];
    const ny = e1[2]*e2[0] - e1[0]*e2[2];
    const nz = e1[0]*e2[1] - e1[1]*e2[0];
    const nlen = Math.hypot(nx, ny, nz) || 1;
    const nHat = [nx/nlen, ny/nlen, nz/nlen];

    // LOS velocity: observer along +z (out of screen). Sum pulsation vel z and rotation vel z.
    const losV = (velocityField[a][2] + velocityField[b][2] + velocityField[c][2]) / 3;
    const losRot = (velocityField[a].vRot[2] + velocityField[b].vRot[2] + velocityField[c].vRot[2]) / 3;

    const scalar = (scalarField[a] + scalarField[b] + scalarField[c]) / 3;

    faceData.push({
      idx: i, a, b, c,
      z: cxz,
      nHat, losV, losRot, scalar,
      cX: (displaced[a][0]+displaced[b][0]+displaced[c][0])/3,
      cY: (displaced[a][1]+displaced[b][1]+displaced[c][1])/3,
    });
  }
  faceData.sort((p, q) => p.z - q.z); // back to front

  // Normalization for color
  let maxAbsScalar = 0, maxAbsLos = 0;
  for (const f of faceData) {
    if (Math.abs(f.scalar) > maxAbsScalar) maxAbsScalar = Math.abs(f.scalar);
    const losTotal = f.losV + f.losRot;
    if (Math.abs(losTotal) > maxAbsLos) maxAbsLos = Math.abs(losTotal);
  }
  maxAbsScalar = maxAbsScalar || 1;
  maxAbsLos = maxAbsLos || 1;

  // Observer direction chosen here: +z (camera looking down -z)
  const camDir = [0, 0, 1];
  // Light direction: slight upper-left
  const lightDir = (() => {
    const L = [-0.4, 0.6, 0.9];
    const n = Math.hypot(...L);
    return [L[0]/n, L[1]/n, L[2]/n];
  })();

  for (const f of faceData) {
    const [a, b, c] = [f.a, f.b, f.c];
    const p2a = project(displaced[a], cx, cy, scale);
    const p2b = project(displaced[b], cx, cy, scale);
    const p2c = project(displaced[c], cx, cy, scale);

    // Back-face cull
    const nDotCam = f.nHat[0]*camDir[0] + f.nHat[1]*camDir[1] + f.nHat[2]*camDir[2];
    if (nDotCam < -0.02) continue;

    // Diffuse shading
    const nDotL = Math.max(0, f.nHat[0]*lightDir[0] + f.nHat[1]*lightDir[1] + f.nHat[2]*lightDir[2]);
    const shade = 0.25 + 0.75 * nDotL;

    let fill;
    if (colorMode === 'los') {
      const los = f.losV + f.losRot;
      fill = losColor(los, maxAbsLos);
    } else if (colorMode === 'temperature') {
      // radial compression/expansion changes temperature (inverse)
      fill = tempColor(f.scalar, maxAbsScalar);
    } else {
      fill = bipolarColor(f.scalar, maxAbsScalar);
    }

    // Apply shading
    ctx.fillStyle = applyShade(fill, shade);
    ctx.beginPath();
    ctx.moveTo(p2a[0], p2a[1]);
    ctx.lineTo(p2b[0], p2b[1]);
    ctx.lineTo(p2c[0], p2c[1]);
    ctx.closePath();
    ctx.fill();

    if (v.showWireframe) {
      ctx.strokeStyle = 'oklch(0.30 0.010 230 / 0.5)';
      ctx.lineWidth = 0.4;
      ctx.stroke();
    }
  }

  // Draw velocity vectors (subset)
  if (v.showVectors) {
    ctx.strokeStyle = 'oklch(0.82 0.006 230 / 0.6)';
    ctx.lineWidth = 1;
    for (let i = 0; i < vertices.length; i += 4) {
      const p0 = displaced[i];
      if (p0[2] < -0.05) continue; // front hemisphere
      const vv = velocityField[i];
      const len = 0.25;
      const p1 = [p0[0] + vv[0]*len, p0[1] + vv[1]*len, p0[2] + vv[2]*len];
      const pp0 = project(p0, cx, cy, scale);
      const pp1 = project(p1, cx, cy, scale);
      ctx.beginPath();
      ctx.moveTo(pp0[0], pp0[1]);
      ctx.lineTo(pp1[0], pp1[1]);
      ctx.stroke();
    }
  }

  // Rotation axis — account for inclination tilt
  if (v.showAxis) {
    ctx.strokeStyle = 'oklch(0.60 0.008 230 / 0.7)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    const incAngle = Math.PI / 2 - inclination;
    const ci = Math.cos(incAngle), si = Math.sin(incAngle);
    // axis = (0,0,1) in star frame -> rotate about x by incAngle
    // result: (0, -si, ci)
    const topPt = [0, -si * 1.4, ci * 1.4];
    const botPt = [0,  si * 1.4, -ci * 1.4];
    const pt = project(topPt, cx, cy, scale);
    const pb = project(botPt, cx, cy, scale);
    ctx.beginPath();
    ctx.moveTo(pt[0], pt[1]);
    ctx.lineTo(pb[0], pb[1]);
    ctx.stroke();
    // pole markers
    ctx.setLineDash([]);
    ctx.fillStyle = 'oklch(0.78 0.14 200 / 0.8)';
    ctx.beginPath(); ctx.arc(pt[0], pt[1], 2.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'oklch(0.60 0.008 230 / 0.6)';
    ctx.beginPath(); ctx.arc(pb[0], pb[1], 2.5, 0, Math.PI*2); ctx.fill();
  }
}

function drawBackdrop(ctx, W, H) {
  ctx.fillStyle = 'oklch(0.10 0.008 230)';
  ctx.fillRect(0, 0, W, H);
  // Tiny stars (deterministic)
  ctx.fillStyle = 'oklch(0.55 0.006 230 / 0.5)';
  const seed = 12345;
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = 0; i < 80; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = rnd() * 0.9 + 0.15;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle crosshair
  ctx.strokeStyle = 'oklch(0.16 0.008 230)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(W/2, 0); ctx.lineTo(W/2, H);
  ctx.moveTo(0, H/2); ctx.lineTo(W, H/2);
  ctx.stroke();
}

// Apply a 0..1 shade scalar to an oklch() color string
function applyShade(oklchStr, shade) {
  // parse L value (first number inside)
  const match = oklchStr.match(/oklch\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)/);
  if (!match) return oklchStr;
  const L = parseFloat(match[1]) * shade;
  const C = parseFloat(match[2]) * (0.6 + 0.4 * shade);
  const H = parseFloat(match[3]);
  return `oklch(${L.toFixed(3)} ${C.toFixed(3)} ${H})`;
}

// Compact harmonic thumbnail (flat disk view, no displacement)
function HarmonicThumb({ l, m, size = 54 }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = size * dpr; c.height = size * dpr;
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const cx = size/2, cy = size/2;
    const r = size * 0.42;
    // sample a disk (orthographic top-down view of sphere)
    // color by Y_l^m at that surface point, seen edge-on from +y so theta spans 0..pi across y.
    // Simpler: use sphere viewed from +z. Compute z from x,y.
    const img = ctx.createImageData(Math.floor(size * dpr), Math.floor(size * dpr));
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const x = (px - cx) / r;
        const y = -(py - cy) / r;
        if (x*x + y*y > 1) continue;
        const z = Math.sqrt(1 - x*x - y*y);
        const theta = Math.acos(z);
        const phi = Math.atan2(y, x);
        const Y = realY(l, m, theta, phi);
        // compute color
        const vmax = 0.5; // rough
        let col;
        if (Y >= 0) col = [0.78, 0.14, 60, Y/vmax];
        else        col = [0.78, 0.14, 200, -Y/vmax];
        // Convert oklch -> rgb cheaply: use predefined lookup
        const rgb = oklchToRgb(0.18 + 0.5 * Math.min(1, col[3]), col[1] * Math.min(1, col[3]), col[2]);
        // Write to each DPR pixel block
        for (let dy = 0; dy < dpr; dy++) {
          for (let dx = 0; dx < dpr; dx++) {
            const idx = (((py*dpr + dy) * Math.floor(size*dpr)) + (px*dpr + dx)) * 4;
            img.data[idx]   = rgb[0];
            img.data[idx+1] = rgb[1];
            img.data[idx+2] = rgb[2];
            img.data[idx+3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [l, m, size]);
  return <canvas ref={ref} />;
}

// Minimal oklch -> sRGB (approximate, good enough for viz)
function oklchToRgb(L, C, hDeg) {
  const h = hDeg * Math.PI / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  // OKLab -> linear sRGB
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;
  let r = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  let g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  let b2 = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3;
  const toS = (u) => {
    u = Math.max(0, Math.min(1, u));
    return u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1/2.4) - 0.055;
  };
  return [toS(r) * 255 | 0, toS(g) * 255 | 0, toS(b2) * 255 | 0];
}

Object.assign(window, { StarView, HarmonicThumb, amplitudesAtTime, oklchToRgb, bipolarColor, losColor });
