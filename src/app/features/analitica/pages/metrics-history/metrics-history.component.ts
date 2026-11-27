import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, EMPTY, finalize, switchMap, timer } from 'rxjs';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { ModelEvaluation } from '../../models/evaluation.model';
import { AnalyticsService } from '../../services/analytics.service';

@Component({
  selector: 'app-metrics-history',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink, ReactiveFormsModule, PageHeaderComponent, PaginationComponent],
  template: `<section class="page">
    <app-page-header title="Historial de calidad del pronóstico" subtitle="Consulta las comparaciones guardadas entre cantidades observadas y estimadas." />
    <div class="toolbar">
      <a class="button" routerLink="/analitica">Ver último resultado</a>
      <button class="button" type="button" [disabled]="refreshing()" (click)="load(page())">{{refreshing()?'Consultando…':'Actualizar reporte'}}</button>
    </div>
    <form class="panel report-filter" (submit)="applySearch($event)">
      <label for="history-sku">Filtrar por código del producto<input id="history-sku" type="search" [formControl]="sku" maxlength="100" placeholder="Todos los productos"></label>
      <button class="button" type="submit">Consultar</button>
    </form>
    <details class="panel"><summary>Qué significa cada resultado</summary>
      <p><strong>Error promedio (MAE):</strong> cuánto se desvía la estimación en promedio, en la unidad de demanda evaluada.</p>
      <p><strong>Error con énfasis en diferencias grandes (RMSE):</strong> destaca las estimaciones que se alejan más de lo observado.</p>
      <p><strong>Error porcentual (WAPE):</strong> diferencia absoluta total respecto a la demanda observada total. Puede superar el 100 %.</p>
      <p><strong>Ajuste del pronóstico (R²):</strong> indicador complementario; más cerca de 1 es mejor. Puede ser negativo.</p>
      <p>Para MAE, RMSE y WAPE, un valor menor significa menos error. Compara resultados que correspondan al mismo producto, periodo y unidad.</p>
    </details>
    <p class="update-status" role="status">Consulta automática cada 30 segundos. Las fechas corresponden al registro de cada evaluación y se muestran en hora de Perú.</p>
    @if (error()) {<p class="data-state data-state--error" role="alert">{{error()}}</p>}
    @if (loading()) {<p class="data-state">Consultando el historial…</p>}
    @else if (!items().length && !error()) {<p class="data-state">Aún no hay comparaciones registradas para mostrar.</p>}
    @else if (items().length) {
      <div class="data-table-wrap"><table class="data-table"><thead><tr>
        <th scope="col">Fecha de evaluación</th><th scope="col">Producto y periodo comparado</th>
        <th scope="col" class="number">Error promedio (MAE)</th>
        <th scope="col" class="number">Error ante diferencias grandes (RMSE)</th>
        <th scope="col" class="number">Error porcentual (WAPE)</th>
        <th scope="col" class="number">Ajuste (R²)</th>
      </tr></thead><tbody>
        @for (item of items(); track item.id) {<tr>
          <td>{{item.evaluatedAtUtc | date:'dd/MM/yyyy HH:mm':'-0500'}}</td>
          <td><strong>{{item.productName ?? 'Modelo registrado'}}</strong>
            @if (item.sku) {<p>Código: {{item.sku}}</p>}
            <p>{{item.evaluationKind==='historical_backtest'?'Prueba histórica automática':item.evaluationKind==='observed_forecast'?'Seguimiento de pronóstico':'Registro anterior'}}</p>
            @if (item.weeks?.length) {<p>Semanas que inician del {{item.weeks[0].weekStart | date:'dd/MM/yyyy':'UTC'}} al {{item.weeks[item.weeks.length-1].weekStart | date:'dd/MM/yyyy':'UTC'}}.</p>}
            @if (item.dataOrigin==='system_with_demo_data') {<p>Sistema con datos de demostración.</p>}
            <details><summary>Ver referencia</summary><p>Modelo: {{item.model}}</p><p>Evaluación: {{item.id}}</p>
              @if (item.modelVersion) {<p>Versión del modelo: {{item.modelVersion}}</p>}
              @if (item.datasetVersion) {<p>Datos de entrenamiento: {{item.datasetVersion}}</p>}
              @if (item.reason) {<p>{{item.reason}}</p>}
              @for (week of item.weeks ?? []; track week.weekStart) {<p>{{week.weekStart | date:'dd/MM/yyyy':'UTC'}}: {{week.actual | number:'1.0-2'}} unidades vendidas; {{week.predicted | number:'1.0-2'}} estimadas.</p>}
            </details>
          </td>
          <td class="number">{{item.mae | number:'1.2-4'}}</td>
          <td class="number">{{item.rmse | number:'1.2-4'}}</td>
          <td class="number">{{item.wape===null?'No calculable':((item.wape | number:'1.2-4')+' %')}}</td>
          <td class="number">{{item.r2===null?'No calculable':(item.r2 | number:'1.2-4')}}</td>
        </tr>}
      </tbody></table></div>
      <app-pagination [page]="page()" [pageSize]="pageSize()" [totalItems]="totalItems()" [totalPages]="totalPages()" controlId="evaluations-page-size" (pageChange)="load($event)" (pageSizeChange)="changePageSize($event)" />
    }
  </section>`,
  styles: [`
    .toolbar{flex-wrap:wrap}.update-status{margin:0;color:var(--sm-muted);font-size:12px}
    summary{cursor:pointer;color:var(--sm-primary);font-weight:600}p{line-height:1.6}
    td{vertical-align:top}td details{font-size:12px;margin-top:8px;max-width:250px}td p{overflow-wrap:anywhere}
    td p{font-size:12px;margin:6px 0}.report-filter{display:flex;gap:12px;align-items:end;flex-wrap:wrap}label{display:grid;gap:6px;flex:1}input{padding:8px;border:1px solid var(--sm-border);border-radius:var(--sm-radius)}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MetricsHistoryComponent {
  private readonly api = inject(AnalyticsService);
  private readonly requests = new BehaviorSubject({page: 1, size: 10, search: ''});
  readonly sku = new FormControl('', {nonNullable: true});
  readonly items = signal<ModelEvaluation[]>([]);
  readonly page = signal(1);
  readonly pageSize = signal(10);
  readonly totalItems = signal(0);
  readonly totalPages = signal(0);
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal('');

  constructor() {
    combineLatest([this.requests, timer(0, 30_000)]).pipe(
      switchMap(([request]) => {
        this.refreshing.set(true);
        return this.api.history(request.page, request.size, request.search).pipe(
          catchError(() => {
            this.error.set('No se pudo actualizar el historial. Se conservan los últimos resultados consultados, si los hay.');
            return EMPTY;
          }),
          finalize(() => {this.loading.set(false); this.refreshing.set(false);}),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(response => {
      this.items.set(response.items); this.page.set(response.page); this.pageSize.set(response.pageSize);
      this.totalItems.set(response.totalItems); this.totalPages.set(response.totalPages); this.error.set('');
    });
  }
  load(page: number): void { this.requests.next({...this.requests.value, page}); }
  changePageSize(size: number): void { this.requests.next({...this.requests.value, page: 1, size}); }
  applySearch(event: Event): void {
    event.preventDefault(); this.items.set([]); this.loading.set(true);
    this.requests.next({...this.requests.value, page: 1, search: this.sku.value.trim()});
  }
}
