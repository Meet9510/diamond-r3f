import React, { useId } from 'react'

export function FacetedGemSwatch({ color = '#ffffff', size = 44, contrast = 1.05 }) {
    const gradId = useId()
    return (
        <svg viewBox="0 0 64 64" width={size} height={size} style={{ filter: `contrast(${contrast})`, display: 'block' }}>
            <defs>
                <radialGradient id={gradId} cx="36%" cy="32%" r="68%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="52%" stopColor={color} />
                    <stop offset="100%" stopColor="#1e293b" stopOpacity="0.62" />
                </radialGradient>
            </defs>
            <circle cx="32" cy="32" r="29" fill={`url(#${gradId})`} />
            <g stroke="rgba(255,255,255,0.78)" strokeWidth="1.05" fill="none">
                <polygon points="32,14 45,21 48,35 38,47 26,47 16,35 19,21" fill="rgba(255,255,255,0.16)" />
                <polygon points="32,3 52,14 60,32 52,50 32,61 12,50 4,32 12,14" />
                <line x1="32" y1="3" x2="32" y2="14" />
                <line x1="52" y1="14" x2="45" y2="21" />
                <line x1="60" y1="32" x2="48" y2="35" />
                <line x1="52" y1="50" x2="38" y2="47" />
                <line x1="12" y1="50" x2="26" y2="47" />
                <line x1="4" y1="32" x2="16" y2="35" />
                <line x1="12" y1="14" x2="19" y2="21" />
            </g>
        </svg>
    )
}

export const StudioIcon = {
    Diamond: () => (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
            <polygon points="6 4 18 4 22 10 12 20.5 2 10" />
            <line x1="2" y1="10" x2="22" y2="10" />
            <polyline points="9 4 7 10 12 20.5 17 10 15 4" />
        </svg>
    ),
    Metals: () => (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
            <circle cx="12" cy="14" r="6" />
            <path d="M9 5h6l1.5 3-4.5 2-4.5-2L9 5z" strokeLinejoin="round" />
        </svg>
    ),
    Lighting: () => (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
        </svg>
    ),
    Stage: () => (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="13" rx="2" />
            <path d="M7 20h10M12 17v3" strokeLinecap="round" />
        </svg>
    ),
    Bespoke: () => (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
            <path d="M12 3l2.1 5.9L20 11l-5.9 2.1L12 19l-2.1-5.9L4 11l5.9-2.1z" />
        </svg>
    ),
    Export: () => (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 15V4M8 8l4-4 4 4" />
            <path d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4" />
        </svg>
    ),
    Select: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
            <polygon points="5 3 19 12 12 13.5 9 20 5 3" />
        </svg>
    ),
    Optics: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
            <circle cx="12" cy="12" r="8.5" />
            <circle cx="12" cy="12" r="3.5" />
        </svg>
    ),
    PostFX: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <line x1="4" y1="7" x2="20" y2="7" /><line x1="9" y1="4.5" x2="9" y2="9.5" />
            <line x1="4" y1="12" x2="20" y2="12" /><line x1="15" y1="9.5" x2="15" y2="14.5" />
            <line x1="4" y1="17" x2="20" y2="17" /><line x1="11" y1="14.5" x2="11" y2="19.5" />
        </svg>
    ),
    System: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="8" height="8" rx="1.5" />
            <rect x="13" y="3" width="8" height="8" rx="1.5" />
            <rect x="3" y="13" width="8" height="8" rx="1.5" />
            <rect x="13" y="13" width="8" height="8" rx="1.5" />
        </svg>
    ),
    PanelLeft: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="9" y1="4" x2="9" y2="20" />
        </svg>
    ),
    PanelRight: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="15" y1="4" x2="15" y2="20" />
        </svg>
    ),
    ChevronLeft: () => (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
        </svg>
    ),
    ChevronRight: () => (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
        </svg>
    ),
    Close: () => (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
    ),
    SunMoon: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
        </svg>
    ),
    Camera: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
            <path d="M4 8h3l2-2h6l2 2h3a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2v-8a2 2 0 012-2z" />
            <circle cx="12" cy="14" r="3" />
        </svg>
    ),
    Rotate: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M21 12a9 9 0 11-2.64-6.36" />
            <polyline points="21 3 21 8 16 8" />
        </svg>
    ),
    FitView: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5" />
            <circle cx="12" cy="12" r="2" />
        </svg>
    ),
    ResetCam: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M3 12a9 9 0 103-6.7L3 8" />
            <polyline points="3 3 3 8 8 8" />
        </svg>
    ),
    Target: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
            <circle cx="12" cy="12" r="7" />
            <circle cx="12" cy="12" r="2" />
        </svg>
    ),
    Gizmo: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <line x1="12" y1="3" x2="12" y2="21" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <polyline points="9 6 12 3 15 6" />
            <polyline points="18 9 21 12 18 15" />
        </svg>
    ),
    Trash: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
        </svg>
    ),
    Fullscreen: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5" />
        </svg>
    ),
    Upload: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 16V4M8 8l4-4 4 4" />
            <path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
        </svg>
    ),
    Search: () => (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <line x1="20" y1="20" x2="16.2" y2="16.2" />
        </svg>
    ),
    ResetCircle: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" />
            <polyline points="3 3 3 8 8 8" />
        </svg>
    ),
    Plus: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
    ),
    Eyedropper: () => (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 22l1-5 9.9-9.9 4 4L7 21z" />
            <path d="M14.5 5.5l4-4a2.12 2.12 0 013 3l-4 4" />
            <path d="M11 5l8 8" />
        </svg>
    ),
    Link: () => (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
        </svg>
    ),
    Download: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4v11M8 11l4 4 4-4" />
            <path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
        </svg>
    ),
    HotspotRing: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="13.5" r="5.5" />
            <circle cx="12" cy="13.5" r="2.2" />
            <path d="M9.5 6.5L12 4l2.5 2.5-2.5 2-2.5-2z" />
        </svg>
    ),
    HotspotGem: () => (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4f6df5" strokeWidth="1.75" strokeLinejoin="round">
            <polygon points="6.5 4.5 17.5 4.5 21.5 10 12 20 2.5 10" fill="rgba(79, 109, 245, 0.14)" />
            <line x1="2.5" y1="10" x2="21.5" y2="10" />
            <polyline points="9 4.5 7.5 10 12 20 16.5 10 15 4.5" />
        </svg>
    ),
}
