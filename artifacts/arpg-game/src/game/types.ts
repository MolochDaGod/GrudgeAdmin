import * as THREE from 'three';

export type CameraMode = 'first-person' | 'third-person' | 'arpg';

export interface WeaponStats {
  id: string;
  name: string;
  type: 'sword' | 'axe' | 'dagger' | 'mace' | 'bow' | 'staff' | 'gun';
  damage: number;
  speed: number;
  range: number;
  element?: 'fire' | 'ice' | 'lightning' | 'none';
  icon: string;
  color: number;
  description: string;
}

export interface AbilityDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  manaCost: number;
  cooldown: number;
  damage: number;
  unlocked: boolean;
  key: string;
  skillTreeNode?: string;
  color: string;
}

export interface SkillNode {
  id: string;
  name: string;
  description: string;
  maxLevel: number;
  currentLevel: number;
  requires?: string[];
  stat: 'strength' | 'agility' | 'intelligence' | 'endurance' | 'ability';
  abilityId?: string;
  bonusPerLevel: number;
  x: number;
  y: number;
}

export interface PlayerStats {
  health: number;
  maxHealth: number;
  mana: number;
  maxMana: number;
  stamina: number;
  maxStamina: number;
  strength: number;
  agility: number;
  intelligence: number;
  endurance: number;
  level: number;
  experience: number;
  skillPoints: number;
}

export interface Enemy {
  mesh: THREE.Group;
  health: number;
  maxHealth: number;
  speed: number;
  damage: number;
  state: 'idle' | 'chase' | 'attack' | 'dead';
  attackCooldown: number;
  attackTimer: number;
  knockback?: THREE.Vector3;
  distanceToPlayer: number;
}

export interface Projectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  damage: number;
  lifetime: number;
  owner: 'player' | 'enemy';
}

export interface ParticleEffect {
  particles: THREE.Points;
  lifetime: number;
  maxLifetime: number;
}

export interface GameState {
  paused: boolean;
  mainMenuOpen: boolean;
  skillTreeOpen: boolean;
  inventoryOpen: boolean;
  killCount: number;
  score: number;
  wave: number;
  gameStarted: boolean;
}
