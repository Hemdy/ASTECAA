import { Component, signal, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../../reveal.directive';
import { OrganizerModal } from '../../components/organizer-modal/organizer-modal';
import { ABOUT_MILESTONES, ORGANIZERS, MEMORIES, Organizer } from '../../data';
import { CmsApiService } from '@astec/api-client';
import { getAstecApiUrl } from '@astec/config';
import type { CmsHomepageLeader, CmsTimelineMilestone } from '@astec/types';

type AboutMilestone = {
  id: string;
  year: string;
  title: string;
  text: string;
  image: string;
};

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [RouterLink, RevealDirective, OrganizerModal],
  templateUrl: './about.html',
  styleUrl: './about.css',
})
export class About implements OnInit {
  private readonly cmsApi = inject(CmsApiService);

  loading = signal(false);
  milestones = signal<AboutMilestone[]>(
    ABOUT_MILESTONES.map((milestone, index) => ({
      id: milestone.year,
      year: milestone.year,
      title: milestone.title,
      text: milestone.text,
      image: MEMORIES[index % MEMORIES.length].image,
    })),
  );
  organizers = signal<CmsHomepageLeader[]>(ORGANIZERS.map((leader) => ({ ...leader })));
  selectedOrganizer = signal<Organizer | null>(null);
  heritagePhoto = MEMORIES[7].image;

  selectedEra = signal<'all' | 'early' | 'growth' | 'modern'>('all');
  expandedMilestone = signal<string | null>(null);

  ngOnInit(): void {
    void this.loadHomepageLeadership();
    void this.loadMilestones();
  }

  private async loadHomepageLeadership(): Promise<void> {
    try {
      const homepage = await this.cmsApi.getHomepage();
      if (homepage?.leadership) {
        this.organizers.set(homepage.leadership);
      }
    } catch (error) {
      console.error('Failed to load homepage leadership.', error);
    }
  }

  private async loadMilestones(): Promise<void> {
    try {
      const milestones = await this.cmsApi.getTimeline();
      if (milestones.length > 0) {
        this.milestones.set(
          milestones.map((milestone: CmsTimelineMilestone) => ({
            id: milestone.id,
            year: String(milestone.year),
            title: milestone.title,
            text: milestone.story || milestone.description || '',
            image: this.resolveImage(milestone.imageUrl || milestone.image || milestone.url || ''),
          })),
        );
      }
    } catch (error) {
      console.error('Failed to load historical milestones.', error);
    }
  }

  filteredMilestones = computed(() => {
    const era = this.selectedEra();
    if (era === 'early') return this.milestones().filter((m) => +m.year <= 2005);
    if (era === 'growth') return this.milestones().filter((m) => +m.year > 2005 && +m.year <= 2018);
    if (era === 'modern') return this.milestones().filter((m) => +m.year > 2018);
    return this.milestones();
  });

  setEra(era: 'all' | 'early' | 'growth' | 'modern'): void {
    this.selectedEra.set(era);
    this.expandedMilestone.set(null);
  }

  toggleMilestone(id: string): void {
    this.expandedMilestone.update((current) => current === id ? null : id);
  }

  private resolveImage(url: string): string {
    const trimmed = url.trim();
    if (trimmed.startsWith('/api/v1/media/file/') || trimmed.startsWith('/uploads/')) {
      return `${getAstecApiUrl()}${trimmed}`;
    }
    if (
      trimmed &&
      !trimmed.startsWith('/') &&
      !trimmed.startsWith('http://') &&
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('data:')
    ) {
      return `/${trimmed}`;
    }
    return trimmed || '/images/empty/image-fallback.jpg';
  }

  openOrganizer(organizer: Organizer): void {
    this.selectedOrganizer.set(organizer);
  }

  closeOrganizer(): void {
    this.selectedOrganizer.set(null);
  }

  onAvatarImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = '/images/empty/avatar-fallback.jpg';
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = '/images/empty/image-fallback.jpg';
  }
}
