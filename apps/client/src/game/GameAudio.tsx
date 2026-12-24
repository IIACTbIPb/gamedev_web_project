import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { SOUNDS } from '@/content/assets';
import { audio } from '@/engine/audio/AudioEngine';

/** Подключает звуковой движок к сцене. */
export const GameAudio = () => {
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    audio.load(SOUNDS);
    return audio.attach(camera);
  }, [camera]);

  return <primitive object={audio.root} />;
};
