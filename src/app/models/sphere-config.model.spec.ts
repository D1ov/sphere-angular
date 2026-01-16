import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SPHERE_CONFIG,
  DEFAULT_CONTROLS_CONFIG,
  INTERACTION_TYPES,
  SHAPE_PRESETS,
  SphereConfig,
  Particle,
  SliderConfig,
  ShapeType,
  InteractionType
} from './sphere-config.model';

describe('SphereConfigModel', () => {
  describe('DEFAULT_SPHERE_CONFIG', () => {
    it('should have all required properties', () => {
      const config = DEFAULT_SPHERE_CONFIG;

      // Particle properties
      expect(config.particleCount).toBeDefined();
      expect(config.baseRadius).toBeDefined();

      // Interaction properties
      expect(config.interactionRadius).toBeDefined();
      expect(config.warpStrength).toBeDefined();
      expect(config.hoverType).toBeDefined();

      // Rotation
      expect(config.rotationSpeed).toBeDefined();

      // Color
      expect(config.colorR).toBeDefined();
      expect(config.colorG).toBeDefined();
      expect(config.colorB).toBeDefined();

      // Glow
      expect(config.glowIntensity).toBeDefined();
      expect(config.glowSize).toBeDefined();

      // Transform
      expect(config.scaleX).toBeDefined();
      expect(config.scaleY).toBeDefined();
      expect(config.offsetX).toBeDefined();
      expect(config.offsetY).toBeDefined();

      // Physics
      expect(config.springStrength).toBeDefined();
      expect(config.friction).toBeDefined();
      expect(config.zPerspective).toBeDefined();

      // Background
      expect(config.backgroundEnabled).toBeDefined();

      // Shape
      expect(config.shapeType).toBeDefined();
      expect(config.shapeFormula).toBeDefined();
      expect(config.torusRatio).toBeDefined();
    });

    it('should have valid default values', () => {
      const config = DEFAULT_SPHERE_CONFIG;

      expect(config.particleCount).toBeGreaterThan(0);
      expect(config.baseRadius).toBeGreaterThan(0);
      expect(config.colorR).toBeGreaterThanOrEqual(0);
      expect(config.colorR).toBeLessThanOrEqual(255);
      expect(config.colorG).toBeGreaterThanOrEqual(0);
      expect(config.colorG).toBeLessThanOrEqual(255);
      expect(config.colorB).toBeGreaterThanOrEqual(0);
      expect(config.colorB).toBeLessThanOrEqual(255);
      expect(config.glowIntensity).toBeGreaterThan(0);
      expect(config.friction).toBeGreaterThan(0);
      expect(config.friction).toBeLessThanOrEqual(1);
    });

    it('should have sphere as default shape', () => {
      expect(DEFAULT_SPHERE_CONFIG.shapeType).toBe('sphere');
    });

    it('should have valid torus ratio', () => {
      expect(DEFAULT_SPHERE_CONFIG.torusRatio).toBeGreaterThan(0);
      expect(DEFAULT_SPHERE_CONFIG.torusRatio).toBeLessThan(1);
    });
  });

  describe('DEFAULT_CONTROLS_CONFIG', () => {
    it('should have all slider configurations', () => {
      const config = DEFAULT_CONTROLS_CONFIG;

      expect(config.color).toBeDefined();
      expect(config.brightness).toBeDefined();
      expect(config.glowSize).toBeDefined();
      expect(config.particleCount).toBeDefined();
      expect(config.radius).toBeDefined();
      expect(config.rotationSpeed).toBeDefined();
      expect(config.warpStrength).toBeDefined();
      expect(config.interactionRadius).toBeDefined();
      expect(config.scaleX).toBeDefined();
      expect(config.scaleY).toBeDefined();
      expect(config.offsetX).toBeDefined();
      expect(config.offsetY).toBeDefined();
    });

    it('should have valid min/max ranges for all sliders', () => {
      const sliderKeys: (keyof typeof DEFAULT_CONTROLS_CONFIG)[] = [
        'brightness', 'glowSize', 'particleCount', 'radius',
        'rotationSpeed', 'warpStrength', 'interactionRadius',
        'scaleX', 'scaleY', 'offsetX', 'offsetY'
      ];

      sliderKeys.forEach(key => {
        const slider = DEFAULT_CONTROLS_CONFIG[key] as SliderConfig;
        expect(slider.min).toBeLessThan(slider.max);
        expect(slider.default).toBeGreaterThanOrEqual(slider.min);
        expect(slider.default).toBeLessThanOrEqual(slider.max);
      });
    });

    it('should have color range 0-255', () => {
      expect(DEFAULT_CONTROLS_CONFIG.color.min).toBe(0);
      expect(DEFAULT_CONTROLS_CONFIG.color.max).toBe(255);
    });
  });

  describe('INTERACTION_TYPES', () => {
    it('should have all 8 interaction types', () => {
      expect(INTERACTION_TYPES.length).toBe(8);
    });

    it('should include all expected types', () => {
      const types = INTERACTION_TYPES.map(t => t.value);
      expect(types).toContain('repel');
      expect(types).toContain('attract');
      expect(types).toContain('swirl');
      expect(types).toContain('explode');
      expect(types).toContain('gravity');
      expect(types).toContain('wave');
      expect(types).toContain('scatter');
      expect(types).toContain('orbit');
    });

    it('should have labels for all types', () => {
      INTERACTION_TYPES.forEach(type => {
        expect(type.label).toBeTruthy();
        expect(type.label.length).toBeGreaterThan(0);
      });
    });
  });

  describe('SHAPE_PRESETS', () => {
    it('should have all shape presets', () => {
      expect(SHAPE_PRESETS.length).toBe(7);
    });

    it('should include all expected shapes', () => {
      const shapes = SHAPE_PRESETS.map(s => s.type);
      expect(shapes).toContain('sphere');
      expect(shapes).toContain('torus');
      expect(shapes).toContain('cube');
      expect(shapes).toContain('cylinder');
      expect(shapes).toContain('cone');
      expect(shapes).toContain('spiral');
      expect(shapes).toContain('custom');
    });

    it('should have labels and descriptions for all shapes', () => {
      SHAPE_PRESETS.forEach(shape => {
        expect(shape.label).toBeTruthy();
        expect(shape.description).toBeTruthy();
      });
    });

    it('should have formulas for non-custom shapes', () => {
      SHAPE_PRESETS.filter(s => s.type !== 'custom').forEach(shape => {
        expect(shape.formula).toBeTruthy();
        expect(shape.formula.length).toBeGreaterThan(0);
      });
    });

    it('should have empty formula for custom shape', () => {
      const customShape = SHAPE_PRESETS.find(s => s.type === 'custom');
      expect(customShape?.formula).toBe('');
    });
  });

  describe('Type Safety', () => {
    it('should allow valid InteractionType values', () => {
      const validTypes: InteractionType[] = [
        'repel', 'attract', 'swirl', 'explode',
        'gravity', 'wave', 'scatter', 'orbit'
      ];

      validTypes.forEach(type => {
        const config: Partial<SphereConfig> = { hoverType: type };
        expect(config.hoverType).toBe(type);
      });
    });

    it('should allow valid ShapeType values', () => {
      const validShapes: ShapeType[] = [
        'sphere', 'torus', 'cube', 'cylinder',
        'cone', 'spiral', 'custom'
      ];

      validShapes.forEach(shape => {
        const config: Partial<SphereConfig> = { shapeType: shape };
        expect(config.shapeType).toBe(shape);
      });
    });

    it('should create valid Particle objects', () => {
      const particle: Particle = {
        baseX: 100,
        baseY: 200,
        baseZ: 300,
        x: 100,
        y: 200,
        z: 300,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1.5,
        alpha: 0.8
      };

      expect(particle.baseX).toBe(100);
      expect(particle.size).toBe(1.5);
      expect(particle.alpha).toBe(0.8);
    });
  });
});
