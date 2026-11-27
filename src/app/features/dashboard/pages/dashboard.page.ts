import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, Subject, catchError, exhaustMap, finalize, forkJoin, merge, of, timer } from 'rxjs';
import { OperationsApiService, Product, ReplenishmentAlert, ReportSummary, Sale } from '../../../core/services/operations-api.service';
import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { MetricCardComponent } from '../../../shared/components/metric-card/metric-card.component';

@Component({
  selector: 'app-dashboard-page', standalone: true,
  imports: [DatePipe, RouterLink, PageHeaderComponent, MetricCardComponent],
  template: `<section class="page dashboard">
    <div class="heading-block"><p class="eyebrow">{{workspaceLabel()}}</p><app-page-header [title]="'Buen día, '+firstName()" subtitle="Elige tu siguiente tarea y revisa los resultados disponibles para tu acceso."><button class="button" type="button" [disabled]="refreshing()" (click)="refresh()">{{refreshing()?'Actualizando…':'Actualizar resumen'}}</button></app-page-header></div>
    <section class="panel toolbar" aria-label="Recorrido de StockMind"><div><h2>De la venta a la próxima compra</h2><p>Productos → Ventas → Revisar reposición → Compras → Confirmar llegada.</p><p class="muted">Las ventas descuentan existencias. La llegada de una compra las aumenta. Las recomendaciones te ayudan a decidir qué comprar.</p></div><a class="button" routerLink="/guia">Ver cómo funciona</a></section>
    @if(error()){<p class="data-state data-state--error" role="alert">{{error()}}</p>}
    @if(loading()){<p class="data-state">Cargando tu resumen…</p>}@else{
      <div class="metrics" aria-label="Cifras principales">
        @if(permissions.hasAction('action-reports-view')){
          <app-metric-card label="Ventas registradas" [value]="summary()?.sales ?? 'Sin datos'" hint="Todo el historial registrado" />
          <app-metric-card label="Importe de ventas" [value]="summary()?money(summary()!.revenue):'Sin datos'" hint="Total acumulado; no representa utilidad" />
          <app-metric-card label="Productos sin existencias" [value]="summary()?.stockouts ?? 'Sin datos'" hint="Catálogo activo con saldo cero" tone="warning" />
        }@else if(permissions.hasAction('action-sales-view')){
          <app-metric-card label="Ventas registradas" [value]="salesTotal() ?? 'Sin datos'" hint="Todo el historial, no solo las filas visibles" />
        }
        @if(permissions.hasAction('action-alerts-view')){<app-metric-card label="Productos por revisar para reposición" [value]="alertsTotal() ?? 'Sin datos'" hint="Llegaron al nivel de reposición o al mínimo" tone="warning" />}
      </div>
      <div class="operations-grid">
        <aside class="panel quick-actions"><div><p class="section-kicker">Tu siguiente paso</p><h2>Tareas disponibles</h2><p>Accesos según las funciones asignadas a tu usuario.</p></div><nav aria-label="Tareas disponibles">
          @for(action of quickActions();track action.route;let i=$index){<a [routerLink]="action.route"><span>{{i+1}}</span><div><strong>{{action.label}}</strong><small>{{action.hint}}</small></div><b aria-hidden="true">→</b></a>}
        </nav></aside>
        @if(permissions.hasAction('action-alerts-view')){
          <article class="panel priorities"><header class="panel-heading"><div><p class="section-kicker">Necesidades de compra</p><h2>Productos que requieren atención</h2></div><a routerLink="/alertas">Ver reporte</a></header>
            @if(alertsTotal()===null){<p class="empty-copy">No se pudo consultar la reposición. Vuelve a actualizar el resumen.</p>}@else if(!priorities().length){<p class="empty-copy">No hay productos que hayan alcanzado su nivel de reposición.</p>}@else{
              <ol>@for(item of priorities();track item.id;let i=$index){<li><span class="priority-number">{{i+1}}</span><div class="priority-copy"><strong>{{item.productName}}</strong><small>{{item.sku}} · Disponible: {{item.currentStock}} unidades · Nivel para reponer: {{item.reorderPoint}}</small><small>Revisa la cantidad sugerida antes de preparar una compra.</small></div><div class="suggestion"><small>Cantidad sugerida</small><strong>{{item.suggestedQuantity}} un.</strong></div></li>}</ol>
            }
          </article>
        }
      </div>
      @if(permissions.hasAction('action-sales-view')){
        <section class="recent-sales"><header class="panel-heading"><div><p class="section-kicker">Seguimiento</p><h2>Últimas ventas registradas</h2></div><a routerLink="/ventas">Ver historial completo</a></header>
          @if(salesTotal()===null){<p class="data-state">No se pudo consultar el historial de ventas.</p>}@else if(!recentSales().length){<p class="data-state">Todavía no hay ventas registradas.</p>}@else{
            <div class="data-table-wrap"><table class="data-table"><thead><tr><th scope="col">Fecha (Perú)</th><th scope="col">Productos</th><th scope="col" class="number">Unidades</th><th scope="col" class="number">Total</th></tr></thead><tbody>@for(sale of recentSales();track sale.id){<tr><td>{{sale.createdAtUtc | date:'dd/MM/yyyy HH:mm':'-0500'}}</td><td>{{describe(sale)}}</td><td class="number">{{units(sale)}}</td><td class="number">{{money(sale.total)}}</td></tr>}</tbody></table></div>
          }
        </section>
      }
      <footer class="page-footer"><span>Actualización automática cada 30 segundos. Ventas: todo el historial. Existencias: saldos actuales.</span><span>Última consulta completa: {{updatedAt()?(updatedAt() | date:'dd/MM/yyyy HH:mm:ss':'-0500'):'Pendiente'}} (hora de Perú).</span></footer>
    }
  </section>`,
  styles: [`
    .dashboard{gap:24px}.attention-banner{display:flex;align-items:center;gap:12px;padding:12px 16px;border:1px solid #fde68a;border-left:3px solid var(--sm-warning);border-radius:0;background:var(--sm-warning-soft)}.attention-icon{width:24px;height:24px;display:grid;place-items:center;flex:0 0 auto;border-radius:50%;color:#fff;background:var(--sm-warning);font-size:12px;font-weight:700}.attention-banner strong{font-size:13px}.attention-banner p{margin:2px 0 0;color:var(--sm-muted);font-size:12px}.attention-banner>a{margin-left:auto}.secondary-button{min-height:32px;display:inline-flex;align-items:center;gap:8px;padding:0 10px;border:1px solid #d6b75f;border-radius:var(--sm-radius);color:#713f12;background:#fff;font-size:12px;font-weight:600;white-space:nowrap}.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.operations-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(300px,.8fr);gap:16px}.panel-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid var(--sm-border)}.panel-heading h2,.quick-actions h2{margin:0;color:var(--sm-text);font-size:18px;line-height:26px}.panel-heading>a{color:var(--sm-tertiary);font-size:12px;font-weight:600}.section-kicker{margin:0 0 4px;color:var(--sm-muted);font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase}.priorities ol{margin:0;padding:0;list-style:none}.priorities li{display:grid;grid-template-columns:28px minmax(0,1fr) auto;align-items:center;gap:12px;min-height:52px;padding:8px 0;border-top:1px solid var(--sm-border)}.priority-number{width:24px;height:24px;display:grid;place-items:center;border-radius:var(--sm-radius-small);color:var(--sm-warning);background:var(--sm-warning-soft);font-size:11px;font-weight:600}.priority-copy{display:grid;gap:2px;min-width:0}.priority-copy strong{overflow:hidden;font-size:13px;text-overflow:ellipsis;white-space:nowrap}.priority-copy small,.suggestion small{color:var(--sm-muted);font-size:11px}.suggestion{display:grid;gap:2px;text-align:right}.suggestion strong{font-size:13px}.quick-actions{display:grid;align-content:start;gap:12px}.quick-actions nav{display:grid}.quick-actions a{display:grid;grid-template-columns:28px minmax(0,1fr) auto;align-items:center;gap:10px;min-height:52px;padding:8px 0;border-top:1px solid var(--sm-border)}.quick-actions a>span{color:var(--sm-primary);font-size:11px;font-weight:600}.quick-actions a div{display:grid;gap:2px}.quick-actions a strong{font-size:13px}.quick-actions a small{color:var(--sm-muted);font-size:11px}.quick-actions a b{color:var(--sm-tertiary)}.recent-sales{padding:16px;background:#fff;border:1px solid var(--sm-border);box-shadow:var(--sm-shadow)}@media(max-width:1050px){.operations-grid{grid-template-columns:1fr}.quick-actions nav{grid-template-columns:repeat(3,1fr);gap:8px}.quick-actions a{grid-template-columns:1fr;padding:12px;border:1px solid var(--sm-border);border-radius:var(--sm-radius)}.quick-actions a>b{display:none}}@media(max-width:800px){.heading-block .eyebrow,.heading-block .new-sale{display:none}.attention-banner{align-items:flex-start}.attention-banner>a{display:none}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.metrics app-metric-card:first-child{grid-column:1/-1}.operations-grid{gap:16px}.priorities,.quick-actions{padding:16px}.quick-actions nav{grid-template-columns:1fr}.quick-actions a{grid-template-columns:28px minmax(0,1fr) auto;padding:8px 0;border-width:1px 0 0;border-radius:0}.quick-actions a>b{display:block}.recent-sales{display:none}.page-footer{display:none}}@media(max-width:430px){.dashboard{gap:16px}.metrics{gap:8px}.attention-banner{padding:12px}.priority-copy small{white-space:normal}.suggestion small{display:none}}
   .page-footer{display:flex;gap:12px;flex-wrap:wrap;color:var(--sm-muted);font-size:12px}.priority-copy strong{white-space:normal}@media(max-width:800px){.page-footer{display:flex}.recent-sales{display:block}}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly api=inject(OperationsApiService);private readonly auth=inject(AuthService);readonly permissions=inject(NavigationService);private readonly refreshRequests=new Subject<void>();
  readonly summary=signal<ReportSummary|null>(null);readonly products=signal<Product[]>([]);readonly alerts=signal<ReplenishmentAlert[]>([]);readonly sales=signal<Sale[]>([]);
  readonly alertsTotal=signal<number|null>(null);readonly salesTotal=signal<number|null>(null);readonly loading=signal(true);readonly refreshing=signal(false);readonly error=signal('');readonly updatedAt=signal<string|null>(null);
  readonly firstName=computed(()=>this.auth.user()?.name.split(' ')[0]??'Usuario');
  readonly workspaceLabel=computed(()=>this.auth.hasAnyRole(['ADMIN'])?'Resumen de administración':this.auth.hasAnyRole(['ANALYST'])?'Análisis y seguimiento':'Operación diaria');
  readonly priorities=computed(()=>this.alerts().slice(0,4));readonly recentSales=computed(()=>this.sales().slice(0,5));
  readonly quickActions=computed(()=>{
    const operations=[
      {permission:'action-sales-view',route:'/ventas',label:this.permissions.hasAction('action-sales-create')?'Registrar una venta':'Consultar ventas',hint:'Las ventas confirmadas descuentan existencias'},
      {permission:'action-inventory-view',route:'/inventario',label:'Consultar y controlar stock',hint:'Entradas, salidas y ajustes auditados'},
      {permission:'action-purchases-view',route:'/compras',label:'Seguimiento de compras',hint:'Solicitud, aprobación y recepción'},
      {permission:'action-products-view',route:'/productos',label:'Consultar productos',hint:'Catálogo y parámetros de reposición'},
    ];
    const analysis=[
      {permission:'action-reports-view',route:'/reportes',label:'Revisar ventas y existencias',hint:'Resultados calculados desde las operaciones'},
      {permission:'action-alerts-view',route:'/alertas',label:'Revisar reposición',hint:'Productos que requieren atención y compra sugerida'},
      {permission:'action-forecast-view',route:'/predicciones',label:'Consultar demanda estimada',hint:'Unidades previstas para las próximas semanas'},
      {permission:'action-analytics-view',route:'/analitica',label:'Consultar calidad del pronóstico',hint:'Diferencias entre lo observado y lo estimado'},
    ];
    return (this.auth.hasAnyRole(['ANALYST'])&&!this.auth.hasAnyRole(['ADMIN'])?[...analysis,...operations]:[...operations,...analysis]).filter(a=>this.permissions.hasAction(a.permission)).slice(0,6);
  });
  constructor(){
    effect(onCleanup=>{
      const rights=this.permissions.actionIds();if(!rights.size)return;
      const summary=rights.has('action-reports-view'),products=rights.has('action-products-view'),alerts=rights.has('action-alerts-view'),sales=rights.has('action-sales-view');
      this.summary.set(null);this.products.set([]);this.alerts.set([]);this.sales.set([]);this.salesTotal.set(null);this.alertsTotal.set(null);this.loading.set(true);this.updatedAt.set(null);
      const sub=merge(timer(0,30_000),this.refreshRequests).pipe(exhaustMap(()=>{
        this.refreshing.set(true);this.error.set('');
        return forkJoin({summary:summary?this.safe(this.api.getSummary()):of(null),products:products?this.safe(this.api.listProducts(1,100)):of(null),alerts:alerts?this.safe(this.api.listAlerts(1,4)):of(null),sales:sales?this.safe(this.api.listSales(1,5)):of(null)}).pipe(finalize(()=>{this.loading.set(false);this.refreshing.set(false);}));
      })).subscribe(r=>{
        if(r.summary)this.summary.set(r.summary);if(r.products)this.products.set(r.products.items);if(r.alerts){this.alerts.set(r.alerts.items);this.alertsTotal.set(r.alerts.totalItems);}if(r.sales){this.sales.set(r.sales.items);this.salesTotal.set(r.sales.totalItems);}
        if((!summary||r.summary)&&(!products||r.products)&&(!alerts||r.alerts)&&(!sales||r.sales))this.updatedAt.set(new Date().toISOString());
      });onCleanup(()=>sub.unsubscribe());
    });
  }
  private safe<T>(request:Observable<T>):Observable<T|null>{return request.pipe(catchError(()=>{this.error.set('No se pudieron actualizar algunos datos. Los últimos resultados disponibles se conservan; vuelve a actualizar para completar la consulta.');return of(null);}));}
  refresh():void{this.refreshRequests.next();}
  describe(sale:Sale):string{return sale.details.map(d=>this.products().find(p=>p.id===d.productId)?.nombre??'Producto de un registro anterior').join(', ');}
  units(sale:Sale):number{return sale.details.reduce((sum,d)=>sum+d.quantity,0);}
  money(value:number):string{return new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(value);}
}
