import { useState } from 'react';
import { CharacterCreation } from '@/components/CharacterCreation';
import { GameCanvas } from '@/components/GameCanvas';
import { CharacterConfig, DEFAULT_CHARACTER_CONFIG } from '@/game/CharacterConfig';

type Screen = 'creation' | 'game';

function App() {
  const [screen, setScreen] = useState<Screen>('creation');
  const [characterConfig, setCharacterConfig] = useState<CharacterConfig>(DEFAULT_CHARACTER_CONFIG);

  const handleCreationComplete = (config: CharacterConfig) => {
    setCharacterConfig(config);
    setScreen('game');
  };

  if (screen === 'creation') {
    return <CharacterCreation onComplete={handleCreationComplete} />;
  }

  return <GameCanvas characterConfig={characterConfig} />;
}

export default App;
