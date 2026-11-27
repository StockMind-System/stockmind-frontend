import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject, catchError, combineLatest, EMPTY, finalize, switchMap, timer } from 'rxjs';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { PredictionTableComponent } from '../../components/prediction-table/prediction-table.component';
import { Prediction } from '../../models/prediction.model';
import { PredictionService } from '../../services/prediction.service';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-prediction-list',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, PageHeaderComponent, PredictionTableComponent, PaginationComponent],
  template: `<section class="page">
    <app-page-header title="Cuánto podría vender" subtitle="Consulta las unidades estimadas para cada producto y semana. Revisa las fechas antes de usarlas para planificar." />
    <details class="panel reading-guide" open><summary>¿Qué significa una estimación?</summary>
      <p>Si una semana muestra 20 unidades, el método estima una demanda de 20 unidades en esa semana. Puede equivocarse: no son ventas confirmadas ni una indicación de comprar 20.</p>
      <p>Para decidir una compra también necesitas revisar las existencias, las entregas pendientes y el plazo del proveedor. La pantalla de reposición reúne los datos para esa revisión.</p>
      <a routerLink="/guia">Ver el recorrido y un ejemplo de uso →</a>
    </details>
    <form class="panel report-filters" (submit)="applySearch($event)">
      <div class="form-field"><label for="forecast-search">Buscar por código del producto</label>
        <input id="forecast-search" type="search" [formControl]="search" maxlength="100" placeholder="Por ejemplo: HE-ALI-008">
      </div>
      <button class="button" type="submit">Consultar</button>
      <button class="button" type="button" [disabled]="refreshing()" (click)="load(page())">{{refreshing()?'Consultando…':'Actualizar reporte'}}</button>
    </form>
    <p class="report-note">Las estimaciones proceden del procesamiento del historial de ventas.
      Los ejemplos de demostración se identifican en cada fila. La consulta se actualiza cada 30 segundos.</p>
    @if (error()) {<p class="data-state data-state--error" role="alert">{{error()}}</p>}
    @if (loading()) {<p class="data-state" role="status">Consultando estimaciones de demanda…</p>}
    @else if (!predictions().length && !error()) {
      <div class="panel"><h2>No hay estimaciones guardadas para esta consulta</h2><p>Comprueba el código del producto. Si es nuevo, primero necesita historial de ventas y procesamiento del pronóstico. Actualizar este reporte solo consulta resultados; no genera estimaciones nuevas.</p><a routerLink="/guia">Consultar qué necesitas para empezar</a></div>
    } @else if (predictions().length) {
      <app-prediction-table [predictions]="predictions()" />
      <app-pagination [page]="page()" [pageSize]="pageSize()" [totalItems]="totalItems()" [totalPages]="totalPages()" controlId="forecast-page-size" (pageChange)="load($event)" (pageSizeChange)="changePageSize($event)" />
    }
  </section>`,
  styles: [`
    .reading-guide summary{font-weight:600;cursor:pointer}.reading-guide p{line-height:1.7;max-width:85ch}.reading-guide a{color:var(--sm-blue);text-decoration:underline}
    .report-filters{display:flex;flex-wrap:wrap;align-items:end;gap:12px}.form-field{flex:1;min-width:200px}
    input{min-height:36px;border:1px solid var(--sm-border);border-radius:var(--sm-radius);padding:8px}
    .report-note{margin:0;color:var(--sm-muted);font-size:13px;line-height:1.6}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PredictionListComponent {
  private readonly service = inject(PredictionService);
  private readonly requests = new BehaviorSubject({page: 1, size: 10, search: ''});
  readonly predictions = signal<Prediction[]>([]);
  readonly search = new FormControl('', {nonNullable: true});
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly pageSize = signal(10);
  readonly totalItems = signal(0);
  readonly totalPages = signal(0);

  constructor() {
    combineLatest([this.requests, timer(0, 30_000)]).pipe(
      switchMap(([request]) => {
        this.refreshing.set(true);
        return this.service.list(request.page, request.size, request.search).pipe(
          catchError(() => {
            this.error.set('No se pudo actualizar el reporte de demanda. Se conservan los últimos resultados consultados, si los hay.');
            return EMPTY;
          }),
          finalize(() => {this.loading.set(false); this.refreshing.set(false);}),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(response => {
      this.predictions.set(response.items); this.page.set(response.page); this.pageSize.set(response.pageSize);
      this.totalItems.set(response.totalItems); this.totalPages.set(response.totalPages); this.error.set('');
    });
  }
  load(page: number): void { this.requests.next({...this.requests.value, page}); }
  changePageSize(size: number): void { this.requests.next({...this.requests.value, page: 1, size}); }
  applySearch(event: Event): void {
    event.preventDefault();
    this.predictions.set([]);
    this.loading.set(true);
    this.requests.next({...this.requests.value, page: 1, search: this.search.value.trim()});
  }
}
