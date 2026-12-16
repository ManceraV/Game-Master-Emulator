/** Enjambres de partículas de los efectos especiales (docs/09 §7). Solo canvas 2D. */
import { sprite, SPRITE_PX } from './sprites.ts';
import type { Range, Swarm } from './themes.ts';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Frame {
  w: number;
  h: number;
  /** Escala de las medidas: 1 en una ventana de 720 px de lado corto. */
  k: number;
}

interface Particle {
  swarm: Swarm;
  image: HTMLCanvasElement;
  home: Home;
  birth: number;
  life: number;
  size: number;
  seed: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  alive: boolean;
}

/** Alrededor de qué vuela un enjambre. */
export interface Home {
  center: { x: number; y: number };
  /** Cajas de las letras (o del dibujo) de las que salen las partículas. */
  boxes: readonly Box[];
}

const between = ([a, b]: Range): number => a + Math.random() * (b - a);
const pick = <T>(items: readonly T[]): T | undefined =>
  items[Math.floor(Math.random() * items.length)];

export class ParticleField {
  private readonly frame: Frame;
  private readonly particles: Particle[] = [];

  /** Píxeles del lienzo por píxel CSS. */
  private readonly ratio: number;

  constructor(frame: Frame, ratio: number) {
    this.frame = frame;
    this.ratio = ratio;
  }

  /** Siembra un enjambre que nace entre `from` y `until` (segundos), o de golpe si lo pide. */
  add(swarm: Swarm, home: Home, from: number, until: number): void {
    const { w, h, k } = this.frame;
    // Menos partículas en pantallas pequeñas: ocupan lo mismo y cuestan menos.
    const density = Math.min(1.2, Math.max(0.5, Math.sqrt((w * h) / (1280 * 720))));
    const count = Math.round(swarm.count * density);
    const burst = swarm.burstAt === undefined ? null : from + swarm.burstAt * (until - from) * 1.4;
    for (let i = 0; i < count; i += 1) {
      const color = pick(swarm.colors) ?? '#ffffff';
      this.particles.push({
        swarm,
        image: sprite(swarm.sprite, color, i),
        home,
        birth: burst === null ? from + ((i + Math.random()) / count) * (until - from) : burst,
        life: between(swarm.life),
        size: between(swarm.size) * k,
        seed: Math.random() * 100,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        rot: Math.random() * Math.PI * 2,
        spin: (swarm.spin ?? 0) * (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random()),
        alive: false,
      });
    }
  }

  private launch(p: Particle): void {
    const { w, h, k } = this.frame;
    const { swarm, home } = p;
    const { center } = home;
    switch (swarm.spawn) {
      case 'letters': {
        const box = pick(home.boxes) ?? { ...center, w: 0, h: 0 };
        p.x = box.x + Math.random() * box.w;
        p.y = box.y + Math.random() * box.h;
        break;
      }
      case 'top':
        p.x = (Math.random() * 1.3 - 0.15) * w;
        p.y = -p.size;
        break;
      case 'left':
        p.x = -p.size;
        p.y = center.y + (Math.random() - 0.5) * 320 * k;
        break;
      case 'ring': {
        const angle = Math.random() * Math.PI * 2;
        const half = Math.max(...home.boxes.map((b) => Math.abs(b.x + b.w / 2 - center.x)), 0);
        p.x = center.x + Math.cos(angle) * (half + (90 + Math.random() * 90) * k);
        p.y = center.y + Math.sin(angle) * (110 + Math.random() * 90) * k;
        break;
      }
      case 'field':
        p.x = Math.random() * w;
        p.y = Math.random() * h;
    }
    const angle = swarm.angle + (Math.random() - 0.5) * swarm.spread;
    const speed = between(swarm.speed) * k;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.alive = true;
  }

  step(t: number, dt: number): void {
    const { k } = this.frame;
    for (const p of this.particles) {
      if (t < p.birth || t > p.birth + p.life) continue;
      if (!p.alive) this.launch(p);
      const { gravity = 0, drag = 0, turbulence = 0, swirl = 0, pull = 0 } = p.swarm;
      const dx = p.home.center.x - p.x;
      const dy = p.home.center.y - p.y;
      const far = Math.hypot(dx, dy) || 1;
      const wobble = t * 2.4 + p.seed;
      p.vx += ((pull * dx - swirl * dy) / far) * k * dt;
      p.vy += ((pull * dy + swirl * dx) / far + gravity) * k * dt;
      p.vx += Math.sin(wobble * 1.7) * turbulence * k * dt;
      p.vy += Math.cos(wobble * 1.3) * turbulence * k * dt;
      const keep = Math.exp(-drag * dt);
      p.vx *= keep;
      p.vy *= keep;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  }

  /** `under`: las que van detrás de las letras (humo); las demás, delante. */
  draw(ctx: CanvasRenderingContext2D, t: number, under: boolean, opacity: number): void {
    ctx.save();
    for (const p of this.particles) {
      if (!p.alive || (p.swarm.sprite === 'smoke') !== under) continue;
      const age = (t - p.birth) / p.life;
      if (age < 0 || age > 1) continue;
      const fade = Math.min(1, age / 0.15) * Math.min(1, (1 - age) / 0.4);
      ctx.globalAlpha = Math.max(0, fade * opacity * (p.swarm.opacity ?? 1));
      ctx.globalCompositeOperation = p.swarm.light ? 'lighter' : 'source-over';
      const { sprite: kind } = p.swarm;
      const angle = kind === 'streak' ? Math.atan2(p.vy, p.vx) : p.rot;
      const scale = p.size / SPRITE_PX;
      // Hojas, papelillos y monedas dan vueltas: se ven de canto a ratos.
      const upright = kind === 'coin' || kind === 'drop' || kind === 'flame';
      const flips = kind === 'leaf' || kind === 'petal' || kind === 'coin';
      const turn = flips ? Math.cos(p.seed + p.rot * 1.7) : 1;
      ctx.translate(p.x, p.y);
      ctx.rotate(upright ? 0 : angle);
      ctx.scale(scale * (kind === 'coin' ? turn : 1), scale * (kind === 'coin' ? 1 : turn));
      ctx.drawImage(p.image, -SPRITE_PX / 2, -SPRITE_PX / 2);
      ctx.resetTransform();
      ctx.scale(this.ratio, this.ratio);
    }
    ctx.restore();
  }
}
