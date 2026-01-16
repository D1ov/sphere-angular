import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SphereService } from '../../services/sphere.service';
import {
  SphereConfig,
  InteractionType,
  ShapeType,
  INTERACTION_TYPES,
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

  // Динамическая конфигурация контролов (изменяемые min/max)
  controlsConfig: ControlsConfig = JSON.parse(JSON.stringify(DEFAULT_CONTROLS_CONFIG));

  // Локальные значения для двустороннего биндинга
  hexColor = '#DCDCDC';
  hexInputValue = '#DCDCDC'; // Отдельное значение для input чтобы не мешать вводу

  // Поле для пользовательской формулы
  customFormula = '';
  showFormulaEditor = false;

  get config(): SphereConfig {
    return this.sphereService.config();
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

  // ========== Сброс и экспорт ==========

  reset(): void {
    this.sphereService.reset();
    this.updateHexFromRGB();
    // Сбрасываем конфигурацию контролов
    this.controlsConfig = JSON.parse(JSON.stringify(DEFAULT_CONTROLS_CONFIG));
    this.customFormula = SHAPE_PRESETS[0].formula;
  }

  exportHTML(): void {
    const html = this.sphereService.exportToHTML();
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sphere-component.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
