import { Component, inject } from '@angular/core';
import { SphereComponent } from './components/sphere/sphere.component';
import { ControlsPanelComponent } from './components/controls-panel/controls-panel.component';
import { SphereService } from './services/sphere.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [SphereComponent, ControlsPanelComponent],
  template: `
    <div class="app-container" [class.has-background]="sphereService.config().backgroundEnabled">
      <app-sphere />
      <app-controls-panel />
    </div>
  `,
  styles: [`
    .app-container {
      position: fixed;
      inset: 0;
      overflow: hidden;
      background: transparent;
    }

    .app-container.has-background {
      background: radial-gradient(circle at center, #0f172a 0%, #000 100%);
    }
  `]
})
export class App {
  sphereService = inject(SphereService);
}
