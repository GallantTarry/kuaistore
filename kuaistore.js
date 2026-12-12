/*!
 * kuaistore v1.0.1 (Zero-Dependency Universal KV & Binary Storage)
 * Copyright (c) 2026 TuKuai | Author: GallantTarry (TuKuai) | Licensed under the MIT License
 * SPDX-License-Identifier: MIT
 */

const DEFAULT_DB = 'kuaistore';
const STORE_NAME = 'kv';
const SNAPSHOT_FORMAT = 'kuaistore-snapshot';
const SNAPSHOT_VERSION = 1;

/**
 * Custom error class with structured error codes.
 */
export class KuaiStoreError extends Error {
    /**
     * @param {'QUOTA_EXCEEDED'|'DRIVER_UNAVAILABLE'|'INVALID_KEY'|'INVALID_OPTION'|'SERIALIZATION_ERROR'|'IDB_ERROR'|'IMPORT_ERROR'} code
     * @param {string} message
     * @param {unknown} [cause]
     */
    constructor(code, message, cause) {
        super(message);
        this.name = 'KuaiStoreError';
        this.code = code;
        if (cause !== undefined) this.cause = cause;
    }
}

const isQuotaError = (err) =>
    Boolean(
        err &&
        (err.name === 'QuotaExceededError' ||
            err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
            err.code === 22 ||
            err.code === 1014)
    );

const isFile = (v) => typeof File !== 'undefined' && v instanceof File;
const isBlob = (v) => typeof Blob !== 'undefined' && v instanceof Blob;
const isArrayBuffer = (v) => v instanceof ArrayBuffer;
const isUint8Array = (v) => v instanceof Uint8Array;
const isDate = (v) => v instanceof Date;

const assertKey = (key) => {
    if (typeof key !== 'string' || key.length === 0) {
        throw new KuaiStoreError('INVALID_KEY', 'Storage key must be a non-empty string.');
    }
};

const isExpired = (env, now = Date.now()) =>
    env != null && typeof env.e === 'number' && env.e <= now;

const cloneSafe = (value) => {
    if (typeof structuredClone === 'function') {
        try {
            return structuredClone(value);
        } catch {
            return value;
        }
    }
    return value;
};

// Chunked Base64 helpers (safe for multi-MB binary buffers without stack overflow)
const bytesToBase64 = (bytes) => {
    if (typeof btoa === 'function') {
        const CHUNK = 0x8000;
        const parts = [];
        for (let i = 0; i < bytes.length; i += CHUNK) {
            parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK)));
        }
        return btoa(parts.join(''));
    }
    if (typeof Buffer !== 'undefined') {
        return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
    }
    throw new KuaiStoreError('SERIALIZATION_ERROR', 'Base64 encoder is unavailable in this environment.');
};

const base64ToBytes = (b64) => {
    if (typeof b64 !== 'string') {
        throw new KuaiStoreError('SERIALIZATION_ERROR', 'Expected a Base64 string.');
    }
    if (typeof atob === 'function') {
        let bin;
        try {
            bin = atob(b64);
        } catch (err) {
            throw new KuaiStoreError('SERIALIZATION_ERROR', 'Invalid Base64 string.', err);
        }
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }
    if (typeof Buffer !== 'undefined') {
        const buf = Buffer.from(b64, 'base64');
        return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    throw new KuaiStoreError('SERIALIZATION_ERROR', 'Base64 decoder is unavailable in this environment.');
};

const readBlobAsArrayBuffer = async (blob) => {
    if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(blob);
    });
};

// Envelope encoding for native structured-clone drivers (IndexedDB / Memory)
// Converts File/Blob -> ArrayBuffer + metadata to avoid iOS WebKit IndexedDB Blob bugs.
const packNative = async (value, expiresAt) => {
    if (isFile(value)) {
        const ab = await readBlobAsArrayBuffer(value);
        return {
            __ks: 1,
            k: 'file',
            n: value.name,
            m: value.type || 'application/octet-stream',
            lm: value.lastModified,
            v: ab,
            e: expiresAt,
        };
    }
    if (isBlob(value)) {
        const ab = await readBlobAsArrayBuffer(value);
        return { __ks: 1, k: 'blob', m: value.type || 'application/octet-stream', v: ab, e: expiresAt };
    }
    return { __ks: 1, k: 'raw', v: value, e: expiresAt };
};

const unpackNative = (env) => {
    if (!env || env.__ks !== 1) return env;
    if (env.k === 'file') {
        const mime = env.m || 'application/octet-stream';
        if (typeof File !== 'undefined') {
            return new File([env.v], env.n || 'file', {
                type: mime,
                lastModified: typeof env.lm === 'number' ? env.lm : Date.now(),
            });
        }
        if (typeof Blob !== 'undefined') {
            return new Blob([env.v], { type: mime });
        }
        return env.v;
    }
    if (env.k === 'blob') {
        if (typeof Blob !== 'undefined') {
            return new Blob([env.v], { type: env.m || 'application/octet-stream' });
        }
        return env.v;
    }
    return env.v;
};

// Envelope encoding for string-only drivers (localStorage) and portable snapshots
const packPortable = async (value, expiresAt) => {
    if (isFile(value)) {
        const ab = await readBlobAsArrayBuffer(value);
        return {
            __ks: 1,
            k: 'file',
            n: value.name,
            m: value.type || 'application/octet-stream',
            lm: value.lastModified,
            v: bytesToBase64(new Uint8Array(ab)),
            e: expiresAt,
        };
    }
    if (isBlob(value)) {
        const ab = await readBlobAsArrayBuffer(value);
        return {
            __ks: 1,
            k: 'blob',
            m: value.type || 'application/octet-stream',
            v: bytesToBase64(new Uint8Array(ab)),
            e: expiresAt,
        };
    }
    if (isArrayBuffer(value)) {
        return { __ks: 1, k: 'ab', v: bytesToBase64(new Uint8Array(value)), e: expiresAt };
    }
    if (isUint8Array(value)) {
        return { __ks: 1, k: 'u8', v: bytesToBase64(value), e: expiresAt };
    }
    if (ArrayBuffer.isView(value)) {
        const view = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
        return { __ks: 1, k: 'u8', v: bytesToBase64(view), e: expiresAt };
    }
    if (isDate(value)) {
        return { __ks: 1, k: 'date', v: value.toISOString(), e: expiresAt };
    }
    return { __ks: 1, k: 'json', v: value, e: expiresAt };
};

const unpackPortable = (env) => {
    if (!env || env.__ks !== 1) return env;
    if (env.k === 'file') {
        const bytes = base64ToBytes(env.v);
        const mime = env.m || 'application/octet-stream';
        if (typeof File !== 'undefined') {
            return new File([bytes], env.n || 'file', {
                type: mime,
                lastModified: typeof env.lm === 'number' ? env.lm : Date.now(),
            });
        }
        if (typeof Blob !== 'undefined') {
            return new Blob([bytes], { type: mime });
        }
        return bytes.buffer;
    }
    if (env.k === 'blob') {
        const bytes = base64ToBytes(env.v);
        if (typeof Blob !== 'undefined') {
            return new Blob([bytes], { type: env.m || 'application/octet-stream' });
        }
        return bytes.buffer;
    }
    if (env.k === 'ab') {
        const bytes = base64ToBytes(env.v);
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }
    if (env.k === 'u8') return base64ToBytes(env.v);
    if (env.k === 'date') return new Date(env.v);
    return env.v;
};

// ==================== Driver 1: IndexedDB ====================
const dbCache = new Map();

const openDatabase = (dbName) => {
    if (typeof indexedDB === 'undefined' || indexedDB === null) {
        return Promise.reject(new KuaiStoreError('DRIVER_UNAVAILABLE', 'IndexedDB is unavailable.'));
    }
    if (dbCache.has(dbName)) return dbCache.get(dbName);

    const promise = new Promise((resolve, reject) => {
        let req;
        try {
            req = indexedDB.open(dbName, 1);
        } catch (err) {
            reject(new KuaiStoreError('DRIVER_UNAVAILABLE', 'Failed to open IndexedDB.', err));
            return;
        }

        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };

        req.onsuccess = () => {
            const db = req.result;
            db.onversionchange = () => {
                db.close();
                dbCache.delete(dbName);
            };
            db.onclose = () => {
                dbCache.delete(dbName);
            };
            resolve(db);
        };

        req.onerror = () => {
            reject(new KuaiStoreError('IDB_ERROR', 'IndexedDB open failed.', req.error));
        };

        req.onblocked = () => {
            reject(new KuaiStoreError('IDB_ERROR', 'IndexedDB open was blocked by another connection.'));
        };
    });

    dbCache.set(dbName, promise);
    promise.catch(() => {
        if (dbCache.get(dbName) === promise) dbCache.delete(dbName);
    });
    return promise;
};

const createIdbDriver = (namespace, dbName) => {
    // encodeURIComponent never produces ':' (58) or ';' (59), ensuring collision-free ASCII key ranges.
    const nsEncoded = encodeURIComponent(namespace);
    const prefix = `${nsEncoded}:`;
    const upperBound = `${nsEncoded};`;
    const toFullKey = (k) => `${prefix}${k}`;
    const toShortKey = (full) => full.slice(prefix.length);

    const runTx = async (mode, fn) => {
        const db = await openDatabase(dbName);
        return new Promise((resolve, reject) => {
            let tx;
            try {
                tx = db.transaction(STORE_NAME, mode);
            } catch (err) {
                reject(new KuaiStoreError('IDB_ERROR', 'Failed to start IndexedDB transaction.', err));
                return;
            }
            const objectStore = tx.objectStore(STORE_NAME);
            let result;
            let settled = false;

            const fail = (err) => {
                if (settled) return;
                settled = true;
                if (isQuotaError(err)) {
                    reject(new KuaiStoreError('QUOTA_EXCEEDED', 'Browser storage quota exceeded.', err));
                } else if (err instanceof KuaiStoreError) {
                    reject(err);
                } else {
                    reject(new KuaiStoreError('IDB_ERROR', err?.message || 'IndexedDB operation failed.', err));
                }
            };

            tx.oncomplete = () => {
                if (!settled) {
                    settled = true;
                    resolve(result);
                }
            };
            tx.onerror = () => fail(tx.error);
            tx.onabort = () => fail(tx.error || new Error('Transaction aborted.'));

            try {
                fn(objectStore, (val) => {
                    result = val;
                });
            } catch (err) {
                fail(err);
            }
        });
    };

    return {
        name: 'idb',
        async probe() {
            await runTx('readwrite', (os) => {
                os.delete(toFullKey('__ks_probe__'));
            });
        },
        async set(key, value, expiresAt) {
            const env = await packNative(value, expiresAt);
            await runTx('readwrite', (os) => {
                os.put(env, toFullKey(key));
            });
        },
        async getRaw(key) {
            return runTx('readonly', (os, setResult) => {
                const req = os.get(toFullKey(key));
                req.onsuccess = () => setResult(req.result);
            });
        },
        unpack: unpackNative,
        async del(key) {
            await runTx('readwrite', (os) => {
                os.delete(toFullKey(key));
            });
        },
        async clear() {
            const range = IDBKeyRange.bound(prefix, upperBound, false, true);
            await runTx('readwrite', (os) => {
                os.delete(range);
            });
        },
        async scan(includeValues = true) {
            const range = IDBKeyRange.bound(prefix, upperBound, false, true);
            const now = Date.now();
            const items = [];
            const expiredKeys = [];

            await runTx('readonly', (os, setResult) => {
                const req = os.openCursor(range);
                req.onsuccess = () => {
                    const cursor = req.result;
                    if (!cursor) {
                        setResult(items);
                        return;
                    }
                    const env = cursor.value;
                    const shortKey = toShortKey(String(cursor.key));
                    if (isExpired(env, now)) {
                        expiredKeys.push(cursor.key);
                    } else {
                        items.push(includeValues ? { key: shortKey, env } : { key: shortKey });
                    }
                    cursor.continue();
                };
            });

            if (expiredKeys.length > 0) {
                await runTx('readwrite', (os) => {
                    for (const fk of expiredKeys) os.delete(fk);
                }).catch(() => {});
            }

            return { items, pruned: expiredKeys.length };
        },
    };
};

// ==================== Driver 2: localStorage ====================
const createLocalDriver = (namespace) => {
    const prefix = `kuaistore:${encodeURIComponent(namespace)}:`;
    const toFullKey = (k) => `${prefix}${k}`;

    const getStorage = () => {
        if (typeof localStorage === 'undefined' || localStorage === null) {
            throw new KuaiStoreError('DRIVER_UNAVAILABLE', 'localStorage is unavailable.');
        }
        return localStorage;
    };

    return {
        name: 'local',
        async probe() {
            const storage = getStorage();
            const probeKey = `${prefix}__ks_probe__`;
            try {
                storage.setItem(probeKey, '1');
                storage.removeItem(probeKey);
            } catch (err) {
                throw new KuaiStoreError('DRIVER_UNAVAILABLE', 'localStorage is not writable.', err);
            }
        },
        async set(key, value, expiresAt) {
            const storage = getStorage();
            const env = await packPortable(value, expiresAt);
            let serialized;
            try {
                serialized = JSON.stringify(env);
            } catch (err) {
                throw new KuaiStoreError('SERIALIZATION_ERROR', 'Value cannot be serialized for localStorage.', err);
            }
            try {
                storage.setItem(toFullKey(key), serialized);
            } catch (err) {
                if (isQuotaError(err)) {
                    throw new KuaiStoreError('QUOTA_EXCEEDED', 'localStorage quota exceeded.', err);
                }
                throw new KuaiStoreError('DRIVER_UNAVAILABLE', 'Failed to write to localStorage.', err);
            }
        },
        async getRaw(key) {
            const storage = getStorage();
            const raw = storage.getItem(toFullKey(key));
            if (raw === null) return undefined;
            try {
                return JSON.parse(raw);
            } catch {
                return undefined;
            }
        },
        unpack: unpackPortable,
        async del(key) {
            getStorage().removeItem(toFullKey(key));
        },
        async clear() {
            const storage = getStorage();
            const toRemove = [];
            for (let i = 0; i < storage.length; i++) {
                const k = storage.key(i);
                if (k && k.startsWith(prefix)) toRemove.push(k);
            }
            for (const k of toRemove) storage.removeItem(k);
        },
        async scan(includeValues = true) {
            const storage = getStorage();
            const now = Date.now();
            const matching = [];
            for (let i = 0; i < storage.length; i++) {
                const k = storage.key(i);
                if (k && k.startsWith(prefix)) matching.push(k);
            }

            const items = [];
            let pruned = 0;
            for (const fullKey of matching) {
                const raw = storage.getItem(fullKey);
                if (raw === null) continue;
                let env;
                try {
                    env = JSON.parse(raw);
                } catch {
                    storage.removeItem(fullKey);
                    pruned++;
                    continue;
                }
                if (isExpired(env, now)) {
                    storage.removeItem(fullKey);
                    pruned++;
                } else {
                    const shortKey = fullKey.slice(prefix.length);
                    items.push(includeValues ? { key: shortKey, env } : { key: shortKey });
                }
            }
            return { items, pruned };
        },
    };
};

// ==================== Driver 3: Memory (SSR / Fallback) ====================
const memoryNamespaces = new Map();

const createMemoryDriver = (namespace, dbName) => {
    const bucketKey = `${dbName}\0${namespace}`;
    if (!memoryNamespaces.has(bucketKey)) {
        memoryNamespaces.set(bucketKey, new Map());
    }
    const map = memoryNamespaces.get(bucketKey);

    return {
        name: 'memory',
        async probe() {},
        async set(key, value, expiresAt) {
            const env = await packNative(value, expiresAt);
            map.set(key, cloneSafe(env));
        },
        async getRaw(key) {
            return map.get(key);
        },
        unpack(env) {
            return unpackNative(cloneSafe(env));
        },
        async del(key) {
            map.delete(key);
        },
        async clear() {
            map.clear();
        },
        async scan(includeValues = true) {
            const now = Date.now();
            const items = [];
            let pruned = 0;
            for (const [key, env] of map.entries()) {
                if (isExpired(env, now)) {
                    map.delete(key);
                    pruned++;
                } else {
                    items.push(includeValues ? { key, env } : { key });
                }
            }
            return { items, pruned };
        },
    };
};

// ==================== Store Factory ====================

/**
 * Create an isolated storage instance.
 * @param {object} [options]
 * @param {string} [options.name='default'] Namespace name
 * @param {'auto'|'idb'|'local'|'memory'} [options.driver='auto'] Preferred storage engine
 * @param {string} [options.dbName='kuaistore'] Underlying IndexedDB database name
 */
export function createStore(options = {}) {
    const name = typeof options.name === 'string' && options.name.trim() ? options.name.trim() : 'default';
    const driverPref = options.driver || 'auto';
    const dbName = typeof options.dbName === 'string' && options.dbName.trim() ? options.dbName.trim() : DEFAULT_DB;

    let resolvedDriverPromise = null;

    const getDriver = () => {
        if (resolvedDriverPromise) return resolvedDriverPromise;

        const promise = (async () => {
            if (driverPref === 'idb') {
                const d = createIdbDriver(name, dbName);
                await d.probe();
                return d;
            }
            if (driverPref === 'local') {
                const d = createLocalDriver(name);
                await d.probe();
                return d;
            }
            if (driverPref === 'memory') {
                return createMemoryDriver(name, dbName);
            }

            // 'auto': IndexedDB -> localStorage -> Memory
            try {
                const idb = createIdbDriver(name, dbName);
                await idb.probe();
                return idb;
            } catch {
                // Fallback to localStorage
            }
            try {
                const local = createLocalDriver(name);
                await local.probe();
                return local;
            } catch {
                // Fallback to Memory
            }
            return createMemoryDriver(name, dbName);
        })();

        resolvedDriverPromise = promise;
        promise.catch(() => {
            if (resolvedDriverPromise === promise) resolvedDriverPromise = null;
        });

        return promise;
    };

    return {
        /**
         * Store a value under a key, with optional TTL (milliseconds).
         * @param {string} key
         * @param {unknown} value
         * @param {{ ttl?: number }} [setOptions]
         */
        async set(key, value, setOptions = {}) {
            assertKey(key);
            let expiresAt = null;
            if (setOptions && setOptions.ttl !== undefined && setOptions.ttl !== null) {
                const ttl = Number(setOptions.ttl);
                if (!Number.isFinite(ttl)) {
                    throw new KuaiStoreError('INVALID_OPTION', 'TTL must be a finite number in milliseconds.');
                }
                const drv = await getDriver();
                if (ttl <= 0) {
                    await drv.del(key);
                    return;
                }
                expiresAt = Date.now() + ttl;
                await drv.set(key, value, expiresAt);
                return;
            }
            const drv = await getDriver();
            await drv.set(key, value, expiresAt);
        },

        /**
         * Retrieve a value by key. Returns `fallback` (default `null`) if missing or expired.
         * @template T
         * @param {string} key
         * @param {T | null} [fallback=null]
         * @returns {Promise<T | null>}
         */
        async get(key, fallback = null) {
            assertKey(key);
            const drv = await getDriver();
            const env = await drv.getRaw(key);
            if (env === undefined) return fallback;
            if (isExpired(env)) {
                await drv.del(key).catch(() => {});
                return fallback;
            }
            return drv.unpack(env);
        },

        /**
         * Check whether a key exists and has not expired.
         * @param {string} key
         * @returns {Promise<boolean>}
         */
        async has(key) {
            assertKey(key);
            const drv = await getDriver();
            const env = await drv.getRaw(key);
            if (env === undefined) return false;
            if (isExpired(env)) {
                await drv.del(key).catch(() => {});
                return false;
            }
            return true;
        },

        /**
         * Delete a single key.
         * @param {string} key
         */
        async del(key) {
            assertKey(key);
            const drv = await getDriver();
            await drv.del(key);
        },

        /**
         * List all non-expired keys in this namespace.
         * @returns {Promise<string[]>}
         */
        async keys() {
            const drv = await getDriver();
            const { items } = await drv.scan(false);
            return items.map((item) => item.key);
        },

        /**
         * Return all non-expired [key, value] pairs in this namespace.
         * @returns {Promise<Array<[string, unknown]>>}
         */
        async entries() {
            const drv = await getDriver();
            const { items } = await drv.scan(true);
            return items.map(({ key, env }) => [key, drv.unpack(env)]);
        },

        /**
         * Return the number of non-expired keys in this namespace.
         * @returns {Promise<number>}
         */
        async size() {
            const list = await this.keys();
            return list.length;
        },

        /**
         * Remove all expired entries in this namespace and return the count removed.
         * @returns {Promise<number>}
         */
        async prune() {
            const drv = await getDriver();
            const { pruned } = await drv.scan(false);
            return pruned;
        },

        /**
         * Clear all keys belonging to this namespace without affecting other namespaces.
         */
        async clear() {
            const drv = await getDriver();
            await drv.clear();
        },

        /**
         * Export all non-expired entries into a JSON-serializable snapshot object.
         */
        async exportAll() {
            const drv = await getDriver();
            const { items } = await drv.scan(true);
            const entries = [];

            for (const { key, env } of items) {
                const value = drv.unpack(env);
                const packed = await packPortable(value, env.e ?? null);
                entries.push({
                    key,
                    kind: packed.k,
                    ...(packed.m ? { mime: packed.m } : {}),
                    ...(packed.n ? { name: packed.n } : {}),
                    ...(typeof packed.lm === 'number' ? { lastModified: packed.lm } : {}),
                    value: packed.v,
                    expiresAt: packed.e,
                });
            }

            return {
                format: SNAPSHOT_FORMAT,
                version: SNAPSHOT_VERSION,
                name,
                exportedAt: Date.now(),
                entries,
            };
        },

        /**
         * Restore entries from a snapshot produced by `exportAll()`.
         * Validates and decodes all entries before clearing existing data.
         * @param {object} snapshot
         * @param {{ overwrite?: boolean, clear?: boolean }} [importOptions]
         * @returns {Promise<{ imported: number, skipped: number }>}
         */
        async importAll(snapshot, importOptions = {}) {
            if (
                !snapshot ||
                snapshot.format !== SNAPSHOT_FORMAT ||
                !Array.isArray(snapshot.entries)
            ) {
                throw new KuaiStoreError('IMPORT_ERROR', 'Invalid kuaistore snapshot payload.');
            }
            if (snapshot.version !== undefined && snapshot.version !== SNAPSHOT_VERSION) {
                throw new KuaiStoreError('IMPORT_ERROR', `Unsupported snapshot version: ${snapshot.version}.`);
            }

            const { overwrite = true, clear = false } = importOptions;
            const now = Date.now();
            const staged = [];
            let skipped = 0;

            // Phase 1: Validate & decode all entries before mutating storage
            for (const item of snapshot.entries) {
                if (!item || typeof item.key !== 'string' || item.key.length === 0) {
                    skipped++;
                    continue;
                }
                const expiresAt = typeof item.expiresAt === 'number' ? item.expiresAt : null;
                if (expiresAt !== null && expiresAt <= now) {
                    skipped++;
                    continue;
                }

                let value;
                try {
                    value = unpackPortable({
                        __ks: 1,
                        k: item.kind || 'json',
                        m: item.mime,
                        n: item.name,
                        lm: item.lastModified,
                        v: item.value,
                        e: expiresAt,
                    });
                } catch (err) {
                    throw new KuaiStoreError('IMPORT_ERROR', `Failed to decode snapshot entry "${item.key}".`, err);
                }

                staged.push({ key: item.key, value, expiresAt });
            }

            // Phase 2: Commit to storage
            const drv = await getDriver();
            if (clear) await drv.clear();

            let imported = 0;
            for (const entry of staged) {
                if (!overwrite) {
                    const existing = await drv.getRaw(entry.key);
                    if (existing !== undefined && !isExpired(existing, now)) {
                        skipped++;
                        continue;
                    }
                }
                await drv.set(entry.key, entry.value, entry.expiresAt);
                imported++;
            }

            return { imported, skipped };
        },

        /**
         * Inspect active driver and current key count.
         * @returns {Promise<{ name: string, driver: 'idb'|'local'|'memory', count: number }>}
         */
        async info() {
            const drv = await getDriver();
            const { items } = await drv.scan(false);
            return {
                name,
                driver: drv.name,
                count: items.length,
            };
        },
    };
}

/**
 * Request persistent browser storage to reduce risk of automatic eviction.
 * @returns {Promise<boolean>}
 */
export async function persist() {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
        try {
            return await navigator.storage.persist();
        } catch {
            return false;
        }
    }
    return false;
}

/**
 * Query browser storage quota and usage estimate (in bytes).
 * @returns {Promise<{ usage: number, quota: number } | null>}
 */
export async function estimate() {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
        try {
            const res = await navigator.storage.estimate();
            return { usage: res.usage ?? 0, quota: res.quota ?? 0 };
        } catch {
            return null;
        }
    }
    return null;
}

/** Default ready-to-use store instance (`name: 'default'`, `driver: 'auto'`). */
export const store = createStore();
export default store;