import React, { useEffect, useRef, useState } from 'react'
import { FacetedGemSwatch, StudioIcon } from './StudioIcons'
import { GEM_PRESETS, METAL_PRESETS, resolveWatermarkAsset } from '../presets/presets'

const HOTSPOT_GEM_IDS = ['ruby', 'emerald', 'diamond-white', 'fancy-pink', 'sapphire', 'diamond-black']
const HOTSPOT_METAL_IDS = ['yellow-gold', 'white-gold', 'rose-gold', 'platinum', 'black-rhodium']
const HOTSPOT_GEM_SWATCHES = HOTSPOT_GEM_IDS.map((id) => GEM_PRESETS.find((g) => g.id === id)).filter(Boolean)
const HOTSPOT_METAL_SWATCHES = HOTSPOT_METAL_IDS.map((id) => METAL_PRESETS.find((m) => m.id === id)).filter(Boolean)

function isColorDark(hex = '#ffffff') {
    const clean = (hex || '#ffffff').replace('#', '')
    if (clean.length < 6) return false
    const r = parseInt(clean.slice(0, 2), 16)
    const g = parseInt(clean.slice(2, 4), 16)
    const b = parseInt(clean.slice(4, 6), 16)
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    return lum < 0.5
}

export default function AtelierViewportOverlay({
    bgColor,
    backdropConfig,
    studioModels = [],
    selectedModel,
    onSelectModel,
    onReturnLanding,
    cameraViews = [],
    activeCameraView,
    onSelectCameraView,
    darkTheme,
    onToggleTheme,
    onImportLocalFile,
    onExportGlb,
    autoRotate,
    onToggleAutoRotate,
    gizmoEnabled,
    onToggleGizmo,
    selectedMesh,
    selectedGemGroup = [],
    sameGemGroupCount = 0,
    onSelectAllSimilarGems,
    onEditSelectedPart,
    onClearSelection,
    onDeleteSelected,
    onFitScene,
    onResetCamera,
    onFocusSelected,
    onAddCameraView,
    onCaptureSnapshot,
    isFullscreen,
    onToggleFullscreen,
    qualityTier = 'ultra',
    onQualityTierChange,
    showConfiguratorPrompt,
    detectedMaterialCount,
    onAcceptConfiguratorPrompt,
    onDismissConfiguratorPrompt,
    showHotspots = true,
    hotspots = [],
    hotspotPositionsCbRef,
    onHotspotApplyPreset,
    exportWatermark = true,
    watermarkVariant = 'auto',
    toast,
    dragOver,
}) {
    const uploadRef = useRef(null)
    const [openHotspotId, setOpenHotspotId] = useState(null)
    const hotspotElMapRef = useRef(new Map())
    const hotspotLatestPosRef = useRef({})

    useEffect(() => {
        if (!hotspotPositionsCbRef) return
        hotspotPositionsCbRef.current = (posMap) => {
            if (!posMap) return
            hotspotLatestPosRef.current = posMap
            for (const [id, coords] of Object.entries(posMap)) {
                const el = hotspotElMapRef.current.get(id)
                if (!el) continue
                if (!coords.visible) {
                    el.style.opacity = '0'
                    el.style.visibility = 'hidden'
                    el.style.pointerEvents = 'none'
                } else {
                    el.style.opacity = '1'
                    el.style.visibility = 'visible'
                    el.style.pointerEvents = 'auto'
                    el.style.transform = `translate3d(${coords.x}px, ${coords.y}px, 0) translate(-50%, -50%)`
                }
            }
        }
        return () => {
            if (hotspotPositionsCbRef) hotspotPositionsCbRef.current = null
        }
    }, [hotspotPositionsCbRef])

    useEffect(() => {
        setOpenHotspotId(null)
    }, [selectedModel?.id, showHotspots])

    useEffect(() => {
        if (!openHotspotId) return
        const onDocDown = (e) => {
            if (!e.target?.closest?.('.at-hotspot-anchor')) setOpenHotspotId(null)
        }
        const onKey = (e) => {
            if (e.key === 'Escape') setOpenHotspotId(null)
        }
        window.addEventListener('pointerdown', onDocDown, true)
        window.addEventListener('keydown', onKey)
        return () => {
            window.removeEventListener('pointerdown', onDocDown, true)
            window.removeEventListener('keydown', onKey)
        }
    }, [openHotspotId])
    // Sample outer corner tone when gradient/suede/vignette backdrop is active so bottom-left watermark stays legible
    const cornerHex = backdropConfig?.bgType && backdropConfig.bgType !== 'solid'
        ? (backdropConfig.outerColor || bgColor)
        : bgColor
    const wm = resolveWatermarkAsset(watermarkVariant, cornerHex)

    return (
        <>
            {dragOver && <div className="at-drop-overlay">Drop .GLB, .GLTF, .3DM, .HDR, or .VJSON here</div>}

            {/* 3D Surface-Projected Interactive Material & Gem Hotspots */}
            {showHotspots && hotspots.length > 0 && (
                <div className="at-hotspot-layer" aria-label="Interactive 3D Material Hotspots">
                    {hotspots.map((hs) => {
                        const isOpen = openHotspotId === hs.id
                        const swatches = hs.kind === 'gem' ? HOTSPOT_GEM_SWATCHES : HOTSPOT_METAL_SWATCHES
                        const cachedPos = hotspotLatestPosRef.current[hs.id]
                        const flipLeft = cachedPos && typeof window !== 'undefined' && cachedPos.x > window.innerWidth * 0.50
                        return (
                            <div
                                key={hs.id}
                                ref={(el) => {
                                    if (el) hotspotElMapRef.current.set(hs.id, el)
                                    else hotspotElMapRef.current.delete(hs.id)
                                }}
                                className={`at-hotspot-anchor ${isOpen ? 'open' : ''}`}
                                style={{
                                    opacity: cachedPos?.visible ? 1 : 0,
                                    pointerEvents: cachedPos?.visible ? 'auto' : 'none',
                                    transform: cachedPos ? `translate3d(${cachedPos.x}px, ${cachedPos.y}px, 0) translate(-50%, -50%)` : 'translate3d(-999px, -999px, 0)',
                                }}
                            >
                                <button
                                    type="button"
                                    className={`at-hotspot-pin ${isOpen ? 'active' : ''}`}
                                    title={`${hs.label} — Quick ${hs.kind === 'gem' ? 'Gemstone' : 'Metal'}`}
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        setOpenHotspotId((prev) => (prev === hs.id ? null : hs.id))
                                    }}
                                >
                                    {hs.kind === 'gem' ? <StudioIcon.HotspotGem /> : <StudioIcon.HotspotRing />}
                                </button>

                                {isOpen && (
                                    <div
                                        className={`at-hotspot-bar ${flipLeft ? 'flip-left' : ''}`}
                                        role="group"
                                        aria-label={`${hs.label} Swatches`}
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        {swatches.map((sw) => {
                                            const isAct = hs.activePresetId === sw.id
                                            return (
                                                <button
                                                    key={sw.id}
                                                    type="button"
                                                    className={`at-hotspot-swatch ${isAct ? 'active' : ''}`}
                                                    title={sw.name}
                                                    onClick={() => onHotspotApplyPreset?.(hs, sw)}
                                                >
                                                    {hs.kind === 'gem' ? (
                                                        <FacetedGemSwatch color={sw.color} size={22} />
                                                    ) : (
                                                        <span className="at-hotspot-metal-orb" style={{ background: sw.gradient || sw.hex }} />
                                                    )}
                                                </button>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Top Floating Centered Glass Capsule */}
            <header className="at-widget at-top-capsule" aria-label="Studio Quick Bar">
                <button
                    type="button"
                    className="at-brand-btn"
                    onClick={onReturnLanding}
                    title="Return to Aurum Studio 3D Home"
                >
                    <img src="/images/aurum-logo-badge.png" alt="Aurum Studio 3D" style={{ width: 24, height: 24, objectFit: 'contain', borderRadius: 6 }} />
                    <span>Aurum Studio 3D</span>
                </button>

                <select
                    className="at-select"
                    value={selectedModel?.id || ''}
                    onChange={(e) => {
                        const found = studioModels.find((m) => m.id === e.target.value)
                        if (found) onSelectModel?.(found)
                    }}
                    aria-label="Select 3D Jewelry Piece"
                >
                    {studioModels.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                </select>

                <input
                    ref={uploadRef}
                    type="file"
                    accept=".glb,.gltf,.3dm,.obj,.fbx,.hdr,.exr,.json,.vjson"
                    hidden
                    onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) onImportLocalFile?.(f)
                        e.target.value = ''
                    }}
                />
                <button
                    type="button"
                    className="at-cap-btn at-cap-icon at-hide-mobile"
                    onClick={() => uploadRef.current?.click()}
                    title="Upload .GLB / .3DM / .HDR"
                >
                    <StudioIcon.Upload />
                </button>

                <div className="at-cam-pills" aria-label="Camera Presets">
                    {cameraViews.map((cv) => (
                        <button
                            key={cv.id}
                            type="button"
                            className={`at-cam-btn ${activeCameraView === cv.id ? 'active' : ''}`}
                            onClick={() => onSelectCameraView?.(cv)}
                        >
                            {cv.name.replace(' View', '').replace('45° ', '')}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    className="at-cap-btn at-cap-icon"
                    onClick={onToggleTheme}
                    title={darkTheme ? 'Switch to Ivory Theme' : 'Switch to Obsidian Dark Theme'}
                >
                    <StudioIcon.SunMoon />
                </button>

                <button
                    type="button"
                    className="at-cap-btn at-hide-mobile"
                    onClick={onCaptureSnapshot}
                    title="Capture Studio PNG"
                >
                    <StudioIcon.Camera />
                    <span>Snapshot</span>
                </button>

                <button
                    type="button"
                    className="at-cap-btn primary at-hide-mobile"
                    onClick={() => onExportGlb?.(true)}
                    title="Download Draco GLB"
                >
                    <StudioIcon.Download />
                    <span>Export GLB</span>
                </button>
            </header>

            {/* Mobile Floating Quality & Resolution Pill (<768px) */}
            <div className="at-widget at-mobile-quality-pill" role="group" aria-label="Mobile Quality & Resolution">
                {[
                    { id: 'low', label: 'Low' },
                    { id: 'medium', label: 'Medium' },
                    { id: 'ultra', label: 'Ultra' },
                ].map((q) => (
                    <button
                        key={q.id}
                        type="button"
                        className={`at-cap-qbtn ${qualityTier === q.id ? 'active' : ''}`}
                        onClick={() => onQualityTierChange?.(q.id)}
                    >
                        {q.label}
                    </button>
                ))}
            </div>

            {toast && <div className="at-toast">{toast}</div>}

            {showConfiguratorPrompt && detectedMaterialCount > 0 && (
                <div className="at-widget at-prompt-card" role="dialog" aria-label="Material Configurator Prompt">
                    <p className="at-prompt-text">
                        Detected <b>{detectedMaterialCount}</b> configurable materials. Add automatic Material Configurator?
                    </p>
                    <div className="at-btn-grid">
                        <button type="button" className="at-btn at-btn-primary" onClick={onAcceptConfiguratorPrompt}>Add Configurator</button>
                        <button type="button" className="at-btn" onClick={onDismissConfiguratorPrompt}>Dismiss</button>
                    </div>
                </div>
            )}

            {/* Bottom Floating Viewport Quick Tools & Selection Capsule */}
            <div className="at-widget at-bottom-capsule" role="toolbar" aria-label="Viewport Quick Tools">
                <button type="button" className="at-vtool-btn" onClick={onToggleFullscreen} title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}>
                    <StudioIcon.Fullscreen />
                </button>
                <button type="button" className={`at-vtool-btn ${autoRotate ? 'active' : ''}`} onClick={onToggleAutoRotate} title="Auto Rotate">
                    <StudioIcon.Rotate />
                </button>
                <button type="button" className="at-vtool-btn" onClick={onFitScene} title="Fit View">
                    <StudioIcon.FitView />
                </button>
                <button type="button" className="at-vtool-btn" onClick={onResetCamera} title="Reset Camera">
                    <StudioIcon.ResetCam />
                </button>
                <button type="button" className="at-vtool-btn" onClick={onFocusSelected} title={selectedMesh ? `Focus ${selectedMesh.name}` : 'Focus Center'}>
                    <StudioIcon.Target />
                </button>
                <button type="button" className={`at-vtool-btn ${gizmoEnabled ? 'active' : ''}`} onClick={onToggleGizmo} title="3D Transform Gizmo">
                    <StudioIcon.Gizmo />
                </button>
                <button type="button" className="at-vtool-btn" onClick={onAddCameraView} title="Save Camera Angle">
                    <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1 }}>+</span>
                </button>
                <button type="button" className="at-vtool-btn" onClick={onCaptureSnapshot} title="Capture PNG">
                    <StudioIcon.Camera />
                </button>
                <span className="at-divider-v" />
                <div className="at-cap-quality" role="group" aria-label="Render Quality & Resolution">
                    {[
                        { id: 'low', label: 'Low', title: 'Low Resolution & Fast Mode' },
                        { id: 'medium', label: 'Medium', title: 'Medium Balanced Resolution' },
                        { id: 'ultra', label: 'Ultra', title: 'Ultra Studio Resolution & Optics' },
                    ].map((q) => (
                        <button
                            key={q.id}
                            type="button"
                            className={`at-cap-qbtn ${qualityTier === q.id ? 'active' : ''}`}
                            onClick={() => onQualityTierChange?.(q.id)}
                            title={q.title}
                        >
                            {q.label}
                        </button>
                    ))}
                </div>

                {selectedMesh && (
                    <>
                        <button type="button" className="at-vtool-btn" onClick={onDeleteSelected} title={`Hide ${selectedMesh.name}`}>
                            <StudioIcon.Trash />
                        </button>
                        <span className="at-divider-v" />
                        <span className="at-sel-badge">
                            {selectedMesh.category === 'gem'
                                ? (selectedGemGroup.length > 1 ? `${selectedGemGroup.length} Stones` : 'Diamond')
                                : 'Metal'}
                        </span>
                        <span className="at-sel-name">{selectedMesh.name}</span>
                        {selectedMesh.category === 'gem' && sameGemGroupCount > 1 && selectedGemGroup.length !== sameGemGroupCount && (
                            <button type="button" className="at-sel-chip-btn" onClick={onSelectAllSimilarGems}>Select {sameGemGroupCount}</button>
                        )}
                        <button type="button" className="at-sel-chip-btn" onClick={onEditSelectedPart}>
                            {selectedMesh.category === 'gem' ? 'Edit Stone' : 'Edit Metal'}
                        </button>
                        <button type="button" className="at-sel-chip-btn" onClick={onClearSelection} title="Clear Selection">✕</button>
                    </>
                )}
            </div>

            <img
                src={wm.src}
                alt="Aurum Studio 3D"
                className={`at-watermark ${wm.isCrest ? 'crest' : ''}`}
                style={{ opacity: exportWatermark ? 0.84 : 0.42 }}
                draggable={false}
            />
        </>
    )
}
