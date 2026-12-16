import { Injectable } from '@angular/core';

export type AdminDraftContext = Record<string, string | number | boolean | null>;

export interface AdminDraftField {
  key: string;
  value: string | boolean;
}

export interface AdminFormDraft {
  fields: AdminDraftField[];
  context: AdminDraftContext;
  open: boolean;
  value?: unknown;
}

const STORAGE_PREFIX = 'astecaa_admin_draft:';

@Injectable({ providedIn: 'root' })
export class AdminDraftsService {
  private warnedAboutStorage = false;
  private readonly transient = new Map<string, unknown>();

  read(key: string): AdminFormDraft | null {
    try {
      const value = sessionStorage.getItem(STORAGE_PREFIX + key);
      if (!value) return null;
      const parsed: unknown = JSON.parse(value);
      if (!isAdminFormDraft(parsed)) {
        sessionStorage.removeItem(STORAGE_PREFIX + key);
        return null;
      }
      return parsed;
    } catch (error) {
      this.reportStorageError(error);
      return null;
    }
  }

  activate(key: string, context: AdminDraftContext, reset = false): void {
    const previous = reset ? null : this.read(key);
    this.write(key, {
      fields: previous?.fields ?? [],
      context,
      open: true,
      ...(previous?.value !== undefined ? { value: previous.value } : {}),
    });
  }

  save(
    key: string,
    fields: AdminDraftField[],
    context: AdminDraftContext,
  ): void {
    const previous = this.read(key);
    this.write(key, {
      fields,
      context,
      open: true,
      ...(previous?.value !== undefined ? { value: previous.value } : {}),
    });
  }

  close(key: string, context: AdminDraftContext): void {
    const previous = this.read(key);
    if (!previous) return;
    this.write(key, { ...previous, context, open: false });
  }

  clear(key: string): void {
    try {
      sessionStorage.removeItem(STORAGE_PREFIX + key);
    } catch (error) {
      this.reportStorageError(error);
    }
  }

  saveValue<T>(key: string, value: T, context: AdminDraftContext = {}): void {
    const previous = this.read(key);
    this.write(key, {
      fields: previous?.fields ?? [],
      context,
      open: previous?.open ?? false,
      value,
    });
  }

  readValue<T>(key: string): T | null {
    const draft = this.read(key);
    return draft && draft.value !== undefined ? draft.value as T : null;
  }

  setTransient<T>(key: string, value: T): void {
    this.transient.set(key, value);
  }

  readTransient<T>(key: string): T | null {
    return this.transient.has(key) ? this.transient.get(key) as T : null;
  }

  clearTransient(key: string): void {
    this.transient.delete(key);
  }

  private write(key: string, draft: AdminFormDraft): void {
    try {
      sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(draft));
    } catch (error) {
      this.reportStorageError(error);
    }
  }

  private reportStorageError(error: unknown): void {
    if (this.warnedAboutStorage) return;
    this.warnedAboutStorage = true;
    console.error('Could not access admin form drafts in session storage.', error);
  }
}

function isAdminFormDraft(value: unknown): value is AdminFormDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Partial<AdminFormDraft>;
  return (
    Array.isArray(draft.fields) &&
    typeof draft.context === 'object' &&
    draft.context !== null &&
    typeof draft.open === 'boolean'
  );
}
