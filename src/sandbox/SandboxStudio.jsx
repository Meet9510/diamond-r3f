import React, { useMemo, useRef, useState } from 'react';
import SandboxEngine, { SANDBOX_CAMERA_VIEWS } from './SandboxEngine.jsx';
import { SANDBOX_GEM_PALETTE } from './SandboxDiamondShader.js';
import { SANDBOX_GEM_CUTS, SANDBOX_RING_DESIGNS, SANDBOX_METALS } from './SandboxJewelryDesigns.js';
import { SANDBOX_STAGES, SANDBOX_HDRI_LIST } from './SandboxStages3D.js';
import './sandbox.css';

const ASPECT_STYLES = {
  '1:1': { width: 'min(72%, 520px)', aspectRatio: '1 / 1' },
  '4:5': { width: 'min(58%, 440px)', aspectRatio: '4 / 5' },
  '16:9': { width: 'min(86%, 760px)', aspectRatio: '16 / 9' },
};

export default function SandboxStudio() {
  const engineRef = useRef(null);

  const [leftTab, setLeftTab] = useState('designs');
  const [rightTab, setRightTab] = useState('stages');

  const [designId, setDesignId] = useState('cathedral-solitaire');
  const [gemCutId, setGemCutId] = useState('radiant');
  const [primaryGemId, setPrimaryGemId] = useState('d-if-royal');
  const [accentGemId, setAccentGemId] = useState('d-if-royal');
  const [editTarget, setEditTarget] = useState('primary'); // 'primary' | 'accent'
  const [gemCat, setGemCat] = useState('All');
  const [metalId, setMetalId] = useState('platinum');
  const [ringOrientation, setRingOrientation] = useState('standing');

  const [stageId, setStageId] = useState('silk-travertine');
  const [hdriId, setHdriId] = useState('studio-018');
  const [showProps, setShowProps] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [worldLockedGems, setWorldLockedGems] = useState(true);
  const [causticsEnabled, setCausticsEnabled] = useState(true);
  const [waveAnimate, setWaveAnimate] = useState(true);
  const [aspect, setAspect] = useState('free');
  const [snapshots, setSnapshots] = useState([]);
  const [activeLightbox, setActiveLightbox] = useState(null);
  const [statusMsg, setStatusMsg] = useState('Sandbox Ready');

  const [opticalParams, setOpticalParams] = useState({
    dispersion: 0.018,
    fireBoost: 1.32,
    contrastBias: 0.14,
    gemIntensity: 1.58,
  });

  const activeStageSpec = useMemo(
    () => SANDBOX_STAGES.find((s) => s.id === stageId) || SANDBOX_STAGES[0],
    [stageId]
  );

  const [lightParams, setLightParams] = useState({
    sunAzimuth: 38,
    sunElevation: 42,
    sunIntensity: 2.8,
    sunColor: '#ffe9c6',
    fillIntensity: 0.85,
    rimIntensity: 1.85,
    sparkleIntensity: 2.5,
    envRotation: 0.0,
  });

  const [postParams, setPostParams] = useState({
    dofEnabled: true,
    bokehBlur: 0.55,
    focusRange: 1.45,
    bloomEnabled: true,
    bloomStrength: 0.24,
    bloomThreshold: 1.68,
    bloomRadius: 0.36,
    exposure: 1.06,
    contrast: 1.06,
    saturation: 1.04,
    grain: 0.016,
    vignette: 0.20,
  });

  const selectStagePreset = (st) => {
    setStageId(st.id);
    setHdriId(st.hdriId);
    setStatusMsg(`${st.name} · Ready`);
    setLightParams((p) => ({
      ...p,
      sunAzimuth: st.sunAzimuth,
      sunElevation: st.sunElevation,
      sunIntensity: st.sunIntensity,
      sunColor: st.sunColor,
      fillIntensity: st.fillIntensity,
      rimIntensity: st.rimIntensity,
    }));
  };

  const filteredGems = useMemo(() => {
    if (gemCat === 'All') return SANDBOX_GEM_PALETTE;
    return SANDBOX_GEM_PALETTE.filter((g) => g.category === gemCat);
  }, [gemCat]);

  const activeGemSelection = editTarget === 'primary' ? primaryGemId : accentGemId;
  const pickGem = (id) => {
    if (editTarget === 'primary') {
      setPrimaryGemId(id);
    } else {
      setAccentGemId(id);
    }
  };

  const handleSnapshot = async (scale = 1) => {
    setStatusMsg(`Rendering ${scale}x Snapshot...`);
    const snap = await engineRef.current?.captureSnapshot({
      scale,
      aspect,
      label: `${activeStageSpec.name} · ${gemCutId}`,
    });
    if (snap) {
      setSnapshots((prev) => [snap, ...prev].slice(0, 8));
      setStatusMsg(`Captured ${snap.width}x${snap.height}px (${snap.timestamp})`);
    } else {
      setStatusMsg('Snapshot failed');
    }
  };

  const downloadSnap = (snap) => {
    const a = document.createElement('a');
    a.href = snap.url;
    a.download = `aurum-sandbox-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="sb-root">
      {/* Header */}
      <header className="sb-header">
        <div className="sb-brand">
          <span>AURUM STUDIO 3D</span>
          <span className="sb-pill">3D Realism & Photostage Sandbox</span>
          <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 400 }}>{statusMsg}</span>
        </div>
        <div className="sb-header-actions">
          <button className="sb-btn" onClick={() => setAutoRotate((v) => !v)}>
            {autoRotate ? 'Pause Spin' : '360° Spin'}
          </button>
          <button className="sb-btn" onClick={() => setRingOrientation((v) => (v === 'standing' ? 'tilted' : 'standing'))}>
            Pose: {ringOrientation === 'standing' ? 'Standing' : 'Editorial Tilt'}
          </button>
          <button className="sb-btn" onClick={() => handleSnapshot(1)}>Snap 1x</button>
          <button className="sb-btn primary" onClick={() => handleSnapshot(2)}>Snap 2x HD</button>
        </div>
      </header>

      {/* Left Panel: Designs, Cuts, Metals, Diamond Colors & Optics */}
      <aside className="sb-panel">
        <div className="sb-tabs">
          <button className={`sb-tab ${leftTab === 'designs' ? 'active' : ''}`} onClick={() => setLeftTab('designs')}>
            Designs & Cuts
          </button>
          <button className={`sb-tab ${leftTab === 'gems' ? 'active' : ''}`} onClick={() => setLeftTab('gems')}>
            Gems & Optics
          </button>
        </div>

        <div className="sb-scroll">
          {leftTab === 'designs' ? (
            <>
              <div>
                <div className="sb-sec-title"><span>3D Ring Designs ({SANDBOX_RING_DESIGNS.length})</span></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {SANDBOX_RING_DESIGNS.map((d) => (
                    <button
                      key={d.id}
                      className={`sb-card ${designId === d.id ? 'active' : ''}`}
                      onClick={() => setDesignId(d.id)}
                    >
                      <div style={{ fontWeight: 600, marginBottom: 2 }}>{d.name}</div>
                      <div style={{ fontSize: 10.5, color: '#94a3b8' }}>{d.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="sb-sec-title"><span>Faceted Stone Cuts ({SANDBOX_GEM_CUTS.length})</span></div>
                <div className="sb-grid-2">
                  {SANDBOX_GEM_CUTS.map((c) => (
                    <button
                      key={c.id}
                      className={`sb-card ${gemCutId === c.id ? 'active' : ''}`}
                      onClick={() => setGemCutId(c.id)}
                    >
                      <div style={{ fontWeight: 600 }}>{c.name}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="sb-sec-title"><span>Precious Metal Alloy</span></div>
                <div className="sb-grid-2">
                  {SANDBOX_METALS.map((m) => (
                    <button
                      key={m.id}
                      className={`sb-card ${metalId === m.id ? 'active' : ''}`}
                      onClick={() => setMetalId(m.id)}
                      style={{ display: 'flex', alignItems: 'center', gap: 7 }}
                    >
                      <span
                        className="sb-swatch"
                        style={{ width: 16, height: 16, background: m.color, flexShrink: 0 }}
                      />
                      <span style={{ fontSize: 11 }}>{m.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className={`sb-tab ${editTarget === 'primary' ? 'active' : ''}`}
                  onClick={() => setEditTarget('primary')}
                >
                  Center Stone
                </button>
                <button
                  className={`sb-tab ${editTarget === 'accent' ? 'active' : ''}`}
                  onClick={() => setEditTarget('accent')}
                >
                  Accent / Halo
                </button>
              </div>

              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {['All', 'Colorless', 'Fancy Diamond', 'Precious Gem'].map((cat) => (
                  <button
                    key={cat}
                    className="sb-btn"
                    style={{
                      padding: '4px 8px',
                      fontSize: 10.5,
                      background: gemCat === cat ? '#d4af37' : undefined,
                      color: gemCat === cat ? '#0e1015' : undefined,
                    }}
                    onClick={() => setGemCat(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="sb-grid-3">
                {filteredGems.map((g) => (
                  <button
                    key={g.id}
                    className={`sb-gem-chip ${activeGemSelection === g.id ? 'active' : ''}`}
                    onClick={() => pickGem(g.id)}
                    title={`${g.name} · IOR ${g.ior}`}
                  >
                    <div className="sb-swatch" style={{ background: g.gradient }} />
                    <span style={{ lineHeight: 1.15 }}>{g.name}</span>
                  </button>
                ))}
              </div>

              <div className="sb-sec-title"><span>Diamond Physics & Fire</span></div>

              <div className="sb-slider-row">
                <div className="sb-slider-head">
                  <span>5-Band Dispersion</span>
                  <span>{opticalParams.dispersion.toFixed(3)}</span>
                </div>
                <input
                  type="range" min="0" max="0.06" step="0.002"
                  value={opticalParams.dispersion}
                  onChange={(e) => setOpticalParams((p) => ({ ...p, dispersion: parseFloat(e.target.value) }))}
                />
              </div>

              <div className="sb-slider-row">
                <div className="sb-slider-head">
                  <span>Scintillation Peak Fire</span>
                  <span>{opticalParams.fireBoost.toFixed(2)}</span>
                </div>
                <input
                  type="range" min="0.5" max="2.4" step="0.05"
                  value={opticalParams.fireBoost}
                  onChange={(e) => setOpticalParams((p) => ({ ...p, fireBoost: parseFloat(e.target.value) }))}
                />
              </div>

              <div className="sb-slider-row">
                <div className="sb-slider-head">
                  <span>Pavilion Contrast (H&amp;A)</span>
                  <span>{opticalParams.contrastBias.toFixed(2)}</span>
                </div>
                <input
                  type="range" min="0.02" max="0.35" step="0.01"
                  value={opticalParams.contrastBias}
                  onChange={(e) => setOpticalParams((p) => ({ ...p, contrastBias: parseFloat(e.target.value) }))}
                />
              </div>

              <label className="sb-toggle">
                <span>World-Locked Fire (3D Orbit Flicker)</span>
                <input type="checkbox" checked={worldLockedGems} onChange={(e) => setWorldLockedGems(e.target.checked)} />
              </label>

              <label className="sb-toggle">
                <span>Floor Prismatic Caustics</span>
                <input type="checkbox" checked={causticsEnabled} onChange={(e) => setCausticsEnabled(e.target.checked)} />
              </label>
            </>
          )}
        </div>
      </aside>

      {/* Center 3D Viewport */}
      <main className="sb-viewport">
        <SandboxEngine
          ref={engineRef}
          designId={designId}
          gemCutId={gemCutId}
          primaryGemId={primaryGemId}
          accentGemId={accentGemId}
          metalId={metalId}
          stageId={stageId}
          hdriId={hdriId}
          showProps={showProps}
          autoRotate={autoRotate}
          worldLockedGems={worldLockedGems}
          causticsEnabled={causticsEnabled}
          waveAnimate={waveAnimate}
          ringOrientation={ringOrientation}
          opticalParams={opticalParams}
          lightParams={lightParams}
          postParams={postParams}
          onStatusChange={(st) => {
            if (st?.loading) setStatusMsg(`Loading ${st.design}...`);
            else setStatusMsg(`${activeStageSpec.name} · Ready`);
          }}
        />

        {aspect !== 'free' && ASPECT_STYLES[aspect] && (
          <div className="sb-frame-guide" style={ASPECT_STYLES[aspect]} />
        )}

        <div className="sb-cam-bar">
          {SANDBOX_CAMERA_VIEWS.map((v) => (
            <button
              key={v.id}
              className="sb-btn"
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={() => engineRef.current?.setCameraView(v.id)}
            >
              {v.name}
            </button>
          ))}
        </div>

        <div className="sb-snapshots-bar">
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span style={{ fontSize: 10.5, color: '#94a3b8', marginRight: 4 }}>FRAME:</span>
            {['free', '1:1', '4:5', '16:9'].map((ar) => (
              <button
                key={ar}
                className="sb-btn"
                style={{
                  padding: '3px 8px',
                  fontSize: 10.5,
                  background: aspect === ar ? '#d4af37' : undefined,
                  color: aspect === ar ? '#0e1015' : undefined,
                }}
                onClick={() => setAspect(ar)}
              >
                {ar.toUpperCase()}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, display: 'flex', gap: 8, overflowX: 'auto', alignItems: 'center' }}>
            {snapshots.length === 0 ? (
              <span style={{ fontSize: 11, color: '#64748b' }}>
                Click &ldquo;Snap 2x HD&rdquo; to capture photorealistic 3D studio shots with optical DoF &amp; lighting.
              </span>
            ) : (
              snapshots.map((sn, idx) => (
                <div
                  key={idx}
                  className="sb-snap-thumb"
                  title={`${sn.label} (${sn.width}x${sn.height}) — Click to preview / download`}
                  onClick={() => setActiveLightbox(sn)}
                >
                  <img src={sn.url} alt={sn.label} />
                </div>
              ))
            )}
          </div>
        </div>
      </main>

      {/* Right Panel: 3D Stages, HDRI Rooms, Lighting Rig, DoF Bokeh & Post */}
      <aside className="sb-panel right">
        <div className="sb-tabs">
          <button className={`sb-tab ${rightTab === 'stages' ? 'active' : ''}`} onClick={() => setRightTab('stages')}>
            3D Scenes &amp; HDRI
          </button>
          <button className={`sb-tab ${rightTab === 'lighting' ? 'active' : ''}`} onClick={() => setRightTab('lighting')}>
            Lighting &amp; Bokeh
          </button>
        </div>

        <div className="sb-scroll">
          {rightTab === 'stages' ? (
            <>
              <div>
                <div className="sb-sec-title"><span>3D Studio Photostages ({SANDBOX_STAGES.length})</span></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {SANDBOX_STAGES.map((st) => (
                    <button
                      key={st.id}
                      className={`sb-card ${stageId === st.id ? 'active' : ''}`}
                      onClick={() => selectStagePreset(st)}
                    >
                      <div className="sb-stage-thumb" style={{ background: st.thumbGradient }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 600 }}>{st.name}</span>
                        <span style={{ fontSize: 9.5, color: '#f3d27a' }}>{st.badge}</span>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 2 }}>{st.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <label className="sb-toggle">
                <span>3D Pedestal / Cushion Props</span>
                <input type="checkbox" checked={showProps} onChange={(e) => setShowProps(e.target.checked)} />
              </label>

              {stageId === 'wave-silk-stage' && (
                <label className="sb-toggle">
                  <span>Animate Silk Waves</span>
                  <input type="checkbox" checked={waveAnimate} onChange={(e) => setWaveAnimate(e.target.checked)} />
                </label>
              )}

              <div>
                <div className="sb-sec-title"><span>HDRI Lighting Dome</span></div>
                <div className="sb-grid-2">
                  {SANDBOX_HDRI_LIST.map((h) => (
                    <button
                      key={h.id}
                      className={`sb-card ${hdriId === h.id ? 'active' : ''}`}
                      onClick={() => setHdriId(h.id)}
                    >
                      <div style={{ fontWeight: 600, fontSize: 11 }}>{h.name}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="sb-sec-title"><span>3D Sun &amp; Studio Light Rig</span></div>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Key Sun Azimuth</span><span>{lightParams.sunAzimuth}°</span></div>
                <input
                  type="range" min="-180" max="180" step="2"
                  value={lightParams.sunAzimuth}
                  onChange={(e) => setLightParams((p) => ({ ...p, sunAzimuth: Number(e.target.value) }))}
                />
              </div>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Key Sun Elevation</span><span>{lightParams.sunElevation}°</span></div>
                <input
                  type="range" min="12" max="82" step="1"
                  value={lightParams.sunElevation}
                  onChange={(e) => setLightParams((p) => ({ ...p, sunElevation: Number(e.target.value) }))}
                />
              </div>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Sun Intensity</span><span>{lightParams.sunIntensity.toFixed(2)}</span></div>
                <input
                  type="range" min="0" max="5" step="0.1"
                  value={lightParams.sunIntensity}
                  onChange={(e) => setLightParams((p) => ({ ...p, sunIntensity: Number(e.target.value) }))}
                />
              </div>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Rim Backlight</span><span>{lightParams.rimIntensity.toFixed(2)}</span></div>
                <input
                  type="range" min="0" max="4" step="0.1"
                  value={lightParams.rimIntensity}
                  onChange={(e) => setLightParams((p) => ({ ...p, rimIntensity: Number(e.target.value) }))}
                />
              </div>

              <div className="sb-sec-title"><span>Optical Depth of Field (Bokeh)</span></div>

              <label className="sb-toggle">
                <span>Enable 3D Depth-of-Field</span>
                <input
                  type="checkbox"
                  checked={postParams.dofEnabled}
                  onChange={(e) => setPostParams((p) => ({ ...p, dofEnabled: e.target.checked }))}
                />
              </label>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Bokeh Aperture Blur</span><span>{postParams.bokehBlur.toFixed(2)}</span></div>
                <input
                  type="range" min="0" max="1.2" step="0.05"
                  value={postParams.bokehBlur}
                  onChange={(e) => setPostParams((p) => ({ ...p, bokehBlur: Number(e.target.value) }))}
                />
              </div>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Sharp Focus Band</span><span>{postParams.focusRange.toFixed(2)}</span></div>
                <input
                  type="range" min="0.4" max="3.5" step="0.1"
                  value={postParams.focusRange}
                  onChange={(e) => setPostParams((p) => ({ ...p, focusRange: Number(e.target.value) }))}
                />
              </div>

              <div className="sb-sec-title"><span>Diamond Star Glints &amp; Grade</span></div>

              <label className="sb-toggle">
                <span>HDR Specular Glint Bloom</span>
                <input
                  type="checkbox"
                  checked={postParams.bloomEnabled}
                  onChange={(e) => setPostParams((p) => ({ ...p, bloomEnabled: e.target.checked }))}
                />
              </label>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Bloom Strength</span><span>{postParams.bloomStrength.toFixed(2)}</span></div>
                <input
                  type="range" min="0" max="0.7" step="0.02"
                  value={postParams.bloomStrength}
                  onChange={(e) => setPostParams((p) => ({ ...p, bloomStrength: Number(e.target.value) }))}
                />
              </div>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Exposure</span><span>{postParams.exposure.toFixed(2)}</span></div>
                <input
                  type="range" min="0.6" max="1.8" step="0.04"
                  value={postParams.exposure}
                  onChange={(e) => setPostParams((p) => ({ ...p, exposure: Number(e.target.value) }))}
                />
              </div>

              <div className="sb-slider-row">
                <div className="sb-slider-head"><span>Filmic Grain</span><span>{postParams.grain.toFixed(3)}</span></div>
                <input
                  type="range" min="0" max="0.04" step="0.002"
                  value={postParams.grain}
                  onChange={(e) => setPostParams((p) => ({ ...p, grain: Number(e.target.value) }))}
                />
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Lightbox Modal for Captured Snapshots */}
      {activeLightbox && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(5,7,11,0.88)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 999, padding: 24,
          }}
          onClick={() => setActiveLightbox(null)}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: '88vw', maxHeight: '84vh', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
            <img
              src={activeLightbox.url}
              alt={activeLightbox.label}
              style={{ maxWidth: '100%', maxHeight: '74vh', borderRadius: 12, border: '1px solid rgba(255,255,255,0.2)' }}
            />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: '#cbd5e1' }}>
                {activeLightbox.label} · {activeLightbox.width}×{activeLightbox.height}px
              </span>
              <button className="sb-btn primary" onClick={() => downloadSnap(activeLightbox)}>Download PNG</button>
              <button className="sb-btn" onClick={() => setActiveLightbox(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
