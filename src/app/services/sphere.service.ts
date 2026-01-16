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
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = Math.min(window.devicePixelRatio || 1, 2); // Ограничиваем DPR для производительности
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
            this.ctx = this.canvas.getContext('2d', { alpha: false });
            this.particles = [];
            this.mouse = { x: 0, y: 0, isActive: false };
            this.config = config;
            this.dpr = Math.min(window.devicePixelRatio || 1, 2);
            this.init();
        }

        init() {
            this.resize();
            this.initParticles();
            this.bindEvents();
            this.animate();
        }

        initParticles() {
            const { particleCount, baseRadius, shapeType, torusRatio, shapeDepth,
                    particleSizeMin, particleSizeMax, uniformParticleSize } = this.config;
            const PHI = (1 + Math.sqrt(5)) / 2;

            for (let i = 0; i < particleCount; i++) {
                const depthOffset = shapeDepth > 0 ? (Math.random() - 0.5) * shapeDepth : 0;
                let x, y, z;

                if (shapeType === 'sphere') {
                    const phi = Math.acos(1 - 2 * (i + 0.5) / particleCount);
                    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
                    const rad = baseRadius + depthOffset;
                    x = rad * Math.sin(phi) * Math.cos(theta);
                    y = rad * Math.sin(phi) * Math.sin(theta);
                    z = rad * Math.cos(phi);
                } else if (shapeType === 'torus') {
                    const u = (2 * Math.PI * i) / particleCount;
                    const v = 2 * Math.PI * (i * PHI);
                    const r2 = baseRadius * torusRatio + depthOffset;
                    x = (baseRadius + r2 * Math.cos(v)) * Math.cos(u);
                    y = (baseRadius + r2 * Math.cos(v)) * Math.sin(u);
                    z = r2 * Math.sin(v);
                } else {
                    const phi = Math.acos(1 - 2 * (i + 0.5) / particleCount);
                    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
                    x = baseRadius * Math.sin(phi) * Math.cos(theta);
                    y = baseRadius * Math.sin(phi) * Math.sin(theta);
                    z = baseRadius * Math.cos(phi);
                }

                const size = uniformParticleSize ? particleSizeMin :
                    particleSizeMin + Math.random() * (particleSizeMax - particleSizeMin);

                this.particles.push({
                    baseX: x, baseY: y, baseZ: z,
                    x, y, z, vx: 0, vy: 0, vz: 0,
                    size, alpha: 0.7 + Math.random() * 0.3
                });
            }
        }

        resize() {
            const container = this.canvas.parentElement;
            const w = container.clientWidth || window.innerWidth;
            const h = container.clientHeight || window.innerHeight;
            this.canvas.width = w * this.dpr;
            this.canvas.height = h * this.dpr;
            this.canvas.style.width = w + 'px';
            this.canvas.style.height = h + 'px';
        }

        bindEvents() {
            if (typeof ResizeObserver !== 'undefined') {
                new ResizeObserver(() => this.resize()).observe(this.canvas.parentElement);
            }
            const onMove = (e) => {
                const rect = this.canvas.getBoundingClientRect();
                const x = e.touches ? e.touches[0].clientX : e.clientX;
                const y = e.touches ? e.touches[0].clientY : e.clientY;
                this.mouse = { x: x - rect.left, y: y - rect.top, isActive: true };
            };
            this.canvas.addEventListener('mousemove', onMove, { passive: true });
            this.canvas.addEventListener('touchmove', onMove, { passive: true });
            this.canvas.addEventListener('mouseleave', () => this.mouse.isActive = false);
            this.canvas.addEventListener('touchend', () => this.mouse.isActive = false);
        }

        animate() {
            const { width, height } = this.canvas;
            const cfg = this.config;
            const cx = width / 2 + (cfg.offsetX / 100) * width;
            const cy = height / 2 + (cfg.offsetY / 100) * height;

            if (cfg.backgroundEnabled) {
                this.ctx.fillStyle = '#000';
                this.ctx.fillRect(0, 0, width, height);
            } else {
                this.ctx.clearRect(0, 0, width, height);
            }
            this.ctx.globalCompositeOperation = 'lighter';

            const time = performance.now() * 0.001 * cfg.rotationSpeed;
            const cosTime = Math.cos(time), sinTime = Math.sin(time);

            const mouseScaleX = width / this.canvas.offsetWidth;
            const mouseScaleY = height / this.canvas.offsetHeight;

            for (const p of this.particles) {
                let tx = p.baseX * cosTime - p.baseZ * sinTime;
                let tz = p.baseX * sinTime + p.baseZ * cosTime;

                p.vx += (tx - p.x) * cfg.springStrength;
                p.vy += (p.baseY - p.y) * cfg.springStrength;
                p.vz += (tz - p.z) * cfg.springStrength;

                const scale = cfg.zPerspective / (cfg.zPerspective + p.z);
                const sx = cx + p.x * scale * cfg.scaleX;
                const sy = cy + p.y * scale * cfg.scaleY;

                if (this.mouse.isActive) {
                    const dx = sx - this.mouse.x * mouseScaleX;
                    const dy = sy - this.mouse.y * mouseScaleY;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    if (dist < cfg.interactionRadius) {
                        const force = (cfg.interactionRadius - dist) / cfg.interactionRadius;
                        const angle = Math.atan2(dy, dx);
                        p.vx += Math.cos(angle) * force * cfg.warpStrength;
                        p.vy += Math.sin(angle) * force * cfg.warpStrength;
                    }
                }

                p.x += p.vx; p.y += p.vy; p.z += p.vz;
                p.vx *= cfg.friction; p.vy *= cfg.friction; p.vz *= cfg.friction;

                const fs = cfg.zPerspective / (cfg.zPerspective + p.z);
                if (p.z > -cfg.zPerspective + 10 && fs > 0) {
                    const ba = Math.min(1, Math.max(0.2, fs * p.alpha));
                    const alpha = Math.min(1, ba * cfg.glowIntensity);
                    const ps = p.size * fs * cfg.glowSize;
                    const dx = cx + p.x * fs * cfg.scaleX;
                    const dy = cy + p.y * fs * cfg.scaleY;
                    this.ctx.globalAlpha = alpha;
                    this.ctx.fillStyle = 'rgb(' + cfg.colorR + ',' + cfg.colorG + ',' + cfg.colorB + ')';
                    this.ctx.beginPath();
                    this.ctx.arc(dx, dy, ps, 0, Math.PI * 2);
                    this.ctx.fill();
                }
            }
            this.ctx.globalAlpha = 1;
            requestAnimationFrame(() => this.animate());
        }
    }
    new NebulaSphere('${canvasId}');
})();
</script>`;
  }
}
