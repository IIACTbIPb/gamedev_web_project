import { WorldProvider } from 'koota/react';
import { GameCanvas } from '@/game/GameCanvas';
import { world } from '@/game/world';
import { useGameStore, useSessionStore } from '@/state';
import { Crosshair } from '@/ui/hud/Crosshair/Crosshair';
import { DeathScreen } from '@/ui/hud/DeathScreen/DeathScreen';
import { Inventory } from '@/ui/hud/Inventory/Inventory';
import { Interaction } from '@/ui/hud/Interaction/Interaction';
import { Minimap } from '@/ui/hud/map/Minimap';
import { WorldMap } from '@/ui/hud/map/WorldMap';
import { NpcDialog } from '@/ui/hud/NpcDialog/NpcDialog';
import { PlayerHUD } from '@/ui/hud/PlayerHUD/PlayerHUD';
import { QuestTracker } from '@/ui/hud/QuestTracker/QuestTracker';
import { RegionBanner } from '@/ui/hud/RegionBanner/RegionBanner';
import { SkillBar } from '@/ui/hud/SkillBar/SkillBar';
import { AuthScreen } from '@/ui/screens/Auth/AuthScreen';
import { CharacterSelect } from '@/ui/screens/CharacterSelect/CharacterSelect';
import { LoadingScreen } from '@/ui/screens/LoadingScreen/LoadingScreen';
import { SettingsMenu } from '@/ui/SettingsMenu/SettingsMenu';
import styles from './App.module.css';

const Hud = () => (
  <>
    <Crosshair />
    <PlayerHUD />
    <SkillBar />
    <Inventory />
    <Minimap />
    <QuestTracker />
    <RegionBanner />
    <Interaction />
    <NpcDialog />
    <WorldMap />
    <DeathScreen />
  </>
);

/** Какой экран поверх сцены: игра → список героев → вход. */
const Screen = () => {
  const isInWorld = useGameStore((state) => state.isInWorld);
  const isSignedIn = useSessionStore((state) => state.token !== null);
  if (isInWorld) return <Hud />;
  return isSignedIn ? <CharacterSelect /> : <AuthScreen />;
};

export const App = () => (
  <WorldProvider world={world}>
    <div className={styles.gameContainer}>
      <LoadingScreen />
      <Screen />
      <SettingsMenu />
      <GameCanvas />
    </div>
  </WorldProvider>
);
