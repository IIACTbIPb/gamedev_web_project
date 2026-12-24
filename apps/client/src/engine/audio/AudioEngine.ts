import {
  Audio,
  AudioListener,
  AudioLoader,
  Group,
  PositionalAudio,
  type Object3D,
  type Vector3,
} from 'three';

const VOICES = 16;
/** Расстояние, метры, на котором звук слышен в полную громкость. */
const REFERENCE_DISTANCE = 5;

/** Звук с пулом голосов. Все файлы грузятся заранее, поэтому первый удар не молчит. */
class AudioEngine {
  readonly root = new Group();

  private readonly buffers = new Map<string, AudioBuffer>();
  private listener?: AudioListener;
  private uiVoice?: Audio;
  private voices: PositionalAudio[] = [];
  private cursor = 0;

  /** Подключает звук к камере. Возвращает функцию отключения. */
  attach(camera: Object3D): () => void {
    const listener = new AudioListener();
    camera.add(listener);
    this.listener = listener;
    this.uiVoice = new Audio(listener);
    this.voices = Array.from({ length: VOICES }, () => {
      const voice = new PositionalAudio(listener);
      voice.setRefDistance(REFERENCE_DISTANCE);
      return voice;
    });
    this.root.add(...this.voices);
    return () => {
      camera.remove(listener);
      this.root.clear();
    };
  }

  load(urls: Iterable<string>): void {
    const loader = new AudioLoader();
    for (const url of new Set(urls)) {
      if (this.buffers.has(url)) continue;
      loader.load(
        url,
        (buffer) => this.buffers.set(url, buffer),
        undefined,
        (error) => console.error(`Не удалось загрузить звук ${url}`, error),
      );
    }
  }

  /** Браузер разрешает звук только после действия пользователя. */
  unlock(): void {
    void this.listener?.context.resume();
  }

  /** Играет случайный вариант из списка в точке мира. */
  play(urls: readonly string[] | undefined, position: Vector3): void {
    const buffer = this.pickBuffer(urls);
    const voice = this.voices[this.cursor];
    if (!buffer || !voice) return;
    this.cursor = (this.cursor + 1) % this.voices.length;

    if (voice.isPlaying) voice.stop();
    voice.position.copy(position);
    voice.updateMatrixWorld();
    voice.setBuffer(buffer);
    voice.play();
  }

  playUi(url: string): void {
    const buffer = this.buffers.get(url);
    if (!buffer || !this.uiVoice) return;
    if (this.uiVoice.isPlaying) this.uiVoice.stop();
    this.uiVoice.setBuffer(buffer);
    this.uiVoice.play();
  }

  private pickBuffer(urls: readonly string[] | undefined): AudioBuffer | undefined {
    if (!urls?.length) return undefined;
    return this.buffers.get(urls[Math.floor(Math.random() * urls.length)]);
  }
}

export const audio = new AudioEngine();
