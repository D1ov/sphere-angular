import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SphereService } from '../../services/sphere.service';
import {
  SphereConfig,
  InteractionType,
  ShapeType,
  ConnectionAlgorithm,
  INTERACTION_TYPES,
  CONNECTION_ALGORITHMS,
  DEFAULT_CONTROLS_CONFIG,
  SHAPE_PRESETS,
  ControlsConfig,
  SliderConfig
} from '../../models/sphere-config.model';

@Component({
  selector: 'app-controls-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './controls-panel.component.html',
  styleUrl: './controls-panel.component.scss'
})
export class ControlsPanelComponent {
  sphereService = inject(SphereService);

  isCollapsed = false;
  interactionTypes = INTERACTION_TYPES;
  shapePresets = SHAPE_PRESETS;
  connectionAlgorithms = CONNECTION_ALGORITHMS;

  // Динамическая конфигурация контролов (изменяемые min/max)
  controlsConfig: ControlsConfig = JSON.parse(JSON.stringify(DEFAULT_CONTROLS_CONFIG));

  // Локальные значения для двустороннего биндинга
  hexColor = '#DCDCDC';
  hexInputValue = '#DCDCDC';

  // Цвет линий
  lineHexColor = '#DCDCDC';
  lineHexInputValue = '#DCDCDC';

  // Поле для пользовательской формулы
  customFormula = '';
  showFormulaEditor = false;

  // Сворачиваемые группы
  collapsedGroups: { [key: string]: boolean } = {
    shape: false,
    particles: false,
    color: false,
    glow: false,
    rotation: false,
    interaction: false,
    transform: false,
    connections: false,
    debug: false,
    export: false
  };

  get config(): SphereConfig {
    return this.sphereService.config();
  }

  toggleGroup(group: string): void {
    this.collapsedGroups[group] = !this.collapsedGroups[group];
  }

  togglePanel(): void {
    this.isCollapsed = !this.isCollapsed;
  }

  // ========== Цвет ==========

  onHexInput(value: string): void {
    // Просто сохраняем введённое значение без валидации
    this.hexInputValue = value;
  }

  onHexChange(hex: string): void {
    hex = hex.trim().toUpperCase();
    if (!hex.startsWith('#')) hex = '#' + hex;

    // Короткий формат
    const shortMatch = /^#([a-f\d])([a-f\d])([a-f\d])$/i.exec(hex);
    if (shortMatch) {
      hex = '#' + shortMatch[1].repeat(2) + shortMatch[2].repeat(2) + shortMatch[3].repeat(2);
    }

    const match = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (match) {
      const r = parseInt(match[1], 16);
      const g = parseInt(match[2], 16);
      const b = parseInt(match[3], 16);
      this.sphereService.setColor(r, g, b);
      this.hexColor = hex;
      this.hexInputValue = hex;
    }
  }

  onHexBlur(): void {
    // При потере фокуса применяем цвет или возвращаем предыдущее значение
    this.onHexChange(this.hexInputValue);
    this.hexInputValue = this.hexColor; // Восстанавливаем валидный цвет
  }

  onColorChange(channel: 'R' | 'G' | 'B', value: number): void {
    const config = this.config;
    const r = channel === 'R' ? value : config.colorR;
    const g = channel === 'G' ? value : config.colorG;
    const b = channel === 'B' ? value : config.colorB;
    this.sphereService.setColor(r, g, b);
    this.updateHexFromRGB();
  }

  updateHexFromRGB(): void {
    const { colorR, colorG, colorB } = this.config;
    const hex = '#' +
      colorR.toString(16).padStart(2, '0').toUpperCase() +
      colorG.toString(16).padStart(2, '0').toUpperCase() +
      colorB.toString(16).padStart(2, '0').toUpperCase();
    this.hexColor = hex;
    this.hexInputValue = hex;
  }

  // ========== Обновление значений ==========

  updateConfig(key: keyof SphereConfig, value: any): void {
    if (key === 'particleCount') {
      this.sphereService.setParticleCount(value);
    } else if (key === 'baseRadius') {
      this.sphereService.setRadius(value);
    } else {
      this.sphereService.updateConfig({ [key]: value });
    }
  }

  onInteractionTypeChange(type: string): void {
    this.sphereService.updateConfig({ hoverType: type as InteractionType });
  }

  // ========== Формы ==========

  getShapeDescription(shapeType: ShapeType): string {
    const preset = this.shapePresets.find(p => p.type === shapeType);
    return preset?.description || '';
  }

  onShapeChange(shapeType: ShapeType): void {
    const preset = this.shapePresets.find(p => p.type === shapeType);
    if (preset) {
      this.customFormula = preset.formula;
      this.sphereService.setShape(shapeType, preset.formula);
    }
  }

  onFormulaChange(formula: string): void {
    this.customFormula = formula;
    this.sphereService.updateConfig({ shapeFormula: formula });
  }

  onTorusRatioChange(ratio: number): void {
    this.sphereService.setTorusRatio(ratio);
  }

  toggleFormulaEditor(): void {
    this.showFormulaEditor = !this.showFormulaEditor;
  }

  // ========== Динамические min/max ==========

  updateSliderMin(controlKey: keyof ControlsConfig, value: number): void {
    const control = this.controlsConfig[controlKey] as SliderConfig;
    if (control && value < control.max) {
      control.min = value;
      // Если текущее значение меньше нового min, обновляем его
      this.clampConfigValue(controlKey);
    }
  }

  updateSliderMax(controlKey: keyof ControlsConfig, value: number): void {
    const control = this.controlsConfig[controlKey] as SliderConfig;
    if (control && value > control.min) {
      control.max = value;
      // Если текущее значение больше нового max, обновляем его
      this.clampConfigValue(controlKey);
    }
  }

  private clampConfigValue(controlKey: keyof ControlsConfig): void {
    const control = this.controlsConfig[controlKey] as SliderConfig;
    if (!control) return;

    const configKeyMap: { [key: string]: keyof SphereConfig } = {
      brightness: 'glowIntensity',
      glowSize: 'glowSize',
      particleCount: 'particleCount',
      radius: 'baseRadius',
      rotationSpeed: 'rotationSpeed',
      warpStrength: 'warpStrength',
      interactionRadius: 'interactionRadius',
      scaleX: 'scaleX',
      scaleY: 'scaleY',
      offsetX: 'offsetX',
      offsetY: 'offsetY'
    };

    const configKey = configKeyMap[controlKey];
    if (!configKey) return;

    const currentValue = this.config[configKey] as number;
    const clampedValue = Math.max(control.min, Math.min(control.max, currentValue));

    if (clampedValue !== currentValue) {
      this.updateConfig(configKey, clampedValue);
    }
  }

  // Автоматическое расширение диапазона при вводе значения вне границ
  autoExpandRange(controlKey: keyof ControlsConfig, value: number): void {
    const control = this.controlsConfig[controlKey] as SliderConfig;
    if (!control) return;

    if (value < control.min) {
      control.min = value;
    }
    if (value > control.max) {
      control.max = value;
    }
  }

  // ========== Цвет линий ==========

  onLineHexInput(value: string): void {
    this.lineHexInputValue = value;
  }

  onLineHexChange(hex: string): void {
    hex = hex.trim().toUpperCase();
    if (!hex.startsWith('#')) hex = '#' + hex;

    const shortMatch = /^#([a-f\d])([a-f\d])([a-f\d])$/i.exec(hex);
    if (shortMatch) {
      hex = '#' + shortMatch[1].repeat(2) + shortMatch[2].repeat(2) + shortMatch[3].repeat(2);
    }

    const match = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (match) {
      const r = parseInt(match[1], 16);
      const g = parseInt(match[2], 16);
      const b = parseInt(match[3], 16);
      this.sphereService.setLineColor(r, g, b);
      this.lineHexColor = hex;
      this.lineHexInputValue = hex;
    }
  }

  onLineHexBlur(): void {
    this.onLineHexChange(this.lineHexInputValue);
    this.lineHexInputValue = this.lineHexColor;
  }

  onLineColorChange(channel: 'R' | 'G' | 'B', value: number): void {
    const config = this.config;
    const r = channel === 'R' ? value : config.lineColorR;
    const g = channel === 'G' ? value : config.lineColorG;
    const b = channel === 'B' ? value : config.lineColorB;
    this.sphereService.setLineColor(r, g, b);
    this.updateLineHexFromRGB();
  }

  updateLineHexFromRGB(): void {
    const { lineColorR, lineColorG, lineColorB } = this.config;
    const hex = '#' +
      lineColorR.toString(16).padStart(2, '0').toUpperCase() +
      lineColorG.toString(16).padStart(2, '0').toUpperCase() +
      lineColorB.toString(16).padStart(2, '0').toUpperCase();
    this.lineHexColor = hex;
    this.lineHexInputValue = hex;
  }

  // ========== Размер частиц ==========

  onParticleSizeChange(): void {
    const config = this.config;
    this.sphereService.setParticleSize(
      config.particleSizeMin,
      config.particleSizeMax,
      config.uniformParticleSize
    );
  }

  // ========== Глубина формы ==========

  onShapeDepthChange(value: number): void {
    this.sphereService.setShapeDepth(value);
  }

  // ========== Соединения ==========

  onConnectionStableChange(value: boolean): void {
    this.sphereService.updateConfig({ connectionStable: value });
    this.sphereService.invalidateConnectionCache();
  }

  onConnectionUse3DChange(value: boolean): void {
    this.sphereService.updateConfig({ connectionUse3D: value });
    this.sphereService.invalidateConnectionCache();
  }

  onConnectionUniqueChange(value: boolean): void {
    this.sphereService.updateConfig({ connectionUnique: value });
    this.sphereService.invalidateConnectionCache();
  }

  regenerateConnections(): void {
    this.sphereService.regenerateConnections();
  }

  onConnectionAlgorithmChange(algorithm: ConnectionAlgorithm): void {
    this.sphereService.updateConfig({ connectionAlgorithm: algorithm });
    this.sphereService.invalidateConnectionCache();
  }

  getAlgorithmDescription(algorithm: ConnectionAlgorithm): string {
    const algo = this.connectionAlgorithms.find(a => a.value === algorithm);
    return algo?.description || '';
  }

  // ========== Сброс и экспорт ==========

  reset(): void {
    this.sphereService.reset();
    this.updateHexFromRGB();
    this.updateLineHexFromRGB();
    this.controlsConfig = JSON.parse(JSON.stringify(DEFAULT_CONTROLS_CONFIG));
    this.customFormula = SHAPE_PRESETS[0].formula;
  }

  exportHTML(): void {
    const html = this.sphereService.exportToHTML();
    this.downloadFile(html, 'sphere-component.html', 'text/html');
  }

  exportSettings(): void {
    const json = this.sphereService.exportSettings();
    this.downloadFile(json, 'sphere-settings.json', 'application/json');
  }

  importSettings(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      const success = this.sphereService.importSettings(content);
      if (success) {
        this.updateHexFromRGB();
        this.updateLineHexFromRGB();
        this.customFormula = this.config.shapeFormula;
      } else {
        alert('Ошибка: неверный формат файла настроек');
      }
      input.value = '';
    };
    reader.readAsText(file);
  }

  private downloadFile(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
