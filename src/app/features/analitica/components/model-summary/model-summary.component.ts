import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ModelEvaluation } from '../../models/evaluation.model';
import { RegressionMetricsComponent } from '../regression-metrics/regression-metrics.component';

@Component({
  selector: 'app-model-summary',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RegressionMetricsComponent],
  template: `
    <article class="panel">
      <h2>Última evaluación registrada</h2>
      <dl>
        @if (evaluation().sku) {<div><dt>Producto</dt><dd>{{evaluation().productName}} · {{evaluation().sku}}</dd></div>}
        <div><dt>Tipo de comparación</dt><dd>{{evaluation().evaluationKind==='historical_backtest'?'Prueba histórica automática':evaluation().evaluationKind==='observed_forecast'?'Seguimiento de un pronóstico guardado':'Registro anterior sin trazabilidad automática'}}</dd></div>
        <div><dt>Reporte evaluado</dt><dd>{{ evaluation().model === 'demand_model' ? 'Pronóstico de demanda' : 'Modelo registrado' }}</dd></div>
        <div><dt>Fecha de evaluación</dt><dd>{{ evaluation().evaluatedAtUtc | date:'dd/MM/yyyy HH:mm':'-0500' }} (hora de Perú)</dd></div>
      </dl>
      @if (evaluation().evaluationKind==='historical_backtest') {
        <p>Se reservaron las últimas cuatro semanas para comprobar la estimación. Esas semanas no se usaron para entrenar ni seleccionar el método.</p>
      }
      @if (evaluation().evaluationKind==='observed_forecast') {
        <p>Se comparó un pronóstico guardado antes de su periodo con las ventas registradas cuando terminaron todas sus semanas.</p>
      }
      @if (evaluation().dataOrigin==='system_with_demo_data') {
        <p class="data-notice">El sistema contiene datos de demostración. Estos resultados no acreditan mejoras observadas en una empresa real.</p>
      }
      @if (evaluation().evaluationKind) {
        <p>La cantidad observada corresponde a ventas registradas. Las semanas de esta evaluación se cierran de lunes a domingo en UTC.</p>
      } @else {
        <p>Este registro anterior no identifica automáticamente el producto ni el periodo comparado. Sus métricas se conservan como antecedente.</p>
      }
      @if(evaluation().wape!==null){<p class="data-notice"><strong>Error porcentual total: {{evaluation().wape | number:'1.1-2'}} %.</strong> Las diferencias absolutas entre lo estimado y lo observado equivalen a ese porcentaje de las unidades registradas. Un valor menor indica menos error; no es un porcentaje de aciertos.</p>}
      @else{<p>No se puede calcular el error porcentual de esta evaluación con los datos disponibles. Puedes consultar las demás métricas en el detalle.</p>}
      <details class="interpretation"><summary>¿Cómo uso este resultado para decidir?</summary><p>Ejemplo ilustrativo: si se vendieron 100 unidades en el periodo y las diferencias absolutas suman 10, el WAPE es 10 %. Esto no significa que haya un 90 % de probabilidad de acertar la siguiente semana.</p><p>Revisa la tabla semanal para ver si se estimó de más o de menos. Estimar de más puede dejar excedentes; estimar de menos puede dejar ventas sin atender. Compara métodos sobre el mismo producto y las mismas semanas antes de elegir.</p><p>Esta evaluación describe un periodo pasado. Para comprar, revisa además las existencias, pedidos por recibir y costos; ningún porcentaje de esta pantalla autoriza una compra.</p></details>
      <details><summary>Ver métricas para el análisis</summary><app-regression-metrics [metrics]="evaluation()" /></details>
      @if (weeks().length) {
        <h3>Ventas registradas frente a estimación</h3>
        <div class="data-table-wrap"><table class="data-table"><thead><tr><th scope="col">Semana que inicia</th><th scope="col" class="number">Unidades vendidas</th><th scope="col" class="number">Unidades estimadas</th></tr></thead><tbody>
          @for (week of weeks(); track week.weekStart) {<tr><td>{{week.weekStart | date:'dd/MM/yyyy':'UTC'}}</td><td class="number">{{week.actual | number:'1.0-2'}}</td><td class="number">{{week.predicted | number:'1.0-2'}}</td></tr>}
        </tbody></table></div>
      }
      <details><summary>Ver referencia de la evaluación</summary>
        <p>Estos identificadores permiten consultar el registro que dio origen al reporte.</p>
        <dl><div><dt>Modelo</dt><dd>{{evaluation().model}}</dd></div><div><dt>Evaluación</dt><dd>{{evaluation().id}}</dd></div></dl>
        @if (evaluation().trainingCutoffDate) {<p>Última semana del entrenamiento: {{evaluation().trainingCutoffDate | date:'dd/MM/yyyy':'UTC'}}.</p>}
        @if (evaluation().modelVersion) {<p>Versión del modelo: {{evaluation().modelVersion}}.</p>}
        @if (evaluation().datasetVersion) {<p>Versión de datos de entrenamiento: {{evaluation().datasetVersion}}.</p>}
        @if (evaluation().forecastId) {<p>Pronóstico comparado: {{evaluation().forecastId}}.</p>}
      </details>
    </article>
  `,
  styles: [`
    h2{margin-top:0}dl{display:flex;flex-wrap:wrap;gap:16px 40px;margin:0}
    dt{color:var(--sm-muted);font-size:12px}dd{margin:4px 0 0;font-weight:600}
    p{color:var(--sm-muted);font-size:13px;line-height:1.6}details{margin-top:16px}summary{cursor:pointer;color:var(--sm-primary);font-weight:600}details dl{margin-top:12px;overflow-wrap:anywhere}
    .data-notice{background:var(--sm-warning-soft);padding:12px;border-radius:var(--sm-radius)}details p{overflow-wrap:anywhere}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelSummaryComponent {
  readonly evaluation = input.required<ModelEvaluation>();
  readonly weeks = computed(() => this.evaluation().weeks ?? []);
}
