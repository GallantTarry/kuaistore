# 💾 kuaistore

[English](./README.md) | 简体中文

> **零依赖通用键值 & 二进制存储库**——IndexedDB 优先，自动降级至 `localStorage` 与 `Memory`，内置 TTL 过期清理、命名空间隔离与一键快照迁移。

[![npm version](https://img.shields.io/npm/v/kuaistore.svg)](https://www.npmjs.com/package/kuaistore)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)

---

## ✨ 特性

* **二进制优先设计**：在 IndexedDB 中利用原生结构化克隆直接存储 `Uint8Array`、`ArrayBuffer`、`Blob`、`File`、`Date` 和 JSON，无 Base64 体积膨胀，适合游戏即时存档、离线媒体缓存等大容量场景。
* **兼容 iOS WebKit**：写入 `Blob` / `File` 时底层自动转换为 `ArrayBuffer` + MIME 落盘、读取时还原，规避 Safari 与 iOS Chrome 中 IndexedDB 存 `Blob` 偶发失效的问题。
* **三层驱动自动降级**：按 `IndexedDB` → `localStorage` → `Memory` 自动探测，在 Node.js / Next.js / Nuxt 服务端渲染或严格无痕沙箱中安全运行不报错。
* **无冲突命名空间隔离**：通过 `createStore({ name })` 在同一域名下隔离多个应用或模块的数据，调用 `clear()` 互不影响，且不触发 IndexedDB 跨标签页版本升级阻塞。
* **内置 TTL 与快照迁移**：支持毫秒级过期时间（`ttl`）、读取时惰性淘汰与 `prune()` 主动清扫；通过 `exportAll()` / `importAll()` 一键导出 JSON 备份，轻松跨设备恢复。
* **完整 TypeScript 支持**：内置 `kuaistore.d.ts` 泛型类型声明，开箱即享智能提示。

---

## 🚀 快速上手

### 通过 npm 安装

```bash
npm install kuaistore
```

### 浏览器 CDN 引入（ESM，零构建）

```html
<script type="module">
  import store, { createStore } from '[https://cdn.jsdelivr.net/npm/kuaistore@1/kuaistore.min.js](https://cdn.jsdelivr.net/npm/kuaistore@1/kuaistore.min.js)';

  await store.set('theme', 'dark');
  console.log(await store.get('theme'));
</script>
```

---

## 📖 使用示例

### 1. 基础读写与过期时间（TTL）

```ts
import store from 'kuaistore';

// 写入普通对象或基础类型
await store.set('profile', { name: 'TuKuai', role: 'developer' });

// 写入带 1 小时过期时间的数据（毫秒）
await store.set('session', 'token-xyz', { ttl: 3600_000 });

// 带泛型推导读取，支持缺失时的默认值
const profile = await store.get<{ name: string }>('profile');
const theme = await store.get('theme', 'dark');
```

### 2. 独立命名空间与二进制存档

```ts
import { createStore, persist } from 'kuaistore';

const saves = createStore({
  name: 'gba-saves', // 独立命名空间
  driver: 'auto',    // 'auto' | 'idb' | 'local' | 'memory'
});

// 原生直存二进制字节（在 IndexedDB 中无额外膨胀）
const snapshotBytes = new Uint8Array([0x53, 0x41, 0x56, 0x01]);
await saves.set('pokemon-emerald:slot1', snapshotBytes);

const loaded = await saves.get<Uint8Array>('pokemon-emerald:slot1');

// 向浏览器申请持久化存储权限，降低长期未访问被清理的风险
await persist();
```

### 3. 快照备份与跨设备恢复

```ts
// 导出当前命名空间全部未过期数据（自动编码二进制与剩余 TTL）
const snapshot = await saves.exportAll();
const jsonBackup = JSON.stringify(snapshot);

// 在新设备或清理缓存后一键恢复
const { imported, skipped } = await saves.importAll(JSON.parse(jsonBackup), {
  overwrite: true,
  clear: false,
});
```

---

## 📚 API 速查表

### `createStore(options?)`

| 参数 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `name` | `string` | `'default'` | 命名空间名称，用于隔离不同模块数据 |
| `driver` | `'auto' \| 'idb' \| 'local' \| 'memory'` | `'auto'` | 指定存储驱动或自动降级 |
| `dbName` | `string` | `'kuaistore'` | 底层 IndexedDB 数据库名称 |

### 实例方法

| 方法 | 返回值 | 说明 |
| :--- | :--- | :--- |
| `set(key, value, { ttl? })` | `Promise<void>` | 写入键值，可选毫秒级 `ttl` |
| `get<T>(key, fallback?)` | `Promise<T \| null>` | 读取键值，遇过期条目自动删除并返回兜底值 |
| `has(key)` | `Promise<boolean>` | 判断键是否存在且未过期 |
| `del(key)` | `Promise<void>` | 删除单个键 |
| `keys()` | `Promise<string[]>` | 获取当前命名空间下所有未过期键名 |
| `entries()` | `Promise<[string, unknown][]>` | 获取所有未过期 `[key, value]` 列表 |
| `size()` | `Promise<number>` | 当前命名空间有效键总数 |
| `prune()` | `Promise<number>` | 主动清扫已过期条目并返回清理条数 |
| `clear()` | `Promise<void>` | 仅清空当前命名空间数据 |
| `exportAll()` | `Promise<KuaiStoreSnapshot>` | 导出可序列化的 JSON 快照对象 |
| `importAll(snapshot, opts?)` | `Promise<{ imported, skipped }>` | 从快照恢复数据 |
| `info()` | `Promise<{ name, driver, count }>` | 查看当前生效的驱动与键数量 |

### 辅助函数与异常

* `persist(): Promise<boolean>` — 安全封装 `navigator.storage.persist()`。
* `estimate(): Promise<{ usage, quota } | null>` — 安全封装 `navigator.storage.estimate()`。
* `KuaiStoreError` — 结构化错误类，通过 `.code` 精准识别 `QUOTA_EXCEEDED`、`DRIVER_UNAVAILABLE`、`INVALID_KEY`、`SERIALIZATION_ERROR`、`IDB_ERROR`、`IMPORT_ERROR`。

---

## 🛠️ 构建压缩

```bash
npm run build
```

---

## 📄 License

[MIT](./LICENSE) © TuKuai