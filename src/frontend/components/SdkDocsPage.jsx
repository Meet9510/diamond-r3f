/**
 * SdkDocsPage.jsx — Aurum3D Documentation Hub & Viewer SDK Reference
 * Clean VitePress documentation UI following the structure of ijewel3d.com/docs/
 * and ijewel3d.com/docs/developers/viewer/introduction.html
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import sdkManifest from '../presets/sdkManifest.json'
import {
    Viewer as AurumSdkViewer,
    VERSION as SDK_VERSION,
} from '../../../packages/aurum-sdk/src/AurumSDK'
import '../styles/sdk-docs.css'

const DOCS_SIDEBAR = [
    {
        heading: 'Developers',
        items: [{ id: 'dev-overview', label: 'Overview' }],
    },
    {
        heading: 'Viewer SDK',
        items: [
            { id: 'viewer-intro', label: 'About Aurum Viewer' },
            { id: 'viewer-platform', label: 'Platform Viewer SDK' },
            { id: 'viewer-api', label: 'API Reference' },
            { id: 'viewer-changelog', label: 'Changelog (v1–v3)' },
        ],
    },
    {
        heading: 'Files & Editing',
        items: [
            { id: 'file-formats', label: 'Supported File Formats' },
            { id: 'diamond-optics', label: 'Diamond Optics & Lighting' },
        ],
    },
    {
        heading: 'Sharing & Try-On',
        items: [
            { id: 'embed-guide', label: 'Embed on Your Website' },
            { id: 'tryon-guide', label: 'Virtual Hand & AR Try-On' },
        ],
    },
]

const SUB_TABS = [
    { id: 'docs-home', label: 'Get started', target: 'home' },
    { id: 'file-formats', label: 'Files', target: 'file-formats' },
    { id: 'diamond-optics', label: 'Edit', target: 'diamond-optics' },
    { id: 'embed-guide', label: 'Share', target: 'embed-guide' },
    { id: 'tryon-guide', label: 'Configurators & Try-On', target: 'tryon-guide' },
    { id: 'viewer-intro', label: 'Developers', target: 'viewer-intro', isDev: true },
    { id: 'viewer-changelog', label: 'Updates (v1–v3)', target: 'viewer-changelog' },
]

const SEARCH_INDEX = [
    { id: 'viewer-intro', title: 'Introduction to Aurum Viewer', group: 'Developers / Viewer SDK' },
    { id: 'viewer-platform', title: 'Platform Viewer SDK (ID, Name, Tag, React, Next.js)', group: 'Developers / Viewer SDK' },
    { id: 'viewer-api', title: 'Viewer API Reference & Options', group: 'Developers / Viewer SDK' },
    { id: 'viewer-changelog', title: 'Changelog & Updates — v1.0, v2.0 & v3.0', group: 'Developers / Viewer SDK' },
    { id: 'dev-overview', title: 'Developers Overview & Security Isolation', group: 'Developers' },
    { id: 'file-formats', title: 'Supported 3D CAD File Formats (.3DM, .GLB, .OBJ, .FBX)', group: 'Files & Editing' },
    { id: 'diamond-optics', title: 'Physical Diamond Optics & EXR Studio Lighting', group: 'Files & Editing' },
    { id: 'embed-guide', title: 'Embed a 3D Jewelry Viewer on Your Website', group: 'Sharing & Try-On' },
    { id: 'tryon-guide', title: 'Virtual Hand & Live Camera AR Try-On', group: 'Sharing & Try-On' },
]

const RELEASE_VERSIONS = [
    {
        id: 'v3',
        version: '3.0.0',
        date: '2026-12-22',
        title: 'v3.0.0 — Pure Three.js Engine, Closed Shadow DOM SDK & Landing Sync',
        summary: 'Complete native Three.js 0.169 ray-bounced diamond engine replacing external @aurum/render-core dependencies, dual EXR illumination, crystal inclusions, and sealed AurumSDK.',
        added: [
            'Native DiamondShader + GemRefractionPass crystal inclusions (Emerald, Ruby, Sapphire) driven by dual EXR studio domes (env_metal_001.exr + env_gem_002.exr).',
            'Selective HDR Bloom star glints, diamond-masked SSAO crevice shading, SSR metal reflections, ACES filmic tonemapping, and SMAA.',
            'Aurum Viewer SDK v3.0 packaged in closed Shadow DOM with WeakMap scene isolation, prototype freezing, URL/XSS guards, and contrast-aware Aurum watermark.',
            'Synced the Landing Page 3D theater with Studio Ultra EXR quality and automatic dark/light watermarked PNG exports.',
        ],
        shots: [
            { src: '/images/versions/v3/v3-solitaire-travertine.png', title: '18K Yellow Gold · Ideal Fire', sub: 'Sandstone Travertine · Watermark' },
            { src: '/images/versions/v3/v3-cathedral-diamond.png', title: 'Platinum 950 · Royal D-IF', sub: 'Petrol Teal Suede · HDR Glints' },
            { src: '/images/versions/v3/v3-cathedral-emerald.png', title: 'Colombian Emerald (Inclusions)', sub: '18K Gold · Graphite Concrete' },
            { src: '/images/versions/v3/v3-cluster-rose.png', title: '18K Rose Gold · Morganite', sub: 'Soft Pearl Mirror · Reflection' },
            { src: '/images/versions/v3/v3-dragonfly-sapphire.png', title: 'Royal Sapphire & Pavé', sub: 'Platinum · Obsidian Gold Bokeh' },
            { src: '/images/versions/v3/v3-solitaire-obsidian.png', title: 'Obsidian Gold Bokeh', sub: 'Dual-Tone Gold · D Colorless' },
            { src: '/images/versions/v3/v3-studio-workspace.png', title: 'v3.0 Studio Workspace UI', sub: 'Dual Panels · Hotspots · Export' },
        ],
    },
    {
        id: 'v2',
        version: '2.0.0',
        date: '2026-12-17',
        title: 'v2.0.0 — Atelier Showroom, Surface Hotspots & Infinity Shadows',
        summary: 'Introduced the luxury showroom storefront, 3-stage scroll choreography, surface-projected 3D hotspot pins, and stochastic ground shadow baking.',
        added: [
            'Dual frosted-glass Atelier panels with isolated stone group selection and surface 3D hotspot pins.',
            'Infinity-edge ground shadow baking, custom backdrop presets, and initial embeddable viewer wrapper.',
        ],
        shots: [
            { src: '/images/versions/v2/v2-travertine.png', title: 'v2.0 Travertine Solitaire', sub: 'Early @aurum/render-core floor bake' },
            { src: '/images/versions/v2/v2-emerald.png', title: 'v2.0 Cathedral Emerald', sub: 'Pre-GemRefractionPass stone shading' },
            { src: '/images/versions/v2/v2-cluster-gold.png', title: 'v2.0 Gold Cluster Obsidian', sub: 'Mirror reflection with vignette' },
            { src: '/images/versions/v2/v2-studio-ui.png', title: 'v2.0 Atelier Workspace', sub: 'Initial dual-drawer configurator' },
        ],
    },
    {
        id: 'v1',
        version: '1.0.0',
        date: '2026-07-12',
        title: 'v1.0.0 — Initial WebGL Jewelry Ring & Diamond Prototype',
        summary: 'First browser WebGL prototype establishing direct GLB loading, multi-stone metal swaps, and raw studio floor reflections.',
        added: [
            'React Three Fiber GLB ring loader with basic metallic PBR surfaces and colored stone tests.',
            'Early planar reflection floor showing visible plane boundaries prior to infinity ground blending and HDR Bloom.',
        ],
        shots: [
            { src: '/images/versions/v1/v1-ring-1.jpg', title: 'v1.0 Silver Marquise', sub: 'Raw plane edges & unblended dark base' },
            { src: '/images/versions/v1/v1-ring-2.jpg', title: 'v1.0 Overhead Facet Pass', sub: 'Early specular reflections' },
            { src: '/images/versions/v1/v1-ring-3.jpg', title: 'v1.0 Angled Ring Pass', sub: 'Pre-soft-shadow floor reflection' },
            { src: '/images/versions/v1/v1-ring-4.jpg', title: 'v1.0 Gold & Multi-Gem', sub: 'Initial multi-color stone test' },
        ],
    },
]

function CodeBlock({ lang = 'html', code, onCopy, copied }) {
    return (
        <div className="ijd-code-wrap">
            <div className="ijd-code-lang">
                <span>{lang}</span>
                <button type="button" className="ijd-code-copy" onClick={onCopy}>
                    {copied ? 'Copied' : 'Copy'}
                </button>
            </div>
            <pre className="ijd-pre"><code>{code}</code></pre>
        </div>
    )
}

function InlineSdkDemo() {
    const mountRef = useRef(null)
    const viewerRef = useRef(null)
    const [tab, setTab] = useState('metal')
    const [metal, setMetal] = useState('yellow-gold')
    const [gem, setGem] = useState('diamond-d-colorless')

    useEffect(() => {
        const el = mountRef.current
        if (!el) return
        const viewer = new AurumSdkViewer(el, {
            modelUrl: '/models/solitaire_halo.glb',
            metalPreset: 'yellow-gold',
            gemPreset: 'diamond-d-colorless',
            bgColor: '#ffffff',
        }, {
            showCard: false,
            showLogo: true,
            autoRotate: true,
            autoRotateSpeed: 1.0,
            qualityTier: 'medium',
            progressiveFrames: 16,
        })
        viewerRef.current = viewer
        return () => {
            viewer.dispose()
            viewerRef.current = null
        }
    }, [])

    return (
        <div className="ijd-preview-stage">
            <div ref={mountRef} style={{ width: '100%', height: '100%' }} />
            <div className="ijd-preview-controls">
                <div className="ijd-orb-bar">
                    {tab === 'metal' ? (
                        [
                            { id: 'platinum', bg: 'linear-gradient(135deg,#fff,#b6b9c2,#e9ebef)', label: 'Platinum 950' },
                            { id: 'yellow-gold', bg: 'linear-gradient(135deg,#fae29c,#b8862d,#e6bb5e)', label: '18K Yellow Gold' },
                            { id: 'rose-gold', bg: 'linear-gradient(135deg,#f4c2b2,#b36a58,#e2a18a)', label: '18K Rose Gold' },
                            { id: 'black-rhodium', bg: 'linear-gradient(135deg,#555a66,#14161a,#3a3f4a)', label: 'Black Rhodium' },
                        ].map((m) => (
                            <button
                                key={m.id}
                                type="button"
                                title={m.label}
                                className={`ijd-orb ${metal === m.id ? 'active' : ''}`}
                                style={{ background: m.bg }}
                                onClick={() => { setMetal(m.id); viewerRef.current?.setMetal(m.id) }}
                            />
                        ))
                    ) : (
                        [
                            { id: 'diamond-d-colorless', bg: 'linear-gradient(135deg,#ffffff,#dbe4f0,#ffffff)', label: 'D · Colorless' },
                            { id: 'fancy-pink', bg: 'linear-gradient(135deg,#ffd0df,#df6896,#ffe8f0)', label: 'Fancy Pink' },
                            { id: 'sapphire', bg: 'linear-gradient(135deg,#4f7cff,#16328a,#7da2ff)', label: 'Royal Sapphire' },
                            { id: 'emerald', bg: 'linear-gradient(135deg,#2be3a8,#08774e,#7cf7ce)', label: 'Colombian Emerald' },
                        ].map((g) => (
                            <button
                                key={g.id}
                                type="button"
                                title={g.label}
                                className={`ijd-orb ${gem === g.id ? 'active' : ''}`}
                                style={{ background: g.bg }}
                                onClick={() => { setGem(g.id); viewerRef.current?.setGem(g.id) }}
                            />
                        ))
                    )}
                </div>
                <div className="ijd-mode-switch">
                    <button type="button" className={tab === 'metal' ? 'active' : ''} onClick={() => setTab('metal')}>Metal</button>
                    <button type="button" className={tab === 'gem' ? 'active' : ''} onClick={() => setTab('gem')}>Gem</button>
                </div>
            </div>
        </div>
    )
}

export default function SdkDocsPage({ onReturnLanding, onLaunchStudio, initialPage = 'home' }) {
    const searchInputRef = useRef(null)
    const [activePage, setActivePage] = useState(initialPage || 'home')
    const [searchQuery, setSearchQuery] = useState('')
    const [searchOpen, setSearchOpen] = useState(false)
    const [copiedId, setCopiedId] = useState('')
    const [activeToc, setActiveToc] = useState('')
    const [lightbox, setLightbox] = useState(null)

    useEffect(() => {
        if (initialPage) setActivePage(initialPage)
    }, [initialPage])

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
                e.preventDefault()
                searchInputRef.current?.focus()
                setSearchOpen(true)
            } else if (e.key === 'Escape') {
                setSearchOpen(false)
                setLightbox(null)
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    const copySnippet = useCallback((id, text) => {
        navigator.clipboard?.writeText(text).then(() => {
            setCopiedId(id)
            setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 1600)
        }).catch(() => {})
    }, [])

    const openPage = useCallback((pageId, anchor = '') => {
        setActivePage(pageId)
        setSearchOpen(false)
        setActiveToc(anchor)
        window.scrollTo({ top: 0, behavior: 'auto' })
        if (anchor) {
            setTimeout(() => {
                document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }, 80)
        }
    }, [])

    const searchResults = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return SEARCH_INDEX.slice(0, 6)
        return SEARCH_INDEX.filter(
            (x) => x.title.toLowerCase().includes(q) || x.group.toLowerCase().includes(q)
        )
    }, [searchQuery])

    const tocItems = useMemo(() => {
        switch (activePage) {
            case 'viewer-intro':
                return [
                    { id: 'getting-started', label: 'Getting Started' },
                    { id: 'including-script', label: 'Including the Viewer Script', sub: true },
                    { id: 'html-container', label: 'Creating the HTML Container', sub: true },
                    { id: 'initializing-viewer', label: 'Initializing the Viewer', sub: true },
                    { id: 'standalone-embedding', label: 'Standalone Model Embedding' },
                ]
            case 'viewer-platform':
                return [
                    { id: 'load-by-id', label: 'Loading by ID (loadModelById)' },
                    { id: 'load-by-name', label: 'Loading by Name (loadModelByName)' },
                    { id: 'load-by-tag', label: 'Loading by Tag (loadModelByTag)' },
                    { id: 'cors-policy', label: 'CORS & Domain Authorization' },
                    { id: 'react-usage', label: 'React Usage' },
                    { id: 'nextjs-usage', label: 'Next.js (SSR Disabled)' },
                ]
            case 'viewer-api':
                return [
                    { id: 'api-constructor', label: 'Constructor' },
                    { id: 'api-methods', label: 'Methods' },
                    { id: 'api-options', label: 'ViewerOptions' },
                    { id: 'api-project', label: 'Project Configuration' },
                    { id: 'api-events', label: 'Event Listeners' },
                ]
            case 'viewer-changelog':
                return [
                    { id: 'ver-v3', label: '[3.0.0] Pure Three.js & SDK' },
                    { id: 'ver-v2', label: '[2.0.0] Showroom & Hotspots' },
                    { id: 'ver-v1', label: '[1.0.0] Initial Prototype' },
                ]
            default:
                return [{ id: 'doc-top', label: 'Overview' }]
        }
    }, [activePage])

    return (
        <div className="ijd-root" onClick={() => setSearchOpen(false)}>
            {/* Persistent Two-Tier Documentation Header */}
            <header className="ijd-header" onClick={(e) => e.stopPropagation()}>
                <div className="ijd-nav-top">
                    <button type="button" className="ijd-brand" onClick={() => openPage('home')}>
                        <img src="/images/aurum-logo-badge.png" alt="Aurum3D" />
                        <span>Aurum3D</span>
                        <span className="ijd-brand-tag">DOCS</span>
                    </button>

                    <div className="ijd-search-wrap">
                        <span className="ijd-search-icon">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="11" cy="11" r="8" />
                                <line x1="21" y1="21" x2="16.65" y2="16.65" />
                            </svg>
                        </span>
                        <input
                            ref={searchInputRef}
                            type="text"
                            className="ijd-search-input"
                            placeholder="Search"
                            value={searchQuery}
                            onFocus={() => setSearchOpen(true)}
                            onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true) }}
                        />
                        <span className="ijd-search-kbd">/</span>

                        {searchOpen && (
                            <div className="ijd-search-dropdown">
                                {searchResults.map((hit) => (
                                    <button
                                        key={hit.id}
                                        type="button"
                                        className="ijd-search-hit"
                                        onClick={() => openPage(hit.id)}
                                    >
                                        <strong>{hit.title}</strong>
                                        <span>{hit.group}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="ijd-nav-actions">
                        <button type="button" className="ijd-nav-textlink" onClick={() => openPage('viewer-changelog')}>
                            Changelog
                        </button>
                        <button type="button" className="ijd-nav-textlink" onClick={onReturnLanding}>
                            Showroom
                        </button>
                        <button type="button" className="ijd-nav-pill" onClick={() => onLaunchStudio?.({})}>
                            Open Studio
                        </button>
                    </div>
                </div>

                <div className="ijd-nav-sub">
                    <div className="ijd-nav-sub-inner">
                        <div className="ijd-subtabs">
                            {SUB_TABS.map((t) => {
                                const isActive =
                                    (t.target === 'home' && activePage === 'home') ||
                                    (t.isDev && ['dev-overview', 'viewer-intro', 'viewer-platform', 'viewer-api'].includes(activePage)) ||
                                    (!t.isDev && t.target !== 'home' && activePage === t.target)
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        className={`ijd-subtab ${isActive ? 'active' : ''}`}
                                        onClick={() => openPage(t.target)}
                                    >
                                        {t.label}
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                </div>
            </header>

            {/* ── DOCS HOME PAGE (matching ijewel3d.com/docs/) ── */}
            {activePage === 'home' ? (
                <main className="ijd-home">
                    <section className="ijd-hero">
                        <svg className="ijd-hero-glow" viewBox="0 0 420 340" aria-hidden="true">
                            <defs>
                                <linearGradient id="ijdPetal" x1="0" y1="0" x2="1" y2="1">
                                    <stop offset="0%" stopColor="#C5A059" stopOpacity="0.32" />
                                    <stop offset="100%" stopColor="#9E7B38" stopOpacity="0.06" />
                                </linearGradient>
                            </defs>
                            <circle cx="290" cy="70" r="34" fill="url(#ijdPetal)" />
                            <circle cx="290" cy="180" r="34" fill="url(#ijdPetal)" />
                            <path d="M342 36h64v124c0 35-29 64-64 64V36z" fill="url(#ijdPetal)" />
                            <path d="M210 100c36 0 64 28 64 64v60h-64c-36 0-64-28-64-64s28-60 64-60z" fill="url(#ijdPetal)" />
                        </svg>

                        <div style={{ position: 'relative', zIndex: 2 }}>
                            <h1 className="ijd-hero-h1">Documentation</h1>
                            <p className="ijd-hero-sub">
                                Explore our guides to upload, edit and share 3D jewellery.
                            </p>
                            <div className="ijd-hero-ctas">
                                <button
                                    type="button"
                                    className="ijd-btn-primary"
                                    onClick={() => openPage('viewer-intro')}
                                >
                                    Get started with Aurum3D <span aria-hidden="true">&gt;</span>
                                </button>
                                <button
                                    type="button"
                                    className="ijd-link-dashed"
                                    onClick={() => openPage('viewer-platform')}
                                >
                                    Explore all SDK guides
                                </button>
                            </div>
                        </div>

                        <div className="ijd-popular-stack">
                            <div className="ijd-popular-card">
                                <div className="ijd-popular-label">POPULAR</div>
                                <button type="button" onClick={() => openPage('file-formats')}>Supported file formats</button>
                                <button type="button" onClick={() => openPage('viewer-intro')}>Create an embed with SDK</button>
                                <button type="button" onClick={() => openPage('viewer-api')}>Viewer API reference</button>
                                <div className="ijd-popular-foot">
                                    <button type="button" onClick={() => openPage('viewer-changelog')}>View v1–v3 release notes</button> for updates.
                                </div>
                            </div>
                            <div className="ijd-formats-chip">
                                <span>File formats →</span>
                                <strong>3DM &nbsp; GLB &nbsp; FBX &nbsp; OBJ</strong>
                            </div>
                        </div>
                    </section>

                    <section className="ijd-topic-cols">
                        <div className="ijd-topic-col">
                            <h2>Files and editing</h2>
                            <button type="button" onClick={() => openPage('file-formats')}>Prepare your 3D files</button>
                            <button type="button" onClick={() => openPage('diamond-optics')}>Make a model look real</button>
                            <button type="button" onClick={() => onLaunchStudio?.({})}>Render a full catalogue</button>
                        </div>
                        <div className="ijd-topic-col">
                            <h2>Sharing</h2>
                            <button type="button" onClick={() => openPage('embed-guide')}>Embed a viewer on your website</button>
                            <button type="button" onClick={() => openPage('viewer-platform')}>React &amp; Next.js integration</button>
                            <button type="button" onClick={() => openPage('tryon-guide')}>Enable Virtual Hand Try-On</button>
                        </div>
                        <div className="ijd-topic-col">
                            <h2>Developers</h2>
                            <button type="button" onClick={() => openPage('viewer-intro')}>Add the viewer with the SDK</button>
                            <button type="button" onClick={() => openPage('viewer-platform')}>Load models by ID or Name</button>
                            <button type="button" onClick={() => openPage('viewer-api')}>Viewer API reference</button>
                        </div>
                    </section>

                    <section>
                        <h2 className="ijd-section-h2">Browse by product</h2>
                        <div className="ijd-product-grid">
                            <button type="button" className="ijd-product-item" onClick={() => onLaunchStudio?.({})}>
                                <span>Aurum Studio</span>
                                <small>The browser editor for metals, diamond optics, EXR light, and cameras.</small>
                            </button>
                            <button type="button" className="ijd-product-item" onClick={() => openPage('diamond-optics')}>
                                <span>Watermarked Exports</span>
                                <small>4-angle batch snapshots, 360° turntables, and contrast-aware seals.</small>
                            </button>
                            <button type="button" className="ijd-product-item" onClick={() => openPage('viewer-intro')}>
                                <span>Viewer and embeds</span>
                                <small>A 3D jewelry model embedded cleanly on any storefront page.</small>
                            </button>
                            <button type="button" className="ijd-product-item" onClick={() => openPage('dev-overview')}>
                                <span>Sealed Shadow DOM Security</span>
                                <small>Closed Shadow DOM &amp; WeakMap runtime protecting CAD assets.</small>
                            </button>
                            <button type="button" className="ijd-product-item" onClick={() => openPage('tryon-guide')}>
                                <span>Try-On</span>
                                <small>A ring overlaid on a customer&apos;s hand photo or webcam in the browser.</small>
                            </button>
                            <button type="button" className="ijd-product-item" onClick={() => openPage('viewer-api')}>
                                <span>Web SDK</span>
                                <small>Pure Three.js Viewer API, Custom Element, and ESM/IIFE bundles.</small>
                            </button>
                            <button type="button" className="ijd-product-item" onClick={() => openPage('file-formats')}>
                                <span>CAD Formats (.3DM / .GLB)</span>
                                <small>Draco compression, auto-scaling, and stone/metal group hierarchy.</small>
                            </button>
                            <button type="button" className="ijd-product-item" onClick={() => openPage('viewer-changelog')}>
                                <span>Version History (v1–v3)</span>
                                <small>Engine release notes and side-by-side renders across all 3 versions.</small>
                            </button>
                            <button type="button" className="ijd-product-item" onClick={() => openPage('embed-guide')}>
                                <span>Direct Storefront Script</span>
                                <small>Zero-token drop-in script tag with &lt;aurum-viewer&gt; support.</small>
                            </button>
                        </div>
                    </section>

                    <section>
                        <h2 className="ijd-section-h2">Most asked</h2>
                        <div className="ijd-faq-grid">
                            <button type="button" className="ijd-faq-link" onClick={() => openPage('viewer-intro')}>
                                How do I embed the Aurum Viewer SDK with one script tag?
                            </button>
                            <button type="button" className="ijd-faq-link" onClick={() => openPage('file-formats')}>
                                Which CAD formats (.3DM, .GLB, .OBJ, .FBX) can I load?
                            </button>
                            <button type="button" className="ijd-faq-link" onClick={() => openPage('dev-overview')}>
                                How does the SDK protect scene internals without requiring auth tokens?
                            </button>
                            <button type="button" className="ijd-faq-link" onClick={() => openPage('viewer-changelog')}>
                                What changed from v1.0 and v2.0 to Aurum Studio v3.0?
                            </button>
                            <button type="button" className="ijd-faq-link" onClick={() => openPage('viewer-api')}>
                                How do I listen to aurum-viewer-ready and switch metals in code?
                            </button>
                            <button type="button" className="ijd-faq-link" onClick={() => openPage('diamond-optics')}>
                                How are internal Emerald, Sapphire &amp; Ruby inclusions rendered?
                            </button>
                        </div>
                    </section>
                </main>
            ) : (
                /* ── 3-COLUMN DEVELOPER DOCS LAYOUT (matching introduction.html) ── */
                <div className="ijd-shell">
                    <aside className="ijd-sidebar" aria-label="Documentation Navigation">
                        {DOCS_SIDEBAR.map((grp) => (
                            <div key={grp.heading} className="ijd-sb-group">
                                <h2 className="ijd-sb-heading">{grp.heading}</h2>
                                {grp.items.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        className={`ijd-sb-link ${activePage === item.id ? 'active' : ''}`}
                                        onClick={() => openPage(item.id)}
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                        ))}
                    </aside>

                    <article id="doc-top" className="ijd-article">
                        {activePage === 'viewer-intro' && (
                            <>
                                <div className="ijd-breadcrumb">
                                    <button type="button" onClick={() => openPage('dev-overview')}>Developers</button>
                                    <span>/</span>
                                    <span>Viewer SDK</span>
                                </div>

                                <h1>Introduction to Aurum Viewer</h1>

                                <InlineSdkDemo />

                                <p>
                                    <code className="ijd-inline-code">aurumViewer</code> allows you to easily embed and render 3D jewelry models directly within your web pages using pure Three.js optical dispersion, EXR studio lighting, and infinity contact shadows—without requiring any API key or token.
                                </p>

                                <h2 id="getting-started">Getting Started</h2>
                                <p>
                                    To get started with the Aurum Studio 3D Viewer, include the self-contained SDK script and create an HTML container for the viewer.
                                </p>

                                <h3 id="including-script">Including the Viewer Script</h3>
                                <p>First, include the Aurum Viewer SDK script in your HTML file:</p>
                                <CodeBlock
                                    lang="html"
                                    copied={copiedId === 'intro-script'}
                                    onCopy={() => copySnippet('intro-script', `<script src="https://aurum-studio.vercel.app${sdkManifest.files.iife.path}" integrity="${sdkManifest.files.iife.sri}" crossorigin="anonymous"></script>`)}
                                    code={`<script\n  src="https://aurum-studio.vercel.app${sdkManifest.files.iife.path}"\n  integrity="${sdkManifest.files.iife.sri}"\n  crossorigin="anonymous">\n</script>`}
                                />

                                <div className="ijd-callout">
                                    <div className="ijd-callout-title">INFO</div>
                                    <div>
                                        We regularly update the pure Three.js SDK package and optical shader pipeline. Always verify your integration against the latest release on this page.
                                        <br />
                                        Latest version: <strong style={{ color: 'var(--ijd-brand)' }}>{SDK_VERSION}</strong> ({sdkManifest.files.iife.kb} KB standalone IIFE)
                                    </div>
                                </div>

                                <h3 id="html-container">Creating the HTML Container</h3>
                                <p>Next, create a container element in your HTML where the 3D jewelry canvas will mount inside a closed Shadow DOM:</p>
                                <CodeBlock
                                    lang="html"
                                    copied={copiedId === 'intro-dom'}
                                    onCopy={() => copySnippet('intro-dom', `<body>\n  <div id="root" style="width: 100vw; height: 100vh"></div>\n</body>`)}
                                    code={`<body>\n  <div id="root" style="width: 100vw; height: 100vh"></div>\n</body>`}
                                />

                                <h3 id="initializing-viewer">Initializing the Viewer</h3>
                                <p>With the container set up, initialize <code className="ijd-inline-code">aurumViewer.Viewer</code> and listen for <code className="ijd-inline-code">aurum-viewer-ready</code>:</p>
                                <CodeBlock
                                    lang="html"
                                    copied={copiedId === 'intro-init'}
                                    onCopy={() => copySnippet('intro-init', `<script type="module">\n  const project = {\n    modelUrl: "/models/solitaire_halo.glb",\n    metalPreset: "yellow-gold",\n    gemPreset: "diamond-d-colorless",\n    bgColor: "#ffffff",\n  };\n\n  const viewerOptions = {\n    showLogo: true,\n    showCard: true,\n    autoRotate: true,\n  };\n\n  const viewer = new aurumViewer.Viewer(document.getElementById("root"), project, viewerOptions);\n\n  window.addEventListener("aurum-viewer-ready", (ev) => {\n    const instance = ev.detail.viewer;\n    // Optionally switch alloy or gemstone interactively\n  });\n</script>`)}
                                    code={`<script type="module">\n  const project = {\n    modelUrl: "/models/solitaire_halo.glb",\n    metalPreset: "yellow-gold",\n    gemPreset: "diamond-d-colorless",\n    bgColor: "#ffffff",\n  };\n\n  const viewerOptions = {\n    showLogo: true,\n    showCard: true,\n    autoRotate: true,\n  };\n\n  const viewer = new aurumViewer.Viewer(document.getElementById("root"), project, viewerOptions);\n\n  window.addEventListener("aurum-viewer-ready", (ev) => {\n    const instance = ev.detail.viewer;\n    // Optionally switch alloy or gemstone interactively\n  });\n</script>`}
                                />

                                <div className="ijd-callout tip">
                                    <div className="ijd-callout-title">TIP</div>
                                    <div>
                                        No user tokens are required to embed public models. If you want to lock an embed to your store domain, pass <code className="ijd-inline-code">allowedDomains: [&quot;*.yourstore.com&quot;]</code> in <code className="ijd-inline-code">viewerOptions</code>. See <button type="button" className="ijd-nav-textlink" onClick={() => openPage('viewer-platform')}>Platform Viewer SDK</button>.
                                    </div>
                                </div>

                                <h2 id="standalone-embedding">Standalone Model Embedding</h2>
                                <p>
                                    You can load any hosted <code className="ijd-inline-code">.glb</code>, <code className="ijd-inline-code">.obj</code>, or <code className="ijd-inline-code">.fbx</code> file directly using either the JavaScript API or the declarative <code className="ijd-inline-code">&lt;aurum-viewer&gt;</code> custom HTML element.
                                </p>
                                <CodeBlock
                                    lang="html"
                                    copied={copiedId === 'intro-elem'}
                                    onCopy={() => copySnippet('intro-elem', `<aurum-viewer\n  model-url="/models/01_clean.glb"\n  metal="platinum"\n  gem="sapphire"\n  bg-color="#FAF8F4"\n  auto-rotate="true">\n</aurum-viewer>`)}
                                    code={`<aurum-viewer\n  model-url="/models/01_clean.glb"\n  metal="platinum"\n  gem="sapphire"\n  bg-color="#FAF8F4"\n  auto-rotate="true">\n</aurum-viewer>`}
                                />
                            </>
                        )}

                        {activePage === 'viewer-platform' && (
                            <>
                                <div className="ijd-breadcrumb">
                                    <button type="button" onClick={() => openPage('dev-overview')}>Developers</button>
                                    <span>/</span>
                                    <span>Platform Viewer SDK</span>
                                </div>
                                <h1>Aurum3D Platform Viewer SDK</h1>
                                <p>The Aurum Viewer library loads 3D jewelry models by catalog ID, exact filename, tag, or React component with zero token friction.</p>

                                <h2 id="load-by-id">Loading a Specific Model by ID (loadModelById)</h2>
                                <CodeBlock
                                    lang="javascript"
                                    copied={copiedId === 'plat-id'}
                                    onCopy={() => copySnippet('plat-id', `const viewer = aurumViewer.loadModelById(\n  'solitaire_halo.glb',\n  'drive',\n  document.getElementById('viewer-container'),\n  { showCard: true, showLogo: true }\n);`)}
                                    code={`const viewer = aurumViewer.loadModelById(\n  'solitaire_halo.glb',\n  'drive',\n  document.getElementById('viewer-container'),\n  { showCard: true, showLogo: true }\n);`}
                                />

                                <h2 id="load-by-name">Loading a Model by Name (loadModelByName)</h2>
                                <CodeBlock
                                    lang="javascript"
                                    copied={copiedId === 'plat-name'}
                                    onCopy={() => copySnippet('plat-name', `const viewer = aurumViewer.loadModelByName(\n  'marquise_cluster.glb',\n  'bridal-folder',\n  'drive',\n  document.getElementById('viewer-container'),\n  { showCard: true, autoRotate: true }\n);`)}
                                    code={`const viewer = aurumViewer.loadModelByName(\n  'marquise_cluster.glb',\n  'bridal-folder',\n  'drive',\n  document.getElementById('viewer-container'),\n  { showCard: true, autoRotate: true }\n);`}
                                />

                                <h2 id="load-by-tag">Loading a Model by Tag (loadModelByTag)</h2>
                                <CodeBlock
                                    lang="javascript"
                                    copied={copiedId === 'plat-tag'}
                                    onCopy={() => copySnippet('plat-tag', `const viewer = aurumViewer.loadModelByTag(\n  'Cathedral',\n  'rings',\n  'drive',\n  document.getElementById('viewer-container')\n);`)}
                                    code={`const viewer = aurumViewer.loadModelByTag(\n  'Cathedral',\n  'rings',\n  'drive',\n  document.getElementById('viewer-container')\n);`}
                                />

                                <h2 id="cors-policy">Cross-Origin Resource Sharing (CORS) &amp; Security</h2>
                                <p>
                                    Aurum SDK v{SDK_VERSION} isolates WebGL scenes inside a <code className="ijd-inline-code">WeakMap</code> and closed Shadow DOM, freezes <code className="ijd-inline-code">Viewer.prototype</code> against tampering, strips unsafe URL schemes, and optionally restricts playback via <code className="ijd-inline-code">allowedDomains</code>.
                                </p>

                                <h2 id="react-usage">React Integration</h2>
                                <CodeBlock
                                    lang="tsx"
                                    copied={copiedId === 'plat-react'}
                                    onCopy={() => copySnippet('plat-react', `import { useEffect, useRef } from 'react';\nimport { Viewer } from '/sdk/aurum-sdk.mjs';\n\nexport function JewelryPreview() {\n  const hostRef = useRef(null);\n  useEffect(() => {\n    const v = new Viewer(hostRef.current, {\n      modelUrl: '/models/solitaire_halo.glb',\n      metalPreset: 'platinum',\n      gemPreset: 'diamond-d-colorless',\n    }, { autoRotate: true });\n    return () => v.dispose();\n  }, []);\n  return <div ref={hostRef} style={{ width: '100%', height: 500 }} />;\n}`)}
                                    code={`import { useEffect, useRef } from 'react';\nimport { Viewer } from '/sdk/aurum-sdk.mjs';\n\nexport function JewelryPreview() {\n  const hostRef = useRef(null);\n  useEffect(() => {\n    const v = new Viewer(hostRef.current, {\n      modelUrl: '/models/solitaire_halo.glb',\n      metalPreset: 'platinum',\n      gemPreset: 'diamond-d-colorless',\n    }, { autoRotate: true });\n    return () => v.dispose();\n  }, []);\n  return <div ref={hostRef} style={{ width: '100%', height: 500 }} />;\n}`}
                                />

                                <h2 id="nextjs-usage">Next.js Usage (Client Only)</h2>
                                <CodeBlock
                                    lang="tsx"
                                    copied={copiedId === 'plat-next'}
                                    onCopy={() => copySnippet('plat-next', `"use client";\nimport dynamic from 'next/dynamic';\nconst JewelryPreview = dynamic(() => import('./JewelryPreview'), { ssr: false });`)}
                                    code={`"use client";\nimport dynamic from 'next/dynamic';\nconst JewelryPreview = dynamic(() => import('./JewelryPreview'), { ssr: false });`}
                                />
                            </>
                        )}

                        {activePage === 'viewer-api' && (
                            <>
                                <div className="ijd-breadcrumb">
                                    <button type="button" onClick={() => openPage('dev-overview')}>Developers</button>
                                    <span>/</span>
                                    <span>API Reference</span>
                                </div>
                                <h1>Viewer API Reference</h1>
                                <p>The <code className="ijd-inline-code">Viewer</code> class initializes and manages the Aurum Studio 3D viewport inside any DOM element.</p>

                                <h2 id="api-constructor">Constructor</h2>
                                <CodeBlock
                                    lang="typescript"
                                    copied={copiedId === 'api-ctor'}
                                    onCopy={() => copySnippet('api-ctor', `new aurumViewer.Viewer(container, project, options)`)}
                                    code={`new aurumViewer.Viewer(container, project, options)`}
                                />

                                <h2 id="api-methods">Methods</h2>
                                <div className="ijd-table-wrap">
                                    <table className="ijd-table">
                                        <thead>
                                            <tr><th>Method</th><th>Parameters</th><th>Description</th></tr>
                                        </thead>
                                        <tbody>
                                            <tr><td><code className="ijd-inline-code">render(project)</code></td><td><code className="ijd-inline-code">AurumProjectConfig</code></td><td>Clears the previous jewelry piece and loads a new model/environment config.</td></tr>
                                            <tr><td><code className="ijd-inline-code">setMetal(idOrHex)</code></td><td><code className="ijd-inline-code">string</code></td><td>Applies precious metal alloy preset (<code className="ijd-inline-code">yellow-gold</code>, <code className="ijd-inline-code">rose-gold</code>, <code className="ijd-inline-code">platinum</code>, <code className="ijd-inline-code">black-rhodium</code>) with gem isolation.</td></tr>
                                            <tr><td><code className="ijd-inline-code">setGem(idOrHex)</code></td><td><code className="ijd-inline-code">string</code></td><td>Switches stone refraction, dispersion, and crystal inclusions (<code className="ijd-inline-code">diamond-d-colorless</code>, <code className="ijd-inline-code">sapphire</code>, <code className="ijd-inline-code">emerald</code>, <code className="ijd-inline-code">ruby</code>).</td></tr>
                                            <tr><td><code className="ijd-inline-code">setBackground(color)</code></td><td><code className="ijd-inline-code">string</code></td><td>Updates studio background color/swatch and adapts ground shadow tint &amp; watermark contrast.</td></tr>
                                            <tr><td><code className="ijd-inline-code">setCameraView(view)</code></td><td><code className="ijd-inline-code">&apos;hero&apos;|&apos;top&apos;|&apos;side&apos;|&apos;gem-zoom&apos;</code></td><td>Smoothly animates camera to preset framing.</td></tr>
                                            <tr><td><code className="ijd-inline-code">takeSnapshot(file)</code></td><td><code className="ijd-inline-code">string?</code></td><td>Exports converged PNG render stamped with contrast-aware Aurum watermark.</td></tr>
                                            <tr><td><code className="ijd-inline-code">dispose()</code></td><td>—</td><td>Disposes WebGL render targets, geometries, materials, and Shadow DOM.</td></tr>
                                        </tbody>
                                    </table>
                                </div>

                                <h2 id="api-options">ViewerOptions</h2>
                                <div className="ijd-table-wrap">
                                    <table className="ijd-table">
                                        <thead>
                                            <tr><th>Property</th><th>Type</th><th>Default</th><th>Description</th></tr>
                                        </thead>
                                        <tbody>
                                            <tr><td><code className="ijd-inline-code">showCard</code></td><td>boolean</td><td>true</td><td>Shows Reset / 360° / Snapshot pill controls.</td></tr>
                                            <tr><td><code className="ijd-inline-code">showLogo</code></td><td>boolean</td><td>true</td><td>Renders Aurum attribution seal inside closed Shadow DOM.</td></tr>
                                            <tr><td><code className="ijd-inline-code">autoRotate</code></td><td>boolean</td><td>false</td><td>Continuously orbits jewelry turntable.</td></tr>
                                            <tr><td><code className="ijd-inline-code">enableZoom</code></td><td>boolean</td><td>true</td><td>Allows camera zoom interactions.</td></tr>
                                            <tr><td><code className="ijd-inline-code">qualityTier</code></td><td>string</td><td>&apos;auto&apos;</td><td>Pixel ratio &amp; post-fx tier (<code className="ijd-inline-code">auto</code>, <code className="ijd-inline-code">low</code>, <code className="ijd-inline-code">medium</code>, <code className="ijd-inline-code">ultra</code>).</td></tr>
                                            <tr><td><code className="ijd-inline-code">allowedDomains</code></td><td>string[]</td><td>[]</td><td>Optional hostname/wildcard domain allowlist.</td></tr>
                                        </tbody>
                                    </table>
                                </div>

                                <h2 id="api-project">Project Configuration</h2>
                                <div className="ijd-table-wrap">
                                    <table className="ijd-table">
                                        <thead>
                                            <tr><th>Property</th><th>Type</th><th>Description</th></tr>
                                        </thead>
                                        <tbody>
                                            <tr><td><code className="ijd-inline-code">modelUrl</code></td><td>string</td><td>URL or relative path to <code className="ijd-inline-code">.glb</code>, <code className="ijd-inline-code">.obj</code>, or <code className="ijd-inline-code">.fbx</code> asset.</td></tr>
                                            <tr><td><code className="ijd-inline-code">metalPreset</code></td><td>string</td><td>Initial metal preset ID or hex tint.</td></tr>
                                            <tr><td><code className="ijd-inline-code">gemPreset</code></td><td>string</td><td>Initial diamond/gemstone optical preset ID.</td></tr>
                                            <tr><td><code className="ijd-inline-code">bgColor</code></td><td>string</td><td>Hex background color or swatch preset ID.</td></tr>
                                            <tr><td><code className="ijd-inline-code">envUrl</code> / <code className="ijd-inline-code">gemEnvUrl</code></td><td>string</td><td>Custom HDR/EXR environment maps for metal &amp; diamonds.</td></tr>
                                        </tbody>
                                    </table>
                                </div>

                                <h2 id="api-events">Event Listeners</h2>
                                <div className="ijd-table-wrap">
                                    <table className="ijd-table">
                                        <thead>
                                            <tr><th>Event</th><th>event.detail</th><th>Fired when</th></tr>
                                        </thead>
                                        <tbody>
                                            <tr><td><code className="ijd-inline-code">aurum-viewer-ready</code></td><td><code className="ijd-inline-code">{`{ viewer, sdkVersion }`}</code></td><td>WebGL renderer initialized; safe to attach UI controls.</td></tr>
                                            <tr><td><code className="ijd-inline-code">aurum-scene-ready</code></td><td><code className="ijd-inline-code">{`{ viewer, sceneReady: true }`}</code></td><td>3D model, EXR lighting, and shadow bake completed.</td></tr>
                                            <tr><td><code className="ijd-inline-code">aurum-load-progress</code></td><td><code className="ijd-inline-code">{`{ progress, file, isReady }`}</code></td><td>Reports loading progress percentage.</td></tr>
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}

                        {activePage === 'viewer-changelog' && (
                            <>
                                <div className="ijd-breadcrumb">
                                    <button type="button" onClick={() => openPage('dev-overview')}>Developers</button>
                                    <span>/</span>
                                    <span>Changelog</span>
                                </div>
                                <h1>Changelog &amp; Updates (v1.0 → v2.0 → v3.0)</h1>
                                <p>
                                    Complete engineering history and real archived renders across every major release of Aurum Studio 3D and our embeddable Viewer SDK.
                                </p>

                                {RELEASE_VERSIONS.map((rel) => (
                                    <section key={rel.id} id={`ver-${rel.id}`}>
                                        <h2>[{rel.version}] - {rel.date}</h2>
                                        <p><strong>{rel.title}</strong> — {rel.summary}</p>
                                        <h3>Added &amp; Changed</h3>
                                        <ul>
                                            {rel.added.map((line) => (
                                                <li key={line}>{line}</li>
                                            ))}
                                        </ul>
                                        <div className="ijd-ver-gallery">
                                            {rel.shots.map((sh) => (
                                                <button
                                                    key={sh.src}
                                                    type="button"
                                                    className="ijd-ver-shot"
                                                    onClick={() => setLightbox({ ...sh, version: `v${rel.version}` })}
                                                >
                                                    <img src={sh.src} alt={`${rel.version} ${sh.title}`} loading="lazy" />
                                                    <div>
                                                        <strong>{sh.title}</strong>
                                                        <span>{sh.sub}</span>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </section>
                                ))}
                            </>
                        )}

                        {activePage === 'dev-overview' && (
                            <>
                                <div className="ijd-breadcrumb"><span>Developers</span></div>
                                <h1>Developer Platform Overview</h1>
                                <p>
                                    Build interactive 3D jewelry experiences using our pure Three.js engine and zero-dependency Web SDK (<code className="ijd-inline-code">aurum-sdk v{SDK_VERSION}</code>).
                                </p>
                                <h2>Security &amp; Runtime Architecture</h2>
                                <ul>
                                    <li><strong>No User Tokens Required:</strong> Public and self-hosted storefront embeds initialize directly with <code className="ijd-inline-code">new aurumViewer.Viewer()</code>.</li>
                                    <li><strong>Closed Shadow DOM &amp; WeakMap Sealing:</strong> Three.js Scene, Mesh, and BufferGeometry instances are kept inside private WeakMaps, preventing scene extraction or DOM scraping.</li>
                                    <li><strong>Tamper-Resistant Exports:</strong> <code className="ijd-inline-code">Viewer.prototype</code> is frozen and builds strip debug symbols/comments with SRI SHA-384 verification (<code className="ijd-inline-code">{sdkManifest.files.iife.sri.slice(0, 28)}...</code>).</li>
                                </ul>
                            </>
                        )}

                        {activePage === 'file-formats' && (
                            <>
                                <div className="ijd-breadcrumb"><span>Files &amp; Editing</span></div>
                                <h1>Supported 3D CAD File Formats</h1>
                                <p>Aurum Studio 3D and the Viewer SDK ingest jewelry CAD files client-side with automatic centering, scaling, and stone/metal separation.</p>
                                <ul>
                                    <li><strong>.GLB / .GLTF (Draco &amp; Meshopt):</strong> Fastest production web delivery retaining stone/prong hierarchy.</li>
                                    <li><strong>Rhino .3DM:</strong> Direct upload support inside the Studio workspace.</li>
                                    <li><strong>.OBJ &amp; .FBX:</strong> Standard mesh interchange automatically upgraded to physical PBR metals and ray-bounced gemstones.</li>
                                </ul>
                            </>
                        )}

                        {activePage === 'diamond-optics' && (
                            <>
                                <div className="ijd-breadcrumb"><span>Files &amp; Editing</span></div>
                                <h1>Diamond Optics, Inclusions &amp; EXR Lighting</h1>
                                <p>Version 3.0 computes multi-bounce internal ray refraction, spectral dispersion, pavilion contrast, and real mineral inclusions.</p>
                                <ul>
                                    <li><strong>Dual EXR Pipeline:</strong> Pairs <code className="ijd-inline-code">env_metal_001.exr</code> for broad alloy reflections with <code className="ijd-inline-code">env_gem_002.exr</code> for crisp diamond facet scintillation.</li>
                                    <li><strong>Crystal Inclusions:</strong> Dedicated refraction atlas for Natural Emeralds, Imperial Rubies, and Royal Sapphires.</li>
                                    <li><strong>Watermarked PNG Exports:</strong> Automatically chooses dark Espresso or ivory lockups based on corner backdrop luminance.</li>
                                </ul>
                            </>
                        )}

                        {activePage === 'embed-guide' && (
                            <>
                                <div className="ijd-breadcrumb"><span>Sharing</span></div>
                                <h1>Embed a 3D Viewer on Your Website</h1>
                                <p>Drop a single script tag or HTML custom element into Shopify, WooCommerce, React, or static landing pages.</p>
                                <CodeBlock
                                    lang="html"
                                    copied={copiedId === 'emb-tag'}
                                    onCopy={() => copySnippet('emb-tag', `<script src="https://aurum-studio.vercel.app${sdkManifest.files.iife.path}"></script>\n<div id="viewer" style="width:100%;height:520px"></div>\n<script>\n  aurumViewer.loadModelById('solitaire_halo.glb', 'drive', document.getElementById('viewer'));\n</script>`)}
                                    code={`<script src="https://aurum-studio.vercel.app${sdkManifest.files.iife.path}"></script>\n<div id="viewer" style="width:100%;height:520px"></div>\n<script>\n  aurumViewer.loadModelById('solitaire_halo.glb', 'drive', document.getElementById('viewer'));\n</script>`}
                                />
                            </>
                        )}

                        {activePage === 'tryon-guide' && (
                            <>
                                <div className="ijd-breadcrumb"><span>Sharing &amp; Try-On</span></div>
                                <h1>Virtual Hand &amp; Live Camera AR Try-On</h1>
                                <p>Preview exact stone scale and finger proportion directly in the Studio workspace using hand photography or live WebRTC camera feeds.</p>
                                <ul>
                                    <li>Launch <strong>Studio</strong> from the top navigation bar and select the <strong>Studio</strong> rail tab.</li>
                                    <li>Choose <strong>Studio Hand</strong>, upload your own hand photo, or activate <strong>Live Camera AR</strong>.</li>
                                    <li>Adjust ring X/Y alignment, finger scale, pitch, and roll live over the hand backdrop.</li>
                                </ul>
                            </>
                        )}
                    </article>

                    <aside className="ijd-outline" aria-label="On This Page">
                        <div className="ijd-outline-title">ON THIS PAGE</div>
                        {tocItems.map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                className={`${t.sub ? 'sub' : ''} ${activeToc === t.id ? 'active' : ''}`}
                                onClick={() => {
                                    setActiveToc(t.id)
                                    document.getElementById(t.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                                }}
                            >
                                {t.label}
                            </button>
                        ))}
                    </aside>
                </div>
            )}

            {lightbox && (
                <div className="ijd-lightbox" onClick={() => setLightbox(null)}>
                    <div className="ijd-lightbox-card" onClick={(e) => e.stopPropagation()}>
                        <img src={lightbox.src} alt={lightbox.title} />
                        <div className="ijd-lightbox-bar">
                            <div>
                                <strong style={{ fontSize: 15 }}>{lightbox.version} — {lightbox.title}</strong>
                                <div style={{ fontSize: 12.5, color: '#BFB5A7' }}>{lightbox.sub}</div>
                            </div>
                            <button type="button" className="ijd-btn-primary" style={{ height: 36 }} onClick={() => setLightbox(null)}>
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
