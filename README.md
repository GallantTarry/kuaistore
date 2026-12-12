# 💾 kuaistore

English | [简体中文](./README.zh-CN.md)

> **A drop-in browser & universal storage library that feels as simple as `localStorage`, yet handles multi-MB binary files, auto-expiration (TTL), and cross-device backups like a real database.**

[![npm version](https://img.shields.io/npm/v/kuaistore.svg)](https://www.npmjs.com/package/kuaistore)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)

---

## 🎯 What Is It For? (Real-World Use Cases)

`localStorage` is great until you hit its 5 MB ceiling, need to save binary files, want cached data to expire automatically, or run code in SSR / private browsing. **`kuaistore`** solves those everyday pain points in one zero-dependency package:

* **🎮 Web Emulators & HTML5 Game Save States**: Save multi-MB `Uint8Array` / `ArrayBuffer` memory snapshots directly in IndexedDB (no Base64 size bloat), isolate saves per game with namespaces, and let players export/import `.json` backups across devices.
* **⚡ API Response & AI Output Caching (TTL)**: Cache expensive `fetch` responses or LLM results locally with millisecond expiration (`{ ttl: 300_000 }`) so stale data cleans itself up automatically.
* **📝 Offline Drafts, Canvas & File Staging**: Persist rich editor drafts, drawing board layers, or user-uploaded `File` / `Blob` assets (preserving original filename & metadata) locally so refreshing the page never loses work—including iOS Safari / iOS Chrome.
* **🎨 Multi-Tool Personal Portals & Settings**: Running multiple web apps or widgets under the same domain? Give each tool its own namespace (`createStore({ name: 'audio-player' })`) so `clear()` never wipes another tool's data.
* **🌐 SSR & Sandboxed Iframe Apps**: Works safely inside Next.js, Nuxt, VitePress, or strict incognito iframes without throwing `ReferenceError: localStorage is not defined`.

### Why Not Just `localStorage` or Raw `IndexedDB`?

| Capability | Raw `localStorage` | Raw `IndexedDB` | `kuaistore` |
| :--- | :--- | :--- | :--- |
| API simplicity | Sync, simple | Verbose events & transactions | `await store.set/get` |
| Capacity limit | ~5 MB (strings only) | Hundreds of MB+ | Uses IndexedDB by default |
| Binary (`Uint8Array` / `File` / `Blob`) | Manual Base64 (+33% size) | Native (quirky `Blob` on iOS) | Native + iOS WebKit safe |
| Expiration (`ttl`) | Manual | Manual | Built-in (`ttl` + `prune()`) |
| Cross-device backup | Manual | Hard | `exportAll()` / `importAll()` |
| SSR / Private Mode | Throws errors | Blocked in some contexts | Auto-fallback (`idb` → `local` → `memory`) |

---

## 🚀 Quick Start

### Install via npm

```bash
npm install kuaistore
```

### Browser CDN (ESM, Zero Build)

```html
<script type="module">
  import store from 'https://cdn.jsdelivr.net/npm/kuaistore@1/kuaistore.min.js';

  await store.set('theme', 'dark');
  console.log(await store.get('theme'));
</script>
```

---

## 📖 Usage Examples

### 1. Caching API Data with Auto-Expiration (TTL)

```ts
import store from 'kuaistore';

// Cache API response for 10 minutes
await store.set('weather:nanjing', { temp: 18, sky: 'clear' }, { ttl: 600_000 });

// Returns `null` (and deletes the entry) once expired
const cached = await store.get<{ temp: number; sky: string }>('weather:nanjing');

// Provide a default fallback when missing or expired
const theme = await store.get('theme', 'dark');
```

### 2. Web Game / Emulator Binary Save States

```ts
import { createStore, persist } from 'kuaistore';

const saves = createStore({
  name: 'gba-saves', // Isolated namespace
  driver: 'auto',    // 'auto' | 'idb' | 'local' | 'memory'
});

// Store raw binary bytes natively (no Base64 inflation in IndexedDB)
const snapshotBytes = new Uint8Array([0x53, 0x41, 0x56, 0x01]);
await saves.set('pokemon-emerald:slot1', snapshotBytes);

const loaded = await saves.get<Uint8Array>('pokemon-emerald:slot1');

// Ask browser for persistent storage to reduce risk of automatic eviction
await persist();
```

### 3. One-Click Backup & Cross-Device Migration

```ts
// Export everything (JSON, Uint8Array, ArrayBuffer, File, Blob, Date, and remaining TTL)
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
| `entries<T>()` | `Promise<[string, T][]>` | Return all non-expired `[key, value]` pairs |
| `size()` | `Promise<number>` | Count of non-expired keys |
| `prune()` | `Promise<number>` | Sweep expired keys and return removed count |
| `clear()` | `Promise<void>` | Clear only this namespace |
| `exportAll()` | `Promise<KuaiStoreSnapshot>` | Export portable JSON snapshot |
| `importAll(snapshot, opts?)` | `Promise<{ imported, skipped }>` | Validate and restore from snapshot |
| `info()` | `Promise<{ name, driver, count }>` | Inspect active driver and key count |

### Helpers & Errors

* `persist(): Promise<boolean>` — Safely invokes `navigator.storage.persist()`.
* `estimate(): Promise<{ usage, quota } | null>` — Safely invokes `navigator.storage.estimate()`.
* `KuaiStoreError` — Structured error with `.code` (`QUOTA_EXCEEDED`, `DRIVER_UNAVAILABLE`, `INVALID_KEY`, `INVALID_OPTION`, `SERIALIZATION_ERROR`, `IDB_ERROR`, `IMPORT_ERROR`).

---

## 🛠️ Build

```bash
npm run build
```

---

## 📄 License

[MIT](./LICENSE) © TuKuai