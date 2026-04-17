import * as THREE from 'three';
import { AbilityDef, Projectile, ParticleEffect } from './types';
import { ABILITIES } from './constants';
import { ExplosionVFX } from './ExplosionVFX';

export class AbilitySystem {
  scene: THREE.Scene;
  abilities: AbilityDef[];
  cooldowns: Record<string, number> = {};
  projectiles: Projectile[] = [];
  particles: ParticleEffect[] = [];
  explosions: ExplosionVFX;

  onAbilityUsed: ((id: string, remaining: number) => void) | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.abilities = ABILITIES.map(a => ({ ...a }));
    this.abilities.forEach(a => { this.cooldowns[a.id] = 0; });
    this.explosions = new ExplosionVFX(scene);
  }

  unlockAbility(abilityId: string) {
    const ability = this.abilities.find(a => a.id === abilityId);
    if (ability) ability.unlocked = true;
  }

  canUse(abilityId: string, mana: number): boolean {
    const ability = this.abilities.find(a => a.id === abilityId);
    if (!ability) return false;
    return ability.unlocked && this.cooldowns[abilityId] <= 0 && mana >= ability.manaCost;
  }

  use(
    abilityId: string,
    playerPos: THREE.Vector3,
    playerFwd: THREE.Vector3,
    currentMana: number,
    onDamage: (damage: number, isAoe: boolean) => void,
    onManaUse: (amount: number) => void,
    onBerserker: () => void
  ) {
    if (!this.canUse(abilityId, currentMana)) return;
    const ability = this.abilities.find(a => a.id === abilityId);
    if (!ability) return;

    onManaUse(ability.manaCost);
    this.cooldowns[abilityId] = ability.cooldown;
    this.onAbilityUsed?.(abilityId, ability.cooldown);

    switch (abilityId) {
      case 'whirlwind':
        this.doWhirlwind(playerPos, ability.damage, onDamage);
        break;
      case 'fireball':
        this.doFireball(playerPos, playerFwd, ability.damage, onDamage);
        break;
      case 'shield_bash':
        this.doShieldBash(playerPos, playerFwd, ability.damage, onDamage);
        break;
      case 'berserker_rage':
        onBerserker();
        this.doBerserkerEffect(playerPos);
        break;
      case 'lightning_strike':
        this.doLightningStrike(playerPos, playerFwd, ability.damage, onDamage);
        break;
    }
  }

  private doWhirlwind(pos: THREE.Vector3, damage: number, onDamage: (d: number, aoe: boolean) => void) {
    // AOE spin effect
    this.createSpinEffect(pos, 0x4fc3f7);
    onDamage(damage, true);
  }

  private doFireball(pos: THREE.Vector3, fwd: THREE.Vector3, damage: number, onDamage: (d: number, aoe: boolean) => void) {
    const geo = new THREE.SphereGeometry(0.25, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff6b35 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos).add(new THREE.Vector3(0, 1.4, 0));

    // Glow
    const glowGeo = new THREE.SphereGeometry(0.4, 8, 8);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xff3300, transparent: true, opacity: 0.4 });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    mesh.add(glow);

    const light = new THREE.PointLight(0xff6622, 3, 8);
    mesh.add(light);

    this.scene.add(mesh);

    const vel = fwd.clone().multiplyScalar(18).add(new THREE.Vector3(0, 1, 0));
    const projectile: Projectile = {
      mesh,
      velocity: vel,
      damage,
      lifetime: 3,
      owner: 'player',
    };
    this.projectiles.push(projectile);

    // Trail
    this.createTrail(mesh, 0xff6b35);
  }

  private doShieldBash(pos: THREE.Vector3, fwd: THREE.Vector3, damage: number, onDamage: (d: number, aoe: boolean) => void) {
    this.createImpactEffect(pos.clone().add(fwd.clone().multiplyScalar(2)).add(new THREE.Vector3(0, 1, 0)), 0x69f0ae);
    onDamage(damage, false);
  }

  private doBerserkerEffect(pos: THREE.Vector3) {
    this.createSpinEffect(pos, 0xef5350);
    // Red flame particles rising up
    const particleCount = 50;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = pos.x + (Math.random() - 0.5);
      positions[i * 3 + 1] = pos.y + Math.random() * 3;
      positions[i * 3 + 2] = pos.z + (Math.random() - 0.5);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xff2222, size: 0.15 });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.particles.push({ particles: points, lifetime: 1.5, maxLifetime: 1.5 });
  }

  private doLightningStrike(pos: THREE.Vector3, fwd: THREE.Vector3, damage: number, onDamage: (d: number, aoe: boolean) => void) {
    const strikePos = pos.clone().add(fwd.clone().multiplyScalar(8)).add(new THREE.Vector3(0, 0, 0));

    // Lightning bolt visual
    const points = [];
    for (let i = 0; i <= 8; i++) {
      const y = 20 - i * 2.5;
      const jitter = i < 8 ? (Math.random() - 0.5) * 0.8 : 0;
      points.push(new THREE.Vector3(strikePos.x + jitter, y, strikePos.z + jitter));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: 0xfff176, linewidth: 3 });
    const bolt = new THREE.Line(geo, mat);
    this.scene.add(bolt);

    const light = new THREE.PointLight(0xfff176, 5, 20);
    light.position.copy(strikePos).setY(5);
    this.scene.add(light);

    this.createImpactEffect(strikePos, 0xfff176);
    onDamage(damage, false);

    setTimeout(() => {
      this.scene.remove(bolt);
      this.scene.remove(light);
    }, 300);
  }

  private createSpinEffect(pos: THREE.Vector3, color: number) {
    const particleCount = 60;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2;
      const r = 2 + Math.random() * 2;
      positions[i * 3] = pos.x + Math.cos(angle) * r;
      positions[i * 3 + 1] = pos.y + 1 + Math.random() * 2;
      positions[i * 3 + 2] = pos.z + Math.sin(angle) * r;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.18 });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.particles.push({ particles: points, lifetime: 0.8, maxLifetime: 0.8 });
  }

  private createImpactEffect(pos: THREE.Vector3, color: number) {
    const particleCount = 30;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * 2;
      positions[i * 3] = pos.x + Math.cos(angle) * r;
      positions[i * 3 + 1] = pos.y + Math.random() * 2;
      positions[i * 3 + 2] = pos.z + Math.sin(angle) * r;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.15 });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.particles.push({ particles: pts, lifetime: 0.6, maxLifetime: 0.6 });
  }

  private createTrail(mesh: THREE.Mesh, color: number) {
    // Animate trail following projectile
    const interval = setInterval(() => {
      if (!this.scene.children.includes(mesh)) {
        clearInterval(interval);
        return;
      }
      const geo = new THREE.SphereGeometry(0.1, 4, 4);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6 });
      const trail = new THREE.Mesh(geo, mat);
      trail.position.copy(mesh.position);
      this.scene.add(trail);
      setTimeout(() => this.scene.remove(trail), 300);
    }, 50);

    setTimeout(() => clearInterval(interval), 3000);
  }

  update(dt: number) {
    // Update cooldowns
    for (const id in this.cooldowns) {
      if (this.cooldowns[id] > 0) this.cooldowns[id] -= dt;
    }

    // Update projectiles
    this.projectiles = this.projectiles.filter(proj => {
      proj.mesh.position.add(proj.velocity.clone().multiplyScalar(dt));
      proj.lifetime -= dt;

      // Gravity for arcing projectiles
      proj.velocity.y -= 2 * dt;

      if (proj.lifetime <= 0 || proj.mesh.position.y < 0) {
        // Detonate fireball-style projectiles on expiry/ground impact
        this.explosions.burst({
          position: proj.mesh.position.clone(),
          radius: 3.2,
          color: 0xff6a22,
          particles: 80,
          lifetime: 1.4,
        });
        this.scene.remove(proj.mesh);
        return false;
      }
      return true;
    });

    this.explosions.update(dt);

    // Update particles
    this.particles = this.particles.filter(p => {
      p.lifetime -= dt;
      const alpha = p.lifetime / p.maxLifetime;
      (p.particles.material as THREE.PointsMaterial).opacity = alpha;
      (p.particles.material as THREE.PointsMaterial).transparent = true;

      if (p.lifetime <= 0) {
        this.scene.remove(p.particles);
        return false;
      }
      return true;
    });
  }

  checkProjectileHits(
    enemyPositions: THREE.Vector3[],
    onHit: (index: number, damage: number) => void
  ) {
    this.projectiles.forEach((proj, pi) => {
      for (let i = 0; i < enemyPositions.length; i++) {
        const dist = proj.mesh.position.distanceTo(enemyPositions[i]);
        if (dist < 1.5 && proj.owner === 'player') {
          onHit(i, proj.damage);
          this.explosions.burst({
            position: proj.mesh.position.clone(),
            radius: 3.5,
            color: 0xff7a22,
            particles: 100,
            lifetime: 1.4,
          });
          this.scene.remove(proj.mesh);
          this.projectiles.splice(pi, 1);
          break;
        }
      }
    });
  }

  getCooldown(id: string): number {
    return this.cooldowns[id] || 0;
  }

  dispose() {
    for (const proj of this.projectiles) this.scene.remove(proj.mesh);
    for (const p of this.particles) this.scene.remove(p.particles);
    this.explosions.dispose();
  }
}
