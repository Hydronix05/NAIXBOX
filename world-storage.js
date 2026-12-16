import { BLOCK } from "./blocks.js";

const DB_NAME = "naixbox-worlds-v1";
const DB_VERSION = 1;
const STORE = "worlds";

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB is not available in this browser."));
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open world storage."));
  });
}

async function withStore(mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    let result;
    try { result = action(store); } catch (error) { db.close(); reject(error); return; }
    tx.oncomplete = () => { db.close(); resolve(result && result.result !== undefined ? result.result : result); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error("World storage transaction failed.")); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error("World storage transaction was cancelled.")); };
  });
}

export const WorldStorage = {
  async list() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).getAll();
      request.onsuccess = () => resolve((request.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      request.onerror = () => reject(request.error || new Error("Could not list saved worlds."));
      tx.oncomplete = () => db.close();
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  },
  async get(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Could not read this world."));
      tx.oncomplete = () => db.close();
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  },
  async put(world) { return withStore("readwrite", store => store.put(world)); },
  async delete(id) { return withStore("readwrite", store => store.delete(id)); }
};

export function makeWorldId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  return "world-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

export function encodeNPack(world) {
  // Return a detached, portable text snapshot. The text can be copied or saved as .npack.
  const snapshot = JSON.parse(JSON.stringify(world));
  return JSON.stringify({
    format: "NAIXPACK",
    formatVersion: 1,
    exportedAt: Date.now(),
    world: snapshot
  });
}

export function downloadNPack(world) {
  const blob = new Blob([encodeNPack(world)], { type: "application/x-naixpack" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = (world.name || "naixbox-world").replace(/[^a-z0-9-_]+/gi, "-").slice(0, 48) + ".npack";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function readWorldBackup(file) {
  if (!file) throw new Error("Choose a backup file first.");
  if (file.size > 64 * 1024 * 1024) throw new Error("This backup is larger than the 64 MB safety limit.");
  return readWorldBackupText(await file.text());
}

export function readWorldBackupText(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("Paste a world share code first.");
  if (text.length > 64 * 1024 * 1024) throw new Error("This share code is larger than the 64 MB safety limit.");
  const payload = JSON.parse(text);
  if (!payload || !["NAIXBOX_WORLD", "NAIXPACK"].includes(payload.format) || payload.formatVersion !== 1 || !payload.world) {
    throw new Error("This is not a supported NAIXBOX world package.");
  }
  const w = payload.world;
  if (typeof w.id !== "string" || !w.id || !Number.isFinite(Number(w.seed)) || !Array.isArray(w.blocks)) {
    throw new Error("The backup is missing required world information.");
  }
  if (w.blocks.length > 1500000) throw new Error("This backup contains too many block changes.");
  w.blocks = w.blocks.filter(row => Array.isArray(row) && row.length === 4 && row.every(Number.isFinite))
    .filter(row => Math.abs(row[0]) <= 1000000 && row[1] >= -100 && row[1] <= 64 && Math.abs(row[2]) <= 1000000 && row[3] >= 0 && row[3] <= BLOCK.WATER);
  w.saplings = Array.isArray(w.saplings) ? w.saplings.slice(0, 10000).filter(s => s && [s.x,s.y,s.z,s.plantedAt].every(Number.isFinite) && Math.abs(s.x) <= 1000000 && s.y >= -100 && s.y <= 64 && Math.abs(s.z) <= 1000000 && (s.id === 10 || s.id === 11) && s.plantedAt >= 0 && s.plantedAt <= Date.now()) : [];
  w.name = String(w.name || "Imported World").slice(0, 40);
  w.mode = w.mode === "creative" ? "creative" : "survival";
  w.version = Math.max(1, Number(w.version) || 1);
  if (w.inventory && typeof w.inventory === "object") {
    w.inventory.slots = Array.isArray(w.inventory.slots) ? w.inventory.slots.slice(0, 46).map(id => Number.isInteger(id) && ((id >= 1 && id <= BLOCK.WATER) || (id >= 100 && id <= 108) || (id >= 111 && id <= 115)) ? id : null) : null;
    w.inventory.counts = Array.isArray(w.inventory.counts) ? w.inventory.counts.slice(0, 46).map(count => count === -1 ? -1 : Math.max(0, Math.min(64, Number(count) || 0))) : [];
    w.inventory.durability = Array.isArray(w.inventory.durability) ? w.inventory.durability.slice(0,46).map(v => Math.max(0,Math.min(131,Number(v)||0))) : [];
    w.inventory.selected = Math.max(0, Math.min(9, Number(w.inventory.selected) | 0));
    if (!w.inventory.slots) w.inventory = null;
  }
  if (w.player && typeof w.player === "object") {
    const p = w.player;
    if (![p.x, p.y, p.z].every(Number.isFinite) || Math.abs(p.x) > 1000000 || Math.abs(p.z) > 1000000 || p.y < -120 || p.y > 1000) w.player = null;
    else { p.yaw = Number.isFinite(p.yaw) ? p.yaw : 0; p.pitch = Number.isFinite(p.pitch) ? p.pitch : 0; p.flying = !!p.flying; p.hunger = Number.isFinite(p.hunger) ? Math.max(0, Math.min(100, p.hunger)) : 100; }
  }
  w.drops = Array.isArray(w.drops) ? w.drops.slice(0, 1000).filter(d => d && Number.isInteger(d.blockId) && ((d.blockId >= 1 && d.blockId <= BLOCK.WATER) || (d.blockId >= 100 && d.blockId <= 108) || (d.blockId >= 111 && d.blockId <= 115)) && [d.x,d.y,d.z,d.remainingMs].every(Number.isFinite) && Math.abs(d.x) <= 1000000 && Math.abs(d.z) <= 1000000 && d.y >= -100 && d.y <= 64 && d.remainingMs > 0 && d.remainingMs <= 300000) : [];
  if (typeof w.thumbnail !== "string" || !w.thumbnail.startsWith("data:image/jpeg;base64,") || w.thumbnail.length > 100000) w.thumbnail = null;
  return w;
}
