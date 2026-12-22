import React, { useMemo, useRef, useState } from 'react'
import { FacetedGemSwatch, StudioIcon } from './StudioIcons'
import {
    ALLOY_SPECS,
    BACKGROUND_SWATCHES,
    ENV_PRESETS,
    GEM_COLORS,
    GEM_ENV_PRESETS,
    GEM_PRESETS,
    GROUND_SHADOW_PRESETS,
    METAL_FINISHES,
    METAL_PRESETS,
    PLAYGROUND_LOOKS,
    STUDIO_MODELS,
    WATERMARK_VARIANTS,
} from '../presets/presets'

export const LEFT_RAIL_TABS = [
    { id: 'gems', label: 'Gems', icon: () => <StudioIcon.Diamond /> },
    { id: 'metals', label: 'Metals', icon: () => <StudioIcon.Metals /> },
    { id: 'lighting', label: 'Lights', icon: () => <StudioIcon.Lighting /> },
    { id: 'stage', label: 'Stage', icon: () => <StudioIcon.Stage /> },
    { id: 'tryon', label: 'Studio', icon: () => <StudioIcon.Bespoke /> },
    { id: 'export', label: 'Export', icon: () => <StudioIcon.Export /> },
]

function prettifyGroupLabel(groupKey, count) {
    const raw = (groupKey || 'Stones').replace(/[_-]+/g, ' ').trim()
    if (/^object$/i.test(raw) && count === 1) return 'Center Solitaire'
    if (/^dia$/i.test(raw)) return 'Pavé Diamonds'
    if (/cuchion|cushion/i.test(raw)) return 'Halo Cushions'
    return raw.charAt(0).toUpperCase() + raw.slice(1)
}

export default function AtelierLeftPanel({
    activeTab,
    onTabChange,
    drawerOpen,
    onClose,
    selectedModel,
    onSelectModel,
    activeEnv,
    onEnvSelect,
    onUploadCustomEnv,
    activeGemEnv,
    onGemEnvSelect,
    onUploadCustomGemEnv,
    activeBgSwatch,
    onBgSwatchSelect,
    onBgColorChange,
    onUploadCustomBg,
    backdropConfig,
    onBackdropChange,
    lighting,
    onLightingChange,
    activeGemPreset,
    onGemPresetSelect,
    gemColor,
    onGemColorChange,
    activeMetalPreset,
    onMetalPresetSelect,
    metalColor,
    onMetalColorChange,
    metalControls,
    onApplyMetalFinish,
    activeGroundPreset,
    onGroundPresetSelect,
    onBakeShadows,
    onApplyPlaygroundLook,
    detectedGems = [],
    detectedMetals = [],
    selectedGemId,
    selectedGemGroup = [],
    selectedMetalId,
    onSelectGemId,
    onSelectGemGroup,
    onSelectAllSimilarGems,
    onSelectMetalId,
    onTriggerRainbow,
    onImportLocalFile,
    dropOptions,
    onDropOptionsChange,
    onExportSnapshot,
    onExportGlb,
    onExportBatch,
    onRecord360,
    configurators = { materialVariations: [], switchVariations: [], cameraViews: [] },
    onApplyVariation,
    onSelectSwitchNode,
    onExportVjson,
    onImportVjsonFile,
    advanced,
    onAdvancedChange,
    pp,
    onPpChange,
    qualityTier = 'ultra',
    onQualityTierChange,
    exportWatermark = true,
    onToggleExportWatermark,
    watermarkVariant = 'auto',
    onChangeWatermarkVariant,
    darkTheme,
    onToggleTheme,
    tryonState,
    onStartTryonPhoto,
    onStartTryonWebcam,
    onStopTryon,
    onUpdateTryonPlacement,
    onEngraveText,
}) {
    const [gemSearch, setGemSearch] = useState('')
    const [gemCatFilter, setGemCatFilter] = useState('All')
    const [metalSearch, setMetalSearch] = useState('')
    const [lightSubTab, setLightSubTab] = useState('env')
    const [showCalc, setShowCalc] = useState(false)
    const [customBgHex, setCustomBgHex] = useState('#e8eef5')
    const [alloySpecId, setAlloySpecId] = useState('platinum')
    const [ringSizeUs, setRingSizeUs] = useState(7)
    const [bandWidthMm, setBandWidthMm] = useState(2.4)
    const [engraveText, setEngraveText] = useState('Aurum Studio')
    const [engraveFont, setEngraveFont] = useState('serif')
    const [engraveColor, setEngraveColor] = useState('#5a4626')
    const [engraveSize, setEngraveSize] = useState(64)
    const [batchRunning, setBatchRunning] = useState(false)
    const [recording, setRecording] = useState(false)

    const envFileRef = useRef(null)
    const gemEnvFileRef = useRef(null)
    const bgFileRef = useRef(null)
    const modelFileRef = useRef(null)
    const vjsonFileRef = useRef(null)
    const tryonPhotoRef = useRef(null)

    const gemGroups = useMemo(() => {
        const map = new Map()
        for (const g of detectedGems) {
            const key = g.groupKey || g.matUuid || g.uuid
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    label: prettifyGroupLabel(g.groupKey, 0),
                    uuids: [],
                    colorHex: g.colorHex || '#fcfcfc',
                })
            }
            const bucket = map.get(key)
            bucket.uuids.push(g.uuid)
            bucket.label = prettifyGroupLabel(g.groupKey, bucket.uuids.length)
        }
        return Array.from(map.values())
    }, [detectedGems])

    const pickedGem = detectedGems.find((g) => g.uuid === selectedGemId)
    const sameMatCount = pickedGem
        ? detectedGems.filter((g) => (pickedGem.groupKey && g.groupKey === pickedGem.groupKey) || (pickedGem.matUuid && g.matUuid === pickedGem.matUuid)).length
        : 0
    const selectedGemCount = selectedGemGroup.length > 0 ? selectedGemGroup.length : (selectedGemId ? 1 : 0)

    const filteredGems = GEM_PRESETS.filter((g) => {
        if (gemCatFilter !== 'All' && g.category !== gemCatFilter) return false
        if (gemSearch.trim() && !g.name.toLowerCase().includes(gemSearch.toLowerCase())) return false
        return true
    })
    const filteredMetals = METAL_PRESETS.filter((m) => !metalSearch.trim() || m.name.toLowerCase().includes(metalSearch.toLowerCase()))

    const handleEyeDropper = async () => {
        if (typeof window !== 'undefined' && 'EyeDropper' in window) {
            try {
                const ed = new window.EyeDropper()
                const res = await ed.open()
                if (res?.sRGBHex) onGemColorChange?.(res.sRGBHex)
                return
            } catch {
                // fallback
            }
        }
        document.getElementById('at-gem-color-picker')?.click()
    }

    const selectedAlloy = ALLOY_SPECS.find((a) => a.id === alloySpecId) || ALLOY_SPECS[0]
    const innerDiaMm = 11.54 + ringSizeUs * 0.815
    const bandThickMm = 1.65
    const estGrams = ((Math.PI * (innerDiaMm + bandThickMm) * bandWidthMm * bandThickMm) / 1000) * selectedAlloy.density
    const estDwt = estGrams / 1.55517384

    const currentTitle = LEFT_RAIL_TABS.find((t) => t.id === activeTab)?.label || 'Studio'

    const gemSelectVal = (() => {
        if (selectedGemGroup.length > 1) {
            const grp = gemGroups.find((g) => g.uuids.length === selectedGemGroup.length && g.uuids.every((id) => selectedGemGroup.includes(id)))
            if (grp) return `group:${grp.key}`
        }
        if (selectedGemId) return `one:${selectedGemId}`
        return 'all'
    })()

    return (
        <div className="at-left-slot">
            <div className={`at-widget at-left-widget ${drawerOpen ? '' : 'collapsed'}`}>
                <nav className="at-rail" aria-label="Studio Tools Rail">
                    {LEFT_RAIL_TABS.map((t) => {
                        const isActive = drawerOpen && activeTab === t.id
                        return (
                            <button
                                key={t.id}
                                type="button"
                                className={`at-rail-btn ${isActive ? 'active' : ''}`}
                                onClick={() => onTabChange?.(t.id)}
                                title={t.label}
                            >
                                {t.icon()}
                                <span>{t.label}</span>
                            </button>
                        )
                    })}
                    {!drawerOpen && (
                        <button
                            type="button"
                            className="at-arrow-btn"
                            onClick={() => onTabChange?.(activeTab, true)}
                            title="Expand Studio Panel"
                            style={{ marginTop: 4 }}
                        >
                            <StudioIcon.ChevronRight />
                        </button>
                    )}
                </nav>

                {drawerOpen && (
                    <aside className="at-drawer-pane" aria-label={`${currentTitle} Panel`}>
                        <header className="at-drawer-head">
                            <h2 className="at-drawer-title">{currentTitle}</h2>
                            <button type="button" className="at-arrow-btn" onClick={onClose} title="Collapse Left Panel">
                                <StudioIcon.ChevronLeft />
                            </button>
                        </header>

                    <div className="at-drawer-scroll">
                        {/* 1. GEMS & STONE SELECTION */}
                        {activeTab === 'gems' && (
                            <>
                                <div className="at-section">
                                    <div style={{ position: 'relative' }}>
                                        <span style={{ position: 'absolute', left: 9, top: 9, color: 'var(--at-text-muted)', pointerEvents: 'none' }}>
                                            <StudioIcon.Search />
                                        </span>
                                        <input
                                            type="text"
                                            className="at-search"
                                            placeholder="Search gems..."
                                            value={gemSearch}
                                            onChange={(e) => setGemSearch(e.target.value)}
                                        />
                                    </div>

                                    {selectedGemId && sameMatCount > 1 && selectedGemGroup.length !== sameMatCount && (
                                        <p className="at-shared-hint">
                                            {sameMatCount - 1} more {sameMatCount - 1 === 1 ? 'stone uses' : 'stones use'} the same material
                                        </p>
                                    )}

                                    <div className="at-segmented" role="group" aria-label="Stone Selection Scope">
                                        <button
                                            type="button"
                                            className={`at-seg-btn ${selectedGemCount === 0 ? 'active' : ''}`}
                                            onClick={() => onSelectGemId?.(null)}
                                        >
                                            All
                                        </button>
                                        <button
                                            type="button"
                                            disabled={!detectedGems.length}
                                            className={`at-seg-btn ${selectedGemCount > 0 ? 'active' : ''}`}
                                            onClick={() => {
                                                if (!selectedGemCount && detectedGems[0]) onSelectGemId?.(detectedGems[0].uuid)
                                            }}
                                        >
                                            Selected ({selectedGemCount})
                                        </button>
                                    </div>

                                    {selectedGemId && sameMatCount > 1 && selectedGemGroup.length !== sameMatCount && (
                                        <button type="button" className="at-shared-link" onClick={onSelectAllSimilarGems}>
                                            Select all {sameMatCount} like this
                                        </button>
                                    )}

                                    <select
                                        className="at-select"
                                        style={{ maxWidth: '100%', width: '100%' }}
                                        value={gemSelectVal}
                                        onChange={(e) => {
                                            const v = e.target.value
                                            if (v === 'all') onSelectGemId?.(null)
                                            else if (v.startsWith('group:')) {
                                                const grp = gemGroups.find((g) => g.key === v.slice(6))
                                                if (grp) onSelectGemGroup?.(grp.uuids)
                                            } else if (v.startsWith('one:')) {
                                                onSelectGemId?.(v.slice(4))
                                            }
                                        }}
                                        aria-label="Target Diamond Selection"
                                    >
                                        <option value="all">All Gemstones ({detectedGems.length})</option>
                                        {gemGroups.map((grp) => (
                                            <option key={grp.key} value={`group:${grp.key}`}>
                                                Group: {grp.label} ({grp.uuids.length})
                                            </option>
                                        ))}
                                        {detectedGems.map((g) => (
                                            <option key={g.uuid} value={`one:${g.uuid}`}>
                                                Stone: {g.name}
                                            </option>
                                        ))}
                                    </select>

                                    {gemGroups.length > 1 && (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                            {gemGroups.map((grp) => {
                                                const isAct = gemSelectVal === `group:${grp.key}`
                                                return (
                                                    <button
                                                        key={grp.key}
                                                        type="button"
                                                        className={`at-btn ${isAct ? 'active' : ''}`}
                                                        onClick={() => onSelectGemGroup?.(grp.uuids)}
                                                    >
                                                        {grp.label} ({grp.uuids.length})
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div className="at-section">
                                    <div className="at-btn-grid">
                                        <button
                                            type="button"
                                            className="at-btn"
                                            style={{ justifyContent: 'space-between', padding: '0 9px', minWidth: 0 }}
                                            onClick={handleEyeDropper}
                                            title="Pick color from screen"
                                        >
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                                                <span style={{ width: 12, height: 12, borderRadius: '50%', background: gemColor || '#ffffff', border: '1px solid var(--at-widget-border)', flexShrink: 0 }} />
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11 }}>Pick Color</span>
                                            </span>
                                            <StudioIcon.Eyedropper />
                                        </button>
                                        <button
                                            type="button"
                                            className="at-btn"
                                            style={{ minWidth: 0 }}
                                            onClick={() => onTriggerRainbow?.({ prefix: '', count: Math.max(detectedGems.length, 12), loops: 1 })}
                                            title="Apply iridescent rainbow gradient across gemstones"
                                        >
                                            Rainbow
                                        </button>
                                    </div>
                                    <input
                                        id="at-gem-color-picker"
                                        type="color"
                                        value={gemColor || '#ffffff'}
                                        onChange={(e) => onGemColorChange?.(e.target.value)}
                                        style={{ position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
                                    />

                                    <div className="at-segmented" role="group" aria-label="Gem Category Filter" style={{ marginTop: 2 }}>
                                        {['All', 'Diamond', 'Colored', 'Inclusion'].map((cat) => (
                                            <button
                                                key={cat}
                                                type="button"
                                                className={`at-seg-btn ${gemCatFilter === cat ? 'active' : ''}`}
                                                onClick={() => setGemCatFilter(cat)}
                                            >
                                                {cat}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="at-active-pill" title={activeGemPreset?.name}>
                                        <span className="at-active-dot" style={{ background: activeGemPreset?.color || gemColor || '#ffffff' }} />
                                        <span>{activeGemPreset?.name || 'D · Colorless'}</span>
                                    </div>

                                    <div className="at-swatch-grid at-swatch-grid-clean">
                                        {filteredGems.map((gem) => (
                                            <button
                                                key={gem.id}
                                                type="button"
                                                className={`at-circle-btn ${activeGemPreset?.id === gem.id ? 'active' : ''}`}
                                                onClick={() => onGemPresetSelect?.(gem)}
                                                title={gem.name}
                                                aria-label={gem.name}
                                            >
                                                {gem.thumb ? (
                                                    <img src={gem.thumb} alt={gem.name} className="at-swatch-img" loading="lazy" />
                                                ) : (
                                                    <FacetedGemSwatch color={gem.color} />
                                                )}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="at-slider-row" style={{ marginTop: 4 }} title="Control gemstone brilliance & fire brightness">
                                        <span className="at-row-label">Fire Brightness</span>
                                        <input
                                            type="range"
                                            className="at-range"
                                            min={0.35}
                                            max={2.2}
                                            step={0.02}
                                            value={advanced?.sparkleBoost ?? 1.0}
                                            onChange={(e) => onAdvancedChange?.((prev) => ({ ...prev, sparkleBoost: Number(e.target.value) }))}
                                        />
                                        <span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(advanced?.sparkleBoost ?? 1.0).toFixed(2)}</span>
                                    </div>
                                    <div className="at-slider-row" title="Control highlight bloom halo intensity">
                                        <span className="at-row-label">Sparkle Glow</span>
                                        <input
                                            type="range"
                                            className="at-range"
                                            min={0}
                                            max={0.65}
                                            step={0.02}
                                            value={pp?.bloomIntensity ?? 0.2}
                                            onChange={(e) => onPpChange?.('bloomIntensity', Number(e.target.value))}
                                        />
                                        <span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(pp?.bloomIntensity ?? 0.2).toFixed(2)}</span>
                                    </div>

                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingTop: 2 }}>
                                        {GEM_COLORS.map((c) => (
                                            <button
                                                key={c.hex}
                                                type="button"
                                                title={c.name}
                                                onClick={() => onGemColorChange?.(c.hex)}
                                                style={{
                                                    width: 20, height: 20, borderRadius: '50%',
                                                    border: gemColor === c.hex ? '2px solid var(--at-focus)' : '1px solid var(--at-border-strong)',
                                                    background: c.hex, cursor: 'pointer', padding: 0,
                                                }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}

                        {/* 2. METALS, MATERIALS & RING ALLOY SPEC */}
                        {activeTab === 'metals' && (
                            <>
                                <div className="at-section">
                                    <div style={{ position: 'relative' }}>
                                        <span style={{ position: 'absolute', left: 9, top: 9, color: 'var(--at-text-muted)', pointerEvents: 'none' }}>
                                            <StudioIcon.Search />
                                        </span>
                                        <input
                                            type="text"
                                            className="at-search"
                                            placeholder="Search metals..."
                                            value={metalSearch}
                                            onChange={(e) => setMetalSearch(e.target.value)}
                                        />
                                    </div>
                                    <div className="at-segmented" role="group" aria-label="Metal Selection Scope">
                                        <button
                                            type="button"
                                            className={`at-seg-btn ${!selectedMetalId ? 'active' : ''}`}
                                            onClick={() => onSelectMetalId?.(null)}
                                        >
                                            All ({detectedMetals.length})
                                        </button>
                                        <button
                                            type="button"
                                            disabled={!detectedMetals.length}
                                            className={`at-seg-btn ${selectedMetalId ? 'active' : ''}`}
                                            onClick={() => {
                                                if (!selectedMetalId && detectedMetals[0]) onSelectMetalId?.(detectedMetals[0].uuid)
                                            }}
                                        >
                                            Selected ({selectedMetalId ? 1 : 0})
                                        </button>
                                    </div>
                                    {detectedMetals.map((m) => (
                                        <button
                                            key={m.uuid}
                                            type="button"
                                            className={`at-list-item ${selectedMetalId === m.uuid ? 'active' : ''}`}
                                            onClick={() => onSelectMetalId?.(m.uuid)}
                                        >
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: m.colorHex, border: '1px solid var(--at-widget-border)', flexShrink: 0 }} />
                                        </button>
                                    ))}
                                    {gemGroups.length > 0 && (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, paddingTop: 2 }}>
                                            {gemGroups.map((grp) => (
                                                <button
                                                    key={grp.key}
                                                    type="button"
                                                    className="at-sel-chip-btn"
                                                    onClick={() => {
                                                        onSelectGemGroup?.(grp.uuids)
                                                        onTabChange?.('gems')
                                                    }}
                                                >
                                                    Diamond · {grp.label} ({grp.uuids.length}) →
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="at-section">
                                    <span className="at-sec-label">Precious Alloys</span>
                                    <div className="at-active-pill" title={activeMetalPreset?.name}>
                                        <span className="at-active-dot" style={{ background: activeMetalPreset?.hex || metalColor || '#c2c2c3' }} />
                                        <span>{activeMetalPreset?.name || '18K White Gold'}</span>
                                    </div>
                                    <div className="at-swatch-grid at-swatch-grid-clean">
                                        <label className="at-circle-btn" title="Custom Metal Hex">
                                            <StudioIcon.Plus />
                                            <input
                                                type="color"
                                                value={metalColor || '#d4d5d8'}
                                                onChange={(e) => onMetalColorChange?.(e.target.value)}
                                                style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
                                            />
                                        </label>
                                        {filteredMetals.map((metal) => (
                                            <button
                                                key={metal.id}
                                                type="button"
                                                className={`at-circle-btn ${activeMetalPreset?.id === metal.id ? 'active' : ''}`}
                                                style={!metal.thumb ? { background: metal.gradient || metal.hex } : undefined}
                                                onClick={() => onMetalPresetSelect?.(metal)}
                                                title={metal.name}
                                                aria-label={metal.name}
                                            >
                                                {metal.thumb && (
                                                    <img src={metal.thumb} alt={metal.name} className="at-swatch-img" loading="lazy" />
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="at-section">
                                    <span className="at-sec-label">Surface Finish</span>
                                    <div className="at-btn-grid">
                                        {METAL_FINISHES.map((fin) => (
                                            <button
                                                key={fin.id}
                                                type="button"
                                                className={`at-btn ${Math.abs((metalControls?.roughness ?? 0) - fin.roughness) < 0.03 ? 'active' : ''}`}
                                                onClick={() => onApplyMetalFinish?.(fin)}
                                                style={{ justifyContent: 'flex-start', gap: 6, padding: '0 8px' }}
                                            >
                                                {fin.thumb && <img src={fin.thumb} alt={fin.name} className="at-finish-thumb" loading="lazy" />}
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fin.name}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="at-section">
                                    <button type="button" className="at-list-item" onClick={() => setShowCalc((s) => !s)}>
                                        <span>Ring Weight Estimator ({selectedAlloy.code})</span>
                                        <span>{showCalc ? '▾' : '▸'}</span>
                                    </button>
                                    {showCalc && (
                                        <>
                                            <select
                                                className="at-select"
                                                style={{ maxWidth: '100%', width: '100%' }}
                                                value={alloySpecId}
                                                onChange={(e) => {
                                                    setAlloySpecId(e.target.value)
                                                    const sp = ALLOY_SPECS.find((x) => x.id === e.target.value)
                                                    if (sp) onMetalColorChange?.(sp.hex)
                                                }}
                                            >
                                                {ALLOY_SPECS.map((a) => (
                                                    <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                                                ))}
                                            </select>
                                            <div className="at-slider-row">
                                                <span className="at-row-label">US Size</span>
                                                <input type="range" className="at-range" min={3} max={13} step={0.5} value={ringSizeUs} onChange={(e) => setRingSizeUs(Number(e.target.value))} />
                                                <span className="at-num-box" style={{ lineHeight: '24px' }}>{ringSizeUs}</span>
                                            </div>
                                            <div className="at-slider-row">
                                                <span className="at-row-label">Width mm</span>
                                                <input type="range" className="at-range" min={1.2} max={8.0} step={0.2} value={bandWidthMm} onChange={(e) => setBandWidthMm(Number(e.target.value))} />
                                                <span className="at-num-box" style={{ lineHeight: '24px' }}>{bandWidthMm.toFixed(1)}</span>
                                            </div>
                                            <div className="at-row" style={{ fontSize: 11.5 }}>
                                                <span>Stamp: <b>{selectedAlloy.stamp}</b> ({selectedAlloy.fineness})</span>
                                                <span>~<b>{estGrams.toFixed(2)}g</b> / {estDwt.toFixed(2)} dwt</span>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </>
                        )}

                        {/* 3. HDR LIGHTING (STUDIO & DIAMOND FIRE) */}
                        {activeTab === 'lighting' && (
                            <>
                                <div className="at-section">
                                    <div className="at-segmented">
                                        <button type="button" className={`at-seg-btn ${lightSubTab === 'env' ? 'active' : ''}`} onClick={() => setLightSubTab('env')}>
                                            Metal HDRI
                                        </button>
                                        <button type="button" className={`at-seg-btn ${lightSubTab === 'gemEnv' ? 'active' : ''}`} onClick={() => setLightSubTab('gemEnv')}>
                                            Diamond HDRI
                                        </button>
                                    </div>
                                </div>

                                {lightSubTab === 'env' && (
                                    <div className="at-section">
                                        <div className="at-active-pill" title={activeEnv?.name}>
                                            <span className="at-active-dot" style={{ background: '#9E7B38' }} />
                                            <span>{activeEnv?.name || 'Playground EXR 001'}</span>
                                        </div>
                                        <input ref={envFileRef} type="file" accept=".hdr,.exr" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadCustomEnv?.(f); e.target.value = '' }} />
                                        <div className="at-swatch-grid at-swatch-grid-clean">
                                            <button type="button" className="at-circle-btn" onClick={() => onEnvSelect?.(ENV_PRESETS[0])} title="Reset HDR"><StudioIcon.ResetCircle /></button>
                                            <button type="button" className="at-circle-btn" onClick={() => envFileRef.current?.click()} title="Upload .HDR / .EXR"><StudioIcon.Plus /></button>
                                            {ENV_PRESETS.map((env) => (
                                                <button
                                                    key={env.id}
                                                    type="button"
                                                    className={`at-circle-btn ${activeEnv?.id === env.id ? 'active' : ''}`}
                                                    style={!env.thumb ? { background: env.sphereCss } : undefined}
                                                    onClick={() => onEnvSelect?.(env)}
                                                    title={env.name}
                                                    aria-label={env.name}
                                                >
                                                    {env.thumb && (
                                                        <img src={env.thumb} alt={env.name} className="at-swatch-img" loading="lazy" />
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {lightSubTab === 'gemEnv' && (
                                    <div className="at-section">
                                        <div className="at-active-pill" title={activeGemEnv?.name}>
                                            <span className="at-active-dot" style={{ background: '#38bdf8' }} />
                                            <span>{activeGemEnv?.name || 'Diamond EXR 002'}</span>
                                        </div>
                                        <input ref={gemEnvFileRef} type="file" accept=".hdr,.exr" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadCustomGemEnv?.(f); e.target.value = '' }} />
                                        <div className="at-swatch-grid at-swatch-grid-clean">
                                            <button type="button" className="at-circle-btn" onClick={() => onGemEnvSelect?.(GEM_ENV_PRESETS[0])} title="Reset Gem HDR"><StudioIcon.ResetCircle /></button>
                                            <button type="button" className="at-circle-btn" onClick={() => gemEnvFileRef.current?.click()} title="Upload Diamond .HDR / .EXR"><StudioIcon.Plus /></button>
                                            {GEM_ENV_PRESETS.map((env) => (
                                                <button
                                                    key={env.id}
                                                    type="button"
                                                    className={`at-circle-btn ${activeGemEnv?.id === env.id ? 'active' : ''}`}
                                                    onClick={() => onGemEnvSelect?.(env)}
                                                    title={env.name}
                                                    aria-label={env.name}
                                                >
                                                    {env.thumb ? (
                                                        <img src={env.thumb} alt={env.name} className="at-swatch-img" loading="lazy" />
                                                    ) : env.id === 'gem-match-scene' ? (
                                                        <StudioIcon.Link />
                                                    ) : (
                                                        <FacetedGemSwatch color={env.tint || '#ffffff'} contrast={env.contrast || 1} />
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        {/* 4. STAGE BACKDROPS & GROUND SHADOWS */}
                        {activeTab === 'stage' && (
                            <>
                                <div className="at-section">
                                    <div className="at-sec-head">
                                        <span className="at-sec-label">Studio Backdrop</span>
                                        <input
                                            type="color"
                                            value={customBgHex}
                                            onChange={(e) => {
                                                setCustomBgHex(e.target.value)
                                                onBgColorChange?.(e.target.value)
                                            }}
                                            title="Custom Backdrop Color"
                                        />
                                    </div>
                                    <div className="at-active-pill" title={activeBgSwatch?.name}>
                                        <span className="at-active-dot" style={{ background: activeBgSwatch?.bgColor || '#ffffff' }} />
                                        <span>{activeBgSwatch?.name || 'Aurum Cyclorama White'}</span>
                                    </div>
                                    <input ref={bgFileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadCustomBg?.(f); e.target.value = '' }} />
                                    <div className="at-swatch-grid at-swatch-grid-clean">
                                        <button type="button" className="at-circle-btn" onClick={() => onBgSwatchSelect?.(BACKGROUND_SWATCHES[0])} title="Reset White"><StudioIcon.ResetCircle /></button>
                                        <button type="button" className="at-circle-btn" onClick={() => bgFileRef.current?.click()} title="Upload Image"><StudioIcon.Plus /></button>
                                        {BACKGROUND_SWATCHES.map((bg) => (
                                            <button
                                                key={bg.id}
                                                type="button"
                                                className={`at-circle-btn ${activeBgSwatch?.id === bg.id ? 'active' : ''}`}
                                                style={!bg.thumb ? { background: bg.swatchCss } : undefined}
                                                onClick={() => onBgSwatchSelect?.(bg)}
                                                title={bg.name}
                                                aria-label={bg.name}
                                            >
                                                {bg.thumb && (
                                                    <img src={bg.thumb} alt={bg.name} className="at-swatch-img" loading="lazy" />
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="at-section">
                                    <div className="at-sec-head">
                                        <span className="at-sec-label">Matte &amp; Texture Finish</span>
                                        <input
                                            type="checkbox"
                                            checked={backdropConfig?.matteEnabled !== false}
                                            onChange={(e) => onBackdropChange?.({ matteEnabled: e.target.checked })}
                                            aria-label="Toggle Matte Finish"
                                            title="Enable or disable photographic matte suede grain"
                                        />
                                    </div>
                                    <div className="at-segmented" aria-label="Matte Finish Apply Target">
                                        {[
                                            { id: 'floor', label: 'Floor Only' },
                                            { id: 'backdrop', label: 'Backdrop' },
                                            { id: 'both', label: 'Both' },
                                        ].map((sc) => (
                                            <button
                                                key={sc.id}
                                                type="button"
                                                disabled={backdropConfig?.matteEnabled === false}
                                                className={`at-seg-btn ${(backdropConfig?.matteScope || 'both') === sc.id ? 'active' : ''}`}
                                                onClick={() => onBackdropChange?.({ matteScope: sc.id, matteEnabled: true })}
                                            >
                                                {sc.label}
                                            </button>
                                        ))}
                                    </div>
                                    {backdropConfig?.matteEnabled !== false && (
                                        <div className="at-slider-row">
                                            <span className="at-row-label">Grain</span>
                                            <input
                                                type="range"
                                                className="at-range"
                                                min={0.1}
                                                max={2.0}
                                                step={0.05}
                                                value={backdropConfig?.matteStrength ?? 0.85}
                                                onChange={(e) => onBackdropChange?.({ matteStrength: Number(e.target.value) })}
                                            />
                                            <span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(backdropConfig?.matteStrength ?? 0.85).toFixed(2)}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="at-section">
                                    <span className="at-sec-label">Floor &amp; Showcase Stage</span>
                                    <div className="at-segmented" aria-label="Base Plane Blending Mode">
                                        {[
                                            { id: 'infinity', label: 'Infinity' },
                                            { id: 'pool', label: 'Spotlight' },
                                            { id: 'plane', label: 'Plane' },
                                        ].map((bm) => (
                                            <button
                                                key={bm.id}
                                                type="button"
                                                className={`at-seg-btn ${(pp?.groundBlendMode || 'infinity') === bm.id ? 'active' : ''}`}
                                                onClick={() => onPpChange?.('groundBlendMode', bm.id)}
                                            >
                                                {bm.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="at-segmented" aria-label="Showcase Surface Finish">
                                        <button
                                            type="button"
                                            className={`at-seg-btn ${pp?.groundReflection && (pp?.groundRoughness ?? 0.02) < 0.08 ? 'active' : ''}`}
                                            onClick={() => onPpChange?.({ groundEnabled: true, groundReflection: true, bakedShadows: false, groundRoughness: 0.016, groundMetalness: 0.95, groundOpacity: 0.34, softContactShadow: true })}
                                        >
                                            Mirror
                                        </button>
                                        <button
                                            type="button"
                                            className={`at-seg-btn ${pp?.groundReflection && (pp?.groundRoughness ?? 0.02) >= 0.08 ? 'active' : ''}`}
                                            onClick={() => onPpChange?.({ groundEnabled: true, groundReflection: true, bakedShadows: false, groundRoughness: 0.18, groundMetalness: 0.72, groundOpacity: 0.28, softContactShadow: true })}
                                        >
                                            Satin
                                        </button>
                                        <button
                                            type="button"
                                            className={`at-seg-btn ${!pp?.groundReflection && pp?.groundEnabled !== false ? 'active' : ''}`}
                                            onClick={() => onPpChange?.({ groundEnabled: true, groundReflection: false, bakedShadows: true, groundRoughness: 1.0, groundMetalness: 0.0, groundOpacity: 1.0, softContactShadow: false })}
                                        >
                                            Soft Shadow
                                        </button>
                                    </div>
                                    <div className="at-ground-grid">
                                        {GROUND_SHADOW_PRESETS.map((gp) => (
                                            <button
                                                key={gp.id}
                                                type="button"
                                                className={`at-ground-card ${activeGroundPreset?.id === gp.id ? 'active' : ''}`}
                                                onClick={() => onGroundPresetSelect?.(gp)}
                                                title={gp.description || gp.name}
                                            >
                                                {gp.thumb && (
                                                    <img src={gp.thumb} alt={gp.name} className="at-ground-thumb" loading="lazy" />
                                                )}
                                                <span className="at-ground-title">{gp.name}</span>
                                            </button>
                                        ))}
                                    </div>
                                    <label className="at-row" style={{ cursor: 'pointer' }}>
                                        <span className="at-row-label">Planar Reflection</span>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(pp?.groundReflection)}
                                            onChange={(e) => onPpChange?.({
                                                groundEnabled: true,
                                                groundReflection: e.target.checked,
                                                bakedShadows: !e.target.checked,
                                                softContactShadow: e.target.checked ? true : Boolean(pp?.softContactShadow),
                                            })}
                                        />
                                    </label>
                                    {pp?.groundReflection && (
                                        <>
                                            <div className="at-slider-row">
                                                <span className="at-row-label">Mirror Blur</span>
                                                <input type="range" className="at-range" min={0.01} max={0.35} step={0.01} value={pp?.groundRoughness ?? 0.02} onChange={(e) => onPpChange?.('groundRoughness', Number(e.target.value))} />
                                                <span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(pp?.groundRoughness ?? 0.02).toFixed(2)}</span>
                                            </div>
                                            <div className="at-slider-row">
                                                <span className="at-row-label">Reflect Depth</span>
                                                <input type="range" className="at-range" min={0.1} max={0.85} step={0.02} value={pp?.groundOpacity ?? 0.34} onChange={(e) => onPpChange?.('groundOpacity', Number(e.target.value))} />
                                                <span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(pp?.groundOpacity ?? 0.34).toFixed(2)}</span>
                                            </div>
                                        </>
                                    )}
                                    <label className="at-row" style={{ cursor: 'pointer' }}>
                                        <span className="at-row-label">Contact Halo Pad</span>
                                        <input type="checkbox" checked={Boolean(pp?.softContactShadow)} onChange={(e) => onPpChange?.('softContactShadow', e.target.checked)} />
                                    </label>
                                    <label className="at-row" style={{ cursor: 'pointer' }}>
                                        <span className="at-row-label">Cast Key Shadow</span>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(pp?.bakedShadows && !pp?.groundReflection)}
                                            onChange={(e) => onPpChange?.({
                                                groundEnabled: true,
                                                bakedShadows: e.target.checked,
                                                groundReflection: e.target.checked ? false : Boolean(pp?.groundReflection),
                                            })}
                                        />
                                    </label>
                                    {pp?.bakedShadows && !pp?.groundReflection && (
                                        <>
                                            <div className="at-slider-row">
                                                <span className="at-row-label">Shadow Soft</span>
                                                <input type="range" className="at-range" min={0.08} max={1.0} step={0.02} value={pp?.shadowSpread ?? 0.30} onChange={(e) => onPpChange?.('shadowSpread', Number(e.target.value))} />
                                                <span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(pp?.shadowSpread ?? 0.30).toFixed(2)}</span>
                                            </div>
                                            <div className="at-slider-row">
                                                <span className="at-row-label">Shadow Depth</span>
                                                <input type="range" className="at-range" min={0.1} max={1.5} step={0.05} value={pp?.shadowIntensity ?? 0.62} onChange={(e) => onPpChange?.('shadowIntensity', Number(e.target.value))} />
                                                <span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(pp?.shadowIntensity ?? 0.62).toFixed(2)}</span>
                                            </div>
                                            <div className="at-slider-row">
                                                <span className="at-row-label">Light Angle</span>
                                                <input type="range" className="at-range" min={-3.14} max={3.14} step={0.05} value={pp?.shadowAngle ?? 0.785} onChange={(e) => onPpChange?.({ shadowAngle: Number(e.target.value), shadowDirection: undefined })} />
                                                <span className="at-num-box" style={{ lineHeight: '24px' }}>{Math.round(((pp?.shadowAngle ?? 0.785) * 180) / Math.PI)}°</span>
                                            </div>
                                            <button type="button" className="at-btn at-btn-primary" onClick={onBakeShadows}>
                                                Re-Bake Ground Shadows
                                            </button>
                                        </>
                                    )}
                                    <div className="at-slider-row">
                                        <span className="at-row-label">Stage Glow</span>
                                        <input type="range" className="at-range" min={0.4} max={2.5} step={0.05} value={lighting?.envIntensity ?? 1.0} onChange={(e) => onLightingChange?.('envIntensity', Number(e.target.value))} />
                                        <span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(lighting?.envIntensity ?? 1.0).toFixed(2)}</span>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* 5. STUDIO: CATALOG, LOOKS, TRY-ON AR & ENGRAVING */}
                        {activeTab === 'tryon' && (
                            <>
                                <div className="at-section">
                                    <span className="at-sec-label">Jewelry Pieces</span>
                                    {STUDIO_MODELS.map((m) => (
                                        <button
                                            key={m.id}
                                            type="button"
                                            className={`at-list-item ${selectedModel?.id === m.id ? 'active' : ''}`}
                                            onClick={() => onSelectModel?.(m)}
                                        >
                                            <span>{m.name}</span>
                                            <span style={{ fontSize: 10.5, opacity: 0.7 }}>{m.category}</span>
                                        </button>
                                    ))}
                                </div>

                                <div className="at-section">
                                    <span className="at-sec-label">Curated Looks</span>
                                    {PLAYGROUND_LOOKS.map((look) => (
                                        <button key={look.id} type="button" className="at-list-item" onClick={() => onApplyPlaygroundLook?.(look)}>
                                            <span>{look.name}</span>
                                        </button>
                                    ))}
                                </div>

                                {(configurators.materialVariations?.length > 0 || configurators.switchVariations?.length > 0) && (
                                    <div className="at-section">
                                        <span className="at-sec-label">Embedded Variants</span>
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
                                    </div>
                                )}

                                <div className="at-section">
                                    <span className="at-sec-label">Virtual Hand Try-On</span>
                                    <input ref={tryonPhotoRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onStartTryonPhoto?.(f); e.target.value = '' }} />
                                    <div className="at-btn-grid">
                                        <button type="button" className="at-btn at-btn-primary" onClick={() => onStartTryonPhoto?.(null)}>Studio Hand</button>
                                        <button type="button" className="at-btn" onClick={() => tryonPhotoRef.current?.click()}>Hand Photo</button>
                                    </div>
                                    <button type="button" className="at-btn" onClick={onStartTryonWebcam}>Live Camera AR</button>
                                    {tryonState?.active && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4 }}>
                                            <button type="button" className="at-btn" style={{ color: '#dc2626' }} onClick={onStopTryon}>Exit Try-On</button>
                                            <div className="at-slider-row"><span className="at-row-label">Pos X</span><input type="range" className="at-range" min={-1} max={1} step={0.02} value={tryonState.x} onChange={(e) => onUpdateTryonPlacement?.({ ...tryonState, x: Number(e.target.value) })} /><span className="at-num-box" style={{ lineHeight: '24px' }}>{tryonState.x.toFixed(2)}</span></div>
                                            <div className="at-slider-row"><span className="at-row-label">Pos Y</span><input type="range" className="at-range" min={-1} max={1} step={0.02} value={tryonState.y} onChange={(e) => onUpdateTryonPlacement?.({ ...tryonState, y: Number(e.target.value) })} /><span className="at-num-box" style={{ lineHeight: '24px' }}>{tryonState.y.toFixed(2)}</span></div>
                                            <div className="at-slider-row"><span className="at-row-label">Scale</span><input type="range" className="at-range" min={0.1} max={1.5} step={0.02} value={tryonState.scale} onChange={(e) => onUpdateTryonPlacement?.({ ...tryonState, scale: Number(e.target.value) })} /><span className="at-num-box" style={{ lineHeight: '24px' }}>{tryonState.scale.toFixed(2)}</span></div>
                                            <div className="at-slider-row"><span className="at-row-label">Pitch</span><input type="range" className="at-range" min={-90} max={90} step={1} value={tryonState.rotX} onChange={(e) => onUpdateTryonPlacement?.({ ...tryonState, rotX: Number(e.target.value) })} /><span className="at-num-box" style={{ lineHeight: '24px' }}>{tryonState.rotX}</span></div>
                                            <div className="at-slider-row"><span className="at-row-label">Roll</span><input type="range" className="at-range" min={-180} max={180} step={1} value={tryonState.rotZ} onChange={(e) => onUpdateTryonPlacement?.({ ...tryonState, rotZ: Number(e.target.value) })} /><span className="at-num-box" style={{ lineHeight: '24px' }}>{tryonState.rotZ}</span></div>
                                        </div>
                                    )}
                                </div>

                                <div className="at-section">
                                    <span className="at-sec-label">Band Engraving</span>
                                    <input type="text" className="at-search" style={{ paddingLeft: 10 }} value={engraveText} onChange={(e) => setEngraveText(e.target.value)} placeholder="Engraving text..." />
                                    <div className="at-row">
                                        <select className="at-select" value={engraveFont} onChange={(e) => setEngraveFont(e.target.value)}>
                                            <option value="serif">Serif</option>
                                            <option value="sans-serif">Sans</option>
                                            <option value="cursive">Script</option>
                                            <option value="monospace">Mono</option>
                                        </select>
                                        <input type="color" value={engraveColor} onChange={(e) => setEngraveColor(e.target.value)} />
                                    </div>
                                    <div className="at-slider-row">
                                        <span className="at-row-label">Size</span>
                                        <input type="range" className="at-range" min={24} max={120} step={2} value={engraveSize} onChange={(e) => setEngraveSize(Number(e.target.value))} />
                                        <span className="at-num-box" style={{ lineHeight: '24px' }}>{engraveSize}</span>
                                    </div>
                                    <button type="button" className="at-btn at-btn-primary" onClick={() => onEngraveText?.({ text: engraveText, fontFamily: engraveFont, textColor: engraveColor, fontSize: engraveSize })}>
                                        Apply Engraving
                                    </button>
                                </div>
                            </>
                        )}

                        {/* 6. EXPORT, IMPORT & RENDER QUALITY */}
                        {activeTab === 'export' && (
                            <>
                                <div className="at-section">
                                    <span className="at-sec-label">Renders & 3D Export</span>
                                    <div className="at-row"><span className="at-row-label">Use Watermark in Images</span><input type="checkbox" checked={exportWatermark} onChange={(e) => onToggleExportWatermark?.(e.target.checked)} /></div>
                                    <div className="at-row">
                                        <span className="at-row-label">Watermark Logo</span>
                                        <select className="at-select" style={{ maxWidth: 146 }} value={watermarkVariant} onChange={(e) => onChangeWatermarkVariant?.(e.target.value)}>
                                            {WATERMARK_VARIANTS.map((w) => (
                                                <option key={w.id} value={w.id}>{w.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <button type="button" className="at-btn at-btn-primary" onClick={onExportSnapshot}>Download PNG Render</button>
                                    <div className="at-btn-grid">
                                        <button type="button" className="at-btn" disabled={batchRunning} onClick={async () => { setBatchRunning(true); try { await onExportBatch?.() } finally { setBatchRunning(false) } }}>
                                            {batchRunning ? 'Rendering...' : '4-Angle Batch'}
                                        </button>
                                        <button type="button" className="at-btn" disabled={recording} onClick={async () => { setRecording(true); try { await onRecord360?.({ durationMs: 4000 }) } finally { setRecording(false) } }}>
                                            {recording ? 'Recording...' : '360° Video'}
                                        </button>
                                        <button type="button" className="at-btn" onClick={() => onExportGlb?.(true)}>Draco GLB</button>
                                        <button type="button" className="at-btn" onClick={() => onExportGlb?.(false)}>Raw GLB</button>
                                    </div>
                                </div>

                                <div className="at-section">
                                    <span className="at-sec-label">Import & Presets</span>
                                    <input ref={modelFileRef} type="file" accept=".glb,.gltf,.3dm,.obj,.fbx,.hdr,.exr,.png,.jpg,.jpeg,.webp,.json,.vjson" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportLocalFile?.(f); e.target.value = '' }} />
                                    <input ref={vjsonFileRef} type="file" accept=".json,.vjson" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportVjsonFile?.(f); e.target.value = '' }} />
                                    <button type="button" className="at-btn" onClick={() => modelFileRef.current?.click()}>Import .GLB / .3DM / .HDR</button>
                                    <div className="at-btn-grid">
                                        <button type="button" className="at-btn" onClick={onExportVjson}>Save .vjson</button>
                                        <button type="button" className="at-btn" onClick={() => vjsonFileRef.current?.click()}>Load .vjson</button>
                                    </div>
                                    <div className="at-row"><span className="at-row-label">Auto Center</span><input type="checkbox" checked={dropOptions.autoCenter} onChange={(e) => onDropOptionsChange?.('autoCenter', e.target.checked)} /></div>
                                    <div className="at-row"><span className="at-row-label">Auto Scale</span><input type="checkbox" checked={dropOptions.autoScale} onChange={(e) => onDropOptionsChange?.('autoScale', e.target.checked)} /></div>
                                    <div className="at-slider-row"><span className="at-row-label">Scale Radius</span><input type="range" className="at-range" min={0.5} max={5} step={0.1} value={dropOptions.autoScaleRadius} onChange={(e) => onDropOptionsChange?.('autoScaleRadius', Number(e.target.value))} /><span className="at-num-box" style={{ lineHeight: '24px' }}>{Number(dropOptions.autoScaleRadius).toFixed(2)}</span></div>
                                </div>

                                <div className="at-section">
                                    <span className="at-sec-label">Quality & Theme</span>
                                    <div className="at-segmented" role="group" aria-label="Render Quality & Resolution">
                                        {[
                                            { id: 'low', label: 'Low' },
                                            { id: 'medium', label: 'Medium' },
                                            { id: 'ultra', label: 'Ultra' },
                                        ].map((q) => (
                                            <button
                                                key={q.id}
                                                type="button"
                                                className={`at-seg-btn ${qualityTier === q.id ? 'active' : ''}`}
                                                onClick={() => onQualityTierChange?.(q.id)}
                                            >
                                                {q.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="at-row"><span className="at-row-label">Dark Studio Theme</span><input type="checkbox" checked={darkTheme} onChange={onToggleTheme} /></div>
                                    <div className="at-row"><span className="at-row-label">Temporal AA (TAA)</span><input type="checkbox" checked={pp.taa} onChange={(e) => onPpChange?.('taa', e.target.checked)} /></div>
                                    <div className="at-row"><span className="at-row-label">Progressive Sampling</span><input type="checkbox" checked={pp.progressive} onChange={(e) => onPpChange?.('progressive', e.target.checked)} /></div>
                                    <div className="at-slider-row"><span className="at-row-label">Frames</span><input type="range" className="at-range" min={8} max={64} step={4} value={pp.progressiveFrames} onChange={(e) => onPpChange?.('progressiveFrames', Number(e.target.value))} /><span className="at-num-box" style={{ lineHeight: '24px' }}>{pp.progressiveFrames}</span></div>
                                    <div className="at-row" style={{ fontSize: 11.5 }}><span>Model: <b>{selectedModel?.id}</b></span><span><b>{detectedGems.length}</b> Gems · <b>{detectedMetals.length}</b> Metals</span></div>
                                </div>
                            </>
                        )}
                    </div>
                </aside>
                )}
            </div>
        </div>
    )
}
