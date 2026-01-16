import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SphereService } from '../../services/sphere.service';
import {
  SphereConfig,
  InteractionType,
  INTERACTION_TYPES,
  DEFAULT_CONTROLS_CONFIG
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
  controlsConfig = DEFAULT_CONTROLS_CONFIG;

  // Локальные значения для двустороннего биндинга
  hexColor = '#DCDCDC';

  get config(): SphereConfig {
    return this.sphereService.config();
  }

  togglePanel(): void {
    this.isCollapsed = !this.isCollapsed;
  }

  // ========== Цвет ==========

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
    }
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
    this.hexColor = '#' +
      colorR.toString(16).padStart(2, '0').toUpperCase() +
      colorG.toString(16).padStart(2, '0').toUpperCase() +
      colorB.toString(16).padStart(2, '0').toUpperCase();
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

  // ========== Сброс и экспорт ==========

  reset(): void {
    this.sphereService.reset();
    this.updateHexFromRGB();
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
