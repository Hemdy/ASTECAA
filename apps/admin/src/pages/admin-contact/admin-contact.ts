import { Component, signal, computed, inject, OnInit, HostListener } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ToastService } from '@astec/ui';
import { CmsApiService, DashboardApiService } from '@astec/api-client';
import type { ContactSubmission } from '@astec/types';
import { AdminDraftsService } from '../../admin-drafts.service';

interface ContactReplyDraft {
  replyText: string;
  selectedId: string | null;
}

@Component({
  selector: 'app-admin-contact',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-contact.html',
  styleUrl: './admin-contact.css',
})
export class AdminContact implements OnInit {
  private route = inject(ActivatedRoute);
  private cmsApi = inject(CmsApiService);
  private toast = inject(ToastService);
  private dashboardApi = inject(DashboardApiService);
  private drafts = inject(AdminDraftsService);

  messages = signal<ContactSubmission[]>([]);
  loading = signal(false);
  tab = signal<'all' | 'new' | 'read' | 'replied' | 'closed'>('all');
  selected = signal<ContactSubmission | null>(null);
  replyText = this.drafts.readValue<ContactReplyDraft>('admin-contact-reply')?.replyText ?? '';
  private pendingOpenId: string | null = null;

  filtered = computed(() => {
    const t = this.tab();
    return t === 'all' ? this.messages() : this.messages().filter((m) => m.status === t);
  });

  ngOnInit() {
    void this.loadMessages();
    this.route.queryParams.subscribe((params) => {
      const openId = typeof params['openId'] === 'string' ? params['openId'] : null;
      this.pendingOpenId = openId;
      if (openId) {
        const match = this.messages().find((m) => m.id === openId);
        if (match) {
          this.tab.set('all');
          void this.select(match);
          this.pendingOpenId = null;
        }
      }
    });
  }

  async loadMessages() {
    this.loading.set(true);
    try {
      const data = await this.cmsApi.adminListContact();
      this.messages.set(data);
      const savedDraft = this.drafts.readValue<ContactReplyDraft>('admin-contact-reply');
      if (savedDraft?.selectedId) {
        const selected = data.find((message) => message.id === savedDraft.selectedId);
        if (selected) this.selected.set(selected);
      }
      if (!this.selected() && this.pendingOpenId) {
        const match = data.find((m) => m.id === this.pendingOpenId);
        if (match) {
          this.tab.set('all');
          void this.select(match);
        }
        this.pendingOpenId = null;
      } else if (this.selected()) {
        const updated = data.find((m) => m.id === this.selected()!.id);
        if (updated) this.selected.set(updated);
      }
      void this.dashboardApi.refreshSidebarCounts();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to load contact messages');
    } finally {
      this.loading.set(false);
    }
  }

  countStatus(s: string): number {
    return this.messages().filter((m) => m.status === s).length;
  }

  shortDate(iso: string): string {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  async select(m: ContactSubmission) {
    this.selected.set(m);
    this.replyText = '';
    this.saveReplyDraft();
    if (m.status === 'new') {
      try {
        const updated = await this.cmsApi.adminUpdateContactStatus(m.id, 'read');
        this.messages.update((list) => list.map((x) => (x.id === m.id ? updated : x)));
        this.selected.set(updated);
        void this.dashboardApi.refreshSidebarCounts(true);
      } catch {}
    }
  }

  async markRead(m: ContactSubmission) {
    try {
      const updated = await this.cmsApi.adminUpdateContactStatus(m.id, 'read');
      this.messages.update((list) => list.map((x) => (x.id === m.id ? updated : x)));
      this.selected.set(updated);
      this.toast.show('Marked as read.');
      void this.dashboardApi.refreshSidebarCounts(true);
    } catch (err: any) {
      this.toast.show(err.message || 'Action failed');
    }
  }

  async sendReply(m: ContactSubmission) {
    const text = this.replyText.trim();
    if (!text) {
      this.toast.show('Please write a reply first.');
      return;
    }
    try {
      const updated = await this.cmsApi.adminReplyContact(m.id, text);
      this.messages.update((list) => list.map((x) => (x.id === m.id ? updated : x)));
      this.selected.set(updated);
      this.toast.show(`Reply saved and sent to ${m.name}.`);
      this.replyText = '';
      this.drafts.clear('admin-contact-reply');
      void this.dashboardApi.refreshSidebarCounts(true);
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to send reply');
    }
  }

  async markClosed(m: ContactSubmission) {
    try {
      const updated = await this.cmsApi.adminUpdateContactStatus(m.id, 'closed');
      this.messages.update((list) => list.map((x) => (x.id === m.id ? updated : x)));
      this.selected.set(updated);
      this.toast.show('Ticket closed.');
      void this.dashboardApi.refreshSidebarCounts(true);
    } catch (err: any) {
      this.toast.show(err.message || 'Action failed');
    }
  }

  @HostListener('input')
  @HostListener('change')
  saveReplyDraft(): void {
    this.drafts.saveValue<ContactReplyDraft>('admin-contact-reply', {
      replyText: this.replyText,
      selectedId: this.selected()?.id ?? null,
    });
  }
}
