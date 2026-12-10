import { Component, ElementRef, HostListener, inject, computed, signal, viewChild, OnInit, DestroyRef } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdminState } from './admin-state';
import { AdminAuthService } from './auth.service';
import { CmsApiService, DashboardApiService } from '@astec/api-client';
import { ADMIN_NAV, ADMIN_USER, type AdminNavItem } from './admin-data';
import type {
  AdminNotificationItem,
  AdminSearchGroup,
  AdminSearchResultItem,
} from '@astec/types';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule],
  templateUrl: './admin-layout.html',
})
export class AdminLayout implements OnInit {
  private destroyRef = inject(DestroyRef);
  private mainContent = viewChild<ElementRef<HTMLElement>>('mainContent');
  private searchWrap = viewChild<ElementRef<HTMLElement>>('searchWrap');
  private searchInputEl = viewChild<ElementRef<HTMLInputElement>>('searchInputEl');
  state = inject(AdminState);
  auth = inject(AdminAuthService);
  cmsApi = inject(CmsApiService);
  dashboardApi = inject(DashboardApiService);
  router = inject(Router);
  nav = ADMIN_NAV;
  notifications = signal<AdminNotificationItem[]>([]);
  unreadCount = computed(() => this.notifications().filter((n) => !n.read).length);

  // Global search state
  searchOpen = signal(false);
  mobileSearchOpen = signal(false);
  searchLoading = signal(false);
  searchError = signal('');
  apiSearchGroups = signal<AdminSearchGroup[]>([]);
  activeSearchIndex = signal(-1);
  private searchDebounce: ReturnType<typeof setTimeout> | null = null;
  private searchSeq = 0;

  pageSearchMatches = computed<AdminSearchResultItem[]>(() => {
    const q = this.state.search().trim().toLowerCase();
    if (!q) return [];
    const matches: AdminSearchResultItem[] = [];
    for (const group of this.nav) {
      for (const item of group.items) {
        if (
          item.label.toLowerCase().includes(q) ||
          group.section.toLowerCase().includes(q)
        ) {
          matches.push({
            id: `page_${item.path}`,
            category: 'pages',
            title: item.label,
            subtitle: `${group.section} module`,
            icon: item.icon,
            route: item.path,
          });
        }
      }
    }
    return matches.slice(0, 5);
  });

  searchGroups = computed<AdminSearchGroup[]>(() => {
    const groups = [...this.apiSearchGroups()];
    const pages = this.pageSearchMatches();
    if (pages.length > 0) {
      groups.push({
        category: 'pages',
        label: 'Admin Pages',
        icon: 'ri-compass-3-line',
        items: pages,
      });
    }
    return groups;
  });

  flatSearchItems = computed<AdminSearchResultItem[]>(() =>
    this.searchGroups().flatMap((g) => g.items)
  );

  navBadge(item: AdminNavItem): string | null {
    if (!item.countKey) return null;
    const counts = this.dashboardApi.sidebarCounts();
    if (!counts) return null;
    const value = counts[item.countKey];
    return item.showZero || value > 0 ? String(value) : null;
  }

  get user() {
    const p = this.auth.profile();
    return {
      name: p?.full_name || ADMIN_USER.name,
      role: p?.role === 'super_admin' ? 'Super Administrator' : (p?.role === 'admin' ? 'Administrator' : ADMIN_USER.role),
      avatar: p?.avatar_url || ADMIN_USER.avatar,
    };
  }

  crumbs = computed(() => {
    const url = this.router.url;
    const parts = url.split('/').filter(Boolean);
    if (parts[0] === 'admin') parts.shift();
    const list = ['Admin'];
    for (const p of parts) {
      list.push(p.charAt(0).toUpperCase() + p.slice(1).replace(/-/g, ' '));
    }
    return list;
  });

  crumbPath(crumb: string): string {
    if (crumb === 'Admin') return '/admin/dashboard';
    const slug = crumb.toLowerCase().replace(/\s/g, '-');
    return `/admin/${slug}`;
  }

  ngOnInit() {
    void this.loadNotifications();
    void this.dashboardApi.refreshSidebarCounts();
    if (typeof document !== 'undefined') {
      const onVisibility = () => {
        if (document.visibilityState === 'visible') {
          void this.dashboardApi.refreshSidebarCounts();
        }
      };
      const onDocClick = (event: MouseEvent) => {
        const target = event.target as Node | null;
        const wrap = this.searchWrap()?.nativeElement;
        if (this.searchOpen() && wrap && target && !wrap.contains(target)) {
          this.searchOpen.set(false);
        }
        if (this.state.notifOpen()) {
          this.state.closeNotif();
        }
      };
      document.addEventListener('visibilitychange', onVisibility);
      document.addEventListener('click', onDocClick);
      this.destroyRef.onDestroy(() => {
        document.removeEventListener('visibilitychange', onVisibility);
        document.removeEventListener('click', onDocClick);
        if (this.searchDebounce) {
          clearTimeout(this.searchDebounce);
        }
      });
    }
  }

  @HostListener('window:keydown', ['$event'])
  onGlobalKeydown(event: KeyboardEvent): void {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openSearchInput();
    } else if (event.key === 'Escape' && (this.searchOpen() || this.mobileSearchOpen())) {
      this.closeSearch();
    }
  }

  openSearchInput(): void {
    this.state.closeNotif();
    this.mobileSearchOpen.set(true);
    this.searchOpen.set(true);
    setTimeout(() => {
      const el = this.searchInputEl()?.nativeElement;
      if (el) {
        el.focus();
        el.select();
      }
    }, 0);
  }

  closeSearch(): void {
    this.searchOpen.set(false);
    this.mobileSearchOpen.set(false);
    this.activeSearchIndex.set(-1);
    this.searchInputEl()?.nativeElement?.blur();
  }

  clearSearch(): void {
    if (this.searchDebounce) {
      clearTimeout(this.searchDebounce);
      this.searchDebounce = null;
    }
    this.searchSeq++;
    this.state.search.set('');
    this.apiSearchGroups.set([]);
    this.searchError.set('');
    this.searchLoading.set(false);
    this.activeSearchIndex.set(-1);
    this.searchInputEl()?.nativeElement?.focus();
  }

  onSearchFocus(): void {
    this.state.closeNotif();
    if (this.state.search().trim().length > 0) {
      this.searchOpen.set(true);
    }
  }

  onSearchChange(value: string): void {
    this.state.search.set(value);
    this.activeSearchIndex.set(-1);
    this.searchError.set('');

    if (this.searchDebounce) {
      clearTimeout(this.searchDebounce);
      this.searchDebounce = null;
    }

    const trimmed = value.trim();
    if (!trimmed) {
      this.searchSeq++;
      this.apiSearchGroups.set([]);
      this.searchLoading.set(false);
      this.searchOpen.set(false);
      return;
    }

    this.searchOpen.set(true);

    if (trimmed.length < 2) {
      this.searchSeq++;
      this.apiSearchGroups.set([]);
      this.searchLoading.set(false);
      return;
    }

    const seq = ++this.searchSeq;
    this.searchLoading.set(true);
    this.searchDebounce = setTimeout(() => {
      void this.executeSearch(trimmed, seq);
    }, 220);
  }

  retrySearch(): void {
    const trimmed = this.state.search().trim();
    if (trimmed.length < 2) return;
    const seq = ++this.searchSeq;
    this.searchError.set('');
    this.searchLoading.set(true);
    void this.executeSearch(trimmed, seq);
  }

  private async executeSearch(query: string, seq: number): Promise<void> {
    try {
      const response = await this.dashboardApi.searchGlobal(query);
      if (seq !== this.searchSeq) return;
      this.apiSearchGroups.set(response.groups);
      this.searchError.set('');
    } catch (err: any) {
      if (seq !== this.searchSeq) return;
      this.apiSearchGroups.set([]);
      this.searchError.set(err?.message || 'Search failed. Please try again.');
    } finally {
      if (seq === this.searchSeq) {
        this.searchLoading.set(false);
      }
    }
  }

  onSearchKeydown(event: KeyboardEvent): void {
    const items = this.flatSearchItems();
    if (event.key === 'ArrowDown') {
      if (items.length === 0) return;
      event.preventDefault();
      this.searchOpen.set(true);
      this.activeSearchIndex.update((idx) => (idx + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      if (items.length === 0) return;
      event.preventDefault();
      this.searchOpen.set(true);
      this.activeSearchIndex.update((idx) => (idx <= 0 ? items.length - 1 : idx - 1));
    } else if (event.key === 'Enter') {
      const idx = this.activeSearchIndex();
      const target = idx >= 0 && idx < items.length ? items[idx] : items[0];
      if (target) {
        event.preventDefault();
        this.selectSearchResult(target);
      }
    }
  }

  isSearchItemActive(item: AdminSearchResultItem): boolean {
    const idx = this.activeSearchIndex();
    if (idx < 0) return false;
    return this.flatSearchItems()[idx]?.id === item.id;
  }

  selectSearchResult(item: AdminSearchResultItem): void {
    this.searchOpen.set(false);
    this.mobileSearchOpen.set(false);
    this.activeSearchIndex.set(-1);
    void this.router.navigate([item.route], {
      queryParams: item.queryParams ?? {},
    });
  }

  async loadNotifications() {
    try {
      const list = await this.cmsApi.adminListNotifications();
      this.notifications.set(list);
    } catch {
      // Keep empty if unauthenticated or error
    }
  }

  async onNotifClick(n: AdminNotificationItem) {
    if (!n.read) {
      try {
        await this.cmsApi.adminMarkNotificationRead(n.id);
        this.notifications.update((list) =>
          list.map((item) => (item.id === n.id ? { ...item, read: true } : item))
        );
      } catch {}
    }
    if (n.link) {
      this.state.closeNotif();
      void this.router.navigateByUrl(n.link);
    }
  }

  async markAllRead() {
    try {
      await this.cmsApi.adminMarkAllNotificationsRead();
      this.notifications.update((list) =>
        list.map((item) => ({ ...item, read: true }))
      );
    } catch {}
  }

  shortDate(iso?: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  toggleNotif(e: Event) {
    e.stopPropagation();
    this.state.toggleNotif();
    if (this.state.notifOpen()) {
      void this.loadNotifications();
    }
  }

  closeMobile() {
    this.state.mobileOpen.set(false);
  }

  notifIcon(type: string): string {
    switch (type) {
      case 'user': return 'ri-user-line';
      case 'event': return 'ri-calendar-line';
      case 'comment': return 'ri-chat-3-line';
      case 'contact': return 'ri-mail-line';
      case 'vote': return 'ri-checkbox-circle-line';
      case 'gallery': return 'ri-image-line';
      default: return 'ri-notification-3-line';
    }
  }

  logout() {
    this.auth.signOut();
  }

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.state.closeNotif();
        this.closeMobile();
        this.searchOpen.set(false);
        this.mobileSearchOpen.set(false);
        const contentEl = this.mainContent()?.nativeElement;
        if (contentEl) {
          contentEl.scrollTop = 0;
        }
        void this.dashboardApi.refreshSidebarCounts();
      });
  }
}
