import { Component, signal, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AdmModal } from '../../components/adm-modal/adm-modal';
import { AdmFormDraft } from '../../components/adm-form-draft';
import { AdmConfirm } from '../../components/adm-confirm/adm-confirm';
import { AdmImageUpload, ToastService } from '@astec/ui';
import type { PreparedMediaPayload } from '@astec/ui';
import { CmsApiService, VotingService, Election, Position, Candidate } from '@astec/api-client';
import { AdminDraftsService } from '../../admin-drafts.service';
import type { AdminDraftContext } from '../../admin-drafts.service';

@Component({
  selector: 'app-admin-voting',
  standalone: true,
  imports: [FormsModule, AdmModal, AdmFormDraft, AdmConfirm, AdmImageUpload],
  templateUrl: './admin-voting.html',
})
export class AdminVoting {
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private voting = inject(VotingService);
  private cmsApi = inject(CmsApiService);
  private drafts = inject(AdminDraftsService);
  private pendingElectionId: string | null = null;

  elections = signal<Election[]>([]);
  loading = signal(true);
  query = signal('');

  selectedElection = signal<Election | null>(null);
  positions = signal<Position[]>([]);
  candidatesByPosition = signal<Record<string, Candidate[]>>({});

  showElectionModal = signal(this.drafts.read('admin-voting-election')?.open ?? false);
  editingElection = signal(false);
  deleteTarget = signal<Election | null>(null);

  showPositionModal = signal(this.drafts.read('admin-voting-position')?.open ?? false);
  editingPosition = signal(false);
  deletePositionTarget = signal<Position | null>(null);

  showCandidateModal = signal(this.drafts.read('admin-voting-candidate')?.open ?? false);
  editingCandidate = signal(false);
  deleteCandidateTarget = signal<Candidate | null>(null);
  candidatePositionId = signal<string>('');

  electionForm: Partial<Election> = {};
  positionForm: Partial<Position> = {};
  candidateForm: Partial<Candidate> & { position_id?: string } = {};

  readonly uploadMedia = async (payload: PreparedMediaPayload, folder: string): Promise<string> => {
    const result = await this.cmsApi.adminUploadMedia(
      payload.dataUrl,
      payload.name,
      payload.mimeType,
      folder,
    );
    return result.url;
  };

  filtered = computed(() => {
    const q = this.query().toLowerCase();
    return this.elections().filter((e) => !q || e.title.toLowerCase().includes(q));
  });

  constructor() {
    const electionDraft = this.drafts.read('admin-voting-election');
    if (electionDraft?.open) {
      this.editingElection.set(electionDraft.context['mode'] === 'edit');
      if (typeof electionDraft.context['id'] === 'string') {
        this.electionForm = { id: electionDraft.context['id'] };
      }
    }
    const positionDraft = this.drafts.read('admin-voting-position');
    if (positionDraft?.open) {
      this.editingPosition.set(positionDraft.context['mode'] === 'edit');
      if (typeof positionDraft.context['id'] === 'string') {
        this.positionForm = { id: positionDraft.context['id'] };
      }
    }
    const candidateDraft = this.drafts.read('admin-voting-candidate');
    if (candidateDraft?.open) {
      this.editingCandidate.set(candidateDraft.context['mode'] === 'edit');
      if (typeof candidateDraft.context['id'] === 'string') {
        this.candidateForm = { id: candidateDraft.context['id'] };
      }
      if (typeof candidateDraft.context['positionId'] === 'string') {
        this.candidatePositionId.set(candidateDraft.context['positionId']);
      }
    }
    void this.load();
    this.route.queryParams.subscribe((params) => {
      if (typeof params['q'] === 'string') {
        this.query.set(params['q']);
      }
      const electionId = typeof params['electionId'] === 'string' ? params['electionId'] : null;
      this.pendingElectionId = electionId;
      if (electionId) {
        const match = this.elections().find((e) => e.id === electionId);
        if (match) {
          void this.selectElection(match);
          this.pendingElectionId = null;
        }
      } else if (typeof params['q'] === 'string' && params['q']) {
        this.backToList();
      }
    });
  }

  async load() {
    this.loading.set(true);
    try {
      await this.voting.loadElections();
      const list = this.voting.elections();
      this.elections.set(list);
      const positionDraft = this.drafts.read('admin-voting-position');
      const candidateDraft = this.drafts.read('admin-voting-candidate');
      const selectedElectionId = positionDraft?.context['electionId'] ?? candidateDraft?.context['electionId'];
      if (typeof selectedElectionId === 'string') {
        const selected = list.find((election) => election.id === selectedElectionId);
        if (selected) await this.selectElection(selected);
      }
      if (this.pendingElectionId) {
        const match = list.find((e) => e.id === this.pendingElectionId);
        if (match) {
          void this.selectElection(match);
        }
        this.pendingElectionId = null;
      }
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to load elections');
    }
    this.loading.set(false);
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  electionStatus(e: Election): string {
    if (!e.is_active) return 'Inactive';
    const now = new Date();
    if (new Date(e.end_date) < now) return 'Closed';
    if (new Date(e.start_date) > now) return 'Scheduled';
    return 'Active';
  }

  // ---- Election CRUD ----

  openCreateElection() {
    const draft = this.drafts.read('admin-voting-election');
    if (draft?.context['mode'] === 'create' && draft.fields.length > 0) {
      this.editingElection.set(false);
      this.drafts.activate('admin-voting-election', this.electionDraftContext());
      this.showElectionModal.set(true);
      return;
    }
    this.editingElection.set(false);
    this.electionForm = {
      title: '',
      description: '',
      start_date: new Date().toISOString().slice(0, 16),
      end_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
      is_active: false,
      results_published: false,
    };
    this.drafts.activate('admin-voting-election', this.electionDraftContext(), true);
    this.showElectionModal.set(true);
  }

  openEditElection(e: Election) {
    const draft = this.drafts.read('admin-voting-election');
    if (draft?.context['id'] === e.id && draft.fields.length > 0) {
      this.editingElection.set(true);
      this.electionForm = { ...this.electionForm, id: e.id };
      this.drafts.activate('admin-voting-election', this.electionDraftContext());
      this.showElectionModal.set(true);
      return;
    }
    this.editingElection.set(true);
    this.electionForm = {
      ...e,
      start_date: e.start_date.slice(0, 16),
      end_date: e.end_date.slice(0, 16),
    };
    this.drafts.activate('admin-voting-election', this.electionDraftContext(), true);
    this.showElectionModal.set(true);
  }

  electionDraftContext(): AdminDraftContext {
    return { mode: this.editingElection() ? 'edit' : 'create', id: this.electionForm.id ?? null };
  }

  closeElectionEditor(): void {
    this.drafts.close('admin-voting-election', this.electionDraftContext());
    this.showElectionModal.set(false);
  }

  async saveElection() {
    if (!this.electionForm.title) {
      this.toast.show('Please give the election a title.');
      return;
    }
    if (!this.electionForm.start_date || !this.electionForm.end_date) {
      this.toast.show('Start and end dates are required.');
      return;
    }
    try {
      const payload = {
        ...this.electionForm,
        start_date: new Date(this.electionForm.start_date).toISOString(),
        end_date: new Date(this.electionForm.end_date).toISOString(),
      };
      if (this.editingElection() && this.electionForm.id) {
        await this.voting.updateElection(this.electionForm.id, payload);
        this.toast.show('Election updated.');
      } else {
        await this.voting.createElection(payload);
        this.toast.show('Election created.');
      }
      this.showElectionModal.set(false);
      this.drafts.clear('admin-voting-election');
      await this.load();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to save election');
    }
  }

  async toggleActive(e: Election) {
    try {
      await this.voting.toggleActive(e.id, !e.is_active);
      this.toast.show(e.is_active ? 'Election deactivated.' : 'Election activated — voting is now live!');
      await this.load();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to toggle election');
    }
  }

  async toggleResults(e: Election) {
    try {
      await this.voting.toggleResults(e.id, !e.results_published);
      this.toast.show(e.results_published ? 'Results hidden.' : 'Results published.');
      await this.load();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to toggle results');
    }
  }

  askDeleteElection(e: Election) {
    this.deleteTarget.set(e);
  }

  async confirmDeleteElection() {
    const t = this.deleteTarget();
    if (!t) return;
    try {
      await this.voting.deleteElection(t.id);
      this.toast.show('Election deleted.');
      if (this.selectedElection()?.id === t.id) {
        this.selectedElection.set(null);
      }
      await this.load();
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to delete election');
    }
    this.deleteTarget.set(null);
  }

  // ---- Election detail / positions / candidates ----

  async selectElection(e: Election) {
    this.selectedElection.set(e);
    await this.loadPositions(e.id);
  }

  backToList() {
    this.selectedElection.set(null);
    this.positions.set([]);
    this.candidatesByPosition.set({});
  }

  async loadPositions(electionId: string) {
    try {
      const positions = await this.voting.getPositions(electionId);
      this.positions.set(positions);
      const map: Record<string, Candidate[]> = {};
      for (const p of positions) {
        map[p.id] = await this.voting.getCandidates(p.id);
      }
      this.candidatesByPosition.set(map);
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to load positions');
    }
  }

  // ---- Position CRUD ----

  openCreatePosition() {
    const electionId = this.selectedElection()?.id ?? null;
    const draft = this.drafts.read('admin-voting-position');
    if (draft?.context['mode'] === 'create' && draft.context['electionId'] === electionId && draft.fields.length > 0) {
      this.editingPosition.set(false);
      this.drafts.activate('admin-voting-position', this.positionDraftContext());
      this.showPositionModal.set(true);
      return;
    }
    this.editingPosition.set(false);
    this.positionForm = {
      title: '',
      description: '',
      sort_order: this.positions().length,
    };
    this.drafts.activate('admin-voting-position', this.positionDraftContext(), true);
    this.showPositionModal.set(true);
  }

  openEditPosition(p: Position) {
    const draft = this.drafts.read('admin-voting-position');
    if (draft?.context['id'] === p.id && draft.fields.length > 0) {
      this.editingPosition.set(true);
      this.positionForm = { ...this.positionForm, id: p.id };
      this.drafts.activate('admin-voting-position', this.positionDraftContext());
      this.showPositionModal.set(true);
      return;
    }
    this.editingPosition.set(true);
    this.positionForm = { ...p };
    this.drafts.activate('admin-voting-position', this.positionDraftContext(), true);
    this.showPositionModal.set(true);
  }

  positionDraftContext(): AdminDraftContext {
    return {
      mode: this.editingPosition() ? 'edit' : 'create',
      id: this.positionForm.id ?? null,
      electionId: this.selectedElection()?.id ?? null,
    };
  }

  closePositionEditor(): void {
    this.drafts.close('admin-voting-position', this.positionDraftContext());
    this.showPositionModal.set(false);
  }

  async savePosition() {
    if (!this.positionForm.title) {
      this.toast.show('Please give the position a title.');
      return;
    }
    const e = this.selectedElection();
    if (!e) return;
    try {
      if (this.editingPosition() && this.positionForm.id) {
        await this.voting.updatePosition(this.positionForm.id, {
          title: this.positionForm.title,
          description: this.positionForm.description,
          sort_order: this.positionForm.sort_order,
        });
        this.toast.show('Position updated.');
      } else {
        await this.voting.createPosition(
          e.id,
          this.positionForm.title!,
          this.positionForm.description ?? null,
          this.positionForm.sort_order ?? 0
        );
        this.toast.show('Position added.');
      }
      this.showPositionModal.set(false);
      this.drafts.clear('admin-voting-position');
      await this.loadPositions(e.id);
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to save position');
    }
  }

  askDeletePosition(p: Position) {
    this.deletePositionTarget.set(p);
  }

  async confirmDeletePosition() {
    const t = this.deletePositionTarget();
    if (!t) return;
    try {
      await this.voting.deletePosition(t.id);
      this.toast.show('Position deleted.');
      const e = this.selectedElection();
      if (e) await this.loadPositions(e.id);
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to delete position');
    }
    this.deletePositionTarget.set(null);
  }

  // ---- Candidate CRUD ----

  openCreateCandidate(positionId: string) {
    const draft = this.drafts.read('admin-voting-candidate');
    if (draft?.context['mode'] === 'create' && draft.context['positionId'] === positionId && draft.fields.length > 0) {
      this.editingCandidate.set(false);
      this.candidatePositionId.set(positionId);
      this.drafts.activate('admin-voting-candidate', this.candidateDraftContext());
      this.showCandidateModal.set(true);
      return;
    }
    this.editingCandidate.set(false);
    this.candidatePositionId.set(positionId);
    this.candidateForm = {
      full_name: '',
      biography: '',
      manifesto: '',
      photo_url: '',
      sort_order: this.candidatesByPosition()[positionId]?.length ?? 0,
    };
    this.drafts.activate('admin-voting-candidate', this.candidateDraftContext(), true);
    this.showCandidateModal.set(true);
  }

  openEditCandidate(c: Candidate, positionId: string) {
    const draft = this.drafts.read('admin-voting-candidate');
    if (draft?.context['id'] === c.id && draft.fields.length > 0) {
      this.editingCandidate.set(true);
      this.candidatePositionId.set(positionId);
      this.candidateForm = { ...this.candidateForm, id: c.id };
      this.drafts.activate('admin-voting-candidate', this.candidateDraftContext());
      this.showCandidateModal.set(true);
      return;
    }
    this.editingCandidate.set(true);
    this.candidatePositionId.set(positionId);
    this.candidateForm = { ...c };
    this.drafts.activate('admin-voting-candidate', this.candidateDraftContext(), true);
    this.showCandidateModal.set(true);
  }

  candidateDraftContext(): AdminDraftContext {
    return {
      mode: this.editingCandidate() ? 'edit' : 'create',
      id: this.candidateForm.id ?? null,
      positionId: this.candidatePositionId(),
      electionId: this.selectedElection()?.id ?? null,
    };
  }

  closeCandidateEditor(): void {
    this.drafts.close('admin-voting-candidate', this.candidateDraftContext());
    this.showCandidateModal.set(false);
  }

  async saveCandidate() {
    if (!this.candidateForm.full_name) {
      this.toast.show('Please give the candidate a name.');
      return;
    }
    const positionId = this.candidatePositionId();
    if (!positionId) return;
    try {
      if (this.editingCandidate() && this.candidateForm.id) {
        await this.voting.updateCandidate(this.candidateForm.id, {
          full_name: this.candidateForm.full_name,
          biography: this.candidateForm.biography,
          manifesto: this.candidateForm.manifesto,
          photo_url: this.candidateForm.photo_url,
          sort_order: this.candidateForm.sort_order,
        });
        this.toast.show('Candidate updated.');
      } else {
        await this.voting.createCandidate({
          position_id: positionId,
          full_name: this.candidateForm.full_name,
          biography: this.candidateForm.biography,
          manifesto: this.candidateForm.manifesto,
          photo_url: this.candidateForm.photo_url,
          sort_order: this.candidateForm.sort_order ?? 0,
        });
        this.toast.show('Candidate added.');
      }
      this.showCandidateModal.set(false);
      this.drafts.clear('admin-voting-candidate');
      const e = this.selectedElection();
      if (e) await this.loadPositions(e.id);
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to save candidate');
    }
  }

  askDeleteCandidate(c: Candidate) {
    this.deleteCandidateTarget.set(c);
  }

  async confirmDeleteCandidate() {
    const t = this.deleteCandidateTarget();
    if (!t) return;
    try {
      await this.voting.deleteCandidate(t.id);
      this.toast.show('Candidate deleted.');
      const e = this.selectedElection();
      if (e) await this.loadPositions(e.id);
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to delete candidate');
    }
    this.deleteCandidateTarget.set(null);
  }

  placeholderPhoto(name: string): string {
    const encoded = encodeURIComponent(name);
    return `data:image/svg+xml,${encoded}`;
  }
}
