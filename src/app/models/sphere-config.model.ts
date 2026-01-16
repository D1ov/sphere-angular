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
}

/**
 * Конфигурация сферы
 */
export interface SphereConfig {
  // Частицы
  particleCount: number;
  baseRadius: number;

  // Взаимодействие
  interactionRadius: number;
  warpStrength: number;
  hoverType: InteractionType;

  // Вращение
  rotationSpeed: number;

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
}

/**
 * Конфигурация слайдера для UI
 */
export interface SliderConfig {
  min: number;
  max: number;
  default: number;
  step?: number;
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
}

/**
 * Дефолтная конфигурация сферы
 */
export const DEFAULT_SPHERE_CONFIG: SphereConfig = {
  particleCount: 1900,
  baseRadius: 380,
  interactionRadius: 118,
  warpStrength: 14,
  hoverType: 'repel',
  rotationSpeed: 0.2,
  colorR: 220,
  colorG: 220,
  colorB: 220,
  glowIntensity: 1.0,
  glowSize: 1.0,
  scaleX: 1.0,
  scaleY: 1.0,
  offsetX: 0,
  offsetY: 0,
  springStrength: 0.05,
  friction: 0.90,
  zPerspective: 800,
  backgroundEnabled: true
};

/**
 * Дефолтная конфигурация UI контролов
 */
export const DEFAULT_CONTROLS_CONFIG: ControlsConfig = {
  color: { min: 0, max: 255, defaultR: 220, defaultG: 220, defaultB: 220 },
  brightness: { min: 0.1, max: 3.0, default: 1.0, step: 0.1 },
  glowSize: { min: 0.5, max: 2.0, default: 1.0, step: 0.1 },
  particleCount: { min: 100, max: 5000, default: 1900, step: 100 },
  radius: { min: 50, max: 800, default: 380, step: 10 },
  rotationSpeed: { min: 0, max: 2.0, default: 0.2, step: 0.1 },
  warpStrength: { min: 0, max: 50, default: 14, step: 1 },
  interactionRadius: { min: 10, max: 500, default: 118, step: 5 },
  scaleX: { min: 0.2, max: 3.0, default: 1.0, step: 0.1 },
  scaleY: { min: 0.2, max: 3.0, default: 1.0, step: 0.1 },
  offsetX: { min: -50, max: 50, default: 0, step: 1 },
  offsetY: { min: -50, max: 50, default: 0, step: 1 }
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
