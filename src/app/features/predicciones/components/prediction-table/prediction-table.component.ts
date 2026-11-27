import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Prediction } from '../../models/prediction.model';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { RouterLink } from '@angular/router';
import { NavigationService } from '../../../../core/services/navigation.service';

@Component({
  selector: 'app-prediction-table',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink, EmptyStateComponent],
  template: `
    @if (predictions().length) {
      <p class="table-help" id="prediction-table-help">
        Cada fecha semanal indica el inicio de la semana. Las cantidades son estimaciones de demanda,
        pueden incluir decimales y no representan una orden de compra.
      </p>
      <div class="forecast-cards" aria-describedby="prediction-table-help">
            @for (item of predictions(); track item.id) {
              <article class="panel forecast-card" [attr.aria-label]="'Estimación de '+item.sku">
                <header><h2>Producto {{ item.sku }}</h2><span class="status-chip" [class.status-chip--warning]="periodHasEnded(item)" [class.status-chip--info]="!periodHasEnded(item)">{{periodHasEnded(item)?'Periodo finalizado':statusLabel(item.status)}}</span></header>
                @if (periodHasEnded(item)) {<p class="period-notice">Estas semanas ya terminaron. Este registro sirve para revisar el pasado; solicita una estimación actualizada antes de planificar una nueva compra.</p>}
                @if (item.status === 'synthetic_demo') {<p class="period-notice">Ejemplo con datos simulados para mostrar el funcionamiento.</p>}
                <div class="method">
                  @switch (item.method) {
                    @case ('xgboost') {
                      <strong>Aprendizaje automático (XGBoost)</strong>
                      <small>Estima la demanda a partir de patrones del historial.</small>
                    }
                    @case ('moving_average_4') {
                      <strong>Promedio de las últimas 4 semanas</strong>
                      <small>Usa el promedio de las ventas semanales recientes.</small>
                    }
                    @default { <span>Método sin identificar</span> }
                  }
                </div>
                <div>
                  @if (item.forecasts.length) {
                    <ul class="weekly-forecast">
                      @for (week of item.forecasts; track week.weekStart) {
                        <li>
                          <span>Semana del {{ week.weekStart | date:'dd/MM/yyyy':'UTC' }}</span>
                          <strong>{{ week.predictedDemand | number:'1.0-2' }} {{ unitLabel(item.unit) }}</strong>
                        </li>
                      }
                    </ul>
                  } @else { <span>Sin estimaciones disponibles</span> }
                </div>
                @if(item.selection; as selection){<section class="selection"><strong>¿Por qué se eligió este método?</strong><p>{{selection.reason}}</p><small>{{selection.historyWeeks}} semanas de historial · {{selection.validationFolds}} cortes de comparación anteriores.</small>@if(selection.baselineWape!==null && selection.candidateWape!==null){<p>Error en esos cortes: promedio móvil {{selection.baselineWape | number:'1.1-2'}} %; XGBoost {{selection.candidateWape | number:'1.1-2'}} %. Menor es mejor.</p>}<small>La comparación usa únicamente historia anterior al pronóstico. No garantiza el error de las semanas futuras.</small></section>}
                <p class="next-step"><strong>¿Qué hago con estas cifras?</strong> Revisa cuánto se equivocó el método para este producto. Después consulta la reposición para decidir si necesitas comprar.</p>
                <nav class="forecast-actions" [attr.aria-label]="'Revisar estimación de '+item.sku">
                  @if(permissions.hasAction('action-analytics-view')){<a routerLink="/analitica" [queryParams]="{sku:item.sku}">Ver el error de este producto →</a>}
                  @if(permissions.hasAction('action-alerts-view')){<a routerLink="/alertas">Revisar qué necesito comprar →</a>}
                </nav>
                <div>
                  <details>
                    <summary>Ver detalle técnico<span class="sr-only"> de {{ item.sku }}</span></summary>
                    <p>Estas versiones identifican el modelo y los datos utilizados para poder revisar el cálculo.</p>
                    <dl>
                      <dt>Inicio de la última semana del historial</dt><dd>{{item.cutoffDate | date:'dd/MM/yyyy':'UTC'}}</dd>
                      <dt>Versión del modelo</dt><dd>{{ item.modelVersion || 'No registrada' }}</dd>
                      <dt>Versión de los datos</dt><dd>{{ item.datasetVersion || 'No registrada' }}</dd>
                      <dt>Código del método</dt><dd>{{ item.method || 'No registrado' }}</dd>
                      <dt>Código del estado</dt><dd>{{ item.status || 'No registrado' }}</dd>
                      <dt>Unidad registrada</dt><dd>{{ item.unit || 'No registrada' }}</dd>
                    </dl>
                  </details>
                </div>
              </article>
            }
      </div>
    } @else { <app-empty-state title="Sin pronósticos" /> }
  `,
  styles: [`
    .forecast-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.forecast-card{display:grid;gap:16px;align-content:start;min-width:0}.forecast-card header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.forecast-card h2{margin:0;font-size:20px}.forecast-card .period-notice{margin:0;padding:12px;background:var(--sm-warning-soft);font-size:13px;line-height:1.6}.forecast-card .weekly-forecast{min-width:0}.forecast-card .weekly-forecast li{padding:10px 0;border-bottom:1px solid var(--sm-border);flex-wrap:wrap}.next-step{font-size:13px;line-height:1.7;margin:0}.forecast-actions{display:grid;gap:12px}.forecast-actions a{color:var(--sm-blue);text-decoration:underline}.method small{max-width:none}.forecast-card details{max-width:none}@media(max-width:1000px){.forecast-cards{grid-template-columns:1fr}}
    .table-help{color:var(--sm-muted);font-size:13px;line-height:1.5;margin:0 0 12px}
    td{vertical-align:top}
    small{display:block;max-width:240px;color:var(--sm-muted);line-height:1.5;margin-top:6px}
    .weekly-forecast{min-width:235px;margin:0;padding:0;list-style:none}
    .weekly-forecast li{display:flex;justify-content:space-between;gap:16px}
    .weekly-forecast li+li{margin-top:8px}
    .weekly-forecast strong{white-space:nowrap;font-variant-numeric:tabular-nums}
    summary{cursor:pointer;color:var(--sm-blue);white-space:nowrap}
    summary:focus-visible{outline:2px solid var(--sm-blue);outline-offset:4px}
    details{max-width:280px;font-size:12px;line-height:1.5}
    details p{margin:10px 0}
    dl{margin:0}dt{font-weight:600;margin-top:8px}dd{margin:0;overflow-wrap:anywhere}
    .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PredictionTableComponent {
  readonly permissions = inject(NavigationService);
  readonly predictions = input.required<Prediction[]>();

  unitLabel(unit: string): string {
    return unit === 'units' ? 'unidades' : 'en unidad sin identificar';
  }

  statusLabel(status: string): string {
    switch (status) {
      case 'valid': return 'Calculado';
      case 'synthetic_demo': return 'Ejemplo de demostración';
      default: return 'Estado sin identificar';
    }
  }

  periodHasEnded(prediction: Prediction): boolean {
    if (!prediction.forecasts.length) return false;
    const weekStarts = prediction.forecasts.map(week => Date.parse(week.weekStart));
    return weekStarts.every(Number.isFinite)
      && Math.max(...weekStarts) + 7 * 24 * 60 * 60 * 1000 <= Date.now();
  }
}
