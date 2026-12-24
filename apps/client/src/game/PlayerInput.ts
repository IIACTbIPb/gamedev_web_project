import { useSettingsStore, type KeyMap } from '@/state';

/** Сырой ввод: клавиши, мышь, колесо. Системы читают его раз в кадр. */
export class PlayerInput {
  private readonly pressedKeys = new Set<string>();
  /** Нажатые с прошлого кадра: быстрое нажатие не теряется, даже если клавишу уже отпустили. */
  private readonly tappedKeys = new Set<string>();
  private dragX = 0;
  private dragY = 0;
  private wheel = 0;
  private primaryPressed = false;
  private isDragging = false;

  primaryHeld = false;

  /** Начинает слушать события. Возвращает функцию отписки. */
  attach(canvas: HTMLCanvasElement): () => void {
    const controller = new AbortController();
    const { signal } = controller;

    window.addEventListener(
      'keydown',
      ({ code, repeat, target }) => {
        if (repeat || target instanceof HTMLInputElement) return;
        this.pressedKeys.add(code);
        this.tappedKeys.add(code);
      },
      { signal },
    );
    window.addEventListener('keyup', ({ code }) => this.pressedKeys.delete(code), { signal });
    // Alt+Tab с зажатой клавишей: keyup не придёт, и персонаж бежал бы вечно.
    window.addEventListener('blur', () => this.reset(), { signal });

    canvas.addEventListener(
      'pointerdown',
      (event) => {
        this.isDragging = true;
        canvas.setPointerCapture(event.pointerId);
        if (event.button === 0) {
          this.primaryPressed = true;
          this.primaryHeld = true;
        }
      },
      { signal },
    );
    canvas.addEventListener(
      'pointermove',
      ({ movementX, movementY }) => {
        if (!this.isDragging) return;
        this.dragX += movementX / canvas.clientHeight;
        this.dragY += movementY / canvas.clientHeight;
      },
      { signal },
    );
    window.addEventListener(
      'pointerup',
      ({ button, buttons }) => {
        if (button === 0) this.primaryHeld = false;
        if (buttons === 0) this.isDragging = false;
      },
      { signal },
    );
    // Вторая кнопка мыши, отпущенная при зажатой первой, приходит как pointermove.
    window.addEventListener(
      'mouseup',
      ({ button }) => {
        if (button === 0) this.primaryHeld = false;
      },
      { signal },
    );
    window.addEventListener('pointercancel', () => this.reset(), { signal });
    canvas.addEventListener('wheel', ({ deltaY }) => (this.wheel += Math.sign(deltaY)), {
      signal,
      passive: true,
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });

    return () => {
      controller.abort();
      this.reset();
    };
  }

  isDown(action: keyof KeyMap): boolean {
    const { keybinds, isOpen } = useSettingsStore.getState();
    return (
      !isOpen &&
      keybinds[action].some((code) => this.pressedKeys.has(code) || this.tappedKeys.has(code))
    );
  }

  /** Нажата именно в этом кадре — для действий, которые нельзя повторять удержанием. */
  wasPressed(action: keyof KeyMap): boolean {
    const { keybinds, isOpen } = useSettingsStore.getState();
    return !isOpen && keybinds[action].some((code) => this.tappedKeys.has(code));
  }

  /** Вызывается после всех систем кадра. */
  endFrame(): void {
    this.tappedKeys.clear();
  }

  /** Было ли нажатие с прошлого вызова. */
  consumePrimaryPress(): boolean {
    const pressed = this.primaryPressed;
    this.primaryPressed = false;
    return pressed;
  }

  /** Сдвиг мыши (в долях высоты экрана) и шаги колеса с прошлого вызова. */
  consumeLook(): { x: number; y: number; wheel: number } {
    const look = { x: this.dragX, y: this.dragY, wheel: this.wheel };
    this.dragX = 0;
    this.dragY = 0;
    this.wheel = 0;
    return look;
  }

  private reset(): void {
    this.pressedKeys.clear();
    this.tappedKeys.clear();
    this.primaryHeld = false;
    this.primaryPressed = false;
    this.isDragging = false;
  }
}
