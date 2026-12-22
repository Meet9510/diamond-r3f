/**
 * Aurum Studio 3D by Kakadiya Technologies — Warm Alabaster, Espresso & Champagne Gold (60:30:10) 3D Experience
 * Proprietary software owned by Kakadiya Technologies. Unauthorized reverse engineering or cloning prohibited.
 */
import React, { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FacetedGemSwatch, StudioIcon } from './StudioIcons'
import {
    BACKGROUND_SWATCHES,
    GEM_PRESETS,
    GROUND_SHADOW_PRESETS,
    METAL_PRESETS,
    SCENE_PRESETS,
} from '../presets/presets'
import { getDeviceQualityProfile } from '../../engine/qualityProfiles'
import sdkManifest from '../presets/sdkManifest.json'
import '../styles/landing.css'

const STUDIO_DEFAULT_SCENE = SCENE_PRESETS[0]
const STUDIO_DEFAULT_GROUND =
    GROUND_SHADOW_PRESETS.find((g) => g.id === STUDIO_DEFAULT_SCENE.groundPresetId) || GROUND_SHADOW_PRESETS[0]

function buildLandingGemOptical(gem, isMobile = false) {
    const rawBounces = gem?.bounces ?? 6
    return {
        ior: gem?.ior ?? 2.4,
        dispersion: Math.min(0.1, gem?.dispersion ?? 0.004),
        bounces: isMobile ? Math.min(4, rawBounces) : rawBounces,
        transmission: gem?.transmission ?? 0.0,
        absorption: gem?.absorption ?? 1.0,
        reflectivity: gem?.reflectivity ?? gem?.crownStrength ?? 0.46,
        gammaFactor: gem?.gammaFactor ?? gem?.gamma ?? 1.09,
        squashFactor: gem?.squashFactor ?? 0.98,
        geometryFactor: gem?.geometryFactor ?? 0.5,
        boostR: gem?.boostR ?? 2.0,
        boostG: gem?.boostG ?? 2.0,
        boostB: gem?.boostB ?? 2.0,
        sparkleBoost: gem?.sparkleBoost ?? 1.0,
        envMapIntensity: gem?.envMapIntensity ?? 1.5,
        separateEnvMapIntensity: true,
        envMapRotationOffset: 0.0,
        envMapIndex: 0,
        diamondOrientedEnvMap: 0,
        inclusionsEnabled: Boolean(gem?.inclusionsEnabled),
        inclusionBlur: gem?.inclusionBlur ?? 0.12,
        inclusionRoughness: gem?.inclusionRoughness ?? 0.08,
        inclusionSurfaceScale: gem?.inclusionSurfaceScale ?? 1.87,
        inclusionBumpScale: gem?.inclusionBumpScale ?? 0.01,
        inclusionScale: gem?.inclusionScale ?? 1.96,
        inclusionNormalScale: gem?.inclusionNormalScale ?? 0.5,
        variableBlur: gem?.variableBlur ?? 0.18,
    }
}

const AurumJewelEngine = lazy(() => import('../../engine/AurumJewelEngine'))

// Creator social links shown via icons in the footer
const CREATOR_LINKS = {
    linkedin: 'https://www.linkedin.com/in/meet-kakadiya-9a0498317/',
    portfolio: 'https://meetkakadiya.vercel.app/',
    github: 'https://github.com/Meet9510',
    repo: 'https://github.com/Meet9510/diamond-r3f',
}

const SHOWCASE_MODELS = [
    { id: 'solitaire_halo.glb', name: 'Solitaire Halo', path: '/models/solitaire_halo.glb', heroPosition: [0.22, 0.62, 0.96] },
    { id: '01_clean.glb', name: 'Royal Cathedral', path: '/models/01_clean.glb', heroPosition: [0.25, 0.72, 0.96] },
    { id: 'marquise_cluster.glb', name: 'Marquise Cluster', path: '/models/marquise_cluster.glb', heroPosition: [-0.05, 0.45, 0.95] },
]

const SHOWCASE_STAGES = ['bg-white', 'bg-travertine', 'bg-pearl-grad', 'bg-teal-spotlight']
const SHOWCASE_METAL_IDS = ['yellow-gold', 'rose-gold', 'platinum', 'white-gold']
const SHOWCASE_GEM_IDS = ['diamond-d-colorless', 'fancy-pink', 'sapphire', 'ruby', 'emerald', 'champagne']

// 3 flattering crown-forward camera stages driven smoothly by scroll
const CAMERA_KEYFRAMES = [
    { p: 0.0, azimuth: 0.30, polar: 1.04, distScale: 1.54, shiftX: 0.34, shiftY: 0.02 },
    { p: 0.50, azimuth: -0.32, polar: 0.72, distScale: 1.42, shiftX: -0.26, shiftY: 0.0 },
    { p: 1.0, azimuth: 0.88, polar: 0.96, distScale: 1.56, shiftX: 0.28, shiftY: 0.0 },
]

// Whole-jewelry everyday color transitions paired automatically per scroll stage
const SCROLL_STAGE_THEMES = [
    { label: '18K Yellow Gold', metalId: 'yellow-gold', gemId: 'diamond-d-colorless' },
    { label: '18K Rose Edition', metalId: 'rose-gold', gemId: 'fancy-pink' },
    { label: 'Platinum Royale', metalId: 'platinum', gemId: 'sapphire' },
]

const CURATED_COLLECTIONS = [
    {
        id: 'solitaire-classic',
        modelId: 'solitaire_halo.glb',
        title: 'Dual-Tone Solitaire Halo',
        creator: '18K Yellow Gold & PT950 · Clear Diamond',
        tag: 'Classic Bridal',
        image: '/images/gallery-solitaire-travertine.png',
        gemId: 'diamond-d-colorless',
        metalId: 'yellow-gold',
        bgSwatchId: 'bg-travertine',
        layout: 'wide',
    },
    {
        id: 'dragonfly-sapphire',
        modelId: 'ring.glb',
        title: 'Royal Sapphire Marquise',
        creator: 'White Gold · Infinite Studio Stage',
        tag: 'Fine Sapphire',
        image: '/images/gallery-dragonfly-sapphire.png',
        gemId: 'sapphire',
        metalId: 'platinum',
        bgSwatchId: 'bg-white',
        layout: 'tall',
    },
    {
        id: 'cluster-rose',
        modelId: 'marquise_cluster.glb',
        title: 'Morganite Rose Pavé',
        creator: '18K Rose Gold · Soft Studio Silk',
        tag: 'Bridal Couture',
        image: '/images/gallery-cluster-rose.png',
        gemId: 'morganite',
        metalId: 'rose-gold',
        bgSwatchId: 'bg-pearl-grad',
        layout: 'tall',
    },
    {
        id: 'cathedral-diamond',
        modelId: '01_clean.glb',
        title: 'Royal Cathedral White Halo',
        creator: 'Platinum PT950 · Petrol Teal Stage',
        tag: 'Architectural Cut',
        image: '/images/gallery-cathedral-diamond.png',
        gemId: 'diamond-d-colorless',
        metalId: 'platinum',
        bgSwatchId: 'bg-teal-spotlight',
        layout: 'wide',
    },
    {
        id: 'cathedral-emerald',
        modelId: '01_clean.glb',
        title: 'Colombian Emerald & Gold',
        creator: 'Natural Inclusions · Graphite Studio',
        tag: 'Collector Edition',
        image: '/images/gallery-cathedral-emerald.png',
        gemId: 'emerald',
        metalId: 'yellow-gold',
        bgSwatchId: 'bg-slate-graphite',
        layout: 'standard',
    },
    {
        id: 'solitaire-obsidian',
        modelId: 'solitaire_halo.glb',
        title: 'Obsidian Gold Solitaire',
        creator: '18K Yellow Gold · High-Fire Optics',
        tag: 'Noir Showcase',
        image: '/images/gallery-solitaire-obsidian.png',
        gemId: 'diamond-d-colorless',
        metalId: 'yellow-gold',
        bgSwatchId: 'bg-gold-obsidian',
        layout: 'standard',
    },
]

const DEPTH_PANELS = [
    {
        id: 'tryon',
        image: '/images/hero-tryon-hand.jpg',
        kicker: 'Try-On Presentation',
        title: 'Natural Hand Scale & Proportion',
    },
    {
        id: 'crown',
        image: '/images/gallery-cathedral-diamond.png',
        kicker: 'Diamond Optics',
        title: 'Physical Dispersion & Watermarked Exports',
    },
    {
        id: 'craft',
        image: '/images/gallery-cluster-rose.png',
        kicker: 'Atelier Finishing',
        title: 'Planar Reflections & Isolated Alloys',
    },
]

const PLATFORM_SERVICES = [
    {
        num: '01 · Studio Configurator',
        title: 'Real-Time WebGL Jewelry Studio',
        desc: 'Interactive alloy switching (18K Gold, Rose, Platinum, Black Rhodium), isolated solitaire & pavé stone selection, custom engraving, and AR hand try-on.',
        image: '/images/gallery-cathedral-diamond.png',
        cta: 'Open Live Studio',
        action: 'studio',
    },
    {
        num: '02 · Viewer SDK v3.0',
        title: 'Closed Shadow DOM Embed SDK',
        desc: 'Drop-in IIFE, ESM & <aurum-viewer> runtime with WeakMap scene isolation, frozen prototypes & zero user-token setup friction.',
        image: '/images/gallery-solitaire-obsidian.png',
        cta: 'Open SDK Docs',
        action: 'viewer-intro',
    },
    {
        num: '03 · Watermarked Imagery',
        title: 'Optical Exports & 360° Turntables',
        desc: 'Dual-EXR illumination, HDR Bloom star glints, infinity contact shadows, 4-angle batch capture & automated contrast-aware Aurum watermarking.',
        image: '/images/gallery-cathedral-emerald.png',
        cta: 'Browse Sculptures',
        action: 'collections',
    },
    {
        num: '04 · CAD & Release Pipeline',
        title: 'Native .3DM / .GLB & v1–v3 Engine',
        desc: 'Client-side Rhino .3DM, Draco .GLB, .OBJ & .FBX ingestion with automatic scaling, hierarchy trees, and documented v1 → v3 engine evolution.',
        image: '/images/gallery-solitaire-travertine.png',
        cta: 'View v1 → v3 Changelog',
        action: 'viewer-changelog',
    },
]

const SDK_HERO_SNIPPET = `<script src="${sdkManifest.files.iife.path}"
        integrity="${sdkManifest.files.iife.sri}"
        crossorigin="anonymous"></script>
<script>
  const viewer = new aurumViewer.Viewer('#stage', {
    modelUrl: '/models/solitaire_halo.glb',
    metalPreset: 'yellow-gold',
    gemPreset: 'diamond-d-colorless',
    bgColor: '#ffffff',
  }, {
    showLogo: true,
    showCard: true,
    autoRotate: true,
  });
</script>`

const DIFF_PILLARS = [
    {
        kicker: 'Physical Optics',
        title: 'Multi-Bounce Dispersion Over Flat Shading',
        desc: 'Native NURBS and Draco geometry render with calibrated diamond fire, spectral refraction, and clean 18K alloy mirror separation.',
    },
    {
        kicker: 'Precision Picking',
        title: 'Isolated Solitaire, Halo & Shank Controls',
        desc: 'Click individual stones or metal parts independently without color bleed across settings, prongs, or pave bands.',
    },
    {
        kicker: 'Studio Pipeline',
        title: 'Infinity Backdrop & Branded Watermarks',
        desc: 'Ground every CAD file in seamless shadows and export studio PNG photography pre-stamped with Aurum Studio 3D watermarks.',
    },
]

const FAQS = [
    {
        q: 'Which jewelry CAD formats can I open in Aurum Studio 3D?',
        a: 'Import Rhino .3DM, MatrixGold .GLB, Draco-compressed .GLB, .GLTF, .OBJ, and .FBX files directly in the browser. Hierarchies retain separate meshes for prongs, shanks, halos, and stones.',
    },
    {
        q: 'How are gemstones and precious alloys isolated during editing?',
        a: 'Every stone and metal group uses strict category isolation. Changing an 18K alloy or matte finish never tints gemstones, and selecting an individual stone isolates its shared material before applying custom dispersion.',
    },
    {
        q: 'How does the branded watermark export setting work?',
        a: 'Enable "Use Watermark in Images" in the Export panel or Inspector Config tab and pick from ribbon or crest variants. All exported PNG snapshots composite cleanly in the corner.',
    },
    {
        q: 'How does Aurum SDK v3.0 protect embedded models without requiring user tokens?',
        a: 'Developers embed directly via aurumViewer.Viewer or loadModelById without any auth token. Internally, the SDK seals Three.js Scene/Renderer/Mesh objects inside private module WeakMaps inside a closed Shadow DOM, freezes Viewer.prototype against bypasses, and strips debug symbols.',
    },
    {
        q: 'How is high FPS maintained on mobile devices?',
        a: 'Mobile viewports automatically adapt pixel scaling, single-pass progressive sampling, and light bounce counts so rotating and viewing gemstones stays smooth on phones and tablets.',
    },
]

class StageErrorBoundary extends Component {
    constructor(props) {
        super(props)
        this.state = { hasError: false }
    }
    static getDerivedStateFromError() {
        return { hasError: true }
    }
    componentDidCatch() {}
    render() {
        if (this.state.hasError) {
            return (
                <img
                    src="/images/gallery-solitaire-travertine.png"
                    alt="Aurum Studio 3D Solitaire Ring"
                    className="ak-theater-fallback"
                />
            )
        }
        return this.props.children
    }
}

function FooterSocialIcons() {
    return (
        <div className="ak-footer-icons" aria-label="Creator Social Links">
            <a href={CREATOR_LINKS.linkedin} target="_blank" rel="noreferrer" className="ak-icon-link" title="LinkedIn">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                </svg>
            </a>
            <a href={CREATOR_LINKS.portfolio} target="_blank" rel="noreferrer" className="ak-icon-link" title="Portfolio & Live Showroom">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="2" y1="12" x2="22" y2="12" />
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
            </a>
            <a href={CREATOR_LINKS.github} target="_blank" rel="noreferrer" className="ak-icon-link" title="GitHub (@Meet9510)">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.6.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.6.3 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5z" />
                </svg>
            </a>
        </div>
    )
}

function lerpNum(a, b, t) {
    return a + (b - a) * t
}

function smoothStep01(t) {
    const x = Math.max(0, Math.min(1, t))
    return x * x * (3 - 2 * x)
}

function sampleCameraForProgress(progress, isDesktop, isMobile = false) {
    const p = Math.max(0, Math.min(1, progress))
    let k0 = CAMERA_KEYFRAMES[0]
    let k1 = CAMERA_KEYFRAMES[CAMERA_KEYFRAMES.length - 1]
    for (let i = 0; i < CAMERA_KEYFRAMES.length - 1; i++) {
        if (p >= CAMERA_KEYFRAMES[i].p && p <= CAMERA_KEYFRAMES[i + 1].p) {
            k0 = CAMERA_KEYFRAMES[i]
            k1 = CAMERA_KEYFRAMES[i + 1]
            break
        }
    }
    const span = Math.max(0.0001, k1.p - k0.p)
    const localT = smoothStep01((p - k0.p) / span)
    return {
        azimuth: lerpNum(k0.azimuth, k1.azimuth, localT),
        polar: lerpNum(k0.polar, k1.polar, localT),
        distScale: lerpNum(k0.distScale, k1.distScale, localT) * (isMobile ? 1.14 : 1.0),
        shiftX: isDesktop ? lerpNum(k0.shiftX, k1.shiftX, localT) : 0,
        shiftY: isMobile ? -0.34 : lerpNum(k0.shiftY, k1.shiftY, localT),
    }
}

function actFromProgress(p) {
    if (p < 0.33) return 0
    if (p < 0.67) return 1
    return 2
}

export function LandingPage({ isDragging: parentDragging = false, onLaunchStudio, onOpenSdk }) {
    const fileInputRef = useRef(null)
    const theaterRef = useRef(null)
    const theaterBoxRef = useRef(null)
    const theaterApiRef = useRef(null)
    const depthCardsRef = useRef([])
    const compareStageRef = useRef(null)
    const compareTargetPctRef = useRef(26)
    const compareCurrentPctRef = useRef(26)
    const compareDraggingRef = useRef(false)

    const [isMobileView, setIsMobileView] = useState(
        () => (typeof window !== 'undefined' ? window.innerWidth < 768 : false)
    )

    const targetPoseRef = useRef(sampleCameraForProgress(0, !isMobileView && (typeof window === 'undefined' || window.innerWidth >= 1024), isMobileView))
    const currentPoseRef = useRef(sampleCameraForProgress(0, !isMobileView && (typeof window === 'undefined' || window.innerWidth >= 1024), isMobileView))
    const scrollProgressRef = useRef(0)
    const userOrbitedAct4Ref = useRef(false)

    const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
    const [dropActive, setDropActive] = useState(false)
    const [activeAct, setActiveAct] = useState(0)

    // Everyday fine jewelry start: 18K Yellow Gold + Studio D-Colorless High-Fire Diamond
    const [theaterReady, setTheaterReady] = useState(false)
    const [modelId, setModelId] = useState('solitaire_halo.glb')
    const [metalId, setMetalId] = useState('yellow-gold')
    const [gemId, setGemId] = useState('diamond-d-colorless')
    const [stageId, setStageId] = useState('bg-white')
    const [showHotspots, setShowHotspots] = useState(true)
    const [hotspots, setHotspots] = useState([])
    const [openPinId, setOpenPinId] = useState(null)
    const [centerGemUuid, setCenterGemUuid] = useState(null)
    const [meshConfig, setMeshConfig] = useState({})
    const hotspotPosCbRef = useRef(null)
    const hotspotElsRef = useRef(new Map())
    const hotspotLatestRef = useRef({})
    const [openFaq, setOpenFaq] = useState(0)

    useEffect(() => {
        const onResize = () => setIsMobileView(window.innerWidth < 768)
        window.addEventListener('resize', onResize, { passive: true })
        return () => window.removeEventListener('resize', onResize)
    }, [])

    const activeModel = useMemo(
        () => SHOWCASE_MODELS.find((m) => m.id === modelId) || SHOWCASE_MODELS[0],
        [modelId]
    )
    const activeMetal = useMemo(
        () => METAL_PRESETS.find((m) => m.id === metalId) || METAL_PRESETS[1],
        [metalId]
    )
    const activeGem = useMemo(
        () => GEM_PRESETS.find((g) => g.id === gemId) || GEM_PRESETS[0],
        [gemId]
    )
    const activeBg = useMemo(
        () => BACKGROUND_SWATCHES.find((b) => b.id === stageId) || BACKGROUND_SWATCHES[0],
        [stageId]
    )
    const metalList = useMemo(
        () => SHOWCASE_METAL_IDS.map((id) => METAL_PRESETS.find((m) => m.id === id)).filter(Boolean),
        []
    )
    const gemList = useMemo(
        () => SHOWCASE_GEM_IDS.map((id) => GEM_PRESETS.find((g) => g.id === id)).filter(Boolean),
        []
    )

    const theaterQualityTier = isMobileView ? 'medium' : 'ultra'
    const isAlabasterStage = stageId === 'bg-white'
    const theaterPp = useMemo(() => {
        const g = activeBg.ground || {}
        const prof = getDeviceQualityProfile(theaterQualityTier)
        return {
            taa: false,
            progressive: true,
            progressiveFrames: prof.maxProgressiveFrames,
            tonemap: true,
            toneMapping: 'aces',
            exposure: STUDIO_DEFAULT_SCENE.exposure ?? 1.0,
            saturation: 1.0,
            contrast: 1.0,
            tonemapBackground: !isAlabasterStage,
            bloom: true,
            bloomIntensity: STUDIO_DEFAULT_SCENE.bloomIntensity ?? 0.2,
            bloomThreshold: 2.0,
            bloomSoftThreshold: 0.5,
            bloomRadius: 0.6,
            bloomPower: 1.0,
            bloomIterations: prof.bloomIterations,
            ssao: prof.ssaoAllowed,
            ssaoIntensity: 0.25,
            ssaoRadius: 1.0,
            ssaoBias: 0.001,
            ssr: prof.ssrAllowed,
            ssrIntensity: 1.0,
            ssrPower: 1.1,
            ssrTolerance: 0.5,
            ssBevel: false,
            ssContactShadows: false,
            dof: false,
            groundEnabled: g.enabled ?? STUDIO_DEFAULT_GROUND.enabled,
            bakedShadows: true,
            autoBakeShadows: true,
            groundReflection: false,
            physicalReflections: false,
            groundTransparent: true,
            groundBlendMode: 'infinity',
            autoFrustumSize: true,
            shadowFrustumSize: STUDIO_DEFAULT_GROUND.shadowFrustumSize ?? 6.5,
            groundSize: g.groundSize ?? STUDIO_DEFAULT_GROUND.size ?? 12,
            groundYOffset: 0.002,
            groundColor: isAlabasterStage ? '#2C2623' : (g.groundColor ?? STUDIO_DEFAULT_GROUND.color ?? '#ffffff'),
            groundRoughness: 1.0,
            groundMetalness: 0.0,
            groundOpacity: 1.0,
            groundMapMode: isAlabasterStage ? 'alphaMap' : (g.groundMapMode ?? 'alphaMap'),
            smoothShadow: true,
            shadowSpread: isAlabasterStage ? 0.58 : (g.shadowSpread ?? STUDIO_DEFAULT_GROUND.shadowSpread ?? 0.68),
            shadowFocus: STUDIO_DEFAULT_GROUND.shadowFocus ?? 0.72,
            shadowAngle: STUDIO_DEFAULT_GROUND.shadowAngle,
            shadowDirection: STUDIO_DEFAULT_GROUND.shadowDirection,
            shadowIntensity: isAlabasterStage ? 0.56 : (g.shadowIntensity ?? STUDIO_DEFAULT_GROUND.shadowIntensity ?? 0.78),
            softContactShadow: true,
        }
    }, [activeBg, isAlabasterStage, theaterQualityTier])

    const theaterBackdrop = useMemo(() => ({
        bgType: activeBg.bgType || 'solid',
        bgColor: isAlabasterStage ? '#FAF8F4' : (activeBg.bgColor || '#FAF8F4'),
        innerColor: isAlabasterStage ? '#FAF8F4' : (activeBg.innerColor || '#FAF8F4'),
        outerColor: isAlabasterStage ? '#FAF8F4' : (activeBg.outerColor || '#FAF8F4'),
        accentColor: activeBg.accentColor,
        matteEnabled: false,
        matteScope: 'both',
        matteStrength: 0.85,
    }), [activeBg, isAlabasterStage])

    const theaterMetalControls = useMemo(() => ({
        metalness: activeMetal.metalness ?? 1.0,
        roughness: activeMetal.roughness ?? 0.0,
        clearcoat: activeMetal.clearcoat ?? 0.0,
        clearcoatRoughness: activeMetal.clearcoatRoughness ?? 0.08,
        ior: 1.5,
        reflectivity: activeMetal.reflectivity ?? 0.55,
        envIntensity: activeMetal.envIntensity ?? 1.0,
        anisotropyEnabled: false,
        thinFilmEnabled: false,
        clearcoatTintEnabled: false,
    }), [activeMetal])

    const theaterLighting = useMemo(() => ({
        envIntensity: STUDIO_DEFAULT_SCENE.intensity ?? 1.0,
        envRotation: 0.0,
        gemEnvRotation: 0.0,
        cameraFov: 25,
        keyIntensity: 0,
        keyColor: '#ffffff',
        fillIntensity: 0,
        ambientIntensity: 0,
    }), [])

    const theaterAdvanced = useMemo(
        () => buildLandingGemOptical(activeGem, isMobileView),
        [activeGem, isMobileView]
    )

    useEffect(() => {
        const el = theaterBoxRef.current
        if (!el) return
        const allowScroll = (e) => {
            if (!e.ctrlKey) e.stopPropagation()
        }
        el.addEventListener('wheel', allowScroll, { capture: true, passive: true })
        return () => el.removeEventListener('wheel', allowScroll, { capture: true })
    }, [])

    useEffect(() => {
        hotspotPosCbRef.current = (posMap) => {
            if (!posMap) return
            hotspotLatestRef.current = posMap
            for (const [id, coords] of Object.entries(posMap)) {
                const el = hotspotElsRef.current.get(id)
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
        return () => { hotspotPosCbRef.current = null }
    }, [])

    useEffect(() => {
        if (!openPinId) return
        const close = (e) => {
            if (!e.target?.closest?.('.ak-pin-anchor')) setOpenPinId(null)
        }
        window.addEventListener('pointerdown', close, true)
        return () => window.removeEventListener('pointerdown', close, true)
    }, [openPinId])

    // Smooth 60fps desktop scroll camera choreography + subtle parallax cards (mobile uses static simple stage for max FPS)
    useEffect(() => {
        let rafId = 0
        let lastAct = 0

        const updateTargetsFromScroll = () => {
            const isMobile = window.innerWidth < 768
            const isDesktop = window.innerWidth >= 1024
            const theater = theaterRef.current
            if (theater) {
                const rect = theater.getBoundingClientRect()
                const travel = Math.max(1, rect.height - window.innerHeight)
                const progress = Math.max(0, Math.min(1, -rect.top / travel))
                scrollProgressRef.current = progress
                targetPoseRef.current = sampleCameraForProgress(progress, isDesktop, isMobile)
                const nextAct = actFromProgress(progress)
                if (nextAct !== lastAct) {
                    lastAct = nextAct
                    setActiveAct(nextAct)
                    const theme = SCROLL_STAGE_THEMES[nextAct]
                    if (theme) {
                        setMetalId(theme.metalId)
                        setGemId(theme.gemId)
                        setMeshConfig({})
                    }
                }
                if (progress < 0.65) userOrbitedAct4Ref.current = false
            }

            if (isDesktop) {
                const vh = window.innerHeight || 900
                depthCardsRef.current.forEach((card, idx) => {
                    if (!card) return
                    const r = card.getBoundingClientRect()
                    const centerNorm = Math.max(-1.2, Math.min(1.2, ((r.top + r.height * 0.5) - vh * 0.5) / vh))
                    const rotY = idx === 0 ? -centerNorm * 8 + 4 : idx === 2 ? centerNorm * 8 - 4 : 0
                    const rotX = centerNorm * 5
                    const dy = centerNorm * (idx === 1 ? -24 : 18)
                    card.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`
                })
            } else {
                depthCardsRef.current.forEach((card) => {
                    if (card && card.style.transform) card.style.transform = ''
                })
            }

            const cmpEl = compareStageRef.current
            if (cmpEl && !compareDraggingRef.current) {
                const cr = cmpEl.getBoundingClientRect()
                const vh = window.innerHeight || 900
                const span = Math.max(1, vh + cr.height)
                const rawP = (vh - cr.top) / span
                if (rawP >= -0.05 && rawP <= 1.05) {
                    const eased = smoothStep01((rawP - 0.16) / 0.68)
                    compareTargetPctRef.current = 16 + eased * 68
                }
            }
        }

        const tick = () => {
            const api = theaterApiRef.current
            if (api?.setScrollOrbitPose && !(scrollProgressRef.current >= 0.72 && userOrbitedAct4Ref.current)) {
                const cur = currentPoseRef.current
                const tgt = targetPoseRef.current
                const diff =
                    Math.abs(tgt.azimuth - cur.azimuth) +
                    Math.abs(tgt.polar - cur.polar) +
                    Math.abs(tgt.distScale - cur.distScale) +
                    Math.abs(tgt.shiftX - cur.shiftX) +
                    Math.abs(tgt.shiftY - cur.shiftY)
                if (diff > 0.0008) {
                    const ease = 0.16
                    cur.azimuth = lerpNum(cur.azimuth, tgt.azimuth, ease)
                    cur.polar = lerpNum(cur.polar, tgt.polar, ease)
                    cur.distScale = lerpNum(cur.distScale, tgt.distScale, ease)
                    cur.shiftX = lerpNum(cur.shiftX, tgt.shiftX, ease)
                    cur.shiftY = lerpNum(cur.shiftY, tgt.shiftY, ease)
                    api.setScrollOrbitPose(cur)
                }
            }

            const cmpEl = compareStageRef.current
            if (cmpEl) {
                const diffPct = Math.abs(compareTargetPctRef.current - compareCurrentPctRef.current)
                if (diffPct > 0.04) {
                    compareCurrentPctRef.current = lerpNum(compareCurrentPctRef.current, compareTargetPctRef.current, compareDraggingRef.current ? 0.45 : 0.14)
                    cmpEl.style.setProperty('--cmp-pct', `${compareCurrentPctRef.current.toFixed(2)}%`)
                }
            }
            rafId = requestAnimationFrame(tick)
        }

        updateTargetsFromScroll()
        window.addEventListener('scroll', updateTargetsFromScroll, { passive: true })
        window.addEventListener('resize', updateTargetsFromScroll, { passive: true })
        rafId = requestAnimationFrame(tick)

        return () => {
            cancelAnimationFrame(rafId)
            window.removeEventListener('scroll', updateTargetsFromScroll)
            window.removeEventListener('resize', updateTargetsFromScroll)
        }
    }, [])

    const applyGemToUuid = useCallback((uuid, swatch) => {
        if (!uuid || !swatch) return
        setMeshConfig((prev) => ({
            ...prev,
            [uuid]: {
                type: 'gem',
                gemPresetId: swatch.id,
                gemColor: swatch.color,
                optical: buildLandingGemOptical(swatch, isMobileView),
            },
        }))
    }, [isMobileView])

    const handleTheaterViewerReady = useCallback((api) => {
        theaterApiRef.current = api
        const isMobile = window.innerWidth < 768
        const pose = sampleCameraForProgress(scrollProgressRef.current, window.innerWidth >= 1024, isMobile)
        currentPoseRef.current = { ...pose }
        targetPoseRef.current = { ...pose }
        api?.setScrollOrbitPose?.(pose)
    }, [])

    const handleScenesDiscovered = useCallback((discovered) => {
        const sortedGems = [...(discovered?.gems || [])].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
        const center = sortedGems.find((g) => /004|center|main|solitaire/i.test(g.name || '')) || sortedGems[0]
        if (center?.uuid) setCenterGemUuid(center.uuid)
    }, [])

    const applyHotspotSwatch = useCallback((hs, swatch) => {
        if (hs.kind === 'gem') {
            setGemId(swatch.id)
            const targetIds = hs.targetUuids?.length ? hs.targetUuids : (centerGemUuid ? [centerGemUuid] : [])
            targetIds.forEach((uid) => applyGemToUuid(uid, swatch))
        } else {
            setMetalId(swatch.id)
        }
        setOpenPinId(null)
    }, [centerGemUuid, applyGemToUuid])

    const handleComparePointer = useCallback((clientX) => {
        const el = compareStageRef.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const pct = Math.max(4, Math.min(96, ((clientX - r.left) / Math.max(1, r.width)) * 100))
        compareTargetPctRef.current = pct
        compareCurrentPctRef.current = pct
        el.style.setProperty('--cmp-pct', `${pct.toFixed(2)}%`)
    }, [])

    const jumpToAct = (idx) => {
        const theater = theaterRef.current
        if (!theater) return
        userOrbitedAct4Ref.current = false
        const targets = [0, 0.50, 1.0]
        const travel = Math.max(1, theater.offsetHeight - window.innerHeight)
        const top = theater.offsetTop + targets[idx] * travel
        window.scrollTo({ top, behavior: 'smooth' })
    }

    const scrollToSection = (id) => {
        setMobileMenuOpen(false)
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    const handleLaunchCurrent = useCallback(() => {
        onLaunchStudio?.({
            model: modelId,
            metal: activeMetal,
            metalColor: activeMetal.hex,
            gem: activeGem,
            gemColor: activeGem.color,
            bgSwatchId: stageId,
        })
    }, [onLaunchStudio, modelId, activeMetal, activeGem, stageId])

    const handleLaunchSculpture = useCallback((item) => {
        const metal = METAL_PRESETS.find((m) => m.id === item.metalId) || METAL_PRESETS[1]
        const gem = GEM_PRESETS.find((g) => g.id === item.gemId) || GEM_PRESETS[0]
        onLaunchStudio?.({
            model: item.modelId,
            metal,
            metalColor: metal.hex,
            gem,
            gemColor: gem.color,
            bgSwatchId: item.bgSwatchId,
        })
    }, [onLaunchStudio])

    const handleDropFile = useCallback((file) => {
        if (!file) return
        onLaunchStudio?.({ file, bgSwatchId: 'bg-white' })
    }, [onLaunchStudio])

    const activeDragging = parentDragging || dropActive

    return (
        <div
            className="ak-page"
            onDragOver={(e) => { e.preventDefault(); setDropActive(true) }}
            onDragLeave={() => setDropActive(false)}
            onDrop={(e) => {
                e.preventDefault()
                setDropActive(false)
                const file = e.dataTransfer?.files?.[0]
                if (file) handleDropFile(file)
            }}
        >
            <input
                ref={fileInputRef}
                type="file"
                accept=".glb,.gltf,.obj,.3dm,.fbx"
                style={{ display: 'none' }}
                onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleDropFile(f)
                    e.target.value = ''
                }}
            />

            {activeDragging && (
                <div className="ak-drop-veil">
                    <div className="ak-drop-card">
                        <span className="ak-eyebrow">Kakadiya Technologies</span>
                        <h3>Drop 3D Jewelry File to Launch</h3>
                        <p>Supports Rhino .3DM, Draco .GLB, .GLTF, .OBJ &amp; .FBX</p>
                    </div>
                </div>
            )}

            {/* Header Navigation */}
            <header className="ak-header">
                <nav className="ak-nav">
                    <a
                        href="#showcase"
                        className="ak-brand-lockup"
                        onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                    >
                        <img src="/images/aurum-watermark.png" alt="Aurum Studio 3D" className="ak-nav-logo" />
                    </a>

                    <div className="ak-nav-links">
                        <button type="button" onClick={() => jumpToAct(0)}>Interactive 3D</button>
                        <button type="button" onClick={() => scrollToSection('services')}>Services</button>
                        <button type="button" onClick={() => scrollToSection('how-we-differ')}>CAD vs Render</button>
                        <button type="button" onClick={() => scrollToSection('collections')}>Collections</button>
                        <button type="button" onClick={() => onOpenSdk?.('home')}>Docs &amp; SDK</button>
                        <button type="button" onClick={() => scrollToSection('faq')}>FAQ</button>
                    </div>

                    <div className="ak-nav-actions">
                        <button
                            type="button"
                            className="ak-btn-outline ak-hide-xs"
                            onClick={() => fileInputRef.current?.click()}
                        >
                            Import CAD
                        </button>
                        <button
                            type="button"
                            className="ak-btn-gold"
                            onClick={handleLaunchCurrent}
                        >
                            Open Studio
                            <span aria-hidden="true">→</span>
                        </button>
                        <button
                            type="button"
                            className="ak-burger"
                            aria-label="Toggle Menu"
                            onClick={() => setMobileMenuOpen((v) => !v)}
                        >
                            {mobileMenuOpen ? '✕' : '☰'}
                        </button>
                    </div>
                </nav>

                {mobileMenuOpen && (
                    <div className="ak-mobile-drawer">
                        <button type="button" onClick={() => scrollToSection('showcase')}>Interactive 3D Ring</button>
                        <button type="button" onClick={() => scrollToSection('services')}>Platform Services</button>
                        <button type="button" onClick={() => scrollToSection('how-we-differ')}>CAD vs Render Comparison</button>
                        <button type="button" onClick={() => scrollToSection('collections')}>Collections</button>
                        <button type="button" onClick={() => { setMobileMenuOpen(false); onOpenSdk?.('home') }}>Documentation &amp; SDK</button>
                        <button type="button" onClick={() => scrollToSection('faq')}>FAQ</button>
                        <button type="button" onClick={() => { setMobileMenuOpen(false); fileInputRef.current?.click() }}>Import CAD File</button>
                    </div>
                )}
            </header>

            {/* ══ INTERACTIVE 3D SHOWCASE (SCROLL CHOREOGRAPHY ON DESKTOP · CLEAN SINGLE STAGE ON MOBILE) ══ */}
            <section id="showcase" ref={theaterRef} className="ak-theater">
                <div
                    ref={theaterBoxRef}
                    className="ak-theater-sticky"
                    style={{ background: theaterBackdrop.outerColor }}
                    onPointerDown={() => {
                        if (scrollProgressRef.current >= 0.72) userOrbitedAct4Ref.current = true
                    }}
                >
                    <div
                        className="ak-theater-canvas-wrap"
                        style={{ pointerEvents: isMobileView && activeAct < 2 ? 'none' : 'auto' }}
                    >
                        <img
                            src="/images/gallery-solitaire-travertine.png"
                            alt=""
                            aria-hidden="true"
                            className="ak-theater-fallback"
                            style={{
                                opacity: theaterReady ? 0 : 0.9,
                                transition: 'opacity 0.45s ease',
                                pointerEvents: 'none',
                            }}
                        />
                        <StageErrorBoundary>
                            <Suspense fallback={null}>
                                <AurumJewelEngine
                                    embedMode
                                    modelPath={activeModel.path}
                                    heroPosition={activeModel.heroPosition}
                                    envPath={STUDIO_DEFAULT_SCENE.hdr}
                                    gemEnvPath={STUDIO_DEFAULT_SCENE.gemHdr}
                                    bgColor={theaterBackdrop.bgColor}
                                    backdropConfig={theaterBackdrop}
                                    autoRotate={activeAct === 2 && !userOrbitedAct4Ref.current}
                                    metalColor={activeMetal.hex}
                                    metalFinish={activeMetal}
                                    metalControls={theaterMetalControls}
                                    gemColor={activeGem.color}
                                    gemPreset={activeGem}
                                    selectedGemId={null}
                                    meshConfig={meshConfig}
                                    showHotspots={!isMobileView && showHotspots && activeAct === 2}
                                    advanced={theaterAdvanced}
                                    lighting={theaterLighting}
                                    pp={theaterPp}
                                    qualityTier={theaterQualityTier}
                                    scenePreset={STUDIO_DEFAULT_SCENE}
                                    pickingOpts={{ enabled: !isMobileView && activeAct === 2, autoFocus: false, multiSelectEnabled: false }}
                                    onViewerReady={handleTheaterViewerReady}
                                    onLoadProgress={(st) => {
                                        if (st.isReady) {
                                            setTheaterReady(true)
                                            const mob = window.innerWidth < 768
                                            const p = sampleCameraForProgress(scrollProgressRef.current, window.innerWidth >= 1024, mob)
                                            currentPoseRef.current = { ...p }
                                            targetPoseRef.current = { ...p }
                                            requestAnimationFrame(() => theaterApiRef.current?.setScrollOrbitPose?.(p))
                                        }
                                    }}
                                    onSceneMeshesDiscovered={handleScenesDiscovered}
                                    onHotspotsUpdated={setHotspots}
                                    onHotspotPositionsRef={hotspotPosCbRef}
                                />
                            </Suspense>
                        </StageErrorBoundary>
                    </div>

                    <div className="ak-theater-vignette" />

                    {/* Desktop Hotspots (Stage 3 Interactive Orbit) */}
                    {!isMobileView && showHotspots && activeAct === 2 && hotspots.length > 0 && (
                        <div className="ak-theater-hotspots">
                            {[
                                hotspots.find((h) => h.kind === 'gem'),
                                hotspots.find((h) => h.kind === 'metal'),
                            ].filter(Boolean).map((hs) => {
                                const isOpen = openPinId === hs.id
                                const cached = hotspotLatestRef.current[hs.id]
                                const flipLeft = (cached?.x ?? 500) > (window.innerWidth * 0.65)
                                const list = hs.kind === 'gem' ? gemList : metalList
                                return (
                                    <div
                                        key={hs.id}
                                        ref={(el) => {
                                            if (el) hotspotElsRef.current.set(hs.id, el)
                                            else hotspotElsRef.current.delete(hs.id)
                                        }}
                                        className={`at-hotspot-anchor ak-pin-anchor ${isOpen ? 'open' : ''}`}
                                        style={{
                                            opacity: cached?.visible ? 1 : 0,
                                            pointerEvents: cached?.visible ? 'auto' : 'none',
                                            transform: cached ? `translate3d(${cached.x}px, ${cached.y}px, 0) translate(-50%, -50%)` : 'translate3d(-999px,-999px,0)',
                                        }}
                                    >
                                        <button
                                            type="button"
                                            className={`at-hotspot-pin ${isOpen ? 'active' : ''}`}
                                            title={hs.kind === 'gem' ? 'Change Stone' : 'Change Alloy'}
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                setOpenPinId((p) => (p === hs.id ? null : hs.id))
                                            }}
                                        >
                                            {hs.kind === 'gem' ? <StudioIcon.HotspotGem /> : <StudioIcon.HotspotRing />}
                                        </button>
                                        {isOpen && (
                                            <div className={`at-hotspot-bar ${flipLeft ? 'flip-left' : ''}`}>
                                                {list.map((sw) => (
                                                    <button
                                                        key={sw.id}
                                                        type="button"
                                                        className="at-hotspot-swatch"
                                                        title={sw.name}
                                                        onClick={() => applyHotspotSwatch(hs, sw)}
                                                    >
                                                        {hs.kind === 'gem' ? (
                                                            <FacetedGemSwatch color={sw.color} size={22} />
                                                        ) : (
                                                            <span className="at-hotspot-metal-orb" style={{ background: sw.gradient || sw.hex }} />
                                                        )}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    )}

                    {/* Floating Copy Layers — Synchronized across Desktop & Mobile 3-Stage Scroll */}
                    <div className="ak-theater-hud">
                        <div className={`ak-act-panel pos-left ${activeAct === 0 ? '' : 'is-hidden'}`}>
                            <span className="ak-eyebrow">Kakadiya Technologies</span>
                            <h1 className="ak-hero-title">
                                Real-Time <span>3D Jewelry</span> Showroom
                            </h1>
                            <p className="ak-hero-lead">
                                Aurum Studio 3D brings Rhino, MatrixGold, and GLB jewelry designs to life with physical gemstone dispersion, isolated alloy materials, and instant branded imagery.
                            </p>
                            <div className="ak-hero-ctas">
                                <button type="button" className="ak-btn-gold ak-btn-xl" onClick={handleLaunchCurrent}>
                                    Launch Aurum Studio 3D →
                                </button>
                                <button type="button" className="ak-btn-outline-xl" onClick={() => fileInputRef.current?.click()}>
                                    Upload CAD (.3DM / .GLB)
                                </button>
                            </div>
                        </div>

                        {/* Rose Gold & Pink Brilliance */}
                        <div className={`ak-act-panel pos-right ak-glass-card ${activeAct === 1 ? '' : 'is-hidden'}`}>
                            <h2>Rose Gold &amp; Pink Brilliance</h2>
                            <p>
                                Scrolling sweeps into an elevated table view while transforming the full ring to 18K Rose Gold and warm pink diamond refraction.
                            </p>
                            <span className="ak-control-label">Select Gemstone</span>
                            <div className="ak-swatch-row">
                                {gemList.map((g) => (
                                    <button
                                        key={g.id}
                                        type="button"
                                        title={g.name}
                                        className={`ak-orb-btn ${gemId === g.id ? 'active' : ''}`}
                                        onClick={() => { setGemId(g.id); setMeshConfig({}) }}
                                    >
                                        <FacetedGemSwatch color={g.color} size={22} />
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Platinum 950 & Royal Gemstones */}
                        <div className={`ak-act-panel pos-bottom-left ak-glass-card ${activeAct === 2 ? '' : 'is-hidden'}`}>
                            <h2>Platinum &amp; Royal Gemstones</h2>
                            <span className="ak-control-label">Everyday Precious Metals</span>
                            <div className="ak-swatch-row" style={{ marginBottom: 14 }}>
                                {metalList.map((m) => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        title={m.name}
                                        className={`ak-orb-btn ${metalId === m.id ? 'active' : ''}`}
                                        style={{ background: m.gradient || m.hex }}
                                        onClick={() => { setMetalId(m.id); setMeshConfig({}) }}
                                    />
                                ))}
                            </div>
                            {!isMobileView && (
                                <>
                                    <span className="ak-control-label">Piece</span>
                                    <div className="ak-chip-row">
                                        {SHOWCASE_MODELS.map((m) => (
                                            <button
                                                key={m.id}
                                                type="button"
                                                className={`ak-chip-btn ${modelId === m.id ? 'active' : ''}`}
                                                onClick={() => setModelId(m.id)}
                                            >
                                                {m.name}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                            <div style={{ display: 'flex', gap: 10, marginTop: 14, alignItems: 'center' }}>
                                <button type="button" className="ak-btn-gold" onClick={handleLaunchCurrent}>
                                    Customize in Studio →
                                </button>
                                {!isMobileView && (
                                    <button
                                        type="button"
                                        className="ak-btn-outline"
                                        onClick={() => setShowHotspots((v) => !v)}
                                    >
                                        {showHotspots ? 'Hide Pins' : 'Show Pins'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Desktop 3-Stage Tabs Only (Clean Mobile Zero Bottom Nav) */}
                    <div className="ak-theater-bar">
                        <div className="ak-act-dots" role="tablist" aria-label="3-Stage Jewelry Showcase">
                            {SCROLL_STAGE_THEMES.map((st, idx) => (
                                <button
                                    key={st.label}
                                    type="button"
                                    className={`ak-act-pill ${activeAct === idx ? 'active' : ''}`}
                                    onClick={() => jumpToAct(idx)}
                                >
                                    {st.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* ══ PLATFORM SERVICES SUITE ══ */}
            <section id="services" className="ak-section">
                <div className="ak-container">
                    <div className="ak-sec-top">
                        <div>
                            <span className="ak-eyebrow">End-to-End 3D Jewelry Infrastructure</span>
                            <h2 className="ak-sec-heading">
                                Built as a Production Jewelry Service
                            </h2>
                        </div>
                        <p className="ak-sec-sub">
                            From interactive bespoke ring configuration and hardened e-commerce SDK embeds to batch watermarked renders—every workflow runs natively in the browser.
                        </p>
                    </div>

                    <div className="ak-services-grid">
                        {PLATFORM_SERVICES.map((svc) => (
                            <article key={svc.num} className="ak-service-card">
                                <div className="ak-service-media">
                                    <img src={svc.image} alt={svc.title} loading="lazy" />
                                </div>
                                <div className="ak-service-body">
                                    <span className="ak-service-num">{svc.num}</span>
                                    <h3>{svc.title}</h3>
                                    <p>{svc.desc}</p>
                                    <button
                                        type="button"
                                        className="ak-service-link"
                                        onClick={() => {
                                            if (svc.action === 'studio') handleLaunchCurrent()
                                            else if (svc.action === 'collections') scrollToSection('collections')
                                            else onOpenSdk?.(svc.action)
                                        }}
                                    >
                                        {svc.cta} <span aria-hidden="true">→</span>
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {/* ══ HOW AURUM STUDIO 3D DIFFERS — REAL SCROLL-REACTIVE CAD TO RENDER WIPE ══ */}
            <section id="how-we-differ" className="ak-section-alt">
                <div className="ak-container">
                    <div className="ak-sec-top">
                        <div>
                            <span className="ak-eyebrow">CAD to Physical Optics</span>
                            <h2 className="ak-sec-heading">
                                How Aurum Studio 3D Differs
                            </h2>
                        </div>
                        <p className="ak-sec-sub">
                            Instead of flat viewport clay or disconnected turntables, scroll or drag directly across the split to transform raw Rhino &amp; MatrixGold NURBS geometry into optical diamond fire and precious 18K alloys.
                        </p>
                    </div>

                    <div
                        ref={compareStageRef}
                        className="ak-compare-stage"
                        onPointerDown={(e) => {
                            compareDraggingRef.current = true
                            e.currentTarget.setPointerCapture?.(e.pointerId)
                            handleComparePointer(e.clientX)
                        }}
                        onPointerMove={(e) => {
                            if (compareDraggingRef.current) handleComparePointer(e.clientX)
                        }}
                        onPointerUp={() => { compareDraggingRef.current = false }}
                        onPointerCancel={() => { compareDraggingRef.current = false }}
                    >
                        <img
                            src="/images/aurum-diff-render.jpg"
                            alt="Aurum Studio 3D Physical Render"
                            className="ak-compare-base"
                        />
                        <img
                            src="/images/aurum-diff-cad.jpg"
                            alt="MatrixGold / Rhino CAD Surface Wireframe"
                            className="ak-compare-top"
                        />
                        <span className="ak-compare-tag left">CAD Mesh · Wireframe</span>
                        <span className="ak-compare-tag right">Aurum Studio 3D Render</span>
                        <div className="ak-compare-divider">
                            <span className="ak-compare-handle" aria-hidden="true">⇄</span>
                        </div>
                    </div>

                    <div className="ak-diff-grid">
                        {DIFF_PILLARS.map((pillar) => (
                            <article key={pillar.title} className="ak-diff-card">
                                <span>{pillar.kicker}</span>
                                <h3>{pillar.title}</h3>
                                <p>{pillar.desc}</p>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {/* ══ PRESENTATION STRIP ══ */}
            <section id="craft" className="ak-section">
                <div className="ak-container">
                    <div className="ak-sec-top">
                        <div>
                            <span className="ak-eyebrow">Fine Jewelry Architecture</span>
                            <h2 className="ak-sec-heading">
                                Built for Modern Atelier &amp; Maison Workflows
                            </h2>
                        </div>
                        <p className="ak-sec-sub">
                            Present bespoke pieces with crisp optical depth, accurate stone proportions, and responsive high-frame-rate orbit across desktop, iPad, and mobile.
                        </p>
                    </div>

                    <div className="ak-depth-stage">
                        {DEPTH_PANELS.map((panel, idx) => (
                            <div
                                key={panel.id}
                                ref={(el) => { depthCardsRef.current[idx] = el }}
                                className="ak-depth-card"
                            >
                                <img src={panel.image} alt={panel.title} />
                                <div className="ak-depth-caption">
                                    <span>{panel.kicker}</span>
                                    <strong>{panel.title}</strong>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ══ CURATED SHOWROOM ══ */}
            <section id="collections" className="ak-section-alt">
                <div className="ak-container">
                    <div className="ak-sec-top">
                        <div>
                            <span className="ak-eyebrow">Curated Designs</span>
                            <h2 className="ak-sec-heading">
                                Open Any Sculpture in Full Studio
                            </h2>
                        </div>
                        <p className="ak-sec-sub">
                            Select a piece below to load the full configurator with preset metals, gemstone refraction profiles, and studio environments.
                        </p>
                    </div>

                    <div className="ak-monument-grid">
                        {CURATED_COLLECTIONS.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className={`ak-sculpture-card ${item.layout}`}
                                onClick={() => handleLaunchSculpture(item)}
                            >
                                <img src={item.image} alt={item.title} />
                                <div className="ak-sculpture-overlay">
                                    <div className="ak-sc-top">
                                        <span className="ak-sc-badge">{item.tag}</span>
                                        <span className="ak-sc-arrow" aria-hidden="true">↗</span>
                                    </div>
                                    <div className="ak-sc-bottom">
                                        <strong>{item.title}</strong>
                                        <span>{item.creator}</span>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {/* ══ DEVELOPER SDK v3.0 & VISUAL EVOLUTION STRIP ══ */}
            <section id="sdk-showcase" className="ak-section">
                <div className="ak-container">
                    <div className="ak-sec-top">
                        <div>
                            <span className="ak-eyebrow">Developer SDK &amp; Documentation</span>
                            <h2 className="ak-sec-heading">
                                Aurum Viewer SDK &amp; Three-Version Evolution
                            </h2>
                        </div>
                        <p className="ak-sec-sub">
                            Embed our pure Three.js engine with closed Shadow DOM &amp; WeakMap sealing—no token configuration required—and explore release notes from v1.0 through v3.0.
                        </p>
                    </div>

                    <div className="ak-sdk-split">
                        <div className="ak-sdk-terminal">
                            <div className="ak-sdk-term-bar">
                                <span>aurum-sdk.iife.js · v{sdkManifest.version} · Closed Shadow DOM</span>
                                <button
                                    type="button"
                                    className="ak-btn-gold"
                                    style={{ height: 32, padding: '0 14px', fontSize: 12 }}
                                    onClick={() => onOpenSdk?.('viewer-intro')}
                                >
                                    Viewer Docs →
                                </button>
                            </div>
                            <pre className="ak-sdk-term-pre"><code>{SDK_HERO_SNIPPET}</code></pre>
                        </div>

                        <div className="ak-lineage-card">
                            <div>
                                <span className="ak-eyebrow" style={{ marginBottom: 6 }}>Visual Progression</span>
                                <h3 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>
                                    v1.0 → v2.0 → v3.0 Optical Evolution
                                </h3>
                                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--ak-slate)' }}>
                                    Compare our earliest R3F WebGL ring renders (v1.0) against our Showroom Atelier (v2.0) and our Pure Three.js EXR, Crystal Inclusions &amp; Watermarked Studio engine (v3.0).
                                </p>
                            </div>

                            <div className="ak-lineage-grid">
                                <div className="ak-lineage-tile">
                                    <img src="/images/versions/v1/v1-ring-4.jpg" alt="Aurum v1.0" loading="lazy" />
                                    <div>
                                        <strong>v1.0 Prototype</strong>
                                        <span>Early R3F gold &amp; stones</span>
                                    </div>
                                </div>
                                <div className="ak-lineage-tile">
                                    <img src="/images/versions/v2/v2-emerald.png" alt="Aurum v2.0" loading="lazy" />
                                    <div>
                                        <strong>v2.0 Showroom</strong>
                                        <span>Legacy @aurum core</span>
                                    </div>
                                </div>
                                <div className="ak-lineage-tile">
                                    <img src="/images/versions/v3/v3-cathedral-emerald.png" alt="Aurum v3.0" loading="lazy" />
                                    <div>
                                        <strong>v3.0 Pure Three.js</strong>
                                        <span>Inclusions + EXR + Watermark</span>
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                <button type="button" className="ak-btn-primary" onClick={() => onOpenSdk?.('viewer-changelog')}>
                                    View All v1–v3 Images &amp; Changelog →
                                </button>
                                <button type="button" className="ak-btn-outline" onClick={() => onOpenSdk?.('viewer-api')}>
                                    Viewer API Reference
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ══ WORKSPACE SHOWCASE (Clean single preview without watermark boxes) ══ */}
            <section id="workspace" className="ak-section">
                <div className="ak-container">
                    <div className="ak-sec-top">
                        <div>
                            <span className="ak-eyebrow">Complete Studio Environment</span>
                            <h2 className="ak-sec-heading">
                                Full Multi-Panel Configurator &amp; Watermark Export
                            </h2>
                        </div>
                        <p className="ak-sec-sub">
                            Fine-tune exposure, HDRI domes, shadow softness, and stone dispersion inside the workspace, then export clean or branded PNG assets.
                        </p>
                    </div>

                    <div className="ak-workspace-frame">
                        <div className="ak-workspace-bar">
                            <span className="ak-workspace-title">Aurum Studio 3D · Configurator &amp; Export Suite</span>
                            <button type="button" className="ak-btn-gold" onClick={handleLaunchCurrent}>
                                Launch Workspace →
                            </button>
                        </div>
                        <img
                            src="/images/studio-tablet-ui.png"
                            alt="Aurum Studio 3D Workspace"
                            className="ak-workspace-img"
                        />
                    </div>
                </div>
            </section>

            {/* ══ TECHNICAL FAQ ══ */}
            <section id="faq" className="ak-section-alt">
                <div className="ak-container">
                    <div className="ak-sec-top">
                        <div>
                            <span className="ak-eyebrow">Specifications</span>
                            <h2 className="ak-sec-heading">
                                Frequently Asked Questions
                            </h2>
                        </div>
                    </div>

                    <div className="ak-faq-list">
                        {FAQS.map((item, idx) => {
                            const open = openFaq === idx
                            return (
                                <div key={item.q} className={`ak-faq-item ${open ? 'open' : ''}`}>
                                    <button
                                        type="button"
                                        className="ak-faq-q"
                                        onClick={() => setOpenFaq(open ? -1 : idx)}
                                    >
                                        <span>{item.q}</span>
                                        <i>{open ? '−' : '+'}</i>
                                    </button>
                                    {open && <p className="ak-faq-a">{item.a}</p>}
                                </div>
                            )
                        })}
                    </div>
                </div>
            </section>

            {/* ══ FOOTER WITH LINKEDIN / PORTFOLIO / GITHUB ICONS ══ */}
            <footer className="ak-footer">
                <div className="ak-container">
                    <div className="ak-footer-top">
                        <div className="ak-footer-brand">
                            <img src="/images/aurum-watermark-light.png" alt="Aurum Studio 3D" className="ak-footer-logo" />
                            <p>
                                Browser-based 3D jewelry configurator, physical gemstone optics, and branded rendering suite by Kakadiya Technologies.
                            </p>
                            <FooterSocialIcons />
                        </div>

                        <div className="ak-footer-cols">
                            <div>
                                <h4>Platform</h4>
                                <button type="button" onClick={handleLaunchCurrent}>Aurum Studio Workspace</button>
                                <button type="button" onClick={() => onOpenSdk?.('home')}>Documentation Hub</button>
                                <button type="button" onClick={() => onOpenSdk?.('viewer-intro')}>Viewer SDK Guide</button>
                                <button type="button" onClick={() => onOpenSdk?.('viewer-changelog')}>Updates (v1 → v2 → v3)</button>
                                <button type="button" onClick={() => scrollToSection('collections')}>Jewelry Collection</button>
                                <button type="button" onClick={() => fileInputRef.current?.click()}>Import .3DM / .GLB</button>
                            </div>
                            <div>
                                <h4>Resources</h4>
                                <a href={CREATOR_LINKS.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
                                <a href={CREATOR_LINKS.portfolio} target="_blank" rel="noreferrer">Portfolio Showcase</a>
                                <a href={CREATOR_LINKS.github} target="_blank" rel="noreferrer">GitHub Profile</a>
                                <a href={CREATOR_LINKS.repo} target="_blank" rel="noreferrer">Source Repository</a>
                            </div>
                        </div>
                    </div>

                    <div className="ak-footer-bottom">
                        <span>© {new Date().getFullYear()} Aurum Studio 3D. All Rights Reserved.</span>
                        <span className="ak-footer-kakadiya">Made by Kakadiya Technologies</span>
                    </div>
                </div>
            </footer>
        </div>
    )
}

export function LoadingScreen({ onComplete, progress = 0, activeFile = '', isLoaded = false }) {
    const pct = Math.min(100, Math.max(0, Math.round(progress)))

    useEffect(() => {
        if (isLoaded && onComplete) {
            const t = setTimeout(onComplete, 220)
            return () => clearTimeout(t)
        }
    }, [isLoaded, onComplete])

    const stageLabel =
        pct < 38
            ? 'Loading CAD Geometry & Meshes'
            : pct < 78
                ? 'Calibrating Gemstone Refraction & HDRI'
                : 'Preparing Studio Lighting'

    return (
        <div className="au-loader-screen">
            <div className="au-loader-card">
                <div className="au-loader-emblem">
                    <img src="/images/aurum-logo-badge.png" alt="Aurum Studio 3D" width="44" height="44" />
                </div>

                <h2 className="au-loader-title">Aurum Studio 3D</h2>
                <p className="au-loader-stage">{stageLabel}</p>

                {activeFile && (
                    <div className="au-loader-file">{activeFile}</div>
                )}

                <div className="au-loader-track">
                    <div className="au-loader-fill" style={{ width: `${Math.max(8, pct)}%` }} />
                </div>

                <div className="au-loader-meta">
                    <span>Kakadiya Technologies</span>
                    <span>{pct}%</span>
                </div>
            </div>
        </div>
    )
}
