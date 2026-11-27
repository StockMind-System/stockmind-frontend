import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { HistoryFilters, Product } from '../../../core/services/operations-api.service';

@Component({
  selector: 'app-history-filters', standalone: true, imports: [ReactiveFormsModule],
  template: `<form class="panel history-filters" [formGroup]="form" (ngSubmit)="apply()" aria-label="Filtros del historial">
    <label [for]="prefix()+'-search'">Buscar<input [id]="prefix()+'-search'" type="search" formControlName="search" maxlength="100" [placeholder]="searchHint()"></label>
    <label [for]="prefix()+'-product'">Producto<select [id]="prefix()+'-product'" formControlName="productId"><option value="">Todos los productos</option>@for(product of products();track product.id){<option [value]="product.id">{{product.nombre}} · {{product.sku}}</option>}</select></label>
    <label [for]="prefix()+'-from'">Desde<input [id]="prefix()+'-from'" type="date" formControlName="from" [max]="form.controls.to.value || '9998-12-31'"></label>
    <label [for]="prefix()+'-to'">Hasta<input [id]="prefix()+'-to'" type="date" formControlName="to" [min]="form.controls.from.value" max="9998-12-31"></label>
    @if(states().length){<label [for]="prefix()+'-state'">{{stateLabel()}}<select [id]="prefix()+'-state'" formControlName="state"><option value="">Todos</option>@for(state of states();track state.value){<option [value]="state.value">{{state.label}}</option>}</select></label>}
    <div class="actions"><button class="button" type="submit">Aplicar filtros</button><button class="icon-button" type="button" (click)="clear()">Limpiar</button></div>
    <small>La búsqueda consulta todo el historial. Las fechas incluyen el día completo en hora de Perú.</small>
    @if(error()){<p role="alert">{{error()}}</p>}
  </form>`,
  styles: [`.history-filters{display:flex;gap:12px;align-items:end;flex-wrap:wrap}label{display:grid;gap:6px;flex:1 1 140px;font-size:12px}input,select{min-width:0;width:100%;padding:8px;border:1px solid var(--sm-border);border-radius:var(--sm-radius);background:var(--sm-surface);color:var(--sm-text)}.actions{display:flex;align-items:center;gap:8px}small,p{flex-basis:100%;margin:0;color:var(--sm-muted)}p{color:var(--sm-danger)}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryFiltersComponent {
  private readonly fb = inject(FormBuilder);
  readonly prefix = input.required<string>();
  readonly products = input<Product[]>([]);
  readonly states = input<readonly {value: string; label: string}[]>([]);
  readonly stateLabel = input('Estado');
  readonly searchHint = input('Nombre o código del producto');
  readonly changed = output<HistoryFilters>();
  readonly error = signal('');
  readonly form = this.fb.nonNullable.group({search: '', productId: '', from: '', to: '', state: ''});
  apply(): void {
    const value = this.form.getRawValue();
    if(value.from && value.to && value.from > value.to){this.error.set('La fecha Desde debe ser anterior o igual a Hasta.');return;}
    this.error.set(''); this.changed.emit({...value, search: value.search.trim()});
  }
  clear(): void { this.form.reset(); this.apply(); }
}
