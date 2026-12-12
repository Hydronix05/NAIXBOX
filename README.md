# NAIXBOX V9.2 — Lightweight rotating home panorama

A lightweight browser-based voxel sandbox. All source files are kept at the ZIP root for direct upload into XDev / OneCompiler.

## Files

- `index.html` — app layout, world menu, settings, and startup/error handling
- `style.css` — game and interface styling
- `main.js` — voxel engine, chunks, player, inventory, interaction, and world-management flow
- `three.module.js` — bundled Three.js 0.160.0 ES module used for local rendering and offline startup
- `world-storage.js` — IndexedDB world storage and portable backup import/export
- `settings.js` — saved preferences and configurable controls
- `blocks.js` — stable block IDs and block definitions/registry
- `character.js` — shared 3D player model, skin layers, and rotating menu preview
- `manifest.webmanifest` — install metadata and app icons
- `sw.js` — versioned same-origin app-shell cache
- `pwa.js` — service-worker registration and install prompt
- `menu-panorama.js` — lightweight 2D voxel-island panorama for the home screen
- `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` — app icons for supported install surfaces

## V7 world management (retained)

- Survival and Creative are saved per world. The main menu now uses a single Play action for the selected world.
- Create worlds with a name, game mode, and random or custom seed.
- Saved worlds are stored locally in IndexedDB. World identity is a persistent unique ID.
- The terrain is regenerated from the saved seed. Only changed blocks are stored, including air overrides for removed blocks, and reapplied as chunks load or reload.
- Player position, view direction, flying state, inventory, and active dropped items are included in world saves.
- Rename and delete saved worlds from the world list.
- Drag a saved world into the selection drop area, or select it directly, then press Play.
- Uploaded `.naixworld` backups appear temporarily in the world list. They are not stored locally unless the player chooses Import to device.
- If an uploaded backup has the same World ID as a local world, the player chooses which version becomes the main local copy.
- Game Settings includes Local Autosave and optional World Thumbnails. Autosave is enabled by default; thumbnails are disabled by default. Turning thumbnails off removes stored thumbnail previews. Previews are small seed-based topographic maps, not full-resolution screenshots.
- With autosave disabled, Export World Backup manually saves the current world locally and downloads a portable backup file.
- Player name is editable in Settings → Character and appears above the character in the menu and gameplay.

## V8.2 crafting and tools

- Added Oak Planks, Cobblestone, and Crafting Table blocks with dedicated pixel textures.
- Breaking natural Stone in Survival takes longer by hand and drops no item. A Pickaxe makes it faster and drops Cobblestone.
- Logs can be crafted into four Oak Planks; two vertically placed Planks craft four Sticks; four Planks craft a Crafting Table.
- The inventory has a 2×2 quick-crafting recipe list. Right-click / use a placed Crafting Table to open the 3×3 tool recipe list.
- Added Wooden and Stone Pickaxes, Axes, Swords, Shovels, and Hoes, each with custom pixel-art inventory icons.
- Pickaxes are effective on stone/cobblestone, axes on logs/planks/crafting tables, shovels on dirt/grass, and hoes on leaves. Stone tools are faster than wooden tools.
- Tools have durability, which is retained in local world saves and portable backups.
- Creative catalogue includes the new blocks, Sticks, and all ten tools.
- No caves, ores, or farming are included in this update.

## Storage notes

World terrain is deterministic from its seed, so NAIXBOX does not store every generated voxel. It stores only changed block coordinates plus player/inventory/drop state. IndexedDB is used for world records; `localStorage` is reserved for small preferences. Thumbnail previews are opt-in. Browser storage limits still apply and can vary by device/browser.

A backup is a JSON-based `.naixworld` file. Keep copies somewhere safe if you want to move worlds between devices or protect them from browser data being cleared.

## V9 PWA foundation

- Added a web app manifest, theme color, Apple touch icon, and install icons.
- Added a versioned service worker that precaches the same-origin app shell and falls back to the cached app page for navigation while offline.
- Added a small install/status indicator. The install button appears only when the browser offers the install prompt.
- The service worker does not read, delete, migrate, or rewrite IndexedDB. Existing worlds and world-save schema are unchanged.
- Paths are relative, so the project can be hosted at a GitHub Pages repository subpath as well as a domain root.

### Important offline limitation

The game now imports Three.js from the same origin using `./three.module.js`, and the service worker includes that file in the versioned app-shell cache. This removes the runtime dependency on the unpkg CDN. The complete Three.js 0.160.0 ES module is included in `three.module.js`. The V9.1.1 service worker precaches it with the rest of the app shell. Open the deployed app online once and wait for the service-worker installation to finish before testing a cold offline launch.

## Run

Keep the project files together at the repository root. Publish over HTTPS (GitHub Pages supports this), then open the published site once while online so the service worker can install and cache the same-origin app shell. The matching Three.js 0.160.0 module is bundled locally. Wait for the service worker to finish installing the complete app shell before testing offline startup.

## Previous features retained

- Original 8×8 pixel block textures and cached isometric inventory icons.
- Chunk streaming and the V6.1 chunk-work pacing improvement.
- World terrain baseline at Y=0, five dirt layers, stone below, and bedrock at Y=-100.
- Survival block-breaking times, creative instant breaking, and unbreakable bedrock (now extended with tool-specific speeds).
- Rotating block drops with a five-minute despawn timer.
- Expanded inventory, hotbar movement, and searchable Creative block catalogue.
- Configurable keyboard/mouse controls and 64×64 Minecraft skin upload.


## V8.2 updates
- Corrected the block atlas vertical UV scale so all nine block rows sample the intended 8×8 texture tiles.
- Reworked crafting into an icon browser with category filters and a selected-recipe details panel. Crafting tables include all inventory recipes plus tool recipes.
- Changed dropped block items to fall under gravity and settle on solid ground instead of hovering.
- Replaced the crouch squash with a hinged upper-body lean and backward-bent legs.
- Added Slim/Wide body selection in Character Settings, saved locally and shared by the gameplay model and menu preview.
- Third-person camera modes hide the crosshair; first-person retains it.
- Inventory, hotbar and crafting surfaces now use a light-grey theme.
- Standing player collision height remains 2 blocks.

## Testing note
JavaScript syntax, project file references, archive integrity and static UI bindings were checked. Full browser gameplay, physics feel, and external Three.js loading still need to be tested on the target Chromebook.


## V9 compatibility / testing notes

- V9.1 is a PWA offline-dependency update, not a gameplay rewrite. The V8.2 gameplay files and IndexedDB save implementation are retained.
- The service worker cache version is `v9.1.1`; increment `CACHE_VERSION` in `sw.js` whenever app-shell files change.
- Static checks were run on JavaScript syntax, manifest JSON, required local file references, and ZIP integrity. Full browser install/offline testing and Chromebook gameplay testing remain necessary after publishing.


## V9.2 home screen

- Reworked the home-screen presentation to follow the NAIXBOX paper layout: player and settings on the left, play/load controls in the centre, and saved worlds plus backup tools on the right.
- Added a small, locally rendered 2D voxel-island panorama with a slow rotating camera illusion. It uses a low-resolution canvas, no external assets, and no additional 3D engine.
- The panorama is decorative only; the existing Three.js game renderer, player preview, world list, world creation, import/export, and IndexedDB saves remain separate and unchanged.
- The panorama script is included in the versioned service-worker app shell for offline availability.
