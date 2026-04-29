import { CharacterConfig } from './CharacterConfig';

const STORAGE_KEY = 'grudge_nexus_character';

export function saveCharacter(config: CharacterConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
  }
}

export function loadCharacter(): CharacterConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CharacterConfig;
    if (!parsed.name || !parsed.gender || !parsed.stats) return null;
    if (!parsed.outfitId) parsed.outfitId = 'none';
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
    localStorage.removeItem(STORAGE_KEY);
  } catch {
  }
}
