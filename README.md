# 💾 kuaistore

English | [简体中文](./README.zh-CN.md)

> **Zero-dependency universal KV & binary storage** — IndexedDB first, automatic fallback to `localStorage` and `Memory`, with TTL expiration, namespace isolation, and portable snapshots.

[![npm version](https://img.shields.io/npm/v/kuaistore.svg)](https://www.npmjs.com/package/kuaistore)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)

---

## ✨ Highlights

* **Binary-First Design**: Store `Uint8Array`, `ArrayBuffer`, `Blob`, `File`, `Date`, and JSON natively via IndexedDB structured clone with zero Base64 bloat.
* **iOS WebKit Safe**: Automatically converts `Blob` payloads to `ArrayBuffer` + MIME before storing in IndexedDB and restores them on read, sidestepping Safari / iOS Chrome WebKit `Blob` quirks.
* **Automatic Driver Fallback**: Seamlessly resolves `IndexedDB` → `localStorage` → `Memory` (SSR-safe in Node.js, Next.js, Nuxt, and sandboxed iframes).
* **Namespace Isolation**: Isolate multiple modules or apps on the same domain via `createStore({ name })` using collision-free IndexedDB key ranges—no schema upgrade locks.
* **Built-in TTL & Snapshots**: Per-key millisecond `ttl` expiration, lazy eviction, `prune()`, plus `exportAll()` / `importAll()` for full backup and cross-device migration.
* **TypeScript Ready**: Ships with full generic definitions in `kuaistore.d.ts`.

---

## 🚀 Quick Start

### Install via npm

```bash
npm install kuaistore
```

### Browser CDN (ESM, Zero Build)

```html
<script type="module">
  import store, { createStore } from '[https://cdn.jsdelivr.net/npm/kuaistore@1/kuaistore.min.js](https://cdn.jsdelivr.net/npm/kuaistore@1/kuaistore.min.js)';

  await store.set('theme', 'dark');
  console.log(await store.get('theme'));
</script>
```

---

## 📖 Usage

### 1. Basic Key-Value & TTL

```ts
import store from 'kuaistore';

// Store plain JSON or primitives
await store.set('profile', { name: 'TuKuai', role: 'developer' });

// Store with 1-hour expiration (milliseconds)
await store.set('session', 'token-xyz', { ttl: 3600_000 });

// Read with TypeScript generics & optional fallback
const profile = await store.get<{ name: string }>('profile');
const theme = await store.get('theme', 'dark');
```

### 2. Isolated Namespaces & Binary Save States

```ts
import { createStore, persist } from 'kuaistore';

const saves = createStore({
  name: 'gba-saves', // Isolated namespace
  driver: 'auto',    // 'auto' | 'idb' | 'local' | 'memory'
});

// Store raw binary buffers natively (no Base64 inflation in IndexedDB)
const snapshotBytes = new Uint8Array([0x53, 0x41, 0x56, 0x01]);
await saves.set('pokemon-emerald:slot1', snapshotBytes);

const loaded = await saves.get<Uint8Array>('pokemon-emerald:slot1');

// Ask browser for persistent storage to prevent automatic cache eviction
await persist();
```

### 3. Portable Snapshot Backup & Restore

```ts
// Export everything (JSON, Uint8Array, ArrayBuffer, Blob, Date, and remaining TTL)
const snapshot = await saves.exportAll();
const jsonBackup = JSON.stringify(snapshot);

// Restore on another browser or device
const { imported, skipped } = await saves.importAll(JSON.parse(jsonBackup), {
  overwrite: true,
  clear: false,
});
```

---

## 📚 API Reference

### `createStore(options?)`

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `name` | `string` | `'default'` | Namespace used to isolate keys |
| `driver` | `'auto' \| 'idb' \| 'local' \| 'memory'` | `'auto'` | Preferred storage backend |
| `dbName` | `string` | `'kuaistore'` | Underlying IndexedDB database name |

### Store Instance Methods

| Method | Returns | Description |
| :--- | :--- | :--- |
| `set(key, value, { ttl? })` | `Promise<void>` | Store a value with optional TTL (ms) |
| `get<T>(key, fallback?)` | `Promise<T \| null>` | Read value; lazily deletes expired entries |
| `has(key)` | `Promise<boolean>` | Check if a non-expired key exists |
| `del(key)` | `Promise<void>` | Remove a single key |
| `keys()` | `Promise<string[]>` | List all non-expired keys in this namespace |
| `entries()` | `Promise<[string, unknown][]>` | Return all non-expired `[key, value]` pairs |
| `size()` | `Promise<number>` | Count of non-expired keys |
| `prune()` | `Promise<number>` | Sweep expired keys and return removed count |
| `clear()` | `Promise<void>` | Clear only this namespace |
| `exportAll()` | `Promise<KuaiStoreSnapshot>` | Export portable JSON snapshot |
| `importAll(snapshot, opts?)` | `Promise<{ imported, skipped }>` | Restore from snapshot |
| `info()` | `Promise<{ name, driver, count }>` | Inspect active driver and key count |

### Helpers & Errors

* `persist(): Promise<boolean>` — Safely invokes `navigator.storage.persist()`.
* `estimate(): Promise<{ usage, quota } | null>` — Safely invokes `navigator.storage.estimate()`.
* `KuaiStoreError` — Structured error with `.code` (`QUOTA_EXCEEDED`, `DRIVER_UNAVAILABLE`, `INVALID_KEY`, `SERIALIZATION_ERROR`, `IDB_ERROR`, `IMPORT_ERROR`).

---

## 🛠️ Build

```bash
npm run build
```

---

## 📄 License

[MIT](./LICENSE) © TuKuai