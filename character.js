// Shared player model and settings preview. Both use the same geometry and skin UVs.
export class CharacterModel {
  constructor(scene, THREE) {
    this.THREE = THREE;
    this.group = new THREE.Group();
    this.parts = {};
    this.skinMaterials = [];
    this.overlayMaterials = [];

    const skin = new THREE.MeshLambertMaterial({ color: 0xc99570 });
    this.skinMaterials.push(skin);
    const overlay = new THREE.MeshLambertMaterial({
      color: 0xffffff, transparent: true, alphaTest: 0.08,
      depthWrite: false, side: THREE.DoubleSide
    });
    this.overlayMaterials.push(overlay);
    const dark = new THREE.MeshLambertMaterial({ color: 0x25201d });

    const box = (w, h, d, material, rects) => {
      const geometry = new THREE.BoxGeometry(w, h, d);
      if (rects) {
        const uv = geometry.attributes.uv;
        // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z.
        for (let face = 0; face < 6; face++) {
          const r = rects[face];
          for (let v = 0; v < 4; v++) {
            const i = face * 4 + v;
            const u0 = uv.getX(i), v0 = uv.getY(i);
            uv.setXY(i, (r[0] + u0 * r[2]) / 64, 1 - (r[1] + (1 - v0) * r[3]) / 64);
          }
        }
        uv.needsUpdate = true;
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      return mesh;
    };

    const headUV = [[0,8,8,8],[16,8,8,8],[8,0,8,8],[16,0,8,8],[24,8,8,8],[8,8,8,8]];
    const headOverlayUV = [[40,8,8,8],[56,8,8,8],[48,0,8,8],[56,0,8,8],[48,8,8,8],[32,8,8,8]];
    const bodyUV = [[16,20,4,12],[28,20,4,12],[20,16,8,4],[28,16,8,4],[32,20,8,12],[20,20,8,12]];
    const bodyOverlayUV = [[16,36,4,12],[28,36,4,12],[20,32,8,4],[28,32,8,4],[32,36,8,12],[20,36,8,12]];
    const armUV = [[40,20,4,12],[48,20,4,12],[44,16,4,4],[48,16,4,4],[52,20,4,12],[44,20,4,12]];
    const armOverlayUV = [[40,36,4,12],[48,36,4,12],[44,32,4,4],[48,32,4,4],[52,36,4,12],[44,36,4,12]];
    const leftArmUV = [[32,52,4,12],[40,52,4,12],[36,48,4,4],[40,48,4,4],[44,52,4,12],[36,52,4,12]];
    const leftArmOverlayUV = [[48,52,4,12],[56,52,4,12],[52,48,4,4],[56,48,4,4],[60,52,4,12],[52,52,4,12]];
    const legUV = [[0,20,4,12],[8,20,4,12],[4,16,4,4],[8,16,4,4],[12,20,4,12],[4,20,4,12]];
    const legOverlayUV = [[0,36,4,12],[8,36,4,12],[4,32,4,4],[8,32,4,4],[12,36,4,12],[4,36,4,12]];
    const leftLegUV = [[16,52,4,12],[24,52,4,12],[20,48,4,4],[24,48,4,4],[28,52,4,12],[20,52,4,12]];
    const leftLegOverlayUV = [[0,52,4,12],[8,52,4,12],[4,48,4,4],[8,48,4,4],[12,52,4,12],[4,52,4,12]];

    const torso = box(0.5, 0.75, 0.25, skin, bodyUV);
    torso.position.y = 1.125; this.group.add(torso); this.parts.torso = torso;
    const jacket = box(0.515, 0.765, 0.265, overlay, bodyOverlayUV);
    jacket.position.y = 1.125; this.group.add(jacket); this.parts.jacket = jacket;

    const head = new THREE.Group(); head.position.y = 1.5;
    const headCube = box(0.5, 0.5, 0.5, skin, headUV); headCube.position.y = 0.25; head.add(headCube);
    const headLayer = box(0.515, 0.515, 0.515, overlay, headOverlayUV); headLayer.position.y = 0.25; head.add(headLayer);
    for (const x of [-0.11, 0.11]) { const eye = box(0.055, 0.055, 0.018, dark); eye.position.set(x, 0.28, -0.259); head.add(eye); }
    this.group.add(head); this.parts.head = head;

    const makeArm = (name, x, baseUV, outerUV) => {
      const pivot = new THREE.Group(); pivot.position.set(x, 1.5, 0);
      const arm = box(0.25, 0.75, 0.25, skin, baseUV); arm.position.y = -0.375; pivot.add(arm);
      const sleeve = box(0.265, 0.765, 0.265, overlay, outerUV); sleeve.position.y = -0.375; pivot.add(sleeve);
      this.group.add(pivot); this.parts[name] = pivot;
    };
    makeArm("leftArm", -0.375, leftArmUV, leftArmOverlayUV);
    makeArm("rightArm", 0.375, armUV, armOverlayUV);

    const makeLeg = (name, x, baseUV, outerUV) => {
      const pivot = new THREE.Group(); pivot.position.set(x, 0.75, 0);
      const leg = box(0.25, 0.75, 0.25, skin, baseUV); leg.position.y = -0.375; pivot.add(leg);
      const pants = box(0.265, 0.765, 0.265, overlay, outerUV); pants.position.y = -0.375; pivot.add(pants);
      this.group.add(pivot); this.parts[name] = pivot;
    };
    makeLeg("leftLeg", -0.125, leftLegUV, leftLegOverlayUV);
    makeLeg("rightLeg", 0.125, legUV, legOverlayUV);

    this.upperBody = new THREE.Group();
    this.upperBody.position.y = 0.75;
    [this.parts.torso, this.parts.jacket, this.parts.head, this.parts.leftArm, this.parts.rightArm].forEach(part => {
      part.position.y -= 0.75;
      this.upperBody.add(part);
    });
    this.group.add(this.upperBody);
    scene.add(this.group);
    this.scene = scene;
    this.skinTexture = null;
    this.bodyType = "wide";
    this.setBodyType("wide");
  }

  setSkinImage(image) {
    const THREE = this.THREE;
    if (this.skinTexture) this.skinTexture.dispose();
    const texture = new THREE.CanvasTexture(image);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    for (const material of this.skinMaterials) {
      material.map = texture; material.color.set(0xffffff); material.needsUpdate = true;
    }
    for (const material of this.overlayMaterials) {
      material.map = texture; material.needsUpdate = true;
    }
    this.skinTexture = texture;
  }

  resetSkin() {
    if (this.skinTexture) { this.skinTexture.dispose(); this.skinTexture = null; }
    for (const material of this.skinMaterials) {
      material.map = null; material.color.set(0xc99570); material.needsUpdate = true;
    }
    for (const material of this.overlayMaterials) {
      material.map = null; material.needsUpdate = true;
    }
  }

  setBodyType(type) {
    this.bodyType = type === "slim" ? "slim" : "wide";
    const slim = this.bodyType === "slim";
    this.parts.torso.scale.x = slim ? 0.9 : 1;
    this.parts.jacket.scale.x = slim ? 0.9 : 1;
    this.parts.leftArm.scale.x = slim ? 0.75 : 1;
    this.parts.rightArm.scale.x = slim ? 0.75 : 1;
    this.parts.leftArm.position.x = slim ? -0.34375 : -0.375;
    this.parts.rightArm.position.x = slim ? 0.34375 : 0.375;
    this.parts.leftLeg.scale.x = slim ? 0.9 : 1;
    this.parts.rightLeg.scale.x = slim ? 0.9 : 1;
  }

  update(player, intent, elapsed, visible) {
    this.group.visible = visible;
    this.group.position.set(player.position.x, player.position.y, player.position.z);
    this.group.rotation.y = player.yaw;
    this.upperBody.rotation.x = player.crouching ? 0.98 : 0;
    this.upperBody.position.y = 0.75;
    const moving = Math.min(1, Math.hypot(intent.moveX || 0, intent.moveZ || 0));
    const rate = intent.sprint ? 12 : 8;
    const swing = Math.sin(elapsed * rate) * moving * (player.crouching ? 0.18 : 0.62);
    this.parts.leftArm.rotation.x = swing; this.parts.rightArm.rotation.x = -swing;
    this.parts.leftLeg.rotation.x = (player.crouching ? -0.34 : 0) - swing;
    this.parts.rightLeg.rotation.x = (player.crouching ? -0.34 : 0) + swing;
    this.parts.head.rotation.x = 0;
    if (!player.onGround && !player.flying) {
      this.parts.leftArm.rotation.x = -0.45; this.parts.rightArm.rotation.x = -0.45;
      this.parts.leftLeg.rotation.x = 0.22; this.parts.rightLeg.rotation.x = -0.22;
    }
    if (player.crouching) {
      this.parts.head.rotation.x = -0.08;
      this.parts.leftArm.rotation.x = -0.28;
      this.parts.rightArm.rotation.x = -0.28;
    }
  }
}

export class CharacterPreview {
  constructor(canvas, THREE) {
    this.canvas = canvas;
    this.THREE = THREE;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x46505e, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.25);
    key.position.set(3, 5, 4); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x9bb8e8, 0.35);
    fill.position.set(-3, 2, -3); this.scene.add(fill);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    this.camera.position.set(2.5, 1.55, 4.6);
    this.camera.lookAt(0, 1.05, 0);
    this.model = new CharacterModel(this.scene, THREE);
    this.model.group.position.set(0, 0, 0);
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.setClearColor(0x000000, 0);
    this.running = false;
    this.frame = 0;
    this.lastRender = 0;
    this._resize = () => this.resize();
    window.addEventListener("resize", this._resize);
    this.resize();
    this.renderOnce();
  }

  resize() {
    const width = Math.max(1, this.canvas.clientWidth || 220);
    const height = Math.max(1, this.canvas.clientHeight || 260);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (!this.running) this.renderOnce();
  }

  setSkinImage(image) { this.model.setSkinImage(image); this.renderOnce(); }
  resetSkin() { this.model.resetSkin(); this.renderOnce(); }
  setBodyType(type) { this.model.setBodyType(type); this.renderOnce(); }

  renderOnce() { this.renderer.render(this.scene, this.camera); }
  start() {
    if (this.running) return;
    this.resize();
    this.running = true;
    const tick = (time) => {
      if (!this.running) return;
      this.frame = requestAnimationFrame(tick);
      if (time - this.lastRender < 33) return;
      this.lastRender = time;
      this.model.group.rotation.y = (time / 1000) * 0.55;
      this.renderer.render(this.scene, this.camera);
    };
    this.frame = requestAnimationFrame(tick);
  }
  stop() {
    this.running = false;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.renderOnce();
  }
  dispose() {
    this.stop();
    window.removeEventListener("resize", this._resize);
    if (this.model) {
      this.scene.remove(this.model.group);
      if (this.model.skinTexture) this.model.skinTexture.dispose();
    }
    this.renderer.dispose();
  }
}
