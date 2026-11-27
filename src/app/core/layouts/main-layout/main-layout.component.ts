import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationService } from '../../services/navigation.service';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NavbarComponent } from '../../../shared/components/navbar/navbar.component';
import { SidebarComponent } from '../../../shared/components/sidebar/sidebar.component';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NavbarComponent, SidebarComponent],
  template: `
    <div class="shell">
      <app-sidebar />
      <div class="work-area">
        <app-navbar />
        <main><nav class="help-nav" aria-label="Ayuda de uso"><a routerLink="/guia" routerLinkActive="help-active">Cómo usar StockMind</a></nav><router-outlet /></main>
      </div>
      @if(moreOpen()){
        <nav id="mobile-more" class="mobile-more" aria-label="Todas las secciones disponibles">@for(view of availableViews();track view.id){<a [routerLink]="view.route" (click)="moreOpen.set(false)">{{view.name}}</a>}</nav>
      }
      <nav class="mobile-nav" aria-label="Navegación móvil" [style.grid-template-columns]="'repeat('+(mobileLinks().length+1)+',1fr)'">
        @for(view of mobileLinks();track view.id){<a [routerLink]="view.route" routerLinkActive="active" (click)="moreOpen.set(false)">{{view.name}}</a>}
        <button type="button" [attr.aria-expanded]="moreOpen()" aria-controls="mobile-more" (click)="moreOpen.set(!moreOpen())">{{moreOpen()?'Cerrar menú':'Más secciones'}}</button>
      </nav>
    </div>
  `,
  styles: [`
    .help-nav{display:flex;justify-content:flex-end;margin-bottom:16px}.help-nav a{padding:8px 12px;border:1px solid var(--sm-border);border-radius:var(--sm-radius);background:var(--sm-surface);color:var(--sm-primary);font-size:13px}.help-nav a:hover,.help-nav .help-active{background:var(--sm-primary-soft);text-decoration:underline}
    .mobile-more{display:none}.mobile-nav button{border:0;background:var(--sm-surface);color:var(--sm-primary);font-size:12px}.shell{min-height:100vh;display:grid;grid-template-columns:256px minmax(0,1fr)}app-sidebar{position:sticky;top:0;height:100vh}.work-area{min-width:0}.work-area>main{width:100%;max-width:1480px;margin:0 auto;padding:32px}.mobile-nav{display:none}@media(max-width:800px){.mobile-more{display:grid;position:fixed;z-index:21;bottom:68px;left:0;right:0;max-height:65vh;overflow:auto;background:var(--sm-surface);border-top:1px solid var(--sm-border);padding:12px}.mobile-more a{padding:12px;border-bottom:1px solid var(--sm-border)}.shell{display:block}.shell>app-sidebar{display:none}.work-area>main{padding:24px 16px 88px}.mobile-nav{position:fixed;z-index:20;left:0;right:0;bottom:0;height:68px;display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--sm-border);background:#fff;box-shadow:0 -2px 6px rgb(15 23 42 / 6%)}.mobile-nav a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:var(--sm-muted);font-size:11px}.mobile-nav a span{font-size:18px;line-height:1}.mobile-nav a.active{color:var(--sm-primary);background:var(--sm-primary-soft)}}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent {
  private readonly navigation=inject(NavigationService);
  readonly moreOpen=signal(false);
  readonly availableViews=computed(()=>this.navigation.modules().flatMap(m=>m.submodules.flatMap(s=>s.views)));
  readonly mobileLinks=computed(()=>['/dashboard','/ventas','/inventario','/compras'].map(route=>this.availableViews().find(v=>v.route===route)).filter(v=>v!==undefined).slice(0,3));
}
