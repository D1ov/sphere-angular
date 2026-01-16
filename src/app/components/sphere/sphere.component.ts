import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  inject
} from '@angular/core';
import { SphereService } from '../../services/sphere.service';

@Component({
  selector: 'app-sphere',
  standalone: true,
  template: `<canvas #sphereCanvas class="sphere-canvas"></canvas>`,
  styles: [`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 0;
      background: transparent;
    }

    .sphere-canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
      background: transparent;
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
