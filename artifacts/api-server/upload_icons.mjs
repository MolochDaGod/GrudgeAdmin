import { Storage } from "@google-cloud/storage";
import { readFile } from "fs/promises";
import { readdirSync, statSync } from "fs";
import { join, extname } from "path";

const BUCKET_ID = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
if (!BUCKET_ID) { console.error("No bucket ID"); process.exit(1); }

const storage = new Storage();
const bucket = storage.bucket(BUCKET_ID);

// ── Name maps per category ──────────────────────────────────────────────

const SKILL_NAMES = [
  "fireball","ice-shard","lightning-bolt","shadow-strike","holy-light",
  "poison-arrow","wind-slash","earthquake","blood-drain","arcane-missile",
  "frost-nova","flame-wave","thunder-clap","dark-pulse","divine-shield",
  "venom-strike","gale-force","stone-skin","soul-rip","mana-surge",
  "blizzard","inferno","chain-lightning","death-coil","sacred-ground",
  "toxic-cloud","cyclone","iron-fortress","spirit-drain","void-blast",
  "glacial-spike","fire-storm","static-field","curse-of-doom","resurrection",
  "serpents-bite","tempest","granite-wall","life-leech","arcane-explosion",
  "frozen-orb","magma-burst","ball-lightning","plague","celestial-beam",
  "acid-splash","whirlwind","obsidian-skin","undying-will","chaos-bolt",
  "shards-of-ice","volcanic-eruption","fork-lightning","wither","aura-of-faith",
  "spider-venom","eye-of-the-storm","mountain-form","lifebloom","nether-blast",
  "absolute-zero","searing-ray","overload","shadow-pact","radiant-strike",
  "envenomed-blade","gust-of-wind","endure","banshee-scream","prismatic-bolt",
  "permafrost","meteor-shower","galvanize","decay","inner-fire",
  "chitinous-hide","hurricane-force","marble-bastion","mend-wounds","entropy-bolt",
  "crystal-lance","lava-stream","shocking-grasp","necrosis","divine-retribution",
  "paralyzing-venom","air-superiority","living-stone","void-leech","null-field",
  "arctic-blast","solar-flare","thunderous-blow","wail-of-the-banshee","sacred-nova",
  "deathmark","turbulence","terracota-guard","rejuvenation","antimatter-wave",
  "frostbite","hellfire","galvanic-strike","twilight-curse","holy-nova"
];

const GEM_NAMES = [
  "ruby-faceted","emerald-cut","sapphire-oval","diamond-princess","amethyst-round",
  "topaz-cushion","opal-teardrop","garnet-pear","peridot-marquise","aquamarine-heart",
  "ruby-raw","emerald-raw","sapphire-raw","diamond-raw","amethyst-raw",
  "topaz-raw","opal-raw","garnet-raw","peridot-raw","aquamarine-raw",
  "citrine-faceted","tourmaline-cut","spinel-oval","moonstone-round","alexandrite-cushion",
  "tanzanite-teardrop","malachite-pear","obsidian-marquise","amber-heart","coral-cabochon",
  "citrine-raw","tourmaline-raw","spinel-raw","moonstone-raw","alexandrite-raw",
  "tanzanite-raw","malachite-raw","obsidian-raw","amber-raw","coral-raw",
  "bloodstone-faceted","carnelian-cut","iolite-oval","labradorite-round","rhodonite-cushion",
  "sunstone-teardrop","jade-pear","onyx-marquise","fluorite-heart","azurite-cabochon",
  "bloodstone-raw","carnelian-raw","iolite-raw","labradorite-raw","rhodonite-raw",
  "sunstone-raw","jade-raw","onyx-raw","fluorite-raw","azurite-raw",
  "fire-ruby","frost-sapphire","shadow-amethyst","storm-topaz","light-diamond",
  "poison-emerald","cursed-garnet","sacred-opal","chaos-spinel","void-obsidian",
  "fire-ruby-raw","frost-sapphire-raw","shadow-amethyst-raw","storm-topaz-raw","light-diamond-raw",
  "poison-emerald-raw","cursed-garnet-raw","sacred-opal-raw","chaos-spinel-raw","void-obsidian-raw",
  "prismatic-gem","starstone","voidstone","soulstone","heartstone",
  "dragonstone","runestone","bloodgem","goldstone","silverstone",
  "prismatic-gem-raw","starstone-raw","voidstone-raw","soulstone-raw","heartstone-raw",
  "dragonstone-raw","runestone-raw","bloodgem-raw","goldstone-raw","silverstone-raw",
  "legendary-ruby","legendary-sapphire","legendary-emerald","legendary-diamond","legendary-amethyst",
  "mythic-topaz","mythic-opal","mythic-garnet","mythic-peridot","mythic-aquamarine",
  "ancient-citrine","ancient-tourmaline","ancient-spinel","ancient-moonstone","ancient-alexandrite",
  "cursed-tanzanite","cursed-malachite","cursed-obsidian","cursed-amber","cursed-coral"
];

const LOOT_NAMES = [
  "gold-coin-pouch","health-potion","mana-flask","iron-sword","leather-armor",
  "wooden-shield","hunting-bow","magic-scroll","lockpick-set","fire-rune",
  "silver-dagger","chainmail-vest","tower-shield","crossbow","enchanted-tome",
  "skeleton-key","ice-rune","bone-amulet","emerald-ring","wolf-pelt",
  "battle-axe","plate-armor","dragon-scale","elven-longbow","spell-grimoire",
  "master-key","thunder-rune","cursed-necklace","sapphire-bracelet","bear-hide",
  "obsidian-blade","shadow-cloak","knight-shield","hunters-quiver","alchemist-vial",
  "thieves-tools","earth-rune","skull-totem","ruby-pendant","phoenix-feather",
  "legendary-blade","arcane-vestment","kite-shield","assassins-bow","ancient-codex",
  "chaos-key","void-rune","elder-talisman","diamond-circlet","dragon-eye"
];

const SHIELD_NAMES = [
  "wooden-buckler","iron-round-shield","steel-tower-shield","dragon-scale-shield","elven-kite-shield",
  "bone-ward","shadow-barrier","holy-aegis","storm-bulwark","flame-deflector",
  "spiked-buckler","bronze-heater-shield","mithril-tower-shield","wyvern-plate-shield","arcane-kite-shield",
  "undead-ward","void-screen","divine-pavise","thunder-wall","frost-guard",
  "dented-buckler","copper-round-shield","obsidian-tower-shield","hydra-shield","runic-kite-shield",
  "cursed-ward","astral-barrier","sacred-defender","lightning-wall","blizzard-guard",
  "leather-buckler","silver-heater-shield","adamant-tower-shield","chimera-shield","chaos-kite-shield",
  "spirit-ward","twilight-screen","celestial-targe","static-bulwark","permafrost-block",
  "rune-buckler","gold-round-shield","crystal-tower-shield","phoenix-shield","mystic-kite-shield",
  "soul-ward","nether-barrier","angelic-aegis","gale-wall","magma-guard"
];

const ARTIFACT_NAMES = [
  "orb-of-power","staff-of-ancients","amulet-of-the-moon","crystal-wand","tome-of-secrets",
  "ritual-dagger","chalice-of-eternity","eye-of-the-abyss","shard-of-fate","crown-of-dominion",
  "orb-of-storms","runic-staff","amulet-of-fire","chaos-wand","forbidden-tome",
  "sacrificial-blade","grail-of-souls","beholders-eye","shard-of-void","helm-of-conquest",
  "orb-of-ice","celestial-staff","amulet-of-shadow","spirit-wand","arcane-compendium",
  "assassins-blade","cup-of-divinity","third-eye","shard-of-light","crown-of-thorns",
  "orb-of-poison","stormcallers-staff","amulet-of-earth","warlock-wand","cursed-grimoire",
  "sacrificial-sickle","vessel-of-chaos","demon-eye","shard-of-night","diadem-of-wisdom",
  "orb-of-life","dragonbone-staff","amulet-of-thunder","mages-wand","ancient-scroll",
  "hunters-knife","goblet-of-blood","oracle-eye","shard-of-dawn","circlet-of-power"
];

// ── file discovery ─────────────────────────────────────────────────────

function getPNGs(dir) {
  const results = [];
  function walk(d) {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (extname(f).toLowerCase() === ".png") results.push(p);
    }
  }
  walk(dir);
  return results.sort((a, b) => {
    const na = parseInt(a.match(/(\d+)\.png$/)?.[1] ?? "0");
    const nb = parseInt(b.match(/(\d+)\.png$/)?.[1] ?? "0");
    return na - nb;
  });
}

const ICON_BASE = "/tmp/icons";
const PACKS = [
  {
    dir: `${ICON_BASE}/craftpix-net-629015-100-skill-icons-pack-for-rpg_1777600583270/PNG`,
    category: "skills",
    names: SKILL_NAMES,
    filter: null, // flat folder
  },
  {
    dir: `${ICON_BASE}/craftpix-net-668473-rpg-gems-icons-pack_1777600585561/PNG`,
    category: "gems",
    names: GEM_NAMES,
    filter: null,
  },
  {
    dir: `${ICON_BASE}/craftpix-net-523858-50-rpg-loot-game-icons_1777600588374/PNG/without background`,
    category: "loot",
    names: LOOT_NAMES,
    filter: null,
  },
  {
    dir: `${ICON_BASE}/craftpix-net-336944-50-shields-rpg-icon-pack_1777600591229/PNG/without background`,
    category: "shields",
    names: SHIELD_NAMES,
    filter: null,
  },
  {
    dir: `${ICON_BASE}/craftpix-net-249534-magical-artifact-rpg-game-icons_1777600593963/PNG/without background`,
    category: "artifacts",
    names: ARTIFACT_NAMES,
    filter: null,
  },
];

// ── upload ─────────────────────────────────────────────────────────────

let total = 0, done = 0, failed = 0;

for (const pack of PACKS) {
  const files = getPNGs(pack.dir);
  total += files.length;
  console.log(`\n[${pack.category}] ${files.length} files found`);

  for (let i = 0; i < files.length; i++) {
    const srcPath = files[i];
    const name = pack.names[i] ?? `icon-${i + 1}`;
    const destPath = `rpg-icons/${pack.category}/${name}.png`;

    try {
      const data = await readFile(srcPath);
      const file = bucket.file(destPath);
      await file.save(data, {
        metadata: { contentType: "image/png" },
        resumable: false,
      });
      await file.makePublic();
      done++;
      if (i % 10 === 0 || i === files.length - 1) {
        process.stdout.write(`  ${done}/${total} — ${destPath}\n`);
      }
    } catch (e) {
      failed++;
      console.error(`  FAIL ${srcPath}: ${e.message}`);
    }
  }
}

console.log(`\n✓ Done — ${done} uploaded, ${failed} failed`);
