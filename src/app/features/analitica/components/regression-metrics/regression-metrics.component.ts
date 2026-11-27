import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RegressionMetrics } from '../../models/evaluation.model';
@Component({
  selector: 'app-regression-metrics',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <dl class="metrics-grid">
      <div>
        <dt>Error absoluto medio (MAE)</dt>
        <dd>{{ metrics().mae | number:'1.2-4' }}</dd>
        <p>Diferencia promedio entre lo observado y lo estimado, en la misma unidad de demanda. Menor es mejor.</p>
      </div>
      <div>
        <dt>Raíz del error cuadrático medio (RMSE)</dt>
        <dd>{{ metrics().rmse | number:'1.2-4' }}</dd>
        <p>Da más peso a los errores grandes. Se expresa en la unidad de demanda. Menor es mejor.</p>
      </div>
      <div>
        <dt>Error porcentual ponderado (WAPE)</dt>
        <dd>{{ metrics().wape === null ? 'No calculable' : ((metrics().wape | number:'1.2-4') + ' %') }}</dd>
        <p>Error absoluto total respecto a la demanda observada total. Menor es mejor.</p>
      </div>
      <div>
        <dt>Ajuste del pronóstico (R²)</dt>
        <dd>{{ metrics().r2 === null ? 'No calculable' : (metrics().r2 | number:'1.2-4') }}</dd>
        <p>Indicador complementario. Más cerca de 1 es mejor; un valor negativo indica un ajuste peor que usar el promedio observado.</p>
        @if (metrics().r2 === null) { <p>No hay suficientes datos o variación para calcular este indicador.</p> }
      </div>
    </dl>
    @if (metrics().reason) { <p class="metric-note" role="note">{{ metrics().reason }}</p> }
  `,
  styles: [`
    .metrics-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:16px 0 0}
    .metrics-grid>div{border:1px solid var(--sm-border);border-radius:var(--sm-radius);padding:16px}
    dt{font-weight:600;font-size:13px}dd{margin:8px 0;font-size:24px;font-weight:700;font-variant-numeric:tabular-nums}
    p{margin:0;color:var(--sm-muted);font-size:13px;line-height:1.5}.metric-note{margin-top:16px}
    @media(max-width:700px){.metrics-grid{grid-template-columns:1fr}}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegressionMetricsComponent { readonly metrics = input.required<RegressionMetrics>(); }
