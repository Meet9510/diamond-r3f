import React, { useEffect, useState } from 'react'
import { StudioIcon } from './StudioIcons'
import { GEM_PRESETS, GROUND_SHADOW_PRESETS, METAL_PRESETS, WATERMARK_VARIANTS } from '../presets/presets'

const RIGHT_TABS = [
    { id: 'select', label: 'Select', icon: () => <StudioIcon.Select /> },
    { id: 'optics', label: 'Optics', icon: () => <StudioIcon.Optics /> },
    { id: 'post', label: 'Render', icon: () => <StudioIcon.PostFX /> },
    { id: 'system', label: 'Config', icon: () => <StudioIcon.System /> },
]

function Accordion({ title, open, onToggle, children }) {
    return (
        <div className="at-acc">
            <button type="button" className="at-acc-head" onClick={onToggle}>
                <span>{title}</span>
                <span style={{ fontSize: 11, color: 'var(--at-text-muted)' }}>{open ? '▾' : '▸'}</span>
            </button>
            {open && <div className="at-acc-body">{children}</div>}
        </div>
    )
}

function SliderRow({ label, value, min, max, step = 0.01, decimals = 2, onChange }) {
    const val = Number(value ?? min)
    return (
        <div className="at-slider-row">
            <span className="at-row-label">{label}</span>
            <input type="range" className="at-range" min={min} max={max} step={step} value={val} onChange={(e) => onChange(Number(e.target.value))} />
            <input type="number" className="at-num-box" min={min} max={max} step={step} value={Number(val.toFixed(decimals))} onChange={(e) => onChange(Number(e.target.value) || 0)} />
        </div>
    )
}

function CheckRow({ label, checked, onChange }) {
    return (
        <label className="at-row" style={{ cursor: 'pointer' }}>
            <span className="at-row-label">{label}</span>
            <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} />
        </label>
    )
}

function TreeNodeList({ nodes, selectedUuid, onSelect, onToggleVisible, depth = 0 }) {
    if (!nodes?.length) return <div style={{ fontSize: 11.5, color: 'var(--at-text-muted)' }}>No hierarchy loaded yet.</div>
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {nodes.map((node) => (
                <React.Fragment key={node.uuid}>
                    <div
                        className={`at-tree-item ${selectedUuid === node.uuid ? 'selected' : ''}`}
                        style={{ paddingLeft: 6 + depth * 12 }}
                        onClick={() => onSelect?.(node.uuid)}
                    >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <span>{node.isMesh ? (node.category === 'gem' ? '◆' : '●') : '▾'}</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{node.name}</span>
                        </span>
                        <input
                            type="checkbox"
                            checked={node.visible !== false}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => onToggleVisible?.(node.uuid, e.target.checked)}
                            title="Toggle Visibility"
                        />
                    </div>
                    {node.children?.length > 0 && (
                        <TreeNodeList nodes={node.children} selectedUuid={selectedUuid} onSelect={onSelect} onToggleVisible={onToggleVisible} depth={depth + 1} />
                    )}
                </React.Fragment>
            ))}
        </div>
    )
}

export default function AtelierRightPanel({
    activeTab,
    onTabChange,
    onClose,
    pp,
    setPp,
    lighting,
    setLighting,
    autoRotate,
    onToggleAutoRotate,
    cameraViews,
    onSelectCameraView,
    onAddCameraView,
    onDeleteCameraView,
    onAnimateAllViews,
    advanced,
    setAdvanced,
    metalControls,
    setMetalControls,
    selectedMesh,
    selectedGemGroup = [],
    onSelectMeshById,
    onSelectAllSimilarGems,
    onUpdateNodeProps,
    onFocusMesh,
    onPickParent,
    onAutoScaleNode,
    onPivotAction,
    onClearSelection,
    onUpdateMeshCategory,
    hierarchy = [],
    gizmoEnabled,
    gizmoMode,
    gizmoSpace,
    onChangeGizmo,
    pickingOpts,
    onChangePickingOpts,
    showHotspots = true,
    onToggleHotspots,
    exportWatermark = true,
    onToggleExportWatermark,
    watermarkVariant = 'auto',
    onChangeWatermarkVariant,
    dropOptions,
    configurators = { materialVariations: [], switchVariations: [], cameraViews: [] },
    onCreateDefaultConfigurator,
    onApplyVariation,
    onSelectSwitchNode,
    onGemPresetSelect,
    onMetalPresetSelect,
    onGroundPresetSelect,
    activeGroundPreset,
    onBakeShadows,
    animationsState,
    onControlAnimation,
    onRefreshAnimations,
    pluginsList = [],
    onRefreshPlugins,
    onTogglePlugin,
}) {
    const [filterText, setFilterText] = useState('')
    const [openSec, setOpenSec] = useState({
        picker: true,
        hierarchy: false,
        transform: false,
        diamondOptics: true,
        metalPbr: true,
        metalExt: false,
        renderer: true,
        effects: true,
        lights: true,
        ground: false,
        views: true,
        anim: false,
        cfg: true,
        plugins: false,
    })

    useEffect(() => {
        if (activeTab === 'system') {
            onRefreshAnimations?.()
            onRefreshPlugins?.()
        }
    }, [activeTab])

    const toggle = (k) => setOpenSec((p) => ({ ...p, [k]: !p[k] }))
    const setPP = (k, v) => setPp((p) => ({ ...p, [k]: v }))
    const setLgt = (k, v) => setLighting((p) => ({ ...p, [k]: v }))
    const setAdv = (k, v) => setAdvanced((p) => ({ ...p, [k]: v }))
    const setMetal = (k, v) => setMetalControls((p) => ({ ...p, [k]: v }))
    const matches = (t) => !filterText.trim() || t.toLowerCase().includes(filterText.toLowerCase())

    return (
        <aside className="at-widget at-right-widget" aria-label="Inspector Panel">
            <header className="at-drawer-head">
                <h2 className="at-drawer-title">Inspector</h2>
                <button type="button" className="at-arrow-btn" onClick={onClose} title="Collapse Inspector Panel">
                    <StudioIcon.ChevronRight />
                </button>
            </header>

            <nav className="at-right-tabs" aria-label="Inspector Tabs">
                {RIGHT_TABS.map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        className={`at-rtab-btn ${activeTab === t.id ? 'active' : ''}`}
                        onClick={() => onTabChange?.(t.id)}
                    >
                        <span>{t.label}</span>
                    </button>
                ))}
            </nav>

            <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--at-border)' }}>
                <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: 9, top: 9, color: 'var(--at-text-muted)', pointerEvents: 'none' }}>
                        <StudioIcon.Search />
                    </span>
                    <input type="text" className="at-search" placeholder="Filter settings..." value={filterText} onChange={(e) => setFilterText(e.target.value)} />
                </div>
            </div>

            <div className="at-drawer-scroll">
                {activeTab === 'select' && (
                    <>
                        {matches('Selection & Picker') && (
                            <Accordion title="Active Selection & Picker" open={openSec.picker} onToggle={() => toggle('picker')}>
                                <CheckRow label="Viewport Picking" checked={pickingOpts?.enabled !== false} onChange={(v) => onChangePickingOpts?.({ enabled: v })} />
                                <CheckRow label="Auto-Focus" checked={Boolean(pickingOpts?.autoFocus)} onChange={(v) => onChangePickingOpts?.({ autoFocus: v })} />
                                <CheckRow label="Multi-Select" checked={Boolean(pickingOpts?.multiSelectEnabled)} onChange={(v) => onChangePickingOpts?.({ multiSelectEnabled: v })} />
                                <CheckRow label="3D Interactive Hotspots" checked={showHotspots} onChange={(v) => onToggleHotspots?.(v)} />

                                {selectedMesh ? (
                                    <div style={{ borderTop: '1px solid var(--at-border)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 7 }}>
                                        <div className="at-row">
                                            <span style={{ fontWeight: 700, fontSize: 12.5 }}>{selectedMesh.name}</span>
                                            <span className="at-sel-badge">{selectedMesh.category === 'gem' ? 'Diamond' : 'Metal'}</span>
                                        </div>
                                        <div className="at-btn-grid">
                                            <button type="button" className="at-btn" onClick={() => onFocusMesh?.(selectedMesh.uuid)}>Focus</button>
                                            <button type="button" className="at-btn" onClick={() => onPickParent?.(selectedMesh.uuid)}>Parent</button>
                                        </div>
                                        {selectedMesh.category === 'gem' && (
                                            <button type="button" className="at-btn at-btn-primary" onClick={onSelectAllSimilarGems}>
                                                Select Similar ({selectedGemGroup.length || 'group'})
                                            </button>
                                        )}
                                        <CheckRow label="Visible" checked={selectedMesh.visible !== false} onChange={(v) => onUpdateNodeProps?.(selectedMesh.uuid, { visible: v })} />
                                        <CheckRow label="Casts Shadow" checked={selectedMesh.castShadow} onChange={(v) => onUpdateNodeProps?.(selectedMesh.uuid, { castShadow: v })} />
                                        <CheckRow label="Receives Shadow" checked={selectedMesh.receiveShadow} onChange={(v) => onUpdateNodeProps?.(selectedMesh.uuid, { receiveShadow: v })} />

                                        <div className="at-row">
                                            <span className="at-row-label">Name</span>
                                            <input type="text" className="at-num-box" style={{ width: 150, textAlign: 'left', padding: '0 8px' }} value={selectedMesh.name} onChange={(e) => onUpdateNodeProps?.(selectedMesh.uuid, { name: e.target.value })} />
                                        </div>

                                        {['position', 'rotation', 'scale'].map((prop) => {
                                            const vec = selectedMesh[prop] || [0, 0, 0]
                                            return (
                                                <div key={prop}>
                                                    <span className="at-sec-label" style={{ display: 'block', marginBottom: 3 }}>{prop}</span>
                                                    <div className="at-xyz-grid">
                                                        {[0, 1, 2].map((axis) => (
                                                            <input
                                                                key={axis}
                                                                type="number"
                                                                step={prop === 'scale' ? 0.01 : 0.05}
                                                                className="at-xyz-input"
                                                                value={Number((vec[axis] ?? 0).toFixed(4))}
                                                                onChange={(e) => {
                                                                    const next = [...vec]
                                                                    next[axis] = Number(e.target.value) || 0
                                                                    onUpdateNodeProps?.(selectedMesh.uuid, { [prop]: next })
                                                                }}
                                                            />
                                                        ))}
                                                    </div>
                                                </div>
                                            )
                                        })}

                                        <div className="at-btn-grid">
                                            <button type="button" className={`at-btn ${selectedMesh.category === 'gem' ? 'active' : ''}`} onClick={() => onUpdateMeshCategory?.(selectedMesh.uuid, 'gem')}>Mark Diamond</button>
                                            <button type="button" className={`at-btn ${selectedMesh.category === 'metal' ? 'active' : ''}`} onClick={() => onUpdateMeshCategory?.(selectedMesh.uuid, 'metal')}>Mark Metal</button>
                                        </div>
                                        <div className="at-btn-grid">
                                            <button type="button" className="at-btn" onClick={() => onAutoScaleNode?.(selectedMesh.uuid, dropOptions?.autoScaleRadius || 2)}>Auto Scale</button>
                                            <button type="button" className="at-btn" onClick={onClearSelection}>Deselect</button>
                                        </div>
                                    </div>
                                ) : (
                                    <div style={{ fontSize: 11.5, color: 'var(--at-text-muted)' }}>
                                        Click or tap any diamond or metal part on the 3D piece to inspect it.
                                    </div>
                                )}
                            </Accordion>
                        )}

                        {matches('Transform Gizmo Pivot') && (
                            <Accordion title="Transform & Pivot" open={openSec.transform} onToggle={() => toggle('transform')}>
                                <CheckRow label="Show 3D Gizmo" checked={gizmoEnabled} onChange={(v) => onChangeGizmo?.({ enabled: v })} />
                                <div className="at-segmented">
                                    {['translate', 'rotate', 'scale'].map((m) => (
                                        <button key={m} type="button" className={`at-seg-btn ${gizmoMode === m ? 'active' : ''}`} onClick={() => onChangeGizmo?.({ mode: m, enabled: true })}>
                                            {m === 'translate' ? 'Move' : m === 'rotate' ? 'Rotate' : 'Scale'}
                                        </button>
                                    ))}
                                </div>
                                <div className="at-btn-grid">
                                    <button type="button" className="at-btn" disabled={!selectedMesh} onClick={() => onPivotAction?.(selectedMesh.uuid, 'center')}>Pivot Center</button>
                                    <button type="button" className="at-btn" disabled={!selectedMesh} onClick={() => onPivotAction?.(selectedMesh.uuid, 'bottom')}>Pivot Bottom</button>
                                </div>
                            </Accordion>
                        )}

                        {matches('Scene Hierarchy') && (
                            <Accordion title="Scene Tree" open={openSec.hierarchy} onToggle={() => toggle('hierarchy')}>
                                <TreeNodeList nodes={hierarchy} selectedUuid={selectedMesh?.uuid} onSelect={(uuid) => onSelectMeshById?.(uuid)} onToggleVisible={(uuid, vis) => onUpdateNodeProps?.(uuid, { visible: vis })} />
                            </Accordion>
                        )}
                    </>
                )}

                {activeTab === 'optics' && (
                    <>
                        {matches('Diamond Optics Fire') && (
                            <Accordion title="Diamond Optics" open={openSec.diamondOptics} onToggle={() => toggle('diamondOptics')}>
                                <SliderRow label="IOR" value={advanced.ior} min={1.0} max={3.5} step={0.01} onChange={(v) => setAdv('ior', v)} />
                                <SliderRow label="Dispersion" value={advanced.dispersion} min={0} max={0.1} step={0.001} decimals={3} onChange={(v) => setAdv('dispersion', v)} />
                                <SliderRow label="Ray Bounces" value={advanced.bounces} min={1} max={16} step={1} decimals={0} onChange={(v) => setAdv('bounces', v)} />
                                <SliderRow label="Reflectivity" value={advanced.reflectivity} min={0} max={2} step={0.01} onChange={(v) => setAdv('reflectivity', v)} />
                                <SliderRow label="Transmission" value={advanced.transmission} min={0} max={1} step={0.01} onChange={(v) => setAdv('transmission', v)} />
                                <SliderRow label="Absorption" value={advanced.absorption} min={0} max={30} step={0.05} onChange={(v) => setAdv('absorption', v)} />
                                <SliderRow label="Gamma" value={advanced.gammaFactor} min={0.1} max={4} step={0.02} onChange={(v) => setAdv('gammaFactor', v)} />
                                <SliderRow label="Sparkle Boost" value={advanced.sparkleBoost} min={0.2} max={2.5} step={0.02} onChange={(v) => setAdv('sparkleBoost', v)} />
                                <SliderRow label="Squash" value={advanced.squashFactor} min={0.5} max={1.5} step={0.01} onChange={(v) => setAdv('squashFactor', v)} />
                                <SliderRow label="Geometry" value={advanced.geometryFactor} min={0.05} max={1.5} step={0.01} onChange={(v) => setAdv('geometryFactor', v)} />
                                <CheckRow label="Natural Inclusions" checked={advanced.inclusionsEnabled} onChange={(v) => setAdv('inclusionsEnabled', v)} />
                            </Accordion>
                        )}

                        {matches('Metal PBR') && (
                            <Accordion title="Metal PBR Surface" open={openSec.metalPbr} onToggle={() => toggle('metalPbr')}>
                                <SliderRow label="Metalness" value={metalControls.metalness} min={0} max={1} step={0.01} onChange={(v) => setMetal('metalness', v)} />
                                <SliderRow label="Roughness" value={metalControls.roughness} min={0} max={1} step={0.01} onChange={(v) => setMetal('roughness', v)} />
                                <SliderRow label="Clearcoat" value={metalControls.clearcoat} min={0} max={1} step={0.01} onChange={(v) => setMetal('clearcoat', v)} />
                                <SliderRow label="Coat Rough" value={metalControls.clearcoatRoughness} min={0} max={1} step={0.01} onChange={(v) => setMetal('clearcoatRoughness', v)} />
                                <SliderRow label="IOR" value={metalControls.ior} min={1} max={3} step={0.01} onChange={(v) => setMetal('ior', v)} />
                                <SliderRow label="Reflectivity" value={metalControls.reflectivity} min={0} max={1} step={0.01} onChange={(v) => setMetal('reflectivity', v)} />
                                <SliderRow label="Env Intensity" value={metalControls.envIntensity} min={0} max={4} step={0.05} onChange={(v) => setMetal('envIntensity', v)} />
                            </Accordion>
                        )}

                        {matches('Finish Extensions') && (
                            <Accordion title="Anisotropy & Clearcoat" open={openSec.metalExt} onToggle={() => toggle('metalExt')}>
                                <CheckRow label="Anisotropic Brushing" checked={metalControls.anisotropyEnabled} onChange={(v) => setMetal('anisotropyEnabled', v)} />
                                {metalControls.anisotropyEnabled && (
                                    <>
                                        <SliderRow label="Factor" value={metalControls.anisotropyFactor} min={-1} max={1} step={0.02} onChange={(v) => setMetal('anisotropyFactor', v)} />
                                        <SliderRow label="Brush Noise" value={metalControls.anisotropyNoise} min={0} max={1} step={0.02} onChange={(v) => setMetal('anisotropyNoise', v)} />
                                    </>
                                )}
                                <CheckRow label="Thin-Film Iridescence" checked={metalControls.thinFilmEnabled} onChange={(v) => setMetal('thinFilmEnabled', v)} />
                                {metalControls.thinFilmEnabled && <SliderRow label="Film Factor" value={metalControls.thinFilmFactor} min={0} max={1} step={0.02} onChange={(v) => setMetal('thinFilmFactor', v)} />}
                                <CheckRow label="Clearcoat Tint" checked={metalControls.clearcoatTintEnabled} onChange={(v) => setMetal('clearcoatTintEnabled', v)} />
                            </Accordion>
                        )}

                        {matches('Quick Presets') && (
                            <Accordion title="Quick Presets" open={false} onToggle={() => {}}>
                                <div className="at-btn-grid">
                                    {METAL_PRESETS.slice(0, 4).map((m) => <button key={m.id} type="button" className="at-btn" onClick={() => onMetalPresetSelect?.(m)}>{m.name}</button>)}
                                    {GEM_PRESETS.slice(0, 4).map((g) => <button key={g.id} type="button" className="at-btn" onClick={() => onGemPresetSelect?.(g)}>{g.name}</button>)}
                                </div>
                            </Accordion>
                        )}
                    </>
                )}

                {activeTab === 'post' && (
                    <>
                        {matches('Renderer Tonemap') && (
                            <Accordion title="Renderer & Tonemapping" open={openSec.renderer} onToggle={() => toggle('renderer')}>
                                <div className="at-row">
                                    <span className="at-row-label">Tone Mapping</span>
                                    <select className="at-select" value={pp.toneMapping} onChange={(e) => setPP('toneMapping', e.target.value)}>
                                        <option value="aces">ACES Filmic</option>
                                        <option value="agx">AgX</option>
                                        <option value="neutral">Neutral</option>
                                        <option value="reinhard">Reinhard</option>
                                        <option value="cineon">Cineon</option>
                                        <option value="linear">Linear</option>
                                    </select>
                                </div>
                                <CheckRow label="Tonemap Enabled" checked={pp.tonemap} onChange={(v) => setPP('tonemap', v)} />
                                <CheckRow label="Tonemap Background" checked={Boolean(pp.tonemapBackground)} onChange={(v) => setPP('tonemapBackground', v)} />
                                <SliderRow label="Exposure" value={pp.exposure} min={0.2} max={3} step={0.02} onChange={(v) => setPP('exposure', v)} />
                                <SliderRow label="Saturation" value={pp.saturation} min={0} max={2} step={0.02} onChange={(v) => setPP('saturation', v)} />
                                <SliderRow label="Contrast" value={pp.contrast} min={0.5} max={2} step={0.02} onChange={(v) => setPP('contrast', v)} />
                            </Accordion>
                        )}

                        {matches('Bloom SSAO SSR') && (
                            <Accordion title="Bloom, SSAO & Reflections" open={openSec.effects} onToggle={() => toggle('effects')}>
                                <CheckRow label="Bloom Glow" checked={pp.bloom} onChange={(v) => setPP('bloom', v)} />
                                {pp.bloom && <SliderRow label="Bloom Int." value={pp.bloomIntensity} min={0} max={2} step={0.02} onChange={(v) => setPP('bloomIntensity', v)} />}
                                <CheckRow label="Ambient Occlusion" checked={pp.ssao} onChange={(v) => setPP('ssao', v)} />
                                <CheckRow label="Screen Reflections" checked={pp.ssr} onChange={(v) => setPP('ssr', v)} />
                                <CheckRow label="Edge Bevel" checked={pp.ssBevel} onChange={(v) => setPP('ssBevel', v)} />
                                <CheckRow label="Contact Shadows" checked={pp.sscs} onChange={(v) => setPP('sscs', v)} />
                                <CheckRow label="Depth of Field" checked={pp.dof} onChange={(v) => setPP('dof', v)} />
                            </Accordion>
                        )}

                        {matches('Lights Rotation FOV') && (
                            <Accordion title="IBL & Accent Lights" open={openSec.lights} onToggle={() => toggle('lights')}>
                                <SliderRow label="Camera FOV" value={lighting.cameraFov ?? 25} min={15} max={75} step={1} decimals={0} onChange={(v) => setLgt('cameraFov', v)} />
                                <SliderRow label="Env Intensity" value={lighting.envIntensity} min={0} max={4} step={0.05} onChange={(v) => setLgt('envIntensity', v)} />
                                <SliderRow label="Metal Env Rot" value={lighting.envRotation} min={-3.14} max={3.14} step={0.05} onChange={(v) => setLgt('envRotation', v)} />
                                <SliderRow label="Gem Env Rot" value={lighting.gemEnvRotation ?? 0} min={-3.14} max={3.14} step={0.05} onChange={(v) => setLgt('gemEnvRotation', v)} />
                                <SliderRow label="Key Light" value={lighting.keyIntensity} min={0} max={5} step={0.1} onChange={(v) => setLgt('keyIntensity', v)} />
                                <SliderRow label="Fill Light" value={lighting.fillIntensity} min={0} max={4} step={0.1} onChange={(v) => setLgt('fillIntensity', v)} />
                                <SliderRow label="Ambient Fill" value={lighting.ambientIntensity} min={0} max={3} step={0.05} onChange={(v) => setLgt('ambientIntensity', v)} />
                            </Accordion>
                        )}

                        {matches('Ground Shadows') && (
                            <Accordion title="Ground & Shadow Baker" open={openSec.ground} onToggle={() => toggle('ground')}>
                                <div className="at-segmented" aria-label="Base Plane Blending Mode">
                                    {[
                                        { id: 'infinity', label: 'Infinity' },
                                        { id: 'pool', label: 'Spotlight' },
                                        { id: 'plane', label: 'Plane' },
                                    ].map((bm) => (
                                        <button
                                            key={bm.id}
                                            type="button"
                                            className={`at-seg-btn ${(pp.groundBlendMode || 'infinity') === bm.id ? 'active' : ''}`}
                                            onClick={() => setPP('groundBlendMode', bm.id)}
                                        >
                                            {bm.label}
                                        </button>
                                    ))}
                                </div>
                                <div className="at-btn-grid">
                                    {GROUND_SHADOW_PRESETS.slice(0, 6).map((gp) => (
                                        <button key={gp.id} type="button" className={`at-btn ${activeGroundPreset?.id === gp.id ? 'active' : ''}`} onClick={() => onGroundPresetSelect?.(gp)}>{gp.name}</button>
                                    ))}
                                </div>
                                <CheckRow label="Ground Plane" checked={pp.groundEnabled} onChange={(v) => setPP('groundEnabled', v)} />
                                <CheckRow label="Baked Shadows" checked={pp.bakedShadows} onChange={(v) => setPP('bakedShadows', v)} />
                                <CheckRow label="Planar Reflection" checked={pp.groundReflection} onChange={(v) => setPP('groundReflection', v)} />
                                <SliderRow label="Shadow Soft" value={pp.shadowSpread ?? 0.30} min={0.02} max={1.5} step={0.02} onChange={(v) => setPP('shadowSpread', v)} />
                                <SliderRow label="Shadow Int." value={pp.shadowIntensity ?? 0.62} min={0} max={2} step={0.05} onChange={(v) => setPP('shadowIntensity', v)} />
                                <button type="button" className="at-btn at-btn-primary" onClick={onBakeShadows}>Re-Bake Ground Shadows</button>
                            </Accordion>
                        )}
                    </>
                )}

                {activeTab === 'system' && (
                    <>
                        {matches('Camera Views') && (
                            <Accordion title="Camera Views & Tour" open={openSec.views} onToggle={() => toggle('views')}>
                                <CheckRow label="Auto Rotate" checked={autoRotate} onChange={() => onToggleAutoRotate?.()} />
                                <div className="at-btn-grid">
                                    {cameraViews?.map((cv) => (
                                        <button key={cv.id} type="button" className="at-btn" onClick={() => onSelectCameraView?.(cv)}>{cv.name}</button>
                                    ))}
                                </div>
                                <div className="at-btn-grid">
                                    <button type="button" className="at-btn at-btn-primary" onClick={() => onAddCameraView?.()}>+ Save View</button>
                                    <button type="button" className="at-btn" onClick={onAnimateAllViews}>Play Tour</button>
                                </div>
                                {configurators.cameraViews?.map((cv, i) => (
                                    <div key={`${cv.name}-${i}`} className="at-row" style={{ gap: 6 }}>
                                        <button type="button" className="at-btn" style={{ flex: 1 }} onClick={() => onSelectCameraView?.(cv)}>{cv.name}</button>
                                        <button type="button" className="at-btn" onClick={() => onDeleteCameraView?.(cv.view)}>✕</button>
                                    </div>
                                ))}
                            </Accordion>
                        )}

                        {matches('Interactive Controls Configurator Switch Hotspots Watermark Export') && (
                            <Accordion title="Interactive Controls & Watermark" open={openSec.cfg} onToggle={() => toggle('cfg')}>
                                <CheckRow label="Show 3D Hotspot Controls" checked={showHotspots} onChange={(v) => onToggleHotspots?.(v)} />
                                <CheckRow label="Use Watermark in Images" checked={exportWatermark} onChange={(v) => onToggleExportWatermark?.(v)} />
                                <div className="at-row" style={{ gap: 6 }}>
                                    <span className="at-row-label">Watermark Logo</span>
                                    <select className="at-select" style={{ flex: 1, minWidth: 0 }} value={watermarkVariant} onChange={(e) => onChangeWatermarkVariant?.(e.target.value)}>
                                        {WATERMARK_VARIANTS.map((w) => (
                                            <option key={w.id} value={w.id}>{w.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <button type="button" className="at-btn at-btn-primary" onClick={onCreateDefaultConfigurator}>Generate Configurator</button>
                                {configurators.materialVariations?.map((v) => (
                                    <div key={v.uuid}>
                                        <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>{v.title}</div>
                                        <div className="at-btn-grid">
                                            {v.items.map((item, idx) => (
                                                <button key={item.uuid} type="button" className={`at-btn ${v.selectedIndex === idx ? 'active' : ''}`} onClick={() => onApplyVariation?.(v, item.uuid)}>
                                                    {item.name}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                                {configurators.switchVariations?.map((sw) => (
                                    <div key={sw.name}>
                                        <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>{sw.title}</div>
                                        <div className="at-btn-grid">
                                            {sw.items.map((item) => (
                                                <button key={item.id} type="button" className={`at-btn ${sw.selected === item.id ? 'active' : ''}`} onClick={() => onSelectSwitchNode?.(sw, item.id)}>
                                                    {item.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </Accordion>
                        )}

                        {matches('GLTF Animations') && (
                            <Accordion title="GLTF Animations" open={openSec.anim} onToggle={() => toggle('anim')}>
                                <div className="at-btn-grid">
                                    <button type="button" className="at-btn at-btn-primary" onClick={() => onControlAnimation?.('play')}>Play</button>
                                    <button type="button" className="at-btn" onClick={() => onControlAnimation?.('pause')}>Pause</button>
                                    <button type="button" className="at-btn" onClick={() => onControlAnimation?.('stop')}>Stop</button>
                                    <button type="button" className="at-btn" onClick={() => onControlAnimation?.('reset')}>Reset</button>
                                </div>
                                <SliderRow label="Speed" value={animationsState?.timeScale ?? 1} min={0.1} max={3} step={0.1} onChange={(v) => onControlAnimation?.('timeScale', v)} />
                                <CheckRow label="Loop" checked={animationsState?.loop !== false} onChange={(v) => onControlAnimation?.('loop', v)} />
                                {animationsState?.clips?.length ? (
                                    animationsState.clips.map((c, idx) => (
                                        <button key={`${c.name}-${idx}`} type="button" className="at-btn" onClick={() => onControlAnimation?.('playClip', c.name)}>
                                            ▶ {c.name} ({c.duration.toFixed(1)}s)
                                        </button>
                                    ))
                                ) : (
                                    <div style={{ fontSize: 11.5, color: 'var(--at-text-muted)' }}>No keyframe clips inside this GLB.</div>
                                )}
                            </Accordion>
                        )}

                        {matches('Render Plugins') && (
                            <Accordion title={`Plugins (${pluginsList.length})`} open={openSec.plugins} onToggle={() => toggle('plugins')}>
                                {pluginsList.map((p) => (
                                    <CheckRow key={p.key} label={p.type} checked={p.enabled} onChange={(val) => p.toggleable && onTogglePlugin?.(p.key, val)} />
                                ))}
                            </Accordion>
                        )}
                    </>
                )}
            </div>
        </aside>
    )
}
