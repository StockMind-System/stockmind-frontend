import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, exhaustMap, finalize, merge, Subject, timer } from 'rxjs';
import { OperationsApiService, ReportSummary } from '../../core/services/operations-api.service';
import { MetricCardComponent } from '../../shared/components/metric-card/metric-card.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-reportes-page',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink, MetricCardComponent, PageHeaderComponent],
  template: `<section class="page">
    <app-page-header title="Reporte de ventas y stock" subtitle="Consulta cómo van las ventas y cuántas unidades hay disponibles." />
    <div class="toolbar">
      <p class="update-status" role="status">Actualización automática cada 30 segundos mientras esta pantalla esté abierta.
        @if (updatedAt()) {<span>Última consulta: {{updatedAt() | date:'dd/MM/yyyy HH:mm:ss':'-0500'}} (hora de Perú).</span>}
      </p>
      <button class="button" type="button" [disabled]="refreshing()" (click)="refresh()">{{refreshing()?'Actualizando…':'Actualizar ahora'}}</button>
    </div>
    @if (error()) {<p class="data-state data-state--error" role="alert">{{error()}}</p>}
    @if (loading()) {<p class="data-state">Cargando indicadores…</p>} @else if (summary(); as data) {
      <div class="metrics">
        <app-metric-card label="Productos activos" [value]="data.products" hint="Catálogo disponible" />
        <app-metric-card label="Ventas registradas" [value]="data.sales" hint="Total de operaciones de venta" tone="info" />
        <app-metric-card label="Importe de ventas acumulado" [value]="(data.revenue | currency:'PEN':'symbol-narrow') ?? 'Sin datos'" hint="Suma de las ventas registradas; no representa utilidad" tone="analytic" />
        <app-metric-card label="Productos sin stock" [value]="data.stockouts" hint="Productos activos con existencias en cero" tone="warning" />
        <app-metric-card label="Unidades sobre el umbral" [value]="data.excessUnits" hint="Existencias por encima del doble del stock mínimo" />
        @if (data.activity; as activity) {
          <app-metric-card label="Unidades en inventario" [value]="activity.stockUnits" hint="Saldo actual de los productos activos" />
          <app-metric-card label="Productos con stock bajo" [value]="activity.lowStockProducts" hint="Con existencias, pero en el mínimo o por debajo" tone="warning" />
          <app-metric-card label="Unidades vendidas" [value]="activity.soldUnits" hint="Cantidad de productos en las ventas registradas" tone="info" />
          <app-metric-card label="Unidades ingresadas" [value]="activity.incomingUnits" hint="Historial de entradas confirmadas" />
          <app-metric-card label="Unidades retiradas" [value]="activity.outgoingUnits" hint="Historial de salidas confirmadas, incluidas las ventas" />
          <app-metric-card label="Ajustes de inventario" [value]="activity.completedAdjustments" hint="Cantidad de ajustes confirmados" />
          <app-metric-card label="Movimientos por revisar" [value]="activity.pendingMovements" hint="Sin confirmación; excluidos de los totales de entradas y salidas" [tone]="activity.pendingMovements?'warning':'primary'" />
        }
      </div>
      @if (!data.activity) {<p class="data-state">El detalle de movimientos todavía no está disponible. Vuelve a actualizar los resultados.</p>}
      @if (data.activity?.pendingMovements) {<p class="data-state" role="status">Hay movimientos sin confirmar. <a routerLink="/inventario">Revisa su estado en Inventario</a>.</p>}
      <div class="panel"><h2>De dónde salen los indicadores</h2>
        <p>Se calculan al consultar las ventas, los saldos actuales y los movimientos confirmados. No necesitas volver a escribir esos datos.</p>
        <p>Las salidas ya incluyen los productos vendidos. Los ajustes establecen un nuevo saldo y se cuentan aparte de las entradas y salidas.</p>
        <p>Las ventas y los movimientos abarcan todo el historial registrado. Las existencias y los niveles de stock corresponden al catálogo activo actual.</p>
      </div>
    }
  </section>`,
  styles: [`
    .metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
    .panel h2{margin-top:0}.panel p{color:var(--sm-muted);line-height:1.6}
    .toolbar{flex-wrap:wrap}.update-status{margin:0;color:var(--sm-muted);font-size:12px}
    .update-status span{display:block}
    .data-state a{text-decoration:underline}@media(max-width:800px){.metrics{grid-template-columns:1fr}}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportesPage {
  private readonly api = inject(OperationsApiService);
  private readonly refreshRequests = new Subject<void>();
  readonly summary = signal<ReportSummary | null>(null);
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal('');
  readonly updatedAt = signal<string | null>(null);

  constructor() {
    merge(timer(0, 30_000), this.refreshRequests).pipe(
      exhaustMap(() => {
        this.refreshing.set(true);
        return this.api.getSummary().pipe(
          catchError(() => {
            this.error.set(this.summary()
              ? 'No se pudieron actualizar los indicadores. Se conservan los últimos resultados consultados y se volverá a intentar automáticamente.'
              : 'No se pudieron consultar los indicadores. Se volverá a intentar automáticamente.');
            return EMPTY;
          }),
          finalize(() => { this.loading.set(false); this.refreshing.set(false); }),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(summary => {
      this.summary.set(summary);
      this.updatedAt.set(summary.activity?.calculatedAtUtc ?? new Date().toISOString());
      this.error.set('');
    });
  }

  refresh(): void { this.refreshRequests.next(); }
}
