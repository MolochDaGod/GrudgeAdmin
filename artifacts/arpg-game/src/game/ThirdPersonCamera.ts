import * as THREE from 'three';

/**
 * Cinematic third-person camera with damped follow.
 * Based on the pattern from https://discourse.threejs.org/t/third-person-camera/18624
 *
 * The camera lerps toward an "ideal" offset and lookat in the player's local
 * frame, producing smooth, weighted movement instead of rigid attachment.
 */
export interface CameraTuning {
  /** Offset behind/above the player in local space (x=right, y=up, z=forward) */
  idealOffset: THREE.Vector3;
  /** Look-at point relative to player in local space */
  idealLookat: THREE.Vector3;
  /** Higher = snappier follow, lower = smoother lag (per-second smoothing constant) */
  follow: number;
  /** Higher = snappier look-at */
  look: number;
}

export const TUNING_THIRD_PERSON: CameraTuning = {
  idealOffset: new THREE.Vector3(0.6, 2.6, -4.0),
  idealLookat: new THREE.Vector3(0, 1.5, 6),
  follow: 6,
  look: 8,
};

export const TUNING_ARPG: CameraTuning = {
  idealOffset: new THREE.Vector3(0, 7.5, -5.5),
  idealLookat: new THREE.Vector3(0, 0.5, 4),
  follow: 5,
  look: 6,
};

export class ThirdPersonCamera {
  camera: THREE.PerspectiveCamera;
  currentPosition: THREE.Vector3 = new THREE.Vector3();
  currentLookat: THREE.Vector3 = new THREE.Vector3();
  initialized: boolean = false;

  // dynamic camera-orbit rotation (set externally from mouse)
  yawOffset: number = 0;
  pitchOffset: number = 0;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  /**
   * Compute the world-space ideal offset by rotating the local-space
   * idealOffset by the player's yaw + the camera's yawOffset (mouse orbit).
   */
  private calcIdealOffset(playerPos: THREE.Vector3, playerYaw: number, tuning: CameraTuning): THREE.Vector3 {
    const offset = tuning.idealOffset.clone();
    // apply pitch (rotate around X)
    offset.applyAxisAngle(new THREE.Vector3(1, 0, 0), this.pitchOffset);
    // apply yaw (rotate around Y) — combined player + orbit
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), playerYaw + this.yawOffset);
    offset.add(playerPos);
    return offset;
  }

  private calcIdealLookat(playerPos: THREE.Vector3, playerYaw: number, tuning: CameraTuning): THREE.Vector3 {
    const lookat = tuning.idealLookat.clone();
    lookat.applyAxisAngle(new THREE.Vector3(1, 0, 0), this.pitchOffset * 0.5);
    lookat.applyAxisAngle(new THREE.Vector3(0, 1, 0), playerYaw + this.yawOffset);
    lookat.add(playerPos);
    return lookat;
  }

  /**
   * Frame-rate independent damped follow.
   * @param dt delta time in seconds
   */
  update(dt: number, playerPos: THREE.Vector3, playerYaw: number, tuning: CameraTuning) {
    const idealOffset = this.calcIdealOffset(playerPos, playerYaw, tuning);
    const idealLookat = this.calcIdealLookat(playerPos, playerYaw, tuning);

    if (!this.initialized) {
      this.currentPosition.copy(idealOffset);
      this.currentLookat.copy(idealLookat);
      this.initialized = true;
    }

    // exponential smoothing: factor = 1 - exp(-k * dt)
    const tFollow = 1 - Math.exp(-tuning.follow * dt);
    const tLook = 1 - Math.exp(-tuning.look * dt);

    this.currentPosition.lerp(idealOffset, tFollow);
    this.currentLookat.lerp(idealLookat, tLook);

    this.camera.position.copy(this.currentPosition);
    this.camera.lookAt(this.currentLookat);
  }

  reset() {
    this.initialized = false;
    this.yawOffset = 0;
    this.pitchOffset = 0;
  }
}
