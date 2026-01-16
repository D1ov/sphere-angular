import { Injectable, signal, computed } from '@angular/core';
import {
  SphereConfig,
  Particle,
  InteractionType,
  ShapeType,
  DEFAULT_SPHERE_CONFIG
} from '../models/sphere-config.model';

@Injectable({
  providedIn: 'root'
})
export class SphereService {
  // Reactive state с signals
  private configSignal = signal<SphereConfig>({ ...DEFAULT_SPHERE_CONFIG });

  // Computed для чтения конфигурации
  readonly config = computed(() => this.configSignal());

  // Частицы
  particles: Particle[] = [];

  // Состояние мыши
  mouse = { x: 0, y: 0, isActive: false };

  // Состояние анимации
  private animationId: number | null = null;
  private isRunning = false;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  /**
   * Инициализация сферы с canvas элементом
   */
  init(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.initParticles();
    this.bindEvents();
    this.start();
  }

  /**
   * Инициализация частиц по выбранной форме
   */
  private initParticles(): void {
    this.particles = [];
    const config = this.configSignal();
    const { particleCount, baseRadius, shapeType, torusRatio } = config;

    for (let i = 0; i < particleCount; i++) {
      const coords = this.calculateParticlePosition(i, particleCount, baseRadius, shapeType, torusRatio);

      this.particles.push({
        baseX: coords.x, baseY: coords.y, baseZ: coords.z,
        x: coords.x, y: coords.y, z: coords.z,
        vx: 0, vy: 0, vz: 0,
        size: Math.random() * 1.5 + 0.5,
        alpha: Math.random() * 0.5 + 0.5
      });
    }
  }

  /**
   * Расчёт позиции частицы в зависимости от формы
   */
  private calculateParticlePosition(
    i: number,
    n: number,
    r: number,
    shape: ShapeType,
    torusRatio: number
  ): { x: number; y: number; z: number } {
    const PHI = (1 + Math.sqrt(5)) / 2; // Золотое сечение

    switch (shape) {
      case 'torus': {
        const u = (2 * Math.PI * i) / n;
        const v = 2 * Math.PI * (i * PHI);
        const R = r;
        const r2 = r * torusRatio;
        return {
          x: (R + r2 * Math.cos(v)) * Math.cos(u),
          y: (R + r2 * Math.cos(v)) * Math.sin(u),
          z: r2 * Math.sin(v)
        };
      }

      case 'cube': {
        const face = Math.floor((i * 6) / n);
        const faceIndex = (i * 6) / n - face;
        const u = (Math.random() * 2 - 1) * r;
        const v = (Math.random() * 2 - 1) * r;

        switch (face % 6) {
          case 0: return { x: r, y: u, z: v };      // +X
          case 1: return { x: -r, y: u, z: v };     // -X
          case 2: return { x: u, y: r, z: v };      // +Y
          case 3: return { x: u, y: -r, z: v };     // -Y
          case 4: return { x: u, y: v, z: r };      // +Z
          case 5: return { x: u, y: v, z: -r };     // -Z
          default: return { x: 0, y: 0, z: 0 };
        }
      }

      case 'cylinder': {
        const theta = (2 * Math.PI * i * 10) / n;
        const h = (i / n) * 2 - 1;
        return {
          x: r * Math.cos(theta),
          y: h * r,
          z: r * Math.sin(theta)
        };
      }

      case 'cone': {
        const theta = (2 * Math.PI * i * 10) / n;
        const h = i / n;
        const rad = r * (1 - h);
        return {
          x: rad * Math.cos(theta),
          y: (h - 0.5) * r * 2,
          z: rad * Math.sin(theta)
        };
      }

      case 'spiral': {
        const t = (i / n) * 6 * Math.PI;
        const h = (i / n) * 2 - 1;
        const cosVal = Math.cos(t * 0.5);
        const rad = r * (0.3 + 0.7 * cosVal * cosVal);
        return {
          x: rad * Math.cos(t),
          y: h * r,
          z: rad * Math.sin(t)
        };
      }

      case 'sphere':
      default: {
        // Fibonacci sphere (default)
        const phi = Math.acos(1 - 2 * (i + 0.5) / n);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        return {
          x: r * Math.sin(phi) * Math.cos(theta),
          y: r * Math.sin(phi) * Math.sin(theta),
          z: r * Math.cos(phi)
        };
      }
    }
  }

  /**
   * Привязка событий мыши/тача
   */
  private bindEvents(): void {
    if (!this.canvas) return;

    const onMove = (e: MouseEvent | TouchEvent) => {
      const rect = this.canvas!.getBoundingClientRect();
      const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      this.mouse.x = clientX - rect.left;
      this.mouse.y = clientY - rect.top;
      this.mouse.isActive = true;
    };

    const onLeave = () => {
      this.mouse.isActive = false;
    };

    this.canvas.addEventListener('mousemove', onMove);
    this.canvas.addEventListener('touchmove', onMove as EventListener, { passive: true });
    this.canvas.addEventListener('mouseleave', onLeave);
    this.canvas.addEventListener('touchend', onLeave);

    window.addEventListener('resize', () => this.resize());
  }

  /**
   * Изменение размера canvas
   */
  resize(): void {
    if (!this.canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.canvas.style.width = width + 'px';
    this.canvas.style.height = height + 'px';
  }

  /**
   * Запуск анимации
   */
  start(): void {
    if (!this.isRunning) {
      this.isRunning = true;
      this.animate();
    }
  }

  /**
   * Остановка анимации
   */
  stop(): void {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  /**
   * Основной цикл анимации
   */
  private animate(): void {
    if (!this.isRunning || !this.canvas || !this.ctx) return;

    const config = this.configSignal();
    const width = this.canvas.width;
    const height = this.canvas.height;

    const cx = width / 2 + (config.offsetX / 100) * width;
    const cy = height / 2 + (config.offsetY / 100) * height;

    this.ctx.clearRect(0, 0, width, height);
    this.ctx.globalCompositeOperation = 'lighter';

    const time = Date.now() * 0.001 * config.rotationSpeed;

    const mouseRelX = (this.mouse.x * (width / this.canvas.offsetWidth)) - cx;
    const mouseRelY = (this.mouse.y * (height / this.canvas.offsetHeight)) - cy;
    const rotX = this.mouse.isActive ? mouseRelY * 0.0001 : 0;
    const rotY = this.mouse.isActive ? mouseRelX * 0.0001 : 0;

    const { springStrength: SPRING, friction: FRICTION, zPerspective: Z_PERSPECTIVE } = config;

    for (const p of this.particles) {
      // Вращение
      let tx = p.baseX * Math.cos(time) - p.baseZ * Math.sin(time);
      let tz = p.baseX * Math.sin(time) + p.baseZ * Math.cos(time);
      let ty = p.baseY;

      // Наклон от мыши
      if (this.mouse.isActive) {
        let mx = tx * Math.cos(rotY) - tz * Math.sin(rotY);
        let mz = tx * Math.sin(rotY) + tz * Math.cos(rotY);
        tx = mx; tz = mz;
        let my = ty * Math.cos(rotX) - tz * Math.sin(rotX);
        mz = ty * Math.sin(rotX) + tz * Math.cos(rotX);
        ty = my; tz = mz;
      }

      // Физика пружины
      p.vx += (tx - p.x) * SPRING;
      p.vy += (ty - p.y) * SPRING;
      p.vz += (tz - p.z) * SPRING;

      // Взаимодействие с мышью
      const scale = Z_PERSPECTIVE / (Z_PERSPECTIVE + p.z);
      const sx = cx + p.x * scale;
      const sy = cy + p.y * scale;

      if (this.mouse.isActive) {
        const dx = sx - (this.mouse.x * (width / this.canvas.offsetWidth));
        const dy = sy - (this.mouse.y * (height / this.canvas.offsetHeight));
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < config.interactionRadius) {
          const force = (config.interactionRadius - dist) / config.interactionRadius;
          const angle = Math.atan2(dy, dx);
          const str = config.warpStrength;

          const { fx, fy, fz } = this.calculateInteractionForce(
            config.hoverType, angle, force, str, time, dist
          );

          p.vx += fx;
          p.vy += fy;
          p.vz += fz;
        }
      }

      // Применение скорости
      p.x += p.vx;
      p.y += p.vy;
      p.z += p.vz;
      p.vx *= FRICTION;
      p.vy *= FRICTION;
      p.vz *= FRICTION;

      // Отрисовка
      const finalScale = Z_PERSPECTIVE / (Z_PERSPECTIVE + p.z);
      if (p.z > -Z_PERSPECTIVE + 10 && finalScale > 0) {
        const baseAlpha = Math.min(1, Math.max(0.1, (finalScale * p.alpha) - (p.z / 1000)));
        const alpha = Math.min(1, baseAlpha * config.glowIntensity);
        const particleSize = p.size * finalScale * config.glowSize;

        const drawX = cx + p.x * finalScale * config.scaleX;
        const drawY = cy + p.y * finalScale * config.scaleY;

        this.ctx.beginPath();
        this.ctx.arc(drawX, drawY, particleSize, 0, Math.PI * 2);
        this.ctx.fillStyle = `rgba(${config.colorR},${config.colorG},${config.colorB},${alpha})`;
        this.ctx.fill();

        // Дополнительное свечение
        if (config.glowIntensity > 1.2) {
          const glowAlpha = (config.glowIntensity - 1) * 0.3 * baseAlpha;
          this.ctx.beginPath();
          this.ctx.arc(drawX, drawY, particleSize * 2, 0, Math.PI * 2);
          this.ctx.fillStyle = `rgba(${config.colorR},${config.colorG},${config.colorB},${glowAlpha})`;
          this.ctx.fill();
        }
      }
    }

    this.animationId = requestAnimationFrame(() => this.animate());
  }

  /**
   * Расчёт силы взаимодействия по типу
   */
  private calculateInteractionForce(
    type: InteractionType,
    angle: number,
    force: number,
    str: number,
    time: number,
    dist: number
  ): { fx: number; fy: number; fz: number } {
    let fx = 0, fy = 0, fz = 0;

    switch (type) {
      case 'attract':
        fx = -Math.cos(angle) * force * str;
        fy = -Math.sin(angle) * force * str;
        fz = force * str * 0.5;
        break;

      case 'swirl':
        fx = -Math.sin(angle) * force * str;
        fy = Math.cos(angle) * force * str;
        break;

      case 'explode':
        fx = Math.cos(angle) * force * str * 2;
        fy = Math.sin(angle) * force * str * 2;
        fz = (Math.random() - 0.5) * force * str * 2;
        break;

      case 'gravity':
        const gravityForce = force * force * str;
        fx = -Math.cos(angle) * gravityForce;
        fy = -Math.sin(angle) * gravityForce;
        fz = force * str * 0.3;
        break;

      case 'wave':
        const wavePhase = time * 5 + dist * 0.02;
        fx = Math.cos(angle) * force * str * Math.sin(wavePhase);
        fy = Math.sin(angle) * force * str * Math.cos(wavePhase);
        fz = force * str * Math.sin(wavePhase * 2) * 0.5;
        break;

      case 'scatter':
        fx = (Math.random() - 0.5) * force * str * 2;
        fy = (Math.random() - 0.5) * force * str * 2;
        fz = (Math.random() - 0.5) * force * str;
        break;

      case 'orbit':
        const orbitSpeed = force * str * 0.5;
        fx = -Math.sin(angle + time * 3) * orbitSpeed;
        fy = Math.cos(angle + time * 3) * orbitSpeed;
        fz = Math.sin(time * 2) * force * str * 0.2;
        break;

      default: // repel
        fx = Math.cos(angle) * force * str;
        fy = Math.sin(angle) * force * str;
        fz = -force * str * 0.5;
    }

    return { fx, fy, fz };
  }

  // ========== Методы обновления конфигурации ==========

  updateConfig(partial: Partial<SphereConfig>): void {
    this.configSignal.update(config => ({ ...config, ...partial }));
  }

  setColor(r: number, g: number, b: number): void {
    this.updateConfig({ colorR: r, colorG: g, colorB: b });
  }

  setParticleCount(count: number): void {
    this.updateConfig({ particleCount: count });
    this.initParticles();
  }

  setRadius(radius: number): void {
    const config = this.configSignal();
    const scale = radius / config.baseRadius;

    this.particles.forEach(p => {
      p.baseX *= scale;
      p.baseY *= scale;
      p.baseZ *= scale;
    });

    this.updateConfig({ baseRadius: radius });
  }

  setShape(shapeType: ShapeType, formula?: string): void {
    this.updateConfig({ shapeType, shapeFormula: formula || '' });
    this.initParticles();
  }

  setTorusRatio(ratio: number): void {
    this.updateConfig({ torusRatio: ratio });
    if (this.configSignal().shapeType === 'torus') {
      this.initParticles();
    }
  }

  reset(): void {
    this.configSignal.set({ ...DEFAULT_SPHERE_CONFIG });
    this.initParticles();
  }

  getConfig(): SphereConfig {
    return this.configSignal();
  }

  /**
   * Генерация HTML для экспорта
   */
  exportToHTML(): string {
    const config = this.configSignal();
    const hasBackground = config.backgroundEnabled;
    const canvasId = 'nebula-sphere-canvas-' + Date.now().toString(36);

    return `<!-- Nebula Particle Sphere Component -->
<style>
.nebula-sphere-container {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    ${hasBackground ? `background: radial-gradient(circle at center, #0f172a 0%, #000 100%);` : 'background: transparent;'}
}
.nebula-sphere-container * { margin: 0; padding: 0; box-sizing: border-box; }
.nebula-sphere-canvas { display: block; width: 100%; height: 100%; touch-action: none; }
.nebula-sphere-vignette {
    position: absolute; inset: 0; pointer-events: none;
    background: radial-gradient(circle at center, transparent 0%, black 100%);
    opacity: 0.6; ${hasBackground ? '' : 'display: none;'}
}
</style>

<div class="nebula-sphere-container">
    <canvas id="${canvasId}" class="nebula-sphere-canvas"></canvas>
    <div class="nebula-sphere-vignette"></div>
</div>

<script>
(function() {
    'use strict';
    const config = ${JSON.stringify(config, null, 2)};

    class NebulaSphere {
        constructor(canvasId) {
            this.canvas = document.getElementById(canvasId);
            this.ctx = this.canvas.getContext('2d');
            this.particles = [];
            this.mouse = { x: 0, y: 0, isActive: false };
            this.config = config;
            this.init();
        }

        init() {
            this.resize();
            const { particleCount, baseRadius } = this.config;
            for (let i = 0; i < particleCount; i++) {
                const phi = Math.acos(1 - 2 * (i + 0.5) / particleCount);
                const theta = Math.PI * (1 + Math.sqrt(5)) * i;
                const x = baseRadius * Math.sin(phi) * Math.cos(theta);
                const y = baseRadius * Math.sin(phi) * Math.sin(theta);
                const z = baseRadius * Math.cos(phi);
                this.particles.push({ baseX: x, baseY: y, baseZ: z, x, y, z, vx: 0, vy: 0, vz: 0, size: Math.random() * 1.5 + 0.5, alpha: Math.random() * 0.5 + 0.5 });
            }
            this.bindEvents();
            this.animate();
        }

        resize() {
            const dpr = window.devicePixelRatio || 1;
            const container = this.canvas.parentElement;
            const w = container.clientWidth || window.innerWidth;
            const h = container.clientHeight || window.innerHeight;
            this.canvas.width = w * dpr;
            this.canvas.height = h * dpr;
            this.canvas.style.width = w + 'px';
            this.canvas.style.height = h + 'px';
        }

        bindEvents() {
            if (typeof ResizeObserver !== 'undefined') {
                new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement);
            } else {
                window.addEventListener('resize', () => this.resize());
            }
            const onMove = (e) => {
                const rect = this.canvas.getBoundingClientRect();
                const x = e.touches ? e.touches[0].clientX : e.clientX;
                const y = e.touches ? e.touches[0].clientY : e.clientY;
                this.mouse = { x: x - rect.left, y: y - rect.top, isActive: true };
            };
            this.canvas.addEventListener('mousemove', onMove);
            this.canvas.addEventListener('touchmove', onMove, { passive: true });
            this.canvas.addEventListener('mouseleave', () => this.mouse.isActive = false);
            this.canvas.addEventListener('touchend', () => this.mouse.isActive = false);
        }

        animate() {
            const { width, height } = this.canvas;
            const cfg = this.config;
            const cx = width / 2 + (cfg.offsetX / 100) * width;
            const cy = height / 2 + (cfg.offsetY / 100) * height;

            this.ctx.clearRect(0, 0, width, height);
            this.ctx.globalCompositeOperation = 'lighter';

            const time = Date.now() * 0.001 * cfg.rotationSpeed;
            const mouseRelX = (this.mouse.x * (width / this.canvas.offsetWidth)) - cx;
            const mouseRelY = (this.mouse.y * (height / this.canvas.offsetHeight)) - cy;
            const rotX = this.mouse.isActive ? mouseRelY * 0.0001 : 0;
            const rotY = this.mouse.isActive ? mouseRelX * 0.0001 : 0;

            for (const p of this.particles) {
                let tx = p.baseX * Math.cos(time) - p.baseZ * Math.sin(time);
                let tz = p.baseX * Math.sin(time) + p.baseZ * Math.cos(time);
                let ty = p.baseY;

                if (this.mouse.isActive) {
                    let mx = tx * Math.cos(rotY) - tz * Math.sin(rotY);
                    let mz = tx * Math.sin(rotY) + tz * Math.cos(rotY);
                    tx = mx; tz = mz;
                    let my = ty * Math.cos(rotX) - tz * Math.sin(rotX);
                    mz = ty * Math.sin(rotX) + tz * Math.cos(rotX);
                    ty = my; tz = mz;
                }

                p.vx += (tx - p.x) * cfg.springStrength;
                p.vy += (ty - p.y) * cfg.springStrength;
                p.vz += (tz - p.z) * cfg.springStrength;

                const scale = cfg.zPerspective / (cfg.zPerspective + p.z);
                const sx = cx + p.x * scale;
                const sy = cy + p.y * scale;

                if (this.mouse.isActive) {
                    const dx = sx - (this.mouse.x * (width / this.canvas.offsetWidth));
                    const dy = sy - (this.mouse.y * (height / this.canvas.offsetHeight));
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist < cfg.interactionRadius) {
                        const force = (cfg.interactionRadius - dist) / cfg.interactionRadius;
                        const angle = Math.atan2(dy, dx);
                        const str = cfg.warpStrength;
                        let fx = 0, fy = 0, fz = 0;
                        switch (cfg.hoverType) {
                            case 'attract': fx = -Math.cos(angle) * force * str; fy = -Math.sin(angle) * force * str; fz = force * str * 0.5; break;
                            case 'swirl': fx = -Math.sin(angle) * force * str; fy = Math.cos(angle) * force * str; break;
                            case 'explode': fx = Math.cos(angle) * force * str * 2; fy = Math.sin(angle) * force * str * 2; fz = (Math.random() - 0.5) * force * str * 2; break;
                            case 'gravity': var gf = force * force * str; fx = -Math.cos(angle) * gf; fy = -Math.sin(angle) * gf; fz = force * str * 0.3; break;
                            case 'wave': var wp = time * 5 + dist * 0.02; fx = Math.cos(angle) * force * str * Math.sin(wp); fy = Math.sin(angle) * force * str * Math.cos(wp); fz = force * str * Math.sin(wp * 2) * 0.5; break;
                            case 'scatter': fx = (Math.random() - 0.5) * force * str * 2; fy = (Math.random() - 0.5) * force * str * 2; fz = (Math.random() - 0.5) * force * str; break;
                            case 'orbit': var os = force * str * 0.5; fx = -Math.sin(angle + time * 3) * os; fy = Math.cos(angle + time * 3) * os; fz = Math.sin(time * 2) * force * str * 0.2; break;
                            default: fx = Math.cos(angle) * force * str; fy = Math.sin(angle) * force * str; fz = -force * str * 0.5;
                        }
                        p.vx += fx; p.vy += fy; p.vz += fz;
                    }
                }

                p.x += p.vx; p.y += p.vy; p.z += p.vz;
                p.vx *= cfg.friction; p.vy *= cfg.friction; p.vz *= cfg.friction;

                const fs = cfg.zPerspective / (cfg.zPerspective + p.z);
                if (p.z > -cfg.zPerspective + 10 && fs > 0) {
                    const ba = Math.min(1, Math.max(0.1, (fs * p.alpha) - (p.z / 1000)));
                    const alpha = Math.min(1, ba * cfg.glowIntensity);
                    const ps = p.size * fs * cfg.glowSize;
                    const dx = cx + p.x * fs * cfg.scaleX;
                    const dy = cy + p.y * fs * cfg.scaleY;
                    this.ctx.beginPath();
                    this.ctx.arc(dx, dy, ps, 0, Math.PI * 2);
                    this.ctx.fillStyle = 'rgba(' + cfg.colorR + ',' + cfg.colorG + ',' + cfg.colorB + ',' + alpha + ')';
                    this.ctx.fill();
                    if (cfg.glowIntensity > 1.2) {
                        this.ctx.beginPath();
                        this.ctx.arc(dx, dy, ps * 2, 0, Math.PI * 2);
                        this.ctx.fillStyle = 'rgba(' + cfg.colorR + ',' + cfg.colorG + ',' + cfg.colorB + ',' + ((cfg.glowIntensity - 1) * 0.3 * ba) + ')';
                        this.ctx.fill();
                    }
                }
            }
            requestAnimationFrame(() => this.animate());
        }
    }
    new NebulaSphere('${canvasId}');
})();
</script>`;
  }
}
