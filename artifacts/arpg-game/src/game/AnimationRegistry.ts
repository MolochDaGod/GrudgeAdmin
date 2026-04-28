import * as THREE from 'three';

/**
 * AnimationRegistry
 *
 * Single source of truth for every Quaternius Standard animation clip.
 * Maps all 42 clips from UAL1_Standard.glb / UAL2_Standard.glb to:
 *  - Their exact clip name as stored in the GLTF
 *  - Weapon / context category
 *  - Loop vs. one-shot behaviour
 *  - Approximate duration (for one-shot scheduling)
 *  - Recovery clip if applicable
 *
 * Usage:
 *   const def = ANIM.byClip['SWORD_REGULAR_A'];     // look up by exact clip name
 *   const def = ANIM.byKey['sword_attack_a'];        // look up by game-logic key
 *   const clips = ANIM.forWeapon('sword', 'attack'); // all attack clips for weapon
 */

export type AnimLoopMode = 'loop' | 'once';
export type AnimCategory =
  | 'locomotion'
  | 'idle_variant'
  | 'combat_unarmed'
  | 'combat_sword'
  | 'combat_shield'
  | 'combat_throw'
  | 'traversal'
  | 'survival'
  | 'interaction'
  | 'enemy';

export interface AnimDef {
  clipName: string;
  key: string;
  category: AnimCategory;
  loop: AnimLoopMode;
  duration: number;
  recovery?: string;
  weaponTypes?: string[];
  description: string;
}

const define = (d: AnimDef): AnimDef => d;

export const ALL_ANIMS: AnimDef[] = [

  // ── LOCOMOTION ────────────────────────────────────────────────────────────
  define({
    clipName: 'WALK_CARRY',
    key: 'walk_carry',
    category: 'locomotion',
    loop: 'loop',
    duration: 1.2,
    description: 'Walking while carrying a large item — replaces Walk when hands are full',
  }),

  // ── IDLE VARIANTS ─────────────────────────────────────────────────────────
  define({
    clipName: 'IDLE_FOLD ARMS',
    key: 'idle_arms_folded',
    category: 'idle_variant',
    loop: 'loop',
    duration: 2.0,
    description: 'Standing with arms crossed — downtime / not in combat',
  }),
  define({
    clipName: 'IDLE_LANTERN',
    key: 'idle_lantern',
    category: 'idle_variant',
    loop: 'loop',
    duration: 2.0,
    weaponTypes: ['lantern'],
    description: 'Idle with lantern held — auto-play when lantern is equipped',
  }),
  define({
    clipName: 'IDLE_NO',
    key: 'idle_no',
    category: 'idle_variant',
    loop: 'once',
    duration: 1.1,
    description: 'Head-shake "no" — dialogue / NPC interaction',
  }),
  define({
    clipName: 'IDLE_RAIL CALL',
    key: 'idle_rail_call',
    category: 'idle_variant',
    loop: 'loop',
    duration: 2.0,
    description: 'Calling/hailing while leaning on railing',
  }),
  define({
    clipName: 'IDLE_RAIL',
    key: 'idle_rail',
    category: 'idle_variant',
    loop: 'loop',
    duration: 2.0,
    description: 'Leaning casually on a rail',
  }),
  define({
    clipName: 'IDLE_TALKING PHONE',
    key: 'idle_phone',
    category: 'idle_variant',
    loop: 'loop',
    duration: 2.0,
    description: 'Talking on phone — flavor/NPC',
  }),
  define({
    clipName: 'YES',
    key: 'idle_yes',
    category: 'idle_variant',
    loop: 'once',
    duration: 1.0,
    description: 'Nodding "yes" — dialogue / NPC interaction',
  }),
  define({
    clipName: 'LAYTOIDLE',
    key: 'lay_to_idle',
    category: 'idle_variant',
    loop: 'once',
    duration: 1.2,
    description: 'Transition from lying on ground to standing idle — after knockdown',
  }),

  // ── IDLE / COMBAT : SHIELD ────────────────────────────────────────────────
  define({
    clipName: 'IDLE_SHIELD',
    key: 'idle_shield',
    category: 'combat_shield',
    loop: 'loop',
    duration: 1.5,
    weaponTypes: ['shield', 'sword_shield'],
    description: 'Combat idle with shield raised — active block stance',
  }),
  define({
    clipName: 'IDLE_SHIELD BREAK',
    key: 'shield_break',
    category: 'combat_shield',
    loop: 'once',
    duration: 0.6,
    weaponTypes: ['shield', 'sword_shield'],
    description: 'Shield shatters / guard broken reaction',
  }),

  // ── COMBAT : UNARMED ──────────────────────────────────────────────────────
  define({
    clipName: 'MELEE_HOOK',
    key: 'unarmed_hook',
    category: 'combat_unarmed',
    loop: 'once',
    duration: 0.50,
    recovery: 'MELEE_HOOK_REC',
    weaponTypes: ['unarmed', 'fists', 'gloves'],
    description: 'Left hook punch — primary unarmed attack',
  }),
  define({
    clipName: 'MELEE_HOOK_REC',
    key: 'unarmed_hook_recovery',
    category: 'combat_unarmed',
    loop: 'once',
    duration: 0.30,
    weaponTypes: ['unarmed', 'fists', 'gloves'],
    description: 'Recovery after hook — transitions back to idle',
  }),
  define({
    clipName: 'KNOCKBACK',
    key: 'hit_knockback',
    category: 'combat_unarmed',
    loop: 'once',
    duration: 0.40,
    recovery: 'KNOCKBACK_RM',
    description: 'Hit-stun knockback — plays on taking damage (all weapon types)',
  }),
  define({
    clipName: 'KNOCKBACK_RM',
    key: 'hit_knockback_recovery',
    category: 'combat_unarmed',
    loop: 'once',
    duration: 0.28,
    description: 'Recovery from knockback hit-stun',
  }),

  // ── COMBAT : SWORD ────────────────────────────────────────────────────────
  define({
    clipName: 'SWORD_REGULAR_A',
    key: 'sword_attack_a',
    category: 'combat_sword',
    loop: 'once',
    duration: 0.58,
    recovery: 'SWORD_REGULAR_A_REC',
    weaponTypes: ['sword', 'dagger', 'knife', 'sword_shield'],
    description: 'Sword slash A — first hit in combo chain',
  }),
  define({
    clipName: 'SWORD_REGULAR_A_REC',
    key: 'sword_attack_a_recovery',
    category: 'combat_sword',
    loop: 'once',
    duration: 0.28,
    weaponTypes: ['sword', 'dagger', 'knife', 'sword_shield'],
    description: 'Recovery after slash A',
  }),
  define({
    clipName: 'SWORD_REGULAR_B',
    key: 'sword_attack_b',
    category: 'combat_sword',
    loop: 'once',
    duration: 0.55,
    recovery: 'SWORD_REGULAR_B_REC',
    weaponTypes: ['sword', 'dagger', 'knife', 'sword_shield'],
    description: 'Sword slash B — second hit in combo chain',
  }),
  define({
    clipName: 'SWORD_REGULAR_B_REC',
    key: 'sword_attack_b_recovery',
    category: 'combat_sword',
    loop: 'once',
    duration: 0.28,
    weaponTypes: ['sword', 'dagger', 'knife', 'sword_shield'],
    description: 'Recovery after slash B',
  }),
  define({
    clipName: 'SWORD_REGULAR_C',
    key: 'sword_attack_c',
    category: 'combat_sword',
    loop: 'once',
    duration: 0.60,
    weaponTypes: ['sword', 'dagger', 'knife', 'sword_shield'],
    description: 'Sword slash C — third hit in combo chain',
  }),
  define({
    clipName: 'SWORD_REGULAR_COMBO',
    key: 'sword_combo_finisher',
    category: 'combat_sword',
    loop: 'once',
    duration: 1.0,
    weaponTypes: ['sword', 'dagger', 'knife', 'sword_shield'],
    description: 'Combo finisher — big hit after A→B→C chain completes',
  }),
  define({
    clipName: 'SWORD_BLOCK',
    key: 'sword_block',
    category: 'combat_sword',
    loop: 'once',
    duration: 0.50,
    weaponTypes: ['sword', 'sword_shield'],
    description: 'Sword parry/block — triggers on block input with sword equipped',
  }),
  define({
    clipName: 'SWORD_DASH',
    key: 'sword_dash_attack',
    category: 'combat_sword',
    loop: 'once',
    duration: 0.55,
    weaponTypes: ['sword', 'dagger', 'knife'],
    description: 'Lunging dash attack — forward movement attack with sword',
  }),

  // ── COMBAT : SHIELD ──────────────────────────────────────────────────────
  define({
    clipName: 'SHIELD_DASH',
    key: 'shield_dash',
    category: 'combat_shield',
    loop: 'once',
    duration: 0.55,
    weaponTypes: ['shield', 'sword_shield'],
    description: 'Shield bash dash — charge into enemy with shield',
  }),
  define({
    clipName: 'SHIELD_ONESHOT',
    key: 'shield_bash',
    category: 'combat_shield',
    loop: 'once',
    duration: 0.60,
    weaponTypes: ['shield', 'sword_shield'],
    description: 'Shield one-hit bash — stagger attack with shield',
  }),

  // ── COMBAT : RANGED / THROW ───────────────────────────────────────────────
  define({
    clipName: 'OVERHAND THROW',
    key: 'throw_overhand',
    category: 'combat_throw',
    loop: 'once',
    duration: 0.70,
    weaponTypes: ['throwable', 'javelin', 'grenade'],
    description: 'Overhand throwing animation — spears, grenades, rocks, thrown weapons',
  }),

  // ── TRAVERSAL ─────────────────────────────────────────────────────────────
  define({
    clipName: 'CLIMBUP 1M',
    key: 'climbup_1m',
    category: 'traversal',
    loop: 'once',
    duration: 1.20,
    description: 'Climbing up 1-meter ledge — vault/mantle on short obstacles',
  }),
  define({
    clipName: 'NINJAJUMP_START',
    key: 'wall_jump_start',
    category: 'traversal',
    loop: 'once',
    duration: 0.32,
    description: 'Jump-off start for wall-running / ninja jump',
  }),
  define({
    clipName: 'NINJAJUMP_IDLE',
    key: 'wall_hang_idle',
    category: 'traversal',
    loop: 'loop',
    duration: 1.0,
    description: 'Hanging/floating idle — mid-air wall contact hover',
  }),
  define({
    clipName: 'NINJAJUMP_LAND',
    key: 'wall_jump_land',
    category: 'traversal',
    loop: 'once',
    duration: 0.45,
    description: 'Landing from wall jump or high fall',
  }),
  define({
    clipName: 'SLIDE_START',
    key: 'slide_start',
    category: 'traversal',
    loop: 'once',
    duration: 0.30,
    description: 'Entering a slide — trigger on sprint + crouch',
  }),
  define({
    clipName: 'SLIDE_LOOP',
    key: 'slide_loop',
    category: 'traversal',
    loop: 'loop',
    duration: 0.80,
    description: 'Sustained sliding loop — plays until speed drops or slide ends',
  }),
  define({
    clipName: 'SLIDE_EXIT',
    key: 'slide_exit',
    category: 'traversal',
    loop: 'once',
    duration: 0.38,
    description: 'Exiting a slide — back to idle or walk',
  }),

  // ── SURVIVAL ──────────────────────────────────────────────────────────────
  define({
    clipName: 'CONSUME',
    key: 'consume',
    category: 'survival',
    loop: 'once',
    duration: 1.80,
    description: 'Eating food or drinking — triggered from inventory use on consumable',
  }),
  define({
    clipName: 'HARVEST',
    key: 'harvest',
    category: 'survival',
    loop: 'once',
    duration: 1.50,
    weaponTypes: ['unarmed', 'knife', 'dagger'],
    description: 'Harvesting resource node (berries, plants, hide) — E-interact',
  }),
  define({
    clipName: 'PLANT SEED',
    key: 'plant_seed',
    category: 'survival',
    loop: 'once',
    duration: 2.00,
    description: 'Planting a seed in soil — base-building / farming',
  }),
  define({
    clipName: 'WATERING',
    key: 'watering',
    category: 'survival',
    loop: 'once',
    duration: 1.80,
    description: 'Watering planted crop — triggered with watering can in inventory',
  }),
  define({
    clipName: 'TREECHOPPING',
    key: 'chop_tree',
    category: 'survival',
    loop: 'once',
    duration: 1.30,
    weaponTypes: ['axe', 'hatchet'],
    description: 'Axe swing at tree — wood harvesting, plays on tree resource nodes',
  }),

  // ── INTERACTION ───────────────────────────────────────────────────────────
  define({
    clipName: 'CHEST OPEN',
    key: 'open_chest',
    category: 'interaction',
    loop: 'once',
    duration: 1.50,
    description: 'Opening a chest — triggers on Chest_Wood.gltf / container loot interaction',
  }),

  // ── ENEMY ─────────────────────────────────────────────────────────────────
  define({
    clipName: 'ZOMBIE_IDLE',
    key: 'enemy_zombie_idle',
    category: 'enemy',
    loop: 'loop',
    duration: 2.00,
    description: 'Zombie standing idle — used on undead enemy type',
  }),
  define({
    clipName: 'ZOMBIE_SCRATCH',
    key: 'enemy_zombie_attack',
    category: 'enemy',
    loop: 'once',
    duration: 0.90,
    description: 'Zombie swiping/scratching attack — melee attack for undead',
  }),
  define({
    clipName: 'ZOMBIE_WALK_FWD',
    key: 'enemy_zombie_walk',
    category: 'enemy',
    loop: 'loop',
    duration: 1.20,
    description: 'Zombie shuffling forward — locomotion for undead enemies',
  }),
];

// ── Lookup maps (built once at module load) ─────────────────────────────────

export const ANIM = (() => {
  const byClip = new Map<string, AnimDef>();
  const byKey = new Map<string, AnimDef>();
  const byCategory = new Map<AnimCategory, AnimDef[]>();
  const byWeapon = new Map<string, AnimDef[]>();

  for (const def of ALL_ANIMS) {
    byClip.set(def.clipName, def);
    byKey.set(def.key, def);

    if (!byCategory.has(def.category)) byCategory.set(def.category, []);
    byCategory.get(def.category)!.push(def);

    for (const wt of def.weaponTypes ?? []) {
      if (!byWeapon.has(wt)) byWeapon.set(wt, []);
      byWeapon.get(wt)!.push(def);
    }
  }

  return { byClip, byKey, byCategory, byWeapon } as const;
})();

/**
 * Return all AnimDefs for a given weapon type (e.g. 'sword', 'axe', 'shield').
 * Optionally filter by category (e.g. 'combat_sword').
 */
export function getAnimsForWeapon(
  weaponType: string,
  category?: AnimCategory,
): AnimDef[] {
  const all = ANIM.byWeapon.get(weaponType) ?? [];
  return category ? all.filter(a => a.category === category) : all;
}

/**
 * Return all AnimDefs for a category.
 */
export function getAnimsByCategory(category: AnimCategory): AnimDef[] {
  return ANIM.byCategory.get(category) ?? [];
}

// ── Combo chain definition ────────────────────────────────────────────────

export interface ComboChain {
  weaponType: string;
  steps: Array<{ clipName: string; windowMs: number }>;
  finisher: string;
}

/**
 * Sword combo: A → B → C → COMBO (finisher).
 * windowMs = how long after the previous step ends the player can press
 * attack to continue the chain.
 */
export const SWORD_COMBO: ComboChain = {
  weaponType: 'sword',
  steps: [
    { clipName: 'SWORD_REGULAR_A', windowMs: 600 },
    { clipName: 'SWORD_REGULAR_B', windowMs: 650 },
    { clipName: 'SWORD_REGULAR_C', windowMs: 700 },
  ],
  finisher: 'SWORD_REGULAR_COMBO',
};

// ── Slide state machine transitions ──────────────────────────────────────

export const SLIDE_TRANSITIONS = {
  enter: 'SLIDE_START',
  loop: 'SLIDE_LOOP',
  exit: 'SLIDE_EXIT',
} as const;

// ── Weapon type → attack clip mapping (primary attack button) ─────────────

export const PRIMARY_ATTACK_CLIP: Record<string, string> = {
  unarmed:      'MELEE_HOOK',
  fists:        'MELEE_HOOK',
  gloves:       'MELEE_HOOK',
  sword:        'SWORD_REGULAR_A',
  dagger:       'SWORD_REGULAR_A',
  knife:        'SWORD_REGULAR_A',
  sword_shield: 'SWORD_REGULAR_A',
  axe:          'TREECHOPPING',
  hatchet:      'TREECHOPPING',
  throwable:    'OVERHAND THROW',
  javelin:      'OVERHAND THROW',
  grenade:      'OVERHAND THROW',
  shield:       'SHIELD_ONESHOT',
};

// ── Weapon type → block clip mapping (right-click / LT) ──────────────────

export const BLOCK_CLIP: Record<string, string> = {
  sword:        'SWORD_BLOCK',
  sword_shield: 'SWORD_BLOCK',
  shield:       'IDLE_SHIELD',
  dagger:       'SWORD_BLOCK',
};

// ── E-interact → clip mapping per prop/node type ─────────────────────────

export const INTERACT_CLIP: Record<string, string> = {
  chest:         'CHEST OPEN',
  tree:          'TREECHOPPING',
  plant_node:    'HARVEST',
  crop_watering: 'WATERING',
  soil_plot:     'PLANT SEED',
  consumable:    'CONSUME',
  climbup:       'CLIMBUP 1M',
};
