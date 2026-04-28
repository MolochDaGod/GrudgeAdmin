/**
 * Bestiary entries — the data that drives the Bestiary book pages.
 *
 * Designed for easy scripted entry: add a new BestiaryEntry, drop a
 * portrait image into /public/bestiary/, and it appears in-book.
 *
 * `enemyKey` MUST match the key in AssetManager.ENEMY_DEFS for the link
 * between in-game enemies and their bestiary entries.
 */

export interface BestiaryEntry {
  enemyKey:    string;            // links to AssetManager ENEMY_DEFS key
  name:        string;
  threatLevel: 1 | 2 | 3 | 4 | 5;
  classification: string;         // "humanoid", "abomination", "construct", etc.
  habitat:     string;
  hp:          number;
  damage:      number;
  speed:       number;
  weaknesses:  string[];          // ["fire", "blunt", "headshots"]
  resistances: string[];          // ["cold", "ranged"]
  loot:        string[];
  /** Lore — flavor text that appears on the right page */
  lore:        string;
  /** Combat tips — short tactical hints */
  tips:        string;
  /** Optional portrait image in /public/bestiary/ */
  portrait?:   string;
  /** Emoji fallback if no portrait */
  emoji:       string;
}

export const BESTIARY: BestiaryEntry[] = [
  {
    enemyKey: 'clown',
    name: 'Hollow Jester',
    threatLevel: 3,
    classification: 'Abomination · Humanoid',
    habitat: 'Abandoned carnivals · Urban ruins · Underground tunnels',
    hp: 120,
    damage: 18,
    speed: 4.2,
    weaknesses: ['fire', 'headshots', 'blunt trauma'],
    resistances: ['fear', 'cold'],
    loot: ['Bell shard', 'Tattered cloth', 'Brass coin'],
    lore: 'Once entertainers in a forgotten carnival, the Jesters were the first to be touched by the rift. Their painted grins are now seared into the bone, and their laughter precedes them by several seconds — a delayed echo from somewhere just on the wrong side of reality.',
    tips: 'Do not be fooled by their stagger. They lunge from a crouch with twice the reach of any survivor weapon. Keep moving.',
    emoji: '🤡',
  },
  {
    enemyKey: 'doctor',
    name: 'Frost Surgeon',
    threatLevel: 4,
    classification: 'Ranged · Construct',
    habitat: 'Hospital ruins · Snowfields · Quarantine zones',
    hp: 95,
    damage: 24,
    speed: 3.8,
    weaknesses: ['fire', 'electric', 'piercing'],
    resistances: ['cold', 'bleed'],
    loot: ['Surgical scalpel', 'Antiseptic', 'Frozen vial'],
    lore: 'The Frost Surgeons have one purpose left in their machinery: to operate. They will pursue any wounded survivor across miles of terrain to "complete the procedure" — and the outcome is never in the patient\'s favour.',
    tips: 'Their orb projectile arcs slightly. Strafe perpendicular and close the distance fast — they fold in melee.',
    emoji: '🥼',
  },
  {
    enemyKey: 'masked',
    name: 'Veil Stalker',
    threatLevel: 4,
    classification: 'Stealth · Humanoid',
    habitat: 'Forests at dusk · Rooftops · Sewer networks',
    hp: 80,
    damage: 30,
    speed: 5.5,
    weaknesses: ['light sources', 'shotgun', 'flares'],
    resistances: ['ranged at distance', 'sound'],
    loot: ['Black mask', 'Garrote wire', 'Silenced round'],
    lore: 'No one has seen the face beneath the mask. Survivors who claim to have lifted it are never seen again. The Veil Stalkers do not roar; they whisper your name from a direction you can never quite locate.',
    tips: 'They flank. If one is in front of you, two more are behind. Light up the area.',
    emoji: '🥷',
  },
  {
    enemyKey: 'miner',
    name: 'Tunnel Wretch',
    threatLevel: 2,
    classification: 'Brute · Mutated',
    habitat: 'Caves · Mineshafts · Collapsed buildings',
    hp: 220,
    damage: 22,
    speed: 2.8,
    weaknesses: ['light', 'fire', 'aimed shots to glowing eyes'],
    resistances: ['blunt', 'fall damage'],
    loot: ['Pickaxe head', 'Iron ore', 'Glowing crystal'],
    lore: 'Buried alive when the rift opened, these miners adapted. Their lungs no longer require air — only the dark wet smell of stone. They are slow, but the tunnels they dig are everywhere.',
    tips: 'Slow but tanky. Kite them in a circle and pump rifle rounds into the back of their head.',
    emoji: '⛏️',
  },
  {
    enemyKey: 'scarecrow',
    name: 'Husk Watcher',
    threatLevel: 3,
    classification: 'Sentinel · Construct',
    habitat: 'Cornfields · Farmsteads · Crossroads at night',
    hp: 140,
    damage: 28,
    speed: 0,
    weaknesses: ['fire', 'explosives'],
    resistances: ['piercing', 'cold', 'movement debuffs'],
    loot: ['Straw bundle', 'Crow feather', 'Burlap sack'],
    lore: 'Stand perfectly still and the Husk Watcher will not move. Look away and turn back, and it has somehow taken three steps closer. They never blink. They never need to.',
    tips: 'Statues. They cannot chase you, but they will gut you if you walk past unaware. Burn them from range.',
    emoji: '🌾',
  },
  {
    enemyKey: 'seaexplorer',
    name: 'Drowned Diver',
    threatLevel: 3,
    classification: 'Aquatic · Ranged',
    habitat: 'Coastlines · Flooded basements · Old docks',
    hp: 160,
    damage: 20,
    speed: 3.2,
    weaknesses: ['electric', 'salt-iron rounds'],
    resistances: ['drowning', 'cold', 'crush damage'],
    loot: ['Brass helmet', 'Air hose', 'Pearl shard'],
    lore: 'Their suits are still pressurised from the dive that killed them. Inside, the water remembers. The helmets emit a steady ping at exactly 28 Hz — the same frequency the rift gave off the night it opened.',
    tips: 'Wet ground means they can swap positions. Stay on dry land. Aim for the helmet seal.',
    emoji: '🤿',
  },
];

export function getBestiaryEntry(key: string): BestiaryEntry | undefined {
  return BESTIARY.find(e => e.enemyKey === key);
}
