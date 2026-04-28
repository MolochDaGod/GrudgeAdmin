import { useState } from 'react';
import { CharacterCreation } from '@/components/CharacterCreation';
import { GameCanvas } from '@/components/GameCanvas';
import { CharacterConfig, DEFAULT_CHARACTER_CONFIG } from '@/game/CharacterConfig';
import { saveCharacter, loadCharacter } from '@/game/characterStorage';

type Screen = 'creation' | 'game';

function App() {
  const [screen, setScreen] = useState<Screen>('creation');
  const [characterConfig, setCharacterConfig] = useState<CharacterConfig>(DEFAULT_CHARACTER_CONFIG);
  const [savedConfig] = useState<CharacterConfig | null>(() => loadCharacter());

  const handleCreationComplete = (config: CharacterConfig) => {
    saveCharacter(config);
    setCharacterConfig(config);
    setScreen('game');
  };

  if (screen === 'creation') {
    return (
      <CharacterCreation
        onComplete={handleCreationComplete}
        savedConfig={savedConfig}
      />
    );
  }

  return <GameCanvas characterConfig={characterConfig} />;
}

export default App;
