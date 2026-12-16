import {
  Component,
  signal,
  computed,
  inject,
  HostListener,
  effect,
  OnDestroy,
  OnInit,
  AfterViewInit,
  ElementRef,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { NAV_ITEMS, NavItem } from '../../data';
import { MemberAuthService } from '../../services/member-auth';
import { VotingService } from '@astec/api-client';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class Navbar implements OnInit, AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly votingService = inject(VotingService);
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  readonly auth = inject(MemberAuthService);

  readonly items: NavItem[] = NAV_ITEMS;
  readonly hasActiveElection = signal(false);

  readonly filteredNavItems = computed(() => {
    return this.items.filter((item) => {
      if (item.path === '/vote') {
        return this.hasActiveElection();
      }
      return true;
    });
  });

  readonly scrolled = signal(false);
  readonly open = signal(false);
  readonly activeNavIndex = signal(0);
  readonly focusedNavIndex = signal(0);

  private routerSub: Subscription;
  private resizeObserver: ResizeObserver | null = null;
  private focusFrame: number | null = null;

  constructor() {
    this.routerSub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.syncActiveNavIndex();
        this.close();
      });
    this.syncActiveNavIndex();

    effect(() => {
      const isOpen = this.open();
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('nav-drawer-active', isOpen);
        document.documentElement.classList.toggle('nav-drawer-active', isOpen);
      }
    });
  }

  ngOnInit(): void {
    void this.checkActiveElections();
  }

  ngAfterViewInit(): void {
    this.syncNavbarHeight();
    if (typeof window !== 'undefined' && typeof ResizeObserver !== 'undefined') {
      const navEl = this.hostRef.nativeElement.querySelector('.nav');
      if (navEl) {
        this.resizeObserver = new ResizeObserver(() => {
          this.syncNavbarHeight();
        });
        this.resizeObserver.observe(navEl);
      }
    }
  }

  private syncNavbarHeight(): void {
    if (typeof document === 'undefined' || this.open()) {
      return;
    }
    const navEl = this.hostRef.nativeElement.querySelector('.nav') as HTMLElement | null;
    if (!navEl) {
      return;
    }
    const height = Math.round(navEl.getBoundingClientRect().height);
    if (height > 0) {
      document.documentElement.style.setProperty('--navbar-height', `${height}px`);
    }
  }

  async checkActiveElections(): Promise<void> {
    try {
      const elections = await this.votingService.getActiveElections();
      const now = new Date();
      const active = (elections || []).some((e) => {
        const start = new Date(e.start_date);
        const end = new Date(e.end_date);
        return start <= now && end >= now;
      });
      this.hasActiveElection.set(active);
      this.syncActiveNavIndex();
    } catch {
      this.hasActiveElection.set(false);
      this.syncActiveNavIndex();
    }
  }

  @HostListener('window:scroll')
  onScroll() {
    this.scrolled.set(window.scrollY > 20);
  }

  @HostListener('window:resize')
  onResize() {
    if (window.innerWidth > 1279 && this.open()) {
      this.close();
    } else if (this.open()) {
      this.onDrawerScroll();
    }
  }

  @HostListener('window:keydown.escape')
  onEscape() {
    if (this.open()) {
      this.close();
    }
  }

  toggle() {
    this.open.update((v) => !v);
    if (this.open() && typeof window !== 'undefined') {
      this.focusedNavIndex.set(this.activeNavIndex());
      window.requestAnimationFrame(() => this.centerActiveNavItem());
    }
  }

  isNavNeighbor(index: number): boolean {
    return Math.abs(index - this.focusedNavIndex()) === 1;
  }

  isNavFar(index: number): boolean {
    return Math.abs(index - this.focusedNavIndex()) === 2;
  }

  isNavDistant(index: number): boolean {
    return Math.abs(index - this.focusedNavIndex()) > 2;
  }

  isNavFocused(index: number): boolean {
    return index === this.focusedNavIndex();
  }

  onDrawerScroll(): void {
    if (!this.open() || typeof window === 'undefined' || this.focusFrame !== null) return;

    this.focusFrame = window.requestAnimationFrame(() => {
      this.focusFrame = null;
      this.syncFocusedNavItem();
    });
  }

  navPosition(): string {
    const total = this.filteredNavItems().length;
    return `${String(this.activeNavIndex() + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  }

  private syncActiveNavIndex(): void {
    const currentPath = this.router.url.split(/[?#]/)[0];
    const index = this.filteredNavItems().findIndex(
      (item) => currentPath === item.path || (item.path !== '/' && currentPath.startsWith(`${item.path}/`)),
    );
    this.activeNavIndex.set(index < 0 ? 0 : index);
  }

  private centerActiveNavItem(): void {
    const list = this.hostRef.nativeElement.querySelector('.drawer-nav-list');
    if (!(list instanceof HTMLElement)) return;
    const items = Array.from(list.querySelectorAll<HTMLElement>('.drawer-nav-item'));
    const active = list.querySelector('.drawer-nav-item.active') as HTMLElement | null;
    if (!(active instanceof HTMLElement)) return;

    const activeIndex = items.indexOf(active);
    if (activeIndex >= 0) this.focusedNavIndex.set(activeIndex);

    const listBounds = list.getBoundingClientRect();
    const activeBounds = active.getBoundingClientRect();
    const top =
      list.scrollTop +
      activeBounds.top -
      listBounds.top -
      (list.clientHeight - activeBounds.height) / 2;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    list.scrollTo({ top, behavior });
  }

  private syncFocusedNavItem(): void {
    const list = this.hostRef.nativeElement.querySelector('.drawer-nav-list');
    if (!(list instanceof HTMLElement) || list.clientHeight === 0) return;

    const items = Array.from(list.querySelectorAll<HTMLElement>('.drawer-nav-item'));
    if (items.length === 0) return;

    const focusPoint = list.scrollTop + list.clientHeight / 2;
    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;
    items.forEach((item, index) => {
      const itemCenter = item.offsetTop + item.offsetHeight / 2;
      const distance = Math.abs(itemCenter - focusPoint);
      if (distance < closestDistance) {
        closestIndex = index;
        closestDistance = distance;
      }
    });
    this.focusedNavIndex.set(closestIndex);
  }

  close() {
    this.open.set(false);
  }

  onAvatarError(event: Event) {
    const img = event.target as HTMLImageElement;
    img.src = '/images/empty/avatar-fallback.jpg';
  }

  async signOut() {
    this.close();
    await this.auth.signOut();
  }

  ngOnDestroy() {
    this.routerSub.unsubscribe();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.focusFrame !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.focusFrame);
      this.focusFrame = null;
    }
    if (typeof document !== 'undefined') {
      document.body.classList.remove('nav-drawer-active');
      document.documentElement.classList.remove('nav-drawer-active');
    }
  }
}
