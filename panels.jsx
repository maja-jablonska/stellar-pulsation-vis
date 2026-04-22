// panels.jsx — light curve, velocity field, mode list, controls

const { useRef: useRef2, useEffect: useEffect2, useState: useState2 } = React;

// ---- Light curve panel ----
function LightCurve({ modes, time, width, height, period }) {
  const ref = useRef2(null);
  useEffect2(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = width * dpr; c.height = height * dpr;
    c.style.width = width + 'px'; c.style.height = height + 'px';
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawLightCurve(ctx, width, height, modes, time, period);
  }, [modes, time, width, height, period]);
  return <canvas ref={ref} />;
}

function computeLightCurve(modes, t, nSamples, window, offset = 0) {
  // Flux proxy: integral over visible hemisphere of (1 + amp_r(t) * Y_radial_weighted).
  // For viz, approximate as sum over modes of sign(amp_r) * |Y_00 projection| ~ amp_r cos()
  // and add a visibility term for non-axisymmetric (m>0) modes with rotation.
  // We'll just compute total radial amplitude magnitude as a proxy (for l=0) and
  // for l>0 modes add a small amplitude modulation scaled by 1/(l+1).
  const out = new Array(nSamples);
  const active = modes.filter(md => md.active);
  for (let i = 0; i < nSamples; i++) {
    const tt = t - window + (i / (nSamples - 1)) * window + offset;
    let flux = 1.0;
    for (const md of active) {
      const w = (2 * Math.PI) / md.period;
      // luminosity varies with radial amplitude; for l>0 modes integrating Y_lm over
      // hemisphere is small but nonzero — scale by 1/(l+1)
      const scale = 1 / (md.l + 1);
      flux += scale * md.amp.r * Math.cos(w * tt + md.phase.r) * 0.12;
      // Spheroidal component has no direct luminosity coupling — negligible
      // Toroidal — none
      // But when m>0 and the star rotates, variation appears via projection — skip for plot clarity
    }
    out[i] = flux;
  }
  return out;
}

function drawLightCurve(ctx, W, H, modes, time, period) {
  ctx.fillStyle = 'oklch(0.05 0.008 230)';
  ctx.fillRect(0, 0, W, H);

  // Grid
  ctx.strokeStyle = 'oklch(0.15 0.010 230)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = (i / 4) * (H - 20) + 10;
    ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(W - 10, y); ctx.stroke();
  }
  for (let i = 0; i <= 5; i++) {
    const x = 30 + (i / 5) * (W - 40);
    ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x, H - 10); ctx.stroke();
  }

  const window = period * 3;
  const N = 200;
  const data = computeLightCurve(modes, time, N, window);
  let mn = Infinity, mx = -Infinity;
  for (const v of data) { if (v < mn) mn = v; if (v > mx) mx = v; }
  const span = Math.max(0.002, mx - mn);
  const pad = span * 0.15;
  mn -= pad; mx += pad;

  // Curve
  ctx.strokeStyle = 'oklch(0.78 0.14 200)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const x = 30 + (i / (N - 1)) * (W - 40);
    const y = 10 + (1 - (data[i] - mn) / (mx - mn)) * (H - 20);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // current-time vertical marker — at right edge
  ctx.strokeStyle = 'oklch(0.78 0.14 200 / 0.5)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  const cx = W - 10;
  ctx.beginPath(); ctx.moveTo(cx, 10); ctx.lineTo(cx, H - 10); ctx.stroke();
  ctx.setLineDash([]);

  // labels
  ctx.fillStyle = 'oklch(0.60 0.008 230)';
  ctx.font = '9px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(mx.toFixed(3), 27, 13);
  ctx.fillText(mn.toFixed(3), 27, H - 10);
  ctx.textAlign = 'left';
  ctx.fillText('−3P', 30, H - 1);
  ctx.textAlign = 'right';
  ctx.fillText('now', W - 10, H - 1);
}

// ---- Fourier amp/phase panel ----
function FourierPanel({ mode, width, height, onChange }) {
  const ref = useRef2(null);
  useEffect2(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = width * dpr; c.height = height * dpr;
    c.style.width = width + 'px'; c.style.height = height + 'px';
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFourier(ctx, width, height, mode);
  }, [mode, width, height]);
  return <canvas ref={ref} />;
}

function drawFourier(ctx, W, H, mode) {
  ctx.fillStyle = 'oklch(0.05 0.008 230)';
  ctx.fillRect(0, 0, W, H);

  // Three overlaid sine waves: radial, spheroidal, toroidal
  const w = (2 * Math.PI) / mode.period;
  const cycles = 2;
  const N = 160;
  const plots = [
    { amp: mode.amp.r, phase: mode.phase.r, color: 'oklch(0.78 0.14 200)', label: 'RADIAL a_r' },
    { amp: mode.amp.s, phase: mode.phase.s, color: 'oklch(0.78 0.14 60)',  label: 'SPHEROIDAL a_s' },
    { amp: mode.amp.t, phase: mode.phase.t, color: 'oklch(0.72 0.17 340)', label: 'TOROIDAL a_t' },
  ];

  // axis
  ctx.strokeStyle = 'oklch(0.18 0.010 230)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, H/2); ctx.lineTo(W, H/2); ctx.stroke();

  // grid
  for (let c = 0; c <= cycles; c++) {
    const x = (c / cycles) * W;
    ctx.strokeStyle = 'oklch(0.14 0.010 230)';
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }

  // waves
  for (const p of plots) {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * W;
      const t = (i / (N - 1)) * cycles * mode.period;
      const y = H/2 - p.amp * Math.cos(w * t + p.phase) * (H * 0.40);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // legend
  ctx.font = '9px "IBM Plex Mono", monospace';
  let ly = 12;
  for (const p of plots) {
    ctx.fillStyle = p.color;
    ctx.fillRect(W - 120, ly - 7, 8, 2);
    ctx.fillStyle = 'oklch(0.88 0.006 230)';
    ctx.fillText(p.label, W - 108, ly);
    ly += 12;
  }
}

// ---- Mode library item ----
function ModeListItem({ mode, index, isPrimary, onToggle, onSelect, onRemove, selected }) {
  const tag = `(${mode.l},${mode.m})`;
  const hasVSH = [];
  if (mode.amp.r > 0.001) hasVSH.push('R');
  if (mode.amp.s > 0.001) hasVSH.push('S');
  if (mode.amp.t > 0.001) hasVSH.push('T');
  return (
    <div className={`mode-item ${mode.active ? 'on' : 'ghost'} ${selected ? 'selected' : ''}`}
         onClick={() => onSelect(index)}
         style={{cursor:'pointer', borderColor: selected ? 'var(--accent-cy)' : undefined}}>
      <span className="mode-tag">{tag}</span>
      <div>
        <div className="mode-desc" style={{color:'var(--ink-95)', fontSize:11, marginBottom:1}}>
          {mode.name || describeMode(mode.l, mode.m)}
        </div>
        <div className="mode-desc">{hasVSH.join(' + ') || '—'} · P={mode.period.toFixed(2)}d</div>
      </div>
      <span className="mode-num">
        {(mode.amp.r + mode.amp.s + mode.amp.t).toFixed(3)}
      </span>
      <input type="checkbox"
             checked={mode.active}
             onClick={e => e.stopPropagation()}
             onChange={() => onToggle(index)}
             style={{accentColor: 'var(--accent-cy)'}} />
    </div>
  );
}

function describeMode(l, m) {
  if (l === 0 && m === 0) return 'Radial breathing';
  if (l === 1 && m === 0) return 'Dipole (axial)';
  if (l === 1 && Math.abs(m) === 1) return 'Dipole (equatorial)';
  if (l === 2 && m === 0) return 'Quadrupole (axial)';
  if (l === 2 && Math.abs(m) === 2) return 'Sectoral quadrupole';
  if (l === 2) return 'Quadrupole (tesseral)';
  if (l === 3) return 'Octupole';
  if (l === 4) return 'Hexadecapole';
  if (l >= 5) return `l=${l} high-order mode`;
  return `l=${l}, m=${m}`;
}

Object.assign(window, {
  LightCurve, FourierPanel, ModeListItem, describeMode,
  computeLightCurve,
});
