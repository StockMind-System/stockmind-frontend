import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { OperationKeysService } from '../../../core/services/operation-keys.service';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { NavigationService } from '../../../core/services/navigation.service';
import { HistoryFilters, InventoryMovement, OperationsApiService, Product } from '../../../core/services/operations-api.service';
import { HistoryFiltersComponent } from '../../../shared/components/history-filters/history-filters.component';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-inventario-page', standalone: true,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, PageHeaderComponent, PaginationComponent, HistoryFiltersComponent],
  template: `
    <section class="page">
      <app-page-header title="Control de stock" subtitle="Actualiza las existencias cuando recibes mercadería, registras una merma o corriges el saldo después de un conteo." />
      @if (permissions.hasAction('action-inventory-create')) {
        <form class="panel form-grid" [formGroup]="form" (ngSubmit)="register()" aria-label="Registrar cambio de existencias" novalidate>
          <div class="movement-guide">
            <strong>¿Qué movimiento debes registrar?</strong>
            <p><b>Entrada</b> aumenta el stock por una recepción. <b>Salida</b> descuenta una merma o retiro que no proviene de una venta. <b>Ajuste</b> reemplaza el saldo con la cantidad contada físicamente.</p>
          </div>
          <div class="form-field"><label for="product">Producto que cambió</label><select id="product" formControlName="productId" aria-describedby="movement-product-error" [attr.aria-invalid]="invalid('productId')"><option value="">Selecciona un producto</option>@for (product of products(); track product.id) { <option [value]="product.id">{{ product.nombre }} · {{ product.sku }} · {{product.stockActual}} disponibles</option> }</select>@if(invalid('productId')){<small id="movement-product-error" class="field-error" role="alert">Selecciona el producto.</small>}</div>
          <div class="form-field"><label for="type">¿Qué ocurrió?</label><select id="type" formControlName="type"><option value="Entrada">Entraron unidades por otro motivo</option><option value="Salida">Hubo una merma o un retiro</option><option value="Ajuste">Conté el producto y debo corregir el saldo</option></select></div>
          <div class="form-field"><label for="quantity">{{ form.controls.type.value === 'Ajuste' ? 'Total de unidades que contaste' : form.controls.type.value === 'Entrada' ? 'Unidades que entraron' : 'Unidades que salieron' }}</label><input id="quantity" type="number" step="1" [min]="form.controls.type.value === 'Ajuste' ? 0 : 1" formControlName="quantity" aria-describedby="movement-quantity-help movement-quantity-error" [attr.aria-invalid]="invalid('quantity') || (submitted() && invalidQuantity())"><small id="movement-quantity-help">{{form.controls.type.value==='Ajuste'?'Escribe el total real, no la diferencia. Si el sistema dice 10 y contaste 8, escribe 8.':'Escribe solo las unidades de este movimiento, no el saldo total del producto.'}}</small>@if(invalid('quantity') || (submitted() && invalidQuantity())){<small id="movement-quantity-error" class="field-error" role="alert">{{form.controls.type.value==='Ajuste'?'Escribe una cantidad entera igual o mayor que 0.':'Escribe una cantidad entera de al menos 1 unidad.'}}</small>}</div>
          <div class="form-field"><label for="reason">¿Por qué cambió el stock?</label><input id="reason" formControlName="reason" placeholder="Ej. 2 unidades dañadas durante el traslado" aria-describedby="movement-reason-error" [attr.aria-invalid]="invalid('reason')">@if(invalid('reason')){<small id="movement-reason-error" class="field-error" role="alert">Describe el motivo para dejar constancia del cambio.</small>}</div>
          @if(previewStock()!==null && selectedProduct(); as product){<p class="form-heading movement-preview" aria-live="polite">Vista previa: {{product.stockActual}} unidades consultadas → <strong>{{previewStock()}} unidades después del movimiento</strong>. El servidor comprobará el saldo vigente al guardar.</p>}
          @if(exceedsStock()){<p class="form-heading field-error" role="alert">La salida supera las {{selectedProduct()?.stockActual}} unidades consultadas. Revisa la cantidad antes de registrar.</p>}
          <div class="form-actions"><button class="button" type="submit" [disabled]="saving()">{{ saving() ? 'Registrando…' : form.controls.type.value==='Ajuste'?'Revisar y confirmar nuevo saldo':'Registrar movimiento' }}</button></div>
        </form>
      }
      <p class="muted">Las ventas y las recepciones de Compras ya actualizan las existencias. Registra aquí movimientos adicionales para evitar contar dos veces la misma operación. @if(permissions.hasAction('action-purchases-view')){<a routerLink="/compras">Revisar compras</a>}</p>
      @if (success()) { <p class="data-state" role="status">{{success()}}</p> }
      <app-history-filters prefix="inventory" [products]="products()" [states]="movementTypes" stateLabel="Tipo de movimiento" searchHint="Nombre, código del producto o motivo" (changed)="applyFilters($event)" />
      @if(updatedAt()){<p class="muted">Última consulta: {{updatedAt() | date:'dd/MM/yyyy HH:mm:ss':'-0500'}} (hora de Perú). Movimientos que coinciden: {{totalItems()}}.</p>}
      @if (error()) { <p class="data-state data-state--error" role="alert">{{ error() }}</p> }
      @if (loading()) { <p class="data-state">Cargando movimientos…</p> } @else if (!movements().length && !error()) { <p class="data-state">No hay movimientos que coincidan con los filtros. Puedes limpiarlos para consultar todo el historial.</p> } @else if (movements().length) {
        <div class="list-summary"><div><strong>Historial de cambios de stock</strong><small>Permite saber cuándo, cuánto y por qué cambió cada producto.</small></div><span>{{ totalItems() }} registros</span></div>
        <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th class="number">Cantidad</th><th>Motivo</th><th>Responsable</th><th>Saldo anterior</th><th>Saldo nuevo</th><th>Estado</th></tr></thead><tbody>
          @for (movement of movements(); track movement.id) { <tr><td>{{ movement.createdAtUtc | date:'dd/MM/yyyy HH:mm':'-0500' }}</td><td>{{ productName(movement.productId) }}</td><td><span class="status-chip" [class.status-chip--success]="movement.type === 'Entrada'" [class.status-chip--warning]="movement.type !== 'Entrada'">{{ movement.type }}</span></td><td class="number">{{ movement.quantity }}</td><td>{{ movement.reason ?? 'Sin motivo' }}</td><td>@if(movement.createdBy){<details><summary>Responsable registrado</summary><small>Identificador de usuario: {{movement.createdBy}}</small></details>}@else{No registrado}</td><td class="number">{{ movement.previousStock ?? 'No registrado' }}</td><td class="number">{{ movement.newStock ?? 'No registrado' }}</td><td>{{ movementStatus(movement.status) }}</td></tr> }
        </tbody></table></div>
        <app-pagination [page]="page()" [pageSize]="pageSize()" [totalItems]="totalItems()" [totalPages]="totalPages()" controlId="inventory-page-size" (pageChange)="loadMovements($event)" (pageSizeChange)="changePageSize($event)" />
      }
    </section>
  `,
  styles: [`
    .movement-guide{grid-column:1/-1;padding:14px 16px;border-left:4px solid var(--sm-primary);border-radius:8px;background:var(--sm-primary-soft)}.movement-guide strong{font-size:13px}.movement-guide p{margin:6px 0 0;color:var(--sm-muted);font-size:12px;line-height:1.6}.movement-guide b{color:var(--sm-text)}.list-summary{display:flex;align-items:end;justify-content:space-between;gap:16px;margin:4px 2px -10px}.list-summary>div{display:grid;gap:5px}.list-summary strong{font-size:15px}.list-summary small,.list-summary>span{color:var(--sm-muted);font-size:11px}@media(max-width:600px){.list-summary{align-items:flex-start;flex-direction:column}.list-summary>span{display:none}}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventarioPage {
  readonly permissions = inject(NavigationService);
  private readonly operationKeys = inject(OperationKeysService);
  private readonly api = inject(OperationsApiService); private readonly fb = inject(FormBuilder);
  readonly products = signal<Product[]>([]); readonly movements = signal<InventoryMovement[]>([]); readonly loading = signal(true); readonly saving = signal(false); readonly error = signal('');
  readonly page = signal(1); readonly pageSize = signal(10); readonly totalItems = signal(0); readonly totalPages = signal(0);
  readonly success = signal(''); readonly updatedAt = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly movementTypes = [{value:'Entrada',label:'Entradas'},{value:'Salida',label:'Salidas'},{value:'Ajuste',label:'Ajustes de saldo'}];
  private filters: HistoryFilters = {}; private requestId = 0;
  readonly form = this.fb.nonNullable.group({ productId: ['', Validators.required], type: ['Entrada' as InventoryMovement['type'], Validators.required], quantity: [1, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]], reason: ['', [Validators.required,Validators.pattern(/\S/)]] });
  constructor() { this.load(); }
  register(): void {
    if(this.saving())return;this.submitted.set(true);this.form.markAllAsTouched();
    if (this.form.invalid || this.invalidQuantity() || this.exceedsStock()) return;
    const value = this.form.getRawValue();
    if(value.type==='Ajuste' && !this.operationKeys.matches('inventory',value) && !confirm(`El ajuste establecerá el saldo de ${this.productName(value.productId)} en ${value.quantity} unidades. No se sumará esa cantidad al stock. ¿Confirmas el saldo contado?`))return;
    let key: string;
    try { key = this.operationKeys.prepare('inventory', value); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo preparar el movimiento.'); return; }
    this.saving.set(true); this.error.set(''); this.success.set('');
    this.api.registerMovement(value.productId, value.type, value.quantity, value.reason, key).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.operationKeys.complete('inventory');
        const effect = value.type==='Ajuste'?`El saldo se estableció en ${value.quantity} unidades`:value.type==='Entrada'?`Se agregaron ${value.quantity} unidades`:`Se descontaron ${value.quantity} unidades`;
        this.success.set(`${value.type==='Ajuste'?'Ajuste registrado':value.type+' registrada'}. ${effect} de ${this.productName(value.productId)}.`);
        this.form.reset({ productId: '', type: 'Entrada', quantity: 1, reason: '' }); this.loadMovements(1);
        this.submitted.set(false);
        this.api.listProducts(1,100).subscribe({next:r=>this.products.set(r.items),error:()=>this.error.set('Movimiento registrado. No se pudo actualizar la disponibilidad mostrada.')});
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 400 || error.status === 403) this.operationKeys.complete('inventory');
        this.error.set(error.status===403?'Tu usuario no tiene permiso para registrar movimientos.':error.status===400?'No se pudo registrar el movimiento. Revisa la cantidad, el motivo y las existencias disponibles.':'No se pudo confirmar el movimiento. Conserva los mismos datos y revisa el historial antes de reintentar.');
      },
    });
  }
  invalidQuantity(): boolean { return this.form.controls.type.value !== 'Ajuste' && this.form.controls.quantity.value < 1; }
  invalid(field:keyof typeof this.form.controls):boolean {const control=this.form.controls[field];return control.invalid&&(control.touched||this.submitted());}
  selectedProduct():Product|undefined {return this.products().find(product=>product.id===this.form.controls.productId.value);}
  previewStock():number|null {const product=this.selectedProduct(),{quantity,type}=this.form.getRawValue();if(!product||this.form.controls.quantity.invalid||this.invalidQuantity())return null;return type==='Ajuste'?quantity:product.stockActual+(type==='Entrada'?quantity:-quantity);}
  exceedsStock():boolean {return !this.operationKeys.matches('inventory',this.form.getRawValue()) && (this.previewStock()??0)<0;}
  productName(id: string): string { const product = this.products().find((item) => item.id === id); return product ? `${product.sku} · ${product.nombre}` : 'Producto no disponible en el catálogo actual'; }
  private load(): void { this.api.listProducts(1,100).subscribe({next:r=>this.products.set(r.items),error:()=>this.error.set('No se pudo consultar el catálogo.')}); this.loadMovements(1); }
  applyFilters(filters: HistoryFilters): void { this.filters=filters; this.movements.set([]);this.totalItems.set(0);this.totalPages.set(0);this.updatedAt.set(null); this.loadMovements(1); }
  movementStatus(status: string): string {return ({Completed:'Confirmado',Processing:'En verificación',Rejected:'No aplicado',Compensated:'Revertido',Legacy:'Registro anterior · sin confirmación conservada'} as Record<string,string>)[status]??'Estado por revisar';}
  loadMovements(page: number): void {
    const request=++this.requestId;this.loading.set(true);this.error.set('');
    this.api.listInventory(page,this.pageSize(),this.filters).pipe(finalize(()=>{if(request===this.requestId)this.loading.set(false);})).subscribe({next:r=>{if(request===this.requestId)this.setMovements(r);},error:()=>{if(request===this.requestId)this.error.set('No se pudo consultar el historial. Revisa los filtros y vuelve a intentarlo.');}});
  }
  changePageSize(pageSize: number): void { this.pageSize.set(pageSize); this.loadMovements(1); }
  private setMovements(response: import('../../../core/services/operations-api.service').PagedResponse<InventoryMovement>): void { this.movements.set(response.items); this.page.set(response.page); this.totalItems.set(response.totalItems); this.totalPages.set(response.totalPages); this.updatedAt.set(new Date().toISOString()); }
}
