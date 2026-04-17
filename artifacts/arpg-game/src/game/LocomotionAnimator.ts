import * as THREE from 'three';

/**
 * Directional locomotion blend tree for the player.
 *
 * Holds long-running AnimationActions for every locomotion clip
 * (Idle / Walk / Run / StrafeLeft / StrafeRight / StrafeLeftWalk /
 * StrafeRightWalk) and crossfades their weights every frame based on the
 * current input direction and speed. One-shot clips (Attack, Block, Jump)
 * are layered on top via `playOneShot` and temporarily mute the locomotion
 * layer until they finish.
 *
 * Weight blending is exponential smoothing — frame-rate independent and
 * snappy without being twitchy.
 */
export class LocomotionAnimator {
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private targetWeights = new Map<string, number>();
  private currentWeights = new Map<string, number>();

  /** Names of clips that participate in the locomotion blend. */
  private readonly LOCO = [
    'Idle',
    'Walk',
    'Run',
    'StrafeLeft',
    'StrafeRight',
    'StrafeLeftWalk',
    'StrafeRightWalk',
  ];

  private oneShotAction: THREE.AnimationAction | null = null;
  private oneShotName: string | null = null;
  private oneShotEndTime = 0;

  constructor(mixer: THREE.AnimationMixer, clips: THREE.AnimationClip[]) {
    this.mixer = mixer;

    for (const name of this.LOCO) {
      const clip = THREE.AnimationClip.findByName(clips, name);
      if (!clip) continue;
      const action = mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.weight = name === 'Idle' ? 1 : 0;
      action.play();
      this.actions.set(name, action);
      this.targetWeights.set(name, name === 'Idle' ? 1 : 0);
      this.currentWeights.set(name, name === 'Idle' ? 1 : 0);
    }
  }

  /**
   * Set the desired locomotion state for this frame.
   *
   * @param forward  -1 (back) → 1 (forward), in input space
   * @param strafe   -1 (left) → 1 (right), in input space
   * @param speed01  0 = stationary, 0.5 = walking, 1.0 = running
   */
  setMovement(forward: number, strafe: number, speed01: number) {
    const inputMag = Math.hypot(forward, strafe);

    if (inputMag < 0.05 || speed01 < 0.05) {
      // Idle
      this.setTarget('Idle', 1);
      for (const name of this.LOCO) if (name !== 'Idle') this.setTarget(name, 0);
      return;
    }

    // Compute fwd/strafe weights so they sum to inputMag (each direction
    // contributes proportionally to the input vector).
    const fwdAbs = Math.abs(forward);
    const strafeAbs = Math.abs(strafe);
    const total = fwdAbs + strafeAbs || 1;
    const fwdWeight = fwdAbs / total;     // 0..1
    const strafeWeight = strafeAbs / total;

    // Walk vs Run blend by speed (0.5 = walk, 1.0 = run).
    const runMix = THREE.MathUtils.clamp((speed01 - 0.5) / 0.5, 0, 1);
    const walkMix = 1 - runMix;

    // Forward / backward — we don't have a back clip, so play Walk reversed
    // by setting timeScale negative when forward < 0.
    const walkAction = this.actions.get('Walk');
    const runAction = this.actions.get('Run');
    if (walkAction) walkAction.timeScale = forward >= 0 ? 1 : -1;
    if (runAction) runAction.timeScale = forward >= 0 ? 1 : -1;

    this.setTarget('Walk', fwdWeight * walkMix);
    this.setTarget('Run', fwdWeight * runMix);

    // Strafe — pick left/right based on sign.
    const strafeBase = strafe < 0 ? 'StrafeLeft' : 'StrafeRight';
    const strafeWalk = strafe < 0 ? 'StrafeLeftWalk' : 'StrafeRightWalk';
    const strafeOpposite = strafe < 0 ? 'StrafeRight' : 'StrafeLeft';
    const strafeWalkOpp = strafe < 0 ? 'StrafeRightWalk' : 'StrafeLeftWalk';

    this.setTarget(strafeWalk, strafeWeight * walkMix);
    this.setTarget(strafeBase, strafeWeight * runMix);
    this.setTarget(strafeOpposite, 0);
    this.setTarget(strafeWalkOpp, 0);

    // Idle fades out while moving.
    this.setTarget('Idle', 0);
  }

  /** Play a one-shot animation (Attack/Block/Jump) above the loco layer. */
  playOneShot(name: string, clips: THREE.AnimationClip[], duration: number) {
    const clip = THREE.AnimationClip.findByName(clips, name);
    if (!clip) return;
    const action = this.mixer.clipAction(clip);
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.fadeIn(0.08).play();
    if (this.oneShotAction && this.oneShotAction !== action) {
      this.oneShotAction.fadeOut(0.1);
    }
    this.oneShotAction = action;
    this.oneShotName = name;
    this.oneShotEndTime = performance.now() + duration * 1000;
  }

  /** Tick weight smoothing every frame. Call after `setMovement`. */
  update(dt: number) {
    // Smooth each locomotion weight toward its target.
    const k = 14;
    const t = 1 - Math.exp(-k * dt);

    // While a one-shot is active, mute locomotion layer.
    const oneShotActive = this.oneShotAction != null && performance.now() < this.oneShotEndTime;
    const damp = oneShotActive ? 0.0 : 1.0;

    for (const name of this.LOCO) {
      const action = this.actions.get(name);
      if (!action) continue;
      const target = (this.targetWeights.get(name) ?? 0) * damp;
      const current = THREE.MathUtils.lerp(this.currentWeights.get(name) ?? 0, target, t);
      this.currentWeights.set(name, current);
      action.weight = current;
    }

    if (oneShotActive && this.oneShotAction) {
      this.oneShotAction.weight = 1;
    } else if (this.oneShotAction) {
      this.oneShotAction.fadeOut(0.15);
      this.oneShotAction = null;
      this.oneShotName = null;
    }
  }

  private setTarget(name: string, weight: number) {
    if (this.actions.has(name)) this.targetWeights.set(name, weight);
  }
}
