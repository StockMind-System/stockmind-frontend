import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, EMPTY, finalize, forkJoin, merge, of, Subject, switchMap, timer } from 'rxjs';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { ModelSummaryComponent } from '../../components/model-summary/model-summary.component';
import { AutomaticEvaluationStatus, ModelEvaluation } from '../../models/evaluation.model';
import { AnalyticsService } from '../../services/analytics.service';

@Component({
  selector: 'app-model-evaluation',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, PageHeaderComponent, ModelSummaryComponent],
  template: `
    <section class="page">
      <app-page-header title="Calidad del pronóstico"
        subtitle="Consulta cuánto difieren las cantidades estimadas de las cantidades observadas." />
      <div class="toolbar">
        <a class="button" routerLink="/analitica/historial">Ver historial de calidad</a>
        <button class="button" type="button" [disabled]="refreshing()" (click)="load()">
          {{ refreshing() ? 'Consultando…' : 'Actualizar reporte' }}
        </button>
      </div>
      <p class="report-note">Consulta automática cada 30 segundos. Los resultados corresponden a la última comparación guardada.</p>
      <form class="panel report-filter" (submit)="applySearch($event)">
        <label for="evaluation-sku">Filtrar por código del producto<input id="evaluation-sku" type="search" [formControl]="sku" maxlength="100" placeholder="Todos los productos"></label>
        <button class="button" type="submit">Consultar</button>
      </form>
      @if (automaticStatus(); as status) {
        <article class="panel" aria-live="polite"><h2>Evaluación automática</h2><p>{{status.message}}</p>
          @if (status.result; as result) {
            <p>Última revisión: {{result.created}} evaluaciones nuevas; {{result.unchanged}} sin cambios.
              {{result.insufficientHistory}} productos con historial insuficiente.
              {{result.waitingForecasts}} pronósticos esperan el cierre de sus semanas.
              {{result.invalidForecasts}} pronósticos sin condiciones para una comparación válida.</p>
          }
        </article>
      }
      @if (loading()) {
        <p class="data-state" role="status">Consultando la última evaluación…</p>
      } @else if (error()) {
        <div class="panel" role="alert">
          <p>{{ error() }}</p>
          <button class="button" type="button" (click)="load()">Volver a intentar</button>
        </div>
      }
      @if (!loading() && evaluation(); as latest) {
        <app-model-summary [evaluation]="latest" />
      } @else if (!loading() && !error()) {
        <article class="panel">
          <h2>Aún no hay resultados de calidad disponibles</h2>
          <p>Este reporte muestra las comparaciones guardadas entre lo observado y lo estimado para las mismas semanas.</p>
          <p>La evaluación automática necesita al menos ocho semanas completas con registros del producto: cuatro para construir la estimación y cuatro para comprobarla. El cálculo se realizará cuando exista historial suficiente y el servicio analítico esté disponible.</p>
        </article>
      }
    </section>
  `,
  styles: [`.toolbar{flex-wrap:wrap}.report-note{margin:0;color:var(--sm-muted);font-size:13px}.report-filter{display:flex;gap:12px;align-items:end;flex-wrap:wrap}label{display:grid;gap:6px;flex:1}input{padding:8px;border:1px solid var(--sm-border);border-radius:var(--sm-radius)}.panel h2{margin-top:0}.panel p{line-height:1.6}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelEvaluationComponent {
  private readonly analytics = inject(AnalyticsService);
  private readonly refreshRequests = new Subject<void>();
  private appliedSku = '';
  readonly sku = new FormControl('', {nonNullable: true});
  readonly automaticStatus = signal<AutomaticEvaluationStatus | null>(null);
  readonly evaluation = signal<ModelEvaluation | null>(null);
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal('');

  constructor() {
    this.appliedSku = inject(ActivatedRoute).snapshot.queryParamMap.get('sku')?.trim() ?? '';
    this.sku.setValue(this.appliedSku);
    merge(timer(0, 30_000), this.refreshRequests).pipe(
      switchMap(() => {
        this.refreshing.set(true);
        return forkJoin({
          history: this.analytics.history(1, 1, this.appliedSku),
          status: this.analytics.status().pipe(catchError(() => of(null))),
        }).pipe(
          catchError((error: HttpErrorResponse) => {
            this.error.set(error.status === 403
              ? 'Tu usuario no tiene permiso para consultar este reporte.'
              : 'No se pudo actualizar la calidad del pronóstico. Los resultados anteriores, si los hay, se conservan hasta la próxima consulta.');
            return EMPTY;
          }),
          finalize(() => {this.loading.set(false); this.refreshing.set(false);}),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(response => {
      this.evaluation.set(response.history.items[0] ?? null);
      this.automaticStatus.set(response.status);
      this.error.set('');
    });
  }

  load(): void { this.refreshRequests.next(); }
  applySearch(event: Event): void {
    event.preventDefault(); this.appliedSku = this.sku.value.trim();
    this.evaluation.set(null); this.loading.set(true); this.load();
  }
}
