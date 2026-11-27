import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NavigationService } from '../../core/services/navigation.service';
import { BehaviorSubject, catchError, combineLatest, EMPTY, finalize, switchMap, timer } from 'rxjs';
import { OperationsApiService, ReplenishmentAlert } from '../../core/services/operations-api.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { PredictionService } from '../predicciones/services/prediction.service';

const replenishmentInputLabels: Readonly<Record<string, string>> = {
  orderingCost: 'Costo por realizar un pedido',
  annualHoldingCost: 'Costo anual de almacenar una unidad',
  annualDemand: 'Demanda anual mayor que cero en el historial de ventas',
  weeklyDemand: 'Al menos cuatro semanas completas con ventas registradas',
};

@Component({
  selector: 'app-alertas-page',
  standalone: true,
  imports: [DatePipe, DecimalPipe, ReactiveFormsModule, RouterLink, PageHeaderComponent, PaginationComponent],
  template: `<section class="page">
    <app-page-header title="Qué necesito comprar" subtitle="Revisa por qué falta reponer un producto y decide cuánto pedir al proveedor." />
    <p class="decision-help">La demanda estimada indica cuánto podrías vender. La cantidad sugerida para comprar también considera tus existencias, la espera del proveedor y los costos. Antes de preparar otra compra, revisa las que ya están por recibir.</p>
    <div class="toolbar">
      <p class="muted" role="status">Actualización automática cada 30 segundos.
        @if (updatedAt()) {<span>Última consulta: {{updatedAt() | date:'dd/MM/yyyy HH:mm:ss':'-0500'}} (hora de Perú).</span>}
      </p>
      <button class="button" type="button" [disabled]="refreshing()" (click)="load(page())">{{refreshing()?'Consultando…':'Actualizar reporte'}}</button>
    </div>
    <form class="panel search-form" (submit)="applySearch($event)"><label for="replenishment-search">Buscar producto<input id="replenishment-search" type="search" maxlength="100" [formControl]="search" placeholder="Nombre o código del producto"></label><button class="button" type="submit">Consultar</button><button class="icon-button" type="button" (click)="clearSearch()">Limpiar</button></form>
    <details class="panel guide"><summary>Cómo leer este reporte</summary>
      <p><strong>Existencias:</strong> cantidad disponible del producto.</p>
      <p><strong>Nivel para reponer:</strong> al llegar a esa cantidad o quedar por debajo, conviene revisar una nueva compra.</p>
      <p><strong>Reserva de seguridad:</strong> cantidad prevista para cubrir variaciones en la demanda.</p>
      <p><strong>Cantidad sugerida:</strong> propuesta calculada con los datos disponibles. La compra se revisa y registra en Compras.</p>
    </details>
    @if (error()) {<p class="data-state data-state--error" role="alert">{{error()}}</p>}
    @if (loading()) {<p class="data-state" role="status">Consultando necesidades de reposición…</p>}
    @else if (!alerts().length && !error()) {<p class="data-state">No hay necesidades de reposición que coincidan con la consulta.</p>}
    @else if (alerts().length) {
      <div class="recommendations">@for (alert of alerts(); track alert.id) {
          <article class="panel recommendation" [attr.aria-label]="'Reposición de '+alert.productName">
            <header><div><h2>{{alert.productName}}</h2><small>Código: {{alert.sku}}</small></div><span class="status-chip status-chip--warning">{{alert.currentStock===0?'Sin existencias':alert.status==='SolicitudPendiente'?'Solicitud en revisión':alert.status==='CompraEnCurso'?'Compra por recibir':'Revisar compra'}}</span></header>
            <p class="reason"><strong>¿Por qué aparece?</strong>
              @if(alert.demandSource==='Unavailable'){ Quedan {{alert.currentStock}} unidades y alcanzaste el mínimo configurado de {{alert.minimumStock}}. Falta historial para calcular el nivel de reposición.}
              @else if(alert.currentStock<=alert.reorderPoint){ Quedan {{alert.currentStock}} unidades y el nivel calculado para revisar una compra es {{alert.reorderPoint}}.}
              @else{ Quedan {{alert.currentStock}} unidades y alcanzaste el mínimo configurado de {{alert.minimumStock}}.}
            </p>
            @if(alert.planningReason){<p class="reason" role="status">{{alert.planningReason}}</p>}
            <dl class="decision-numbers"><div><dt>Disponibles ahora</dt><dd>{{alert.currentStock | number:'1.0-2'}} <small>unidades</small></dd></div><div><dt>Demanda durante la espera</dt><dd>{{alert.demandSource==='Unavailable'?'Sin datos':(alert.demandDuringLeadTime | number:'1.0-2')}} <small>unidades en {{alert.leadTimeDays}} días</small></dd></div><div><dt>Reserva de seguridad</dt><dd>{{alert.demandSource==='Unavailable'?'Sin datos':(alert.safetyStock | number:'1.0-2')}} <small>unidades de protección</small></dd></div><div><dt>{{alert.suggestedQuantity===0?'Sin nueva compra':alert.missingInputs.length?'Cantidad provisional':'Compra sugerida'}}</dt><dd>{{alert.suggestedQuantity | number:'1.0-2'}} <small>unidades para revisar</small></dd></div></dl>
            @if(alert.approvedIncoming!==undefined){<p><strong>{{alert.approvedIncoming}} unidades aprobadas por recibir</strong> y {{alert.pendingApproval ?? 0}} en solicitudes sin aprobar. Las entradas aprobadas se descuentan de la necesidad de compra, pero no están disponibles para vender hasta confirmar su llegada.</p>}
            <p class="source"><strong>La demanda se basa en:</strong> {{alert.demandSource==='Unavailable'?'historial insuficiente para calcular':alert.demandSource==='Forecast'?methodLabel(alert.forecastMethod):'las ventas históricas'}}.
              @if(alert.demandSource==='Historical'){ Se usa el historial porque no hay un pronóstico compatible que cubra todo el plazo.}
            </p>
            <div class="calculation-state">
              <span class="status-chip" [class.status-chip--success]="alert.status==='Calculable'" [class.status-chip--warning]="alert.status!=='Calculable'">{{statusLabel(alert.status)}}</span>
              @if (alert.missingInputs.length) {
                <p>La planificación necesita completar o revisar estos datos:</p>
                <ul>@for (input of alert.missingInputs; track $index) {<li>{{inputLabel(input)}}</li>}</ul>
                @if(permissions.hasAction('action-products-create')){<a routerLink="/productos" [queryParams]="{search:alert.sku}">Revisar los datos de este producto →</a>}
              }
            </div>
            <div class="next-action"><p><strong>Antes de pedir:</strong> comprueba compras por recibir, presupuesto, espacio disponible y costos. Si el lote parece excesivo, revisa los parámetros del producto antes de usar la sugerencia.</p>
              @if(permissions.hasAction('action-forecast-create') && (alert.historyWeeks ?? 0)>=4){<button class="button" type="button" [disabled]="generatingId()!==null" (click)="generate(alert)">{{generatingId()===alert.productId?'Calculando…':'Calcular pronóstico con ventas registradas'}}</button>}
              @if(generationProductId()===alert.productId && generationMessage()){<p role="status">{{generationMessage()}}</p>}
              @if(alert.suggestedQuantity>0 && permissions.hasAction('action-purchases-create')){<a class="button" routerLink="/compras" [queryParams]="{productId:alert.productId,quantity:alert.suggestedQuantity}">Preparar compra</a>}
              @if(permissions.hasAction('action-purchases-view')){<a routerLink="/compras">Revisar compras en curso</a>}
              @if(!permissions.hasAction('action-purchases-create')){<small>Coordina la compra con la persona autorizada.</small>}
            </div>
            <div class="analysis">
              <details><summary>Entender la cantidad sugerida<span class="sr-only"> de {{alert.sku}}</span></summary>
                <dl>
                  <dt>Aporte a las ventas (clasificación ABC)</dt><dd>{{abcLabel(alert.abcClass)}}</dd>
                  <dt>Demanda anual usada en el cálculo</dt><dd>{{alert.annualDemand | number:'1.0-2'}} unidades</dd>
                  <dt>Stock mínimo configurado</dt><dd>{{alert.minimumStock}} unidades</dd>
                  <dt>Plazo de entrega</dt><dd>{{alert.leadTimeDays}} días</dd>
                  <dt>Demanda estimada durante la entrega</dt><dd>{{alert.demandSource==='Unavailable'?'Sin datos':(alert.demandDuringLeadTime | number:'1.0-2')}} unidades</dd>
                  @if(alert.targetStock!==undefined){<dt>Límite de cobertura tras recibir</dt><dd>{{alert.targetStock===null?'No calculable':alert.targetStock + ' unidades'}}</dd><dt>Existencias más entradas aprobadas</dt><dd>{{alert.inventoryPosition}} unidades</dd><dt>Semanas históricas completas</dt><dd>{{alert.historyWeeks}}</dd>}
                  <dt>Fuente de la demanda</dt><dd>{{alert.demandSource==='Unavailable'?'Historial insuficiente':alert.demandSource==='Forecast'?'Pronóstico de demanda':'Historial de ventas'}}</dd>
                  @if (alert.forecastId) {
                    <dt>Cálculo de la estimación</dt><dd>{{methodLabel(alert.forecastMethod)}}</dd>
                    <dt>Última semana del historial usado</dt><dd>{{alert.forecastCutoffDate | date:'dd/MM/yyyy':'UTC'}}</dd>
                  }
                  @if (alert.forecastReason) {<dt>Motivo de la fuente utilizada</dt><dd>{{alert.forecastReason}}</dd>}
                  <dt>Tamaño de pedido por costo (EOQ)</dt><dd>{{alert.eoq===null?'No disponible con los datos actuales':((alert.eoq | number:'1.0-2')+' unidades')}}</dd>
                </dl>
                <p>El historial y el plazo definen la reserva y el límite de cobertura. Cuando hay muchas semanas sin ventas, se consideran los picos observados. Las compras aprobadas reducen la cantidad sugerida. Confirma sus fechas de llegada.</p>
                @if(permissions.hasAction('action-analytics-view')){<a routerLink="/analitica" [queryParams]="{sku:alert.sku}">Revisar el error del pronóstico</a>}
                @if (alert.forecastId) {
                  <details class="technical"><summary>Identificadores del cálculo</summary>
                    <p>Permiten identificar qué modelo y datos produjeron la estimación.</p>
                    <dl><dt>Versión del modelo</dt><dd>{{alert.forecastModelVersion}}</dd><dt>Versión de los datos</dt><dd>{{alert.forecastDatasetVersion}}</dd></dl>
                  </details>
                }
              </details>
            </div>
          </article>
        }</div>
      <app-pagination [page]="page()" [pageSize]="pageSize()" [totalItems]="totalItems()" [totalPages]="totalPages()" controlId="alerts-page-size" (pageChange)="load($event)" (pageSizeChange)="changePageSize($event)" />
    }
  </section>`,
  styles: [`
    .recommendations{display:grid;gap:20px}.recommendation{display:grid;gap:16px}.recommendation header{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.recommendation h2{font-size:21px;margin:0}.recommendation p{margin:0}.decision-help{line-height:1.7;margin:0;max-width:90ch}.decision-numbers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin:0;padding:16px 0;border-block:1px solid var(--sm-border)}.decision-numbers dt{font-size:12px;color:var(--sm-muted);margin:0}.decision-numbers dd{font-size:24px;font-weight:700;margin:8px 0 0}.decision-numbers small{font-weight:400}.recommendation .next-action,.recommendation .calculation-state,.recommendation .analysis{min-width:0;max-width:none}.next-action a+a{margin-left:16px}.source{color:var(--sm-muted);font-size:13px}.next-action{padding-top:16px;border-top:1px solid var(--sm-border)}.recommendation a:not(.button){color:var(--sm-blue);text-decoration:underline}@media(max-width:650px){.decision-numbers{grid-template-columns:repeat(2,minmax(0,1fr))}.recommendation header{flex-wrap:wrap}.next-action a+a{display:block;margin-left:0}}
    .next-action button{margin-top:10px;margin-right:12px}.toolbar{flex-wrap:wrap}.toolbar p{margin:0;font-size:12px}.toolbar span,small{display:block}
    td{vertical-align:top}small{margin-top:6px;color:var(--sm-muted);font-size:12px;line-height:1.5}
    .calculation-state{min-width:220px;max-width:300px}.analysis{min-width:170px;max-width:320px}
    p{line-height:1.6}.calculation-state p{font-size:12px;margin:8px 0}ul{padding-left:18px;font-size:12px}
    summary{cursor:pointer;font-weight:600;color:var(--sm-primary)}summary:focus-visible{outline:2px solid var(--sm-blue);outline-offset:4px}
    dl{font-size:12px;margin:12px 0}dt{font-weight:600;margin-top:10px}dd{margin:3px 0;overflow-wrap:anywhere}
    .analysis p{font-size:12px}.technical{margin-top:12px}.guide p{margin:10px 0 0;font-size:13px}
    .search-form{display:flex;gap:12px;align-items:end;flex-wrap:wrap}.search-form label{display:grid;gap:6px;flex:1}.search-form input{padding:8px;border:1px solid var(--sm-border);border-radius:var(--sm-radius)}.next-action{min-width:190px;max-width:250px}.next-action a{margin-top:10px}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertasPage {
  private readonly api = inject(OperationsApiService);
  private readonly predictions = inject(PredictionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly generatingId = signal<string | null>(null);
  readonly generationProductId = signal<string | null>(null);
  readonly generationMessage = signal('');
  readonly permissions = inject(NavigationService);
  readonly search = new FormControl('', {nonNullable:true});
  private readonly requests = new BehaviorSubject({page: 1, size: 10, search: ''});
  readonly alerts = signal<ReplenishmentAlert[]>([]);
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal('');
  readonly updatedAt = signal<string | null>(null);
  readonly page = signal(1);
  readonly pageSize = signal(10);
  readonly totalItems = signal(0);
  readonly totalPages = signal(0);

  constructor() {
    combineLatest([this.requests, timer(0, 30_000)]).pipe(
      switchMap(([request]) => {
        this.refreshing.set(true);
        return this.api.listAlerts(request.page, request.size, request.search).pipe(
          catchError(() => {
            this.error.set('No se pudo actualizar el reporte de reposición. Los resultados anteriores, si los hay, se conservan hasta la próxima consulta.');
            return EMPTY;
          }),
          finalize(() => {this.loading.set(false); this.refreshing.set(false);}),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(response => {
      this.alerts.set(response.items); this.page.set(response.page);
      this.pageSize.set(response.pageSize); this.totalItems.set(response.totalItems); this.totalPages.set(response.totalPages);
      this.updatedAt.set(new Date().toISOString()); this.error.set('');
    });
  }

  load(page: number): void { this.requests.next({...this.requests.value,page,size:this.pageSize()}); }
  generate(alert: ReplenishmentAlert): void {
    if(this.generatingId()!==null || !this.permissions.hasAction('action-forecast-create')) return;
    this.generatingId.set(alert.productId); this.generationProductId.set(alert.productId); this.generationMessage.set('');
    this.predictions.generate(alert.productId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(()=>this.generatingId.set(null)),
    ).subscribe({
      next:()=>{this.generationMessage.set('Pronóstico guardado. Se está consultando la reposición actualizada; revisa también las semanas y el método en Cuánto podría vender.');this.load(this.page());},
      error:()=>this.generationMessage.set('No se pudo calcular el pronóstico. Comprueba el historial y la disponibilidad del servicio analítico antes de intentar nuevamente.'),
    });
  }
  changePageSize(size: number): void { this.requests.next({...this.requests.value,page:1,size}); }
  applySearch(event: Event): void { event.preventDefault();this.alerts.set([]);this.loading.set(true);this.requests.next({...this.requests.value,page:1,search:this.search.value.trim()}); }
  clearSearch(): void {this.search.reset();this.alerts.set([]);this.loading.set(true);this.requests.next({...this.requests.value,page:1,search:''});}
  inputLabel(input: string): string { return replenishmentInputLabels[input] ?? 'Otro dato de configuración del producto'; }
  statusLabel(status: string): string { return ({Calculable:'Cálculo disponible',InsumosPendientes:'Cálculo parcial',SolicitudPendiente:'Revisar solicitud existente',CompraEnCurso:'Esperar o verificar la recepción',HistorialInsuficiente:'Sin historial suficiente'} as Record<string,string>)[status]??'Revisión pendiente'; }
  abcLabel(value: string): string {
    return ({A: 'A · Mayor aporte a los ingresos', B: 'B · Aporte intermedio a los ingresos', C: 'C · Menor aporte a los ingresos'} as Record<string, string>)[value] ?? 'Sin clasificación';
  }
  methodLabel(method: string | null): string {
    return method==='xgboost'?'Aprendizaje automático (XGBoost)':method==='moving_average_4'?'Promedio de las últimas 4 semanas':'Método sin identificar';
  }
}
