
import { settings, keybinds, mouseBinds, prefs, saveSettings, hasBinding } from "./settings.js";
import * as THREE from "./three.module.js";
import { BLOCK, BLOCK_DEFINITIONS, getBlockDef, getBlockShapeBoxes, blockOccludesFace } from "./blocks.js";

const ITEM = Object.freeze({ STICK: 100, WOOD_PICKAXE: 101, WOOD_AXE: 102, WOOD_SWORD: 103, WOOD_SHOVEL: 104, WOOD_HOE: 105, APPLE: 106, OAK_SAPLING: 107, GIANT_OAK_SAPLING: 108, STONE_PICKAXE: 111, STONE_AXE: 112, STONE_SWORD: 113, STONE_SHOVEL: 114, STONE_HOE: 115 });
const ITEM_DEFS = Object.freeze({
  [ITEM.STICK]: { name: "Stick", type: "material", maxStack: 64, color: 0x8a5b32 },
  [ITEM.APPLE]: { name: "Apple", type: "material", maxStack: 64, color: 0xc83b32 },
  [ITEM.OAK_SAPLING]: { name: "Oak Sapling", type: "material", maxStack: 64, color: 0x5f9b3c },
  [ITEM.GIANT_OAK_SAPLING]: { name: "Giant Oak Sapling", type: "material", maxStack: 64, color: 0x2f7135 },
  [ITEM.WOOD_PICKAXE]: { name: "Wooden Pickaxe", type: "tool", tool: "pickaxe", tier: "wood", maxDurability: 59 },
  [ITEM.WOOD_AXE]: { name: "Wooden Axe", type: "tool", tool: "axe", tier: "wood", maxDurability: 59 },
  [ITEM.WOOD_SWORD]: { name: "Wooden Sword", type: "tool", tool: "sword", tier: "wood", maxDurability: 59 },
  [ITEM.WOOD_SHOVEL]: { name: "Wooden Shovel", type: "tool", tool: "shovel", tier: "wood", maxDurability: 59 },
  [ITEM.WOOD_HOE]: { name: "Wooden Hoe", type: "tool", tool: "hoe", tier: "wood", maxDurability: 59 },
  [ITEM.STONE_PICKAXE]: { name: "Stone Pickaxe", type: "tool", tool: "pickaxe", tier: "stone", maxDurability: 131 },
  [ITEM.STONE_AXE]: { name: "Stone Axe", type: "tool", tool: "axe", tier: "stone", maxDurability: 131 },
  [ITEM.STONE_SWORD]: { name: "Stone Sword", type: "tool", tool: "sword", tier: "stone", maxDurability: 131 },
  [ITEM.STONE_SHOVEL]: { name: "Stone Shovel", type: "tool", tool: "shovel", tier: "stone", maxDurability: 131 },
  [ITEM.STONE_HOE]: { name: "Stone Hoe", type: "tool", tool: "hoe", tier: "stone", maxDurability: 131 }
});
const ITEM_NAMES = Object.fromEntries(Object.entries(ITEM_DEFS).map(([id, def]) => [Number(id), def.name]));
function itemDefinition(id) { return ITEM_DEFS[Number(id)] || null; }
function isToolItem(id) { return !!(itemDefinition(id) && itemDefinition(id).type === "tool"); }
function displayItemName(id) { return itemDefinition(id)?.name || getBlockDef(id).displayName; }
import { CharacterModel, CharacterPreview } from "./character.js";
import { WorldStorage, makeWorldId, encodeNPack, downloadNPack, readWorldBackup, readWorldBackupText } from "./world-storage.js";
window.__setLabel("Module started");
window.__setProgress(5);

window.__setLabel("Loading Three.js");
window.__setProgress(10);
if (!THREE || typeof THREE.Scene !== "function" || typeof THREE.WebGLRenderer !== "function") {
  const error = new Error("three.module.js is empty or incomplete. Paste the complete Three.js 0.160.0 ES module into this file.");
  window.__showError("three-import", error);
  throw error;
}
window.__setLabel("Three.js loaded");
window.__setProgress(20);

try {
  // Persistent gameplay preferences and key bindings are provided by settings.js.



  window.__setLabel("Building terrain");
  window.__setProgress(25);

  const TERRAIN_VERSION = 3;
  const MIN_WORLD_Y = -100;
  const MAX_WORLD_Y = 64;
  const HILL_AMPLITUDE = 6;
  const DIRT_DEPTH = 5;
  const BEDROCK_Y = MIN_WORLD_Y;
  const TREE_GRID = 6;
  const TREE_PROBABILITY = 0.35;
  const TREE_MIN_HEIGHT = 4;
  const TREE_MAX_HEIGHT = 6;
  const TREE_REACH = 2;

  function hash2(x, z, seed) {
    let h = (x | 0) * 374761393 + (z | 0) * 668265263 + (seed | 0) * 2147483647;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return ((h >>> 0) % 1000000) / 1000000;
  }
  function smoothstep(t) { return t * t * (3 - 2 * t); }
  function valueNoise2D(x, z, seed, gridScale) {
    const gx = x / gridScale;
    const gz = z / gridScale;
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const tx = smoothstep(gx - x0);
    const tz = smoothstep(gz - z0);
    const h00 = hash2(x0, z0, seed);
    const h10 = hash2(x0 + 1, z0, seed);
    const h01 = hash2(x0, z0 + 1, seed);
    const h11 = hash2(x0 + 1, z0 + 1, seed);
    const a = h00 * (1 - tx) + h10 * tx;
    const b = h01 * (1 - tx) + h11 * tx;
    return a * (1 - tz) + b * tz;
  }
  function terrainHeightAt(x, z, seed) {
    let n = 0;
    n += valueNoise2D(x, z, seed, 64) * 1.0;
    n += valueNoise2D(x, z, seed + 1, 32) * 0.5;
    n += valueNoise2D(x, z, seed + 2, 16) * 0.25;
    n = n / 1.75;
    return Math.round((n - 0.5) * 2 * HILL_AMPLITUDE);
  }
  function treeAtGridCell(gx, gz, seed) {
    const hCheck = hash2(gx, gz, seed + 7777);
    if (hCheck >= TREE_PROBABILITY) return null;
    const offX = Math.floor(hash2(gx, gz, seed + 1111) * (TREE_GRID - 2)) + 1;
    const offZ = Math.floor(hash2(gx, gz, seed + 2222) * (TREE_GRID - 2)) + 1;
    const tx = gx * TREE_GRID + offX;
    const tz = gz * TREE_GRID + offZ;
    const hHeight = hash2(tx, tz, seed + 3333);
    const trunkHeight = TREE_MIN_HEIGHT + Math.floor(hHeight * (TREE_MAX_HEIGHT - TREE_MIN_HEIGHT + 1));
    const groundY = terrainHeightAt(tx, tz, seed);
    const trunkTopY = groundY + trunkHeight;
    return { tx, tz, trunkTopY, groundY, trunkHeight };
  }
  function classifyInTree(wx, wy, wz, tree) {
    const dx = wx - tree.tx;
    const dz = wz - tree.tz;
    if (dx === 0 && dz === 0) {
      if (wy > tree.groundY && wy <= tree.trunkTopY) return BLOCK.WOOD;
    }
    const adx = Math.abs(dx);
    const adz = Math.abs(dz);
    if (wy === tree.trunkTopY - 1 && adx <= 2 && adz <= 2) {
      if (adx === 2 && adz === 2) return BLOCK.AIR;
      if (dx === 0 && dz === 0) return BLOCK.AIR;
      return BLOCK.LEAVES;
    }
    if (wy === tree.trunkTopY && adx <= 1 && adz <= 1) {
      if (dx === 0 && dz === 0) return BLOCK.AIR;
      return BLOCK.LEAVES;
    }
    if (wy === tree.trunkTopY + 1) {
      if ((adx === 0 && adz <= 1) || (adz === 0 && adx <= 1)) return BLOCK.LEAVES;
    }
    return BLOCK.AIR;
  }
  function treeBlockAt(wx, wy, wz, seed) {
    const gx0 = Math.floor((wx - TREE_REACH) / TREE_GRID);
    const gx1 = Math.floor((wx + TREE_REACH) / TREE_GRID);
    const gz0 = Math.floor((wz - TREE_REACH) / TREE_GRID);
    const gz1 = Math.floor((wz + TREE_REACH) / TREE_GRID);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const tree = treeAtGridCell(gx, gz, seed);
        if (!tree) continue;
        const result = classifyInTree(wx, wy, wz, tree);
        if (result !== BLOCK.AIR) return result;
      }
    }
    return BLOCK.AIR;
  }

  class TerrainGenerator {
    constructor(seed) {
      this.seed = seed | 0;
      this.version = TERRAIN_VERSION;
    }
    fillChunk(chunk) {
      const sizeX = chunk.sizeX;
      const sizeZ = chunk.sizeZ;
      const height = chunk.height;
      const px = chunk.cx * sizeX;
      const pz = chunk.cz * sizeZ;
      const seed = this.seed;

      // Cache the surface height once per column for terrain and feature passes.
      // This avoids repeating noise calculations when puddles are generated.
      const surfaceHeights = new Int16Array(sizeX * sizeZ);
      for (let lx = 0; lx < sizeX; lx++) {
        for (let lz = 0; lz < sizeZ; lz++) {
          const wx = px + lx;
          const wz = pz + lz;
          const groundY = Math.max(MIN_WORLD_Y + DIRT_DEPTH + 1, Math.min(terrainHeightAt(wx, wz, seed), MAX_WORLD_Y - 1));
          surfaceHeights[lx * sizeZ + lz] = groundY;
          for (let worldY = MIN_WORLD_Y; worldY <= groundY; worldY++) {
            let id;
            if (worldY === BEDROCK_Y) id = BLOCK.BEDROCK;
            else if (worldY === groundY) id = BLOCK.GRASS;
            else if (worldY >= groundY - DIRT_DEPTH) id = BLOCK.DIRT;
            else id = BLOCK.STONE;
            chunk.data[chunk._index(lx, worldY - MIN_WORLD_Y, lz)] = id;
          }
        }
      }

      // Place only trees whose small footprint intersects this chunk. The old
      // approach tested every air voxel against several possible trees, which
      // repeated hash/noise work thousands of times per generated chunk.
      const gx0 = Math.floor((px - TREE_REACH) / TREE_GRID);
      const gx1 = Math.floor((px + sizeX - 1 + TREE_REACH) / TREE_GRID);
      const gz0 = Math.floor((pz - TREE_REACH) / TREE_GRID);
      const gz1 = Math.floor((pz + sizeZ - 1 + TREE_REACH) / TREE_GRID);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const tree = treeAtGridCell(gx, gz, seed);
          if (!tree) continue;
          const minX = Math.max(px, tree.tx - TREE_REACH);
          const maxX = Math.min(px + sizeX - 1, tree.tx + TREE_REACH);
          const minZ = Math.max(pz, tree.tz - TREE_REACH);
          const maxZ = Math.min(pz + sizeZ - 1, tree.tz + TREE_REACH);
          for (let wx = minX; wx <= maxX; wx++) {
            for (let wz = minZ; wz <= maxZ; wz++) {
              for (let worldY = tree.groundY + 1; worldY <= tree.trunkTopY + 1; worldY++) {
                if (worldY < MIN_WORLD_Y || worldY > MAX_WORLD_Y) continue;
                const lx = wx - px, lz = wz - pz;
                const idx = chunk._index(lx, worldY - MIN_WORLD_Y, lz);
                if (chunk.data[idx] !== BLOCK.AIR) continue;
                const tb = classifyInTree(wx, worldY, wz, tree);
                if (tb !== BLOCK.AIR) chunk.data[idx] = tb;
              }
            }
          }
        }
      }

      // Small, seed-stable Minecraft-style ponds. World-grid placement keeps
      // the same shoreline when a pond crosses a chunk boundary.
      const POND_GRID = 36;
      const POND_REACH = 7;
      const pgx0 = Math.floor((px - POND_REACH) / POND_GRID);
      const pgx1 = Math.floor((px + sizeX - 1 + POND_REACH) / POND_GRID);
      const pgz0 = Math.floor((pz - POND_REACH) / POND_GRID);
      const pgz1 = Math.floor((pz + sizeZ - 1 + POND_REACH) / POND_GRID);
      for (let pgx = pgx0; pgx <= pgx1; pgx++) {
        for (let pgz = pgz0; pgz <= pgz1; pgz++) {
          if (hash2(pgx, pgz, seed + 48121) > 0.32) continue;
          const centerX = pgx * POND_GRID + 9 + Math.floor(hash2(pgx, pgz, seed + 48122) * 18);
          const centerZ = pgz * POND_GRID + 9 + Math.floor(hash2(pgx, pgz, seed + 48123) * 18);
          const radiusX = 3 + Math.floor(hash2(pgx, pgz, seed + 48124) * 3);
          const radiusZ = 3 + Math.floor(hash2(pgx, pgz, seed + 48125) * 3);
          const waterLevel = terrainHeightAt(centerX, centerZ, seed) - 1;
          // Avoid placing a pond directly through a generated tree.
          if (treeBlockAt(centerX, waterLevel + 1, centerZ, seed) !== BLOCK.AIR) continue;

          const minX = Math.max(px, centerX - radiusX - 2);
          const maxX = Math.min(px + sizeX - 1, centerX + radiusX + 2);
          const minZ = Math.max(pz, centerZ - radiusZ - 2);
          const maxZ = Math.min(pz + sizeZ - 1, centerZ + radiusZ + 2);
          for (let wx = minX; wx <= maxX; wx++) {
            for (let wz = minZ; wz <= maxZ; wz++) {
              const dx = (wx - centerX) / radiusX;
              const dz = (wz - centerZ) / radiusZ;
              const angleNoise = (hash2(wx, wz, seed + 48128) - 0.5) * 0.20;
              const distance = dx * dx + dz * dz + angleNoise;
              const lx = wx - px, lz = wz - pz;
              const groundY = surfaceHeights[lx * sizeZ + lz];
              const topIndex = chunk._index(lx, groundY - MIN_WORLD_Y, lz);

              if (distance <= 0.78) {
                // Deep center, shallower near the bank; water tops share one
                // world-space height so the pond reads as a calm, level pool.
                const depth = distance < 0.30 ? 3 : (distance < 0.58 ? 2 : 1);
                const floorY = waterLevel - depth;
                for (let wy = Math.max(MIN_WORLD_Y + 1, floorY + 1); wy <= waterLevel; wy++) {
                  if (wy > groundY) {
                    chunk.data[chunk._index(lx, wy - MIN_WORLD_Y, lz)] = BLOCK.WATER;
                  } else if (wy === waterLevel) {
                    chunk.data[chunk._index(lx, wy - MIN_WORLD_Y, lz)] = BLOCK.WATER;
                  } else if (wy > floorY) {
                    chunk.data[chunk._index(lx, wy - MIN_WORLD_Y, lz)] = BLOCK.WATER;
                  }
                }
                // Clear any raised terrain above the flat water surface.
                for (let wy = waterLevel + 1; wy <= groundY; wy++) {
                  chunk.data[chunk._index(lx, wy - MIN_WORLD_Y, lz)] = BLOCK.AIR;
                }
                // Keep a natural dirt floor under the water.
                const floorIndex = chunk._index(lx, Math.max(0, floorY - MIN_WORLD_Y), lz);
                chunk.data[floorIndex] = BLOCK.DIRT;
              } else if (distance <= 1.18 && chunk.data[topIndex] === BLOCK.GRASS) {
                // Uneven grassy/sandy rim around the shoreline.
                const edgeRoll = hash2(wx, wz, seed + 48127);
                if (edgeRoll < 0.20) chunk.data[topIndex] = BLOCK.SAND;
                else if (edgeRoll < 0.30) chunk.data[topIndex] = BLOCK.GRAVEL;
              }
            }
          }
        }
      }
    }
  }

  window.__setLabel("Building chunk system");
  window.__setProgress(35);

  const CHUNK_SIZE_X = 16;
  const CHUNK_SIZE_Z = 16;

  const FACES = {
    px: { normal: [1, 0, 0], corners: [[1,0,0],[1,0,1],[1,1,1],[1,1,0]] },
    nx: { normal: [-1,0,0], corners: [[0,0,1],[0,0,0],[0,1,0],[0,1,1]] },
    py: { normal: [0, 1, 0], corners: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]] },
    ny: { normal: [0,-1, 0], corners: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },
    pz: { normal: [0, 0, 1], corners: [[1,0,1],[0,0,1],[0,1,1],[1,1,1]] },
    nz: { normal: [0, 0,-1], corners: [[0,0,0],[1,0,0],[1,1,0],[0,1,0]] }
  };
  const FACE_NEIGHBOR = {
    px: [1,0,0], nx: [-1,0,0],
    py: [0,1,0], ny: [0,-1,0],
    pz: [0,0,1], nz: [0,0,-1]
  };

  // Compact nearest-neighbour block atlas: every face tile is 8x8 pixels.
  const BLOCK_ATLAS_ROWS = BLOCK_DEFINITIONS.filter(def => def.id >= 1 && def.id <= BLOCK.WATER).length;
  const BLOCK_ATLAS_HEIGHT = BLOCK_ATLAS_ROWS * 8;
  function createBlockAtlas() {
    const defs = BLOCK_DEFINITIONS.filter(def => def.id >= 1 && def.id <= BLOCK.WATER);
    const canvas = document.createElement("canvas");
    canvas.width = 24; canvas.height = BLOCK_ATLAS_HEIGHT;
    const ctx = canvas.getContext("2d", { alpha: false });
    const image = ctx.createImageData(canvas.width, canvas.height);
    defs.forEach((def, row) => {
      const variants = [
        { pixels: def.pixels || [], palette: def.sidePalette || def.palette || [def.color] },
        { pixels: def.topPixels || def.pixels || [], palette: def.topPalette || def.palette || [def.color] },
        { pixels: def.bottomPixels || def.pixels || [], palette: def.bottomPalette || def.palette || [def.color] }
      ];
      variants.forEach((variant, col) => {
        const pixels = variant.pixels;
        const palette = variant.palette;
        for (let i = 0; i < 64; i++) {
          const color = palette[pixels[i] || 0] ?? def.color;
          const x = col * 8 + (i % 8), y = row * 8 + Math.floor(i / 8);
          const at = (y * canvas.width + x) * 4;
          image.data[at] = (color >> 16) & 255; image.data[at + 1] = (color >> 8) & 255;
          image.data[at + 2] = color & 255; image.data[at + 3] = 255;
        }
      });
    });
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false; texture.needsUpdate = true;
    return texture;
  }
  const BLOCK_ATLAS = createBlockAtlas();
  function blockAtlasTile(blockId, faceName) {
    const row = Math.max(0, Math.min(BLOCK_ATLAS_ROWS - 1, Number(blockId) - 1));
    const col = faceName === "py" ? 1 : (faceName === "ny" ? 2 : 0);
    return { x: col * 8, y: row * 8 };
  }

  // Small cached isometric voxel previews for inventory/catalogue UI.
  // They reuse the same 8x8 face patterns and palettes as world rendering.
  const BLOCK_ICON_URLS = new Map();
  function blockIconDataURL(blockId) {
    if (itemDefinition(blockId)) return toolIconDataURL(blockId);
    if (BLOCK_ICON_URLS.has(blockId)) return BLOCK_ICON_URLS.get(blockId);
    const def = getBlockDef(blockId);
    const canvas = document.createElement("canvas");
    canvas.width = 48; canvas.height = 48;
    const ctx = canvas.getContext("2d");
    function faceTile(pixels, palette) {
      const tile = document.createElement("canvas"); tile.width = 8; tile.height = 8;
      const tctx = tile.getContext("2d");
      const img = tctx.createImageData(8, 8);
      for (let i = 0; i < 64; i++) {
        const color = palette[(pixels && pixels[i]) || 0] ?? def.color;
        const at = i * 4;
        img.data[at] = (color >> 16) & 255; img.data[at + 1] = (color >> 8) & 255;
        img.data[at + 2] = color & 255; img.data[at + 3] = 255;
      }
      tctx.putImageData(img, 0, 0); return tile;
    }
    function drawFace(tile, points, bounds) {
      ctx.save(); ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath(); ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tile, bounds[0], bounds[1], bounds[2], bounds[3]);
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath(); ctx.strokeStyle = "rgba(0,0,0,.48)"; ctx.lineWidth = 1.15; ctx.stroke();
    }
    const sidePixels = def.pixels || [];
    const topPixels = def.topPixels || sidePixels;
    const sidePalette = def.sidePalette || def.palette || [def.color];
    const topPalette = def.topPalette || def.palette || [def.color];
    const top = faceTile(topPixels, topPalette);
    const side = faceTile(sidePixels, sidePalette);
    const right = faceTile(sidePixels, sidePalette);
    // Draw two shaded side planes first, then the top diamond.
    drawFace(side, [[4,15],[24,26],[24,46],[4,35]], [4,15,20,31]);
    drawFace(right, [[24,26],[44,15],[44,35],[24,46]], [24,15,20,31]);
    // Face lighting: front is neutral, right is slightly shaded, top is brightest.
    ctx.save(); ctx.beginPath(); ctx.moveTo(24,26); ctx.lineTo(44,15); ctx.lineTo(44,35); ctx.lineTo(24,46); ctx.closePath();
    ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fill(); ctx.restore();
    drawFace(top, [[4,15],[24,4],[44,15],[24,26]], [4,4,40,22]);
    // A restrained bevel makes the cube read clearly at tiny UI sizes.
    ctx.beginPath(); ctx.moveTo(4,15); ctx.lineTo(24,4); ctx.lineTo(44,15);
    ctx.strokeStyle = "rgba(255,255,255,.28)"; ctx.lineWidth = 1; ctx.stroke();
    const url = canvas.toDataURL("image/png");
    BLOCK_ICON_URLS.set(blockId, url); return url;
  }

  function toolIconDataURL(itemId) {
    if (BLOCK_ICON_URLS.has(itemId)) return BLOCK_ICON_URLS.get(itemId);
    const def = itemDefinition(itemId);
    const canvas = document.createElement("canvas"); canvas.width = 48; canvas.height = 48;
    const ctx = canvas.getContext("2d"); ctx.imageSmoothingEnabled = false;
    if (def.type === "material") {
      const px = (x,y,color,w=1,h=1) => { ctx.fillStyle=color; ctx.fillRect(x*3,y*3,w*3,h*3); };
      if (itemId === ITEM.APPLE) {
        px(6,5,"#6b321e",4,2); px(8,3,"#4b8b35",3,2);
        px(5,7,"#8f2025",8,8); px(7,5,"#c93635",6,10);
        px(6,8,"#ef7770",2,3); px(12,11,"#8d1f2a",2,4); px(8,15,"#6b171e",5,2);
      } else if (itemId === ITEM.OAK_SAPLING || itemId === ITEM.GIANT_OAK_SAPLING) {
        const giant = itemId === ITEM.GIANT_OAK_SAPLING;
        px(7,9,"#5a371f",2,6); px(9,8,"#81502d",2,8); px(8,14,"#b17a42",2,2);
        if (giant) {
          px(5,4,"#24552b",5,4); px(4,6,"#347b35",9,4); px(6,3,"#4d9c43",6,4);
          px(3,8,"#347b35",4,3); px(11,8,"#2d692f",4,3); px(7,5,"#8ac65b",2,2);
        } else {
          px(7,5,"#285b2c",4,3); px(5,6,"#347b35",8,3); px(8,3,"#4c9841",3,3); px(6,7,"#75b84a",2,2);
        }
      } else {
        px(7,3,"#4a2b18",2,12); px(8,2,"#81502a",2,12);
        px(8,4,"#c18a4e",1,8); px(8,3,"#e0b477",1,3);
      }
      const url=canvas.toDataURL("image/png"); BLOCK_ICON_URLS.set(itemId,url); return url;
    }
    const wood = ["#4c2d18", "#81502a", "#b47a43", "#d39a59"];
    const metal = def.tier === "wood" ? ["#70451f", "#98602c", "#bd8748", "#dfb16c"] : ["#555b63", "#777e87", "#aeb5bd", "#d2d6db"];
    const px = (x, y, color, w=3, h=3) => { ctx.fillStyle = color; ctx.fillRect(x*3, y*3, w*3, h*3); };
    // Pixel-art handle with dark outline and a warm wood grain highlight.
    for (let i=0;i<10;i++) { px(5+i, 10+i, "#382315", 2, 2); px(5+i, 10+i, wood[1], 1, 2); }
    px(8,13,wood[2],1,2); px(12,17,wood[2],1,2);
    const kind = def.tool;
    if (kind === "pickaxe") {
      px(4,5,metal[0],9,2); px(3,6,metal[1],11,2); px(4,4,metal[2],9,1); px(3,7,metal[0],2,2); px(13,7,metal[0],2,2);
    } else if (kind === "axe") {
      px(4,5,metal[0],5,6); px(5,4,metal[1],5,6); px(6,4,metal[2],3,2); px(3,6,metal[1],2,4);
    } else if (kind === "sword") {
      for (let i=0;i<8;i++) px(10+i,3+i,metal[i<2?2:1],2,2);
      px(8,10,"#d2b078",5,2); px(9,12,wood[1],2,3);
    } else if (kind === "shovel") {
      px(8,4,metal[0],5,5); px(9,3,metal[1],3,5); px(10,3,metal[2],2,2); px(8,8,metal[0],5,2);
    } else {
      px(8,5,metal[0],7,2); px(9,4,metal[1],5,2); px(13,6,metal[2],2,2); px(8,7,metal[0],2,3);
    }
    const url = canvas.toDataURL("image/png"); BLOCK_ICON_URLS.set(itemId,url); return url;
  }

  function emitTexturedBox(positions,normals,colors,uvs,x,y,z,b,tile,color) {
    const [x0,y0,z0,x1,y1,z1]=b;
    const faces=[
      [[[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0]],[1,0,0]],
      [[[x0,y0,z1],[x0,y0,z0],[x0,y1,z0],[x0,y1,z1]],[-1,0,0]],
      [[[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]],[0,1,0]],
      [[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]],[0,-1,0]],
      [[[x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1]],[0,0,1]],
      [[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]],[0,0,-1]]
    ];
    for(const [quad,normal] of faces) {
      const uv=[[0,0],[1,0],[1,1],[0,1]];
      const a=quad[1].map((v,i)=>v-quad[0][i]), b=quad[2].map((v,i)=>v-quad[0][i]);
      const cross=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
      const reverse=cross[0]*normal[0]+cross[1]*normal[1]+cross[2]*normal[2]<0;
      const order=reverse?[0,2,1,0,3,2]:[0,1,2,0,2,3];
      for(const i of order){
        const p=quad[i];
        positions.push(x+p[0],y+p[1],z+p[2]);
        normals.push(normal[0],normal[1],normal[2]);
        colors.push(1,1,1);
        uvs.push((tile.x+0.5+uv[i][0]*7)/24,1-(tile.y+0.5+uv[i][1]*7)/BLOCK_ATLAS_HEIGHT);
      }
    }
  }

  class Chunk {
    constructor(cx, cz, height, generator) {
      this.cx = cx; this.cz = cz; this.height = height;
      this.sizeX = CHUNK_SIZE_X; this.sizeZ = CHUNK_SIZE_Z;
      this.data = new Uint8Array(this.sizeX * this.height * this.sizeZ);
      this.dirty = true; this.mesh = null; this.geometry = null;
      if (generator) generator.fillChunk(this);
      else this._fillFlat();
    }
    _index(lx, ly, lz) { return (ly * this.sizeZ + lz) * this.sizeX + lx; }
    inBounds(lx, ly, lz) {
      return lx >= 0 && lx < this.sizeX && ly >= 0 && ly < this.height && lz >= 0 && lz < this.sizeZ;
    }
    getBlock(lx, ly, lz) {
      if (!this.inBounds(lx, ly, lz)) return BLOCK.AIR;
      return this.data[this._index(lx, ly, lz)];
    }
    setBlock(lx, ly, lz, id) {
      if (!this.inBounds(lx, ly, lz)) return false;
      this.data[this._index(lx, ly, lz)] = id;
      this.dirty = true;
      return true;
    }
    _fillFlat() {
      for (let lx = 0; lx < this.sizeX; lx++) {
        for (let lz = 0; lz < this.sizeZ; lz++) {
          for (let ly = 0; ly < this.height; ly++) {
            const worldY = MIN_WORLD_Y + ly;
            let id = BLOCK.AIR;
            if (worldY === MIN_WORLD_Y) id = BLOCK.BEDROCK;
            else if (worldY >= -5 && worldY < 0) id = BLOCK.DIRT;
            else if (worldY === 0) id = BLOCK.GRASS;
            else if (worldY < 0) id = BLOCK.STONE;
            if (id !== BLOCK.AIR) this.data[this._index(lx, ly, lz)] = id;
          }
        }
      }
    }
    buildGeometry(world) {
      const positions = []; const normals = []; const colors = []; const uvs = [];
      const waterPositions = []; const waterNormals = []; const waterColors = []; const waterUvs = [];
      const px = this.cx * this.sizeX; const pz = this.cz * this.sizeZ;
      for (let lx = 0; lx < this.sizeX; lx++) {
        for (let ly = 0; ly < this.height; ly++) {
          for (let lz = 0; lz < this.sizeZ; lz++) {
            const id = this.data[this._index(lx, ly, lz)];
            if (id === BLOCK.AIR) continue;
            const def = getBlockDef(id);
            const out = id === BLOCK.WATER ? [waterPositions, waterNormals, waterColors, waterUvs] : [positions, normals, colors, uvs];
            const [outPositions, outNormals, outColors, outUvs] = out;
            const wx = px + lx; const wz = pz + lz; const worldY = MIN_WORLD_Y + ly;
            if (id === BLOCK.OAK_SAPLING || id === BLOCK.GIANT_OAK_SAPLING) {
              this._emitPlant(outPositions, outNormals, outColors, outUvs, wx, worldY, wz, blockAtlasTile(BLOCK.LEAVES, "px"), id === BLOCK.GIANT_OAK_SAPLING);
              continue;
            }
            if (id === BLOCK.OAK_DOOR || id === BLOCK.OAK_LADDER || id === BLOCK.OAK_TRAPDOOR) {
              const tile=blockAtlasTile(id,id===BLOCK.OAK_TRAPDOOR?"py":"pz");
              const boxes=getBlockShapeBoxes(id,world.getBlockState(wx,worldY,wz),"render");
              for(const box of boxes) emitTexturedBox(outPositions,outNormals,outColors,outUvs,wx,worldY,wz,box.map(v=>v/16),tile,def.color);
              continue;
            }
            for (const faceName in FACES) {
              const n = FACE_NEIGHBOR[faceName];
              const neighborId = world.getBlock(wx + n[0], worldY + n[1], wz + n[2]);
              if (id === BLOCK.WATER && neighborId === BLOCK.WATER) continue;
              if (this._isSolidNeighbor(world, lx + n[0], ly + n[1], lz + n[2])) continue;
              const face = FACES[faceName];
              const color = faceName === "py" ? (def.topColor ?? def.color) : def.color;
              this._emitFace(outPositions, outNormals, outColors, outUvs, wx, worldY, wz, face.corners, face.normal, color, blockAtlasTile(id, faceName));
            }
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeBoundingSphere();
      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute("position", new THREE.Float32BufferAttribute(waterPositions, 3));
      waterGeo.setAttribute("normal", new THREE.Float32BufferAttribute(waterNormals, 3));
      waterGeo.setAttribute("color", new THREE.Float32BufferAttribute(waterColors, 3));
      waterGeo.setAttribute("uv", new THREE.Float32BufferAttribute(waterUvs, 2));
      waterGeo.computeBoundingSphere();
      return { solid: geo, water: waterGeo };
    }
    _emitPlant(positions, normals, colors, uvs, x, y, z, tile, giant) {
      const half = giant ? 0.43 : 0.30;
      const height = giant ? 0.96 : 0.72;
      const quads = [
        [[x+0.5-half,y,z+0.5-half],[x+0.5+half,y,z+0.5+half],[x+0.5+half,y+height,z+0.5+half],[x+0.5-half,y+height,z+0.5-half]],
        [[x+0.5+half,y,z+0.5-half],[x+0.5-half,y,z+0.5+half],[x+0.5-half,y+height,z+0.5+half],[x+0.5+half,y+height,z+0.5-half]]
      ];
      const atlasHeight = BLOCK_ATLAS_HEIGHT;
      const u0 = (tile.x + 0.5) / 24, u1 = (tile.x + 7.5) / 24;
      const vTop = 1 - (tile.y + 0.5) / atlasHeight, vBottom = 1 - (tile.y + 7.5) / atlasHeight;
      const uv = [[u0,vBottom],[u1,vBottom],[u1,vTop],[u0,vTop]];
      for (const q of quads) {
        const ax=q[1][0]-q[0][0], ay=q[1][1]-q[0][1], az=q[1][2]-q[0][2];
        const bx=q[3][0]-q[0][0], by=q[3][1]-q[0][1], bz=q[3][2]-q[0][2];
        let nx=ay*bz-az*by, ny=az*bx-ax*bz, nz=ax*by-ay*bx;
        const length=Math.hypot(nx,ny,nz)||1; nx/=length; ny/=length; nz/=length;
        const order=[0,1,2,0,2,3];
        for (const index of order) { positions.push(...q[index]); normals.push(nx,ny,nz); colors.push(1,1,1); uvs.push(...uv[index]); }
        const back=[0,2,1,0,3,2];
        for (const index of back) { positions.push(...q[index]); normals.push(-nx,-ny,-nz); colors.push(1,1,1); uvs.push(...uv[index]); }
      }
    }
    _isSolidNeighbor(world, lx, ly, lz) {
      const wx = this.cx * this.sizeX + lx;
      const wy = MIN_WORLD_Y + ly;
      const wz = this.cz * this.sizeZ + lz;
      const id = this.inBounds(lx, ly, lz) ? this.getBlock(lx, ly, lz) : world.getBlock(wx, wy, wz);
      const state = world.getBlockState(wx, wy, wz);
      return blockOccludesFace(id, state);
    }
    _emitFace(positions, normals, colors, uvs, bx, by, bz, corners, normal, color, tile) {
      const v0 = [bx + corners[0][0], by + corners[0][1], bz + corners[0][2]];
      const v1 = [bx + corners[1][0], by + corners[1][1], bz + corners[1][2]];
      const v2 = [bx + corners[2][0], by + corners[2][1], bz + corners[2][2]];
      const v3 = [bx + corners[3][0], by + corners[3][1], bz + corners[3][2]];
      const ax = v1[0] - v0[0], ay = v1[1] - v0[1], az = v1[2] - v0[2];
      const bx2 = v2[0] - v0[0], by2 = v2[1] - v0[1], bz2 = v2[2] - v0[2];
      const cx = ay * bz2 - az * by2;
      const cy = az * bx2 - ax * bz2;
      const cz = ax * by2 - ay * bx2;
      const dot = cx * normal[0] + cy * normal[1] + cz * normal[2];
      let a, b, c, d;
      if (dot < 0) { a = v0; b = v3; c = v2; d = v1; }
      else { a = v0; b = v1; c = v2; d = v3; }
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      positions.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      for (let i = 0; i < 6; i++) normals.push(normal[0], normal[1], normal[2]);
      // White vertex tint lets the 8x8 atlas provide the actual pixel colours.
      for (let i = 0; i < 6; i++) colors.push(1, 1, 1);
      const u0 = (tile.x + 0.5) / 24, u1 = (tile.x + 7.5) / 24;
      const atlasHeight = BLOCK_ATLAS_HEIGHT;
      const vTop = 1 - (tile.y + 0.5) / atlasHeight, vBottom = 1 - (tile.y + 7.5) / atlasHeight;
      const faceUV = [[u0, vBottom], [u1, vBottom], [u1, vTop], [u0, vTop]];
      const order = dot < 0 ? [0,3,2,1] : [0,1,2,3];
      const uv = order.map(i => faceUV[i]);
      uvs.push(...uv[0], ...uv[1], ...uv[2], ...uv[0], ...uv[2], ...uv[3]);
    }
    disposeGeometry() {
      if (this.geometry) {
        // Chunk geometry is split into opaque and transparent meshes.
        // Keep compatibility with older single-geometry chunks as well.
        if (this.geometry.solid && typeof this.geometry.solid.dispose === "function") {
          this.geometry.solid.dispose();
        }
        if (this.geometry.water && typeof this.geometry.water.dispose === "function") {
          this.geometry.water.dispose();
        }
        if (typeof this.geometry.dispose === "function") {
          this.geometry.dispose();
        }
        this.geometry = null;
      }
      this.mesh = null;
    }
  }

  window.__setLabel("Building world");
  window.__setProgress(45);

  class World {
    constructor(seed, savedBlocks) {
      this.minY = MIN_WORLD_Y;
      this.maxY = MAX_WORLD_Y;
      this.height = this.maxY - this.minY + 1;
      this.renderDistanceChunks = settings.world.renderDistance;
      this.seed = Number.isFinite(Number(seed)) ? (Number(seed) | 0) : Math.floor(Math.random() * 1000000);
      this.generator = new TerrainGenerator(this.seed);
      this.savedBlocks = new Map();
      this.overridesByChunk = new Map();
      this.saplings = new Map();
      this.blockStates = new Map();
      if (Array.isArray(savedBlocks)) {
        for (const row of savedBlocks) {
          if (!Array.isArray(row) || row.length < 4) continue;
          const x = row[0] | 0, y = row[1] | 0, z = row[2] | 0, id = row[3] | 0;
          if (y < this.minY || y > this.maxY || id < 0 || id > 255) continue;
          this._storeOverride(x, y, z, id);
          if (row[4] && typeof row[4] === "object") this.blockStates.set(x + "," + y + "," + z, { ...row[4] });
          if (id === BLOCK.OAK_SAPLING || id === BLOCK.GIANT_OAK_SAPLING) this.saplings.set(x + "," + y + "," + z, { x, y, z, id, plantedAt: Date.now() });
        }
      }
      this.chunks = new Map();
      this._dirtyChunks = new Set();
      this._pendingChunkQueue = [];
      this._pendingSet = new Set();
      this._playerCX = null;
      this._playerCZ = null;
    }
    _key(cx, cz) { return cx + "," + cz; }
    chunkCoordsFromBlock(x, z) {
      return { cx: Math.floor(x / CHUNK_SIZE_X), cz: Math.floor(z / CHUNK_SIZE_Z) };
    }
    isInsideWorld(x, y, z) {
      return y >= this.minY && y <= this.maxY && isFinite(x) && isFinite(z);
    }
    getBlock(x, y, z) {
      if (y < this.minY || y > this.maxY) return BLOCK.AIR;
      const bx = Math.floor(x), bz = Math.floor(z);
      const c = this.chunkCoordsFromBlock(bx, bz);
      const chunk = this.chunks.get(this._key(c.cx, c.cz));
      if (!chunk) return BLOCK.AIR;
      return chunk.getBlock(bx - c.cx * CHUNK_SIZE_X, y - this.minY, bz - c.cz * CHUNK_SIZE_Z);
    }
    setBlock(x, y, z, id) {
      if (y < this.minY || y > this.maxY) return false;
      const bx = Math.floor(x), bz = Math.floor(z);
      const c = this.chunkCoordsFromBlock(bx, bz);
      const chunk = this.chunks.get(this._key(c.cx, c.cz));
      if (!chunk) return false;
      const lx = bx - c.cx * CHUNK_SIZE_X;
      const lz = bz - c.cz * CHUNK_SIZE_Z;
      chunk.setBlock(lx, y - this.minY, lz, id);
      this._storeOverride(bx, y, bz, id);
      const saplingKey = bx + "," + y + "," + bz;
      if (id !== BLOCK.OAK_DOOR && id !== BLOCK.OAK_LADDER && id !== BLOCK.OAK_TRAPDOOR) {
        this.blockStates.delete(saplingKey);
        const savedStateRow = this.savedBlocks.get(saplingKey);
        if (savedStateRow) savedStateRow[4] = null;
      }
      if (id === BLOCK.OAK_SAPLING || id === BLOCK.GIANT_OAK_SAPLING) this.saplings.set(saplingKey, { x: bx, y, z: bz, id, plantedAt: Date.now() });
      else this.saplings.delete(saplingKey);
      if (typeof this.onChange === "function") this.onChange();
      this._markDirty(c.cx, c.cz);
      if (lx === 0) this._markDirty(c.cx - 1, c.cz);
      if (lx === CHUNK_SIZE_X - 1) this._markDirty(c.cx + 1, c.cz);
      if (lz === 0) this._markDirty(c.cx, c.cz - 1);
      if (lz === CHUNK_SIZE_Z - 1) this._markDirty(c.cx, c.cz + 1);
      return true;
    }
    _storeOverride(x, y, z, id) {
      const key = x + "," + y + "," + z;
      this.savedBlocks.set(key, [x, y, z, id, this.blockStates && this.blockStates.has(key) ? { ...this.blockStates.get(key) } : null]);
      const c = this.chunkCoordsFromBlock(x, z);
      const chunkKey = this._key(c.cx, c.cz);
      let map = this.overridesByChunk.get(chunkKey);
      if (!map) { map = new Map(); this.overridesByChunk.set(chunkKey, map); }
      const localX = x - c.cx * CHUNK_SIZE_X;
      const localZ = z - c.cz * CHUNK_SIZE_Z;
      const localKey = localX + "," + (y - this.minY) + "," + localZ;
      const entry = { key: localKey, x: localX, y: y - this.minY, z: localZ, id };
      map.set(localKey, entry);
    }
    exportBlockChanges() { return Array.from(this.savedBlocks.values()); }
    exportSaplings() { return Array.from(this.saplings.values()).map(s => ({ x: s.x, y: s.y, z: s.z, id: s.id, plantedAt: s.plantedAt })); }
    restoreSaplings(saved) {
      if (!Array.isArray(saved)) return;
      for (const s of saved) {
        if (!s || ![s.x,s.y,s.z,s.plantedAt].every(Number.isFinite) || (s.id !== BLOCK.OAK_SAPLING && s.id !== BLOCK.GIANT_OAK_SAPLING)) continue;
        const x=Math.floor(s.x), y=Math.floor(s.y), z=Math.floor(s.z), key=x+","+y+","+z;
        const row=this.savedBlocks.get(key);
        if (row && row[3] === s.id) this.saplings.set(key, { x, y, z, id:s.id, plantedAt:Math.max(0,Math.min(Date.now(),s.plantedAt)) });
      }
    }
    updateSaplings(now = Date.now()) {
      for (const [key, sapling] of Array.from(this.saplings.entries())) {
        const growMs = sapling.id === BLOCK.GIANT_OAK_SAPLING ? 300000 : 30000;
        if (now - sapling.plantedAt < growMs) continue;
        const chunkPos = this.chunkCoordsFromBlock(sapling.x, sapling.z);
        if (!this.chunks.has(this._key(chunkPos.cx, chunkPos.cz))) continue;
        const soil = this.getBlock(sapling.x, sapling.y - 1, sapling.z);
        if (soil !== BLOCK.GRASS && soil !== BLOCK.DIRT) { this.setBlock(sapling.x, sapling.y, sapling.z, BLOCK.AIR); continue; }
        const giant = sapling.id === BLOCK.GIANT_OAK_SAPLING;
        const height = giant ? 8 + Math.floor(hash2(sapling.x, sapling.z, this.seed + 812) * 4) : 4 + Math.floor(hash2(sapling.x, sapling.z, this.seed + 812) * 3);
        const tree = new Map();
        for (let dy=0; dy<height; dy++) tree.set(sapling.x+","+(sapling.y+dy)+","+sapling.z, {x:sapling.x,y:sapling.y+dy,z:sapling.z,id:BLOCK.WOOD});
        const layers = giant ? [{dy:height-2,r:3},{dy:height-1,r:3},{dy:height,r:2},{dy:height+1,r:1}] : [{dy:height-2,r:2},{dy:height-1,r:2},{dy:height,r:1}];
        for (const layer of layers) for (let dx=-layer.r; dx<=layer.r; dx++) for (let dz=-layer.r; dz<=layer.r; dz++) {
          if (Math.abs(dx)===layer.r && Math.abs(dz)===layer.r) continue;
          const x=sapling.x+dx, y=sapling.y+layer.dy, z=sapling.z+dz, k=x+","+y+","+z;
          if (!tree.has(k)) tree.set(k,{x,y,z,id:BLOCK.LEAVES});
        }
        let blocked=false;
        for (const p of tree.values()) {
          const cp=this.chunkCoordsFromBlock(p.x,p.z);
          if (p.y < this.minY || p.y > this.maxY || !this.chunks.has(this._key(cp.cx,cp.cz))) { blocked=true; break; }
          const existing=this.getBlock(p.x,p.y,p.z);
          if (existing !== BLOCK.AIR && !(p.x===sapling.x && p.y===sapling.y && p.z===sapling.z)) { blocked=true; break; }
        }
        if (blocked) { sapling.plantedAt = now - growMs + 1000; continue; }
        for (const p of tree.values()) this.setBlock(p.x,p.y,p.z,p.id);
      }
    }
    getBlockState(x, y, z) { return this.blockStates.get(Math.floor(x) + "," + Math.floor(y) + "," + Math.floor(z)) || {}; }
    setBlockState(x, y, z, state) {
      const key = Math.floor(x) + "," + Math.floor(y) + "," + Math.floor(z);
      const id = this.getBlock(x, y, z);
      if (id === BLOCK.AIR) return false;
      const next = state && typeof state === "object" ? { ...state } : {};
      this.blockStates.set(key, next);
      const saved = this.savedBlocks.get(key);
      if (saved) saved[4] = next;
      const c = this.chunkCoordsFromBlock(Math.floor(x), Math.floor(z));
      this._markDirty(c.cx, c.cz);
      if (typeof this.onChange === "function") this.onChange();
      return true;
    }
    toggleBlockState(x, y, z) {
      const id = this.getBlock(x, y, z);
      if (id === BLOCK.OAK_TRAPDOOR) {
        const state = this.getBlockState(x, y, z);
        return this.setBlockState(x, y, z, { ...state, open: !state.open });
      }
      if (id !== BLOCK.OAK_DOOR) return false;
      const state = this.getBlockState(x, y, z);
      const lowerY = state.half === "upper" ? y - 1 : y;
      const upperY = lowerY + 1;
      if (this.getBlock(x, lowerY, z) !== BLOCK.OAK_DOOR || this.getBlock(x, upperY, z) !== BLOCK.OAK_DOOR) return false;
      const next = { ...state, open: !state.open };
      this.setBlockState(x, lowerY, z, { ...next, half: "lower" });
      this.setBlockState(x, upperY, z, { ...next, half: "upper" });
      return true;
    }
    isSolid(x, y, z) {
      const id=this.getBlock(x,y,z);
      if(id===BLOCK.AIR)return false;
      const boxes=getBlockShapeBoxes(id,this.getBlockState(x,y,z),"collision");
      return boxes.some(box=>box[0]<=8&&box[3]>=8&&box[2]<=8&&box[5]>=8&&box[4]>=15);
    }
    isTargetable(x, y, z) { return this.getBlock(x, y, z) !== BLOCK.AIR; }
    groundHeightAt(x, z) { return terrainHeightAt(x, z, this.seed); }
    setSeed(newSeed) {
      this.seed = newSeed | 0;
      this.generator = new TerrainGenerator(this.seed);
      for (const key of Array.from(this.chunks.keys())) {
        const chunk = this.chunks.get(key);
        if (chunk) chunk.disposeGeometry();
        this.chunks.delete(key);
        this._dirtyChunks.delete(key);
        this._pendingSet.delete(key);
      }
      this._pendingChunkQueue.length = 0;
      this._playerCX = null;
      this._playerCZ = null;
    }
    _markDirty(cx, cz) {
      const key = this._key(cx, cz);
      if (this.chunks.has(key)) this._dirtyChunks.add(key);
    }
    _markNeighborsDirty(cx, cz) {
      this._markDirty(cx - 1, cz); this._markDirty(cx + 1, cz);
      this._markDirty(cx, cz - 1); this._markDirty(cx, cz + 1);
    }
    takeDirtyChunks(limit) {
      const out = [];
      for (const key of Array.from(this._dirtyChunks)) {
        if (out.length >= limit) break;
        const parts = key.split(",");
        const cx = parseInt(parts[0], 10); const cz = parseInt(parts[1], 10);
        const chunk = this.chunks.get(key);
        if (chunk) out.push({ cx, cz, chunk });
        this._dirtyChunks.delete(key);
      }
      return out;
    }
    setPlayerBlockPosition(x, z) {
      const c = this.chunkCoordsFromBlock(Math.floor(x), Math.floor(z));
      if (c.cx === this._playerCX && c.cz === this._playerCZ) return;
      this._playerCX = c.cx; this._playerCZ = c.cz;
      const r = this.renderDistanceChunks;
      const unloadR = r + 1;
      for (const key of Array.from(this.chunks.keys())) {
        const parts = key.split(",");
        const ccx = parseInt(parts[0], 10); const ccz = parseInt(parts[1], 10);
        if (Math.abs(ccx - c.cx) > unloadR || Math.abs(ccz - c.cz) > unloadR) {
          const chunk = this.chunks.get(key);
          if (chunk) chunk.disposeGeometry();
          this.chunks.delete(key);
          this._dirtyChunks.delete(key);
          this._pendingSet.delete(key);
          this._markDirty(ccx - 1, ccz); this._markDirty(ccx + 1, ccz);
          this._markDirty(ccx, ccz - 1); this._markDirty(ccx, ccz + 1);
        }
      }
      this._pendingChunkQueue.length = 0;
      this._pendingSet.clear();
      const wanted = [];
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const ncx = c.cx + dx; const ncz = c.cz + dz;
          const key = this._key(ncx, ncz);
          if (this.chunks.has(key)) continue;
          if (this._pendingSet.has(key)) continue;
          const distSq = dx * dx + dz * dz;
          wanted.push({ cx: ncx, cz: ncz, distSq, key });
        }
      }
      wanted.sort(function (a, b) { return a.distSq - b.distSq; });
      for (let i = 0; i < wanted.length; i++) {
        this._pendingChunkQueue.push(wanted[i]);
        this._pendingSet.add(wanted[i].key);
      }
    }
    processPendingChunkQueue(budget) {
      let created = 0;
      while (created < budget && this._pendingChunkQueue.length > 0) {
        const entry = this._pendingChunkQueue.shift();
        this._pendingSet.delete(entry.key);
        if (this.chunks.has(entry.key)) continue;
        const chunk = new Chunk(entry.cx, entry.cz, this.height, this.generator);
        const overrides = this.overridesByChunk.get(entry.key);
        if (overrides) for (const item of overrides.values()) chunk.setBlock(item.x, item.y, item.z, item.id);
        this.chunks.set(entry.key, chunk);
        this._dirtyChunks.add(entry.key);
        this._markNeighborsDirty(entry.cx, entry.cz);
        created += 1;
      }
      return created;
    }
    getChunk(cx, cz) { return this.chunks.get(this._key(cx, cz)); }
  }

  window.__setLabel("Building physics and player");
  window.__setProgress(55);

  const PLAYER_WIDTH = 0.6;
  const PLAYER_HEIGHT = 1.8;
  const PLAYER_HALF_WIDTH = PLAYER_WIDTH / 2;
  const PLAYER_EYE_HEIGHT = 1.62;
  const EPS = 1e-4;
  const FALL_LIMIT_Y = MIN_WORLD_Y - 20;
  const PLAYER_BOX = { width: PLAYER_WIDTH, height: PLAYER_HEIGHT, eyeHeight: PLAYER_EYE_HEIGHT };

  class Physics {
    constructor(world) {
      this.world = world;
      this.gravity = settings.player.gravity;
      this.jumpStrength = settings.player.jumpStrength;
    }
    stepPlayer(player, dt, intent) {
      if (player.flying) {
        player.velocityY = (intent.jump ? settings.player.flySpeed : 0) - (intent.crouch ? settings.player.flySpeed : 0);
      } else {
        let onLadder = false;
        const lx0 = Math.floor(player.position.x - PLAYER_HALF_WIDTH - 0.12);
        const lx1 = Math.floor(player.position.x + PLAYER_HALF_WIDTH + 0.12);
        const lz0 = Math.floor(player.position.z - PLAYER_HALF_WIDTH - 0.12);
        const lz1 = Math.floor(player.position.z + PLAYER_HALF_WIDTH + 0.12);
        const ly0 = Math.floor(player.position.y), ly1 = Math.floor(player.position.y + PLAYER_HEIGHT);
        for (let yy = ly0; yy <= ly1 && !onLadder; yy++) {
          for (let xx = lx0; xx <= lx1 && !onLadder; xx++) {
            for (let zz = lz0; zz <= lz1; zz++) {
              if (this.world.getBlock(xx, yy, zz) !== BLOCK.OAK_LADDER) continue;
              const state = this.world.getBlockState(xx, yy, zz);
              const face = state.face || "pz";
              const distance = face === "pz" ? Math.abs(player.position.z - (zz + 0.06)) :
                face === "nz" ? Math.abs(player.position.z - (zz + 0.94)) :
                face === "px" ? Math.abs(player.position.x - (xx + 0.06)) :
                Math.abs(player.position.x - (xx + 0.94));
              if (distance < 0.68) { onLadder = true; break; }
            }
          }
        }
        if (onLadder) {
          const climbingInput = intent.moveZ < -0.15 || intent.moveZ > 0.15 || Math.abs(intent.moveX) > 0.15;
          if (intent.jump || climbingInput) player.velocityY = 2.6;
          else if (intent.crouch) player.velocityY = -2.2;
          else player.velocityY = -0.65;
          player.onGround = false;
        } else {
          if (intent.jump && player.onGround) { player.velocityY = this.jumpStrength; player.onGround = false; }
          if (intent.autoJump && player.onGround && (Math.abs(player._pendingDX) + Math.abs(player._pendingDZ)) > 0.001 && this._hasLowObstacle(player, player._pendingDX, player._pendingDZ)) {
            player.velocityY = this.jumpStrength; player.onGround = false;
          }
          player.velocityY -= this.gravity * dt;
          if (player.velocityY < -40) player.velocityY = -40;
        }
      }
      if (!player.flying && !player.onGround) player._fallPeakY = player._fallPeakY === null ? player.position.y : Math.max(player._fallPeakY, player.position.y);
      const dx = player._pendingDX; const dz = player._pendingDZ; const dy = player.velocityY * dt;
      this._moveAxis(player, 0, dx);
      this._moveAxis(player, 2, dz);
      const hitY = this._moveAxis(player, 1, dy);
      if (player.flying) {
        player.onGround = false;
      } else if (hitY === "floor") {
        player.onGround = true;
        const fallDistance = player._fallPeakY === null ? 0 : Math.max(0, player._fallPeakY - player.position.y);
        player._fallPeakY = player.position.y;
        player.velocityY = 0;
        if (fallDistance > 3 && typeof this.onFallDamage === "function") this.onFallDamage(Math.ceil(fallDistance - 3));
      }
      else if (hitY === "ceiling") { player.velocityY = 0; player.onGround = false; }
      else { player.onGround = false; }
      if (player.position.y < FALL_LIMIT_Y) {
        player.position.y = FALL_LIMIT_Y;
        player.velocityY = 0;
        if (typeof this.onFallDamage === "function") this.onFallDamage(1000);
      }
    }
    _hasLeadingSupport(x, y, z, axis, delta) {
      const lead = PLAYER_HALF_WIDTH * 0.92;
      const sampleX = axis === 0 ? x + Math.sign(delta) * lead : x;
      const sampleZ = axis === 2 ? z + Math.sign(delta) * lead : z;
      return this.world.isSolid(Math.floor(sampleX), Math.floor(y - 0.06), Math.floor(sampleZ));
    }
    _hasLowObstacle(player, dx, dz) {
      const len = Math.hypot(dx, dz); if (!len) return false;
      const x = player.position.x + dx / len * 0.42;
      const z = player.position.z + dz / len * 0.42;
      const bx = Math.floor(x), by = Math.floor(player.position.y + 0.05), bz = Math.floor(z);
      return this.world.isSolid(bx, by, bz) && !this.world.isSolid(bx, by + 1, bz);
    }
    canStand(player) {
      const p = player.position;
      const minX = Math.floor(p.x - PLAYER_HALF_WIDTH + EPS);
      const maxX = Math.floor(p.x + PLAYER_HALF_WIDTH - EPS);
      const minZ = Math.floor(p.z - PLAYER_HALF_WIDTH + EPS);
      const maxZ = Math.floor(p.z + PLAYER_HALF_WIDTH - EPS);
      const minY = Math.floor(p.y + player.crouchHeight + EPS);
      const maxY = Math.floor(p.y + PLAYER_HEIGHT - EPS);
      for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) for (let z = minZ; z <= maxZ; z++) {
        if (this.world.isSolid(x, y, z)) return false;
      }
      return true;
    }
    _moveAxis(player, axis, delta) {
      if(delta===0)return null;
      const p=player.position;
      if(axis!==1&&player.crouching&&player.onGround&&!player.flying){
        const nx=p.x+(axis===0?delta:0),nz=p.z+(axis===2?delta:0);
        if(!this._hasLeadingSupport(nx,p.y,nz,axis,delta))return null;
      }
      if(axis===0)p.x+=delta;else if(axis===1)p.y+=delta;else p.z+=delta;
      const height=player.crouching?player.crouchHeight:PLAYER_HEIGHT;
      const minX=Math.floor(p.x-PLAYER_HALF_WIDTH+EPS),maxX=Math.floor(p.x+PLAYER_HALF_WIDTH-EPS);
      const minY=Math.floor(p.y+EPS),maxY=Math.floor(p.y+height-EPS);
      const minZ=Math.floor(p.z-PLAYER_HALF_WIDTH+EPS),maxZ=Math.floor(p.z+PLAYER_HALF_WIDTH-EPS);
      for(let bx=minX;bx<=maxX;bx++)for(let by=minY;by<=maxY;by++)for(let bz=minZ;bz<=maxZ;bz++){
        const id=this.world.getBlock(bx,by,bz);if(id===BLOCK.AIR)continue;
        const boxes=getBlockShapeBoxes(id,this.world.getBlockState(bx,by,bz),"collision");
        for(const box of boxes){
          const x0=bx+box[0]/16,y0=by+box[1]/16,z0=bz+box[2]/16;
          const x1=bx+box[3]/16,y1=by+box[4]/16,z1=bz+box[5]/16;
          if(!(p.x+PLAYER_HALF_WIDTH>x0+EPS&&p.x-PLAYER_HALF_WIDTH<x1-EPS&&p.y+EPS<y1-EPS&&p.y+height>y0+EPS&&p.z+PLAYER_HALF_WIDTH>z0+EPS&&p.z-PLAYER_HALF_WIDTH<z1-EPS))continue;
          if(axis===0){p.x=delta>0?x0-PLAYER_HALF_WIDTH-EPS:x1+PLAYER_HALF_WIDTH+EPS;return "wall";}
          if(axis===1){if(delta>0){p.y=y0-height-EPS;return "ceiling";}p.y=y1+EPS;return "floor";}
          p.z=delta>0?z0-PLAYER_HALF_WIDTH-EPS:z1+PLAYER_HALF_WIDTH+EPS;return "wall";
        }
      }
      return null;
    }
  }

  class Player {
    constructor(physics) {
      this.physics = physics;
      this.position = { x: 8.5, y: 30, z: 8.5 };
      this.velocityY = 0;
      this._fallPeakY = null;
      this.yaw = 0; this.pitch = 0; this.onGround = false;
      this.eyeHeight = PLAYER_EYE_HEIGHT;
      this.crouchHeight = 1.5;
      this.crouchEyeHeight = 1.12;
      this.crouching = false;
      this.flying = false;
      this._pendingDX = 0; this._pendingDZ = 0;
      this.sensitivity = settings.player.mouseSensitivity;
      this.moveSpeed = settings.player.moveSpeed;
      this.pitchLimit = Math.PI / 2 - 0.01;
    }
    applyLook(lx, ly) {
      this.yaw -= lx * this.sensitivity;
      this.pitch -= ly * this.sensitivity;
      if (this.pitch > this.pitchLimit) this.pitch = this.pitchLimit;
      if (this.pitch < -this.pitchLimit) this.pitch = -this.pitchLimit;
    }
    update(dt, intent) {
      this.applyLook(intent.lookDeltaX, intent.lookDeltaY);
      if (intent.flightToggle && intent.mode === "creative") {
        this.flying = !this.flying;
        if (this.flying) { this.velocityY = 0; this.onGround = false; }
      }
      const wantsCrouch = !!intent.crouch && !this.flying;
      if (this.crouching && !wantsCrouch && !this.physics.canStand(this)) this.crouching = true;
      else this.crouching = wantsCrouch;
      this.eyeHeight = this.crouching ? this.crouchEyeHeight : PLAYER_EYE_HEIGHT;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let speed = this.moveSpeed;
      if (intent.sprint) speed *= settings.player.sprintMultiplier;
      if (this.crouching) speed *= settings.player.crouchMultiplier;
      if (this.flying && intent.sprint) speed *= 1.15;
      this._pendingDX = (fx * -intent.moveZ + rx * intent.moveX) * speed * dt;
      this._pendingDZ = (fz * -intent.moveZ + rz * intent.moveX) * speed * dt;
      this.physics.stepPlayer(this, dt, intent);
    }
  }


  class CameraController {
    constructor(camera, character) { this.camera = camera; this.character = character; this.mode = 0; this.distance = 5.2; }
    cycle() { this.mode = (this.mode + 1) % 3; }
    update(p) {
      const target = new THREE.Vector3(p.position.x, p.position.y + p.eyeHeight, p.position.z);
      if (this.character) this.character.group.visible = this.mode !== 0;
      if (this.mode === 0) {
        this.camera.position.copy(target);
        this.camera.rotation.set(0, 0, 0, "YXZ");
        this.camera.rotation.y = p.yaw;
        this.camera.rotation.x = p.pitch;
        return;
      }
      // Orbit the camera around the player's look direction so mouse/touch pitch
      // moves the third-person camera vertically as well as horizontally.
      const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
      const forward = new THREE.Vector3(-Math.sin(p.yaw) * cp, sp, -Math.cos(p.yaw) * cp);
      const side = this.mode === 1 ? -1 : 1;
      this.camera.position.copy(target).addScaledVector(forward, this.distance * side);
      this.camera.lookAt(target);
    }
  }

  window.__setLabel("Building input");
  window.__setProgress(65);

  const IS_TOUCH = window.matchMedia("(pointer: coarse)").matches || ("ontouchstart" in window);

  class Input {
    constructor(canvas) {
      this.canvas = canvas;
      this.enabled = false;
      this.keys = new Set();
      this._lookDX = 0; this._lookDY = 0;
      this.pointerLocked = false;
      this._breakRequested = false;
      this._placeRequested = false;
      this._placeHeld = false;
      this._slotSelect = null;
      this._inventoryToggle = false;

      this.touchMode = false;
      this._moveTouchId = null;
      this._lookTouchId = null;
      this._moveTouchStart = { x: 0, y: 0 };
      this._moveTouchCurrent = { x: 0, y: 0 };
      this._touchMoveX = 0;
      this._touchMoveZ = 0;
      this._jumpHeld = false;
      this._zoomHeld = false;
      this._jumpPressed = false;
      this._lastJumpAt = 0;
      this._flightToggle = false;
      this._sprintHeld = false;
      this._crouchHeld = false;
      this._crouchToggled = false;
      this._cameraCycle = false;
      this._breakHeld = false;
      this._dropRequested = false;
      this._aimPoint = { x: 0, y: 0 };
      this._lookPrev = {};

      const self = this;

      this._onKeyDown = function (e) {
        if (e.code === "Escape") {
          e.preventDefault();
          // Pointer lock consumes Escape to release the pointer. The pointerlockchange handler opens Settings.
          if (!self.pointerLocked && window.__naixbox && window.__naixbox.game) window.__naixbox.game.handleEscape();
          return;
        }
        if (!self.enabled) return;
        const wasDown = self.keys.has(e.code);
        self.keys.add(e.code);
        if (hasBinding("zoom", e.code)) self._zoomHeld = true;
        if (!wasDown) {
          if (hasBinding("cameraCycle", e.code)) self._cameraCycle = true;
          if (hasBinding("dropItem", e.code)) {
              e.preventDefault();
              // Queue the action for the next gameplay frame. This keeps dropping
              // on the same input-consumption path as placement and other actions.
              self._dropRequested = true;
            }
          if (hasBinding("primaryAction", e.code)) self._breakHeld = true;
          if (hasBinding("secondaryAction", e.code)) { self._placeRequested = true; self._placeHeld = true; }
          if (hasBinding("crouch", e.code) && prefs.crouchToggleEnabled) self._crouchToggled = !self._crouchToggled;
          if (hasBinding("jump", e.code)) {
            self._jumpPressed = true;
            const now = performance.now();
            if (now - self._lastJumpAt < 320) self._flightToggle = true;
            self._lastJumpAt = now;
          }
          for (let slot = 0; slot < 10; slot++) {
            if (hasBinding("hotbar" + (slot + 1), e.code)) self._slotSelect = slot;
          }
          if (hasBinding("inventory", e.code)) { e.preventDefault(); self._inventoryToggle = true; }
        }
        if (["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Tab"].indexOf(e.code) >= 0) e.preventDefault();
      };
      this._onKeyUp = function (e) {
        // Key releases during Settings are intentionally ignored: held inputs remain latched on resume.
        if (!self.enabled) return;
        self.keys.delete(e.code);
        if (hasBinding("zoom", e.code)) self._zoomHeld = false;
        if (hasBinding("primaryAction", e.code)) self._breakHeld = false;
        if (hasBinding("secondaryAction", e.code)) self._placeHeld = false;
      };

      this._onMouseMove = function (e) {
        if (!self.pointerLocked) return;
        self._lookDX += e.movementX || 0;
        self._lookDY += e.movementY || 0;
      };
      this._onMouseDown = function (e) {
        if (!self.enabled) return;
        if (e.button === mouseBinds.firstAction) { self._breakHeld = true; e.preventDefault(); }
        if (e.button === mouseBinds.secondAction) { self._placeRequested = true; self._placeHeld = true; e.preventDefault(); }
      };
      this._onMouseUp = function (e) { if (e.button === mouseBinds.firstAction) self._breakHeld = false; if (e.button === mouseBinds.secondAction) self._placeHeld = false; };
      this._onContextMenu = function (e) { if (self.pointerLocked) e.preventDefault(); };
      this._onPointerLockChange = function () {
        self.pointerLocked = document.pointerLockElement === self.canvas;
        // Escape exits pointer lock at browser level; open Settings on that first press.
        if (!self.pointerLocked && self.enabled && window.__naixbox && window.__naixbox.game &&
            window.__naixbox.game.state === STATES.PLAYING) {
          window.__naixbox.game.handleEscape();
        }
      };
      this._onCanvasClick = function (e) {
        if (!self.enabled) return;
        if (self.touchMode) return;
        if (!self.pointerLocked && self.canvas.requestPointerLock) self.canvas.requestPointerLock();
      };

      this._onTouchStart = function (e) {
        if (!self.enabled) return;
        self.touchMode = true;
        if (e.cancelable) e.preventDefault();
        const rect = self.canvas.getBoundingClientRect();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const x = t.clientX - rect.left;
          const y = t.clientY - rect.top;
          self._aimPoint = { x: (x / rect.width) * 2 - 1, y: -(y / rect.height) * 2 + 1 };
          const half = rect.width / 2;
          if (x < half && self._moveTouchId === null) {
            self._moveTouchId = t.identifier;
            // Keep the movement pad anchored in the lower-left, like a game controller.
            const padX = Math.min(112, rect.width * 0.19);
            const padY = rect.height - 112;
            self._moveTouchStart.x = padX;
            self._moveTouchStart.y = padY;
            self._moveTouchCurrent.x = x;
            self._moveTouchCurrent.y = y;
            self._showJoystick(padX, padY);
          } else if (x >= half && self._lookTouchId === null) {
            self._lookTouchId = t.identifier;
            self._lookPrev[t.identifier] = { x: x, y: y };
          }
        }
      };
      this._onTouchMove = function (e) {
        if (!self.enabled) return;
        if (e.cancelable) e.preventDefault();
        const rect = self.canvas.getBoundingClientRect();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const x = t.clientX - rect.left;
          const y = t.clientY - rect.top;
          if (t.identifier === self._lookTouchId) self._aimPoint = { x: (x / rect.width) * 2 - 1, y: -(y / rect.height) * 2 + 1 };
          if (t.identifier === self._moveTouchId) {
            self._moveTouchCurrent.x = x;
            self._moveTouchCurrent.y = y;
            const dx = x - self._moveTouchStart.x;
            const dy = y - self._moveTouchStart.y;
            const maxDist = 55;
            const dist = Math.sqrt(dx * dx + dy * dy);
            let ndx = dx, ndy = dy;
            if (dist > maxDist) { ndx = dx * maxDist / dist; ndy = dy * maxDist / dist; }
            self._touchMoveX = Math.max(-1, Math.min(1, ndx / maxDist));
            self._touchMoveZ = Math.max(-1, Math.min(1, ndy / maxDist));
            self._updateJoystickKnob(ndx, ndy);
          } else if (t.identifier === self._lookTouchId) {
            const prev = self._lookPrev[t.identifier];
            if (prev) {
              self._lookDX += (x - prev.x) * 1.5;
              self._lookDY += (y - prev.y) * 1.5;
            }
            self._lookPrev[t.identifier] = { x: x, y: y };
          }
        }
      };
      this._onTouchEnd = function (e) {
        if (!self.enabled) return;
        if (e.cancelable) e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === self._moveTouchId) {
            self._moveTouchId = null;
            self._touchMoveX = 0;
            self._touchMoveZ = 0;
            self._hideJoystick();
          } else if (t.identifier === self._lookTouchId) {
            self._lookTouchId = null;
            delete self._lookPrev[t.identifier];
          }
        }
      };

      window.addEventListener("keydown", this._onKeyDown);
      window.addEventListener("keyup", this._onKeyUp);
      window.addEventListener("mousemove", this._onMouseMove);
      window.addEventListener("mousedown", this._onMouseDown);
      window.addEventListener("mouseup", this._onMouseUp);
      window.addEventListener("contextmenu", this._onContextMenu);
      document.addEventListener("pointerlockchange", this._onPointerLockChange);
      this.canvas.addEventListener("click", this._onCanvasClick);
      this.canvas.addEventListener("touchstart", this._onTouchStart, { passive: false });
      this.canvas.addEventListener("touchmove", this._onTouchMove, { passive: false });
      this.canvas.addEventListener("touchend", this._onTouchEnd, { passive: false });
      this.canvas.addEventListener("touchcancel", this._onTouchEnd, { passive: false });
    }

    _showJoystick(x, y) {
      const base = document.getElementById("joy-base");
      if (!base) return;
      const canvasRect = this.canvas.getBoundingClientRect();
      const hud = document.getElementById("hud");
      if (!hud) return;
      const hudRect = hud.getBoundingClientRect();
      base.style.left = (canvasRect.left - hudRect.left + x) + "px";
      base.style.top = (canvasRect.top - hudRect.top + y) + "px";
      base.classList.add("active");
    }
    _hideJoystick() {
      const base = document.getElementById("joy-base");
      if (base) base.classList.remove("active");
      const knob = document.getElementById("joy-knob");
      if (knob) { knob.style.left = "50%"; knob.style.top = "50%"; }
    }
    _updateJoystickKnob(dx, dy) {
      const knob = document.getElementById("joy-knob");
      if (!knob) return;
      knob.style.left = (50 + dx * 0.6) + "%";
      knob.style.top = (50 + dy * 0.6) + "%";
    }

    setTouchButtonHandlers() {
      const breakBtn = document.getElementById("touch-break");
      const placeBtn = document.getElementById("touch-place");
      const jumpBtn = document.getElementById("touch-jump");
      const sprintBtn = document.getElementById("touch-sprint");
      const crouchBtn = document.getElementById("touch-crouch");
      const self = this;
      const hold = (el, down, up) => {
        if (!el) return;
        el.addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); down(); el.classList.add("held"); if (el.setPointerCapture) el.setPointerCapture(e.pointerId); });
        const release = function (e) { if (e) e.preventDefault(); up(); el.classList.remove("held"); };
        el.addEventListener("pointerup", release); el.addEventListener("pointercancel", release); el.addEventListener("lostpointercapture", release);
      };
      hold(breakBtn, () => { self._breakHeld = true; self.touchMode = true; }, () => { self._breakHeld = false; });
      hold(placeBtn, () => { self._placeRequested = true; self._placeHeld = true; self.touchMode = true; }, () => { self._placeHeld = false; });
      hold(jumpBtn, () => {
        self.touchMode = true; self._jumpHeld = true; self._jumpPressed = true;
        const now = performance.now(); if (now - self._lastJumpAt < 320) self._flightToggle = true; self._lastJumpAt = now;
      }, () => { self._jumpHeld = false; });
      hold(sprintBtn, () => { self.touchMode = true; self._sprintHeld = true; }, () => { self._sprintHeld = false; });
      hold(crouchBtn, () => { self.touchMode = true; if (prefs.crouchToggleEnabled) self._crouchToggled = !self._crouchToggled; else self._crouchHeld = true; }, () => { if (!prefs.crouchToggleEnabled) self._crouchHeld = false; });
    }

    enableTouchUI() {
      const tc = document.getElementById("touch-controls");
      if (tc) tc.classList.add("active");
    }

    consumeInventoryToggle() {
      const v = this._inventoryToggle;
      this._inventoryToggle = false;
      return v;
    }

    setEnabled(v) {
      this.enabled = v;
      if (!v) {
        if (!this._preserveKeysOnDisable) this.keys.clear();
        this._preserveKeysOnDisable = false;
        this._lookDX = 0; this._lookDY = 0;
        this._breakRequested = false; this._placeRequested = false; this._placeHeld = false;
        this._slotSelect = null;
        this._jumpHeld = false; this._jumpPressed = false; this._flightToggle = false;
        this._sprintHeld = false; this._crouchHeld = false; this._crouchToggled = false; this._breakHeld = false;
        this._moveTouchId = null;
        this._lookTouchId = null;
        this._touchMoveX = 0; this._touchMoveZ = 0;
        this._hideJoystick();
        if (this.pointerLocked) document.exitPointerLock();
      }
    }

    consumeIntent(mode) {
      if (!this.enabled) return { moveX: 0, moveZ: 0, jump: false, jumpPressed: false, flightToggle: false, sprint: false, crouch: false, autoJump: prefs.autoJumpEnabled, mode: mode, lookDeltaX: 0, lookDeltaY: 0, breakHeld: false, placeRequested: false, dropRequested: false, placeHeld: false, slotSelect: null, aimPoint: this._aimPoint };
      let moveX = 0, moveZ = 0;
      if (this.touchMode) { moveX = this._touchMoveX; moveZ = this._touchMoveZ; }
      else {
        if (hasBinding("forward", this.keys)) moveZ -= 1;
        if (hasBinding("back", this.keys)) moveZ += 1;
        if (hasBinding("left", this.keys)) moveX -= 1;
        if (hasBinding("right", this.keys)) moveX += 1;
        if (moveX !== 0 && moveZ !== 0) { const inv = 1 / Math.sqrt(2); moveX *= inv; moveZ *= inv; }
      }
      const jump = hasBinding("jump", this.keys) || this._jumpHeld;
      const sprint = hasBinding("sprint", this.keys) || this._sprintHeld;
      const crouch = prefs.crouchToggleEnabled ? (this._crouchToggled || this._crouchHeld) : (hasBinding("crouch", this.keys) || this._crouchHeld);
      const ldx = this._lookDX, ldy = this._lookDY;
      const br = this._breakHeld, pl = this._placeRequested, dr = this._dropRequested, ss = this._slotSelect;
      const jumpPressed = this._jumpPressed, flightToggle = this._flightToggle, cameraCycle = this._cameraCycle;
      const zoom = this._zoomHeld || hasBinding("zoom", this.keys);
      this._lookDX = 0; this._lookDY = 0; this._jumpPressed = false; this._flightToggle = false;
      this._placeRequested = false; this._dropRequested = false; this._slotSelect = null; this._cameraCycle = false;
      return { moveX, moveZ, jump, jumpPressed, flightToggle, cameraCycle, sprint, crouch, zoom, autoJump: prefs.autoJumpEnabled, mode: mode, lookDeltaX: ldx, lookDeltaY: ldy, breakHeld: br, placeRequested: pl, placeHeld: this._placeHeld, dropRequested: dr, slotSelect: ss, aimPoint: this._aimPoint };
    }
  }

  window.__setLabel("Building inventory and interaction");
  window.__setProgress(72);

  const HOTBAR_SLOTS = 10;
  const INVENTORY_SLOTS = 36;

  class Inventory {
    constructor() {
      // Each slot is a block id or null (empty).
      // First HOTBAR_SLOTS are hotbar, next INVENTORY_SLOTS are the 6x6 grid.
      this.slots = new Array(HOTBAR_SLOTS + INVENTORY_SLOTS).fill(null);
      this.counts = new Array(HOTBAR_SLOTS + INVENTORY_SLOTS).fill(0);
      this.durability = new Array(HOTBAR_SLOTS + INVENTORY_SLOTS).fill(0);
      // Both modes begin with an empty inventory; creative blocks come from its catalogue.
      this.setCreativeLoadout();
      this.selected = 0;
      this.onChange = null;
    }

    setCreativeLoadout() {
      this.slots.fill(null); this.counts.fill(0); this.durability.fill(0); this.selected = 0;
      if (this.onChange) this.onChange();
    }

    setSurvivalLoadout() {
      this.slots.fill(null); this.counts.fill(0); this.durability.fill(0); this.selected = 0;
      if (this.onChange) this.onChange();
    }

    getTotalSlots() { return HOTBAR_SLOTS + INVENTORY_SLOTS; }
    getHotbarSlots() { return HOTBAR_SLOTS; }
    getInventorySlots() { return INVENTORY_SLOTS; }

    selectSlot(index) {
      if (index < 0 || index >= HOTBAR_SLOTS) return;
      if (this.selected === index) return;
      this.selected = index;
      if (this.onChange) this.onChange();
    }

    getSelectedBlock() {
      const id = this.slots[this.selected];
      return id === null ? BLOCK.AIR : id;
    }

    setSlot(index, blockId, count = (blockId === null ? 0 : 1)) {
      if (index < 0 || index >= this.slots.length) return;
      this.slots[index] = blockId; this.counts[index] = blockId === null ? 0 : count; this.durability[index] = isToolItem(blockId) ? itemDefinition(blockId).maxDurability : 0;
      if (this.onChange) this.onChange();
    }
    consumeSelected() {
      const i = this.selected;
      if (this.slots[i] === null || this.counts[i] === 0) return false;
      if (this.counts[i] !== Infinity) this.counts[i]--;
      if (this.counts[i] <= 0) { this.slots[i] = null; this.counts[i] = 0; }
      if (this.onChange) this.onChange();
      return true;
    }

    addCreativeBlock(blockId) {
      if (blockId === BLOCK.AIR) return false;
      for (let i = 0; i < this.slots.length; i++) {
        if (this.slots[i] === blockId && this.counts[i] === Infinity) {
          if (i < HOTBAR_SLOTS) this.selectSlot(i);
          else {
            const emptyHotbar = this.slots.findIndex((id, slotIndex) => slotIndex < HOTBAR_SLOTS && id === null);
            if (emptyHotbar !== -1) {
              this.slots[emptyHotbar] = blockId; this.counts[emptyHotbar] = Infinity;
              this.slots[i] = null; this.counts[i] = 0; this.selectSlot(emptyHotbar);
              if (this.onChange) this.onChange();
            }
          }
          return true;
        }
      }
      for (let i = 0; i < this.slots.length; i++) {
        if (this.slots[i] === null) {
          this.slots[i] = blockId; this.counts[i] = Infinity;
          // Newly chosen Creative blocks should become the held item immediately.
          if (i < HOTBAR_SLOTS) this.selectSlot(i);
          else if (this.onChange) this.onChange();
          return true;
        }
      }
      return false;
    }

    addItem(itemId, count = 1) {
      const def = itemDefinition(itemId); if (!def) return false;
      if (def.type === "material") {
        const capacity = this.slots.reduce((sum,id,i) => sum + (id === itemId ? Math.max(0,64-this.counts[i]) : id === null ? 64 : 0),0);
        if (capacity < count) return false;
        let remaining=count;
        for (let i=0;i<this.slots.length && remaining>0;i++) if (this.slots[i] === itemId && this.counts[i] < 64) { const moved=Math.min(remaining,64-this.counts[i]); this.counts[i]+=moved; remaining-=moved; }
        while (remaining>0) { const i=this.slots.findIndex(id=>id===null); const moved=Math.min(64,remaining); this.slots[i]=itemId; this.counts[i]=moved; remaining-=moved; }
      } else {
        const index = this.slots.findIndex(id => id === null); if (index < 0) return false;
        this.slots[index] = itemId; this.counts[index] = 1; this.durability[index] = def.maxDurability || 0;
      }
      if (this.onChange) this.onChange(); return true;
    }
    countItem(itemId) { return this.slots.reduce((sum,id,i) => sum + (id === itemId ? (this.counts[i] === Infinity ? 999999 : this.counts[i]) : 0), 0); }
    hasIngredients(ingredients) { return Object.entries(ingredients).every(([id,count]) => this.countItem(Number(id)) >= count); }
    consumeIngredients(ingredients) {
      if (!this.hasIngredients(ingredients)) return false;
      for (const [rawId, rawCount] of Object.entries(ingredients)) {
        let remaining = rawCount, id = Number(rawId);
        for (let i=0;i<this.slots.length && remaining>0;i++) if (this.slots[i] === id) {
          if (this.counts[i] === Infinity) continue;
          const take = Math.min(remaining,this.counts[i]); this.counts[i]-=take; remaining-=take;
          if (this.counts[i] <= 0) { this.slots[i]=null; this.counts[i]=0; this.durability[i]=0; }
        }
      }
      if (this.onChange) this.onChange(); return true;
    }
    damageSelectedTool() {
      const i=this.selected, id=this.slots[i], def=itemDefinition(id);
      if (!def || def.type !== "tool") return;
      this.durability[i] = Math.max(0,(this.durability[i] || def.maxDurability)-1);
      if (this.durability[i] <= 0) { this.slots[i]=null; this.counts[i]=0; this.durability[i]=0; }
      if (this.onChange) this.onChange();
    }

    // Survival stacks blocks by type and increments their visible count.
    addBlock(blockId, count = 1) {
      if (blockId === BLOCK.AIR || blockId > BLOCK.WATER) return false;
      const capacity = this.slots.reduce((sum,id,i) => sum + (id === blockId ? Math.max(0,64-this.counts[i]) : id === null ? 64 : 0),0);
      if (capacity < count) return false;
      let remaining = count;
      for (let i = 0; i < this.slots.length && remaining > 0; i++) if (this.slots[i] === blockId && this.counts[i] < 64) {
        const moved = Math.min(remaining, 64 - this.counts[i]); this.counts[i] += moved; remaining -= moved;
      }
      while (remaining > 0) {
        const i = this.slots.findIndex(id => id === null);
        const moved = Math.min(64, remaining); this.slots[i] = blockId; this.counts[i] = moved; remaining -= moved;
      }
      if (this.onChange) this.onChange(); return true;
    }
  }

  const RECIPES = [
    { name: "Oak Planks", output: BLOCK.PLANKS, amount: 4, ingredients: { [BLOCK.WOOD]: 1 }, station: "inventory", pattern: ["L"] },
    { name: "Sticks", output: ITEM.STICK, amount: 4, ingredients: { [BLOCK.PLANKS]: 2 }, station: "inventory", pattern: ["P","P"] },
    { name: "Crafting Table", output: BLOCK.CRAFTING_TABLE, amount: 1, ingredients: { [BLOCK.PLANKS]: 4 }, station: "inventory", pattern: ["PP","PP"] },
    { name: "Chest", output: BLOCK.CHEST, amount: 1, ingredients: { [BLOCK.PLANKS]: 8 }, station: "inventory", pattern: ["PPP","P P","PPP"] },
    { name: "Oak Door", output: BLOCK.OAK_DOOR, amount: 3, ingredients: { [BLOCK.PLANKS]: 6 }, station: "table", pattern: ["PP","PP","PP"] },
    { name: "Oak Ladder", output: BLOCK.OAK_LADDER, amount: 3, ingredients: { [ITEM.STICK]: 7 }, station: "table", pattern: ["S S","SSS","S S"] },
    { name: "Oak Trapdoor", output: BLOCK.OAK_TRAPDOOR, amount: 2, ingredients: { [BLOCK.PLANKS]: 6 }, station: "table", pattern: ["PPP","PPP"] },
    ...[
      ["Pickaxe", ITEM.WOOD_PICKAXE, ITEM.STONE_PICKAXE, ["MMM"," S "," S "], 3,2],
      ["Axe", ITEM.WOOD_AXE, ITEM.STONE_AXE, ["MM ","MS "," S "], 3,2],
      ["Sword", ITEM.WOOD_SWORD, ITEM.STONE_SWORD, [" M "," M "," S "], 2,1],
      ["Shovel", ITEM.WOOD_SHOVEL, ITEM.STONE_SHOVEL, [" M "," S "," S "], 1,2],
      ["Hoe", ITEM.WOOD_HOE, ITEM.STONE_HOE, ["MM "," S "," S "], 2,2]
    ].flatMap(([name,wood,stone,pattern,materials,sticks]) => [
      { name: "Wooden " + name, output: wood, amount: 1, ingredients: { [BLOCK.PLANKS]: materials, [ITEM.STICK]: sticks }, station: "table", pattern },
      { name: "Stone " + name, output: stone, amount: 1, ingredients: { [BLOCK.COBBLESTONE]: materials, [ITEM.STICK]: sticks }, station: "table", pattern }
    ])
  ];

  const MAX_REACH = 6.0;
  class Interaction {
    constructor(scene, camera, world) {
      this.scene = scene; this.camera = camera; this.world = world;
      this.hit = null;
      const geo = new THREE.BoxGeometry(1.002, 1.002, 1.002);
      const edges = new THREE.EdgesGeometry(geo);
      const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
      this.highlight = new THREE.LineSegments(edges, mat);
      this.highlight.visible = false;
      this._highlightGeoBase = geo; this._highlightGeoEdges = edges; this._highlightMat = mat;
      this.scene.add(this.highlight);
      this._dir = new THREE.Vector3();
      this._raycaster = new THREE.Raycaster();
      this._screenPoint = new THREE.Vector2(0, 0);
    }
    update(aimPoint) {
      this.hit = this._raycast(aimPoint);
      if (this.hit) {
        this.highlight.visible = true;
        const box=this.hit.box || [0,0,0,16,16,16];
        const sx=(box[3]-box[0])/16, sy=(box[4]-box[1])/16, sz=(box[5]-box[2])/16;
        this.highlight.scale.set(sx,sy,sz);
        this.highlight.position.set(this.hit.x+(box[0]+box[3])/32,this.hit.y+(box[1]+box[4])/32,this.hit.z+(box[2]+box[5])/32);
      } else this.highlight.visible = false;
    }
    _raycast(aimPoint) {
      const point=aimPoint||{x:0,y:0};
      this._screenPoint.set(point.x||0,point.y||0);
      this._raycaster.setFromCamera(this._screenPoint,this.camera);
      const origin=this._raycaster.ray.origin,dir=this._raycaster.ray.direction;
      let x=Math.floor(origin.x),y=Math.floor(origin.y),z=Math.floor(origin.z);
      const stepX=dir.x>0?1:-1,stepY=dir.y>0?1:-1,stepZ=dir.z>0?1:-1;
      const tDX=Math.abs(1/dir.x),tDY=Math.abs(1/dir.y),tDZ=Math.abs(1/dir.z);
      let tMX=dir.x===0?Infinity:((dir.x>0?x+1-origin.x:origin.x-x)*tDX);
      let tMY=dir.y===0?Infinity:((dir.y>0?y+1-origin.y:origin.y-y)*tDY);
      let tMZ=dir.z===0?Infinity:((dir.z>0?z+1-origin.z:origin.z-z)*tDZ);
      let t=0;
      while(t<MAX_REACH) {
        const id=this.world.getBlock(x,y,z);
        if(id!==BLOCK.AIR) {
          const boxes=getBlockShapeBoxes(id,this.world.getBlockState(x,y,z),"render");
          let nearest=null;
          for(const box of boxes) {
            const lo=[x+box[0]/16,y+box[1]/16,z+box[2]/16];
            const hi=[x+box[3]/16,y+box[4]/16,z+box[5]/16];
            let near=-Infinity,far=Infinity,normal={x:0,y:0,z:0};
            const origins=[origin.x,origin.y,origin.z],dirs=[dir.x,dir.y,dir.z];
            for(let axis=0;axis<3;axis++) {
              if(Math.abs(dirs[axis])<1e-9) { if(origins[axis]<lo[axis]||origins[axis]>hi[axis]){near=Infinity;break;} continue; }
              let a=(lo[axis]-origins[axis])/dirs[axis],b=(hi[axis]-origins[axis])/dirs[axis];
              let sign=-Math.sign(dirs[axis]);
              if(a>b){const tmp=a;a=b;b=tmp;}
              if(a>near){near=a;normal={x:0,y:0,z:0};if(axis===0)normal.x=sign;else if(axis===1)normal.y=sign;else normal.z=sign;}
              far=Math.min(far,b);
              if(near>far){near=Infinity;break;}
            }
            const distance=near>=0?near:far;
            if(Number.isFinite(distance)&&distance>=0&&distance<=MAX_REACH&&(!nearest||distance<nearest.distance))
              nearest={distance,box,nx:normal.x,ny:normal.y,nz:normal.z};
          }
          if(nearest)return {x,y,z,nx:nearest.nx,ny:nearest.ny,nz:nearest.nz,box:nearest.box,distance:nearest.distance};
        }
        if(tMX<tMY&&tMX<tMZ){x+=stepX;t=tMX;tMX+=tDX;}
        else if(tMY<tMZ){y+=stepY;t=tMY;tMY+=tDY;}
        else{z+=stepZ;t=tMZ;tMZ+=tDZ;}
      }
      return null;
    }
    tryInteract() {
      if (!this.hit) return false;
      return this.world.toggleBlockState(this.hit.x, this.hit.y, this.hit.z);
    }
    tryBreak(mode) {
      if (!this.hit) return false;
      const blockId = this.world.getBlock(this.hit.x, this.hit.y, this.hit.z);
      const def = getBlockDef(blockId);
      if (!def.breakable || (mode === "survival" && !def.survivalBreakable)) return false;
      if (blockId === BLOCK.OAK_DOOR) {
        const state = this.world.getBlockState(this.hit.x, this.hit.y, this.hit.z);
        const otherY = state.half === "upper" ? this.hit.y - 1 : this.hit.y + 1;
        this.world.setBlock(this.hit.x, otherY, this.hit.z, BLOCK.AIR);
      }
      if (!this.world.setBlock(this.hit.x, this.hit.y, this.hit.z, BLOCK.AIR)) return false;
      return { broken: true, blockId, x: this.hit.x, y: this.hit.y, z: this.hit.z };
    }
    tryPlace(blockId) {
      if (!this.hit) return false;
      const isSapling = blockId === BLOCK.OAK_SAPLING || blockId === BLOCK.GIANT_OAK_SAPLING;
      if (!(blockId >= BLOCK.STONE && blockId <= BLOCK.WATER) && !isSapling) return false;
      const px = this.hit.x + this.hit.nx, py = this.hit.y + this.hit.ny, pz = this.hit.z + this.hit.nz;
      if (!this.world.isInsideWorld(px, py, pz)) return false;
      if (this.world.getBlock(px, py, pz) !== BLOCK.AIR) return false;
      if (isSapling) {
        const soil = this.world.getBlock(px, py - 1, pz);
        if (soil !== BLOCK.GRASS && soil !== BLOCK.DIRT) return false;
      }
      if (blockId === BLOCK.OAK_DOOR) {
        if (py + 1 > this.world.maxY || this.world.getBlock(px, py + 1, pz) !== BLOCK.AIR) return false;
        if (this._intersectsPlayer(px, py, pz) || this._intersectsPlayer(px, py + 1, pz)) return false;
        const face = this.hit.nx !== 0 ? (this.hit.nx > 0 ? "px" : "nx") : (this.hit.nz !== 0 ? (this.hit.nz > 0 ? "pz" : "nz") : "pz");
        const state = { open: false, face, hinge: "left", half: "lower" };
        this.world.setBlock(px, py, pz, blockId);
        this.world.setBlockState(px, py, pz, state);
        this.world.setBlock(px, py + 1, pz, blockId);
        this.world.setBlockState(px, py + 1, pz, { ...state, half: "upper" });
        return true;
      }
      if (this._intersectsPlayer(px, py, pz)) return false;
      this.world.setBlock(px, py, pz, blockId);
      if (blockId === BLOCK.OAK_LADDER) {
        const face = this.hit.nx !== 0 ? (this.hit.nx > 0 ? "px" : "nx") : (this.hit.nz !== 0 ? (this.hit.nz > 0 ? "pz" : "nz") : "pz");
        this.world.setBlockState(px, py, pz, { face });
      } else if (blockId === BLOCK.OAK_TRAPDOOR) {
        const face = this.hit.nx ? (this.hit.nx > 0 ? "px" : "nx") :
          this.hit.nz ? (this.hit.nz > 0 ? "pz" : "nz") :
          this.hit.ny > 0 ? "py" : "ny";
        this.world.setBlockState(px, py, pz, { open: false, top: this.hit.ny < 0, face, hinge: "top" });
      }
      return true;
    }
    _intersectsPlayer(bx, by, bz) {
      const p = this._playerFeet;
      if (!p) return false;
      const pxMin = p.x - PLAYER_BOX.width / 2, pxMax = p.x + PLAYER_BOX.width / 2;
      const pyMin = p.y, pyMax = p.y + PLAYER_BOX.height;
      const pzMin = p.z - PLAYER_BOX.width / 2, pzMax = p.z + PLAYER_BOX.width / 2;
      return pxMin < bx + 1 && pxMax > bx && pyMin < by + 1 && pyMax > by && pzMin < bz + 1 && pzMax > bz;
    }
    setPlayerFeet(f) { this._playerFeet = f; }
  }

  window.__setLabel("Building engine");
  window.__setProgress(80);

  class DropManager {
    constructor(scene, world) { this.scene = scene; this.world = world; this.items = []; this.geometry = new THREE.BoxGeometry(0.28, 0.28, 0.28); }
    spawn(blockId, x, y, z, restoredCenterY = null) {
      const itemDef = itemDefinition(blockId);
      const def = itemDef || getBlockDef(blockId);
      const material = new THREE.MeshLambertMaterial({ color: def.color ?? getBlockDef(blockId).color });
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.position.set(x + 0.5, restoredCenterY === null ? y + 0.72 : restoredCenterY, z + 0.5);
      mesh.rotation.set(Math.random() * 0.35, Math.random() * Math.PI * 2, Math.random() * 0.35);
      this.scene.add(mesh);
      this.items.push({ blockId, mesh, born: performance.now(), velocityY: 1.8 + Math.random() * 0.8, settled: false, material });
    }
    exportItems() {
      const now = performance.now();
      return this.items.map(item => ({ blockId: item.blockId, x: item.mesh.position.x - 0.5, y: item.mesh.position.y - 0.72, z: item.mesh.position.z - 0.5, centerY: item.mesh.position.y, settled: !!item.settled, remainingMs: Math.max(0, 300000 - (now - item.born)) })).filter(item => item.remainingMs > 0);
    }
    restoreItems(saved) {
      if (!Array.isArray(saved)) return;
      for (const item of saved) {
        if (!item || !Number.isFinite(item.blockId) || !Number.isFinite(item.x) || !Number.isFinite(item.y) || !Number.isFinite(item.z)) continue;
        const remaining = Math.max(0, Math.min(300000, Number(item.remainingMs) || 0));
        if (!remaining) continue;
        this.spawn(item.blockId, item.x, item.y, item.z, Number.isFinite(item.centerY) ? item.centerY : null);
        this.items[this.items.length - 1].born = performance.now() - (300000 - remaining);
        if (item.settled) { this.items[this.items.length - 1].settled = true; this.items[this.items.length - 1].velocityY = 0; }
      }
    }
    update(dt, player, inventory) {
      const now = performance.now();
      for (let i = this.items.length - 1; i >= 0; i--) {
        const item = this.items[i];
        if (now - item.born >= 300000) { this._remove(i); continue; }
        if (!item.settled) {
          item.velocityY -= 18 * dt;
          item.mesh.position.y += item.velocityY * dt;
          const bx = Math.floor(item.mesh.position.x);
          const bz = Math.floor(item.mesh.position.z);
          const bottom = item.mesh.position.y - 0.14;
          const by = Math.floor(bottom);
          if (item.velocityY <= 0 && this.world && this.world.isSolid(bx, by, bz)) {
            item.mesh.position.y = by + 1 + 0.14;
            item.velocityY = 0;
            item.settled = true;
          }
        }
        item.mesh.rotation.y += dt * (item.settled ? 0.45 : 1.65);
        item.mesh.rotation.x += dt * (item.settled ? 0.04 : 0.22);
        const dx = item.mesh.position.x - player.x;
        const dy = item.mesh.position.y - (player.y + 0.8);
        const dz = item.mesh.position.z - player.z;
        if (dx * dx + dy * dy + dz * dz < 2.25) {
          const collected = itemDefinition(item.blockId) ? inventory.addItem(item.blockId) : inventory.addBlock(item.blockId);
          if (collected) this._remove(i);
        }
      }
    }
    _remove(index) {
      const item = this.items[index];
      this.scene.remove(item.mesh);
      item.material.dispose();
      this.items.splice(index, 1);
    }
    clear() { while (this.items.length) this._remove(this.items.length - 1); }
  }

  // Keep expensive terrain work from stacking up on low-power devices.
  // At most one chunk creation OR one mesh rebuild is started per frame.
  const MAX_REBUILDS_PER_FRAME = 1;
  const MAX_CHUNK_CREATES_PER_FRAME = 1;

  class Engine {
    constructor(canvas) {
      this.canvas = canvas;
      this.clock = new THREE.Clock();
      this.frameCount = 0; this.fpsAccum = 0; this.fps = 0;
      this.running = false; this.onFrame = null;
      this.world = new World();
      this._chunkMeshes = new Map();
      this._chunkWaterMeshes = new Map();
      this._chunkWorkFrame = 0;
      this._chunkMaterial = new THREE.MeshLambertMaterial({ map: BLOCK_ATLAS, vertexColors: true });
      this._waterMaterial = new THREE.MeshLambertMaterial({ map: BLOCK_ATLAS, vertexColors: true, transparent: true, opacity: 0.48, depthWrite: false });
      this.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: "low-power" });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.setClearColor(0x8fb8de, 1);
      this.scene = new THREE.Scene();
      this.drops = new DropManager(this.scene, this.world);
      this.scene.fog = new THREE.Fog(0x8fb8de, 40, 150);
      this.camera = new THREE.PerspectiveCamera(settings.graphics.fov, 1, settings.graphics.near, settings.graphics.far);
      const hemi = new THREE.HemisphereLight(0xffffff, 0x334455, 0.9); this.scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(40, 80, 20); this.scene.add(sun);
      const amb = new THREE.AmbientLight(0xffffff, 0.25); this.scene.add(amb);
      const self = this;
      this._resize = function () {
        const w = window.innerWidth, h = window.innerHeight;
        self.renderer.setSize(w, h, false);
        self.camera.aspect = w / h;
        self.camera.updateProjectionMatrix();
      };
      window.addEventListener("resize", this._resize);
      this._resize();
    }
    setPlayerBlockPosition(x, z) { this.world.setPlayerBlockPosition(x, z); }
    replaceWorld(world) {
      for (const mesh of this._chunkMeshes.values()) {
        this.scene.remove(mesh);
        if (mesh.geometry) mesh.geometry.dispose();
      }
      for (const mesh of this._chunkWaterMeshes.values()) {
        this.scene.remove(mesh);
        if (mesh.geometry) mesh.geometry.dispose();
      }
      this._chunkMeshes.clear();
      this._chunkWaterMeshes.clear();
      this.drops.clear();
      this.world = world;
      this.drops.world = world;
      this._chunkWorkFrame = 0;
      this._preloading = false;
    }
    _rebuildChunk(cx, cz, chunk) {
      const key = cx + "," + cz;
      if (chunk.geometry) {
        if (chunk.geometry.solid) chunk.geometry.solid.dispose();
        if (chunk.geometry.water) chunk.geometry.water.dispose();
      }
      const geometries = chunk.buildGeometry(this.world);
      chunk.geometry = geometries;
      let mesh = this._chunkMeshes.get(key);
      if (!mesh) {
        mesh = new THREE.Mesh(geometries.solid, this._chunkMaterial);
        mesh.frustumCulled = true;
        this.scene.add(mesh);
        this._chunkMeshes.set(key, mesh);
      } else mesh.geometry = geometries.solid;
      let waterMesh = this._chunkWaterMeshes.get(key);
      if (geometries.water.getAttribute("position").count) {
        if (!waterMesh) {
          waterMesh = new THREE.Mesh(geometries.water, this._waterMaterial);
          waterMesh.frustumCulled = true;
          waterMesh.renderOrder = 2;
          this.scene.add(waterMesh);
          this._chunkWaterMeshes.set(key, waterMesh);
        } else waterMesh.geometry = geometries.water;
      } else if (waterMesh) {
        this.scene.remove(waterMesh);
        if (waterMesh.geometry) waterMesh.geometry.dispose();
        this._chunkWaterMeshes.delete(key);
        geometries.water.dispose();
      }
      chunk.dirty = false;
    }
    _pruneUnloaded() {
      for (const key of Array.from(this._chunkMeshes.keys())) {
        const parts = key.split(",");
        const cx = parseInt(parts[0], 10); const cz = parseInt(parts[1], 10);
        if (!this.world.getChunk(cx, cz)) {
          const mesh = this._chunkMeshes.get(key);
          if (mesh) { this.scene.remove(mesh); if (mesh.geometry) mesh.geometry.dispose(); }
          const waterMesh = this._chunkWaterMeshes.get(key);
          if (waterMesh) { this.scene.remove(waterMesh); if (waterMesh.geometry) waterMesh.geometry.dispose(); }
          this._chunkMeshes.delete(key);
          this._chunkWaterMeshes.delete(key);
        }
      }
    }
    _processChunkWork() {
      if (this._preloading) return;
      this._chunkWorkFrame++;
      // Alternate generation and meshing so a frame never pays for both.
      const rebuildFirst = (this._chunkWorkFrame % 2) === 0;
      if (rebuildFirst) {
        const dirty = this.world.takeDirtyChunks(MAX_REBUILDS_PER_FRAME);
        if (dirty.length) {
          const e = dirty[0];
          this._rebuildChunk(e.cx, e.cz, e.chunk);
        } else {
          this.world.processPendingChunkQueue(MAX_CHUNK_CREATES_PER_FRAME);
        }
      } else {
        const created = this.world.processPendingChunkQueue(MAX_CHUNK_CREATES_PER_FRAME);
        if (!created) {
          const dirty = this.world.takeDirtyChunks(MAX_REBUILDS_PER_FRAME);
          if (dirty.length) {
            const e = dirty[0];
            this._rebuildChunk(e.cx, e.cz, e.chunk);
          }
        }
      }
      this._pruneUnloaded();
    }
    async preloadRenderDistance(onProgress) {
      this._preloading = true;
      const radius = this.world.renderDistanceChunks;
      const total = (radius * 2 + 1) * (radius * 2 + 1);
      let created = 0, meshed = 0;
      const yieldFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
      try {
        while (this.world._pendingChunkQueue.length || this.world._dirtyChunks.size) {
          if (this.world._pendingChunkQueue.length) {
            created += this.world.processPendingChunkQueue(1);
            if (onProgress) onProgress(created, meshed, total, "Generating terrain");
            await yieldFrame();
          }
          const dirty = this.world.takeDirtyChunks(1);
          if (dirty.length) {
            const entry = dirty[0];
            this._rebuildChunk(entry.cx, entry.cz, entry.chunk);
            meshed++;
            if (onProgress) onProgress(created, meshed, total, "Building world meshes");
            await yieldFrame();
          }
        }
        // Neighbor chunks can mark already-built chunks dirty as they arrive.
        while (this.world._dirtyChunks.size) {
          const dirty = this.world.takeDirtyChunks(1);
          if (!dirty.length) break;
          const entry = dirty[0];
          this._rebuildChunk(entry.cx, entry.cz, entry.chunk);
          meshed++;
          if (onProgress) onProgress(created, meshed, total, "Finishing nearby chunks");
          await yieldFrame();
        }
        if (onProgress) onProgress(total, total, total, "World ready");
      } finally {
        this._preloading = false;
      }
    }
    startLoop() {
      if (this.running) return;
      this.running = true;
      this.clock.start();
      const self = this;
      requestAnimationFrame(function () { self._tick(); });
    }
    _tick() {
      if (!this.running) return;
      const self = this;
      requestAnimationFrame(function () { self._tick(); });
      const dt = Math.min(this.clock.getDelta(), 0.1);
      this._processChunkWork();
      if (this.onFrame) this.onFrame({ dt, engine: this });
      this.renderer.render(this.scene, this.camera);
      this.frameCount += 1;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.5) {
        this.fps = Math.round(this.frameCount / this.fpsAccum);
        this.frameCount = 0; this.fpsAccum = 0;
      }
    }
  }

  window.__setLabel("Wiring game");
  window.__setProgress(88);

  const STATES = { LOADING: "loading", MENU: "menu", PLAYING: "playing", PAUSED: "paused", ERROR: "error" };
  const SPAWN_X = 8;
  const SPAWN_Z = 8;

  const game = {
    state: STATES.LOADING,
    mode: "survival",
    engine: null, input: null, player: null, physics: null,
    cameraController: null, characterModel: null, characterPreview: null, inventory: null, interaction: null,
    _labelTimeout: null,
    _inventoryOpen: false,
    hunger: 100,
    health: 100,
    _hungerTick: 0,
    _isEatingApple: false,
    _eatingElapsed: 0,
    _eatingDuration: 2.2,
    _heldBlockId: null,
    _heldBlockCount: 0,
    _heldFromSlot: null,
    chests: {},
    _openChestKey: null,
    worlds: [], selectedWorldId: null, currentWorldId: null, currentWorldName: "",
    uploadedBackup: null, autosaveEnabled: true, thumbnailEnabled: false,
    _saveTimer: null, _lastPositionSave: 0, _menuPreviewActive: false,
    playerName: "Player",
    el: {},
    boot() {
      this.el = {
        loadingScreen: document.getElementById("loading-screen"),
        loadingFill: document.getElementById("loading-fill"),
        loadingLabel: document.getElementById("loading-label"),
        worldLoading: document.getElementById("world-loading-screen"),
        worldLoadingFill: document.getElementById("world-loading-fill"),
        worldLoadingLabel: document.getElementById("world-loading-label"),
        worldLoadingCount: document.getElementById("world-loading-count"),
        menuScreen: document.getElementById("menu-screen"),
        hud: document.getElementById("hud"),
        stats: document.getElementById("stats"),
        stateLabel: document.getElementById("state-label"),
        seedLabel: document.getElementById("seed-label"),
        coordinates: document.getElementById("coordinates"),
        gameNametag: document.getElementById("game-nametag"),
        breakProgressFill: document.getElementById("break-progress-fill"),
        healthFill: document.getElementById("health-fill"),
        healthValue: document.getElementById("health-value"),
        hungerFill: document.getElementById("hunger-fill"),
        hungerValue: document.getElementById("hunger-value"),
        eatProgress: document.getElementById("eat-progress"),
        eatProgressFill: document.getElementById("eat-progress-fill"),
        errorOverlay: document.getElementById("error-overlay"),
        errorText: document.getElementById("error-text"),
        createWorld: document.getElementById("create-world-button"),
        worldList: document.getElementById("world-list"),
        worldDrop: document.getElementById("world-drop-zone"),
        selectedWorldDetails: document.getElementById("selected-world-details"),
        playWorld: document.getElementById("play-world-button"),
        uploadBackup: document.getElementById("backup-file-input"),
        backupStatus: document.getElementById("backup-status"),
        createModal: document.getElementById("create-world-modal"),
        createName: document.getElementById("create-world-name"),
        createSeed: document.getElementById("create-world-seed"),
        createMode: document.getElementById("create-world-mode"),
        createConfirm: document.getElementById("create-world-confirm"),
        createCancel: document.getElementById("create-world-cancel"),
        conflictModal: document.getElementById("world-conflict-modal"),
        conflictText: document.getElementById("world-conflict-text"),
        conflictLocal: document.getElementById("conflict-keep-local"),
        conflictBackup: document.getElementById("conflict-use-backup"),
        conflictCancel: document.getElementById("conflict-cancel"),
        playerName: document.getElementById("player-name-tag"),
        playerNameInput: document.getElementById("player-name-input"),
        menuCharacterPreview: document.getElementById("character-preview"),
        autosave: document.getElementById("setting-autosave"),
        thumbnails: document.getElementById("setting-thumbnails"),
        exportWorld: document.getElementById("export-world-button"),
        downloadWorldBackup: document.getElementById("download-world-backup-button"),
        exportWorldCode: document.getElementById("world-export-code"),
        copyWorldCode: document.getElementById("copy-world-code-button"),
        importWorldCode: document.getElementById("world-import-code"),
        importWorldCodeButton: document.getElementById("import-world-code-button"),
        worldCodeStatus: document.getElementById("world-code-status"),
        worldImportStatus: document.getElementById("world-import-status"),
        gameSettingsSection: document.getElementById("game-settings-section"),
        worldStorageStatus: document.getElementById("world-storage-status"),
        canvas: document.getElementById("game-canvas"),
        hotbar: document.getElementById("hotbar"),
        blockLabel: document.getElementById("block-label"),
        inventoryBackdrop: document.getElementById("inventory-backdrop"),
        inventoryPanel: document.getElementById("inventory-panel"),
        inventoryGrid: document.getElementById("inventory-grid"),
        chestStorage: document.getElementById("chest-storage"),
        chestGrid: document.getElementById("chest-grid"),
        chestTitle: document.getElementById("chest-title"),
        inventoryHotbar: document.getElementById("inventory-hotbar"),
        creativeCatalog: document.getElementById("creative-catalog"),
        creativeSearch: document.getElementById("creative-search"),
        creativeBlockList: document.getElementById("creative-block-list"),
        recipeList: document.getElementById("crafting-recipe-list"),
        craftingDetails: document.getElementById("crafting-details"),
        craftingTitle: document.getElementById("crafting-title"),
        bodyType: document.getElementById("player-body-type"),
        inventoryClose: document.getElementById("inventory-close"),
        heldItem: document.getElementById("held-item"),
        settingsBackdrop: document.getElementById("settings-backdrop"),
        settingsContext: document.getElementById("settings-context"),
        settingsTabs: Array.from(document.querySelectorAll("[data-settings-tab]")),
        settingsPages: { navigate: document.getElementById("settings-page-navigate"), controls: document.getElementById("settings-page-controls"), game: document.getElementById("settings-page-game"), character: document.getElementById("settings-page-character") },
        settingsResume: document.getElementById("settings-resume"),
        skinUpload: document.getElementById("skin-upload-input"),
        skinReset: document.getElementById("skin-reset"),
        skinStatus: document.getElementById("skin-status"),
        characterPreview: document.getElementById("character-preview"),
        settingsClose: document.getElementById("settings-close"),
        settingsMenu: document.getElementById("settings-menu"),
        settingsOpenMenu: document.getElementById("settings-open-menu"),
        keybindList: document.getElementById("keybind-list"),
        mousebindList: document.getElementById("mousebind-list"),
        autoJump: document.getElementById("setting-autojump"),
        crosshair: document.getElementById("setting-crosshair"),
        crouchToggle: document.getElementById("setting-crouch-toggle"),
        crosshairHud: document.getElementById("crosshair"),
        crosshairRow: document.getElementById("crosshair-setting-row"),
        keybindSection: document.getElementById("keybind-section"),
        touchSettings: document.getElementById("touch-settings"),
        touchCamera: document.getElementById("touch-camera")
      };
      const self = this;
      this.el.createWorld.addEventListener("click", function () { self.openCreateWorld(); });
      this.el.createCancel.addEventListener("click", function () { self.closeCreateWorld(); });
      this.el.createConfirm.addEventListener("click", function () { self.createWorldFromForm(); });
      this.el.playWorld.addEventListener("click", function () { self.playSelectedWorld(); });
      this.el.uploadBackup.addEventListener("change", function () { self.handleBackupUpload(); });
      this.el.conflictLocal.addEventListener("click", function () { self.resolveWorldConflict("local"); });
      this.el.conflictBackup.addEventListener("click", function () { self.resolveWorldConflict("backup"); });
      this.el.conflictCancel.addEventListener("click", function () { self.el.conflictModal.classList.add("hidden"); self.uploadedBackup = null; self.refreshWorldList(); });
      this.el.worldDrop.addEventListener("dragover", function (e) { e.preventDefault(); self.el.worldDrop.classList.add("drag-over"); });
      this.el.worldDrop.addEventListener("dragleave", function () { self.el.worldDrop.classList.remove("drag-over"); });
      this.el.worldDrop.addEventListener("drop", function (e) { e.preventDefault(); self.el.worldDrop.classList.remove("drag-over"); const id = e.dataTransfer.getData("text/naix-world-id"); if (id) self.selectWorld(id); });
      this.el.settingsOpenMenu.addEventListener("click", function () { self.openSettings(); });
      this.el.touchSettings.addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); self.openSettings(); });
      this.el.touchCamera.addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); if (self.cameraController) { self.cameraController.cycle(); self.cameraController.update(self.player); self.updateCrosshairVisibility(); } });
      this.el.settingsClose.addEventListener("click", function () { self.closeSettings(); });
      this.el.settingsMenu.addEventListener("click", function () { self.returnToMenu(); });
      this.el.settingsResume.addEventListener("click", function () { self.closeSettings(); });
      this.el.settingsTabs.forEach(function (tab) { tab.addEventListener("click", function () { self.showSettingsTab(tab.dataset.settingsTab); }); });
      this.el.skinUpload.addEventListener("change", function () { self.handleSkinUpload(); });
      this.el.skinReset.addEventListener("click", function () { self.resetPlayerSkin(); });
      this.el.bodyType.value = this.playerBodyType || "wide";
      this.el.bodyType.addEventListener("change", function () { self.setPlayerBodyType(self.el.bodyType.value); });
      document.querySelectorAll("[data-craft-filter]").forEach(function (button) {
        button.addEventListener("click", function () {
          self._craftCategory = button.dataset.craftFilter || "all";
          document.querySelectorAll("[data-craft-filter]").forEach(function (tab) { tab.classList.toggle("active", tab === button); });
          self.refreshCraftingRecipes();
        });
      });
      this.el.autoJump.checked = prefs.autoJumpEnabled;
      this.el.autoJump.addEventListener("change", function () { prefs.autoJumpEnabled = self.el.autoJump.checked; saveSettings(); });
      this.el.crosshair.checked = prefs.mobileCrosshairEnabled;
      this.el.crosshair.addEventListener("change", function () { prefs.mobileCrosshairEnabled = self.el.crosshair.checked; saveSettings(); self.updateCrosshairVisibility(); });
      this.el.crouchToggle.checked = prefs.crouchToggleEnabled;
      this.el.crouchToggle.addEventListener("change", function () { prefs.crouchToggleEnabled = self.el.crouchToggle.checked; if (self.input) { self.input._crouchHeld = false; self.input._crouchToggled = false; } saveSettings(); });
      this.el.autosave.checked = this.autosaveEnabled;
      this.el.autosave.addEventListener("change", function () { self.autosaveEnabled = self.el.autosave.checked; self.saveAppPreferences(); if (self.el.worldStorageStatus) self.el.worldStorageStatus.textContent = self.autosaveEnabled ? "World changes save locally in small batches." : "Autosave is off. Use Export World to keep your latest changes."; if (self.autosaveEnabled && self.currentWorldId && self.hasUnsavedChanges) self.saveCurrentWorld(false); });
      this.el.thumbnails.checked = this.thumbnailEnabled;
      this.el.thumbnails.addEventListener("change", function () { self.thumbnailEnabled = self.el.thumbnails.checked; self.saveAppPreferences(); if (!self.thumbnailEnabled) self.removeStoredThumbnails(); });
      this.el.exportWorld.addEventListener("click", function () { self.exportCurrentWorld(); });
      this.el.downloadWorldBackup.addEventListener("click", function () { self.downloadCurrentWorldBackup(); });
      this.el.copyWorldCode.addEventListener("click", function () { self.copyWorldShareCode(); });
      this.el.importWorldCodeButton.addEventListener("click", function () { self.importWorldFromCode(); });
      this.el.playerNameInput.value = this.playerName;
      this.el.playerNameInput.addEventListener("change", function () { self.playerName = String(self.el.playerNameInput.value || "Player").trim().slice(0, 20) || "Player"; self.el.playerNameInput.value = self.playerName; self.saveAppPreferences(); self.updatePlayerNameTag(); });
      this.el.crosshairRow.classList.toggle("hidden", !IS_TOUCH);
      this.buildKeybindSettings();
      this.el.inventoryClose.addEventListener("click", function () { self._cancelHeldItem(); });
      this.buildChestGrid();
      this.el.creativeSearch.addEventListener("input", function () { self.refreshCreativeCatalog(); });
      this.el.inventoryBackdrop.addEventListener("click", function (e) {
        if (e.target === self.el.inventoryBackdrop) {
          // Clicked on the backdrop, not the panel: cancel held item and close.
          self._cancelHeldItem();
        }
      });
      window.addEventListener("mousemove", function (e) {
        if (self._heldBlockId !== null) {
          self.el.heldItem.style.left = (e.clientX - 22) + "px";
          self.el.heldItem.style.top = (e.clientY - 22) + "px";
        }
      });
      // Releasing a held stack outside the inventory panel drops the entire stack.
      document.addEventListener("pointerup", function (e) {
        if (!self._inventoryOpen || self._heldBlockId === null) return;
        const panel = self.el.inventoryPanel || document.getElementById("inventory-panel");
        if (!panel) return;
        const rect = panel.getBoundingClientRect();
        const releasedInside = e.clientX >= rect.left && e.clientX <= rect.right &&
          e.clientY >= rect.top && e.clientY <= rect.bottom;
        if (!releasedInside) self._dropHeldInventoryStack();
      });
      this.lookHint = document.createElement("div");
      this.lookHint.textContent = "Click to look around";
      this.lookHint.style.position = "absolute";
      this.lookHint.style.bottom = "110px";
      this.lookHint.style.left = "50%";
      this.lookHint.style.transform = "translateX(-50%)";
      this.lookHint.style.fontSize = "12px";
      this.lookHint.style.letterSpacing = "1px";
      this.lookHint.style.textTransform = "uppercase";
      this.lookHint.style.color = "rgba(230,232,236,0.65)";
      this.lookHint.style.pointerEvents = "none";
      this.lookHint.style.display = "none";
      this.el.hud.appendChild(this.lookHint);
      window.addEventListener("beforeunload", function (e) {
        if (self.currentWorldId && self.hasUnsavedChanges && !self.autosaveEnabled) { e.preventDefault(); e.returnValue = ""; }
      });
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "hidden" && self.currentWorldId && self.autosaveEnabled && self.hasUnsavedChanges) self.saveCurrentWorld(false);
      });
    },
    buildKeybindSettings() {
      const labels = {
        forward: "Move forward", back: "Move backward", left: "Move left", right: "Move right",
        jump: "Jump / fly up (double-tap to fly)", sprint: "Sprint", crouch: "Crouch / fly down",
        inventory: "Open inventory", cameraCycle: "Switch camera", zoom: "Zoom (hold)", dropItem: "Drop one item",
        primaryAction: "Primary action (break block)", secondaryAction: "Secondary action (place block)",
        hotbar1: "Hotbar slot 1", hotbar2: "Hotbar slot 2", hotbar3: "Hotbar slot 3",
        hotbar4: "Hotbar slot 4", hotbar5: "Hotbar slot 5", hotbar6: "Hotbar slot 6",
        hotbar7: "Hotbar slot 7", hotbar8: "Hotbar slot 8", hotbar9: "Hotbar slot 9", hotbar10: "Hotbar slot 10"
      };
      this.el.keybindList.innerHTML = "";
      for (const action of Object.keys(labels)) {
        const row = document.createElement("div"); row.className = "setting-row keybind-row";
        const label = document.createElement("span"); label.textContent = labels[action]; row.appendChild(label);
        const controls = document.createElement("div"); controls.className = "keybind-controls";
        keybinds[action].forEach((code, index) => {
          const button = document.createElement("button"); button.type = "button"; button.className = "keybind-button"; button.textContent = this.keyName(code);
          button.title = "Replace " + this.keyName(code);
          button.addEventListener("click", () => {
            button.textContent = "Press a key..."; button.classList.add("waiting");
            const capture = (e) => {
              if (e.code === "Escape") { e.preventDefault(); window.removeEventListener("keydown", capture, true); this.buildKeybindSettings(); return; }
              e.preventDefault(); e.stopPropagation();
              const conflict = Object.keys(keybinds).find(other => other !== action && keybinds[other].includes(e.code));
              if (conflict || keybinds[action].some((v, i) => i !== index && v === e.code)) {
                button.textContent = "Already used"; button.classList.remove("waiting");
                window.removeEventListener("keydown", capture, true); return;
              }
              keybinds[action][index] = e.code; saveSettings();
              window.removeEventListener("keydown", capture, true); this.buildKeybindSettings();
            };
            window.addEventListener("keydown", capture, true);
          });
          controls.appendChild(button);
          if (keybinds[action].length > 1) {
            const remove = document.createElement("button"); remove.type = "button"; remove.className = "keybind-remove"; remove.textContent = "×"; remove.title = "Remove binding";
            remove.addEventListener("click", () => { keybinds[action].splice(index, 1); saveSettings(); this.buildKeybindSettings(); }); controls.appendChild(remove);
          }
        });
        if (keybinds[action].length < 3) {
          const add = document.createElement("button"); add.type = "button"; add.className = "keybind-add"; add.textContent = "+"; add.title = "Add secondary binding";
          add.addEventListener("click", () => {
            add.textContent = "Press key";
            const capture = (e) => {
              if (e.code === "Escape") { e.preventDefault(); window.removeEventListener("keydown", capture, true); this.buildKeybindSettings(); return; }
              e.preventDefault(); e.stopPropagation();
              const conflict = Object.keys(keybinds).find(other => keybinds[other].includes(e.code));
              if (conflict) { add.textContent = "Already used"; window.removeEventListener("keydown", capture, true); return; }
              keybinds[action].push(e.code); saveSettings(); window.removeEventListener("keydown", capture, true); this.buildKeybindSettings();
            };
            window.addEventListener("keydown", capture, true);
          }); controls.appendChild(add);
        }
        row.appendChild(controls); this.el.keybindList.appendChild(row);
      }

      const mouseLabels = { firstAction: "First action (break block)", secondAction: "Second action (place block)" };
      this.el.mousebindList.innerHTML = "";
      for (const action of Object.keys(mouseLabels)) {
        const row = document.createElement("div"); row.className = "setting-row keybind-row";
        const label = document.createElement("span"); label.textContent = mouseLabels[action]; row.appendChild(label);
        const button = document.createElement("button"); button.type = "button"; button.className = "keybind-button";
        button.textContent = this.mouseName(mouseBinds[action]);
        button.addEventListener("click", () => {
          button.textContent = "Click mouse button..."; button.classList.add("waiting");
          const capture = (e) => {
            e.preventDefault(); e.stopPropagation();
            if (e.button > 2) return;
            const other = action === "firstAction" ? "secondAction" : "firstAction";
            if (mouseBinds[other] === e.button) {
              button.textContent = "Already used"; button.classList.remove("waiting");
              window.removeEventListener("mousedown", capture, true); return;
            }
            mouseBinds[action] = e.button; saveSettings();
            window.removeEventListener("mousedown", capture, true); this.buildKeybindSettings();
          };
          window.addEventListener("mousedown", capture, true);
        });
        row.appendChild(button); this.el.mousebindList.appendChild(row);
      }
    },
    mouseName(button) { return ["Left mouse", "Middle mouse", "Right mouse"][button] || "Mouse"; },

    keyName(code) {
      const names = { Space: "Space", ShiftLeft: "Left Shift", ShiftRight: "Right Shift", ControlLeft: "Left Ctrl", ControlRight: "Right Ctrl", AltLeft: "Left Alt", AltRight: "Right Alt", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
      return names[code] || (code || "-").replace(/^Key/, "").replace(/^Digit/, "");
    },
    updateCrosshairVisibility() {
      const thirdPerson = !!(this.cameraController && this.cameraController.mode !== 0);
      if (this.el.crosshairHud) this.el.crosshairHud.classList.toggle("hidden", thirdPerson || (IS_TOUCH && !prefs.mobileCrosshairEnabled));
    },
    showSettingsTab(name) {
      if (!this.el.settingsPages[name]) return;
      Object.keys(this.el.settingsPages).forEach(key => this.el.settingsPages[key].classList.toggle("hidden", key !== name));
      this.el.settingsTabs.forEach(tab => tab.classList.toggle("active", tab.dataset.settingsTab === name));
      this._activeSettingsTab = name;
      if (this.characterPreview) {
        if (name === "character" || this.state === STATES.MENU) this.characterPreview.start();
        else this.characterPreview.stop();
      }
    },
    openSettings() {
      if (this.el.settingsBackdrop.classList.contains("hidden")) {
        this._settingsReturnState = this.state;
        if (this.state === STATES.PLAYING) this.setState(STATES.PAUSED);
        if (this.input) {
          // Preserve keys through the Settings pause; key-up events are ignored while disabled.
          this.input._preserveKeysOnDisable = true;
          this.input.setEnabled(false);
        }
      }
      this.el.settingsContext.textContent = this._settingsReturnState === STATES.MENU ? "MAIN MENU" : "PAUSED";
      this.el.settingsResume.textContent = this._settingsReturnState === STATES.MENU ? "Back to main menu" : "Resume game";
      this.el.settingsMenu.classList.toggle("hidden", this._settingsReturnState === STATES.MENU);
      this.showSettingsTab("navigate");
      this.el.settingsBackdrop.classList.remove("hidden");
    },
    closeSettings() {
      if (this.el.settingsBackdrop.classList.contains("hidden")) return;
      this.el.settingsBackdrop.classList.add("hidden");
      if (this.characterPreview) this.characterPreview.stop();
      if (this._settingsReturnState === STATES.PLAYING || this._settingsReturnState === STATES.PAUSED) this.setState(STATES.PLAYING);
      else this.setState(STATES.MENU);
    },
    setPlayerBodyType(type) {
      this.playerBodyType = type === "slim" ? "slim" : "wide";
      try { localStorage.setItem("naixbox-player-body-type-v1", this.playerBodyType); } catch (_) {}
      if (this.characterModel) this.characterModel.setBodyType(this.playerBodyType);
      if (this.characterPreview) this.characterPreview.setBodyType(this.playerBodyType);
      if (this.el.bodyType) this.el.bodyType.value = this.playerBodyType;
    },
    loadSavedPlayerBodyType() {
      try { this.playerBodyType = localStorage.getItem("naixbox-player-body-type-v1") === "slim" ? "slim" : "wide"; }
      catch (_) { this.playerBodyType = "wide"; }
      if (this.el.bodyType) this.el.bodyType.value = this.playerBodyType;
      if (this.characterModel) this.characterModel.setBodyType(this.playerBodyType);
      if (this.characterPreview) this.characterPreview.setBodyType(this.playerBodyType);
    },
    loadSavedPlayerSkin() {
      let saved = null;
      try { saved = localStorage.getItem("naixbox-player-skin-v1"); } catch (_) {}
      if (saved) this.applyPlayerSkin(saved, false);
    },
    applyPlayerSkin(dataUrl, save) {
      const image = new Image();
      const self = this;
      image.onload = function () {
        if (self.characterModel) self.characterModel.setSkinImage(image);
        if (self.characterPreview) self.characterPreview.setSkinImage(image);
        self.el.skinStatus.textContent = "Skin applied and ready. It is saved on this device.";
        self.el.skinStatus.classList.remove("error");
        if (save) { try { localStorage.setItem("naixbox-player-skin-v1", dataUrl); } catch (_) { self.el.skinStatus.textContent = "Skin applied, but this browser could not save it locally."; self.el.skinStatus.classList.add("error"); } }
      };
      image.onerror = function () { self.el.skinStatus.textContent = "That image could not be loaded as a skin."; self.el.skinStatus.classList.add("error"); };
      image.src = dataUrl;
    },
    handleSkinUpload() {
      const file = this.el.skinUpload.files && this.el.skinUpload.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) { this.el.skinStatus.textContent = "Please choose a PNG smaller than 2 MB."; this.el.skinStatus.classList.add("error"); this.el.skinUpload.value = ""; return; }
      const self = this;
      const reader = new FileReader();
      reader.onload = function () {
        const image = new Image();
        image.onload = function () {
          if (image.width !== 64 || image.height !== 64) { self.el.skinStatus.textContent = "Skin must be exactly 64×64 pixels."; self.el.skinStatus.classList.add("error"); return; }
          self.applyPlayerSkin(reader.result, true);
        };
        image.onerror = function () { self.el.skinStatus.textContent = "Please select a valid PNG skin."; self.el.skinStatus.classList.add("error"); };
        image.src = reader.result;
      };
      reader.onerror = function () { self.el.skinStatus.textContent = "The skin file could not be read."; self.el.skinStatus.classList.add("error"); };
      reader.readAsDataURL(file);
    },
    resetPlayerSkin() {
      try { localStorage.removeItem("naixbox-player-skin-v1"); } catch (_) {}
      if (this.characterModel) this.characterModel.resetSkin();
      if (this.characterPreview) this.characterPreview.resetSkin();
      this.el.skinUpload.value = "";
      this.el.skinStatus.textContent = "Default NAIXBOX character skin restored.";
      this.el.skinStatus.classList.remove("error");
    },
    handleEscape() {
      if (!this.el.settingsBackdrop.classList.contains("hidden")) { this.closeSettings(); return; }
      if (this._inventoryOpen) this.closeInventory();
      this.openSettings();
    },
    async returnToMenu() {
      if (this.currentWorldId && !this.autosaveEnabled && this.hasUnsavedChanges) {
        const shouldLeave = window.confirm("Autosave is off. Your latest world changes have not been exported. Leave without exporting?");
        if (!shouldLeave) return;
      }
      if (this.currentWorldId && this.autosaveEnabled) {
        const saved = await this.saveCurrentWorld(false);
        if (!saved && this.hasUnsavedChanges && !window.confirm("NAIXBOX could not save this world locally. Leave anyway and risk losing recent changes?")) return;
      }
      this.currentWorldId = null; this.currentWorldName = ""; this.hasUnsavedChanges = false;
      this.el.settingsBackdrop.classList.add("hidden");
      if (this.characterPreview) this.characterPreview.stop();
      if (this.input) this.input.setEnabled(false);
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      this.setState(STATES.MENU);
    },
    start() {
      window.__setLabel("Creating engine"); window.__setProgress(90);
      this.engine = new Engine(this.el.canvas);
      window.__setLabel("Creating physics"); window.__setProgress(92);
      this.physics = new Physics(this.engine.world);
      this.player = new Player(this.physics);
      this.physics.onFallDamage = (damage) => this.damagePlayer(damage);
      this.input = new Input(this.el.canvas);
      this.characterModel = new CharacterModel(this.engine.scene, THREE);
      try {
        this.characterPreview = new CharacterPreview(this.el.characterPreview, THREE);
      } catch (previewError) {
        this.characterPreview = null;
        this.el.skinStatus.textContent = "The 3D preview is unavailable on this device, but gameplay and skin uploads will still work.";
        this.el.skinStatus.classList.add("error");
      }
      this.loadSavedPlayerSkin();
      this.loadSavedPlayerBodyType();
      if (this.characterPreview) this.characterPreview.start();
      this.cameraController = new CameraController(this.engine.camera, this.characterModel);
      this.inventory = new Inventory();
      this.interaction = new Interaction(this.engine.scene, this.engine.camera, this.engine.world);
      const self = this;
      this.inventory.onChange = function () { self.refreshInventoryUI(); self.refreshCraftingRecipes(); if (self.currentWorldId) self.hasUnsavedChanges = true; self.requestAutosave(); };
      this.engine.world.onChange = function () { self.hasUnsavedChanges = true; self.requestAutosave(); };
      this.input.setTouchButtonHandlers();
      if (IS_TOUCH) this.input.enableTouchUI();
      this.updateCrosshairVisibility();
      window.__setLabel("Building hotbar"); window.__setProgress(95);
      this.buildHotbar();
      this.buildInventoryGrid();
      this.buildInventoryHotbar();
      this.buildCreativeCatalog();
      this.updateSeedDisplay();
      this.loadAppPreferences();
      this.refreshWorldList();
      window.__setLabel("Starting engine"); window.__setProgress(98);
      this.engine.onFrame = function (frame) { self.onFrame(frame); };
      this.engine.startLoop();
      window.__setLabel("Ready"); window.__setProgress(100);
      setTimeout(function () { self.setState(STATES.MENU); }, 200);
    },
    loadAppPreferences() {
      try {
        const saved = JSON.parse(localStorage.getItem("naixbox-app-prefs-v1") || "{}");
        this.autosaveEnabled = saved.autosave !== false;
        this.thumbnailEnabled = saved.thumbnails === true;
        this.playerName = String(saved.playerName || "Player").slice(0, 20) || "Player";
      } catch (_) {}
      this.el.autosave.checked = this.autosaveEnabled;
      this.el.thumbnails.checked = this.thumbnailEnabled;
      this.el.playerNameInput.value = this.playerName;
      this.updatePlayerNameTag();
      this.el.worldStorageStatus.textContent = this.autosaveEnabled ? "World changes save locally in small batches." : "Autosave is off. Use Export World to keep your latest changes.";
    },
    saveAppPreferences() {
      try { localStorage.setItem("naixbox-app-prefs-v1", JSON.stringify({ autosave: this.autosaveEnabled, thumbnails: this.thumbnailEnabled, playerName: this.playerName })); } catch (_) {}
    },
    async removeStoredThumbnails() {
      try {
        const records = await WorldStorage.list();
        for (const record of records) if (record.thumbnail) { record.thumbnail = null; await WorldStorage.put(record); }
        await this.refreshWorldList();
      } catch (_) {}
    },
    async updateStorageUsage() {
      const el = document.getElementById("storage-usage");
      if (!el) return;
      try {
        if (navigator.storage && navigator.storage.estimate) {
          const estimate = await navigator.storage.estimate();
          const used = estimate.usage || 0;
          el.textContent = "Browser storage used: " + (used < 1048576 ? Math.round(used / 1024) + " KB" : (used / 1048576).toFixed(1) + " MB");
        } else el.textContent = "Browser storage usage estimate unavailable.";
      } catch (_) { el.textContent = "Browser storage usage estimate unavailable."; }
    },
    updatePlayerNameTag() {
      if (this.el.playerName) this.el.playerName.textContent = this.playerName;
      if (this.el.gameNametag) this.el.gameNametag.textContent = this.playerName;
    },
    updateGameplayNametag() {
      const el = this.el.gameNametag;
      if (!el || !this.player || !this.engine) return;
      const point = new THREE.Vector3(this.player.position.x, this.player.position.y + 2.35, this.player.position.z);
      point.project(this.engine.camera);
      const visible = point.z < 1 && point.z > -1 && point.x > -1.2 && point.x < 1.2 && point.y > -1.2 && point.y < 1.2;
      el.style.display = visible ? "block" : "none";
      if (visible) {
        el.style.left = ((point.x * 0.5 + 0.5) * window.innerWidth) + "px";
        el.style.top = ((-point.y * 0.5 + 0.5) * window.innerHeight) + "px";
      }
    },
    async refreshWorldList() {
      try {
        this.worlds = await WorldStorage.list();
        const count = document.getElementById("world-count");
        if (count) count.textContent = String(this.worlds.length);
        this.el.worldList.innerHTML = "";
        if (!this.worlds.length) this.el.worldList.innerHTML = '<div class="empty-worlds">No worlds yet. Create your first world.</div>';
        for (const world of this.worlds) {
          const card = document.createElement("div");
          card.dataset.worldId = world.id;
          card.className = "world-card" + (world.id === this.selectedWorldId ? " selected" : "");
          card.draggable = true;
          card.addEventListener("dragstart", e => { e.dataTransfer.setData("text/naix-world-id", world.id); e.dataTransfer.effectAllowed = "copy"; });
          const thumb = document.createElement("div"); thumb.className = "world-card-thumb";
          if (this.thumbnailEnabled && world.thumbnail) thumb.style.backgroundImage = "url(" + world.thumbnail + ")";
          else thumb.textContent = "▦";
          const info = document.createElement("div"); info.className = "world-card-info";
          const title = document.createElement("strong"); title.textContent = world.name || "Unnamed World";
          const meta = document.createElement("small"); meta.textContent = (world.mode === "creative" ? "Creative" : "Survival") + " · Seed " + world.seed;
          const actions = document.createElement("div"); actions.className = "world-card-actions";
          const rename = document.createElement("button"); rename.type = "button"; rename.textContent = "Rename"; rename.addEventListener("click", e => { e.stopPropagation(); this.renameWorld(world.id); });
          const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Delete"; remove.className = "delete-world"; remove.addEventListener("click", e => { e.stopPropagation(); this.deleteWorld(world.id); });
          actions.append(rename, remove); info.append(title, meta, actions); card.append(thumb, info);
          card.addEventListener("click", () => this.selectWorld(world.id));
          this.el.worldList.appendChild(card);
        }
        if (this.uploadedBackup && !this.worlds.some(w => w.id === this.uploadedBackup.id)) {
          const backup = this.uploadedBackup;
          const card = document.createElement("div"); card.className = "world-card temporary-backup";
          const thumb = document.createElement("div"); thumb.className = "world-card-thumb";
          if (this.thumbnailEnabled && backup.thumbnail) thumb.style.backgroundImage = "url(" + backup.thumbnail + ")"; else thumb.textContent = "⇧";
          const info = document.createElement("div"); info.className = "world-card-info";
          const title = document.createElement("strong"); title.textContent = backup.name || "Uploaded Backup";
          const meta = document.createElement("small"); meta.textContent = (backup.mode === "creative" ? "Creative" : "Survival") + " · TEMP BACKUP (not stored)";
          const actions = document.createElement("div"); actions.className = "world-card-actions";
          const importButton = document.createElement("button"); importButton.type = "button"; importButton.textContent = "Import to device";
          importButton.addEventListener("click", async e => { e.stopPropagation(); try { await WorldStorage.put(backup); this.uploadedBackup = null; this.el.backupStatus.textContent = "Backup imported into saved worlds."; await this.refreshWorldList(); this.selectWorld(backup.id); } catch (error) { this.el.backupStatus.textContent = "Import failed: " + (error.message || error); } });
          actions.appendChild(importButton); info.append(title, meta, actions); card.append(thumb, info); this.el.worldList.appendChild(card);
        }
        if (this.selectedWorldId && !this.worlds.some(w => w.id === this.selectedWorldId)) this.selectedWorldId = null;
        this.renderSelectedWorld();
        this.updateStorageUsage();
      } catch (error) {
        this.el.worldList.innerHTML = '<div class="empty-worlds error">Local world storage is unavailable: ' + String(error.message || error) + '</div>';
      }
    },
    selectWorld(id) {
      this.selectedWorldId = id;
      this.renderSelectedWorld();
      this.el.worldList.querySelectorAll(".world-card").forEach(card => card.classList.remove("selected"));
      const world = this.worlds.find(item => item.id === id);
      if (world) {
        const cards = Array.from(this.el.worldList.children);
        const card = cards.find(node => node.dataset.worldId === id);
        if (card) card.classList.add("selected");
      }
    },
    renderSelectedWorld() {
      const world = this.worlds.find(item => item.id === this.selectedWorldId);
      this.el.playWorld.disabled = !world;
      if (this.el.exportWorld) this.el.exportWorld.disabled = !world;
      if (!world && this.el.copyWorldCode) this.el.copyWorldCode.disabled = true;
      if (!world) {
        this.el.selectedWorldDetails.innerHTML = '<div class="no-selection-icon">▣</div><strong>Select a world</strong><span>Drag a saved world here, or tap one in the list.</span>';
        return;
      }
      this.el.selectedWorldDetails.innerHTML = "";
      if (this.thumbnailEnabled && world.thumbnail) {
        const image = document.createElement("div"); image.className = "selected-world-thumb"; image.style.backgroundImage = "url(" + world.thumbnail + ")"; this.el.selectedWorldDetails.appendChild(image);
      }
      const title = document.createElement("strong"); title.textContent = world.name;
      const mode = document.createElement("span"); mode.textContent = (world.mode === "creative" ? "Creative" : "Survival") + " mode";
      const seed = document.createElement("span"); seed.textContent = "Seed: " + world.seed;
      const changed = document.createElement("span"); changed.textContent = (world.blocks || []).length + " saved block changes";
      this.el.selectedWorldDetails.append(title, mode, seed, changed);
    },
    openCreateWorld() { this.el.createModal.classList.remove("hidden"); this.el.createName.focus(); },
    closeCreateWorld() { this.el.createModal.classList.add("hidden"); },
    async createWorldFromForm() {
      const name = String(this.el.createName.value || "My World").trim().slice(0, 40) || "My World";
      const mode = this.el.createMode.value === "creative" ? "creative" : "survival";
      const seedText = this.el.createSeed.value.trim();
      const seed = seedText === "" ? Math.floor(Math.random() * 2147483647) : (parseInt(seedText, 10) | 0);
      if (seedText !== "" && !Number.isFinite(Number(seedText))) { this.el.createSeed.focus(); return; }
      const now = Date.now();
      const world = { id: makeWorldId(), name, mode, seed, terrainVersion: TERRAIN_VERSION, blocks: [], inventory: null, player: null, version: 1, createdAt: now, updatedAt: now, thumbnail: null };
      try {
        await WorldStorage.put(world);
        this.closeCreateWorld(); this.el.createName.value = "My World"; this.el.createSeed.value = "";
        await this.refreshWorldList(); this.selectWorld(world.id);
      } catch (error) { alert("Could not create this world: " + (error.message || error)); }
    },
    async renameWorld(id) {
      const world = await WorldStorage.get(id); if (!world) return;
      const name = window.prompt("World name:", world.name || "My World");
      if (name === null) return;
      world.name = String(name).trim().slice(0, 40) || "My World"; world.updatedAt = Date.now();
      if (this.currentWorldId === id) this.currentWorldName = world.name;
      await WorldStorage.put(world); await this.refreshWorldList(); this.selectWorld(id);
    },
    async deleteWorld(id) {
      const world = await WorldStorage.get(id); if (!world) return;
      if (!window.confirm('Delete "' + world.name + '" from this device? This cannot be undone.')) return;
      await WorldStorage.delete(id);
      if (this.selectedWorldId === id) this.selectedWorldId = null;
      if (this.currentWorldId === id) { this.currentWorldId = null; this.currentWorldName = ""; this.hasUnsavedChanges = false; }
      await this.refreshWorldList();
    },
    async handleBackupUpload() {
      const file = this.el.uploadBackup.files && this.el.uploadBackup.files[0];
      if (!file) return;
      try {
        const backup = await readWorldBackup(file);
        const isNPack = file.name.toLowerCase().endsWith(".npack");

        if (isNPack) {
          // A NAIXPACK is always imported as a new independent copy.
          // Never reuse its source ID, so it cannot overwrite or conflict with the original.
          const copy = JSON.parse(JSON.stringify(backup));
          copy.id = makeWorldId();
          copy.name = (String(copy.name || "Imported World").slice(0, 33) + " (Copy)").slice(0, 40);
          copy.version = 1;
          copy.updatedAt = Date.now();
          await WorldStorage.put(copy);
          this.uploadedBackup = null;
          this.el.backupStatus.textContent = 'Imported "' + copy.name + '" as an independent copy. The original world was not changed.';
          await this.refreshWorldList();
          this.selectWorld(copy.id);
        } else {
          // Legacy .naixworld backups keep their original conflict-resolution behaviour.
          this.uploadedBackup = backup;
          const local = await WorldStorage.get(backup.id);
          if (local) {
            this.el.conflictText.textContent = 'This backup has the same World ID as "' + local.name + '". Local version ' + (local.version || 1) + ', uploaded version ' + (backup.version || 1) + '. Choose which one should become the main local world.';
            this.el.conflictModal.classList.remove("hidden");
          } else {
            this.el.backupStatus.textContent = "Uploaded backup is shown in the world list above. It is temporary and not stored on this device yet.";
            await this.refreshWorldList();
          }
        }
      } catch (error) { this.el.backupStatus.textContent = error.message || "Could not import this world package."; }
      this.el.uploadBackup.value = "";
    },
    async resolveWorldConflict(choice) {
      if (!this.uploadedBackup) return;
      const backup = this.uploadedBackup;
      if (choice === "backup") await WorldStorage.put(backup);
      this.uploadedBackup = null; this.el.conflictModal.classList.add("hidden");
      this.el.backupStatus.textContent = choice === "backup" ? "Uploaded version is now the main local world." : "Kept the existing local version. Uploaded backup was not stored.";
      await this.refreshWorldList(); if (choice === "backup") this.selectWorld(backup.id);
    },
    async captureWorldRecord(force) {
      if (!this.currentWorldId || !this.engine || !this.player) return null;
      const existing = await WorldStorage.get(this.currentWorldId);
      if (!existing) return null;
      const world = this.engine.world;
      const record = { ...existing, name: this.currentWorldName || existing.name, mode: this.mode, seed: world.seed, terrainVersion: TERRAIN_VERSION, blocks: world.exportBlockChanges(), saplings: world.exportSaplings(), chests: this.chests, inventory: { slots: this.inventory.slots.slice(), counts: this.inventory.counts.map(v => v === Infinity ? -1 : v), durability: this.inventory.durability.slice(), selected: this.inventory.selected }, player: { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z, health: this.health, yaw: this.player.yaw, pitch: this.player.pitch, flying: !!this.player.flying, crouching: !!this.player.crouching, hunger: this.hunger }, drops: this.engine.drops.exportItems(), playerName: this.playerName, version: (existing.version || 1) + 1, updatedAt: Date.now() };
      if (this.thumbnailEnabled && !existing.thumbnail) {
        try {
          // Small procedural topographic preview: no WebGL screenshot buffer and no external image.
          const canvas = document.createElement("canvas"); canvas.width = 96; canvas.height = 54;
          const ctx = canvas.getContext("2d");
          const originX = Math.floor(this.player.position.x) - 48;
          const originZ = Math.floor(this.player.position.z) - 27;
          for (let py = 0; py < 54; py++) {
            for (let px = 0; px < 96; px++) {
              const h = terrainHeightAt(originX + px * 2, originZ + py * 2, world.seed);
              const shade = hash2(originX + px * 2, originZ + py * 2, world.seed + 91);
              ctx.fillStyle = h < -3 ? (shade > 0.5 ? "#596f79" : "#4d626d") : h > 4 ? (shade > 0.5 ? "#8b9870" : "#78875f") : (shade > 0.5 ? "#648e3e" : "#527b35");
              ctx.fillRect(px, py, 1, 1);
            }
          }
          record.thumbnail = canvas.toDataURL("image/jpeg", 0.5);
        } catch (_) {}
      }
      return record;
    },
    async saveCurrentWorld(force) {
      if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; }
      if (!this.currentWorldId) return false;
      if (!force && !this.autosaveEnabled) return false;
      try {
        const record = await this.captureWorldRecord(force);
        if (!record) return false;
        await WorldStorage.put(record); this.hasUnsavedChanges = false;
        if (this.el.worldStorageStatus) this.el.worldStorageStatus.textContent = "Saved locally · " + new Date(record.updatedAt).toLocaleTimeString();
        return true;
      } catch (error) {
        if (this.el.worldStorageStatus) this.el.worldStorageStatus.textContent = "Save failed: " + (error.message || error);
        return false;
      }
    },
    requestAutosave() {
      if (!this.currentWorldId || !this.autosaveEnabled) return;
      this.hasUnsavedChanges = true;
      if (this._saveTimer) clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => this.saveCurrentWorld(false), 1300);
    },
    async downloadCurrentWorldBackup() {
      const worldId = this.selectedWorldId;
      if (!worldId) {
        this.el.worldCodeStatus.textContent = "Select a saved world first, then download its .npack backup.";
        return;
      }
      try {
        const record = worldId === this.currentWorldId
          ? await this.captureWorldRecord(true)
          : await WorldStorage.get(worldId);
        if (!record) throw new Error("Could not prepare this world for backup.");
        if (worldId === this.currentWorldId) {
          await WorldStorage.put(record);
          this.hasUnsavedChanges = false;
        }
        downloadNPack(record);
        this.el.worldCodeStatus.textContent = 'Downloaded .npack backup for "' + (record.name || "World") + '".';
      } catch (error) {
        this.el.worldCodeStatus.textContent = "Backup download failed: " + (error.message || error);
      }
    },
    async exportCurrentWorld() {
      const worldId = this.selectedWorldId;
      if (!worldId) {
        this.el.worldCodeStatus.textContent = "Select a saved world first, then generate its code.";
        return;
      }

      try {
        // Capture live progress when the selected world is currently open.
        const record = worldId === this.currentWorldId
          ? await this.captureWorldRecord(true)
          : await WorldStorage.get(worldId);

        if (!record) {
          this.el.worldCodeStatus.textContent = "Could not prepare this world for sharing.";
          return;
        }

        if (worldId === this.currentWorldId) {
          await WorldStorage.put(record);
          this.hasUnsavedChanges = false;
        }

        this.el.exportWorldCode.value = encodeNPack(record);
        this.el.copyWorldCode.disabled = false;
        this.el.worldCodeStatus.textContent = 'Share code generated for "' + (record.name || "World") + '". Copy it and send it to another device.';
      } catch (error) {
        this.el.worldCodeStatus.textContent = "World code generation failed: " + (error.message || error);
      }
    },
    async copyWorldShareCode() {
      const code = this.el.exportWorldCode.value;
      if (!code) return;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(code);
        } else {
          this.el.exportWorldCode.focus();
          this.el.exportWorldCode.select();
          const copied = document.execCommand("copy");
          if (!copied) throw new Error("Clipboard access was blocked. Select the text and copy it manually.");
        }
        this.el.worldCodeStatus.textContent = "Copied! Send the code to the other device.";
      } catch (error) {
        this.el.exportWorldCode.focus();
        this.el.exportWorldCode.select();
        this.el.worldCodeStatus.textContent = error.message || "Select the code above and copy it manually.";
      }
    },
    async importWorldFromCode() {
      const text = this.el.importWorldCode.value.trim();
      if (!text) {
        this.el.worldImportStatus.textContent = "Paste a NAIXPACK share code first.";
        return;
      }
      this.el.importWorldCodeButton.disabled = true;
      this.el.worldImportStatus.textContent = "Checking world code…";
      try {
        const imported = readWorldBackupText(text);
        if (imported.format !== undefined) {
          // The parser returns the world record; the wrapper format is validated there.
        }
        const copy = JSON.parse(JSON.stringify(imported));
        copy.id = makeWorldId();
        copy.name = (String(copy.name || "Imported World").slice(0, 33) + " (Copy)").slice(0, 40);
        copy.version = 1;
        copy.updatedAt = Date.now();
        await WorldStorage.put(copy);
        this.el.worldImportStatus.textContent = 'Saved "' + copy.name + '" as a new independent world. The source world was not changed.';
        this.el.importWorldCode.value = "";
        await this.refreshWorldList();
        this.selectWorld(copy.id);
      } catch (error) {
        this.el.worldImportStatus.textContent = error.message || "Could not import this world code.";
      } finally {
        this.el.importWorldCodeButton.disabled = false;
      }
    },
    async playSelectedWorld() {
      const id = this.selectedWorldId; if (!id) return;
      const record = await WorldStorage.get(id); if (!record) { await this.refreshWorldList(); return; }
      if (this.currentWorldId && this.hasUnsavedChanges && this.autosaveEnabled) await this.saveCurrentWorld(false);
      this.mode = record.mode === "creative" ? "creative" : "survival";
      const savedHunger = record.player ? Number(record.player.hunger) : NaN;
      const savedHealth = record.player ? Number(record.player.health) : NaN;
      this.health = Number.isFinite(savedHealth) ? Math.max(1, Math.min(100, savedHealth)) : 100;
      this.hunger = Number.isFinite(savedHunger) ? Math.max(0, Math.min(100, savedHunger)) : 100;
      this._hungerTick = 0; this._isEatingApple = false; this._eatingElapsed = 0;
      this.currentWorldId = record.id; this.currentWorldName = record.name; this.hasUnsavedChanges = false;
      this.chests = record.chests && typeof record.chests === "object" ? record.chests : {};
      this._openChestKey = null;
      const nextWorld = new World(record.seed, record.blocks || []);
      this.engine.replaceWorld(nextWorld);
      nextWorld.restoreSaplings(record.saplings || []);
      this.engine.drops.restoreItems(record.drops || []); this.physics.world = nextWorld; this.interaction.world = nextWorld;
      nextWorld.onChange = () => { this.hasUnsavedChanges = true; this.requestAutosave(); };
      if (record.inventory && Array.isArray(record.inventory.slots)) {
        this.inventory.slots = record.inventory.slots.slice(0, HOTBAR_SLOTS + INVENTORY_SLOTS);
        while (this.inventory.slots.length < HOTBAR_SLOTS + INVENTORY_SLOTS) this.inventory.slots.push(null);
        this.inventory.counts = (record.inventory.counts || []).slice(0, HOTBAR_SLOTS + INVENTORY_SLOTS).map(v => v === -1 ? Infinity : Number(v) || 0);
        while (this.inventory.counts.length < HOTBAR_SLOTS + INVENTORY_SLOTS) this.inventory.counts.push(0);
        this.inventory.durability = (record.inventory.durability || []).slice(0, HOTBAR_SLOTS + INVENTORY_SLOTS); while (this.inventory.durability.length < HOTBAR_SLOTS + INVENTORY_SLOTS) this.inventory.durability.push(0);
        this.inventory.selected = Math.max(0, Math.min(HOTBAR_SLOTS - 1, Number(record.inventory.selected) || 0));
      } else if (this.mode === "creative") this.inventory.setCreativeLoadout(); else this.inventory.setSurvivalLoadout();
      if (record.player && Number.isFinite(record.player.x) && Number.isFinite(record.player.y) && Number.isFinite(record.player.z)) {
        this.player.position.x = record.player.x; this.player.position.y = record.player.y; this.player.position.z = record.player.z; this.player.yaw = Number(record.player.yaw) || 0; this.player.pitch = Number(record.player.pitch) || 0; this.player.flying = !!record.player.flying; this.player.velocityY = 0; this.player.onGround = false; this.player._fallPeakY = this.player.position.y; this.player.crouching = !!record.player.crouching;
      } else this.placePlayerAtSpawn();
      this.engine.setPlayerBlockPosition(this.player.position.x, this.player.position.z);
      this.el.worldLoading.classList.remove("hidden");
      this.el.worldLoadingFill.style.width = "0%";
      this.el.worldLoadingLabel.textContent = "Preparing nearby terrain";
      this.el.worldLoadingCount.textContent = "0 / " + ((this.engine.world.renderDistanceChunks * 2 + 1) ** 2) + " chunks";
      await new Promise(resolve => requestAnimationFrame(resolve));
      await this.engine.preloadRenderDistance((created, meshed, total, label) => {
        const percent = Math.min(100, Math.round(((created + meshed) / (total * 2)) * 100));
        this.el.worldLoadingFill.style.width = percent + "%";
        this.el.worldLoadingLabel.textContent = label;
        this.el.worldLoadingCount.textContent = Math.min(created, total) + " / " + total + " chunks generated · " + Math.min(meshed, total) + " meshed";
      });
      this.el.worldLoadingFill.style.width = "100%";
      this.el.worldLoadingLabel.textContent = "Ready";
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      this.el.worldLoading.classList.add("hidden");
      this._lastTrackedPosition = { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z, yaw: this.player.yaw, pitch: this.player.pitch, flying: !!this.player.flying, crouching: !!this.player.crouching };
      this.updateHealthUI(); this.updateHungerUI();
      this.refreshInventoryUI(); this.refreshCraftingRecipes(); this.updateSeedDisplay(); this.setState(STATES.PLAYING);
      if (this.input) this.input.setEnabled(true);
      this.cameraController.update(this.player);
      if (IS_TOUCH) {
         // Fullscreen removes browser chrome on supported mobile browsers.
         const enterImmersive = () => {
           if (screen.orientation && screen.orientation.lock) {
             screen.orientation.lock("landscape").catch(function () {});
           }
         };
         if (document.fullscreenElement) enterImmersive();
         else if (document.documentElement.requestFullscreen) {
           document.documentElement.requestFullscreen().then(enterImmersive).catch(function () {
             // iOS/Safari and some embedded browsers do not expose web fullscreen.
           });
         }
       }
      this._lastPositionSave = performance.now();
      this._lastTrackedPosition = { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z, yaw: this.player.yaw, pitch: this.player.pitch, flying: !!this.player.flying, crouching: !!this.player.crouching };
      this.el.menuScreen.classList.add("hidden");
    },
    updateSeedDisplay() {
      if (this.el.seedLabel) this.el.seedLabel.textContent = "Seed: " + this.engine.world.seed;
    },
    placePlayerAtSpawn() {
      const world = this.engine.world;
      const groundY = world.groundHeightAt(SPAWN_X, SPAWN_Z);
      const feetY = groundY + 1;
      this.player.position.x = SPAWN_X + 0.5;
      this.player.position.y = feetY + 0.01;
      this.player.position.z = SPAWN_Z + 0.5;
      this.player.velocityY = 0;
      this.player.onGround = false;
      this.player._fallPeakY = this.player.position.y;
      this.cameraController.update(this.player);
    },

    buildHotbar() {
      this.el.hotbar.innerHTML = "";
      for (let i = 0; i < HOTBAR_SLOTS; i++) {
        const slot = this._makeSlotElement(i, true);
        this.el.hotbar.appendChild(slot);
      }
      // Add the "more" button after the 10th slot.
      const more = document.createElement("div");
      more.className = "hotbar-more";
      more.title = "Open inventory";
      const thirdDot = document.createElement("span");
      thirdDot.className = "third-dot";
      more.appendChild(thirdDot);
      const self = this;
      more.addEventListener("click", function (e) {
        e.stopPropagation();
        self.openInventory();
      });
      more.addEventListener("touchstart", function (e) {
        e.preventDefault();
        e.stopPropagation();
        self.openInventory();
      }, { passive: false });
      this.el.hotbar.appendChild(more);
      this.refreshInventoryUI();
    },

    buildChestGrid() {
      if (!this.el.chestGrid) return;
      this.el.chestGrid.innerHTML = "";
      for (let i = 0; i < 27; i++) this.el.chestGrid.appendChild(this._makeChestSlotElement(i));
    },
    _makeChestSlotElement(index) {
      const slot = document.createElement("div"); slot.className = "slot empty";
      const fill = document.createElement("div"); fill.className = "slot-fill";
      const count = document.createElement("span"); count.className = "slot-count";
      slot.append(fill, count);
      const click = e => { e.preventDefault(); e.stopPropagation(); this.onChestSlotClick(index); };
      slot.addEventListener("click", click);
      slot.addEventListener("touchstart", click, { passive: false });
      return slot;
    },
    refreshChestUI() {
      if (!this.el.chestGrid || !this._openChestKey) return;
      const slots = this.chests[this._openChestKey] || (this.chests[this._openChestKey] = Array.from({length:27},()=>null));
      this.el.chestGrid.querySelectorAll(".slot").forEach((el,i) => {
        const entry=slots[i], fill=el.querySelector(".slot-fill"), count=el.querySelector(".slot-count");
        if (!entry || entry.id == null) { fill.style.backgroundImage="none"; count.textContent=""; el.classList.add("empty"); el.title="Empty chest slot"; }
        else { fill.style.backgroundImage='url("' + blockIconDataURL(entry.id) + '")'; count.textContent=entry.count===-1?"∞":(entry.count>1?String(entry.count):""); el.classList.remove("empty"); el.title=displayItemName(entry.id)+" ×"+(entry.count===-1?"∞":entry.count); }
      });
    },
    onChestSlotClick(index) {
      if (!this._openChestKey) return;
      const slots=this.chests[this._openChestKey] || (this.chests[this._openChestKey]=Array.from({length:27},()=>null));
      const entry=slots[index]; if(!entry) return;
      const count=entry.count===-1?64:Math.max(1,Number(entry.count)||1);
      const added=itemDefinition(entry.id)?this.inventory.addItem(entry.id,count):this.inventory.addBlock(entry.id,count);
      if(!added){this.showBlockLabel("Inventory full");return;}
      slots[index]=null; this.refreshChestUI(); this.refreshInventoryUI();
      this.hasUnsavedChanges=true; this.requestAutosave();
    },
    depositInventoryStack(index) {
      if(!this._openChestKey) return false;
      const id=this.inventory.slots[index], count=this.inventory.counts[index];
      if(id==null || count<=0) return false;
      const slots=this.chests[this._openChestKey] || (this.chests[this._openChestKey]=Array.from({length:27},()=>null));
      const maxStack=isToolItem(id)?1:64;
      const total=count===Infinity?64:count;
      const capacity=slots.reduce((sum,entry)=>sum+(!entry?maxStack:(entry.id===id && !isToolItem(id) && entry.count!==-1?Math.max(0,maxStack-entry.count):0)),0);
      if(capacity<total) return false;
      let remaining=total;
      for(let i=0;i<slots.length&&remaining>0;i++) if(slots[i]&&slots[i].id===id&&!isToolItem(id)&&slots[i].count!==-1){const move=Math.min(remaining,maxStack-slots[i].count);slots[i].count+=move;remaining-=move;}
      while(remaining>0){const empty=slots.findIndex(entry=>!entry);if(empty<0)return false;const move=Math.min(maxStack,remaining);slots[empty]={id,count:move,durability:this.inventory.durability[index]||0};remaining-=move;}
      this.inventory.slots[index]=null;this.inventory.counts[index]=0;this.inventory.durability[index]=0;
      this.refreshChestUI();this.refreshInventoryUI();if(this.inventory.onChange)this.inventory.onChange();
      this.hasUnsavedChanges=true;this.requestAutosave();return true;
    },

    _makeSlotElement(index, isHotbar) {
      const slot = document.createElement("div");
      slot.className = "slot";
      slot.dataset.index = String(index);
      const fill = document.createElement("div");
      fill.className = "slot-fill";
      slot.appendChild(fill);
      const count = document.createElement("span"); count.className = "slot-count"; slot.appendChild(count);
      const self = this;
      slot.addEventListener("click", function (e) {
        e.stopPropagation();
        self._onSlotClick(index);
      });
      slot.addEventListener("touchstart", function (e) {
        e.preventDefault();
        e.stopPropagation();
        self._onSlotClick(index);
      }, { passive: false });
      return slot;
    },

    buildInventoryGrid() {
      this.el.inventoryGrid.innerHTML = "";
      for (let i = 0; i < INVENTORY_SLOTS; i++) {
        const globalIndex = HOTBAR_SLOTS + i;
        const slot = this._makeSlotElement(globalIndex, false);
        this.el.inventoryGrid.appendChild(slot);
      }
    },

    buildInventoryHotbar() {
      this.el.inventoryHotbar.innerHTML = "";
      for (let i = 0; i < HOTBAR_SLOTS; i++) {
        this.el.inventoryHotbar.appendChild(this._makeSlotElement(i, true));
      }
    },

    buildCreativeCatalog() {
      this.el.creativeBlockList.innerHTML = "";
      BLOCK_DEFINITIONS.filter(function (def) { return def.id !== BLOCK.AIR; }).forEach((def) => {
        const button = document.createElement("button");
        button.type = "button"; button.className = "creative-block";
        button.dataset.search = (def.displayName + " " + def.key).toLowerCase();
        const swatch = document.createElement("span"); swatch.className = "creative-swatch";
        swatch.style.backgroundImage = "url(\"" + blockIconDataURL(def.id) + "\")";
        const label = document.createElement("span"); label.textContent = def.displayName;
        button.append(swatch, label);
        button.addEventListener("click", () => {
          if (this.inventory.addCreativeBlock(def.id)) this.showBlockLabel(def.displayName + " added");
          else this.showBlockLabel("Inventory is full");
        });
        this.el.creativeBlockList.appendChild(button);
      });
      Object.entries(ITEM_DEFS).forEach(([rawId, itemDef]) => {
        const id=Number(rawId), button=document.createElement("button");
        button.type="button"; button.className="creative-block";
        button.dataset.search=(itemDef.name+" item tool material").toLowerCase();
        const swatch=document.createElement("span"); swatch.className="creative-swatch";
        swatch.style.backgroundImage="url(\""+blockIconDataURL(id)+"\")";
        const label=document.createElement("span"); label.textContent=itemDef.name;
        button.append(swatch,label);
        button.addEventListener("click",()=>{ if(this.inventory.addItem(id,itemDef.type==="tool"?1:64)) this.showBlockLabel(itemDef.name+" added"); else this.showBlockLabel("Inventory is full"); });
        this.el.creativeBlockList.appendChild(button);
      });
      this.refreshCreativeCatalog();
    },

    refreshCraftingRecipes() {
      if (!this.el.recipeList || !this.el.craftingDetails) return;
      this.el.recipeList.innerHTML = "";
      const atTable = !!this._craftingTableOpen;
      if (this.el.craftingTitle) this.el.craftingTitle.textContent = atTable ? "CRAFTING TABLE" : "QUICK CRAFTING";
      const available = RECIPES.filter(recipe => atTable || recipe.station === "inventory");
      const category = this._craftCategory || "all";
      const matchesCategory = recipe => {
        if (category === "tools") return /pickaxe|axe|sword|shovel|hoe/i.test(recipe.name);
        if (category === "materials") return /planks|sticks|cobblestone/i.test(recipe.name);
        if (category === "utility") return /crafting table|chest|door|ladder|trapdoor/i.test(recipe.name);
        return true;
      };
      const recipes = available.filter(matchesCategory);
      if (!recipes.length) {
        this.el.recipeList.innerHTML = '<div class="crafting-empty">No recipes in this category yet.</div>';
        this.el.craftingDetails.innerHTML = '<div class="crafting-empty">Choose another category.</div>';
        return;
      }
      let selected = recipes.find(recipe => recipe.name === this._selectedRecipeName) || recipes[0];
      this._selectedRecipeName = selected.name;
      recipes.forEach(recipe => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "crafting-item" + (recipe.name === selected.name ? " selected" : "");
        const icon = document.createElement("span"); icon.className = "crafting-item-icon";
        icon.style.backgroundImage = 'url("' + blockIconDataURL(recipe.output) + '")';
        const name = document.createElement("span"); name.className = "crafting-item-name"; name.textContent = recipe.name;
        const amount = document.createElement("small"); amount.textContent = "×" + recipe.amount;
        button.append(icon, name, amount);
        button.addEventListener("click", () => { this._selectedRecipeName = recipe.name; this.refreshCraftingRecipes(); });
        this.el.recipeList.appendChild(button);
      });
      this.el.craftingDetails.innerHTML = "";
      const outputIcon = document.createElement("div"); outputIcon.className = "crafting-output-icon";
      outputIcon.style.backgroundImage = 'url("' + blockIconDataURL(selected.output) + '")';
      const heading = document.createElement("strong"); heading.className = "crafting-output-name"; heading.textContent = selected.name;
      const outputCount = document.createElement("span"); outputCount.className = "crafting-output-count"; outputCount.textContent = "Output: ×" + selected.amount;
      const ingredientTitle = document.createElement("span"); ingredientTitle.className = "crafting-ingredient-title"; ingredientTitle.textContent = "REQUIRED INGREDIENTS";
      const ingredientList = document.createElement("div"); ingredientList.className = "crafting-ingredients";
      Object.entries(selected.ingredients).forEach(([rawId, count]) => {
        const id = Number(rawId), row = document.createElement("div"); row.className = "crafting-ingredient";
        const icon = document.createElement("span"); icon.className = "crafting-ingredient-icon"; icon.style.backgroundImage = 'url("' + blockIconDataURL(id) + '")';
        const label = document.createElement("span"); label.textContent = displayItemName(id);
        const qty = document.createElement("b"); qty.textContent = "×" + count;
        row.append(icon, label, qty); ingredientList.appendChild(row);
      });
      const craft = document.createElement("button"); craft.type = "button"; craft.className = "btn btn-primary crafting-action"; craft.textContent = "CRAFT";
      craft.disabled = !this.inventory.hasIngredients(selected.ingredients);
      craft.addEventListener("click", () => {
        if (!this.inventory.hasIngredients(selected.ingredients)) return;
        if (!this.inventory.consumeIngredients(selected.ingredients)) return;
        const added = itemDefinition(selected.output) ? this.inventory.addItem(selected.output, selected.amount) : this.inventory.addBlock(selected.output, selected.amount);
        if (!added) {
          for (const [id, count] of Object.entries(selected.ingredients)) {
            const n = Number(id); if (n <= BLOCK.CRAFTING_TABLE) this.inventory.addBlock(n, count); else this.inventory.addItem(n, count);
          }
          this.showBlockLabel("Inventory full");
        } else this.showBlockLabel(selected.name + " crafted");
        this.refreshCraftingRecipes();
      });
      this.el.craftingDetails.append(outputIcon, heading, outputCount, ingredientTitle, ingredientList, craft);
    },

    refreshCreativeCatalog() {
      if (!this.el.creativeBlockList) return;
      const query = (this.el.creativeSearch.value || "").trim().toLowerCase();
      this.el.creativeBlockList.querySelectorAll(".creative-block").forEach(function (button) {
        button.classList.toggle("hidden", query !== "" && !button.dataset.search.includes(query));
      });
    },

    refreshInventoryUI() {
      // Update hotbar
      const hotbarSlots = this.el.hotbar.querySelectorAll(".slot");
      for (let i = 0; i < hotbarSlots.length; i++) {
        this._paintSlot(hotbarSlots[i], i);
      }
      const inventoryHotbarSlots = this.el.inventoryHotbar.querySelectorAll(".slot");
      for (let i = 0; i < inventoryHotbarSlots.length; i++) this._paintSlot(inventoryHotbarSlots[i], i);
      // Update inventory grid
      const invSlots = this.el.inventoryGrid.querySelectorAll(".slot");
      for (let i = 0; i < invSlots.length; i++) {
        this._paintSlot(invSlots[i], HOTBAR_SLOTS + i);
      }
      this._updateSelectedItemName();
    },

    _updateSelectedItemName() {
      if (!this.el.blockLabel || !this.inventory) return;
      const id = this.inventory.slots[this.inventory.selected];
      const hasItem = id !== null && id !== undefined;
      this.el.blockLabel.textContent = hasItem ? displayItemName(id) : "";
      this.el.blockLabel.classList.toggle("visible", hasItem && this.state === STATES.PLAYING && !this._inventoryOpen);
      this.el.blockLabel.setAttribute("aria-live", "polite");
    },

    _paintSlot(el, index) {
      const blockId = this.inventory.slots[index];
      const fill = el.querySelector(".slot-fill");
      const countLabel = el.querySelector(".slot-count");
      if (blockId === null) {
        fill.style.backgroundImage = "none"; fill.style.backgroundColor = "transparent";
        countLabel.textContent = ""; el.classList.add("empty");
        el.removeAttribute("data-item-name"); el.title = "Empty slot";
      } else {
        fill.style.backgroundColor = "transparent";
        fill.style.backgroundImage = "url(\"" + blockIconDataURL(blockId) + "\")";
        fill.style.backgroundRepeat = "no-repeat"; fill.style.backgroundPosition = "center";
        fill.style.backgroundSize = "contain";
        countLabel.textContent = isToolItem(blockId) ? "" : (this.inventory.counts[index] === Infinity ? "∞" : String(this.inventory.counts[index] || 0));
        const itemName = displayItemName(blockId);
        el.dataset.itemName = itemName;
        el.title = itemName + (isToolItem(blockId) ? " · " + (this.inventory.durability[index] || 0) + "/" + itemDefinition(blockId).maxDurability : "");
        el.classList.remove("empty");
      }
      if (fill) {
        fill.style.display = "block";
        fill.style.opacity = "1";
        fill.style.imageRendering = "pixelated";
      }
      if (index < HOTBAR_SLOTS) {
        el.classList.toggle("selected", index === this.inventory.selected);
      }
    },

    _onSlotClick(index) {
      if (!this._inventoryOpen) {
        // Hotbar clicks while playing: just select the slot.
        if (index < HOTBAR_SLOTS) {
          this.inventory.selectSlot(index);
          const def = this.inventory.getSelectedBlock();
          if (this.inventory.slots[index] !== null) {
            this.showBlockLabel(displayItemName(def));
          }
        }
        return;
      }
      // With a chest open, clicking a player slot deposits the complete stack.
      if (this._openChestKey) { if (!this.depositInventoryStack(index)) this.showBlockLabel("Chest is full"); return; }
      // Inventory open: pick up / place items.
      const currentId = this.inventory.slots[index];
      const currentCount = this.inventory.counts[index];
      if (this._heldBlockId === null) {
        if (currentId === null) return;
        // Pick up
        this._heldBlockId = currentId;
        this._heldBlockCount = this.inventory.counts[index];
        this._heldDurability = this.inventory.durability[index] || 0;
        this._heldFromSlot = index;
        this.inventory.slots[index] = null; this.inventory.counts[index] = 0; this.inventory.durability[index] = 0;
        this._showHeldItem(currentId);
        this.refreshInventoryUI();
        if (this.inventory.onChange) this.inventory.onChange();
      } else {
        // Place down in this slot
        const heldId = this._heldBlockId;
        const heldCount = this._heldBlockCount;
        if (currentId === heldId && !isToolItem(heldId)) {
          if (currentCount === Infinity || heldCount === Infinity) {
            this.inventory.counts[index] = Infinity;
            this.inventory.durability[index] = this._heldDurability;
            this._heldBlockId = null; this._heldBlockCount = 0; this._heldDurability = 0; this._heldFromSlot = null;
          } else {
            const room = Math.max(0, 64 - currentCount);
            const moved = Math.min(room, heldCount);
            this.inventory.counts[index] = currentCount + moved;
            this.inventory.durability[index] = this._heldDurability;
            this._heldBlockCount = heldCount - moved;
            if (this._heldBlockCount <= 0) { this._heldBlockId = null; this._heldFromSlot = null; }
          }
        } else {
          const currentDurability = this.inventory.durability[index] || 0;
          this.inventory.slots[index] = heldId; this.inventory.counts[index] = heldCount; this.inventory.durability[index] = this._heldDurability;
          if (currentId !== null) {
            this.inventory.slots[this._heldFromSlot] = currentId;
            this.inventory.counts[this._heldFromSlot] = currentCount; this.inventory.durability[this._heldFromSlot] = currentDurability;
          }
          this._heldBlockId = null; this._heldBlockCount = 0; this._heldDurability = 0; this._heldFromSlot = null;
        }
        if (this._heldBlockId === null) this._hideHeldItem();
        else this._showHeldItem(this._heldBlockId);
        this.refreshInventoryUI();
        if (this.inventory.onChange) this.inventory.onChange();
        // If placed back in the same slot, this is a no-op.
      }
    },

    _dropHeldInventoryStack() {
      if (this._heldBlockId === null) return false;
      const itemId = this._heldBlockId;
      const count = this._heldBlockCount === Infinity ? 1 : Math.max(1, Number(this._heldBlockCount) || 1);
      const pos = this.player && this.player.position ? this.player.position : { x: 0, y: 0, z: 0 };
      for (let i = 0; i < count; i++) {
        this.engine.drops.spawn(itemId, Math.floor(pos.x), Math.floor(pos.y + 0.5), Math.floor(pos.z));
      }
      this._heldBlockId = null;
      this._heldBlockCount = 0;
      this._heldDurability = 0;
      this._heldFromSlot = null;
      this._hideHeldItem();
      this.refreshInventoryUI();
      if (this.inventory.onChange) this.inventory.onChange();
      return true;
    },

    _cancelHeldItem() {
      if (this._heldBlockId !== null && this._heldFromSlot !== null) {
        // Return the held block to its original slot if it is still empty.
        if (this.inventory.slots[this._heldFromSlot] === null) {
          this.inventory.slots[this._heldFromSlot] = this._heldBlockId;
          this.inventory.counts[this._heldFromSlot] = this._heldBlockCount || 1;
          this.inventory.durability[this._heldFromSlot] = this._heldDurability;
        }
      }
      this._heldBlockId = null; this._heldBlockCount = 0;
      this._heldFromSlot = null;
      this._hideHeldItem();
      this.refreshInventoryUI();
      if (this.inventory.onChange) this.inventory.onChange();
      this.closeInventory();
    },

    _showHeldItem(blockId) {
      this.el.heldItem.style.backgroundColor = "rgba(20,22,28,.92)";
      this.el.heldItem.style.backgroundImage = "url(\"" + blockIconDataURL(blockId) + "\")";
      this.el.heldItem.style.backgroundRepeat = "no-repeat";
      this.el.heldItem.style.backgroundPosition = "center";
      this.el.heldItem.style.backgroundSize = "contain";
      this.el.heldItem.textContent = this._heldBlockCount > 1 ? String(this._heldBlockCount) : "";
      this.el.heldItem.classList.add("active");
    },

    _hideHeldItem() {
      this.el.heldItem.classList.remove("active");
    },

    openChest(x, y, z) {
      const key=Math.floor(x)+","+Math.floor(y)+","+Math.floor(z);
      if(!this.chests[key]) this.chests[key]=Array.from({length:27},()=>null);
      this._openChestKey=key;
      if(!this._inventoryOpen) this.openInventory(false);
      if(this.el.chestStorage) this.el.chestStorage.classList.remove("hidden");
      if(this.el.inventoryPanel) this.el.inventoryPanel.classList.add("chest-open");
      if(this.el.chestTitle) this.el.chestTitle.textContent="CHEST · 27 SLOTS";
      this.el.creativeCatalog.classList.add("hidden");
      this.refreshChestUI();this.refreshInventoryUI();
      this.hasUnsavedChanges=true;this.requestAutosave();
    },
    openInventory(fromCraftingTable = false) {
      if (this._inventoryOpen) { this._craftingTableOpen = !!fromCraftingTable; this.refreshCraftingRecipes(); return; }
      this._resetBreaking();
      this._inventoryOpen = true;
      this._craftingTableOpen = !!fromCraftingTable;
      this.el.inventoryBackdrop.classList.remove("hidden");
      if (this.el.chestStorage) this.el.chestStorage.classList.toggle("hidden", !this._openChestKey);
      if (this.el.inventoryPanel) this.el.inventoryPanel.classList.toggle("chest-open", !!this._openChestKey);
      this.refreshChestUI();
      this.refreshCraftingRecipes();
      this.el.creativeCatalog.classList.toggle("hidden", this.mode !== "creative");
      this.refreshInventoryUI();
      if (this.input) {
        this.input.setEnabled(false);
        this.input._inventoryToggle = false;
      }
    },

    closeInventory() {
      if (!this._inventoryOpen) return;
      this._inventoryOpen = false;
      this._openChestKey = null;
      if(this.el.chestStorage)this.el.chestStorage.classList.add("hidden");
      if(this.el.inventoryPanel)this.el.inventoryPanel.classList.remove("chest-open");
      this.el.inventoryBackdrop.classList.add("hidden");
      if (this.input) {
        this.input._inventoryToggle = false;
        this.input.setEnabled(true);
      }
    },

    showBlockLabel(text) {
      this.el.blockLabel.textContent = text;
      this.el.blockLabel.classList.add("visible");
      const self = this;
      if (this._labelTimeout) clearTimeout(this._labelTimeout);
      this._labelTimeout = setTimeout(function () { self.el.blockLabel.classList.remove("visible"); }, 900);
    },

    onFrame(frame) {
      const dt = frame.dt;
      if (this.state === STATES.PLAYING && this.player && this.currentWorldId) {
        const now = performance.now();
        if (now - this._lastPositionSave > 8000) {
          this._lastPositionSave = now;
          this.hasUnsavedChanges = true;
          if (this.autosaveEnabled) this.requestAutosave();
        }
      }
      if (this.input && this.input.consumeInventoryToggle()) {
        if (this._inventoryOpen) this.closeInventory();
        else this.openInventory();
      }
      if (this.state === STATES.PLAYING && this.player && !this._inventoryOpen) {
        const intent = this.input.consumeIntent(this.mode);
        if (intent.cameraCycle) { this.cameraController.cycle(); this.updateCrosshairVisibility(); }
        if (this.engine && this.engine.camera) {
          const targetFov = intent.zoom ? 32 : settings.graphics.fov;
          if (Math.abs(this.engine.camera.fov - targetFov) > 0.05) {
            this.engine.camera.fov += (targetFov - this.engine.camera.fov) * Math.min(1, dt * 14);
            this.engine.camera.updateProjectionMatrix();
          }
        }
        if (intent.slotSelect !== null) this.inventory.selectSlot(intent.slotSelect);
        if (intent.dropRequested) this.dropSelectedItem();
        if (this._isEatingApple && this.inventory.getSelectedBlock() !== ITEM.APPLE) this.cancelEatingApple();
        // Eating is one continuous hold: releasing secondary action cancels and resets it.
        if (this._isEatingApple) {
          if (!intent.placeHeld) {
            this.cancelEatingApple();
          } else {
            this._eatingElapsed += dt;
            const progress = Math.min(1, this._eatingElapsed / this._eatingDuration);
            if (this.el.eatProgressFill) this.el.eatProgressFill.style.width = (progress * 100) + "%";
            if (progress >= 1) this.finishEatingApple();
          }
        }
        if (this.mode === "survival") {
          this._hungerTick += dt;
          while (this._hungerTick >= 30) { this._hungerTick -= 30; this.hunger = Math.max(0, this.hunger - 1); this.updateHungerUI(); }
        } else { this.hunger = 100; this._hungerTick = 0; this.updateHungerUI(); }
        this.engine.world.updateSaplings(Date.now());
        this._updateSelectedItemName();
        this.player.update(dt, intent);
        const tracked = this._lastTrackedPosition;
        if (!tracked || Math.abs(tracked.x - this.player.position.x) + Math.abs(tracked.y - this.player.position.y) + Math.abs(tracked.z - this.player.position.z) > 0.001 || Math.abs((tracked.yaw || 0) - this.player.yaw) > 0.01 || Math.abs((tracked.pitch || 0) - this.player.pitch) > 0.01 || tracked.flying !== !!this.player.flying || tracked.crouching !== !!this.player.crouching) {
          this.hasUnsavedChanges = true;
          this._lastTrackedPosition = { x: this.player.position.x, y: this.player.position.y, z: this.player.position.z, yaw: this.player.yaw, pitch: this.player.pitch, flying: !!this.player.flying, crouching: !!this.player.crouching };
        }
        this.characterModel.update(this.player, intent, performance.now() / 1000, this.cameraController.mode !== 0);
        this.cameraController.update(this.player);
        this.engine.setPlayerBlockPosition(this.player.position.x, this.player.position.z);
        this.interaction.setPlayerFeet(this.player.position);
        const aimPoint = (IS_TOUCH && !prefs.mobileCrosshairEnabled) ? intent.aimPoint : { x: 0, y: 0 };
        this.interaction.update(aimPoint);
        const pos = this.player.position;
        if (this.el.coordinates) this.el.coordinates.textContent = "XYZ: " + Math.floor(pos.x) + " / " + Math.floor(pos.y) + " / " + Math.floor(pos.z);
        this.updateGameplayNametag();
        if (intent.breakHeld && this.interaction.hit) {
          const hit = this.interaction.hit;
          const blockId = this.engine.world.getBlock(hit.x, hit.y, hit.z);
          const def = getBlockDef(blockId);
          const targetKey = hit.x + "," + hit.y + "," + hit.z;
          if (this.mode === "creative") {
            const result = this.interaction.tryBreak(this.mode);
            if (result && result.broken) this._resetBreaking();
          } else if (!def.survivalBreakable || !isFinite(def.breakTime)) {
            this._resetBreaking();
          } else {
            const heldId = this.inventory.getSelectedBlock();
            const heldTool = itemDefinition(heldId);
            const effectiveTool = heldTool && ((heldTool.tool === "pickaxe" && [BLOCK.STONE,BLOCK.COBBLESTONE].includes(blockId)) || (heldTool.tool === "axe" && [BLOCK.WOOD,BLOCK.PLANKS,BLOCK.CRAFTING_TABLE,BLOCK.OAK_DOOR,BLOCK.OAK_LADDER,BLOCK.OAK_TRAPDOOR].includes(blockId)) || (heldTool.tool === "shovel" && [BLOCK.DIRT,BLOCK.GRASS].includes(blockId)) || (heldTool.tool === "hoe" && blockId === BLOCK.LEAVES));
            const speed = effectiveTool ? (heldTool.tier === "stone" ? 5.0 : 2.8) : 1;
            const breakDuration = def.breakTime / speed;
            if (this._breakingTarget !== targetKey) { this._breakingTarget = targetKey; this._breakingElapsed = 0; }
            this._breakingElapsed += dt;
            const progress = Math.min(1, this._breakingElapsed / breakDuration);
            if (this.el.breakProgressFill) {
              this.el.breakProgressFill.style.width = (progress * 100) + "%";
              this.el.breakProgressFill.parentElement.classList.add("active");
            }
            if (progress >= 1) {
              const result = this.interaction.tryBreak(this.mode);
              if (result && result.broken) {
                const heldId = this.inventory.getSelectedBlock(); const heldTool = itemDefinition(heldId);
                const isStone = result.blockId === BLOCK.STONE;
                const hasCorrectTool = heldTool && ((heldTool.tool === "pickaxe" && [BLOCK.STONE,BLOCK.COBBLESTONE].includes(result.blockId)) || (heldTool.tool === "axe" && [BLOCK.WOOD,BLOCK.PLANKS,BLOCK.CRAFTING_TABLE,BLOCK.OAK_DOOR,BLOCK.OAK_LADDER,BLOCK.OAK_TRAPDOOR].includes(result.blockId)) || (heldTool.tool === "shovel" && [BLOCK.DIRT,BLOCK.GRASS].includes(result.blockId)) || (heldTool.tool === "hoe" && result.blockId === BLOCK.LEAVES));
                if (result.blockId === BLOCK.CHEST) {
                  const chestKey=result.x+","+result.y+","+result.z;
                  const contents=this.chests[chestKey]||[];
                  contents.forEach(entry=>{if(entry&&entry.id!=null){const amount=entry.count===-1?64:Math.max(1,Number(entry.count)||1);for(let n=0;n<amount;n++)this.engine.drops.spawn(entry.id,result.x,result.y,result.z);}});
                  delete this.chests[chestKey];
                }
                if (result.blockId === BLOCK.LEAVES) {
                  this.dropLeafLoot(result.x, result.y, result.z);
                } else if (result.blockId === BLOCK.OAK_SAPLING) {
                  this.engine.drops.spawn(ITEM.OAK_SAPLING, result.x, result.y, result.z);
                } else if (result.blockId === BLOCK.GIANT_OAK_SAPLING) {
                  this.engine.drops.spawn(ITEM.GIANT_OAK_SAPLING, result.x, result.y, result.z);
                } else if (!isStone || hasCorrectTool) {
                  this.engine.drops.spawn(isStone ? BLOCK.COBBLESTONE : result.blockId, result.x, result.y, result.z);
                }
                if (heldTool) this.inventory.damageSelectedTool();
              }
              this._resetBreaking();
            }
          }
        } else this._resetBreaking();
        this.engine.drops.update(dt, this.player.position, this.inventory);
        if (intent.placeRequested && !this._isEatingApple) {
          const selectedItem = this.inventory.getSelectedBlock();
          const hitBlock = this.interaction.hit ? this.engine.world.getBlock(this.interaction.hit.x,this.interaction.hit.y,this.interaction.hit.z) : BLOCK.AIR;
          if (selectedItem === ITEM.APPLE) {
            this.startEatingApple();
          } else if (hitBlock === BLOCK.CHEST) {
            this.openChest(this.interaction.hit.x,this.interaction.hit.y,this.interaction.hit.z);
          } else if (hitBlock === BLOCK.CRAFTING_TABLE) {
            this.openInventory(true);
          } else if (hitBlock === BLOCK.OAK_DOOR || hitBlock === BLOCK.OAK_TRAPDOOR) {
            if (this.interaction.tryInteract()) {
              const state = this.engine.world.getBlockState(this.interaction.hit.x, this.interaction.hit.y, this.interaction.hit.z);
              this.showBlockLabel(state.open ? "OPENED" : "CLOSED");
            }
          } else {
            const placeId = selectedItem === ITEM.OAK_SAPLING ? BLOCK.OAK_SAPLING : (selectedItem === ITEM.GIANT_OAK_SAPLING ? BLOCK.GIANT_OAK_SAPLING : selectedItem);
            const placed = this.interaction.tryPlace(placeId);
            if (placed && this.mode === "survival") this.inventory.consumeSelected();
          }
        }
      } else if (this.player) {
        this.cameraController.update(this.player);
      }
      if (this.el.stats) this.el.stats.textContent = "FPS: " + this.engine.fps;
      if (this.state === STATES.PLAYING && this.input) {
        if (this.input.touchMode || IS_TOUCH) {
          this.lookHint.style.display = "none";
        } else {
          this.lookHint.style.display = (this.input.pointerLocked || this._inventoryOpen) ? "none" : "block";
        }
      } else this.lookHint.style.display = "none";
    },

    dropLeafLoot(x, y, z) {
      // Apple drops are guaranteed once per 20 leaves, rather than relying
      // on a random roll that can produce extremely long unlucky streaks.
      this._leavesBrokenForApple = (this._leavesBrokenForApple || 0) + 1;
      if (this._leavesBrokenForApple >= 20) {
        this._leavesBrokenForApple -= 20;
        this.engine.drops.spawn(ITEM.APPLE, x, y, z);
      }

      // Other leaf drops use independent probability rolls.
      if (Math.random() < 0.05) {
        this.engine.drops.spawn(ITEM.OAK_SAPLING, x, y, z);
      }
      if (Math.random() < 0.001) {
        this.engine.drops.spawn(ITEM.GIANT_OAK_SAPLING, x, y, z);
      }
      if (Math.random() < 0.02) {
        this.engine.drops.spawn(ITEM.STICK, x, y, z);
      }
    },

    dropSelectedItem() {
      const index = this.inventory.selected;
      const itemId = this.inventory.slots[index];
      if (itemId === null || itemId === undefined) return false;
      const count = this.inventory.counts[index];
      const dropCount = 1;
      const pos = this.player.position;
      const dropX = Math.floor(pos.x + Math.sin(this.player.yaw) * 0.8);
      const dropY = Math.floor(pos.y + 0.7);
      const dropZ = Math.floor(pos.z - Math.cos(this.player.yaw) * 0.8);
      this.engine.drops.spawn(itemId, dropX, dropY, dropZ);
      if (count !== Infinity && count > dropCount) {
        this.inventory.counts[index] = count - dropCount;
      } else if (count !== Infinity) {
        this.inventory.slots[index] = null;
        this.inventory.counts[index] = 0;
        this.inventory.durability[index] = 0;
      }
      this.refreshInventoryUI();
      if (this.inventory.onChange) this.inventory.onChange();
      return true;
    },

    startEatingApple() {
      if (this._isEatingApple || this.inventory.getSelectedBlock() !== ITEM.APPLE) return false;
      if (this.hunger >= 100 && this.health >= 100) { this.showBlockLabel("HEALTH AND HUNGER FULL"); return false; }
      this._isEatingApple = true; this._eatingElapsed = 0;
      if (this.el.eatProgress) this.el.eatProgress.classList.add("active");
      if (this.el.eatProgressFill) this.el.eatProgressFill.style.width = "0%";
      this.showBlockLabel("EATING APPLE");
      return true;
    },
    finishEatingApple() {
      if (!this._isEatingApple) return;
      this.inventory.consumeSelected();

      // Food fills hunger first; any overflow is converted into health.
      const foodValue = 25;
      const hungerRestored = Math.min(foodValue, Math.max(0, 100 - this.hunger));
      const healthRestored = Math.min(foodValue - hungerRestored, Math.max(0, 100 - this.health));
      this.hunger = Math.min(100, this.hunger + hungerRestored);
      this.health = Math.min(100, this.health + healthRestored);

      this._isEatingApple = false; this._eatingElapsed = 0;
      if (this.el.eatProgress) this.el.eatProgress.classList.remove("active");
      if (this.el.eatProgressFill) this.el.eatProgressFill.style.width = "0%";
      this.updateHungerUI();
      this.updateHealthUI();
      const restored = [];
      if (hungerRestored > 0) restored.push("HUNGER +" + Math.round(hungerRestored));
      if (healthRestored > 0) restored.push("HEALTH +" + Math.round(healthRestored));
      this.showBlockLabel(restored.length ? restored.join(" | ") : "FOOD CONSUMED");
      this.hasUnsavedChanges = true; this.requestAutosave();
    },
    cancelEatingApple() {
      this._isEatingApple = false; this._eatingElapsed = 0;
      if (this.el.eatProgress) this.el.eatProgress.classList.remove("active");
      if (this.el.eatProgressFill) this.el.eatProgressFill.style.width = "0%";
    },
    damagePlayer(amount) {
      if (this.mode !== "survival" || this.state !== STATES.PLAYING || this.health <= 0) return;
      this.health = Math.max(0, this.health - Math.max(0, Number(amount) || 0));
      this.updateHealthUI();
      this.hasUnsavedChanges = true;
      if (this.health <= 0) {
        this.showBlockLabel("YOU DIED — RESPAWNING");
        this.health = 100;
        this.placePlayerAtSpawn();
        this.player.velocityY = 0;
        this.player.onGround = false;
        this.player._fallPeakY = this.player.position.y;
        this.updateHealthUI();
        this.hasUnsavedChanges = true;
        this.requestAutosave();
      }
    },
    updateHealthUI() {
      const value = Math.max(0, Math.min(100, this.health));
      if (this.el.healthFill) this.el.healthFill.style.width = value + "%";
      if (this.el.healthValue) this.el.healthValue.textContent = Math.round(value) + "%";
    },
    updateHungerUI() {
      const value = Math.max(0, Math.min(100, this.hunger));
      if (this.el.hungerFill) this.el.hungerFill.style.width = value + "%";
      if (this.el.hungerValue) this.el.hungerValue.textContent = Math.round(value) + "%";
    },
    _resetBreaking() {
      this._breakingTarget = null;
      this._breakingElapsed = 0;
      if (this.el.breakProgressFill) {
        this.el.breakProgressFill.style.width = "0%";
        this.el.breakProgressFill.parentElement.classList.remove("active");
      }
    },

    setState(next) {
      this.state = next;
      if (next !== STATES.PLAYING && this.el.gameNametag) this.el.gameNametag.style.display = "none";
      if (this.el.loadingScreen) this.el.loadingScreen.classList.toggle("hidden", next !== STATES.LOADING);
      if (this.el.menuScreen) {
        const showMenu = next === STATES.MENU;
        this.el.menuScreen.classList.toggle("hidden", !showMenu);
        // Keep the menu's visibility explicit so stale/legacy CSS cannot leave
        // the WebGL canvas as the only visible layer on startup.
        if (showMenu) {
          this.el.menuScreen.style.setProperty("display", "flex", "important");
          this.el.menuScreen.style.setProperty("visibility", "visible", "important");
          this.el.menuScreen.style.setProperty("opacity", "1", "important");
          this.el.menuScreen.style.setProperty("z-index", "100", "important");
        } else {
          this.el.menuScreen.style.removeProperty("display");
          this.el.menuScreen.style.removeProperty("visibility");
          this.el.menuScreen.style.removeProperty("opacity");
          this.el.menuScreen.style.removeProperty("z-index");
        }
      }
      if (this.el.hud) this.el.hud.classList.toggle("hidden", next !== STATES.PLAYING && next !== STATES.PAUSED);
      if (this.el.errorOverlay) this.el.errorOverlay.classList.toggle("hidden", next !== STATES.ERROR);
      if (this.el.stateLabel) this.el.stateLabel.textContent = next === STATES.PLAYING ? (this.mode === "creative" ? "Creative" : "Survival") : next.charAt(0).toUpperCase() + next.slice(1);
      this.updateCrosshairVisibility();
      if (next !== STATES.PLAYING && this.input && !this._inventoryOpen) {
        this.input.setEnabled(false);
      }
      if (next === STATES.PLAYING && this.input && !this._inventoryOpen) {
        this.input.setEnabled(true);
      }
      if (this.characterPreview) {
        if (next === STATES.MENU) this.characterPreview.start();
        else if (next !== STATES.PAUSED) this.characterPreview.stop();
      }
      this._updateSelectedItemName();
    }
  };

  window.__setLabel("Booting"); window.__setProgress(99);
  game.boot();
  game.start();
  window.__naixbox = { game, settings, IS_TOUCH };
} catch (err) {
  window.__showError("module", err);
}
