import GUI from 'lil-gui';
import * as THREE from 'three';

/**
 * Runtime tuning panel powered by lil-gui. Toggle visibility with the
 * backtick key (`). Keeps a reference to the live engine so changes
 * apply immediately without a reload.
 *
 * The panel intentionally only exposes safe, reversible knobs — anything
 * that would corrupt game state (e.g. wave, inventory) lives elsewhere.
 */

interface DebugDeps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  /** Setter for first-person camera FOV (PlayerController also has one). */
  fpCamera?: THREE.PerspectiveCamera;
  /** Force a one-shot shadow map regen (useful after moving the sun). */
  forceShadowUpdate: () => void;
  /** Reset player to origin. */
  resetPlayer: () => void;
}

export class DebugPanel {
  private gui: GUI;
  private deps: DebugDeps;
  private visible = false;

  constructor(deps: DebugDeps) {
    this.deps = deps;
    this.gui = new GUI({ title: 'Debug (` to toggle)', width: 280 });
    this.gui.domElement.style.zIndex = '10000';
    this.hide();

    this.buildCameraFolder();
    this.buildRendererFolder();
    this.buildSceneFolder();
    this.buildActionsFolder();

    document.addEventListener('keydown', this.onKey);
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'Backquote') { this.toggle(); e.preventDefault(); }
  };

  private buildCameraFolder() {
    const f = this.gui.addFolder('Camera');
    const cam = this.deps.camera;
    const proxy = {
      fov: cam.fov,
      far: cam.far,
    };
    f.add(proxy, 'fov', 50, 110, 1).onChange((v: number) => {
      cam.fov = v;
      cam.updateProjectionMatrix();
      if (this.deps.fpCamera) {
        this.deps.fpCamera.fov = v;
        this.deps.fpCamera.updateProjectionMatrix();
      }
    });
    f.add(proxy, 'far', 80, 600, 10).onChange((v: number) => {
      cam.far = v;
      cam.updateProjectionMatrix();
      if (this.deps.fpCamera) {
        this.deps.fpCamera.far = v;
        this.deps.fpCamera.updateProjectionMatrix();
      }
    });
  }

  private buildRendererFolder() {
    const f = this.gui.addFolder('Renderer');
    const r = this.deps.renderer;
    const proxy = {
      exposure: r.toneMappingExposure,
      shadowsAuto: r.shadowMap.autoUpdate,
    };
    f.add(proxy, 'exposure', 0.2, 2.5, 0.05).onChange((v: number) => {
      r.toneMappingExposure = v;
    });
    f.add(proxy, 'shadowsAuto').onChange((v: boolean) => {
      r.shadowMap.autoUpdate = v;
      if (v) r.shadowMap.needsUpdate = true;
    });
  }

  private buildSceneFolder() {
    const f = this.gui.addFolder('Atmosphere');
    const fog = this.deps.scene.fog as THREE.FogExp2 | THREE.Fog | null;
    if (fog instanceof THREE.FogExp2) {
      f.add(fog, 'density', 0.001, 0.05, 0.0005);
    }
    // Toggle key static helpers (axes etc) — handled by SceneBuilder if added later.
  }

  private buildActionsFolder() {
    const f = this.gui.addFolder('Actions');
    f.add({ shadows: () => this.deps.forceShadowUpdate() }, 'shadows').name('Force shadow regen');
    f.add({ reset: () => this.deps.resetPlayer() }, 'reset').name('Reset player to origin');
  }

  show() { this.gui.domElement.style.display = ''; this.visible = true; }
  hide() { this.gui.domElement.style.display = 'none'; this.visible = false; }
  toggle() { this.visible ? this.hide() : this.show(); }

  dispose() {
    document.removeEventListener('keydown', this.onKey);
    this.gui.destroy();
  }
}
