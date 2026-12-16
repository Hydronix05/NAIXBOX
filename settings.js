const DEFAULTS = {
  world: { chunkSize: 16, worldHeight: 165, minY: -100, maxY: 64, renderDistance: 4 },
  player: { moveSpeed: 5.0, jumpStrength: 8.0, gravity: 22.0, mouseSensitivity: 0.0025, sprintMultiplier: 1.55, crouchMultiplier: 0.32, flySpeed: 8.5 },
  graphics: { fov: 75, near: 0.1, far: 500, quality: "low" },
  app: { version: "0.4.0" }
};

export const settings = JSON.parse(JSON.stringify(DEFAULTS));
export const keybinds = {
  forward: ["KeyW", "ArrowUp"], back: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"],
  jump: ["Space"], sprint: ["ShiftLeft", "ShiftRight"],
  crouch: ["KeyC", "ControlLeft"], inventory: ["KeyE", "Tab"],
  cameraCycle: ["KeyP"], zoom: ["KeyV"], dropItem: ["KeyQ"],
  primaryAction: ["KeyR"], secondaryAction: ["KeyF"],
  hotbar1: ["Digit1"], hotbar2: ["Digit2"], hotbar3: ["Digit3"],
  hotbar4: ["Digit4"], hotbar5: ["Digit5"], hotbar6: ["Digit6"],
  hotbar7: ["Digit7"], hotbar8: ["Digit8"], hotbar9: ["Digit9"], hotbar10: ["Digit0"]
};
export const mouseBinds = { firstAction: 0, secondAction: 2 };
export const prefs = { autoJumpEnabled: true, mobileCrosshairEnabled: true, crouchToggleEnabled: false };

const STORAGE_KEY = "naixbox-settings-v3";
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  const previous = saved || JSON.parse(localStorage.getItem("naixbox-settings-v2") || "null");
  if (previous && typeof previous === "object") {
    if (previous.keybinds && typeof previous.keybinds === "object") {
      for (const action of Object.keys(keybinds)) {
        const value = previous.keybinds[action];
        if (Array.isArray(value)) keybinds[action] = value.filter(v => typeof v === "string").slice(0, 3);
        else if (typeof value === "string") keybinds[action] = [value];
      }
    }
    if (previous.mouseBinds && typeof previous.mouseBinds === "object") {
      if ([0, 1, 2].includes(previous.mouseBinds.firstAction)) mouseBinds.firstAction = previous.mouseBinds.firstAction;
      if ([0, 1, 2].includes(previous.mouseBinds.secondAction)) mouseBinds.secondAction = previous.mouseBinds.secondAction;
    }
    Object.assign(prefs, previous.prefs || {});
  } else {
    const oldBinds = JSON.parse(localStorage.getItem("naixbox-keybinds-v1") || "null");
    if (oldBinds) for (const action of Object.keys(keybinds)) if (oldBinds[action]) keybinds[action] = [oldBinds[action]];
    const oldAuto = localStorage.getItem("naixbox-autojump-v1");
    const oldCross = localStorage.getItem("naixbox-mobile-crosshair-v1");
    if (oldAuto !== null) prefs.autoJumpEnabled = oldAuto === "true";
    if (oldCross !== null) prefs.mobileCrosshairEnabled = oldCross === "true";
  }
} catch (_) {}

export function saveSettings() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ keybinds, mouseBinds, prefs })); } catch (_) {}
}
export function hasBinding(action, keyOrSet) {
  const bindings = keybinds[action] || [];
  if (keyOrSet instanceof Set) return bindings.some(code => keyOrSet.has(code));
  return bindings.includes(keyOrSet);
}
saveSettings();
