import { Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { UiState } from '../../ui-state';

@Component({
  selector: 'app-countdown',
  standalone: true,
  templateUrl: './countdown.html',
  styleUrl: './countdown.css',
})
export class Countdown implements OnChanges, OnDestroy {
  @Input({ required: true }) target!: string;
  @Input() time = '';
  c = { days: 0, hours: 0, minutes: 0, seconds: 0, done: false };
  done = false;
  private ui = inject(UiState);
  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnChanges() {
    this.stopTimer();
    this.tick();
    if (!this.done) {
      this.timer = setInterval(() => this.tick(), 1000);
    }
  }

  ngOnDestroy() {
    this.stopTimer();
  }

  private tick() {
    this.c = this.ui.countdown(this.target, this.time);
    this.done = this.c.done;
    if (this.done) this.stopTimer();
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  pad(n: number) {
    return this.ui.pad(n);
  }
}
