import { useGameStore } from '@/state';

export const Crosshair = () => {
  const isAiming = useGameStore((state) => state.isAiming);
  if (!isAiming) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: '24px',
        height: '24px',
        pointerEvents: 'none', // Чтобы клики проходили сквозь прицел в игру
        zIndex: 50,
      }}
    >
      {/* Простой CSS-крестик */}
      <div
        style={{
          position: 'absolute',
          top: '11px',
          left: 0,
          width: '24px',
          height: '2px',
          background: 'rgba(255,255,255,0.8)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: '11px',
          width: '2px',
          height: '24px',
          background: 'rgba(255,255,255,0.8)',
        }}
      />
      {/* Красная точка в центре */}
      <div
        style={{
          position: 'absolute',
          top: '10px',
          left: '10px',
          width: '4px',
          height: '4px',
          background: '#e74c3c',
          borderRadius: '50%',
        }}
      />
    </div>
  );
};
