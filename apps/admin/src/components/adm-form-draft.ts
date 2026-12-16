import {
  AfterViewInit,
  Directive,
  ElementRef,
  HostListener,
  Input,
  inject,
} from '@angular/core';
import {
  AdminDraftContext,
  AdminDraftField,
  AdminDraftsService,
} from '../admin-drafts.service';

@Directive({
  selector: '[admFormDraft]',
  standalone: true,
})
export class AdmFormDraft implements AfterViewInit {
  @Input('admFormDraft') draftKey = '';
  @Input() draftContext: AdminDraftContext = {};

  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly drafts = inject(AdminDraftsService);
  private restoring = false;

  ngAfterViewInit(): void {
    this.restoreDraft();
  }

  restoreDraft(): void {
    const draft = this.drafts.read(this.draftKey);
    if (!draft?.fields.length) return;
    this.restore(draft.fields);
  }

  @HostListener('input')
  @HostListener('change')
  capture(): void {
    if (this.restoring || !this.draftKey) return;
    this.drafts.save(this.draftKey, this.readFields(), this.draftContext);
  }

  private readFields(): AdminDraftField[] {
    return this.controls().map((control, index) => ({
      key: control.name || control.id || String(index),
      value: control instanceof HTMLInputElement && (control.type === 'checkbox' || control.type === 'radio')
        ? control.checked
        : control.value,
    }));
  }

  private restore(fields: AdminDraftField[]): void {
    this.restoring = true;
    const saved = new Map(fields.map((field) => [field.key, field.value]));
    for (const [index, control] of this.controls().entries()) {
      const key = control.name || control.id || String(index);
      if (!saved.has(key)) continue;
      const value = saved.get(key);
      if (control instanceof HTMLInputElement && (control.type === 'checkbox' || control.type === 'radio')) {
        const checked = value === true;
        if (control.checked !== checked) {
          control.checked = checked;
          control.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else {
        const nextValue = typeof value === 'string' ? value : '';
        if (control.value !== nextValue) {
          control.value = nextValue;
          control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
        }
      }
    }
    this.restoring = false;
  }

  private controls(): Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement> {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        'input:not([type="file"]):not([type="password"]):not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), select, textarea',
      ),
    );
  }
}
