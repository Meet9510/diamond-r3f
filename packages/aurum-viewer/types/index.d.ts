export interface AurumProjectConfig {
    modelUrl?: string
    modelId?: string
    basePath?: string
    decodersPath?: string
    envUrl?: string
    gemEnvUrl?: string
    bgColor?: string
    metalPreset?: string
    gemPreset?: string
    cameraView?: 'hero' | 'top' | 'profile' | 'macro' | number
    heroPosition?: [number, number, number]
    autoCenter?: boolean
    autoScale?: boolean
    autoScaleRadius?: number
}

export interface AurumViewerOptions {
    showCard?: boolean
    enablePan?: boolean
    enableZoom?: boolean
    enableRotate?: boolean
    autoRotate?: boolean
    autoRotateSpeed?: number
    qualityTier?: 'auto' | 'low' | 'medium' | 'ultra'
    progressiveFrames?: number
    envIntensity?: number
    gemEnvIntensity?: number
    cameraFov?: number
}

export interface AurumViewerReadyDetail {
    viewer: Viewer
}

export declare class Viewer extends EventTarget {
    readonly container: HTMLElement
    readonly canvas: HTMLCanvasElement
    constructor(container: HTMLElement | string, project?: AurumProjectConfig, options?: AurumViewerOptions)
    render(project: AurumProjectConfig): Promise<void>
    setMetal(presetIdOrHex: string): void
    setGem(presetIdOrHex: string): void
    setBackground(hexOrSwatchId: string): void
    setCameraView(viewIdOrIndex: 'hero' | 'top' | 'profile' | 'macro' | number): Promise<void>
    resetView(durationMs?: number): Promise<void>
    setAutoRotate(enabled: boolean): void
    setQualityTier(tier: 'auto' | 'low' | 'medium' | 'ultra'): void
    takeSnapshot(filename?: string): Promise<boolean>
    getHierarchy(): any[]
    getViewerApp(): any
    dispose(): void
}

export declare const MiniViewer: typeof Viewer

export declare function loadModelById(
    modelId: string,
    basePath?: string,
    container?: HTMLElement | string,
    options?: AurumViewerOptions
): Viewer

export declare function loadModelByName(
    fileName: string,
    basePath?: string,
    container?: HTMLElement | string,
    options?: AurumViewerOptions
): Viewer

export declare function setupAurumViewer(
    config: {
        basePath?: string
        modelUrl?: string
        aurumViewerOptions?: AurumViewerOptions
        project?: AurumProjectConfig
    },
    container?: HTMLElement | string
): Viewer

export declare const VERSION: string
export declare const METAL_PRESETS: any[]
export declare const GEM_PRESETS: any[]
export declare const BACKGROUND_SWATCHES: any[]
export declare const CAMERA_VIEWS: any[]
export declare const STUDIO_MODELS: any[]
