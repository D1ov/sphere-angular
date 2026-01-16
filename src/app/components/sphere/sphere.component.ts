import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  inject,
  effect
} from '@angular/core';
import { SphereService } from '../../services/sphere.service';

@Component({
  selector: 'app-sphere',
  standalone: true,
  template: `
    <canvas #sphereCanvas class="sphere-canvas"></canvas>
    <div class="vignette" [class.hidden]="!sphereService.config().backgroundEnabled"></div>
  `,
  styles: [`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 0;
    }

    .sphere-canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }

    .vignette {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(circle at center, transparent 0%, black 100%);
      opacity: 0.6;
      z-index: 1;
    }

    .vignette.hidden {
      display: none;
    }
  `]
})
export class SphereComponent implements AfterViewInit, OnDestroy {
  @ViewChild('sphereCanvas') canvasRef!: ElementRef<HTMLCanvasElement>;

  sphereService = inject(SphereService);

  ngAfterViewInit(): void {
    this.sphereService.init(this.canvasRef.nativeElement);
    this.sphereService.resize();
  }

  ngOnDestroy(): void {
    this.sphereService.stop();
  }
}
