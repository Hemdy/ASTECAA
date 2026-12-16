import { Component, signal, inject, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AdmModal } from '../../components/adm-modal/adm-modal';
import { AdmFormDraft } from '../../components/adm-form-draft';
import { ToastService } from '@astec/ui';
import { CmsApiService } from '@astec/api-client';
import type { CmsAnnouncement } from '@astec/types';
import { AdminDraftsService } from '../../admin-drafts.service';
import type { AdminDraftContext } from '../../admin-drafts.service';

@Component({
  selector: 'app-admin-announcements',
  standalone: true,
  imports: [FormsModule, AdmModal, AdmFormDraft],
  templateUrl: './admin-announcements.html',
})
export class AdminAnnouncements implements OnInit {
  private route = inject(ActivatedRoute);
  private cmsApi = inject(CmsApiService);
  private toast = inject(ToastService);
  private drafts = inject(AdminDraftsService);

  items = signal<CmsAnnouncement[]>([]);
  loading = signal(false);
  showModal = signal(this.drafts.read('admin-announcements')?.open ?? false);
  editing = signal(false);
  private pendingOpenId: string | null = null;

  form: Partial<CmsAnnouncement> = {
    title: '',
    body: '',
    date: new Date().toISOString().slice(0, 10),
    channel: 'site',
    pinned: false,
    status: 'published',
  };

  ngOnInit() {
    const draft = this.drafts.read('admin-announcements');
    if (draft?.open) {
      this.editing.set(draft.context['mode'] === 'edit');
      const id = draft.context['id'];
      if (typeof id === 'string') this.form = { ...this.form, id };
    }
    void this.loadAnnouncements();
    this.route.queryParams.subscribe((params) => {
      if (params['action'] === 'new') {
        this.openCreate();
      }
      const openId = typeof params['openId'] === 'string' ? params['openId'] : null;
      this.pendingOpenId = openId;
      if (openId) {
        const match = this.items().find((a) => a.id === openId);
        if (match) {
          this.edit(match);
          this.pendingOpenId = null;
        }
      }
    });
  }

  async loadAnnouncements() {
    this.loading.set(true);
    try {
      const list = await this.cmsApi.adminListAnnouncements();
      this.items.set(list);
      if (this.pendingOpenId) {
        const match = list.find((a) => a.id === this.pendingOpenId);
        if (match) {
          this.edit(match);
        }
        this.pendingOpenId = null;
      }
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to load announcements');
    } finally {
      this.loading.set(false);
    }
  }

  shortDate(d?: string | null): string {
    if (!d) return 'Draft';
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  channelLabel(ch?: string | null): string {
    switch (ch) {
      case 'email':
        return 'Email newsletter';
      case 'push':
        return 'Push notification';
      default:
        return 'Website';
    }
  }

  openCreate() {
    const draft = this.drafts.read('admin-announcements');
    if (draft?.context['mode'] === 'create' && draft.fields.length > 0) {
      this.editing.set(false);
      this.drafts.activate('admin-announcements', this.draftContext());
      this.showModal.set(true);
      return;
    }
    this.editing.set(false);
    this.form = {
      title: '',
      body: '',
      date: new Date().toISOString().slice(0, 10),
      channel: 'site',
      pinned: false,
      status: 'published',
    };
    this.drafts.activate('admin-announcements', this.draftContext(), true);
    this.showModal.set(true);
  }

  edit(a: CmsAnnouncement) {
    const draft = this.drafts.read('admin-announcements');
    if (draft?.context['mode'] === 'edit' && draft.context['id'] === a.id && draft.fields.length > 0) {
      this.editing.set(true);
      this.form = { ...this.form, id: a.id };
      this.drafts.activate('admin-announcements', this.draftContext());
      this.showModal.set(true);
      return;
    }
    this.editing.set(true);
    this.form = { ...a };
    this.drafts.activate('admin-announcements', this.draftContext(), true);
    this.showModal.set(true);
  }

  draftContext(): AdminDraftContext {
    return { mode: this.editing() ? 'edit' : 'create', id: this.form.id ?? null };
  }

  closeForm(): void {
    this.drafts.close('admin-announcements', this.draftContext());
    this.showModal.set(false);
  }

  async save() {
    if (!this.form.title?.trim()) {
      this.toast.show('Please provide a title.');
      return;
    }
    try {
      if (this.editing() && this.form.id) {
        await this.cmsApi.updateAnnouncement(this.form.id, this.form);
        this.toast.show('Announcement updated.');
      } else {
        await this.cmsApi.createAnnouncement(this.form);
        this.toast.show('Announcement published.');
      }
      this.showModal.set(false);
      this.drafts.clear('admin-announcements');
      await this.loadAnnouncements();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to save announcement');
    }
  }

  async togglePin(a: CmsAnnouncement) {
    try {
      await this.cmsApi.updateAnnouncement(a.id, { pinned: !a.pinned });
      this.toast.show(a.pinned ? 'Announcement unpinned.' : 'Announcement pinned to top.');
      await this.loadAnnouncements();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to toggle pin');
    }
  }

  async remove(a: CmsAnnouncement) {
    try {
      await this.cmsApi.deleteAnnouncement(a.id);
      this.toast.show('Announcement deleted.');
      await this.loadAnnouncements();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to delete announcement');
    }
  }
}
