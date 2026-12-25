import { useRef, useState, type FormEvent } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Float,
  PerspectiveCamera,
  Environment,
  ContactShadows,
  PresentationControls,
} from '@react-three/drei';
import {
  CLASS_IDS,
  NAME_LENGTH,
  SKILL_SLOTS,
  getAbility,
  getStats,
  type CharacterSummary,
} from '@game/shared';
import * as THREE from 'three';
import { CLASS_INFO, getActorView } from '@/content/registry';
import { ActorPreview } from '@/game/actors/ActorPreview';
import { api } from '@/game/network/api';
import { useRequest } from '../useRequest';
import styles from './CharacterCreate.module.css';

interface CharacterCreateProps {
  onCreated: (character: CharacterSummary) => void;
  onCancel: () => void;
}

interface CarouselProps {
  virtualIndex: number;
}

const Carousel = ({ virtualIndex }: CarouselProps) => {
  const groupRef = useRef<THREE.Group>(null);
  const { viewport } = useThree();

  // Теперь карусель центрирована в своем контейнере, поэтому расчеты проще
  const responsiveScale = Math.min(viewport.width / 10, 0.5);
  const radius = 1.8;

  const count = CLASS_IDS.length;
  const angleStep = (Math.PI * 2) / count;
  const selectedIndex = ((virtualIndex % count) + count) % count;

  useFrame((_state, delta) => {
    if (groupRef.current) {
      const targetRotation = -virtualIndex * angleStep;
      groupRef.current.rotation.y = THREE.MathUtils.damp(
        groupRef.current.rotation.y,
        targetRotation,
        5,
        delta,
      );
    }
  });

  return (
    <group position={[0, 1.5, 0]}>
      {' '}
      {/* Теперь x=0, так как Canvas смещен через CSS */}
      <group ref={groupRef}>
        {CLASS_IDS.map((classId, i) => {
          const angle = i * angleStep;
          const isActive = i === selectedIndex;

          const modelContent = (
            <Float speed={2} rotationIntensity={0.2} floatIntensity={0.2}>
              <ActorPreview archetypeId={classId} scale={responsiveScale} position={[0, -1, 0]} />
            </Float>
          );

          return (
            <group
              key={classId}
              position={[Math.sin(angle) * radius, 0, Math.cos(angle) * radius]}
              rotation={[0, angle, 0]}
            >
              {isActive ? (
                <PresentationControls
                  global={true}
                  cursor={true}
                  speed={2}
                  polar={[0, 0]}
                  azimuth={[-Infinity, Infinity]}
                >
                  {modelContent}
                </PresentationControls>
              ) : (
                modelContent
              )}
            </group>
          );
        })}
      </group>
      <ContactShadows position={[0, -0.2, 0]} opacity={0.4} scale={10} blur={2.5} far={2} />
    </group>
  );
};

// Максимальные значения для нормализации прогресс-баров
const MAX_STATS = {
  hp: 300,
  speed: 10,
  damage: 50,
};

export const CharacterCreate = ({ onCreated, onCancel }: CharacterCreateProps) => {
  const [virtualIndex, setVirtualIndex] = useState(0);
  const [name, setName] = useState('');
  const { run, error, isPending } = useRequest();

  const count = CLASS_IDS.length;
  const classId = CLASS_IDS[((virtualIndex % count) + count) % count];
  const view = getActorView(classId);
  const info = CLASS_INFO[classId];
  const stats = getStats(classId, 1, []);
  const primaryDamage = (getAbility(classId, 'primary')?.effects ?? []).reduce(
    (sum, effect) => (effect.type === 'damage' ? sum + effect.amount : sum),
    0,
  );
  const skills = SKILL_SLOTS.map((slot) => view.abilities[slot]).filter(
    (skill) => skill !== undefined,
  );

  const handleNext = () => setVirtualIndex((prev) => prev + 1);
  const handlePrev = () => setVirtualIndex((prev) => prev - 1);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => onCreated(await api.createCharacter({ name: name.trim(), classId })));
  };

  return (
    <div className={styles.overlay}>
      <div className={styles.canvasContainer}>
        <Canvas shadows gl={{ antialias: true }} dpr={[1, 2]}>
          <PerspectiveCamera makeDefault position={[0, 1.1, 6]} fov={35} />
          <ambientLight intensity={0.7} />
          <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} intensity={2} castShadow />
          <pointLight position={[0, 2, 2]} intensity={1.5} />

          <Carousel virtualIndex={virtualIndex} />

          <Environment preset="city" />
        </Canvas>
      </div>

      <div className={styles.uiContainer}>
        <div className={styles.topBar}>
          <h1 className={styles.title}>НОВЫЙ ГЕРОЙ</h1>
        </div>

        <div className={styles.mainContent}>
          <div className={styles.characterInfo} key={classId}>
            <div className={styles.infoBadge}>КЛАСС</div>
            <h2 className={styles.charName} style={{ color: info.color }}>
              {view.name}
            </h2>
            <div className={styles.divider} style={{ backgroundColor: info.color }} />
            <p className={styles.charDesc}>{info.description}</p>

            <div className={styles.statsContainer}>
              {/* HP Bar */}
              <div className={styles.statRow}>
                <div className={styles.statHeader}>
                  <div className={styles.statLabel}>🛡️ ЗДОРОВЬЕ</div>
                  <div className={styles.statValue}>{stats.maxHp}</div>
                </div>
                <div className={styles.barBackground}>
                  <div
                    className={styles.barFill}
                    style={{
                      width: `${(stats.maxHp / MAX_STATS.hp) * 100}%`,
                      backgroundColor: '#e74c3c',
                    }}
                  />
                </div>
              </div>

              {/* Speed Bar */}
              <div className={styles.statRow}>
                <div className={styles.statHeader}>
                  <div className={styles.statLabel}>🏃 СКОРОСТЬ</div>
                  <div className={styles.statValue}>{stats.moveSpeed}</div>
                </div>
                <div className={styles.barBackground}>
                  <div
                    className={styles.barFill}
                    style={{
                      width: `${(stats.moveSpeed / MAX_STATS.speed) * 100}%`,
                      backgroundColor: '#2ecc71',
                    }}
                  />
                </div>
              </div>

              {/* Damage Bar */}
              <div className={styles.statRow}>
                <div className={styles.statHeader}>
                  <div className={styles.statLabel}>⚔️ УРОН</div>
                  <div className={styles.statValue}>{primaryDamage}</div>
                </div>
                <div className={styles.barBackground}>
                  <div
                    className={styles.barFill}
                    style={{
                      width: `${(primaryDamage / MAX_STATS.damage) * 100}%`,
                      backgroundColor: '#f1c40f',
                    }}
                  />
                </div>
              </div>

              {/* Difficulty */}
              <div className={styles.difficultyRow}>
                <span>СЛОЖНОСТЬ</span>
                <div className={styles.difficultyDots}>
                  {[1, 2, 3, 4, 5].map((d) => (
                    <div
                      key={d}
                      className={styles.dot}
                      style={{ backgroundColor: d <= info.difficulty ? info.color : '#333' }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Skills Section */}
            <div className={styles.skillsSection}>
              <div className={styles.skillsTitle}>Навыки</div>
              <div className={styles.skillsList}>
                {skills.map((skill) => (
                  <div key={skill.name} className={styles.skillItem}>
                    <div
                      className={styles.skillIconWrapper}
                      style={{ boxShadow: `0 0 15px ${info.color}33` }}
                    >
                      <img src={skill.icon} alt={skill.name} className={styles.skillIcon} />
                    </div>
                    <span className={styles.skillName}>{skill.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className={styles.controlsWrapper}>
          <div className={styles.controls}>
            {count > 1 && (
              <button type="button" className={styles.navButton} onClick={handlePrev}>
                &larr;
              </button>
            )}

            <form className={styles.inputWrapper} onSubmit={handleSubmit}>
              <input
                type="text"
                className={styles.nameInput}
                placeholder="ИМЯ ГЕРОЯ"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={NAME_LENGTH.min}
                maxLength={NAME_LENGTH.max}
                pattern="[\p{L}\d_\-]+"
                title="Буквы, цифры, _ и -"
                autoComplete="off"
              />
              {error && <p className={styles.error}>{error}</p>}
              <button type="submit" className={styles.startButton} disabled={isPending}>
                СОЗДАТЬ
              </button>
              <button type="button" className={styles.cancelButton} onClick={onCancel}>
                К списку героев
              </button>
            </form>

            {count > 1 && (
              <button type="button" className={styles.navButton} onClick={handleNext}>
                &rarr;
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
