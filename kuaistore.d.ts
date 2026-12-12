export type KuaiStoreDriver = 'auto' | 'idb' | 'local' | 'memory';
export type ResolvedDriver = 'idb' | 'local' | 'memory';

export type KuaiStoreErrorCode =
    | 'QUOTA_EXCEEDED'
    | 'DRIVER_UNAVAILABLE'
    | 'INVALID_KEY'
    | 'INVALID_OPTION'
    | 'SERIALIZATION_ERROR'
    | 'IDB_ERROR'
    | 'IMPORT_ERROR';

export class KuaiStoreError extends Error {
    readonly code: KuaiStoreErrorCode;
    readonly cause?: unknown;
    constructor(code: KuaiStoreErrorCode, message: string, cause?: unknown);
}

export interface CreateStoreOptions {
    /** Namespace to isolate keys (default: 'default') */
    name?: string;
    /** Preferred storage driver (default: 'auto' -> idb -> local -> memory) */
    driver?: KuaiStoreDriver;
    /** Underlying IndexedDB database name (default: 'kuaistore') */
    dbName?: string;
}

export interface SetOptions {
    /** Time-to-live in milliseconds */
    ttl?: number;
}

export interface SnapshotEntry {
    key: string;
    kind: 'json' | 'u8' | 'ab' | 'blob' | 'file' | 'date';
    mime?: string;
    name?: string;
    lastModified?: number;
    value: unknown;
    expiresAt: number | null;
}

export interface KuaiStoreSnapshot {
    format: 'kuaistore-snapshot';
    version: 1;
    name: string;
    exportedAt: number;
    entries: SnapshotEntry[];
}

export interface ImportOptions {
    /** Overwrite existing keys with the same name (default: true) */
    overwrite?: boolean;
    /** Clear namespace before importing (default: false) */
    clear?: boolean;
}

export interface ImportResult {
    imported: number;
    skipped: number;
}

export interface StoreInfo {
    name: string;
    driver: ResolvedDriver;
    count: number;
}

export interface KuaiStore {
    set(key: string, value: unknown, options?: SetOptions): Promise<void>;
    get<T = unknown>(key: string): Promise<T | null>;
    get<T = unknown>(key: string, fallback: null): Promise<T | null>;
    get<T = unknown>(key: string, fallback: undefined): Promise<T | undefined>;
    get<T>(key: string, fallback: T): Promise<T>;
    get<T, F>(key: string, fallback: F): Promise<T | F>;
    has(key: string): Promise<boolean>;
    del(key: string): Promise<void>;
    keys(): Promise<string[]>;
    entries<T = unknown>(): Promise<Array<[string, T]>>;
    size(): Promise<number>;
    prune(): Promise<number>;
    clear(): Promise<void>;
    exportAll(): Promise<KuaiStoreSnapshot>;
    importAll(snapshot: KuaiStoreSnapshot, options?: ImportOptions): Promise<ImportResult>;
    info(): Promise<StoreInfo>;
}

export function createStore(options?: CreateStoreOptions): KuaiStore;
export function persist(): Promise<boolean>;
export function estimate(): Promise<{ usage: number; quota: number } | null>;

export const store: KuaiStore;
export default store;