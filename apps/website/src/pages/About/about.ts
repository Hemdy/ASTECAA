import { Component, signal, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../../reveal.directive';
import { OrganizerModal } from '../../components/organizer-modal/organizer-modal';
import { ABOUT_MILESTONES, ORGANIZERS, MEMORIES, Organizer } from '../../data';
import { CmsApiService } from '@astec/api-client';
import type { CmsHomepageLeader } from '@astec/types';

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
  milestones = ABOUT_MILESTONES;
  organizers = signal<CmsHomepageLeader[]>(ORGANIZERS.map((leader) => ({ ...leader })));
  selectedOrganizer = signal<Organizer | null>(null);
  heritagePhoto = MEMORIES[7].image;

  selectedEra = signal<'all' | 'early' | 'growth' | 'modern'>('all');

  ngOnInit(): void {
    void this.loadHomepageLeadership();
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

  filteredMilestones = computed(() => {
    const era = this.selectedEra();
    if (era === 'early') return this.milestones.filter((m) => +m.year <= 2005);
    if (era === 'growth') return this.milestones.filter((m) => +m.year > 2005 && +m.year <= 2018);
    if (era === 'modern') return this.milestones.filter((m) => +m.year > 2018);
    return this.milestones;
  });

  setEra(era: 'all' | 'early' | 'growth' | 'modern'): void {
    this.selectedEra.set(era);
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
