import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CmsApiService } from '@astec/api-client';
import { ToastService } from '@astec/ui';
import { MAX_UPLOAD_BINARY_BYTES, formatFileSize, prepareMediaUploadPayload } from '../../shared/media-upload.util';

@Component({
  selector: 'app-adm-image-upload',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './adm-image-upload.html',
  styleUrl: './adm-image-upload.css',
})
export class AdmImageUpload implements OnChanges, OnDestroy {
  private cmsApi = inject(CmsApiService);
  private toast = inject(ToastService);

  @Input() label = 'Image';
  @Input() value: string | null | undefined = '';
  @Input() folder = 'General';
  @Input() placeholder = 'https://… or /images/…';
  @Input() hint = 'PNG, JPG, WebP, or GIF up to 3 MB';
  @Input() aspect: 'landscape' | 'portrait' | 'avatar' = 'landscape';
  @Input() allowUrlInput = true;
  @Input() successMessage = 'Image uploaded.';

  @Output() valueChange = new EventEmitter<string>();

  readonly uploading = signal(false);
  readonly error = signal('');
  readonly dragging = signal(false);
  readonly imageLoadError = signal(false);
  readonly showUrlField = signal(false);
  private readonly localPreviewUrl = signal<string | null>(null);
  private readonly savedValue = signal('');

  readonly displayPreview = computed(() => {
    const local = this.localPreviewUrl();
    if (local) return local;
    const saved = this.savedValue().trim();
    return saved;
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['value']) {
      this.savedValue.set(this.value || '');
      this.imageLoadError.set(false);
      if (!this.uploading()) {
        this.revokeLocalPreview();
      }
    }
  }

  ngOnDestroy(): void {
    this.revokeLocalPreview();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.uploadFile(file);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.uploading()) {
      this.dragging.set(true);
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (this.uploading()) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void this.uploadFile(file);
    }
  }

  onUrlChange(next: string): void {
    this.error.set('');
    this.imageLoadError.set(false);
    this.savedValue.set(next);
    this.valueChange.emit(next);
  }

  removeImage(event?: Event): void {
    event?.stopPropagation();
    if (this.uploading()) return;
    this.revokeLocalPreview();
    this.error.set('');
    this.imageLoadError.set(false);
    this.savedValue.set('');
    this.valueChange.emit('');
  }

  onPreviewLoadError(): void {
    // Only flag load error for external/saved URLs, not valid local object URLs
    if (!this.localPreviewUrl()) {
      this.imageLoadError.set(true);
    }
  }

  toggleUrlField(): void {
    this.showUrlField.update((v) => !v);
  }

  private async uploadFile(file: File): Promise<void> {
    this.error.set('');
    this.imageLoadError.set(false);

    if (!file.type.startsWith('image/') && !/\.(avif|gif|heic|heif|jpe?g|png|svg|webp)$/i.test(file.name)) {
      const msg = 'Please select a valid image file (PNG, JPG, WebP, SVG, or GIF).';
      this.error.set(msg);
      this.toast.show(msg);
      return;
    }

    this.revokeLocalPreview();
    const previewObjectUrl = URL.createObjectURL(file);
    this.localPreviewUrl.set(previewObjectUrl);
    this.uploading.set(true);

    try {
      const prepared = await prepareMediaUploadPayload(file, { allowDocuments: false });
      const media = await this.cmsApi.adminUploadMedia(
        prepared.dataUrl,
        prepared.name,
        prepared.mimeType,
        this.folder
      );
      this.savedValue.set(media.url);
      this.valueChange.emit(media.url);
      this.revokeLocalPreview();
      this.toast.show(this.successMessage);
    } catch (err: unknown) {
      this.revokeLocalPreview();
      const fallback = `Upload failed. Ensure the image is under ${formatFileSize(MAX_UPLOAD_BINARY_BYTES)}.`;
      const msg = err instanceof Error && err.message ? err.message : fallback;
      this.error.set(msg);
      this.toast.show(msg);
    } finally {
      this.uploading.set(false);
    }
  }

  private revokeLocalPreview(): void {
    const current = this.localPreviewUrl();
    if (current) {
      URL.revokeObjectURL(current);
      this.localPreviewUrl.set(null);
    }
  }
}
