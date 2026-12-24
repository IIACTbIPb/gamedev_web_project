import { CanvasTexture, Group, SRGBColorSpace, Sprite, SpriteMaterial, type Vector3 } from 'three';

const WIDTH = 128;
const HEIGHT = 64;
const LIFETIME = 1;
const FLOAT_SPEED = 1.5;

class DamageNumber {
  readonly sprite: Sprite;
  age = LIFETIME;

  private readonly context: CanvasRenderingContext2D;
  private readonly texture: CanvasTexture;
  private readonly material: SpriteMaterial;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.context = canvas.getContext('2d')!;
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.material = new SpriteMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      toneMapped: false,
    });
    this.sprite = new Sprite(this.material);
    this.sprite.scale.set(1.2, 0.6, 1);
    this.sprite.renderOrder = 999;
  }

  show({ x, y, z }: Vector3, delta: number): void {
    this.age = 0;
    this.sprite.visible = true;
    this.sprite.position.set(
      x + (Math.random() - 0.5) * 1.5,
      y + 2.5 + Math.random() * 0.5,
      z + (Math.random() - 0.5),
    );

    const text = delta < 0 ? `${delta}` : `+${delta}`;
    this.context.clearRect(0, 0, WIDTH, HEIGHT);
    this.context.font = '900 44px Montserrat, sans-serif';
    this.context.textAlign = 'center';
    this.context.textBaseline = 'middle';
    this.context.lineJoin = 'round';
    this.context.lineWidth = 10;
    this.context.strokeStyle = '#000';
    this.context.strokeText(text, WIDTH / 2, HEIGHT / 2);
    this.context.fillStyle = delta < 0 ? '#ff2222' : '#44ee66';
    this.context.fillText(text, WIDTH / 2, HEIGHT / 2);
    this.texture.needsUpdate = true;
  }

  update(delta: number): void {
    if (this.age >= LIFETIME) return;
    this.age += delta;
    this.sprite.position.y += FLOAT_SPEED * delta;
    this.material.opacity = Math.max(0, 1 - this.age / LIFETIME);
    if (this.age >= LIFETIME) this.sprite.visible = false;
  }
}

/** Всплывающие числа урона и лечения: пул спрайтов вместо создания 3D-текста на каждый удар. */
export class DamageNumbers {
  readonly object = new Group();
  private readonly numbers: DamageNumber[];
  private cursor = 0;

  constructor(size = 24) {
    this.numbers = Array.from({ length: size }, () => new DamageNumber());
    this.object.add(...this.numbers.map(({ sprite }) => sprite));
    this.setAllVisible(false);
  }

  setAllVisible(visible: boolean): void {
    for (const { sprite } of this.numbers) sprite.visible = visible;
  }

  show(position: Vector3, delta: number): void {
    this.numbers[this.cursor].show(position, delta);
    this.cursor = (this.cursor + 1) % this.numbers.length;
  }

  update(delta: number): void {
    for (const number of this.numbers) number.update(delta);
  }
}
