// app.jsx — main application shell

const { useState, useEffect, useMemo, useRef } = React;

// ---- Presets based on real stellar pulsators ----
const PRESETS = {
  radial: {
    name: 'Classical Cepheid',
    meta: 'l=0 · p-mode · 5.4d',
    modes: [{
      id: 'c1', name: 'Fundamental radial', l: 0, m: 0,
      period: 5.4, amp: {r: 0.08, s: 0, t: 0}, phase: {r: 0, s: 0, t: 0},
      tiltAxis: [0,0,1], tiltAngle: 0, active: true,
    }],
  },
  rrlyr: {
    name: 'RR Lyrae',
    meta: 'l=0 + 1st overtone · 0.57d',
    modes: [
      { id: 'r1', name: 'Fundamental', l: 0, m: 0, period: 0.57,
        amp: {r: 0.10, s: 0, t: 0}, phase: {r: 0, s: 0, t: 0},
        tiltAxis: [0,0,1], tiltAngle: 0, active: true },
      { id: 'r2', name: '1st overtone', l: 0, m: 0, period: 0.42,
        amp: {r: 0.03, s: 0, t: 0}, phase: {r: 1.2, s: 0, t: 0},
        tiltAxis: [0,0,1], tiltAngle: 0, active: true },
    ],
  },
  dipole: {
    name: 'roAp dipole',
    meta: 'l=1, m=0 · tilted · 7min',
    modes: [{
      id: 'd1', name: 'Dipole p-mode', l: 1, m: 0, period: 0.005,
      amp: {r: 0.04, s: 0.02, t: 0}, phase: {r: 0, s: Math.PI/2, t: 0},
      tiltAxis: [1, 0, 0.3], tiltAngle: 0.7, active: true,
    }],
  },
  sectoral: {
    name: 'γ Dor sectoral',
    meta: 'l=2, m=2 · g-mode',
    modes: [{
      id: 's1', name: 'Sectoral quadrupole', l: 2, m: 2, period: 1.2,
      amp: {r: 0.015, s: 0.05, t: 0}, phase: {r: 0, s: 0, t: 0},
      tiltAxis: [0, 0, 1], tiltAngle: 0, active: true,
    }],
  },
  toroidal: {
    name: 'r-mode (toroidal)',
    meta: 'l=3, m=2 · pure toroidal',
    modes: [{
      id: 't1', name: 'Toroidal r-mode', l: 3, m: 2, period: 0.8,
      amp: {r: 0, s: 0, t: 0.06}, phase: {r: 0, s: 0, t: 0},
      tiltAxis: [0, 0, 1], tiltAngle: 0, active: true,
    }],
  },
  highl: {
    name: 'SPB high-degree',
    meta: 'l=4, m=-2 · multi-mode',
    modes: [
      { id: 'h1', name: 'Principal', l: 4, m: 2, period: 1.1,
        amp: {r: 0.02, s: 0.04, t: 0.01}, phase: {r: 0, s: 0.4, t: 1.0},
        tiltAxis: [0,0,1], tiltAngle: 0, active: true },
      { id: 'h2', name: 'Beat mode', l: 3, m: 1, period: 1.35,
        amp: {r: 0.015, s: 0.03, t: 0}, phase: {r: 0.7, s: 0, t: 0},
        tiltAxis: [0,0,1], tiltAngle: 0, active: true },
    ],
  },
};

const ICONS = {
  play:    <svg width="11" height="11" viewBox="0 0 11 11"><path d="M2 1 L9 5.5 L2 10 Z" fill="currentColor"/></svg>,
  pause:   <svg width="11" height="11" viewBox="0 0 11 11"><rect x="2" y="1.5" width="2.5" height="8" fill="currentColor"/><rect x="6.5" y="1.5" width="2.5" height="8" fill="currentColor"/></svg>,
  reset:   <svg width="11" height="11" viewBox="0 0 11 11"><path d="M5.5 2 A3.5 3.5 0 1 0 9 5.5" fill="none" stroke="currentColor" strokeWidth="1.2"/><path d="M9 2 L9 5 L6 5" fill="none" stroke="currentColor" strokeWidth="1.2"/></svg>,
  dot:     <svg width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="currentColor"/></svg>,
};

// ---- View state ----
function defaultMode(id = 'm1', l = 2, m = 2) {
  return {
    id, name: describeMode(l, m), l, m,
    period: 1.0,
    amp:   { r: 0.03, s: 0.05, t: 0 },
    phase: { r: 0, s: 0, t: 0 },
    tiltAxis: [0, 0, 1], tiltAngle: 0,
    active: true,
  };
}

function App() {
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(1); // days per second
  const [modes, setModes] = useState([defaultMode('m1', 2, 2)]);
  const [selectedMode, setSelectedMode] = useState(0);
  const [colorMode, setColorMode] = useState('radial'); // radial | los | temperature
  const [showWireframe, setShowWireframe] = useState(false);
  const [showVectors, setShowVectors] = useState(false);
  const [showAxis, setShowAxis] = useState(true);
  const [rotSpeed, setRotSpeed] = useState(0.3); // star rotation, rad/day
  const [inclination, setInclination] = useState(Math.PI / 2); // π/2 = equator-on, 0 = pole-on
  const [activePreset, setActivePreset] = useState(null);
  const [viewSize, setViewSize] = useState({ w: 640, h: 520 });
  const [fourierSize, setFourierSize] = useState({ w: 300, h: 220 });
  const [lcSize, setLcSize] = useState({ w: 300, h: 220 });
  const [editMode, setEditMode] = useState(false);

  // localStorage persistence for time
  useEffect(() => {
    const saved = localStorage.getItem('pulsation_time');
    if (saved) setTime(parseFloat(saved) || 0);
  }, []);
  useEffect(() => {
    localStorage.setItem('pulsation_time', String(time));
  }, [time]);

  // Animation loop
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf;
    const tick = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      setTime(t => t + dt * speed);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  // Size observers
  const centerRef = useRef(null);
  const lcRef = useRef(null);
  const fouRef = useRef(null);
  useEffect(() => {
    const ro = new ResizeObserver(entries => {
      for (const e of entries) {
        if (e.target === centerRef.current) {
          setViewSize({ w: Math.max(200, e.contentRect.width), h: Math.max(200, e.contentRect.height) });
        } else if (e.target === lcRef.current) {
          setLcSize({ w: Math.max(200, e.contentRect.width), h: Math.max(160, e.contentRect.height) });
        } else if (e.target === fouRef.current) {
          setFourierSize({ w: Math.max(200, e.contentRect.width), h: Math.max(160, e.contentRect.height) });
        }
      }
    });
    if (centerRef.current) ro.observe(centerRef.current);
    if (lcRef.current) ro.observe(lcRef.current);
    if (fouRef.current) ro.observe(fouRef.current);
    return () => ro.disconnect();
  }, []);

  const primary = modes[selectedMode] || modes[0];

  const updatePrimary = (patch) => {
    setModes(ms => ms.map((m, i) => i === selectedMode ? { ...m, ...patch, amp: {...m.amp, ...(patch.amp||{})}, phase: {...m.phase, ...(patch.phase||{})} } : m));
    setActivePreset(null);
  };

  const applyPreset = (key) => {
    const p = PRESETS[key];
    if (!p) return;
    setModes(p.modes.map(m => ({...m, amp: {...m.amp}, phase: {...m.phase}, tiltAxis: [...m.tiltAxis]})));
    setSelectedMode(0);
    setActivePreset(key);
  };

  const addMode = () => {
    const id = 'm' + Date.now();
    setModes(ms => [...ms, defaultMode(id, 2, 1)]);
    setSelectedMode(modes.length);
  };

  const removeMode = (i) => {
    setModes(ms => ms.length > 1 ? ms.filter((_, j) => j !== i) : ms);
    setSelectedMode(0);
  };

  const toggleMode = (i) => {
    setModes(ms => ms.map((m, j) => j === i ? { ...m, active: !m.active } : m));
  };

  const setPrimaryLM = (l, m) => {
    setModes(ms => ms.map((md, i) => i === selectedMode ? {...md, l, m, name: describeMode(l, m)} : md));
    setActivePreset(null);
  };

  const viewState = {
    l: primary.l, m: primary.m,
    time, modes,
    rotInc: rotSpeed * time * 0.5,
    rotSpeed,
    inclination,
    colorMode, showWireframe, showVectors, showAxis,
  };

  // Edit mode messaging
  useEffect(() => {
    const onMsg = (e) => {
      const d = e.data || {};
      if (d.type === '__activate_edit_mode') setEditMode(true);
      else if (d.type === '__deactivate_edit_mode') setEditMode(false);
    };
    window.addEventListener('message', onMsg);
    window.parent.postMessage({type: '__edit_mode_available'}, '*');
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // -----------------------------------------------------------------
  // Observables
  const obs = useMemo(() => {
    const active = modes.filter(m => m.active);
    let dR = 0, dRms = 0;
    for (const md of active) {
      const w = (2*Math.PI)/md.period;
      dR += md.amp.r * Math.cos(w*time + md.phase.r);
      dRms += md.amp.r * md.amp.r;
    }
    const ampRms = Math.sqrt(dRms);
    // Approx flux change in mag: -2.5 log10(1 + dR*3)   rough
    const dmag = -2.5 * Math.log10(Math.max(1e-6, 1 + dR*2.3));
    // Doppler surface velocity (approximate from radial amp derivative and rotation)
    let vPuls = 0;
    for (const md of active) {
      const w = (2*Math.PI)/md.period;
      vPuls += -md.amp.r * w * Math.sin(w*time + md.phase.r);
    }
    // stellar radius in solar radii; fiducial 1.0 R_sun; 1 solRad/day = 8.05 km/s (SPICE constant)
    const vPulsKms = vPuls * 8.05;
    const vRotKms = rotSpeed * 8.05 * Math.sin(inclination); // at equator, projected
    return {
      radius: (1.0 + dR).toFixed(4),
      dmag: dmag.toFixed(4),
      vPuls: vPulsKms.toFixed(2),
      vRot: vRotKms.toFixed(2),
      ampRms: ampRms.toFixed(3),
      dR: dR.toFixed(4),
    };
  }, [modes, time, rotSpeed, inclination]);

  return (
    <div className="app">
      {/* Top bar */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"></span>
          <span className="brand-title">Pulsation Lab</span>
          <span className="brand-sub">VSH · l/m modes · Fourier</span>
        </div>
        <div className="topbar-meta">
          <span><b>MODEL</b> · Icosphere k=3 · 642 vertices · 1280 faces</span>
          <span><b>ENGINE</b> · ξ = a_r R_lm + a_s S_lm + a_t T_lm</span>
          <span><b>REF</b> · SPICE stellar pulsations</span>
        </div>
        <div className="topbar-actions">
          <button className="btn ghost" onClick={() => setTime(0)}>Reset t</button>
          <button className="btn primary">Export mode stack</button>
        </div>
      </header>

      {/* Main grid */}
      <div className="main">
        {/* ---------- LEFT PANEL ---------- */}
        <aside className="pane pane-left scroll-y">
          <div className="section">
            <div className="section-head">
              <span className="section-title"><span className="num">01</span>Preset library</span>
              <span className="section-meta">{Object.keys(PRESETS).length}</span>
            </div>
            <div className="presets">
              {Object.entries(PRESETS).map(([key, p]) => (
                <button key={key}
                        className={`preset ${activePreset === key ? 'on' : ''}`}
                        onClick={() => applyPreset(key)}>
                  <div className="preset-name">{p.name}</div>
                  <div className="preset-meta">{p.meta}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="section">
            <div className="section-head">
              <span className="section-title"><span className="num">02</span>Spherical harmonic (l, m)</span>
              <span className="section-meta mono">l={primary.l} · m={primary.m}</span>
            </div>
            <LMGrid l={primary.l} m={primary.m} onSelect={setPrimaryLM} />
          </div>

          <div className="section">
            <div className="section-head">
              <span className="section-title"><span className="num">03</span>Mode axis tilt</span>
              <span className="section-meta mono">β = {(primary.tiltAngle * 180/Math.PI).toFixed(0)}°</span>
            </div>
            <div className="slider-row">
              <span className="row-label">Tilt β</span>
              <input type="range" min="0" max={Math.PI} step="0.01"
                     className="slider"
                     value={primary.tiltAngle}
                     onChange={e => updatePrimary({ tiltAngle: parseFloat(e.target.value) })} />
              <span className="row-value">{(primary.tiltAngle * 180/Math.PI).toFixed(0)}°</span>
            </div>
            <div className="slider-row">
              <span className="row-label">Axis φ</span>
              <input type="range" min="-3.14" max="3.14" step="0.01"
                     className="slider"
                     value={Math.atan2(primary.tiltAxis[1], primary.tiltAxis[0])}
                     onChange={e => {
                       const p = parseFloat(e.target.value);
                       updatePrimary({ tiltAxis: [Math.cos(p), Math.sin(p), primary.tiltAxis[2]] });
                     }} />
              <span className="row-value">{Math.round(Math.atan2(primary.tiltAxis[1], primary.tiltAxis[0])*180/Math.PI)}°</span>
            </div>
            <p className="dim mono" style={{fontSize:10, marginTop:8, lineHeight:1.5}}>
              The pulsation axis can differ from the rotation axis — the oblique pulsator scenario
              observed in roAp stars.
            </p>
          </div>
        </aside>

        {/* ---------- CENTER ---------- */}
        <section className="pane pane-center">
          <div className="center-top" ref={centerRef}>
            <StarView viewState={viewState} width={viewSize.w} height={viewSize.h} />
            <div className="viewport-overlay">
              <div className="vp-chip vp-tl">
                <div><span className="chip-k">MODE</span> <b>Y<sub>{primary.l}</sub><sup>{primary.m}</sup></b></div>
                <div><span className="chip-k">P</span> <span className="chip-v">{primary.period.toFixed(3)}</span> <span className="chip-k">d</span></div>
                <div><span className="chip-k">t</span> <span className="chip-v">{time.toFixed(3)}</span> <span className="chip-k">d · φ={((time/primary.period) % 1).toFixed(2)}</span></div>
                <div style={{marginTop:4}}><span className="chip-k">i</span> <span className="chip-v">{(inclination*180/Math.PI).toFixed(0)}°</span> <span className="chip-k">{
                  inclination < 0.2 ? '· pole-on' :
                  Math.abs(inclination - Math.PI/2) < 0.1 ? '· equator-on' :
                  inclination > Math.PI - 0.2 ? '· south pole' :
                  inclination < Math.PI/2 ? '· N hemi' : '· S hemi'
                }</span></div>
              </div>
              <div className="vp-chip vp-tr">
                <div style={{marginBottom:6}}><span className="chip-k">SURFACE</span> <b>{colorMode}</b></div>
                <div className="toggle-group" style={{display:'flex'}}>
                  <button className={colorMode==='radial'?'on':''} onClick={()=>setColorMode('radial')}>Y_l^m</button>
                  <button className={colorMode==='los'?'on':''} onClick={()=>setColorMode('los')}>v_los</button>
                  <button className={colorMode==='temperature'?'on':''} onClick={()=>setColorMode('temperature')}>T_eff</button>
                </div>
              </div>
              <div className="vp-chip vp-bl">
                <div className="vp-legend">
                  <span style={{color:'oklch(0.78 0.14 200)'}}>‹ receding</span>
                  <span className="vp-legend-bar"></span>
                  <span style={{color:'oklch(0.78 0.14 60)'}}>approaching ›</span>
                </div>
              </div>
              <div className="vp-chip vp-br" style={{display:'flex', gap: 6, padding:'5px 6px'}}>
                <button className={`icbtn ${showWireframe?'on':''}`} onClick={()=>setShowWireframe(x=>!x)} title="Mesh">
                  <svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 6 L11 6 M6 1 L6 11 M2.5 2.5 L9.5 9.5 M2.5 9.5 L9.5 2.5" stroke="currentColor" strokeWidth="1" fill="none"/></svg>
                </button>
                <button className={`icbtn ${showVectors?'on':''}`} onClick={()=>setShowVectors(x=>!x)} title="Velocity vectors">
                  <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 10 L10 2 M10 2 L7 2 M10 2 L10 5" stroke="currentColor" strokeWidth="1.2" fill="none"/></svg>
                </button>
                <button className={`icbtn ${showAxis?'on':''}`} onClick={()=>setShowAxis(x=>!x)} title="Rotation axis">
                  <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 1 L6 11" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2"/></svg>
                </button>
              </div>
            </div>
          </div>

          {/* Observables strip */}
          <div className="obs-strip">
            <div className="obs-card">
              <div className="obs-k">R(t) / R₀</div>
              <div className="obs-v">{obs.radius}<span className="unit">R☉</span></div>
              <div className={`obs-delta ${parseFloat(obs.dR)>0?'up':'dn'}`}>Δ {obs.dR}</div>
            </div>
            <div className="obs-card">
              <div className="obs-k">Δ magnitude</div>
              <div className="obs-v">{obs.dmag}<span className="unit">mag</span></div>
              <div className="obs-delta">sum over {modes.filter(m=>m.active).length} mode{modes.filter(m=>m.active).length!==1?'s':''}</div>
            </div>
            <div className="obs-card">
              <div className="obs-k">v_puls (dR/dt)</div>
              <div className="obs-v">{obs.vPuls}<span className="unit">km/s</span></div>
              <div className="obs-delta">radial velocity curve</div>
            </div>
            <div className="obs-card">
              <div className="obs-k">v_rot · sin i</div>
              <div className="obs-v">{obs.vRot}<span className="unit">km/s</span></div>
              <div className="obs-delta">equatorial @ 1 R☉</div>
            </div>
          </div>
        </section>

        {/* ---------- RIGHT PANEL ---------- */}
        <aside className="pane pane-right scroll-y">
          <div className="section">
            <div className="section-head">
              <span className="section-title"><span className="num">04</span>VSH amplitudes</span>
              <span className="section-meta mono">a_r · a_s · a_t</span>
            </div>
            <div className="vsh-chips">
              <div className={`vsh-chip ${primary.amp.r > 0.001 ? 'on' : ''}`}>
                <div className="vsh-name">R · radial</div>
                <div className="vsh-val">{primary.amp.r.toFixed(3)}</div>
              </div>
              <div className={`vsh-chip ${primary.amp.s > 0.001 ? 'on' : ''}`}>
                <div className="vsh-name">S · spher.</div>
                <div className="vsh-val">{primary.amp.s.toFixed(3)}</div>
              </div>
              <div className={`vsh-chip ${primary.amp.t > 0.001 ? 'on' : ''}`}>
                <div className="vsh-name">T · toroid.</div>
                <div className="vsh-val">{primary.amp.t.toFixed(3)}</div>
              </div>
            </div>
            <div className="slider-row">
              <span className="row-label">a_r</span>
              <input type="range" min="0" max="0.15" step="0.001"
                     className="slider"
                     value={primary.amp.r}
                     onChange={e => updatePrimary({ amp: {r: parseFloat(e.target.value)} })} />
              <span className="row-value">{primary.amp.r.toFixed(3)}</span>
            </div>
            <div className="slider-row">
              <span className="row-label">a_s</span>
              <input type="range" min="0" max="0.15" step="0.001"
                     className="slider am"
                     value={primary.amp.s}
                     onChange={e => updatePrimary({ amp: {s: parseFloat(e.target.value)} })} />
              <span className="row-value">{primary.amp.s.toFixed(3)}</span>
            </div>
            <div className="slider-row">
              <span className="row-label">a_t</span>
              <input type="range" min="0" max="0.15" step="0.001"
                     className="slider mg"
                     value={primary.amp.t}
                     onChange={e => updatePrimary({ amp: {t: parseFloat(e.target.value)} })} />
              <span className="row-value">{primary.amp.t.toFixed(3)}</span>
            </div>
          </div>

          <div className="section">
            <div className="section-head">
              <span className="section-title"><span className="num">05</span>Fourier period & phase</span>
              <span className="section-meta mono">P = {primary.period.toFixed(3)} d</span>
            </div>
            <div className="slider-row">
              <span className="row-label">Period</span>
              <input type="range" min="0.1" max="10" step="0.01"
                     className="slider"
                     value={primary.period}
                     onChange={e => updatePrimary({ period: parseFloat(e.target.value) })} />
              <span className="row-value">{primary.period.toFixed(2)}d</span>
            </div>
            <div className="slider-row">
              <span className="row-label">φ_r</span>
              <input type="range" min="0" max="6.28" step="0.01"
                     className="slider"
                     value={primary.phase.r}
                     onChange={e => updatePrimary({ phase: {r: parseFloat(e.target.value)} })} />
              <span className="row-value">{(primary.phase.r*180/Math.PI).toFixed(0)}°</span>
            </div>
            <div className="slider-row">
              <span className="row-label">φ_s</span>
              <input type="range" min="0" max="6.28" step="0.01"
                     className="slider am"
                     value={primary.phase.s}
                     onChange={e => updatePrimary({ phase: {s: parseFloat(e.target.value)} })} />
              <span className="row-value">{(primary.phase.s*180/Math.PI).toFixed(0)}°</span>
            </div>
            <div className="slider-row">
              <span className="row-label">φ_t</span>
              <input type="range" min="0" max="6.28" step="0.01"
                     className="slider mg"
                     value={primary.phase.t}
                     onChange={e => updatePrimary({ phase: {t: parseFloat(e.target.value)} })} />
              <span className="row-value">{(primary.phase.t*180/Math.PI).toFixed(0)}°</span>
            </div>
          </div>

          <div className="section">
            <div className="section-head">
              <span className="section-title"><span className="num">06</span>Rotation &amp; viewing geometry</span>
            </div>
            <div className="slider-row">
              <span className="row-label">Ω rot</span>
              <input type="range" min="0" max="3" step="0.01"
                     className="slider"
                     value={rotSpeed}
                     onChange={e => setRotSpeed(parseFloat(e.target.value))} />
              <span className="row-value">{rotSpeed.toFixed(2)}</span>
            </div>
            <div className="slider-row">
              <span className="row-label">incl. i</span>
              <input type="range" min="0" max="3.14159" step="0.01"
                     className="slider"
                     value={inclination}
                     onChange={e => setInclination(parseFloat(e.target.value))} />
              <span className="row-value">{(inclination*180/Math.PI).toFixed(0)}°</span>
            </div>
            <div style={{display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:4, marginTop:6}}>
              {[
                {l:'pole-on', v:0},
                {l:'30°', v:Math.PI/6},
                {l:'60°', v:Math.PI/3},
                {l:'equator', v:Math.PI/2},
                {l:'anti', v:Math.PI},
              ].map(p => (
                <button key={p.l}
                        className="btn ghost"
                        style={{padding:'4px 2px', fontSize:10,
                                fontFamily:'var(--font-mono)',
                                borderColor: Math.abs(inclination-p.v)<0.05 ? 'var(--accent-cy)' : undefined,
                                color: Math.abs(inclination-p.v)<0.05 ? 'var(--accent-cy)' : undefined}}
                        onClick={()=>setInclination(p.v)}>{p.l}</button>
              ))}
            </div>
            <p className="dim mono" style={{fontSize:10, marginTop:8, lineHeight:1.5}}>
              Observer inclination i: 90° = equator-on (max rotational broadening),
              0° = pole-on (v sin i → 0).
            </p>
          </div>

          <div className="section">
            <div className="section-head">
              <span className="section-title"><span className="num">07</span>Mode stack</span>
              <button className="btn ghost" style={{padding:'3px 8px', fontSize:10}} onClick={addMode}>+ add</button>
            </div>
            <div className="mode-list">
              {modes.map((md, i) => (
                <ModeListItem
                  key={md.id}
                  mode={md}
                  index={i}
                  selected={i === selectedMode}
                  onSelect={setSelectedMode}
                  onToggle={toggleMode}
                  onRemove={removeMode}
                />
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Timeline + plots strip */}
      <div>
        <div className="center-bottom" style={{gridTemplateColumns:'1fr 1fr', display:'grid', gap: 1, background:'var(--ink-15)'}}>
          <div className="plot-panel" style={{background:'var(--ink-05)'}}>
            <div className="plot-head">
              <div>
                <div className="plot-title">Light curve</div>
                <div className="plot-sub">Flux proxy · 3 periods trailing · mmag</div>
              </div>
              <div className="plot-sub">φ = {((time / (primary.period||1)) % 1).toFixed(3)}</div>
            </div>
            <div className="plot-canvas-wrap" ref={lcRef} style={{height: 200}}>
              <LightCurve modes={modes} time={time} width={lcSize.w} height={lcSize.h} period={primary.period} />
            </div>
          </div>
          <div className="plot-panel" style={{background:'var(--ink-05)'}}>
            <div className="plot-head">
              <div>
                <div className="plot-title">Fourier amplitudes</div>
                <div className="plot-sub">a_r(t)  ·  a_s(t)  ·  a_t(t)  —  2 periods</div>
              </div>
              <div className="plot-sub">ω = 2π/P = {(2*Math.PI/primary.period).toFixed(3)} rad/d</div>
            </div>
            <div className="plot-canvas-wrap" ref={fouRef} style={{height: 200}}>
              <FourierPanel mode={primary} width={fourierSize.w} height={fourierSize.h} />
            </div>
          </div>
        </div>

        {/* Transport */}
        <div className="timeline">
          <div className="timeline-head">
            <div className="timeline-transport">
              <button className="play-btn" onClick={() => setPlaying(p => !p)}>
                {playing ? ICONS.pause : ICONS.play}
              </button>
              <span style={{color:'var(--ink-95)', fontSize: 12, fontFamily: 'var(--font-mono)'}}>
                t = <b>{time.toFixed(3)}</b> d · φ = <b>{((time / (primary.period||1)) % 1).toFixed(3)}</b>
              </span>
              <div className="toggle-group" style={{marginLeft: 12}}>
                {[0.25, 1, 4, 16].map(s => (
                  <button key={s} className={speed === s ? 'on' : ''} onClick={() => setSpeed(s)}>
                    {s}×
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span>Timebase · days · <b>{(10 * speed).toFixed(1)}d / 10s</b></span>
            </div>
          </div>
          <input type="range" className="scrubber"
                 min="0" max={Math.max(10, primary.period * 4)} step="0.01"
                 value={time % Math.max(10, primary.period * 4)}
                 onChange={e => setTime(parseFloat(e.target.value))} />
          <div style={{display:'flex', justifyContent:'space-between', fontFamily:'var(--font-mono)', fontSize:9, color:'var(--ink-40)', letterSpacing:'0.08em', textTransform:'uppercase'}}>
            <span>0d</span>
            <span>{(Math.max(10, primary.period * 4)/2).toFixed(2)}d</span>
            <span>{Math.max(10, primary.period * 4).toFixed(2)}d</span>
          </div>
        </div>
      </div>

      <footer className="footer">
        <span>Pulsation Lab · interactive visualization of vector-spherical-harmonic pulsation modes</span>
        <span><b>Reference</b> · spice.models.mesh_transform.add_pulsation() / evaluate_pulsations()</span>
      </footer>

      {editMode && <TweaksPanel
        rotSpeed={rotSpeed} setRotSpeed={setRotSpeed}
        speed={speed} setSpeed={setSpeed}
        showWireframe={showWireframe} setShowWireframe={setShowWireframe}
        showAxis={showAxis} setShowAxis={setShowAxis}
        showVectors={showVectors} setShowVectors={setShowVectors}
        colorMode={colorMode} setColorMode={setColorMode}
      />}
    </div>
  );
}

// ---- (l, m) grid picker ----
function LMGrid({ l: curL, m: curM, onSelect }) {
  const L_MAX = 4;
  return (
    <div>
      <div className="lm-axis">
        <div className="corner"></div>
        {[-2,-1,0,1,2].map(mm => <div key={mm}>m={mm}</div>)}
      </div>
      {[0,1,2,3,4].map(l => (
        <div key={l} className="lm-axis" style={{marginTop: 3}}>
          <div className="lm-rowlabel">l={l}</div>
          {[-2,-1,0,1,2].map(mm => {
            const valid = Math.abs(mm) <= l;
            const on = l === curL && mm === curM;
            return (
              <div key={mm}
                   className={`mode-cell ${on?'on':''}`}
                   style={{opacity: valid?1:0.15, pointerEvents: valid?'auto':'none'}}
                   onClick={() => valid && onSelect(l, mm)}>
                {valid && <HarmonicThumb l={l} m={mm} size={44} />}
                <span className="mode-label">{l},{mm}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function TweaksPanel({ rotSpeed, setRotSpeed, speed, setSpeed, showWireframe, setShowWireframe, showAxis, setShowAxis, showVectors, setShowVectors, colorMode, setColorMode }) {
  return (
    <div className="tweaks-panel">
      <h4>Tweaks</h4>
      <div className="slider-row">
        <span className="row-label">Speed</span>
        <input type="range" min="0.1" max="8" step="0.1" className="slider"
               value={speed} onChange={e=>setSpeed(parseFloat(e.target.value))} />
        <span className="row-value">{speed.toFixed(1)}×</span>
      </div>
      <div className="slider-row">
        <span className="row-label">Rotation</span>
        <input type="range" min="0" max="3" step="0.01" className="slider"
               value={rotSpeed} onChange={e=>setRotSpeed(parseFloat(e.target.value))} />
        <span className="row-value">{rotSpeed.toFixed(2)}</span>
      </div>
      <div className="hairline"></div>
      <div style={{display:'flex', flexWrap:'wrap', gap:6}}>
        <button className={`btn ${showWireframe?'primary':''}`} onClick={()=>setShowWireframe(x=>!x)}>Wireframe</button>
        <button className={`btn ${showAxis?'primary':''}`} onClick={()=>setShowAxis(x=>!x)}>Axis</button>
        <button className={`btn ${showVectors?'primary':''}`} onClick={()=>setShowVectors(x=>!x)}>Vectors</button>
      </div>
      <div className="field-label" style={{marginTop:10}}><span>Surface color</span></div>
      <div className="toggle-group" style={{width:'100%', display:'grid', gridTemplateColumns:'repeat(3,1fr)'}}>
        {['radial','los','temperature'].map(c =>
          <button key={c} className={colorMode===c?'on':''} onClick={()=>setColorMode(c)}>{c}</button>)}
      </div>
    </div>
  );
}

// Tweakable defaults — edit-mode rewrites these
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "rotSpeed": 0.3,
  "speed": 1.0,
  "showWireframe": false,
  "showAxis": true,
  "colorMode": "radial"
}/*EDITMODE-END*/;

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
