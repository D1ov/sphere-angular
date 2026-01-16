/**
 * Типы взаимодействия с частицами
 */
export type InteractionType =
  | 'repel'
  | 'attract'
  | 'swirl'
  | 'explode'
  | 'gravity'
  | 'wave'
  | 'scatter'
  | 'orbit';

/**
 * Алгоритмы построения соединений между частицами
 */
export type ConnectionAlgorithm =
  | 'nearest'      // Ближайшие соседи (по расстоянию)
  | 'chain'        // Цепочка (последовательное соединение)
  | 'delaunay'     // Подобие триангуляции Делоне (локальная оптимизация)
  | 'random'       // Случайные соединения
  | 'radial';      // Радиальные (от центра к краям)

/**
 * Интерфейс частицы
 */
export interface Particle {
  baseX: number;
  baseY: number;
  baseZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  alpha: number;
  // Для оптимизации - кэшированные значения проекции
  screenX?: number;
  screenY?: number;
  screenScale?: number;
  // Видимость частицы (dot product нормали и направления камеры)
  // > 0 = передняя часть (facing camera), < 0 = задняя часть
  facingRatio?: number;
}

/**
 * Конфигурация сферы
 */
export interface SphereConfig {
  // Частицы
  particleCount: number;
  baseRadius: number;

  // Размер частиц
  particleSizeMin: number;
  particleSizeMax: number;
  uniformParticleSize: boolean;

  // Глубина/толщина формы
  shapeDepth: number;

  // Взаимодействие
  interactionRadius: number;
  warpStrength: number;
  hoverType: InteractionType;

  // Вращение (автоматическое)
  rotationSpeed: number;

  // Ручное вращение по осям
  rotationX: number;
  rotationY: number;
  rotationZ: number;

  // Цвет RGB
  colorR: number;
  colorG: number;
  colorB: number;

  // Свечение
  glowIntensity: number;
  glowSize: number;

  // Трансформации
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;

  // Физика
  springStrength: number;
  friction: number;
  zPerspective: number;

  // Фон
  backgroundEnabled: boolean;

  // Форма частиц
  shapeType: ShapeType;
  shapeFormula: string;
  torusRatio: number;

  // Соединение частиц линиями
  connectParticles: boolean;
  connectionDistance: number;
  connectionMaxPerParticle: number; // Макс. соединений из одной частицы
  connectionOpacity: number;
  connectionWidth: number; // Толщина линий
  connectionStable: boolean; // Стабильные соединения (без мерцания)
  connectionFrontOnly: boolean; // Только передние частицы (по Z)
  connectionFrontThreshold: number; // Порог Z для определения "передней" части (-1 до 1)
  connectionRandomize: boolean; // Мерцание (случайные соединения)
  connectionUse3D: boolean; // Использовать 3D координаты для расчёта соединений
  connectionUnique: boolean; // Уникальные соединения (частица может быть источником ИЛИ целью, но не обоими)
  connectionAlgorithm: ConnectionAlgorithm; // Алгоритм построения соединений
  connectionSeed: number; // Seed для генерации случайных соединений (для перегенерации)

  // Цвет линий
  lineColorR: number;
  lineColorG: number;
  lineColorB: number;

  // Debug
  debugShowAxes: boolean; // Показывать оси X, Y, Z
  debugAxisLength: number; // Длина осей
}

/**
 * Конфигурация слайдера для UI
 */
export interface SliderConfig {
  min: number;
  max: number;
  default: number;
  step?: number;
  allowCustomRange?: boolean;
}

/**
 * Типы форм для генерации частиц
 */
export type ShapeType = 'sphere' | 'torus' | 'cube' | 'cylinder' | 'cone' | 'spiral' | 'custom';

/**
 * Предустановленные формулы для форм
 */
export interface ShapePreset {
  type: ShapeType;
  label: string;
  formula: string;
  description: string;
}

/**
 * Конфигурация формы
 */
export interface ShapeConfig {
  type: ShapeType;
  formula: string;
  params: { [key: string]: number };
}

/**
 * Полная конфигурация UI контролов
 */
export interface ControlsConfig {
  color: {
    min: number;
    max: number;
    defaultR: number;
    defaultG: number;
    defaultB: number;
  };
  brightness: SliderConfig;
  glowSize: SliderConfig;
  particleCount: SliderConfig;
  radius: SliderConfig;
  rotationSpeed: SliderConfig;
  warpStrength: SliderConfig;
  interactionRadius: SliderConfig;
  scaleX: SliderConfig;
  scaleY: SliderConfig;
  offsetX: SliderConfig;
  offsetY: SliderConfig;
  particleSizeMin: SliderConfig;
  particleSizeMax: SliderConfig;
  shapeDepth: SliderConfig;
  rotationX: SliderConfig;
  rotationY: SliderConfig;
  rotationZ: SliderConfig;
  connectionDistance: SliderConfig;
  connectionMaxPerParticle: SliderConfig;
  connectionOpacity: SliderConfig;
  connectionWidth: SliderConfig;
  connectionFrontThreshold: SliderConfig;
  debugAxisLength: SliderConfig;
}

/**
 * Предустановленные формы с формулами
 */
export const SHAPE_PRESETS: ShapePreset[] = [
  {
    type: 'sphere',
    label: 'Сфера',
    formula: 'phi = acos(1 - 2 * (i + 0.5) / n); theta = PI * (1 + sqrt(5)) * i; x = r * sin(phi) * cos(theta); y = r * sin(phi) * sin(theta); z = r * cos(phi)',
    description: 'Равномерное распределение по сфере (алгоритм Фибоначчи)'
  },
  {
    type: 'torus',
    label: 'Тор (бублик)',
    formula: 'u = 2 * PI * i / n; v = 2 * PI * (i * PHI); R = r; r2 = r * ratio; x = (R + r2 * cos(v)) * cos(u); y = (R + r2 * cos(v)) * sin(u); z = r2 * sin(v)',
    description: 'Тороидальная форма (бублик)'
  },
  {
    type: 'cube',
    label: 'Куб',
    formula: 'face = floor(i * 6 / n); распределение по 6 граням с глубиной',
    description: 'Частицы на поверхности куба'
  },
  {
    type: 'cylinder',
    label: 'Цилиндр',
    formula: 'theta = 2 * PI * i / n * 10; h = (i / n) * 2 - 1; x = r * cos(theta); y = h * r; z = r * sin(theta)',
    description: 'Цилиндрическая форма'
  },
  {
    type: 'cone',
    label: 'Конус',
    formula: 'theta = 2 * PI * i / n * 10; h = i / n; rad = r * (1 - h); x = rad * cos(theta); y = (h - 0.5) * r * 2; z = rad * sin(theta)',
    description: 'Конусная форма'
  },
  {
    type: 'spiral',
    label: 'Спираль',
    formula: 't = i / n * 6 * PI; h = (i / n) * 2 - 1; rad = r * (0.3 + 0.7 * cos(t * 0.5)^2); x = rad * cos(t); y = h * r; z = rad * sin(t)',
    description: 'Спиральная форма (ДНК-подобная)'
  },
  {
    type: 'custom',
    label: 'Своя формула',
    formula: '',
    description: 'Введите свою формулу'
  }
];

/**
 * Дефолтная конфигурация сферы
 */
export const DEFAULT_SPHERE_CONFIG: SphereConfig = {
  particleCount: 1500,
  baseRadius: 300,
  particleSizeMin: 1.0,
  particleSizeMax: 1.0,
  uniformParticleSize: true,
  shapeDepth: 0,
  interactionRadius: 120,
  warpStrength: 14,
  hoverType: 'repel',
  rotationSpeed: 0.2,
  rotationX: 0,
  rotationY: 0,
  rotationZ: 0,
  colorR: 220,
  colorG: 220,
  colorB: 220,
  glowIntensity: 1.0,
  glowSize: 1.0,
  scaleX: 1.0,
  scaleY: 1.0,
  offsetX: 0,
  offsetY: 0,
  springStrength: 0.08,
  friction: 0.92,
  zPerspective: 600,
  backgroundEnabled: true,
  shapeType: 'sphere',
  shapeFormula: SHAPE_PRESETS[0].formula,
  torusRatio: 0.4,
  connectParticles: false,
  connectionDistance: 50,
  connectionMaxPerParticle: 3,
  connectionOpacity: 0.3,
  connectionWidth: 1,
  connectionStable: true,
  connectionFrontOnly: false,
  connectionFrontThreshold: 0,
  connectionRandomize: false,
  connectionUse3D: true,
  connectionUnique: false,
  connectionAlgorithm: 'nearest',
  connectionSeed: 1,
  lineColorR: 220,
  lineColorG: 220,
  lineColorB: 220,
  debugShowAxes: false,
  debugAxisLength: 200
};

/**
 * Дефолтная конфигурация UI контролов
 */
export const DEFAULT_CONTROLS_CONFIG: ControlsConfig = {
  color: { min: 0, max: 255, defaultR: 220, defaultG: 220, defaultB: 220 },
  brightness: { min: 0.1, max: 3.0, default: 1.0, step: 0.1 },
  glowSize: { min: 0.5, max: 3.0, default: 1.0, step: 0.1 },
  particleCount: { min: 100, max: 10000, default: 1500, step: 100 },
  radius: { min: 50, max: 800, default: 300, step: 10 },
  rotationSpeed: { min: 0, max: 2.0, default: 0.2, step: 0.05 },
  warpStrength: { min: 0, max: 50, default: 14, step: 1 },
  interactionRadius: { min: 10, max: 500, default: 120, step: 5 },
  scaleX: { min: 0.2, max: 3.0, default: 1.0, step: 0.1 },
  scaleY: { min: 0.2, max: 3.0, default: 1.0, step: 0.1 },
  offsetX: { min: -50, max: 50, default: 0, step: 1 },
  offsetY: { min: -50, max: 50, default: 0, step: 1 },
  particleSizeMin: { min: 0.5, max: 5.0, default: 1.0, step: 0.1 },
  particleSizeMax: { min: 0.5, max: 5.0, default: 1.0, step: 0.1 },
  shapeDepth: { min: 0, max: 100, default: 0, step: 1 },
  rotationX: { min: -180, max: 180, default: 0, step: 1 },
  rotationY: { min: -180, max: 180, default: 0, step: 1 },
  rotationZ: { min: -180, max: 180, default: 0, step: 1 },
  connectionDistance: { min: 10, max: 200, default: 50, step: 5 },
  connectionMaxPerParticle: { min: 1, max: 10, default: 3, step: 1 },
  connectionOpacity: { min: 0.05, max: 1.0, default: 0.3, step: 0.05 },
  connectionWidth: { min: 0.5, max: 5.0, default: 1, step: 0.5 },
  connectionFrontThreshold: { min: -1, max: 1, default: 0, step: 0.05 },
  debugAxisLength: { min: 50, max: 500, default: 200, step: 10 }
};

/**
 * Список типов взаимодействия с названиями
 */
export const INTERACTION_TYPES: { value: InteractionType; label: string }[] = [
  { value: 'repel', label: 'Отталкивание' },
  { value: 'attract', label: 'Притяжение' },
  { value: 'swirl', label: 'Вихрь' },
  { value: 'explode', label: 'Взрыв' },
  { value: 'gravity', label: 'Гравитация' },
  { value: 'wave', label: 'Волна' },
  { value: 'scatter', label: 'Рассеивание' },
  { value: 'orbit', label: 'Орбита' }
];

/**
 * Список алгоритмов соединений с названиями
 */
export const CONNECTION_ALGORITHMS: { value: ConnectionAlgorithm; label: string; description: string }[] = [
  { value: 'nearest', label: 'Ближайшие', description: 'Соединяет с ближайшими соседями по расстоянию' },
  { value: 'chain', label: 'Цепочка', description: 'Последовательное соединение частиц в цепь' },
  { value: 'delaunay', label: 'Триангуляция', description: 'Локально оптимальные треугольники (подобие Делоне)' },
  { value: 'random', label: 'Случайные', description: 'Случайные соединения в пределах расстояния' },
  { value: 'radial', label: 'Радиальные', description: 'От центра к периферии по глубине' }
];
