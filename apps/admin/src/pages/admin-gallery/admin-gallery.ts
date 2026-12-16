import { Component, signal, computed, inject, OnInit, DestroyRef, HostListener } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AdmConfirm } from '../../components/adm-confirm/adm-confirm';
import { ToastService } from '@astec/ui';
import { CmsApiService } from '@astec/api-client';
import type { CmsGalleryItem } from '@astec/types';
import {
  formatFileSize,
  inferMediaMimeType,
  isSupportedMediaFile,
  prepareMediaUploadPayload,
  titleFromFilename,
} from '@astec/ui';
import { AdminDraftsService } from '../../admin-drafts.service';

export interface BulkUploadEntry {
  id: string;
  file: File;
  title: string;
  isVideo: boolean;
  sizeLabel: string;
  previewUrl: string | null;
  status: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
}

interface GallerySingleUploadDraft {
  uploadModal: boolean;
  selectedFileName: string | null;
  uploadTitle: string;
  uploadCaption: string;
  uploadAlbum: string;
  uploadYear: number;
  uploadFeatured: boolean;
}

interface GalleryBulkUploadDraft {
  bulkModal: boolean;
  bulkAlbum: string;
  bulkYear: number;
  bulkFeatured: boolean;
  pendingFileCount: number;
}

@Component({
  selector: 'app-admin-gallery',
  standalone: true,
  imports: [FormsModule, AdmConfirm],
  templateUrl: './admin-gallery.html',
})
export class AdminGallery implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly cmsApi = inject(CmsApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly drafts = inject(AdminDraftsService);

  items = signal<CmsGalleryItem[]>([]);
  loading = signal(false);
  query = signal('');
  albumFilter = signal('');
  typeFilter = signal('');
  featFilter = signal('');
  selected = signal<string[]>([]);
  uploadModal = signal(this.drafts.readValue<GallerySingleUploadDraft>('admin-gallery-single-upload')?.uploadModal ?? false);
  bulkModal = signal(this.drafts.readValue<GalleryBulkUploadDraft>('admin-gallery-bulk-upload')?.bulkModal ?? false);
  confirmDelete = signal(false);
  uploading = signal(false);
  uploadError = signal<string | null>(null);
  bulkError = signal<string | null>(null);

  // Single Upload Form State
  selectedFile = signal<File | null>(null);
  selectedFilePreview = signal<string | null>(null);
  missingSingleFileName = signal<string | null>(
    this.drafts.readValue<GallerySingleUploadDraft>('admin-gallery-single-upload')?.selectedFileName ?? null,
  );
  uploadTitle = signal('');
  uploadCaption = signal('');
  uploadAlbum = signal('Annual Reunions');
  uploadYear = signal(new Date().getFullYear());
  uploadFeatured = signal(false);

  // Bulk Upload State
  bulkEntries = signal<BulkUploadEntry[]>([]);
  bulkAlbum = signal('Annual Reunions');
  bulkYear = signal(new Date().getFullYear());
  bulkFeatured = signal(false);
  bulkProgress = signal<{ current: number; total: number } | null>(null);

  pendingBulkCount = computed(
    () => this.bulkEntries().filter((entry) => entry.status !== 'done').length,
  );

  featuredCount = computed(() => this.items().filter((item) => item.featured).length);

  albums = computed(() => {
    const fromItems = [...new Set(this.items().map((g) => g.album).filter(Boolean))];
    const defaultAlbums = [
      'Annual Reunions',
      'Campus Life',
      'Sports & Culture',
      'Milestones',
      'Voices & History',
    ];
    return [...new Set([...defaultAlbums, ...fromItems])];
  });

  deleteCount = computed(() => (this.confirmDelete() ? this.selected().length : 0));

  totalStorage = computed(() => {
    return this.items().reduce((acc, item) => {
      const match = item.size?.match(/([\d.]+)\s*(MB|KB|GB)/i);
      if (!match) return acc;
      const num = parseFloat(match[1]);
      const unit = match[2].toUpperCase();
      if (unit === 'GB') return acc + num * 1024;
      if (unit === 'KB') return acc + num / 1024;
      return acc + num;
    }, 0);
  });

  storageFormatted = computed(() => {
    const mb = this.totalStorage();
    if (mb > 1024) return `${(mb / 1024).toFixed(1)} GB`;
    return `${mb.toFixed(1)} MB`;
  });

  filtered = computed(() => {
    const q = this.query().toLowerCase();
    const a = this.albumFilter();
    const t = this.typeFilter();
    const f = this.featFilter();
    return this.items().filter((item) => {
      const caption = item.caption || item.description || '';
      const kind = item.type || item.mediaType || 'photo';
      const mq =
        !q || item.title.toLowerCase().includes(q) || caption.toLowerCase().includes(q);
      const ma = !a || item.album === a;
      const mt = !t || kind === t;
      const mf = f === '' || (f === 'true' ? item.featured : !item.featured);
      return mq && ma && mt && mf;
    });
  });

  constructor() {
    const singleDraft = this.drafts.readValue<GallerySingleUploadDraft>('admin-gallery-single-upload');
    if (singleDraft) {
      this.uploadTitle.set(singleDraft.uploadTitle);
      this.uploadCaption.set(singleDraft.uploadCaption);
      this.uploadAlbum.set(singleDraft.uploadAlbum);
      this.uploadYear.set(singleDraft.uploadYear);
      this.uploadFeatured.set(singleDraft.uploadFeatured);
    }
    const bulkDraft = this.drafts.readValue<GalleryBulkUploadDraft>('admin-gallery-bulk-upload');
    if (bulkDraft) {
      this.bulkAlbum.set(bulkDraft.bulkAlbum);
      this.bulkYear.set(bulkDraft.bulkYear);
      this.bulkFeatured.set(bulkDraft.bulkFeatured);
    }
    const file = this.drafts.readTransient<File>('admin-gallery-single-file');
    if (file) {
      this.selectedFile.set(file);
      this.missingSingleFileName.set(null);
      if (inferMediaMimeType(file).startsWith('image/')) {
        this.selectedFilePreview.set(URL.createObjectURL(file));
      }
    }
    this.restoreBulkEntries();
    this.destroyRef.onDestroy(() => {
      this.revokePreview(this.selectedFilePreview());
      this.revokeBulkPreviews(this.bulkEntries());
    });
  }

  ngOnInit() {
    void this.loadGallery();
    this.route.queryParams.subscribe((params) => {
      if (typeof params['q'] === 'string') {
        this.query.set(params['q']);
      }
    });
  }

  async loadGallery() {
    this.loading.set(true);
    try {
      const data = await this.cmsApi.adminListGallery();
      this.items.set(data);
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to load gallery items');
    } finally {
      this.loading.set(false);
    }
  }

  itemType(item: CmsGalleryItem): 'photo' | 'video' {
    return (item.type || item.mediaType) === 'video' ? 'video' : 'photo';
  }

  toggleSelect(id: string) {
    this.selected.update((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  allSelected = computed(() => {
    const list = this.filtered();
    return list.length > 0 && list.every((item) => this.selected().includes(item.id));
  });

  toggleSelectAll(checked: boolean): void {
    if (checked) {
      this.selected.set(this.filtered().map((item) => item.id));
    } else {
      this.selected.set([]);
    }
  }

  async bulkFeature() {
    const sel = this.selected();
    if (sel.length === 0) return;
    try {
      await Promise.all(sel.map((id) => this.cmsApi.updateGalleryItem(id, { featured: true })));
      this.toast.show(`${sel.length} item(s) featured.`);
      this.selected.set([]);
      await this.loadGallery();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to update items');
    }
  }

  bulkDelete() {
    if (this.selected().length === 0) return;
    this.confirmDelete.set(true);
  }

  async doBulkDelete() {
    const sel = this.selected();
    this.confirmDelete.set(false);
    try {
      await Promise.all(sel.map((id) => this.cmsApi.deleteGalleryItem(id)));
      this.toast.show(`${sel.length} item(s) deleted.`);
      this.selected.set([]);
      await this.loadGallery();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to delete items');
    }
  }

  openSingleUpload() {
    if (!this.drafts.readValue<GallerySingleUploadDraft>('admin-gallery-single-upload')) {
      this.resetUploadForm();
    }
    this.uploadModal.set(true);
    this.saveSingleUploadDraft(true);
  }

  closeSingleUpload() {
    if (this.uploading()) return;
    this.uploadModal.set(false);
    this.saveSingleUploadDraft();
  }

  openBulkUpload() {
    if (!this.drafts.readValue<GalleryBulkUploadDraft>('admin-gallery-bulk-upload')) {
      this.clearBulkEntries();
    }
    this.bulkProgress.set(null);
    this.bulkError.set(null);
    this.bulkModal.set(true);
    this.saveBulkUploadDraft(true);
  }

  closeBulkUpload() {
    if (this.uploading()) return;
    this.bulkModal.set(false);
    this.bulkProgress.set(null);
    this.saveBulkUploadDraft(false);
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.setSingleFile(input.files[0]);
    }
    input.value = '';
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    if (event.dataTransfer?.files && event.dataTransfer.files[0]) {
      this.setSingleFile(event.dataTransfer.files[0]);
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
  }

  private setSingleFile(file: File) {
    if (!isSupportedMediaFile(file)) {
      const msg = `Unsupported file "${file.name}". Choose an image or video file.`;
      this.uploadError.set(msg);
      this.toast.show(msg);
      return;
    }
    this.uploadError.set(null);
    this.revokePreview(this.selectedFilePreview());
    this.selectedFile.set(file);
    this.missingSingleFileName.set(null);
    this.drafts.setTransient('admin-gallery-single-file', file);
    if (!this.uploadTitle()) {
      this.uploadTitle.set(titleFromFilename(file.name));
    }
    const mime = inferMediaMimeType(file);
    if (mime.startsWith('image/')) {
      this.selectedFilePreview.set(URL.createObjectURL(file));
    } else {
      this.selectedFilePreview.set(null);
    }
    this.saveSingleUploadDraft();
  }

  async confirmUpload() {
    const file = this.selectedFile();
    if (!file) {
      this.toast.show('Please select an image or video file to upload.');
      return;
    }
    this.uploadError.set(null);
    this.uploading.set(true);
    try {
      await this.uploadGalleryEntry(file, {
        title: this.uploadTitle().trim() || titleFromFilename(file.name),
        caption: this.uploadCaption().trim() || null,
        album: this.uploadAlbum() || 'Annual Reunions',
        year: Number(this.uploadYear()) || new Date().getFullYear(),
        featured: this.uploadFeatured(),
      });

      this.toast.show('Media uploaded successfully to gallery.');
      this.uploadModal.set(false);
      this.resetUploadForm();
      await this.loadGallery();
    } catch (err: any) {
      const message = err?.message || 'Upload failed';
      this.uploadError.set(message);
      this.toast.show(message);
    } finally {
      this.uploading.set(false);
    }
  }

  onBulkFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.appendBulkFiles(input.files);
    }
    input.value = '';
  }

  onBulkDrop(event: DragEvent) {
    event.preventDefault();
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.appendBulkFiles(event.dataTransfer.files);
    }
  }

  private appendBulkFiles(fileList: FileList) {
    const existing = this.bulkEntries();
    const seen = new Set(existing.map((e) => e.id));
    const additions: BulkUploadEntry[] = [];
    let skipped = 0;

    for (const file of Array.from(fileList)) {
      if (!isSupportedMediaFile(file)) {
        skipped++;
        continue;
      }
      const id = `${file.name}:${file.size}:${file.lastModified}`;
      if (seen.has(id)) continue;
      seen.add(id);

      const mime = inferMediaMimeType(file);
      const isVideo = mime.startsWith('video/');
      additions.push({
        id,
        file,
        title: titleFromFilename(file.name),
        isVideo,
        sizeLabel: formatFileSize(file.size),
        previewUrl: !isVideo ? URL.createObjectURL(file) : null,
        status: 'pending',
      });
    }

    if (skipped > 0) {
      this.toast.show(`Skipped ${skipped} unsupported file(s). Only images and videos are supported.`);
    }
    if (additions.length > 0) {
      this.bulkEntries.update((list) => [...list, ...additions]);
      this.persistBulkEntries();
      this.saveBulkUploadDraft();
    }
  }

  updateBulkTitle(id: string, title: string) {
    this.bulkEntries.update((list) =>
      list.map((entry) => (entry.id === id ? { ...entry, title } : entry)),
    );
    this.persistBulkEntries();
  }

  removeBulkEntry(id: string) {
    if (this.uploading()) return;
    const target = this.bulkEntries().find((e) => e.id === id);
    if (target) this.revokePreview(target.previewUrl);
    this.bulkEntries.update((list) => list.filter((e) => e.id !== id));
    this.persistBulkEntries();
    this.saveBulkUploadDraft();
  }

  clearBulkEntries() {
    if (this.uploading()) return;
    this.revokeBulkPreviews(this.bulkEntries());
    this.bulkEntries.set([]);
    this.drafts.clearTransient('admin-gallery-bulk-files');
    this.saveBulkUploadDraft();
  }

  async confirmBulkUpload() {
    const queue = this.bulkEntries().filter((e) => e.status !== 'done');
    if (queue.length === 0) {
      this.toast.show('Please choose at least one image or video file to upload.');
      return;
    }

    this.uploading.set(true);
    this.bulkError.set(null);
    this.bulkProgress.set({ current: 0, total: queue.length });

    let succeeded = 0;
    let failed = 0;
    let firstError = '';

    try {
      for (let i = 0; i < queue.length; i++) {
        const entry = queue[i];
        this.bulkProgress.set({ current: i + 1, total: queue.length });
        this.setBulkEntryStatus(entry.id, 'uploading');

        try {
          await this.uploadGalleryEntry(entry.file, {
            title: entry.title.trim() || titleFromFilename(entry.file.name),
            album: this.bulkAlbum() || 'Annual Reunions',
            year: Number(this.bulkYear()) || new Date().getFullYear(),
            featured: this.bulkFeatured(),
          });
          this.setBulkEntryStatus(entry.id, 'done');
          succeeded++;
        } catch (err: any) {
          const message = err?.message || 'Upload failed';
          if (!firstError) firstError = message;
          this.setBulkEntryStatus(entry.id, 'error', message);
          failed++;
        }
      }

      if (succeeded > 0) {
        await this.loadGallery();
      }

      if (failed === 0) {
        this.toast.show(`${succeeded} file(s) uploaded successfully to gallery.`);
        this.bulkModal.set(false);
        this.clearBulkEntries();
        this.drafts.clear('admin-gallery-bulk-upload');
      } else if (succeeded > 0) {
        const msg = `Uploaded ${succeeded} file(s); ${failed} failed (${firstError}). Retry the remaining items.`;
        this.bulkError.set(msg);
        this.toast.show(msg);
      } else {
        const msg = firstError || 'Bulk upload failed.';
        this.bulkError.set(msg);
        this.toast.show(msg);
      }
    } finally {
      this.uploading.set(false);
      this.bulkProgress.set(null);
    }
  }

  private setBulkEntryStatus(
    id: string,
    status: BulkUploadEntry['status'],
    error?: string,
  ) {
    this.bulkEntries.update((list) =>
      list.map((entry) => (entry.id === id ? { ...entry, status, error } : entry)),
    );
    this.persistBulkEntries();
    this.saveBulkUploadDraft();
  }

  private async uploadGalleryEntry(
    file: File,
    meta: { title: string; caption?: string | null; album: string; year: number; featured: boolean },
  ): Promise<CmsGalleryItem> {
    const prepared = await prepareMediaUploadPayload(file);
    const media = await this.cmsApi.adminUploadMedia(
      prepared.dataUrl,
      prepared.name,
      prepared.mimeType,
      'gallery',
    );
    const isVideo = prepared.mimeType.startsWith('video/');
    const caption = meta.caption?.trim() || null;

    try {
      return await this.cmsApi.createGalleryItem({
        title: meta.title.trim() || titleFromFilename(file.name),
        caption,
        description: caption,
        album: meta.album || 'Annual Reunions',
        year: Number(meta.year) || new Date().getFullYear(),
        type: isVideo ? 'video' : 'photo',
        mediaType: isVideo ? 'video' : 'photo',
        url: media.url,
        thumb: media.url,
        size: media.size || prepared.sizeFormatted,
        featured: meta.featured,
        sortOrder: 0,
      });
    } catch (err) {
      // Avoid orphaned storage objects / media records if gallery metadata insert fails
      await this.cmsApi.adminDeleteMedia(media.id).catch(() => {});
      throw err;
    }
  }

  private resetUploadForm() {
    this.revokePreview(this.selectedFilePreview());
    this.selectedFile.set(null);
    this.selectedFilePreview.set(null);
    this.uploadTitle.set('');
    this.uploadCaption.set('');
    this.uploadFeatured.set(false);
    this.uploadError.set(null);
    this.drafts.clearTransient('admin-gallery-single-file');
    this.drafts.clear('admin-gallery-single-upload');
    this.missingSingleFileName.set(null);
  }

  @HostListener('input')
  @HostListener('change')
  onUploadFormChange(): void {
    if (this.uploadModal() || this.drafts.readValue<GallerySingleUploadDraft>('admin-gallery-single-upload')) {
      this.saveSingleUploadDraft();
    }
    if (this.bulkModal() || this.drafts.readValue<GalleryBulkUploadDraft>('admin-gallery-bulk-upload')) {
      this.saveBulkUploadDraft();
    }
  }

  private saveSingleUploadDraft(open = this.uploadModal()): void {
    this.drafts.saveValue<GallerySingleUploadDraft>('admin-gallery-single-upload', {
      uploadModal: open,
      selectedFileName: this.selectedFile()?.name ?? this.missingSingleFileName(),
      uploadTitle: this.uploadTitle(),
      uploadCaption: this.uploadCaption(),
      uploadAlbum: this.uploadAlbum(),
      uploadYear: this.uploadYear(),
      uploadFeatured: this.uploadFeatured(),
    });
  }

  hasMissingBulkFiles(): boolean {
    const saved = this.drafts.readValue<GalleryBulkUploadDraft>('admin-gallery-bulk-upload');
    return this.bulkEntries().length === 0 && (saved?.pendingFileCount ?? 0) > 0;
  }

  private saveBulkUploadDraft(open = this.bulkModal()): void {
    this.drafts.saveValue<GalleryBulkUploadDraft>('admin-gallery-bulk-upload', {
      bulkModal: open,
      bulkAlbum: this.bulkAlbum(),
      bulkYear: this.bulkYear(),
      bulkFeatured: this.bulkFeatured(),
      pendingFileCount: this.bulkEntries().length,
    });
  }

  private persistBulkEntries(): void {
    this.drafts.setTransient('admin-gallery-bulk-files', this.bulkEntries());
  }

  private restoreBulkEntries(): void {
    const entries = this.drafts.readTransient<BulkUploadEntry[]>('admin-gallery-bulk-files');
    if (!entries) return;
    this.bulkEntries.set(entries.map((entry) => ({
      ...entry,
      previewUrl: entry.isVideo ? null : URL.createObjectURL(entry.file),
      status: entry.status === 'uploading' ? 'pending' : entry.status,
    })));
  }

  private revokePreview(url: string | null) {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }

  private revokeBulkPreviews(entries: BulkUploadEntry[]) {
    for (const entry of entries) {
      this.revokePreview(entry.previewUrl);
    }
  }

  onThumbError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = '/images/empty/image-fallback.jpg';
  }
}
