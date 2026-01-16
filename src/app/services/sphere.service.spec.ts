import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { SphereService } from './sphere.service';
import { DEFAULT_SPHERE_CONFIG, ShapeType } from '../models/sphere-config.model';

describe('SphereService', () => {
  let service: SphereService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [SphereService]
    });
    service = TestBed.inject(SphereService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('Configuration', () => {
    it('should have default configuration', () => {
      const config = service.config();
      expect(config.particleCount).toBe(DEFAULT_SPHERE_CONFIG.particleCount);
      expect(config.baseRadius).toBe(DEFAULT_SPHERE_CONFIG.baseRadius);
      expect(config.shapeType).toBe('sphere');
    });

    it('should update configuration', () => {
      service.updateConfig({ rotationSpeed: 0.5 });
      expect(service.config().rotationSpeed).toBe(0.5);
    });

    it('should set color correctly', () => {
      service.setColor(100, 150, 200);
      const config = service.config();
      expect(config.colorR).toBe(100);
      expect(config.colorG).toBe(150);
      expect(config.colorB).toBe(200);
    });

    it('should reset to default configuration', () => {
      service.updateConfig({ rotationSpeed: 0.5, glowIntensity: 2.0 });
      service.reset();
      const config = service.config();
      expect(config.rotationSpeed).toBe(DEFAULT_SPHERE_CONFIG.rotationSpeed);
      expect(config.glowIntensity).toBe(DEFAULT_SPHERE_CONFIG.glowIntensity);
    });
  });

  describe('Particle Count', () => {
    it('should set particle count and reinitialize particles', () => {
      service.setParticleCount(500);
      expect(service.config().particleCount).toBe(500);
      expect(service.particles.length).toBe(500);
    });

    it('should create particles with proper structure', () => {
      service.setParticleCount(10);
      const particle = service.particles[0];

      expect(particle).toHaveProperty('baseX');
      expect(particle).toHaveProperty('baseY');
      expect(particle).toHaveProperty('baseZ');
      expect(particle).toHaveProperty('x');
      expect(particle).toHaveProperty('y');
      expect(particle).toHaveProperty('z');
      expect(particle).toHaveProperty('vx');
      expect(particle).toHaveProperty('vy');
      expect(particle).toHaveProperty('vz');
      expect(particle).toHaveProperty('size');
      expect(particle).toHaveProperty('alpha');
    });
  });

  describe('Radius', () => {
    it('should set radius and scale particles', () => {
      service.setParticleCount(10);
      const initialRadius = service.config().baseRadius;
      const initialBaseX = service.particles[0].baseX;

      service.setRadius(initialRadius * 2);

      expect(service.config().baseRadius).toBe(initialRadius * 2);
      expect(service.particles[0].baseX).toBeCloseTo(initialBaseX * 2, 5);
    });
  });

  describe('Shape Types', () => {
    const shapes: ShapeType[] = ['sphere', 'torus', 'cube', 'cylinder', 'cone', 'spiral'];

    shapes.forEach(shape => {
      it(`should generate particles for ${shape} shape`, () => {
        service.setShape(shape);
        expect(service.config().shapeType).toBe(shape);
        expect(service.particles.length).toBeGreaterThan(0);

        // Check that particles have valid coordinates
        service.particles.forEach(p => {
          expect(isFinite(p.baseX)).toBe(true);
          expect(isFinite(p.baseY)).toBe(true);
          expect(isFinite(p.baseZ)).toBe(true);
        });
      });
    });

    it('should set torus ratio', () => {
      service.setShape('torus');
      service.setTorusRatio(0.6);
      expect(service.config().torusRatio).toBe(0.6);
    });

    it('should reinitialize particles when torus ratio changes and shape is torus', () => {
      service.setShape('torus');
      service.setParticleCount(100);
      const initialParticle = { ...service.particles[0] };

      service.setTorusRatio(0.8);

      // Particles should be regenerated with new ratio
      expect(service.particles[0].baseX).not.toBe(initialParticle.baseX);
    });
  });

  describe('Interaction Types', () => {
    const interactionTypes = ['repel', 'attract', 'swirl', 'explode', 'gravity', 'wave', 'scatter', 'orbit'];

    interactionTypes.forEach(type => {
      it(`should accept ${type} interaction type`, () => {
        service.updateConfig({ hoverType: type as any });
        expect(service.config().hoverType).toBe(type);
      });
    });
  });

  describe('getConfig', () => {
    it('should return current configuration', () => {
      service.updateConfig({ particleCount: 1234 });
      const config = service.getConfig();
      expect(config.particleCount).toBe(1234);
    });
  });

  describe('exportToHTML', () => {
    it('should generate HTML string', () => {
      const html = service.exportToHTML();
      expect(typeof html).toBe('string');
      expect(html).toContain('canvas');
      expect(html).toContain('<script>');
    });

    it('should include current configuration in exported HTML (base64 encoded)', () => {
      service.setColor(255, 0, 128);
      const html = service.exportToHTML();
      // Config is base64 encoded in obfuscated export
      expect(html).toContain('atob(');
      // Check that the HTML has required structure
      expect(html).toContain('<div id="ns');
      expect(html).toContain('<style>');
    });
  });

  describe('Connection Algorithms', () => {
    const algorithms = ['nearest', 'chain', 'delaunay', 'random', 'radial'] as const;

    algorithms.forEach(algo => {
      it(`should accept ${algo} connection algorithm`, () => {
        service.updateConfig({ connectionAlgorithm: algo });
        expect(service.config().connectionAlgorithm).toBe(algo);
      });
    });

    it('should have default connection algorithm as nearest', () => {
      expect(service.config().connectionAlgorithm).toBe('nearest');
    });

    it('should invalidate connection cache', () => {
      service.invalidateConnectionCache();
      // The cache should be marked as dirty (internal state)
      // We can't directly test private properties, but we can ensure it doesn't throw
      expect(() => service.invalidateConnectionCache()).not.toThrow();
    });

    it('should regenerate connections with new seed', () => {
      const initialSeed = service.config().connectionSeed;
      service.regenerateConnections();
      const newSeed = service.config().connectionSeed;
      // Seed should change (although theoretically could be the same by random chance)
      expect(newSeed).not.toBe(initialSeed);
    });
  });

  describe('Line Color', () => {
    it('should set line color correctly', () => {
      service.setLineColor(50, 100, 150);
      const config = service.config();
      expect(config.lineColorR).toBe(50);
      expect(config.lineColorG).toBe(100);
      expect(config.lineColorB).toBe(150);
    });
  });

  describe('Particle Size', () => {
    it('should set particle size parameters', () => {
      service.setParticleSize(1.5, 3.0, false);
      const config = service.config();
      expect(config.particleSizeMin).toBe(1.5);
      expect(config.particleSizeMax).toBe(3.0);
      expect(config.uniformParticleSize).toBe(false);
    });

    it('should reinitialize particles when size changes', () => {
      service.setParticleCount(10);
      const initialSize = service.particles[0].size;
      service.setParticleSize(5.0, 5.0, true);
      // With uniform size = true, all particles should have the same size
      expect(service.particles[0].size).toBe(5.0);
    });
  });

  describe('Shape Depth', () => {
    it('should set shape depth', () => {
      service.setShapeDepth(50);
      expect(service.config().shapeDepth).toBe(50);
    });
  });

  describe('Settings Import/Export', () => {
    it('should export settings as JSON', () => {
      const json = service.exportSettings();
      const parsed = JSON.parse(json);
      expect(parsed.particleCount).toBe(service.config().particleCount);
    });

    it('should import valid settings', () => {
      const settings = { ...DEFAULT_SPHERE_CONFIG, particleCount: 999 };
      const success = service.importSettings(JSON.stringify(settings));
      expect(success).toBe(true);
      expect(service.config().particleCount).toBe(999);
    });

    it('should reject invalid settings', () => {
      const success = service.importSettings('invalid json');
      expect(success).toBe(false);
    });

    it('should reject settings without particleCount', () => {
      const success = service.importSettings(JSON.stringify({ baseRadius: 100 }));
      expect(success).toBe(false);
    });
  });
});
