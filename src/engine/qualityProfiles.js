/**
 * Device & Viewport Quality Profiles — Aurum Studio 3D
 * Lightweight zero-WebGL helper split for non-blocking initial landing paint.
 */

export const QUALITY_TIERS = {
    low: { id: 'low', label: 'Low', desc: 'Fast & battery friendly' },
    medium: { id: 'medium', label: 'Medium', desc: 'Balanced speed & clarity' },
    ultra: { id: 'ultra', label: 'Ultra', desc: 'Maximum studio fidelity' },
}

export function isCompactViewport() {
    if (typeof window === 'undefined') return false
    const w = window.innerWidth || 1280
    const hasTouch = (navigator.maxTouchPoints || 0) > 0 || window.matchMedia?.('(pointer: coarse)')?.matches
    return w <= 767 || (hasTouch && w <= 820 && (window.innerHeight || 900) <= 950)
}

export function getDefaultQualityTier() {
    return isCompactViewport() ? 'medium' : 'ultra'
}

export function getDeviceQualityProfile(qualityTier = null) {
    if (typeof window === 'undefined') {
        return { tier: 'ultra', isMobile: false, baseDpr: 1.5, maxProgressiveFrames: 36, bloomIterations: 4, ssaoAllowed: true, ssrAllowed: true, shadowMaxFrames: 96, reflectorSize: 1024 }
    }
    const rawDpr = window.devicePixelRatio || 1
    const isMobile = isCompactViewport()
    const resolvedTier = (qualityTier === 'low' || qualityTier === 'medium' || qualityTier === 'ultra')
        ? qualityTier
        : getDefaultQualityTier()

    if (resolvedTier === 'low') {
        return {
            tier: 'low',
            isMobile,
            baseDpr: isMobile ? 0.85 : 0.95,
            maxProgressiveFrames: 8,
            bloomIterations: 1,
            ssaoAllowed: false,
            ssrAllowed: false,
            shadowMaxFrames: 16,
            reflectorSize: 256,
        }
    }
    if (resolvedTier === 'medium') {
        return {
            tier: 'medium',
            isMobile,
            baseDpr: Math.min(Math.max(rawDpr, 1.0), isMobile ? 1.15 : 1.35),
            maxProgressiveFrames: isMobile ? 12 : 18,
            bloomIterations: 2,
            ssaoAllowed: false,
            ssrAllowed: !isMobile,
            shadowMaxFrames: isMobile ? 24 : 48,
            reflectorSize: 512,
        }
    }
    return {
        tier: 'ultra',
        isMobile,
        baseDpr: Math.min(Math.max(rawDpr, 1.35), isMobile ? 1.45 : 2.0),
        maxProgressiveFrames: isMobile ? 22 : 36,
        bloomIterations: isMobile ? 2 : 4,
        ssaoAllowed: true,
        ssrAllowed: true,
        shadowMaxFrames: isMobile ? 48 : 96,
        reflectorSize: isMobile ? 768 : 1024,
    }
}
