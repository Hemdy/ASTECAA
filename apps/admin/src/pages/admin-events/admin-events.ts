import { Component, signal, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AdmModal } from '../../components/adm-modal/adm-modal';
import { AdmConfirm } from '../../components/adm-confirm/adm-confirm';
import { AdmFormDraft } from '../../components/adm-form-draft';
import { AdmImageUpload, ToastService } from '@astec/ui';
import type { PreparedMediaPayload } from '@astec/ui';
import { ApiRequestError, CmsApiService, EventsApiService, DashboardApiService } from '@astec/api-client';
import type { CmsEvent, EventInput, EventStatus } from '@astec/types';
import { AdminDraftsService } from '../../admin-drafts.service';
import type { AdminDraftContext } from '../../admin-drafts.service';

interface EventEditor {
  title: string;
  subtitle: string;
  description: string;
  longDescription: string;
  date: string;
  endDate: string;
  time: string;
  venue: string;
  city: string;
  category: string;
  capacity: number | null;
  status: EventStatus;
  featured: boolean;
  poster: string;
  banner: string;
  galleryText: string;
  organizer: string;
  organizerRole: string;
  organizerPhoto: string;
  tagsText: string;
}

const blankEditor = (): EventEditor => ({
  title: '',
  subtitle: '',
  description: '',
  longDescription: '',
  date: '',
  endDate: '',
  time: '',
  venue: '',
  city: '',
  category: 'Reunion',
  capacity: 200,
  status: 'draft',
  featured: false,
  poster: '',
  banner: '',
  galleryText: '',
  organizer: '',
  organizerRole: '',
  organizerPhoto: '',
  tagsText: '',
});

@Component({
  selector: 'app-admin-events',
  standalone: true,
  imports: [FormsModule, AdmModal, AdmConfirm, AdmImageUpload, AdmFormDraft],
  templateUrl: './admin-events.html',
})
export class AdminEvents {
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private cmsApi = inject(CmsApiService);
  private eventsApi = inject(EventsApiService);
  private dashboardApi = inject(DashboardApiService);
  private drafts = inject(AdminDraftsService);

  events = signal<CmsEvent[]>([]);
  loading = signal(true);
  saving = signal(false);
  query = signal('');
  statusFilter = signal('');
  catFilter = signal('');
  view = signal<'list' | 'calendar'>('list');
  showModal = signal(this.drafts.read('admin-events')?.open ?? false);
  editing = signal(false);
  deleteTarget = signal<CmsEvent | null>(null);
  private pendingOpenId: string | null = null;

  readonly uploadMedia = async (payload: PreparedMediaPayload, folder: string): Promise<string> => {
    const result = await this.cmsApi.adminUploadMedia(
      payload.dataUrl,
      payload.name,
      payload.mimeType,
      folder,
    );
    return result.url;
  };

  selectedIds = signal<string[]>([]);
  allSelected = computed(() => {
    const list = this.filtered();
    return list.length > 0 && list.every((e) => this.selectedIds().includes(e.id));
  });

  toggleSelectAll(checked: boolean): void {
    if (checked) {
      this.selectedIds.set(this.filtered().map((e) => e.id));
    } else {
      this.selectedIds.set([]);
    }
  }

  toggleSelect(id: string): void {
    this.selectedIds.update((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    );
  }

  isSelected(id: string): boolean {
    return this.selectedIds().includes(id);
  }

  async batchDelete(): Promise<void> {
    const count = this.selectedIds().length;
    if (count === 0) return;
    if (!confirm(`Are you sure you want to delete ${count} selected event(s)?`)) return;
    for (const id of this.selectedIds()) {
      try {
        await this.eventsApi.delete(id);
      } catch {}
    }
    this.selectedIds.set([]);
    this.toast.show(`${count} event(s) deleted.`);
    await this.load();
  }

  categories = computed(() => [
    ...new Set([
      'Reunion',
      'Networking',
      'AGM',
      'Fundraiser',
      'Sports',
      'Mentorship',
      ...this.events().map((event) => event.category),
    ]),
  ]);
  weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  calMonth = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  form = blankEditor();
  fieldErrors = signal<Record<string, string>>({});
  submitError = signal('');
  private editingId: string | null = null;

  filtered = computed(() => {
    const q = this.query().toLowerCase();
    const status = this.statusFilter();
    const category = this.catFilter();
    return this.events().filter((event) => {
      const matchesQuery =
        !q || event.title.toLowerCase().includes(q) || event.venue.toLowerCase().includes(q);
      return (
        matchesQuery &&
        (!status || event.status === status) &&
        (!category || event.category === category)
      );
    });
  });

  monthLabel = computed(() =>
    this.calMonth().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  );

  calendarCells = computed(() => {
    const month = this.calMonth();
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const first = new Date(year, monthIndex, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const events = this.events();
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(year, monthIndex, index - startDay + 1);
      const inMonth = date.getMonth() === monthIndex;
      return {
        key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
        day: date.getDate(),
        inMonth,
        isToday: date.toDateString() === new Date().toDateString(),
        events: inMonth ? events.filter((event) => event.date === isoDate(date)) : [],
      };
    });
  });

  constructor() {
    const draft = this.drafts.read('admin-events');
    if (draft?.open) {
      this.editing.set(draft.context['mode'] === 'edit');
      this.editingId = typeof draft.context['id'] === 'string' ? draft.context['id'] : null;
    }
    void this.load();
    this.route.queryParams.subscribe((params) => {
      if (params['action'] === 'new') {
        this.openCreate();
      }
      if (typeof params['q'] === 'string') {
        this.query.set(params['q']);
        if (params['q']) {
          this.view.set('list');
        }
      }
      const openId = typeof params['openId'] === 'string' ? params['openId'] : null;
      this.pendingOpenId = openId;
      if (openId) {
        const match = this.events().find((e) => e.id === openId);
        if (match) {
          this.openEdit(match);
          this.pendingOpenId = null;
        }
      }
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const list = await this.eventsApi.listAdmin();
      this.events.set(list);
      if (this.pendingOpenId) {
        const match = list.find((e) => e.id === this.pendingOpenId);
        if (match) {
          this.openEdit(match);
        }
        this.pendingOpenId = null;
      }
      void this.dashboardApi.refreshSidebarCounts();
    } catch (error) {
      this.toast.show(errorMessage(error, 'Could not load events.'));
    } finally {
      this.loading.set(false);
    }
  }

  prevMonth(): void {
    this.calMonth.update((date) => new Date(date.getFullYear(), date.getMonth() - 1, 1));
  }

  nextMonth(): void {
    this.calMonth.update((date) => new Date(date.getFullYear(), date.getMonth() + 1, 1));
  }

  shortDate(value: string): string {
    return new Date(`${value}T00:00:00`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  pct(event: CmsEvent): number {
    return Math.min(100, Math.round((event.registered / event.capacity) * 100));
  }

  openCreate(): void {
    this.fieldErrors.set({});
    this.submitError.set('');
    const draft = this.drafts.read('admin-events');
    if (draft?.context['mode'] === 'create' && draft.fields.length > 0) {
      this.editing.set(false);
      this.editingId = null;
      this.drafts.activate('admin-events', this.draftContext());
      this.showModal.set(true);
      return;
    }
    this.editing.set(false);
    this.editingId = null;
    this.form = blankEditor();
    this.subtitleManuallyEdited = false;
    this.lastSuggestedSubtitle = '';
    this.drafts.activate('admin-events', this.draftContext(), true);
    this.showModal.set(true);
  }

  openEdit(event: CmsEvent): void {
    this.fieldErrors.set({});
    this.submitError.set('');
    const draft = this.drafts.read('admin-events');
    if (draft?.context['mode'] === 'edit' && draft.context['id'] === event.id && draft.fields.length > 0) {
      this.editing.set(true);
      this.editingId = event.id;
      this.drafts.activate('admin-events', this.draftContext());
      this.showModal.set(true);
      return;
    }
    this.editing.set(true);
    this.editingId = event.id;
    this.form = {
      title: event.title,
      subtitle: event.subtitle,
      description: event.description,
      longDescription: event.longDescription,
      date: event.date,
      endDate: event.endDate ?? event.date,
      time: toTimeInput(event.time),
      venue: event.venue,
      city: event.city,
      category: event.category,
      capacity: event.capacity,
      status: event.status,
      featured: event.featured,
      poster: event.poster,
      banner: event.banner,
      galleryText: event.gallery.join('\n'),
      organizer: event.organizer,
      organizerRole: event.organizerRole,
      organizerPhoto: event.organizerPhoto,
      tagsText: event.tags.join(', '),
    };
    this.subtitleManuallyEdited = Boolean(event.subtitle);
    this.lastSuggestedSubtitle = '';
    this.drafts.activate('admin-events', this.draftContext(), true);
    this.showModal.set(true);
  }

  subtitleManuallyEdited = Boolean(this.drafts.read('admin-events')?.fields.length);
  private lastSuggestedSubtitle = '';

  draftContext(): AdminDraftContext {
    return { mode: this.editing() ? 'edit' : 'create', id: this.editingId };
  }

  closeForm(): void {
    this.drafts.close('admin-events', this.draftContext());
    this.showModal.set(false);
  }

  clearFieldError(field: string): void {
    this.fieldErrors.update((errors) => {
      if (!(field in errors)) return errors;
      const { [field]: _removed, ...remaining } = errors;
      return remaining;
    });
    this.submitError.set('');
  }

  fieldError(field: string): string {
    return this.fieldErrors()[field] ?? '';
  }

  onTitleChange(title: string): void {
    this.form.title = title;
    this.updateSubtitleSuggestion();
  }

  onDescriptionChange(description: string): void {
    this.form.description = description;
    this.updateSubtitleSuggestion();
  }

  onLongDescriptionChange(description: string): void {
    this.form.longDescription = description;
    this.updateSubtitleSuggestion();
  }

  onSubtitleChange(subtitle: string): void {
    this.form.subtitle = subtitle;
    this.subtitleManuallyEdited = subtitle.trim() !== this.lastSuggestedSubtitle;
  }

  askDelete(event: CmsEvent): void {
    this.deleteTarget.set(event);
  }

  async save(): Promise<void> {
    this.fieldErrors.set({});
    this.submitError.set('');
    const errors: Record<string, string> = {};
    if (!this.form.title.trim()) errors['title'] = 'Enter an event title.';
    if (!this.form.date) errors['date'] = 'Choose a start date.';
    else if (!isIsoDate(this.form.date)) errors['date'] = 'Enter a valid start date.';
    if (!this.form.endDate) errors['endDate'] = 'Choose an end date.';
    else if (!isIsoDate(this.form.endDate)) errors['endDate'] = 'Enter a valid end date.';
    if (isIsoDate(this.form.date) && isIsoDate(this.form.endDate) && this.form.endDate < this.form.date) {
      errors['endDate'] = 'End date must be on or after the start date.';
    }
    if (this.form.capacity !== null &&
      (!Number.isInteger(Number(this.form.capacity)) || Number(this.form.capacity) < 1 || Number(this.form.capacity) > 1000000)) {
      errors['capacity'] = 'Enter a whole number between 1 and 1,000,000.';
    }
    if (Object.keys(errors).length > 0) {
      this.fieldErrors.set(errors);
      this.focusFirstInvalidField(errors);
      return;
    }

    const input = this.toInput();
    this.saving.set(true);
    try {
      const saved = this.editingId
        ? await this.eventsApi.update(this.editingId, input)
        : await this.eventsApi.create(input);
      this.events.update((items) =>
        this.editingId
          ? items.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...items]
      );
      this.showModal.set(false);
      this.drafts.clear('admin-events');
      this.toast.show(this.editingId ? 'Event updated.' : 'Event created.');
      void this.dashboardApi.refreshSidebarCounts(true);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 422) {
        const { errors: apiErrors, generalError } = validationErrorsFrom(error);
        this.fieldErrors.set(apiErrors);
        this.submitError.set(generalError || error.message);
        this.focusFirstInvalidField(apiErrors);
      } else {
        this.submitError.set(errorMessage(error, 'Could not save event.'));
        this.toast.show(errorMessage(error, 'Could not save event.'));
      }
    } finally {
      this.saving.set(false);
    }
  }

  async togglePublish(event: CmsEvent): Promise<void> {
    const input = this.toInput(event);
    input.status = event.status === 'published' ? 'draft' : 'published';
    await this.updateEvent(event.id, input, event.status === 'published' ? 'Event unpublished.' : 'Event published.');
  }

  async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (target) {
      try {
        await this.eventsApi.delete(target.id);
        this.events.update((items) => items.filter((event) => event.id !== target.id));
        this.toast.show('Event deleted.');
        void this.dashboardApi.refreshSidebarCounts(true);
      } catch (error) {
        this.toast.show(errorMessage(error, 'Could not delete event.'));
      }
    }
    this.deleteTarget.set(null);
  }

  private async updateEvent(
    id: string,
    input: EventInput,
    successMessage: string
  ): Promise<void> {
    try {
      const saved = await this.eventsApi.update(id, input);
      this.events.update((items) => items.map((event) => (event.id === id ? saved : event)));
      this.toast.show(successMessage);
    } catch (error) {
      this.toast.show(errorMessage(error, 'Could not update event.'));
    }
  }

  private toInput(event?: CmsEvent): EventInput {
    const editor = event ? editorFromEvent(event) : this.form;
    return {
      title: editor.title.trim(),
      subtitle: editor.subtitle.trim(),
      description: editor.description.trim(),
      longDescription: editor.longDescription.trim(),
      date: editor.date,
      endDate: editor.endDate || editor.date,
      time: fromTimeInput(editor.time),
      venue: editor.venue.trim(),
      city: editor.city.trim(),
      category: editor.category.trim(),
      poster: editor.poster.trim(),
      banner: editor.banner.trim(),
      gallery: editor.galleryText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      organizer: editor.organizer.trim(),
      organizerRole: editor.organizerRole.trim(),
      organizerPhoto: editor.organizerPhoto.trim(),
      capacity: Number(editor.capacity) || 200,
      tags: editor.tagsText.split(',').map((value) => value.trim()).filter(Boolean),
      status: editor.status,
      featured: editor.featured,
    };
  }

  private focusFirstInvalidField(errors: Record<string, string>): void {
    const firstField = Object.keys(errors)[0];
    if (!firstField) return;
    const target = document.getElementById(`event-${firstField}`);
    const focusTarget = target?.matches('input:not([type="file"]), select, textarea, button')
      ? target
      : target?.querySelector<HTMLElement>('input:not([type="file"]), select, textarea, button');
    focusTarget?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    focusTarget?.focus({ preventScroll: true });
  }

  private updateSubtitleSuggestion(): void {
    if (this.subtitleManuallyEdited) return;
    const source = this.form.description.trim() || this.form.longDescription.trim();
    const text = source
      ? firstSentence(source)
      : this.form.title.trim()
        ? `Discover ${this.form.title.trim()}.`
        : '';
    this.lastSuggestedSubtitle = truncateSubtitle(text);
    this.form.subtitle = this.lastSuggestedSubtitle;
  }
}

function editorFromEvent(event: CmsEvent): EventEditor {
  return {
    ...event,
    endDate: event.endDate ?? '',
    time: toTimeInput(event.time),
    galleryText: event.gallery.join('\n'),
    tagsText: event.tags.join(', '),
  };
}

interface ApiValidationIssue {
  path: string;
  message: string;
}

function validationErrorsFrom(error: ApiRequestError): {
  errors: Record<string, string>;
  generalError: string;
} {
  const errors: Record<string, string> = {};
  if (!Array.isArray(error.details)) {
    return { errors, generalError: error.message };
  }

  let generalError = '';
  for (const issue of error.details) {
    if (!isApiValidationIssue(issue)) continue;
    if (issue.path) errors[issue.path] = issue.message;
    else generalError = issue.message;
  }
  return { errors, generalError };
}

function isApiValidationIssue(value: unknown): value is ApiValidationIssue {
  return (
    typeof value === 'object' &&
    value !== null &&
    'path' in value &&
    typeof value.path === 'string' &&
    'message' in value &&
    typeof value.message === 'string'
  );
}

function toTimeInput(value: string): string {
  const match = value.trim().match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return '';
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute > 59) return '';
  if (match[3]) {
    if (hour < 1 || hour > 12) return '';
    if (match[3].toUpperCase() === 'AM') hour = hour === 12 ? 0 : hour;
    else hour = hour === 12 ? 12 : hour + 12;
  } else if (hour > 23) {
    return '';
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function fromTimeInput(value: string): string {
  const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return '';
  const hour = Number(match[1]);
  const period = hour < 12 ? 'AM' : 'PM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${match[2]} ${period}`;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function firstSentence(value: string): string {
  const trimmed = value.trim();
  const sentence = trimmed.split(/(?<=[.!?])\s+|\r?\n/)[0]?.trim() ?? '';
  return sentence || trimmed;
}

function truncateSubtitle(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 160) return trimmed;
  const shortened = trimmed.slice(0, 157);
  const lastSpace = shortened.lastIndexOf(' ');
  return `${shortened.slice(0, lastSpace > 100 ? lastSpace : 157).trimEnd()}…`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
