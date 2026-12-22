export interface AurumProjectConfig {
    modelUrl?: string
    modelId?: string
    basePath?: string
    decodersPath?: string
    envUrl?: string
    gemEnvUrl?: string
    bgColor?: string
    logo?: string
    name?: string
    description?: string
    metalPreset?: string
    gemPreset?: string
    cameraView?: 'hero' | 'top' | 'side' | 'gem-zoom' | number
    heroPosition?: [number, number, number]
    autoCenter?: boolean
    autoScale?: boolean
    autoScaleRadius?: number
}

export interface AurumViewerOptions {
    showLogo?: boolean
    useAurumLogo?: boolean
    logoScale?: number
    showCard?: boolean
    showUiButtons?: boolean
    hideQuality?: boolean
    enablePan?: boolean
    enableZoom?: boolean
    enableRotate?: boolean
    enableScrollWheel?: boolean
    autoRotate?: boolean
    autoRotateSpeed?: number
    qualityTier?: 'auto' | 'low' | 'medium' | 'ultra'
    progressiveFrames?: number
    envIntensity?: number
    cameraFov?: number
    allowedDomains?: string[]
    allowLocalhost?: boolean
}

export declare class Viewer extends EventTarget {
    constructor(
        container: HTMLElement | string,
        project?: AurumProjectConfig,
        options?: AurumViewerOptions
    )
    render(project: AurumProjectConfig): Promise<void>
    updateOptions(options: AurumViewerOptions): void
    setMetal(presetIdOrHex: string): void
    setGem(presetIdOrHex: string): void
    setBackground(hexOrSwatchId: string): void
    setCameraView(viewIdOrIndex: 'hero' | 'top' | 'side' | 'gem-zoom' | number): Promise<void>
    resetView(durationMs?: number): Promise<void>
    setAutoRotate(enabled: boolean): void
    setQualityTier(tier: 'auto' | 'low' | 'medium' | 'ultra'): void
    takeSnapshot(filename?: string): Promise<boolean>
    getHierarchy(): any[]
    dispose(): void
}

export declare const MiniViewer: typeof Viewer

export declare function loadModelById(
    modelId: string,
    basename?: string,
    container?: HTMLElement | string,
    options?: AurumViewerOptions
): Viewer

export declare function loadModelByName(
    modelName: string,
    parentId?: string,
    basename?: string,
    container?: HTMLElement | string,
    options?: AurumViewerOptions
): Viewer

export declare function loadModelByTag(
    tag: string,
    scope?: string,
    basename?: string,
    container?: HTMLElement | string,
    options?: AurumViewerOptions
): Viewer

export declare function setupAurumViewer(
    config: {
        basePath?: string
        modelUrl?: string
        modelId?: string
        aurumViewerOptions?: AurumViewerOptions
        options?: AurumViewerOptions
        project?: AurumProjectConfig
    },
    container?: HTMLElement | string
): Viewer

export declare const VERSION: string
export declare const PRESETS: {
    readonly metals: readonly unknown[]
    readonly gems: readonly unknown[]
    readonly backgrounds: readonly unknown[]
    readonly cameras: readonly unknown[]
    readonly models: readonly unknown[]
}
export declare const METAL_PRESETS: any[]
export declare const GEM_PRESETS: any[]
export declare const BACKGROUND_SWATCHES: any[]
export declare const CAMERA_VIEWS: any[]
export declare const STUDIO_MODELS: any[]
