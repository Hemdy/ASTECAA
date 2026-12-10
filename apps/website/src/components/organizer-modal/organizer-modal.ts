import {
  Component,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
} from '@angular/core';
import type { Organizer } from '../../data';

@Component({
  selector: 'app-organizer-modal',
  standalone: true,
  templateUrl: './organizer-modal.html',
  styleUrl: './organizer-modal.css',
})
export class OrganizerModal implements OnChanges, OnDestroy {
  @Input() organizer: Organizer | null = null;
  @Output() close = new EventEmitter<void>();

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['organizer'] && typeof document !== 'undefined') {
      document.body.style.overflow = this.organizer ? 'hidden' : '';
    }
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }

  onClose(): void {
    this.close.emit();
  }

  onAvatarError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.src.endsWith('/images/empty/avatar-fallback.jpg')) {
      img.src = '/images/empty/avatar-fallback.jpg';
    }
  }

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.organizer) {
      this.onClose();
    }
  }
}
