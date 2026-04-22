// math.jsx — spherical harmonics, Legendre polys, VSH components
// All "real" spherical harmonics, unnormalized-but-scaled convention
// matched to what the UI shows. We're not doing photometric accuracy —
// we're doing qualitative fidelity to the SPICE model.

// Factorial (small l so we're fine)
const _fact = [1];
function factorial(n) {
  while (_fact.length <= n) _fact.push(_fact[_fact.length - 1] * _fact.length);
  return _fact[n];
}

// Associated Legendre P_l^m(x) with |x| <= 1.
// Uses Numerical Recipes recurrence (real normalization).
function plm(l, m, x) {
  m = Math.abs(m);
  if (m > l) return 0;
  let pmm = 1;
  if (m > 0) {
    const somx2 = Math.sqrt(Math.max(0, 1 - x * x));
    let fact = 1;
    for (let i = 1; i <= m; i++) {
      pmm *= -fact * somx2;
      fact += 2;
    }
  }
  if (l === m) return pmm;
  let pmmp1 = x * (2 * m + 1) * pmm;
  if (l === m + 1) return pmmp1;
  let pll = 0;
  for (let ll = m + 2; ll <= l; ll++) {
    pll = (x * (2 * ll - 1) * pmmp1 - (ll + m - 1) * pmm) / (ll - m);
    pmm = pmmp1;
    pmmp1 = pll;
  }
  return pll;
}

// Real spherical harmonic Y_l^m(theta, phi)
// theta = polar angle from +z axis, phi = azimuth
// For m > 0: sqrt(2) * N_lm * P_l^m(cos theta) * cos(m phi)
// For m < 0: sqrt(2) * N_lm * P_l^|m|(cos theta) * sin(|m| phi)
// For m = 0: N_l0 * P_l^0(cos theta)
function realY(l, m, theta, phi) {
  const am = Math.abs(m);
  const norm = Math.sqrt(
    ((2 * l + 1) / (4 * Math.PI)) *
      (factorial(l - am) / factorial(l + am))
  );
  const p = plm(l, am, Math.cos(theta));
  if (m === 0) return norm * p;
  if (m > 0) return Math.SQRT2 * norm * p * Math.cos(am * phi);
  return Math.SQRT2 * norm * p * Math.sin(am * phi);
}

// Tangential gradient of Y_l^m in spherical coordinates, returned as (e_theta, e_phi) components
// nabla_tan Y = (1/r) [ dY/dtheta e_theta + 1/sin(theta) dY/dphi e_phi ]
// Returns the bracketed part (with 1/r absorbed by caller via radius).
// We use numerical differentiation for robustness — adequate for viz.
function gradY(l, m, theta, phi) {
  const h = 1e-3;
  // dY/dtheta
  const dYdt = (realY(l, m, theta + h, phi) - realY(l, m, theta - h, phi)) / (2 * h);
  // dY/dphi
  const dYdp = (realY(l, m, theta, phi + h) - realY(l, m, theta, phi - h)) / (2 * h);
  const st = Math.sin(theta);
  const stSafe = Math.abs(st) < 1e-4 ? Math.sign(st || 1) * 1e-4 : st;
  return { etheta: dYdt, ephi: dYdp / stSafe };
}

// Convert a point on unit sphere (x,y,z) to (theta, phi).
function xyzToThetaPhi(x, y, z) {
  const r = Math.sqrt(x*x + y*y + z*z);
  const theta = Math.acos(Math.max(-1, Math.min(1, z / r)));
  const phi = Math.atan2(y, x);
  return { theta, phi, r };
}

// Basis vectors (r_hat, theta_hat, phi_hat) at a point given theta, phi
function sphericalBasis(theta, phi) {
  const st = Math.sin(theta), ct = Math.cos(theta);
  const sp = Math.sin(phi), cp = Math.cos(phi);
  return {
    rHat:     [st * cp, st * sp, ct],
    thetaHat: [ct * cp, ct * sp, -st],
    phiHat:   [-sp,     cp,      0]
  };
}

// Compute VSH displacement at (x,y,z) on unit sphere, given:
//   mode: {l, m}
//   amps: {r, s, t} — radial/spheroidal/toroidal scalar amplitudes (time-varying)
// Returns displacement vector dx,dy,dz (in units of radius).
function vshDisplacement(x, y, z, l, m, aR, aS, aT) {
  const { theta, phi } = xyzToThetaPhi(x, y, z);
  const Y = realY(l, m, theta, phi);
  const { etheta, ephi } = gradY(l, m, theta, phi);
  const { rHat, thetaHat, phiHat } = sphericalBasis(theta, phi);

  // Radial  R_lm = Y * r_hat
  const Rx = Y * rHat[0], Ry = Y * rHat[1], Rz = Y * rHat[2];

  // Spheroidal S_lm = grad_tan Y = etheta * theta_hat + ephi * phi_hat
  const Sx = etheta * thetaHat[0] + ephi * phiHat[0];
  const Sy = etheta * thetaHat[1] + ephi * phiHat[1];
  const Sz = etheta * thetaHat[2] + ephi * phiHat[2];

  // Toroidal T_lm = r_hat x grad_tan Y
  // r_hat x (etheta * theta_hat + ephi * phi_hat) = etheta * (r_hat x theta_hat) + ephi * (r_hat x phi_hat)
  // r_hat x theta_hat = phi_hat; r_hat x phi_hat = -theta_hat
  const Tx = etheta * phiHat[0] - ephi * thetaHat[0];
  const Ty = etheta * phiHat[1] - ephi * thetaHat[1];
  const Tz = etheta * phiHat[2] - ephi * thetaHat[2];

  return [
    aR * Rx + aS * Sx + aT * Tx,
    aR * Ry + aS * Sy + aT * Ty,
    aR * Rz + aS * Sz + aT * Tz,
    Y // return the scalar harmonic too, for coloring
  ];
}

// 3x3 rotation matrix: rotate vector v by angle around arbitrary axis (Rodrigues)
function rotateVec(v, axis, angle) {
  const [x, y, z] = v;
  const [ax, ay, az] = axis;
  const n = Math.hypot(ax, ay, az) || 1;
  const ux = ax / n, uy = ay / n, uz = az / n;
  const c = Math.cos(angle), s = Math.sin(angle), k = 1 - c;
  return [
    (c + ux*ux*k)      * x + (ux*uy*k - uz*s) * y + (ux*uz*k + uy*s) * z,
    (uy*ux*k + uz*s)   * x + (c + uy*uy*k)     * y + (uy*uz*k - ux*s) * z,
    (uz*ux*k - uy*s)   * x + (uz*uy*k + ux*s)  * y + (c + uz*uz*k)    * z,
  ];
}

// Project 3D to 2D with perspective
function project(p, cx, cy, scale, camZ = 4) {
  const z = p[2];
  const f = camZ / (camZ + z); // perspective factor
  return [cx + p[0] * scale * f, cy - p[1] * scale * f, f];
}

Object.assign(window, {
  factorial, plm, realY, gradY, xyzToThetaPhi, sphericalBasis,
  vshDisplacement, rotateVec, project,
});
