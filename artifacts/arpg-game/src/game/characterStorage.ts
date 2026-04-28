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
