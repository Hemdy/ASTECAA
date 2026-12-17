import { Component, computed, inject, signal, OnInit, OnDestroy, HostListener } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { RevealDirective } from '../../reveal.directive';
import { Countdown } from '../../components/countdown/countdown';
import { AnnouncementsBar } from '../../components/announcements-bar/announcements-bar';
import { OrganizerModal } from '../../components/organizer-modal/organizer-modal';
import { ORGANIZERS, Organizer } from '../../data';
import { UiState } from '../../ui-state';
import { getAstecApiUrl } from '@astec/config';
import { EventsApiService, CmsApiService } from '@astec/api-client';
import { ToastService } from '@astec/ui';
import { DEFAULT_HOMEPAGE_HERO_SLIDES } from '@astec/types';
import { shareEventLink } from '../../event-sharing';
import type {
  PublicEvent,
  CmsGalleryItem,
  CmsTimelineMilestone,
  CmsCommunityMessage,
  CmsHomepageSettings,
  CmsHomepageHeroSlide,
  CmsAnnouncement,
} from '@astec/types';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, RevealDirective, Countdown, AnnouncementsBar, OrganizerModal, DecimalPipe],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit, OnDestroy {
  private eventsApi = inject(EventsApiService);
  private cmsApi = inject(CmsApiService);
  private toast = inject(ToastService);

  ui = new UiState();
  events = signal<PublicEvent[]>([]);
  homepage = signal<CmsHomepageSettings | null>(null);
  heroSlideIndex = signal(0);
  featuredEventIndex = signal(0);
  heroSlideChanging = signal(false);
  private heroSlideTimer: number | null = null;
  private heroTransitionTimeout: number | null = null;

  heroSlides = computed<CmsHomepageHeroSlide[]>(() => {
    const hero = this.homepage()?.hero;
    const configured = hero?.slides ?? [];
    return DEFAULT_HOMEPAGE_HERO_SLIDES.map((defaultSlide, index) => {
      const legacySlide = index === 0
        ? {
            headline: hero?.headline || defaultSlide.headline,
            subheadline: hero?.subheadline || defaultSlide.subheadline,
            tagline: hero?.tagline || defaultSlide.tagline,
            bgImage: hero?.bgImage || defaultSlide.bgImage,
          }
        : {};
      return {
        ...defaultSlide,
        ...legacySlide,
        ...configured[index],
        id: configured[index]?.id || defaultSlide.id,
      };
    });
  });

  activeHeroSlide = computed(
    () => this.heroSlides()[this.heroSlideIndex()] ?? DEFAULT_HOMEPAGE_HERO_SLIDES[0],
  );

  upcomingEvents = computed(() => {
    const today = new Date().toISOString().slice(0, 10);
    return this.events()
      .filter((event) => event.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
  });

  nextEvent = computed(() => this.upcomingEvents()[0] ?? null);

  featuredEvents = computed(() => this.events().filter((event) => event.featured));

  featured = computed(() => {
    const list = this.featuredEvents();
    return list.length > 0 ? list[this.featuredEventIndex() % list.length] : null;
  });

  featuredBanner = computed(() => {
    return (
      this.resolveEventImage(this.activeHeroSlide().bgImage) ||
      this.resolveEventImage(this.featured()?.banner) ||
      this.resolveEventImage(this.featured()?.poster) ||
      '/images/empty/image-fallback.jpg'
    );
  });

  featuredCardImage = computed(() => {
    const ev = this.featured();
    return (
      this.resolveEventImage(ev?.poster) ||
      this.resolveEventImage(ev?.banner) ||
      '/images/empty/image-fallback.jpg'
    );
  });

  nextEventMediaImage = computed(() => {
    const ev = this.nextEvent();
    return (
      this.resolveEventImage(ev?.banner) ||
      this.resolveEventImage(ev?.poster) ||
      '/images/empty/image-fallback.jpg'
    );
  });

  upcoming = computed(() =>
    this.upcomingEvents()
      .filter((event) => event.id !== this.nextEvent()?.id)
      .slice(0, 4),
  );

  eventsError = signal<string | null>(null);
  eventsLoading = signal(true);
  galleryLoading = signal(true);
  homepageLoading = signal(true);
  latestMemories = signal<CmsGalleryItem[]>([]);
  galleryPreview = signal<CmsGalleryItem[]>([]);
  timelinePreview = signal<CmsTimelineMilestone[]>([]);
  messagesPreview = signal<CmsCommunityMessage[]>([]);
  announcements = signal<CmsAnnouncement[]>([]);

  organizers = computed(() => this.homepage()?.leadership ?? ORGANIZERS);
  selectedOrganizer = signal<Organizer | null>(null);
  selectedMemory = signal<CmsGalleryItem | null>(null);
  rotations = [-3, 2, -1.5, 3, -2.5, 1.8, -2, 2.5];

  ngOnInit() {
    void this.loadAll();
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this.heroSlideTimer = window.setInterval(() => {
        this.showHeroSlide((this.heroSlideIndex() + 1) % this.heroSlides().length);
        const featuredCount = this.featuredEvents().length;
        if (featuredCount > 1) {
          this.featuredEventIndex.update((index) => (index + 1) % featuredCount);
        }
      }, 7000);
    }
  }

  showHeroSlide(index: number): void {
    if (index === this.heroSlideIndex()) return;

    this.heroSlideIndex.set(index);
    this.heroSlideChanging.set(true);
    if (typeof window !== 'undefined') {
      if (this.heroTransitionTimeout !== null) {
        window.clearTimeout(this.heroTransitionTimeout);
      }
      this.heroTransitionTimeout = window.setTimeout(() => {
        this.heroSlideChanging.set(false);
        this.heroTransitionTimeout = null;
      }, 750);
    }
  }

  async shareEvent(event: PublicEvent): Promise<void> {
    try {
      const url = new URL(`/events/${encodeURIComponent(event.id)}`, window.location.origin).toString();
      const result = await shareEventLink(event.title, event.subtitle, url);
      this.toast.show(shareMessage(result));
    } catch {
      this.toast.show('Could not share this event. Please try again.');
    }
  }

  isSectionEnabled(id: string): boolean {
    const list = this.homepage()?.sections;
    if (!list || list.length === 0) return true;
    const item = list.find((s) => s.id === id);
    return item ? item.enabled !== false : true;
  }

  openOrganizer(organizer: Organizer): void {
    this.selectedOrganizer.set(organizer);
  }

  closeOrganizer(): void {
    this.selectedOrganizer.set(null);
  }

  openMemory(memory: CmsGalleryItem): void {
    this.selectedMemory.set(memory);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }
  }

  closeMemory(): void {
    this.selectedMemory.set(null);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }

  @HostListener('window:keydown.escape')
  onMemoryEscape(): void {
    if (this.selectedMemory()) {
      this.closeMemory();
    }
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      if (this.heroSlideTimer !== null) window.clearInterval(this.heroSlideTimer);
      if (this.heroTransitionTimeout !== null) window.clearTimeout(this.heroTransitionTimeout);
    }
    if (typeof document !== 'undefined' && this.selectedMemory()) {
      document.body.style.overflow = '';
    }
  }

  private async loadAll(): Promise<void> {
    await Promise.allSettled([this.loadEvents(), this.loadCmsContent()]);
  }

  private async loadEvents(): Promise<void> {
    this.eventsLoading.set(true);
    try {
      this.events.set(await this.eventsApi.listPublic());
    } catch (error) {
      this.eventsError.set(error instanceof Error ? error.message : 'Events could not be loaded.');
    } finally {
      this.eventsLoading.set(false);
    }
  }

  private async loadCmsContent(): Promise<void> {
    this.galleryLoading.set(true);
    this.homepageLoading.set(true);
    try {
      const [hp, gallery, timeline, messages, ann] = await Promise.all([
        this.cmsApi.getHomepage().catch(() => null),
        this.cmsApi.getGallery().catch(() => []),
        this.cmsApi.getTimeline().catch(() => []),
        this.cmsApi.getCommunityMessages('community', 'approved').catch(() => []),
        this.cmsApi.getAnnouncements().catch(() => []),
      ]);

      if (hp) this.homepage.set(hp);
      if (ann && ann.length > 0) {
        this.announcements.set(ann.filter((a) => a.status === 'published'));
      }
      if (gallery && gallery.length > 0) {
        this.latestMemories.set(gallery.slice(0, 4));
        this.galleryPreview.set(gallery.slice(4, 11));
      }
      if (timeline && timeline.length > 0) {
        this.timelinePreview.set(timeline.slice(0, 4));
      }
      if (messages && messages.length > 0) {
        this.messagesPreview.set(messages.slice(0, 3));
      }
    } catch {
      // Empty arrays handled by signals
    } finally {
      this.galleryLoading.set(false);
      this.homepageLoading.set(false);
    }
  }

  dateMonthYear(iso: string): string {
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  resolveEventImage(url?: string | null): string {
    const trimmed = url?.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/api/v1/media/file/') || trimmed.startsWith('/uploads/')) {
      return `${getAstecApiUrl()}${trimmed}`;
    }
    if (
      !trimmed.startsWith('/') &&
      !trimmed.startsWith('http://') &&
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('data:')
    ) {
      return `/${trimmed}`;
    }
    return trimmed;
  }

  onEventImageError(event: Event, ev: PublicEvent, primary: 'banner' | 'poster'): void {
    const img = event.target as HTMLImageElement;
    const secondary = this.resolveEventImage(primary === 'banner' ? ev.poster : ev.banner);
    if (secondary && img.getAttribute('src') !== secondary && img.src !== secondary) {
      img.src = secondary;
      return;
    }
    this.onImageError(event);
  }

  onAvatarImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.src.endsWith('/images/empty/avatar-fallback.jpg')) {
      img.src = '/images/empty/avatar-fallback.jpg';
    }
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.src.endsWith('/images/empty/image-fallback.jpg')) {
      img.src = '/images/empty/image-fallback.jpg';
    }
  }

  memoryImage(memory: CmsGalleryItem): string {
    return this.resolveEventImage(memory.url) || this.resolveEventImage(memory.thumb);
  }
}

function shareMessage(result: 'shared' | 'copied' | 'cancelled'): string {
  if (result === 'shared') return 'Event shared.';
  if (result === 'copied') return 'Event link copied.';
  return 'Sharing cancelled.';
}
