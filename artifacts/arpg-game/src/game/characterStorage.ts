import { CharacterConfig } from './CharacterConfig';
import { activeSuffix } from './activeCharacter';

const STORAGE_KEY = 'grudge_nexus_character';

/** Returns the per-character storage key, or the legacy unscoped key when no
 *  character has been picked yet (preserves single-character pre-MMO saves). */
function storageKey(): string {
  return `${STORAGE_KEY}${activeSuffix()}`;
}

export function saveCharacter(config: CharacterConfig): void {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(config));
  } catch {
  }
}

export function loadCharacter(): CharacterConfig | null {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CharacterConfig;
    if (!parsed.name || !parsed.gender || !parsed.stats) return null;
    // The legacy outfit overlay (Quaternius mesh layered on top of the survivor
    // base) is deprecated — Quaternius models are now full body-type silhouettes
    // and equippable clothing/armor will live in the future per-slot gear system.
    // Force every loaded character back to 'none' so stale saved outfit ids do
    // not trigger the old hide-everything-but-skin-mesh path that left people
    // looking like floating hair.
    parsed.outfitId = 'none';
    // Migrate legacy body-proportion ids to the new MMO-style body-type catalog.
    // 'teen' was removed; 'regular' was renamed to 'athletic' (the survivor mesh).
    if ((parsed.bodyProportion as string) === 'teen') parsed.bodyProportion = 'athletic';
    if ((parsed.bodyProportion as string) === 'regular') parsed.bodyProportion = 'athletic';
    // Backfill perk choices for older saves.
    if (!parsed.perkChoices) parsed.perkChoices = { tier4: {}, tier5: {} };
    if (!parsed.perkChoices.tier4) parsed.perkChoices.tier4 = {};
    if (!parsed.perkChoices.tier5) parsed.perkChoices.tier5 = {};
    return parsed;
  } catch {
    return null;
  }
}

export function clearCharacter(): void {
  try {
    localStorage.removeItem(storageKey());
  } catch {
  }
}
