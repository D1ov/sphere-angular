import { Injectable, signal, computed } from '@angular/core';
import {
  SphereConfig,
  Particle,
  InteractionType,
  ShapeType,
  ConnectionAlgorithm,
  DEFAULT_SPHERE_CONFIG
} from '../models/sphere-config.model';

// Пул для переиспользования массивов (оптимизация GC)
const tempVec = { x: 0, y: 0, z: 0 };

@Injectable({
  providedIn: 'root'
})
export class SphereService {
  // Reactive state с signals
  private configSignal = signal<SphereConfig>({ ...DEFAULT_SPHERE_CONFIG });

  // Computed для чтения конфигурации
  readonly config = computed(() => this.configSignal());

  // Частицы - используем типизированные массивы для производительности
  particles: Particle[] = [];

  // Кэш для соединений (пересчитывается при изменении частиц)
  private connectionCache: number[][] = [];
  private connectionCacheDirty = true;

  // Состояние мыши
  mouse = { x: 0, y: 0, isActive: false };

  // Состояние анимации
  private animationId: number | null = null;
  private isRunning = false;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  // Кэшированные значения для оптимизации
  private lastTime = 0;
  private dpr = 1;

  /**
   * Инициализация сферы с canvas элементом
   */
  init(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.updateCanvasContext();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2); // Ограничиваем DPR для производительности
    this.initParticles();
    this.bindEvents();
    this.start();
  }

  /**
   * Создание контекста canvas
   * Всегда используем alpha: true для поддержки прозрачности
   */
  private updateCanvasContext(): void {
    if (!this.canvas) return;
    // Всегда alpha: true - фон рисуем через fillRect когда нужен
    this.ctx = this.canvas.getContext('2d', { alpha: true });
  }

  /**
   * Инициализация частиц по выбранной форме
   */
  private initParticles(): void {
    this.particles = [];
    const config = this.configSignal();
    const { particleCount, baseRadius, shapeType, torusRatio, shapeDepth,
            particleSizeMin, particleSizeMax, uniformParticleSize } = config;

    for (let i = 0; i < particleCount; i++) {
      const coords = this.calculateParticlePosition(i, particleCount, baseRadius, shapeType, torusRatio, shapeDepth);

      // Размер частицы
      const size = uniformParticleSize
        ? particleSizeMin
        : particleSizeMin + Math.random() * (particleSizeMax - particleSizeMin);

      this.particles.push({
        baseX: coords.x, baseY: coords.y, baseZ: coords.z,
        x: coords.x, y: coords.y, z: coords.z,
        vx: 0, vy: 0, vz: 0,
        size,
        alpha: 0.7 + Math.random() * 0.3
      });
    }

    this.connectionCacheDirty = true;
  }

  /**
   * Расчёт позиции частицы в зависимости от формы
   */
  private calculateParticlePosition(
    i: number,
    n: number,
    r: number,
    shape: ShapeType,
    torusRatio: number,
    depth: number
  ): { x: number; y: number; z: number } {
    const PHI = (1 + Math.sqrt(5)) / 2;
    const depthOffset = depth > 0 ? (Math.random() - 0.5) * depth : 0;

    switch (shape) {
      case 'torus': {
        const u = (2 * Math.PI * i) / n;
        const v = 2 * Math.PI * (i * PHI);
        const R = r;
        const r2 = r * torusRatio + depthOffset;
        return {
          x: (R + r2 * Math.cos(v)) * Math.cos(u),
          y: (R + r2 * Math.cos(v)) * Math.sin(u),
          z: r2 * Math.sin(v)
        };
      }

      case 'cube': {
        const face = Math.floor((i * 6) / n);
        // Используем детерминированное распределение вместо random для более равномерного покрытия
        const t = (i % (n / 6)) / (n / 6);
        const gridSize = Math.ceil(Math.sqrt(n / 6));
        const row = Math.floor(t * gridSize);
        const col = (t * gridSize - row) * gridSize;
        const u = ((col / gridSize) * 2 - 1) * r;
        const v = ((row / gridSize) * 2 - 1) * r;
        const d = depthOffset;

        switch (face % 6) {
          case 0: return { x: r + d, y: u, z: v };
          case 1: return { x: -r - d, y: u, z: v };
          case 2: return { x: u, y: r + d, z: v };
          case 3: return { x: u, y: -r - d, z: v };
          case 4: return { x: u, y: v, z: r + d };
          case 5: return { x: u, y: v, z: -r - d };
          default: return { x: 0, y: 0, z: 0 };
        }
      }

      case 'cylinder': {
        const theta = (2 * Math.PI * i) / n * 8;
        const h = (i / n) * 2 - 1;
        const rad = r + depthOffset;
        return {
          x: rad * Math.cos(theta),
          y: h * r,
          z: rad * Math.sin(theta)
        };
      }

      case 'cone': {
        const theta = (2 * Math.PI * i) / n * 8;
        const h = i / n;
        const rad = r * (1 - h) + depthOffset;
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
        const rad = r * (0.3 + 0.7 * cosVal * cosVal) + depthOffset;
        return {
          x: rad * Math.cos(t),
          y: h * r,
          z: rad * Math.sin(t)
        };
      }

      case 'sphere':
      default: {
        const phi = Math.acos(1 - 2 * (i + 0.5) / n);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const rad = r + depthOffset;
        return {
          x: rad * Math.sin(phi) * Math.cos(theta),
          y: rad * Math.sin(phi) * Math.sin(theta),
          z: rad * Math.cos(phi)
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

    this.canvas.addEventListener('mousemove', onMove, { passive: true });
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

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.canvas.width = width * this.dpr;
    this.canvas.height = height * this.dpr;
    this.canvas.style.width = width + 'px';
    this.canvas.style.height = height + 'px';
  }

  /**
   * Запуск анимации
   */
  start(): void {
    if (!this.isRunning) {
      this.isRunning = true;
      this.lastTime = performance.now();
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
   * Основной цикл анимации - ОПТИМИЗИРОВАННЫЙ
   */
  private animate(): void {
    if (!this.isRunning || !this.canvas || !this.ctx) return;

    const config = this.configSignal();
    const width = this.canvas.width;
    const height = this.canvas.height;
    const canvasWidth = this.canvas.offsetWidth;
    const canvasHeight = this.canvas.offsetHeight;

    // Центр с учетом смещения и масштаба
    const cx = width / 2 + (config.offsetX / 100) * width;
    const cy = height / 2 + (config.offsetY / 100) * height;

    // Сбрасываем режим смешивания перед очисткой
    this.ctx.globalCompositeOperation = 'source-over';

    // Очистка канваса
    if (config.backgroundEnabled) {
      this.ctx.fillStyle = '#000';
      this.ctx.fillRect(0, 0, width, height);
    } else {
      this.ctx.clearRect(0, 0, width, height);
    }

    // Режим смешивания для частиц (аддитивный)
    this.ctx.globalCompositeOperation = 'lighter';

    const time = performance.now() * 0.001 * config.rotationSpeed;

    // Ручное вращение (конвертируем градусы в радианы)
    const manualRotX = config.rotationX * Math.PI / 180;
    const manualRotY = config.rotationY * Math.PI / 180;
    const manualRotZ = config.rotationZ * Math.PI / 180;

    // Предвычисленные значения sin/cos для ручного вращения
    const cosRX = Math.cos(manualRotX), sinRX = Math.sin(manualRotX);
    const cosRY = Math.cos(manualRotY), sinRY = Math.sin(manualRotY);
    const cosRZ = Math.cos(manualRotZ), sinRZ = Math.sin(manualRotZ);

    // Мышь относительно центра с учетом масштаба
    const mouseScaleX = width / canvasWidth;
    const mouseScaleY = height / canvasHeight;
    const mouseAbsX = this.mouse.x * mouseScaleX;
    const mouseAbsY = this.mouse.y * mouseScaleY;

    const { springStrength: SPRING, friction: FRICTION, zPerspective: Z_PERSPECTIVE,
            glowIntensity, glowSize, scaleX, scaleY, interactionRadius, warpStrength } = config;

    // Предвычисляем sin/cos для автоматического вращения
    const cosTime = Math.cos(time);
    const sinTime = Math.sin(time);

    // Обновление частиц
    const particles = this.particles;
    const len = particles.length;

    for (let i = 0; i < len; i++) {
      const p = particles[i];

      // Применяем ручное вращение к базовым координатам
      let x = p.baseX, y = p.baseY, z = p.baseZ;

      // Rotation X (вокруг оси X)
      let newY = y * cosRX - z * sinRX;
      let newZ = y * sinRX + z * cosRX;
      y = newY; z = newZ;

      // Rotation Y (вокруг оси Y)
      let newX = x * cosRY + z * sinRY;
      newZ = -x * sinRY + z * cosRY;
      x = newX; z = newZ;

      // Rotation Z (вокруг оси Z)
      newX = x * cosRZ - y * sinRZ;
      newY = x * sinRZ + y * cosRZ;
      x = newX; y = newY;

      // Автоматическое вращение вокруг Y
      newX = x * cosTime - z * sinTime;
      newZ = x * sinTime + z * cosTime;
      x = newX; z = newZ;

      // Целевые координаты после всех вращений
      const targetX = x;
      const targetY = y;
      const targetZ = z;

      // Физика пружины - плавное движение к целевой позиции
      p.vx += (targetX - p.x) * SPRING;
      p.vy += (targetY - p.y) * SPRING;
      p.vz += (targetZ - p.z) * SPRING;

      // Проекция для определения экранных координат
      const scale = Z_PERSPECTIVE / (Z_PERSPECTIVE + p.z);
      const sx = cx + p.x * scale * scaleX;
      const sy = cy + p.y * scale * scaleY;

      // Кэшируем экранные координаты
      p.screenX = sx;
      p.screenY = sy;
      p.screenScale = scale;

      // Взаимодействие с мышью - ИСПРАВЛЕНО для работы со смещением и масштабом
      if (this.mouse.isActive) {
        const dx = sx - mouseAbsX;
        const dy = sy - mouseAbsY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < interactionRadius) {
          const force = (interactionRadius - dist) / interactionRadius;
          const angle = Math.atan2(dy, dx);

          const { fx, fy, fz } = this.calculateInteractionForce(
            config.hoverType, angle, force, warpStrength, time, dist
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

      // Вычисляем facingRatio - нормализованная Z-координата для определения видимости
      // Используем текущую Z после всех трансформаций, нормализованную относительно радиуса
      // facingRatio от -1 (сзади) до 1 (спереди)
      // Для всех форм это работает универсально: чем ближе к камере (меньше Z), тем больше facingRatio
      const baseRadius = config.baseRadius;
      p.facingRatio = baseRadius > 0 ? -p.z / baseRadius : 0;
      // Ограничиваем в диапазоне [-1, 1]
      p.facingRatio = Math.max(-1, Math.min(1, p.facingRatio));
    }

    // Отрисовка соединений (если включено)
    if (config.connectParticles) {
      this.drawConnections(config, cx, cy, Z_PERSPECTIVE);
    }

    // Отрисовка частиц - батчинг для производительности
    this.ctx.fillStyle = `rgb(${config.colorR},${config.colorG},${config.colorB})`;

    for (let i = 0; i < len; i++) {
      const p = particles[i];

      if (p.z > -Z_PERSPECTIVE + 10 && p.screenScale! > 0) {
        const baseAlpha = Math.min(1, Math.max(0.2, p.screenScale! * p.alpha));
        const alpha = Math.min(1, baseAlpha * glowIntensity);
        const particleSize = p.size * p.screenScale! * glowSize;

        if (particleSize > 0.3) {
          this.ctx!.globalAlpha = alpha;
          this.ctx!.beginPath();
          this.ctx!.arc(p.screenX!, p.screenY!, particleSize, 0, Math.PI * 2);
          this.ctx!.fill();
        }
      }
    }

    this.ctx.globalAlpha = 1;

    // Отрисовка осей (если включено)
    if (config.debugShowAxes) {
      this.drawDebugAxes(config, cx, cy, Z_PERSPECTIVE, time);
    }

    this.animationId = requestAnimationFrame(() => this.animate());
  }

  /**
   * Простой seeded random генератор для воспроизводимости
   */
  private seededRandom(seed: number): () => number {
    let s = seed;
    return () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
  }

  /**
   * Отрисовка соединений между частицами
   * Поддерживает разные алгоритмы: nearest, chain, delaunay, random, radial
   */
  private drawConnections(config: SphereConfig, cx: number, cy: number, zPerspective: number): void {
    if (!this.ctx) return;

    const { connectionDistance, connectionMaxPerParticle, connectionOpacity, connectionWidth,
            connectionStable, connectionFrontOnly, connectionFrontThreshold, connectionRandomize,
            connectionUse3D, connectionUnique, connectionAlgorithm, connectionSeed,
            lineColorR, lineColorG, lineColorB } = config;

    const facingThreshold = connectionFrontThreshold;

    // Фильтруем частицы (видимые, не слишком далеко за камерой)
    let validIndices = this.particles
      .map((_, i) => i)
      .filter(i => this.particles[i].z > -zPerspective + 50);

    // "Передние" частицы по facingRatio
    if (connectionFrontOnly) {
      validIndices = validIndices.filter(i => {
        const p = this.particles[i];
        return (p.facingRatio ?? 0) >= facingThreshold;
      });
    }

    this.ctx.strokeStyle = `rgba(${lineColorR},${lineColorG},${lineColorB},${connectionOpacity})`;
    this.ctx.lineWidth = connectionWidth * this.dpr;

    // Для стабильных соединений используем кэш
    if (connectionStable && !this.connectionCacheDirty) {
      this.ctx.beginPath();
      for (const [i, neighbors] of this.connectionCache.entries()) {
        const p1 = this.particles[i];
        if (!p1.screenX) continue;
        if (connectionFrontOnly && (p1.facingRatio ?? 0) < facingThreshold) continue;

        for (const j of neighbors) {
          const p2 = this.particles[j];
          if (!p2.screenX) continue;
          if (connectionFrontOnly && (p2.facingRatio ?? 0) < facingThreshold) continue;

          this.ctx.moveTo(p1.screenX, p1.screenY!);
          this.ctx.lineTo(p2.screenX, p2.screenY!);
        }
      }
      this.ctx.stroke();
      return;
    }

    // Генерируем соединения по выбранному алгоритму
    const connections = this.generateConnections(
      validIndices, connectionAlgorithm, connectionDistance, connectionMaxPerParticle,
      connectionUnique, connectionUse3D, connectionSeed, connectionRandomize && !connectionStable
    );

    // Сохраняем в кэш если стабильный режим
    if (connectionStable) {
      this.connectionCache = new Array(this.particles.length).fill(null).map(() => []);
      for (const [from, to] of connections) {
        this.connectionCache[from].push(to);
      }
      this.connectionCacheDirty = false;
    }

    // Отрисовка
    this.ctx.beginPath();
    for (const [fromIdx, toIdx] of connections) {
      const p1 = this.particles[fromIdx];
      const p2 = this.particles[toIdx];
      if (p1.screenX && p2.screenX) {
        this.ctx.moveTo(p1.screenX, p1.screenY!);
        this.ctx.lineTo(p2.screenX, p2.screenY!);
      }
    }
    this.ctx.stroke();
  }

  /**
   * Генерация соединений по алгоритму
   * Возвращает массив пар [fromIndex, toIndex]
   */
  private generateConnections(
    validIndices: number[],
    algorithm: ConnectionAlgorithm,
    maxDistance: number,
    maxPerParticle: number,
    unique: boolean,
    use3D: boolean,
    seed: number,
    randomize: boolean
  ): [number, number][] {
    const rand = this.seededRandom(seed);
    const connections: [number, number][] = [];

    // Для уникальных соединений: отслеживаем источники и цели отдельно
    // Частица может быть ЛИБО источником (имеет исходящую линию), ЛИБО целью (принимает линию)
    const sources = unique ? new Set<number>() : null;
    const targets = unique ? new Set<number>() : null;

    switch (algorithm) {
      case 'chain':
        this.generateChainConnections(validIndices, connections, maxDistance, use3D, unique, sources, targets);
        break;
      case 'delaunay':
        this.generateDelaunayLikeConnections(validIndices, connections, maxDistance, maxPerParticle, use3D, unique, sources, targets);
        break;
      case 'random':
        this.generateRandomConnections(validIndices, connections, maxDistance, maxPerParticle, unique, sources, targets, rand);
        break;
      case 'radial':
        this.generateRadialConnections(validIndices, connections, maxDistance, maxPerParticle, use3D, unique, sources, targets);
        break;
      case 'nearest':
      default:
        this.generateNearestConnections(validIndices, connections, maxDistance, maxPerParticle, use3D, unique, sources, targets, randomize, rand);
        break;
    }

    return connections;
  }

  /**
   * Алгоритм ближайших соседей (nearest)
   */
  private generateNearestConnections(
    validIndices: number[],
    connections: [number, number][],
    maxDistance: number,
    maxPerParticle: number,
    use3D: boolean,
    unique: boolean,
    sources: Set<number> | null,
    targets: Set<number> | null,
    randomize: boolean,
    rand: () => number
  ): void {
    const distSq = maxDistance * maxDistance;
    const cellSize = maxDistance;

    if (use3D) {
      const grid = new Map<string, number[]>();
      for (const idx of validIndices) {
        const p = this.particles[idx];
        const key = `${Math.floor(p.baseX / cellSize)},${Math.floor(p.baseY / cellSize)},${Math.floor(p.baseZ / cellSize)}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key)!.push(idx);
      }

      for (const idx of validIndices) {
        if (unique && sources!.has(idx)) continue;

        const p1 = this.particles[idx];
        const cx = Math.floor(p1.baseX / cellSize);
        const cy = Math.floor(p1.baseY / cellSize);
        const cz = Math.floor(p1.baseZ / cellSize);

        let count = 0;
        for (let dx = -1; dx <= 1 && count < maxPerParticle; dx++) {
          for (let dy = -1; dy <= 1 && count < maxPerParticle; dy++) {
            for (let dz = -1; dz <= 1 && count < maxPerParticle; dz++) {
              const cell = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
              if (!cell) continue;

              for (const neighborIdx of cell) {
                if (neighborIdx <= idx) continue;
                if (count >= maxPerParticle) break;
                if (unique && targets!.has(neighborIdx)) continue;

                const p2 = this.particles[neighborIdx];
                const d = (p1.baseX - p2.baseX) ** 2 + (p1.baseY - p2.baseY) ** 2 + (p1.baseZ - p2.baseZ) ** 2;

                if (d < distSq) {
                  if (randomize && rand() > 0.5) continue;

                  connections.push([idx, neighborIdx]);
                  if (unique) {
                    sources!.add(idx);
                    targets!.add(neighborIdx);
                  }
                  count++;
                }
              }
            }
          }
        }
      }
    } else {
      const grid = new Map<string, number[]>();
      for (const idx of validIndices) {
        const p = this.particles[idx];
        if (!p.screenX) continue;
        const key = `${Math.floor(p.screenX / cellSize)},${Math.floor(p.screenY! / cellSize)}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key)!.push(idx);
      }

      for (const idx of validIndices) {
        if (unique && sources!.has(idx)) continue;

        const p1 = this.particles[idx];
        if (!p1.screenX) continue;
        const cx = Math.floor(p1.screenX / cellSize);
        const cy = Math.floor(p1.screenY! / cellSize);

        let count = 0;
        for (let dx = -1; dx <= 1 && count < maxPerParticle; dx++) {
          for (let dy = -1; dy <= 1 && count < maxPerParticle; dy++) {
            const cell = grid.get(`${cx + dx},${cy + dy}`);
            if (!cell) continue;

            for (const neighborIdx of cell) {
              if (neighborIdx <= idx) continue;
              if (count >= maxPerParticle) break;
              if (unique && targets!.has(neighborIdx)) continue;

              const p2 = this.particles[neighborIdx];
              if (!p2.screenX) continue;

              const d = (p1.screenX - p2.screenX) ** 2 + (p1.screenY! - p2.screenY!) ** 2;

              if (d < distSq) {
                if (randomize && rand() > 0.5) continue;

                connections.push([idx, neighborIdx]);
                if (unique) {
                  sources!.add(idx);
                  targets!.add(neighborIdx);
                }
                count++;
              }
            }
          }
        }
      }
    }
  }

  /**
   * Алгоритм цепочки (chain) - соединяет частицы последовательно
   */
  private generateChainConnections(
    validIndices: number[],
    connections: [number, number][],
    maxDistance: number,
    use3D: boolean,
    unique: boolean,
    sources: Set<number> | null,
    targets: Set<number> | null
  ): void {
    if (validIndices.length < 2) return;

    // Сортируем по позиции для формирования логичной цепи
    const sorted = [...validIndices].sort((a, b) => {
      const pa = this.particles[a];
      const pb = this.particles[b];
      if (use3D) {
        // Сортировка по углу в XZ плоскости + Y
        const angleA = Math.atan2(pa.baseZ, pa.baseX);
        const angleB = Math.atan2(pb.baseZ, pb.baseX);
        return angleA - angleB || pa.baseY - pb.baseY;
      } else {
        return (pa.screenX || 0) - (pb.screenX || 0);
      }
    });

    const distSq = maxDistance * maxDistance;

    for (let i = 0; i < sorted.length - 1; i++) {
      const idx = sorted[i];
      const nextIdx = sorted[i + 1];

      if (unique && (sources!.has(idx) || targets!.has(nextIdx))) continue;

      const p1 = this.particles[idx];
      const p2 = this.particles[nextIdx];

      const d = use3D
        ? (p1.baseX - p2.baseX) ** 2 + (p1.baseY - p2.baseY) ** 2 + (p1.baseZ - p2.baseZ) ** 2
        : (p1.screenX! - p2.screenX!) ** 2 + (p1.screenY! - p2.screenY!) ** 2;

      if (d < distSq * 4) { // Увеличенный порог для цепочки
        connections.push([idx, nextIdx]);
        if (unique) {
          sources!.add(idx);
          targets!.add(nextIdx);
        }
      }
    }
  }

  /**
   * Алгоритм подобный триангуляции Делоне (локально оптимальные треугольники)
   */
  private generateDelaunayLikeConnections(
    validIndices: number[],
    connections: [number, number][],
    maxDistance: number,
    maxPerParticle: number,
    use3D: boolean,
    unique: boolean,
    sources: Set<number> | null,
    targets: Set<number> | null
  ): void {
    const distSq = maxDistance * maxDistance;
    const connectionCount = new Map<number, number>();

    // Для каждой частицы находим 3 ближайших соседа (для формирования треугольников)
    for (const idx of validIndices) {
      if (unique && sources!.has(idx)) continue;
      if ((connectionCount.get(idx) || 0) >= maxPerParticle) continue;

      const p1 = this.particles[idx];
      const neighbors: { idx: number; dist: number }[] = [];

      for (const neighborIdx of validIndices) {
        if (neighborIdx === idx) continue;
        if (unique && targets!.has(neighborIdx)) continue;
        if ((connectionCount.get(neighborIdx) || 0) >= maxPerParticle) continue;

        const p2 = this.particles[neighborIdx];
        const d = use3D
          ? (p1.baseX - p2.baseX) ** 2 + (p1.baseY - p2.baseY) ** 2 + (p1.baseZ - p2.baseZ) ** 2
          : (p1.screenX! - p2.screenX!) ** 2 + (p1.screenY! - p2.screenY!) ** 2;

        if (d < distSq) {
          neighbors.push({ idx: neighborIdx, dist: d });
        }
      }

      // Сортируем по расстоянию и берём до 3 ближайших
      neighbors.sort((a, b) => a.dist - b.dist);
      const toConnect = neighbors.slice(0, Math.min(3, maxPerParticle - (connectionCount.get(idx) || 0)));

      for (const n of toConnect) {
        // Проверяем, что соединение ещё не существует
        const exists = connections.some(([a, b]) =>
          (a === idx && b === n.idx) || (a === n.idx && b === idx)
        );
        if (exists) continue;

        connections.push([idx, n.idx]);
        connectionCount.set(idx, (connectionCount.get(idx) || 0) + 1);
        connectionCount.set(n.idx, (connectionCount.get(n.idx) || 0) + 1);

        if (unique) {
          sources!.add(idx);
          targets!.add(n.idx);
        }
      }
    }
  }

  /**
   * Алгоритм случайных соединений
   */
  private generateRandomConnections(
    validIndices: number[],
    connections: [number, number][],
    maxDistance: number,
    maxPerParticle: number,
    unique: boolean,
    sources: Set<number> | null,
    targets: Set<number> | null,
    rand: () => number
  ): void {
    const distSq = maxDistance * maxDistance;
    const connectionCount = new Map<number, number>();

    // Перемешиваем индексы
    const shuffled = [...validIndices].sort(() => rand() - 0.5);

    for (const idx of shuffled) {
      if (unique && sources!.has(idx)) continue;
      if ((connectionCount.get(idx) || 0) >= maxPerParticle) continue;

      const p1 = this.particles[idx];

      // Собираем потенциальных соседей
      const candidates: number[] = [];
      for (const neighborIdx of shuffled) {
        if (neighborIdx === idx) continue;
        if (unique && targets!.has(neighborIdx)) continue;
        if ((connectionCount.get(neighborIdx) || 0) >= maxPerParticle) continue;

        const p2 = this.particles[neighborIdx];
        const d = (p1.baseX - p2.baseX) ** 2 + (p1.baseY - p2.baseY) ** 2 + (p1.baseZ - p2.baseZ) ** 2;

        if (d < distSq) {
          candidates.push(neighborIdx);
        }
      }

      // Случайно выбираем из кандидатов
      const numToConnect = Math.min(
        Math.ceil(rand() * maxPerParticle),
        maxPerParticle - (connectionCount.get(idx) || 0),
        candidates.length
      );

      for (let i = 0; i < numToConnect; i++) {
        const randomIndex = Math.floor(rand() * candidates.length);
        const neighborIdx = candidates.splice(randomIndex, 1)[0];

        connections.push([idx, neighborIdx]);
        connectionCount.set(idx, (connectionCount.get(idx) || 0) + 1);
        connectionCount.set(neighborIdx, (connectionCount.get(neighborIdx) || 0) + 1);

        if (unique) {
          sources!.add(idx);
          targets!.add(neighborIdx);
        }
      }
    }
  }

  /**
   * Алгоритм радиальных соединений (от центра к периферии)
   */
  private generateRadialConnections(
    validIndices: number[],
    connections: [number, number][],
    maxDistance: number,
    maxPerParticle: number,
    use3D: boolean,
    unique: boolean,
    sources: Set<number> | null,
    targets: Set<number> | null
  ): void {
    const distSq = maxDistance * maxDistance;

    // Сортируем по расстоянию от центра
    const sorted = [...validIndices].sort((a, b) => {
      const pa = this.particles[a];
      const pb = this.particles[b];
      const distA = pa.baseX ** 2 + pa.baseY ** 2 + pa.baseZ ** 2;
      const distB = pb.baseX ** 2 + pb.baseY ** 2 + pb.baseZ ** 2;
      return distA - distB;
    });

    const connectionCount = new Map<number, number>();

    // Соединяем внутренние частицы с внешними
    for (let i = 0; i < sorted.length; i++) {
      const idx = sorted[i];
      if (unique && sources!.has(idx)) continue;
      if ((connectionCount.get(idx) || 0) >= maxPerParticle) continue;

      const p1 = this.particles[idx];
      let count = 0;

      // Ищем соседей среди следующих (более внешних) частиц
      for (let j = i + 1; j < sorted.length && count < maxPerParticle; j++) {
        const neighborIdx = sorted[j];
        if (unique && targets!.has(neighborIdx)) continue;
        if ((connectionCount.get(neighborIdx) || 0) >= maxPerParticle) continue;

        const p2 = this.particles[neighborIdx];
        const d = use3D
          ? (p1.baseX - p2.baseX) ** 2 + (p1.baseY - p2.baseY) ** 2 + (p1.baseZ - p2.baseZ) ** 2
          : (p1.screenX! - p2.screenX!) ** 2 + (p1.screenY! - p2.screenY!) ** 2;

        if (d < distSq) {
          connections.push([idx, neighborIdx]);
          connectionCount.set(idx, (connectionCount.get(idx) || 0) + 1);
          connectionCount.set(neighborIdx, (connectionCount.get(neighborIdx) || 0) + 1);

          if (unique) {
            sources!.add(idx);
            targets!.add(neighborIdx);
          }
          count++;
        }
      }
    }
  }

  /**
   * Отрисовка осей X, Y, Z для отладки
   */
  private drawDebugAxes(config: SphereConfig, cx: number, cy: number, zPerspective: number, time: number): void {
    if (!this.ctx) return;

    const axisLength = config.debugAxisLength;

    // Ручное вращение
    const manualRotX = config.rotationX * Math.PI / 180;
    const manualRotY = config.rotationY * Math.PI / 180;
    const manualRotZ = config.rotationZ * Math.PI / 180;

    const cosRX = Math.cos(manualRotX), sinRX = Math.sin(manualRotX);
    const cosRY = Math.cos(manualRotY), sinRY = Math.sin(manualRotY);
    const cosRZ = Math.cos(manualRotZ), sinRZ = Math.sin(manualRotZ);
    const cosTime = Math.cos(time), sinTime = Math.sin(time);

    // Функция для трансформации точки
    const transformPoint = (x: number, y: number, z: number): { sx: number; sy: number; visible: boolean } => {
      // Rotation X
      let ty = y * cosRX - z * sinRX;
      let tz = y * sinRX + z * cosRX;
      y = ty; z = tz;

      // Rotation Y
      let tx = x * cosRY + z * sinRY;
      tz = -x * sinRY + z * cosRY;
      x = tx;

      // Rotation Z
      tx = x * cosRZ - y * sinRZ;
      ty = x * sinRZ + y * cosRZ;
      x = tx; y = ty;

      // Auto rotation (Y axis)
      tx = x * cosTime - z * sinTime;
      tz = x * sinTime + z * cosTime;
      x = tx; z = tz;

      const scale = zPerspective / (zPerspective + z);
      return {
        sx: cx + x * scale * config.scaleX,
        sy: cy + y * scale * config.scaleY,
        visible: z > -zPerspective + 50
      };
    };

    const origin = transformPoint(0, 0, 0);
    const xEnd = transformPoint(axisLength, 0, 0);
    const yEnd = transformPoint(0, axisLength, 0);
    const zEnd = transformPoint(0, 0, axisLength);

    this.ctx.lineWidth = 2 * this.dpr;

    // X axis - Red
    this.ctx.strokeStyle = 'rgba(255, 80, 80, 0.8)';
    this.ctx.beginPath();
    this.ctx.moveTo(origin.sx, origin.sy);
    this.ctx.lineTo(xEnd.sx, xEnd.sy);
    this.ctx.stroke();

    // Y axis - Green
    this.ctx.strokeStyle = 'rgba(80, 255, 80, 0.8)';
    this.ctx.beginPath();
    this.ctx.moveTo(origin.sx, origin.sy);
    this.ctx.lineTo(yEnd.sx, yEnd.sy);
    this.ctx.stroke();

    // Z axis - Blue
    this.ctx.strokeStyle = 'rgba(80, 80, 255, 0.8)';
    this.ctx.beginPath();
    this.ctx.moveTo(origin.sx, origin.sy);
    this.ctx.lineTo(zEnd.sx, zEnd.sy);
    this.ctx.stroke();

    // Labels
    this.ctx.font = `${14 * this.dpr}px sans-serif`;
    this.ctx.fillStyle = 'rgba(255, 80, 80, 0.9)';
    this.ctx.fillText('X', xEnd.sx + 5, xEnd.sy);
    this.ctx.fillStyle = 'rgba(80, 255, 80, 0.9)';
    this.ctx.fillText('Y', yEnd.sx + 5, yEnd.sy);
    this.ctx.fillStyle = 'rgba(80, 80, 255, 0.9)';
    this.ctx.fillText('Z', zEnd.sx + 5, zEnd.sy);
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

  setLineColor(r: number, g: number, b: number): void {
    this.updateConfig({ lineColorR: r, lineColorG: g, lineColorB: b });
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
    this.connectionCacheDirty = true;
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

  setShapeDepth(depth: number): void {
    this.updateConfig({ shapeDepth: depth });
    this.initParticles();
  }

  setParticleSize(min: number, max: number, uniform: boolean): void {
    this.updateConfig({
      particleSizeMin: min,
      particleSizeMax: max,
      uniformParticleSize: uniform
    });
    this.initParticles();
  }

  invalidateConnectionCache(): void {
    this.connectionCacheDirty = true;
  }

  /**
   * Перегенерация соединений с новым seed
   */
  regenerateConnections(): void {
    // Генерируем новый seed для новых соединений
    const newSeed = Math.floor(Math.random() * 1000000);
    this.updateConfig({ connectionSeed: newSeed });
    this.connectionCacheDirty = true;
  }

  reset(): void {
    this.configSignal.set({ ...DEFAULT_SPHERE_CONFIG });
    this.initParticles();
  }

  getConfig(): SphereConfig {
    return this.configSignal();
  }

  // ========== Экспорт/Импорт настроек ==========

  exportSettings(): string {
    return JSON.stringify(this.configSignal(), null, 2);
  }

  importSettings(json: string): boolean {
    try {
      const settings = JSON.parse(json) as Partial<SphereConfig>;
      // Валидация основных полей
      if (typeof settings.particleCount !== 'number') {
        return false;
      }
      this.configSignal.set({ ...DEFAULT_SPHERE_CONFIG, ...settings });
      this.initParticles();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Генерация полностью standalone HTML для экспорта
   * Включает все настройки, все формы, все алгоритмы соединений
   * Изолированный CSS и JS, не влияет на остальную страницу
   * JS обфусцирован для защиты кода
   */
  exportToHTML(): string {
    const config = this.configSignal();
    // Уникальный ID для изоляции
    const uid = 'ns' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

    // Обфусцированный JS код
    const obfuscatedJS = this.generateObfuscatedJS(uid, config);

    return `<!-- Particle Sphere Widget -->
<div id="${uid}" class="${uid}-c">
<canvas class="${uid}-v"></canvas>
${config.backgroundEnabled ? `<div class="${uid}-g"></div>` : ''}
</div>
<style>
#${uid}.${uid}-c{position:relative;width:100%;height:100%;min-height:400px;overflow:hidden;${config.backgroundEnabled ? 'background:radial-gradient(circle at center,#0f172a 0%,#000 100%)' : 'background:transparent'}}
#${uid} .${uid}-v{display:block;width:100%;height:100%;touch-action:pan-y pinch-zoom}
#${uid} .${uid}-g{position:absolute;top:0;left:0;right:0;bottom:0;pointer-events:none;background:radial-gradient(circle at center,transparent 0%,rgba(0,0,0,.7) 100%)}
</style>
<script>${obfuscatedJS}</script>`;
  }

  /**
   * Генерация обфусцированного JS кода
   */
  private generateObfuscatedJS(uid: string, config: SphereConfig): string {
    // Кодируем конфиг в base64
    const configB64 = btoa(unescape(encodeURIComponent(JSON.stringify(config))));

    // Короткие имена переменных для обфускации
    const v = {
      uid: '_0x' + Math.random().toString(16).slice(2, 6),
      cfg: '_0x' + Math.random().toString(16).slice(2, 6),
      M: '_0x' + Math.random().toString(16).slice(2, 6),
      P: '_0x' + Math.random().toString(16).slice(2, 6),
    };

    return `(function(){var ${v.uid}='${uid}',${v.cfg}=JSON.parse(decodeURIComponent(escape(atob('${configB64}')))),${v.M}=Math,${v.P}=${v.M}.PI;function _r(s){var t=s;return function(){t=(t*1103515245+12345)&0x7fffffff;return t/0x7fffffff}}function _p(i,n,r,s,q,d){var G=(1+${v.M}.sqrt(5))/2,o=d>0?(${v.M}.random()-.5)*d:0,x,y,z,u,v,t,f,h,g,c,l,m;switch(s){case'torus':u=(2*${v.P}*i)/n;v=2*${v.P}*(i*G);t=r*q+o;x=(r+t*${v.M}.cos(v))*${v.M}.cos(u);y=(r+t*${v.M}.cos(v))*${v.M}.sin(u);z=t*${v.M}.sin(v);break;case'cube':f=${v.M}.floor((i*6)/n);t=(i%${v.M}.floor(n/6))/${v.M}.floor(n/6);g=${v.M}.ceil(${v.M}.sqrt(n/6));h=${v.M}.floor(t*g);c=(t*g-h)*g;l=((c/g)*2-1)*r;m=((h/g)*2-1)*r;switch(f%6){case 0:x=r+o;y=l;z=m;break;case 1:x=-r-o;y=l;z=m;break;case 2:x=l;y=r+o;z=m;break;case 3:x=l;y=-r-o;z=m;break;case 4:x=l;y=m;z=r+o;break;default:x=l;y=m;z=-r-o}break;case'cylinder':u=(2*${v.P}*i)/n*8;h=(i/n)*2-1;t=r+o;x=t*${v.M}.cos(u);y=h*r;z=t*${v.M}.sin(u);break;case'cone':u=(2*${v.P}*i)/n*8;h=i/n;t=r*(1-h)+o;x=t*${v.M}.cos(u);y=(h-.5)*r*2;z=t*${v.M}.sin(u);break;case'spiral':t=(i/n)*6*${v.P};h=(i/n)*2-1;c=${v.M}.cos(t*.5);g=r*(.3+.7*c*c)+o;x=g*${v.M}.cos(t);y=h*r;z=g*${v.M}.sin(t);break;default:u=${v.M}.acos(1-2*(i+.5)/n);v=${v.P}*(1+${v.M}.sqrt(5))*i;t=r+o;x=t*${v.M}.sin(u)*${v.M}.cos(v);y=t*${v.M}.sin(u)*${v.M}.sin(v);z=t*${v.M}.cos(u)}return{x:x,y:y,z:z}}function _f(e,a,f,s,t,d){var x=0,y=0,z=0,g,w;switch(e){case'attract':x=-${v.M}.cos(a)*f*s;y=-${v.M}.sin(a)*f*s;z=f*s*.5;break;case'swirl':x=-${v.M}.sin(a)*f*s;y=${v.M}.cos(a)*f*s;break;case'explode':x=${v.M}.cos(a)*f*s*2;y=${v.M}.sin(a)*f*s*2;z=(${v.M}.random()-.5)*f*s*2;break;case'gravity':g=f*f*s;x=-${v.M}.cos(a)*g;y=-${v.M}.sin(a)*g;z=f*s*.3;break;case'wave':w=t*5+d*.02;x=${v.M}.cos(a)*f*s*${v.M}.sin(w);y=${v.M}.sin(a)*f*s*${v.M}.cos(w);z=f*s*${v.M}.sin(w*2)*.5;break;case'scatter':x=(${v.M}.random()-.5)*f*s*2;y=(${v.M}.random()-.5)*f*s*2;z=(${v.M}.random()-.5)*f*s;break;case'orbit':g=f*s*.5;x=-${v.M}.sin(a+t*3)*g;y=${v.M}.cos(a+t*3)*g;z=${v.M}.sin(t*2)*f*s*.2;break;default:x=${v.M}.cos(a)*f*s;y=${v.M}.sin(a)*f*s;z=-f*s*.5}return{x:x,y:y,z:z}}function _m(){var e=document.getElementById(${v.uid});if(!e)return;var C=e.querySelector('.'+${v.uid}+'-v'),X=C.getContext('2d',{alpha:true}),D=${v.M}.min(window.devicePixelRatio||1,2),A=[],B={x:0,y:0,a:0},K=${v.cfg},H=[],J=1;function _z(){var w=e.clientWidth||400,h=e.clientHeight||400;C.width=w*D;C.height=h*D;C.style.width=w+'px';C.style.height=h+'px'}function _i(){A=[];var n=K.particleCount,r=K.baseRadius;for(var i=0;i<n;i++){var p=_p(i,n,r,K.shapeType,K.torusRatio,K.shapeDepth),z=K.uniformParticleSize?K.particleSizeMin:K.particleSizeMin+${v.M}.random()*(K.particleSizeMax-K.particleSizeMin);A.push({bX:p.x,bY:p.y,bZ:p.z,x:p.x,y:p.y,z:p.z,vx:0,vy:0,vz:0,s:z,a:.7+${v.M}.random()*.3,sX:0,sY:0,sS:1,fR:0})}J=1}function _g(){var V=[],Z=-K.zPerspective+50;for(var i=0;i<A.length;i++){if(A[i].z>Z){if(!K.connectionFrontOnly||(A[i].fR||0)>=K.connectionFrontThreshold){V.push(i)}}}var L=[],R=_r(K.connectionSeed),mD=K.connectionDistance,mP=K.connectionMaxPerParticle,dS=mD*mD,sO=K.connectionUnique?{}:null,tA=K.connectionUnique?{}:null,al=K.connectionAlgorithm||'nearest';if(al==='chain'){var sT=V.slice().sort(function(a,b){var pa=A[a],pb=A[b];return ${v.M}.atan2(pa.bZ,pa.bX)-${v.M}.atan2(pb.bZ,pb.bX)||pa.bY-pb.bY});for(var i=0;i<sT.length-1;i++){var ix=sT[i],nx=sT[i+1];if(K.connectionUnique&&(sO[ix]||tA[nx]))continue;var p1=A[ix],p2=A[nx],d=${v.M}.pow(p1.bX-p2.bX,2)+${v.M}.pow(p1.bY-p2.bY,2)+${v.M}.pow(p1.bZ-p2.bZ,2);if(d<dS*4){L.push([ix,nx]);if(K.connectionUnique){sO[ix]=1;tA[nx]=1}}}}else if(al==='radial'){var sT=V.slice().sort(function(a,b){var pa=A[a],pb=A[b];return(pa.bX*pa.bX+pa.bY*pa.bY+pa.bZ*pa.bZ)-(pb.bX*pb.bX+pb.bY*pb.bY+pb.bZ*pb.bZ)});var cT={};for(var i=0;i<sT.length;i++){var ix=sT[i];if(K.connectionUnique&&sO[ix])continue;if((cT[ix]||0)>=mP)continue;var p1=A[ix],ct=0;for(var j=i+1;j<sT.length&&ct<mP;j++){var nI=sT[j];if(K.connectionUnique&&tA[nI])continue;if((cT[nI]||0)>=mP)continue;var p2=A[nI],d=${v.M}.pow(p1.bX-p2.bX,2)+${v.M}.pow(p1.bY-p2.bY,2)+${v.M}.pow(p1.bZ-p2.bZ,2);if(d<dS){L.push([ix,nI]);cT[ix]=(cT[ix]||0)+1;cT[nI]=(cT[nI]||0)+1;if(K.connectionUnique){sO[ix]=1;tA[nI]=1}ct++}}}}else if(al==='random'){var sH=V.slice().sort(function(){return R()-.5});var cT={};for(var i=0;i<sH.length;i++){var ix=sH[i];if(K.connectionUnique&&sO[ix])continue;if((cT[ix]||0)>=mP)continue;var p1=A[ix],cA=[];for(var j=0;j<sH.length;j++){var nI=sH[j];if(nI===ix)continue;if(K.connectionUnique&&tA[nI])continue;if((cT[nI]||0)>=mP)continue;var p2=A[nI],d=${v.M}.pow(p1.bX-p2.bX,2)+${v.M}.pow(p1.bY-p2.bY,2)+${v.M}.pow(p1.bZ-p2.bZ,2);if(d<dS)cA.push(nI)}var nm=${v.M}.min(${v.M}.ceil(R()*mP),mP-(cT[ix]||0),cA.length);for(var k=0;k<nm;k++){var ri=${v.M}.floor(R()*cA.length),nI=cA.splice(ri,1)[0];L.push([ix,nI]);cT[ix]=(cT[ix]||0)+1;cT[nI]=(cT[nI]||0)+1;if(K.connectionUnique){sO[ix]=1;tA[nI]=1}}}}else if(al==='delaunay'){var cT={};for(var i=0;i<V.length;i++){var ix=V[i];if(K.connectionUnique&&sO[ix])continue;if((cT[ix]||0)>=mP)continue;var p1=A[ix],nB=[];for(var j=0;j<V.length;j++){var nI=V[j];if(nI===ix)continue;if(K.connectionUnique&&tA[nI])continue;if((cT[nI]||0)>=mP)continue;var p2=A[nI],d=${v.M}.pow(p1.bX-p2.bX,2)+${v.M}.pow(p1.bY-p2.bY,2)+${v.M}.pow(p1.bZ-p2.bZ,2);if(d<dS)nB.push({i:nI,d:d})}nB.sort(function(a,b){return a.d-b.d});var tC=nB.slice(0,${v.M}.min(3,mP-(cT[ix]||0)));for(var k=0;k<tC.length;k++){var nI=tC[k].i,ex=L.some(function(c){return(c[0]===ix&&c[1]===nI)||(c[0]===nI&&c[1]===ix)});if(!ex){L.push([ix,nI]);cT[ix]=(cT[ix]||0)+1;cT[nI]=(cT[nI]||0)+1;if(K.connectionUnique){sO[ix]=1;tA[nI]=1}}}}}else{var cS=mD,gR={};for(var i=0;i<V.length;i++){var ix=V[i],p=A[ix],ky=${v.M}.floor(p.bX/cS)+','+${v.M}.floor(p.bY/cS)+','+${v.M}.floor(p.bZ/cS);if(!gR[ky])gR[ky]=[];gR[ky].push(ix)}for(var i=0;i<V.length;i++){var ix=V[i];if(K.connectionUnique&&sO[ix])continue;var p1=A[ix],cx=${v.M}.floor(p1.bX/cS),cy=${v.M}.floor(p1.bY/cS),cz=${v.M}.floor(p1.bZ/cS),ct=0;for(var dx=-1;dx<=1&&ct<mP;dx++){for(var dy=-1;dy<=1&&ct<mP;dy++){for(var dz=-1;dz<=1&&ct<mP;dz++){var cl=gR[(cx+dx)+','+(cy+dy)+','+(cz+dz)];if(!cl)continue;for(var j=0;j<cl.length&&ct<mP;j++){var nI=cl[j];if(nI<=ix)continue;if(K.connectionUnique&&tA[nI])continue;var p2=A[nI],d=${v.M}.pow(p1.bX-p2.bX,2)+${v.M}.pow(p1.bY-p2.bY,2)+${v.M}.pow(p1.bZ-p2.bZ,2);if(d<dS){if(K.connectionRandomize&&R()>.5)continue;L.push([ix,nI]);if(K.connectionUnique){sO[ix]=1;tA[nI]=1}ct++}}}}}}}return L}function _d(){if(!K.connectParticles)return;if(K.connectionStable&&!J&&H.length>0){X.strokeStyle='rgba('+K.lineColorR+','+K.lineColorG+','+K.lineColorB+','+K.connectionOpacity+')';X.lineWidth=K.connectionWidth*D;X.beginPath();for(var i=0;i<H.length;i++){var c=H[i],p1=A[c[0]],p2=A[c[1]];if(!p1.sX||!p2.sX)continue;if(K.connectionFrontOnly){if((p1.fR||0)<K.connectionFrontThreshold)continue;if((p2.fR||0)<K.connectionFrontThreshold)continue}X.moveTo(p1.sX,p1.sY);X.lineTo(p2.sX,p2.sY)}X.stroke();return}var L=_g();if(K.connectionStable){H=L;J=0}X.strokeStyle='rgba('+K.lineColorR+','+K.lineColorG+','+K.lineColorB+','+K.connectionOpacity+')';X.lineWidth=K.connectionWidth*D;X.beginPath();for(var i=0;i<L.length;i++){var p1=A[L[i][0]],p2=A[L[i][1]];if(p1.sX&&p2.sX){X.moveTo(p1.sX,p1.sY);X.lineTo(p2.sX,p2.sY)}}X.stroke()}function _a(){var w=C.width,h=C.height,cx=w/2+(K.offsetX/100)*w,cy=h/2+(K.offsetY/100)*h;X.globalCompositeOperation='source-over';if(K.backgroundEnabled){X.fillStyle='#000';X.fillRect(0,0,w,h)}else{X.clearRect(0,0,w,h)}X.globalCompositeOperation='lighter';var t=performance.now()*.001*K.rotationSpeed,rX=K.rotationX*${v.P}/180,rY=K.rotationY*${v.P}/180,rZ=K.rotationZ*${v.P}/180,cRX=${v.M}.cos(rX),sRX=${v.M}.sin(rX),cRY=${v.M}.cos(rY),sRY=${v.M}.sin(rY),cRZ=${v.M}.cos(rZ),sRZ=${v.M}.sin(rZ),cT=${v.M}.cos(t),sT=${v.M}.sin(t),msx=w/C.offsetWidth,msy=h/C.offsetHeight,mAX=B.x*msx,mAY=B.y*msy;for(var i=0;i<A.length;i++){var p=A[i],x=p.bX,y=p.bY,z=p.bZ,ny=y*cRX-z*sRX,nz=y*sRX+z*cRX;y=ny;z=nz;var nx=x*cRY+z*sRY;nz=-x*sRY+z*cRY;x=nx;z=nz;nx=x*cRZ-y*sRZ;ny=x*sRZ+y*cRZ;x=nx;y=ny;nx=x*cT-z*sT;nz=x*sT+z*cT;x=nx;z=nz;p.vx+=(x-p.x)*K.springStrength;p.vy+=(y-p.y)*K.springStrength;p.vz+=(z-p.z)*K.springStrength;var sc=K.zPerspective/(K.zPerspective+p.z),sx=cx+p.x*sc*K.scaleX,sy=cy+p.y*sc*K.scaleY;p.sX=sx;p.sY=sy;p.sS=sc;if(B.a){var dx=sx-mAX,dy=sy-mAY,di=${v.M}.sqrt(dx*dx+dy*dy);if(di<K.interactionRadius){var fo=(K.interactionRadius-di)/K.interactionRadius,an=${v.M}.atan2(dy,dx),f=_f(K.hoverType,an,fo,K.warpStrength,t,di);p.vx+=f.x;p.vy+=f.y;p.vz+=f.z}}p.x+=p.vx;p.y+=p.vy;p.z+=p.vz;p.vx*=K.friction;p.vy*=K.friction;p.vz*=K.friction;p.fR=K.baseRadius>0?-p.z/K.baseRadius:0;p.fR=${v.M}.max(-1,${v.M}.min(1,p.fR))}_d();X.fillStyle='rgb('+K.colorR+','+K.colorG+','+K.colorB+')';for(var i=0;i<A.length;i++){var p=A[i];if(p.z>-K.zPerspective+10&&p.sS>0){var ba=${v.M}.min(1,${v.M}.max(.2,p.sS*p.a)),al=${v.M}.min(1,ba*K.glowIntensity),ps=p.s*p.sS*K.glowSize;if(ps>.3){X.globalAlpha=al;X.beginPath();X.arc(p.sX,p.sY,ps,0,${v.P}*2);X.fill()}}}X.globalAlpha=1;requestAnimationFrame(_a)}function _e(v){var r=C.getBoundingClientRect(),x=v.touches?v.touches[0].clientX:v.clientX,y=v.touches?v.touches[0].clientY:v.clientY;B.x=x-r.left;B.y=y-r.top;B.a=1}function _l(){B.a=0}_z();_i();C.addEventListener('mousemove',_e,{passive:1});C.addEventListener('touchmove',_e,{passive:1});C.addEventListener('mouseleave',_l,{passive:1});C.addEventListener('touchend',_l,{passive:1});if(typeof ResizeObserver!=='undefined'){new ResizeObserver(_z).observe(e)}else{window.addEventListener('resize',_z,{passive:1})}_a()}if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',_m)}else{_m()}})();`;
  }
}
