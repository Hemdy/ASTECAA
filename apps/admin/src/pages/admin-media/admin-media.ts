import { Component, signal, computed, inject, OnInit, OnDestroy, HostListener } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ToastService } from '@astec/ui';
import { CmsApiService } from '@astec/api-client';
import type { CmsMediaItem } from '@astec/types';
import { formatFileSize, prepareMediaUploadPayload } from '@astec/ui';
import { AdminDraftsService } from '../../admin-drafts.service';

interface QueuedMediaFile {
  file: File;
  name: string;
  sizeFormatted: string;
  previewUrl: string | null;
  isImage: boolean;
}

interface AdminMediaDraft {
  uploadModal?: boolean;
  uploadFolder?: string;
  newFolderModal?: boolean;
  newFolderName?: string;
  selectedFileCount?: number;
}

@Component({
  selector: 'app-admin-media',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './admin-media.html',
  styleUrl: './admin-media.css',
})
export class AdminMedia implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private cmsApi = inject(CmsApiService);
  private toast = inject(ToastService);
  private drafts = inject(AdminDraftsService);

  items = signal<CmsMediaItem[]>([]);
  loading = signal(false);
  folder = signal('all');
  query = signal('');
  typeFilter = signal('');
  selected = signal<CmsMediaItem | null>(null);

  // Folders state
  folders = signal<string[]>(['General', 'Gallery', 'Reunions', 'Concerts', 'Harvest']);
  newFolderModal = signal(this.drafts.readValue<AdminMediaDraft>('admin-media-folder')?.newFolderModal ?? false);
  newFolderName = this.drafts.readValue<AdminMediaDraft>('admin-media-folder')?.newFolderName ?? '';

  // Upload modal state
  uploadModal = signal(this.drafts.readValue<AdminMediaDraft>('admin-media-upload')?.uploadModal ?? false);
  uploading = signal(false);
  uploadError = signal('');
  uploadFolder = signal('General');
  selectedFiles = signal<QueuedMediaFile[]>([]);
  missingFileCount = signal(0);
  private pendingOpenId: string | null = null;

  filtered = computed(() => {
    const f = this.folder();
    const q = this.query().toLowerCase();
    const t = this.typeFilter();
    return this.items().filter((m) => {
      const mf = f === 'all' || m.folder === f;
      const mq = !q || m.name.toLowerCase().includes(q) || (m.tags && m.tags.some((tag) => tag.toLowerCase().includes(q)));
      const mt = !t || m.type === t || (t === 'image' && m.type?.startsWith('image/')) || (t === 'video' && m.type?.startsWith('video/'));
      return mf && mq && mt;
    });
  });

  totalStorageFormatted = computed(() => {
    const totalMb = this.items().reduce((acc, item) => {
      const match = item.size?.match(/([\d.]+)\s*(MB|KB|GB)/i);
      if (!match) return acc;
      const num = parseFloat(match[1]);
      const unit = match[2].toUpperCase();
      if (unit === 'GB') return acc + num * 1024;
      if (unit === 'KB') return acc + num / 1024;
      return acc + num;
    }, 0);
    if (totalMb > 1024) return `${(totalMb / 1024).toFixed(1)} GB`;
    return `${Math.max(totalMb, 8).toFixed(1)} MB`;
  });

  ngOnInit() {
    const uploadDraft = this.drafts.readValue<AdminMediaDraft>('admin-media-upload');
    if (uploadDraft) {
      this.uploadFolder.set(uploadDraft.uploadFolder ?? 'General');
      this.missingFileCount.set(uploadDraft.selectedFileCount ?? 0);
    }
    const files = this.drafts.readTransient<File[]>('admin-media-files');
    if (files) this.setQueuedFiles(files);
    void this.loadMedia();
    this.route.queryParams.subscribe((params) => {
      if (params['action'] === 'upload') {
        this.openUpload();
      }
      if (typeof params['q'] === 'string') {
        this.query.set(params['q']);
        if (params['q']) {
          this.folder.set('all');
        }
      }
      const openId = typeof params['openId'] === 'string' ? params['openId'] : null;
      this.pendingOpenId = openId;
      if (openId) {
        const match = this.items().find((m) => m.id === openId);
        if (match) {
          this.select(match);
          this.pendingOpenId = null;
        }
      }
    });
  }

  async loadMedia() {
    this.loading.set(true);
    try {
      const [mediaData, folderData] = await Promise.all([
        this.cmsApi.adminListMedia(),
        this.cmsApi.adminListMediaFolders().catch(() => ['General', 'Gallery', 'Reunions', 'Concerts', 'Harvest']),
      ]);
      this.items.set(mediaData);
      if (this.pendingOpenId) {
        const match = mediaData.find((m) => m.id === this.pendingOpenId);
        if (match) {
          this.select(match);
        }
        this.pendingOpenId = null;
      }
      if (folderData && folderData.length > 0) {
        this.folders.set(folderData);
      }
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to load media files');
    } finally {
      this.loading.set(false);
    }
  }

  openNewFolder() {
    if (!this.drafts.readValue<AdminMediaDraft>('admin-media-folder')) {
      this.newFolderName = '';
    }
    this.newFolderModal.set(true);
    this.saveFolderDraft();
  }

  closeNewFolder(): void {
    this.newFolderModal.set(false);
    this.saveFolderDraft();
  }

  async createFolder() {
    const name = this.newFolderName.trim();
    if (!name) {
      this.toast.show('Please provide a folder name.');
      return;
    }
    try {
      await this.cmsApi.adminCreateMediaFolder(name);
      this.toast.show(`Folder "${name}" created.`);
      this.newFolderModal.set(false);
      this.newFolderName = '';
      this.drafts.clear('admin-media-folder');
      const updatedFolders = await this.cmsApi.adminListMediaFolders();
      this.folders.set(updatedFolders);
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to create folder');
    }
  }

  async deleteFolder(folderName: string) {
    if (folderName.toLowerCase() === 'general') {
      this.toast.show('Default General folder cannot be deleted.');
      return;
    }
    if (!confirm(`Are you sure you want to delete category "${folderName}"? Any files will be moved to "General".`)) {
      return;
    }
    try {
      await this.cmsApi.adminDeleteMediaFolder(folderName);
      this.toast.show(`Folder "${folderName}" deleted.`);
      if (this.folder() === folderName) {
        this.folder.set('all');
      }
      await this.loadMedia();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to delete folder');
    }
  }

  countFolder(f: string): number {
    return this.items().filter((m) => m.folder === f).length;
  }

  select(m: CmsMediaItem) {
    this.selected.set(m);
  }

  ngOnDestroy(): void {
    this.revokeQueuedPreviews(this.selectedFiles());
  }

  openUpload() {
    if (!this.drafts.readValue<AdminMediaDraft>('admin-media-upload')) {
      this.setQueuedFiles([]);
      this.uploadFolder.set(this.folder() !== 'all' ? this.folder() : 'General');
    }
    this.uploadError.set('');
    this.uploadModal.set(true);
    this.saveUploadDraft();
  }

  closeUpload() {
    if (this.uploading()) return;
    this.uploadError.set('');
    this.uploadModal.set(false);
    this.saveUploadDraft();
  }

  onFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.setQueuedFiles(Array.from(input.files));
    }
    input.value = '';
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.setQueuedFiles(Array.from(event.dataTransfer.files));
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
  }

  removeQueuedFile(index: number) {
    if (this.uploading()) return;
    this.selectedFiles.update((list) => {
      const target = list[index];
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return list.filter((_, i) => i !== index);
    });
    this.persistFiles();
    this.saveUploadDraft();
  }

  clearQueuedFiles() {
    if (this.uploading()) return;
    this.setQueuedFiles([]);
    this.uploadError.set('');
    this.saveUploadDraft();
  }

  async confirmUpload() {
    const entries = this.selectedFiles();
    if (entries.length === 0) {
      this.uploadError.set('Please select at least one file from your computer.');
      this.toast.show('Please select at least one file from your computer.');
      return;
    }
    this.uploading.set(true);
    this.uploadError.set('');
    try {
      let count = 0;
      for (const entry of entries) {
        const prepared = await prepareMediaUploadPayload(entry.file, { allowDocuments: true });
        await this.cmsApi.adminUploadMedia(
          prepared.dataUrl,
          prepared.name,
          prepared.mimeType,
          this.uploadFolder(),
        );
        count++;
      }
      this.toast.show(`${count} file(s) uploaded.`);
      this.setQueuedFiles([]);
      this.uploadModal.set(false);
      this.drafts.clearTransient('admin-media-files');
      this.drafts.clear('admin-media-upload');
      await this.loadMedia();
    } catch (err: any) {
      const msg = err?.message || 'Upload failed';
      this.uploadError.set(msg);
      this.toast.show(msg);
    } finally {
      this.uploading.set(false);
    }
  }

  private setQueuedFiles(files: File[]): void {
    this.revokeQueuedPreviews(this.selectedFiles());
    this.uploadError.set('');
    const next: QueuedMediaFile[] = files.map((file) => {
      const isImage = file.type.startsWith('image/') || /\.(avif|gif|heic|heif|jpe?g|png|svg|webp)$/i.test(file.name);
      return {
        file,
        name: file.name,
        sizeFormatted: formatFileSize(file.size),
        previewUrl: isImage ? URL.createObjectURL(file) : null,
        isImage,
      };
    });
    this.selectedFiles.set(next);
    this.persistFiles();
    this.missingFileCount.set(0);
    this.saveUploadDraft();
  }

  hasMissingFiles(): boolean {
    return this.selectedFiles().length === 0 && this.missingFileCount() > 0;
  }

  @HostListener('input')
  @HostListener('change')
  onFormChange(): void {
    if (this.uploadModal() || this.drafts.readValue<AdminMediaDraft>('admin-media-upload')) {
      this.saveUploadDraft();
    }
    if (this.newFolderModal() || this.drafts.readValue<AdminMediaDraft>('admin-media-folder')) {
      this.saveFolderDraft();
    }
  }

  private saveUploadDraft(): void {
    this.drafts.saveValue<AdminMediaDraft>('admin-media-upload', {
      uploadModal: this.uploadModal(),
      uploadFolder: this.uploadFolder(),
      selectedFileCount: this.selectedFiles().length || this.missingFileCount(),
    });
  }

  private saveFolderDraft(): void {
    this.drafts.saveValue<AdminMediaDraft>('admin-media-folder', {
      newFolderModal: this.newFolderModal(),
      newFolderName: this.newFolderName,
    });
  }

  private persistFiles(): void {
    this.drafts.setTransient('admin-media-files', this.selectedFiles().map((entry) => entry.file));
  }

  private revokeQueuedPreviews(entries: QueuedMediaFile[]): void {
    for (const entry of entries) {
      if (entry.previewUrl) {
        URL.revokeObjectURL(entry.previewUrl);
      }
    }
  }

  async remove(m: CmsMediaItem) {
    try {
      await this.cmsApi.adminDeleteMedia(m.id);
      this.items.update((list) => list.filter((x) => x.id !== m.id));
      this.selected.set(null);
      this.toast.show('File deleted from database and storage.');
    } catch (err: any) {
      this.toast.show(err.message || 'Delete failed');
    }
  }

  copyUrl(url: string) {
    navigator.clipboard.writeText(url).then(
      () => this.toast.show('URL copied to clipboard!'),
      () => this.toast.show('Failed to copy URL.')
    );
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = '/images/empty/image-fallback.jpg';
  }
}
