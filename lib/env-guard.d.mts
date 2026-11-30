export declare const DEPLOY_TARGETS: readonly string[]
export declare function isDemoTarget(target: string | undefined): boolean
export declare function deployGuardError(env: Record<string, string | undefined>): string | null
