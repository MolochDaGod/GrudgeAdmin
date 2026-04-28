import { useState } from 'react';
import { CharacterCreation } from '@/components/CharacterCreation';
import { GameCanvas } from '@/components/GameCanvas';
import { LoginScreen } from '@/components/LoginScreen';
import { CharacterConfig, DEFAULT_CHARACTER_CONFIG } from '@/game/CharacterConfig';
import { saveCharacter, loadCharacter } from '@/game/characterStorage';
import type { Identity } from '@/game/identity';

type Screen = 'login' | 'creation' | 'game';

function App() {
  const [screen, setScreen] = useState<Screen>('login');
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [characterConfig, setCharacterConfig] = useState<CharacterConfig>(DEFAULT_CHARACTER_CONFIG);
  const [savedConfig] = useState<CharacterConfig | null>(() => loadCharacter());

  const handleSignedIn = (id: Identity) => {
    setIdentity(id);
    setScreen('creation');
  };

  const handleCreationComplete = (config: CharacterConfig) => {
    saveCharacter(config);
    setCharacterConfig(config);
    setScreen('game');
  };

  if (screen === 'login') {
    return <LoginScreen onSignedIn={handleSignedIn} />;
  }

  if (screen === 'creation') {
    return (
      <CharacterCreation
        onComplete={handleCreationComplete}
        savedConfig={savedConfig}
      />
    );
  }

  // Reserved for downstream wiring — identity drives SaveGameService's
  // grudge-id internally via getGrudgeId(); explicitly threading it
  // through here keeps the option open for HUD display, etc.
  void identity;

  return <GameCanvas characterConfig={characterConfig} />;
}

export default App;
