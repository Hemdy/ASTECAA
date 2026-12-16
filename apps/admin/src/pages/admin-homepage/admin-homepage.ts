import { Component, signal, inject, OnInit, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdmImageUpload, ToastService } from '@astec/ui';
import type { PreparedMediaPayload } from '@astec/ui';
import { CmsApiService, EventsApiService } from '@astec/api-client';
import { DEFAULT_HOMEPAGE_HERO_SLIDES, DEFAULT_HOMEPAGE_LEADERS } from '@astec/types';
import type { CmsHomepageHeroSlide, CmsHomepageLeader, CmsHomepageSettings, CmsEvent } from '@astec/types';
import { AdminDraftsService } from '../../admin-drafts.service';

type HomepageTab = 'hero' | 'featured' | 'sections' | 'leadership' | 'footer';

interface HomepageDraft {
  tab: HomepageTab;
  hero: AdminHomepage['hero'];
  heroSlides: CmsHomepageHeroSlide[];
  featured: AdminHomepage['featured'];
  leadership: CmsHomepageLeader[];
  sections: HomeSection[];
  footer: AdminHomepage['footer'];
  leaderForm: CmsHomepageLeader;
  editingLeaderId: string | null;
}

interface HomeSection {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

@Component({
  selector: 'app-admin-homepage',
  standalone: true,
  imports: [FormsModule, AdmImageUpload],
  templateUrl: './admin-homepage.html',
})
export class AdminHomepage implements OnInit {
  private cmsApi = inject(CmsApiService);
  private eventsApi = inject(EventsApiService);
  private toast = inject(ToastService);
  private drafts = inject(AdminDraftsService);

  tab = signal<HomepageTab>(this.drafts.readValue<HomepageDraft>('admin-homepage')?.tab ?? 'hero');
  saving = signal(false);
  availableEvents = signal<CmsEvent[]>([]);
  leadership = signal<CmsHomepageLeader[]>(DEFAULT_HOMEPAGE_LEADERS.map((leader) => ({ ...leader })));
  editingLeaderId = signal<string | null>(null);
  leaderForm: CmsHomepageLeader = {
    id: '',
    name: '',
    role: '',
    photo: '',
    years: '',
    bio: '',
  };

  hero = {
    headline: 'Reconnect. Celebrate. Give Back.',
    subheadline:
      'The official digital home of ASTECAA alumni — connecting former students, celebrating our shared journey, and building a stronger future together.',
    tagline: 'ASTECAA · Alumni Association',
    primaryBtn: 'Explore Upcoming Events',
    secondaryBtn: 'Discover ASTECAA',
    bgImage: '/images/background.avif',
  };
  heroSlides: CmsHomepageHeroSlide[] = DEFAULT_HOMEPAGE_HERO_SLIDES.map((slide) => ({ ...slide }));

  readonly uploadMedia = async (payload: PreparedMediaPayload, folder: string): Promise<string> => {
    const result = await this.cmsApi.adminUploadMedia(
      payload.dataUrl,
      payload.name,
      payload.mimeType,
      folder,
    );
    return result.url;
  };

  featured = {
    eventId: '',
    stories: [
      'The ASTECAA Journey: From School Days to Alumni Community',
      'Why ASTECAA Still Matters: Connecting Generations of Alumni',
    ],
  };

  storyOptions = [
    'The ASTECAA Journey: From School Days to Alumni Community',
    'Why ASTECAA Still Matters: Connecting Generations of Alumni',
    'Remembering Our School Days: Stories from ASTECAA Alumni',
    'Giving Back: How Alumni Are Supporting the Next Generation',
  ];

  stats = [
    { label: 'Alumni community', value: '1000+' },
    { label: 'Graduating sets', value: '50+' },
    { label: 'Annual programmes', value: '6+' },
  ];

  sections = signal<HomeSection[]>([
    { id: 'hero', name: 'Hero Banner', description: 'The main opening section introducing ASTECAA and highlighting the alumni community.', enabled: true },
    { id: 'featured', name: 'Featured Event', description: 'Highlights the next major ASTECAA event with event details and registration information.', enabled: true },
    { id: 'memories', name: 'Alumni Memories', description: 'A preview of photographs, school memories, and moments shared by ASTECAA alumni.', enabled: true },
    { id: 'events', name: 'Upcoming Events', description: 'Displays upcoming ASTECAA reunions, networking forums, AGMs, fundraisers, and other programmes.', enabled: true },
    { id: 'timeline', name: 'ASTECAA Timeline', description: 'Highlights important milestones in the history and development of ASTECAA.', enabled: true },
    { id: 'gallery', name: 'Alumni Gallery', description: 'A visual collection of alumni reunions, school memories, events, and ASTECAA activities.', enabled: true },
    { id: 'community', name: 'Alumni Community Wall', description: 'Displays messages, memories, congratulations, and reflections shared by alumni.', enabled: true },
    { id: 'organizers', name: 'ASTECAA Leadership', description: 'Profiles of the association executives, committees, and members helping to drive ASTECAA forward.', enabled: true },
    { id: 'newsletter', name: 'Alumni Updates', description: 'Newsletter subscription for ASTECAA announcements, events, opportunities, and alumni news.', enabled: true },
  ]);

  footer = {
    mission:
      'ASTECAA connects alumni across generations, celebrates our shared heritage, supports our school community, and creates opportunities for members to reconnect, contribute, and grow together.',
    copyright: '© 2026 ASTECAA · Alumni Association · Reconnecting Generations, Building the Future',
    instagram: '#',
    facebook: '#',
    twitter: '#',
  };

  ngOnInit() {
    void this.loadData();
  }

  async loadData() {
    try {
      const [settings, events] = await Promise.all([
        this.cmsApi.adminGetHomepage().catch(() => null),
        this.eventsApi.listAdmin().catch(() => []),
      ]);

      if (settings) {
        if (settings.hero) {
          this.hero = { ...this.hero, ...settings.hero };
          const configuredSlides = settings.hero.slides || [];
          this.heroSlides = DEFAULT_HOMEPAGE_HERO_SLIDES.map((defaultSlide, index) => {
            const legacySlide = index === 0
              ? {
                  headline: settings.hero?.headline || this.hero.headline,
                  subheadline: settings.hero?.subheadline || this.hero.subheadline,
                  tagline: settings.hero?.tagline || this.hero.tagline,
                  bgImage: settings.hero?.bgImage || this.hero.bgImage,
                }
              : {};
            return { ...defaultSlide, ...legacySlide, ...configuredSlides[index] };
          });
        }
        if (settings.featured) {
          this.featured = { ...this.featured, ...settings.featured };
        }
        if (settings.leadership) {
          this.leadership.set(settings.leadership.map((leader) => ({ ...leader })));
        }
        if (settings.sections && settings.sections.length > 0) {
          const savedMap = new Map((settings.sections as HomeSection[]).map((s) => [s.id, s.enabled]));
          this.sections.update((curr) =>
            curr.map((s) => ({
              ...s,
              enabled: savedMap.has(s.id) ? (savedMap.get(s.id) as boolean) : s.enabled,
            }))
          );
        }
        if (settings.footer) {
          this.footer = { ...this.footer, ...settings.footer };
        }
      }

      if (events && events.length > 0) {
        this.availableEvents.set(events as any);
        if (!this.featured.eventId) {
          const feat = events.find((e: any) => e.featured) || events[0];
          this.featured.eventId = feat.id;
        }
      }
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to load homepage settings');
    }
    this.restoreDraft();
  }

  toggleSection(id: string) {
    this.sections.update((list) => list.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  }

  toggleStory(s: string) {
    this.featured.stories = this.featured.stories.includes(s)
      ? this.featured.stories.filter((x) => x !== s)
      : [...this.featured.stories, s];
  }

  startAddingLeader(): void {
    this.editingLeaderId.set(null);
    this.leaderForm = { id: '', name: '', role: '', photo: '', years: '', bio: '' };
    this.saveDraft();
  }

  editLeader(leader: CmsHomepageLeader): void {
    this.editingLeaderId.set(leader.id);
    this.leaderForm = { ...leader };
    this.saveDraft();
  }

  saveLeader(): void {
    const name = this.leaderForm.name.trim();
    const role = this.leaderForm.role.trim();
    if (!name || !role) {
      this.toast.show('Enter a leader name and role before adding them.');
      return;
    }

    const leader = {
      ...this.leaderForm,
      id: this.editingLeaderId() || crypto.randomUUID(),
      name,
      role,
      years: this.leaderForm.years.trim(),
      bio: this.leaderForm.bio.trim(),
    };
    const editingId = this.editingLeaderId();
    this.leadership.update((leaders) =>
      editingId
        ? leaders.map((current) => (current.id === editingId ? leader : current))
        : [...leaders, leader],
    );
    this.startAddingLeader();
    this.saveDraft();
  }

  removeLeader(id: string): void {
    this.leadership.update((leaders) => leaders.filter((leader) => leader.id !== id));
    if (this.editingLeaderId() === id) {
      this.startAddingLeader();
    }
    this.saveDraft();
  }

  async saveAll() {
    this.saving.set(true);
    try {
      const payload: CmsHomepageSettings = {
        hero: {
          ...this.hero,
          headline: this.heroSlides[0]?.headline || this.hero.headline,
          subheadline: this.heroSlides[0]?.subheadline || this.hero.subheadline,
          tagline: this.heroSlides[0]?.tagline || this.hero.tagline,
          bgImage: this.heroSlides[0]?.bgImage || this.hero.bgImage,
          slides: this.heroSlides,
        },
        featured: this.featured,
        leadership: this.leadership(),
        sections: this.sections(),
        footer: this.footer,
      };
      await this.cmsApi.adminUpdateHomepage(payload);
      this.drafts.clear('admin-homepage');
      this.toast.show('ASTECAA homepage content saved to Neon. Changes are now live.');
    } catch (err: any) {
      this.toast.show(err.message || 'Failed to save homepage');
    } finally {
      this.saving.set(false);
    }
  }

  setTab(tab: HomepageTab): void {
    this.tab.set(tab);
    this.saveDraft();
  }

  @HostListener('input')
  @HostListener('change')
  saveDraft(): void {
    this.drafts.saveValue<HomepageDraft>('admin-homepage', {
      tab: this.tab(),
      hero: { ...this.hero },
      heroSlides: this.heroSlides.map((slide) => ({ ...slide })),
      featured: { ...this.featured, stories: [...this.featured.stories] },
      leadership: this.leadership().map((leader) => ({ ...leader })),
      sections: this.sections().map((section) => ({ ...section })),
      footer: { ...this.footer },
      leaderForm: { ...this.leaderForm },
      editingLeaderId: this.editingLeaderId(),
    });
  }

  private restoreDraft(): void {
    const draft = this.drafts.readValue<HomepageDraft>('admin-homepage');
    if (!draft) return;
    this.tab.set(draft.tab);
    this.hero = { ...draft.hero };
    this.heroSlides = draft.heroSlides.map((slide) => ({ ...slide }));
    this.featured = { ...draft.featured, stories: [...draft.featured.stories] };
    this.leadership.set(draft.leadership.map((leader) => ({ ...leader })));
    this.sections.set(draft.sections.map((section) => ({ ...section })));
    this.footer = { ...draft.footer };
    this.leaderForm = { ...draft.leaderForm };
    this.editingLeaderId.set(draft.editingLeaderId);
  }
}
