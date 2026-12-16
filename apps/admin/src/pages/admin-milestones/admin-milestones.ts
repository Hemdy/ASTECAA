import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CmsApiService } from '@astec/api-client';
import type { CmsTimelineMilestone } from '@astec/types';
import { AdmImageUpload, ToastService } from '@astec/ui';
import type { PreparedMediaPayload } from '@astec/ui';
import { AdmConfirm } from '../../components/adm-confirm/adm-confirm';

interface MilestoneForm {
  year: number;
  title: string;
  story: string;
  imageUrl: string;
}

@Component({
  selector: 'app-admin-milestones',
  standalone: true,
  imports: [FormsModule, AdmImageUpload, AdmConfirm],
  templateUrl: './admin-milestones.html',
})
export class AdminMilestones implements OnInit {
  private readonly cmsApi = inject(CmsApiService);
  private readonly toast = inject(ToastService);

  readonly milestones = signal<CmsTimelineMilestone[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly formOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly pendingDelete = signal<CmsTimelineMilestone | null>(null);
  readonly deleting = signal(false);

  form: MilestoneForm = this.emptyForm();

  readonly uploadMedia = async (payload: PreparedMediaPayload, folder: string): Promise<string> => {
    const result = await this.cmsApi.adminUploadMedia(
      payload.dataUrl,
      payload.name,
      payload.mimeType,
      folder,
    );
    return result.url;
  };

  ngOnInit(): void {
    void this.loadMilestones();
  }

  async loadMilestones(): Promise<void> {
    this.loading.set(true);
    try {
      const items = await this.cmsApi.getTimeline();
      this.milestones.set([...items].sort((a, b) => a.year - b.year || (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
    } catch (error: unknown) {
      this.toast.show(error instanceof Error ? error.message : 'Could not load historical milestones.');
    } finally {
      this.loading.set(false);
    }
  }

  startAdding(): void {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.formOpen.set(true);
  }

  edit(item: CmsTimelineMilestone): void {
    this.editingId.set(item.id);
    this.form = {
      year: item.year,
      title: item.title,
      story: item.story || item.description || '',
      imageUrl: item.imageUrl || item.image || item.url || '',
    };
    this.formOpen.set(true);
  }

  cancelEdit(): void {
    this.formOpen.set(false);
    this.editingId.set(null);
    this.form = this.emptyForm();
  }

  async save(): Promise<void> {
    if (this.saving()) return;

    const year = Number(this.form.year);
    const title = this.form.title.trim();
    const story = this.form.story.trim();
    if (!Number.isInteger(year) || year < 1 || year > 9999 || !title || !story) {
      this.toast.show('Enter a valid year, title, and description before saving.');
      return;
    }

    const payload = {
      year,
      title,
      story,
      imageUrl: this.form.imageUrl.trim(),
      sortOrder: this.milestones().find((item) => item.id === this.editingId())?.sortOrder
        ?? this.milestones().length + 1,
    };

    this.saving.set(true);
    try {
      const editingId = this.editingId();
      if (editingId) {
        await this.cmsApi.updateMilestone(editingId, payload);
      } else {
        await this.cmsApi.createMilestone(payload);
      }
      this.toast.show(editingId ? 'Historical milestone updated.' : 'Historical milestone added.');
      this.cancelEdit();
      await this.loadMilestones();
    } catch (error: unknown) {
      this.toast.show(error instanceof Error ? error.message : 'Could not save the historical milestone.');
    } finally {
      this.saving.set(false);
    }
  }

  async deletePending(): Promise<void> {
    const item = this.pendingDelete();
    if (!item || this.deleting()) return;

    this.deleting.set(true);
    try {
      await this.cmsApi.deleteMilestone(item.id);
      this.milestones.update((items) => items.filter((milestone) => milestone.id !== item.id));
      this.toast.show('Historical milestone deleted.');
      this.pendingDelete.set(null);
    } catch (error: unknown) {
      this.toast.show(error instanceof Error ? error.message : 'Could not delete the historical milestone.');
    } finally {
      this.deleting.set(false);
    }
  }

  private emptyForm(): MilestoneForm {
    return {
      year: new Date().getFullYear(),
      title: '',
      story: '',
      imageUrl: '',
    };
  }
}
