# 💾 kuaistore

[English](./README.md) | 简体中文

> **像 `localStorage` 一样简单、却像本地数据库一样能打的零依赖前端存储库**——原生直存大体积二进制、内置过期时间（TTL）、多应用命名空间隔离、一键导出跨设备备份。

[![npm version](https://img.shields.io/npm/v/kuaistore.svg)](https://www.npmjs.com/package/kuaistore)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)

---

## 🎯 它能用来做什么？（典型应用场景）

浏览器自带的 `localStorage` 只有约 5MB 且只能存字符串，而原生 `IndexedDB` 写起来又过于繁琐。**`kuaistore`** 就是为了解决这些真实开发痛点而生的：

* **🎮 网页模拟器与 H5 游戏即时存档**：把几 MB 到几十 MB 的游戏内存快照（`Uint8Array` / `ArrayBuffer`）直接无损存进 IndexedDB，不走 Base64 不膨胀，还能一键导出 `.json` 备份换电脑/换手机继续玩。
* **⚡ 接口响应与 AI 返回结果缓存（TTL）**：搭配 `fetch` 使用，把昂贵或慢速的接口数据本地缓存几分钟（`{ ttl: 300_000 }`），到期自动失效清理，少发重复请求。
* **📝 离线草稿、网页画板与文件暂存**：本地保存长文编辑器草稿、画板图层或用户选中的本地 `File` / `Blob` 文件（自动保留原文件名与元信息），刷新网页数据不丢，并针对 iOS Safari / iOS Chrome 的 WebKit 存储坑做了自动兼容。
* **🎨 同域名多工具箱数据隔离**：如果你的个人网站下挂着播放器、模拟器、备忘录等多个小应用，用 `createStore({ name: 'music-app' })` 分开命名空间，各自 `clear()` 互不误删。
* **🌐 SSR 与无痕模式防崩溃**：在 Next.js / Nuxt / VitePress 服务端渲染，或浏览器禁用本地存储的沙箱 iframe 中，自动降级至内存模式，绝不因为找不到 `localStorage` 而白屏报错。

### 对比原生方案，省掉了什么麻烦？

| 能力维度 | 原生 `localStorage` | 原生 `IndexedDB` | `kuaistore` |
| :--- | :--- | :--- | :--- |
| 上手成本 | 同步、写法简单 | 回调与事务极其繁琐 | 一行 `await store.set/get` |
| 存储容量 | 约 5MB（仅字符串） | 通常数百 MB 起步 | 默认优先走 IndexedDB |
| 二进制 / 文件存储 | 需手动转 Base64（体积 +33%） | 支持（但 iOS 存 `Blob` 有坑） | 原生直存（保留 `File` 文件名）+ iOS 自动兼容 |
| 自动过期（TTL） | 不支持 | 不支持 | 内置 `ttl` + `prune()` |
| 备份与换设备迁移 | 需手写遍历导出 | 极其麻烦 | 一行 `exportAll()` / `importAll()` |
| SSR / 无痕沙箱 | 直接抛异常 | 部分环境被禁用 | 自动降级（`idb` → `local` → `memory`） |

---

## 🚀 快速上手

### 通过 npm 安装

```bash
npm install kuaistore
```

### 浏览器 CDN 引入（ESM，零构建）

```html
<script type="module">
  import store from 'https://cdn.jsdelivr.net/npm/kuaistore@1/kuaistore.min.js';

  await store.set('theme', 'dark');
  console.log(await store.get('theme'));
</script>
```

---

## 📖 使用示例

### 1. 给接口数据或临时配置加过期时间（TTL）

```ts
import store from 'kuaistore';

// 本地缓存接口数据 10 分钟（单位：毫秒）
await store.set('weather:nanjing', { temp: 18, sky: 'clear' }, { ttl: 600_000 });

// 过期后读取会自动删除并返回 null
const cached = await store.get<{ temp: number; sky: string }>('weather:nanjing');

// 读取不到或已过期时，直接返回第二个参数作为默认值
const theme = await store.get('theme', 'dark');
```

### 2. 网页游戏 / 模拟器二进制即时存档

```ts
import { createStore, persist } from 'kuaistore';

const saves = createStore({
  name: 'gba-saves', // 独立命名空间，与其它模块隔离
  driver: 'auto',    // 'auto' | 'idb' | 'local' | 'memory'
});

// 原生直存二进制字节（在 IndexedDB 中零 Base64 膨胀）
const snapshotBytes = new Uint8Array([0x53, 0x41, 0x56, 0x01]);
await saves.set('pokemon-emerald:slot1', snapshotBytes);

const loaded = await saves.get<Uint8Array>('pokemon-emerald:slot1');

// 向浏览器申请持久化权限，降低长时间不访问被自动清理的概率
await persist();
```

### 3. 一键备份与跨设备恢复

```ts
// 导出当前命名空间全部有效数据（自动编码二进制、File/Blob 与剩余有效期）
const snapshot = await saves.exportAll();
const jsonBackup = JSON.stringify(snapshot);

// 在新设备或清理浏览器缓存后一键还原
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
| `entries<T>()` | `Promise<[string, T][]>` | 获取所有未过期 `[key, value]` 列表 |
| `size()` | `Promise<number>` | 当前命名空间有效键总数 |
| `prune()` | `Promise<number>` | 主动清扫已过期条目并返回清理条数 |
| `clear()` | `Promise<void>` | 仅清空当前命名空间数据 |
| `exportAll()` | `Promise<KuaiStoreSnapshot>` | 导出可序列化的 JSON 快照对象 |
| `importAll(snapshot, opts?)` | `Promise<{ imported, skipped }>` | 校验并从快照恢复数据 |
| `info()` | `Promise<{ name, driver, count }>` | 查看当前生效的驱动与键数量 |

### 辅助函数与异常

* `persist(): Promise<boolean>` — 安全封装 `navigator.storage.persist()`。
* `estimate(): Promise<{ usage, quota } | null>` — 安全封装 `navigator.storage.estimate()`。
* `KuaiStoreError` — 结构化错误类，通过 `.code` 精准识别 `QUOTA_EXCEEDED`、`DRIVER_UNAVAILABLE`、`INVALID_KEY`、`INVALID_OPTION`、`SERIALIZATION_ERROR`、`IDB_ERROR`、`IMPORT_ERROR`。

---

## 🛠️ 构建压缩

```bash
npm run build
```

---

## 📄 License

[MIT](./LICENSE) © TuKuai