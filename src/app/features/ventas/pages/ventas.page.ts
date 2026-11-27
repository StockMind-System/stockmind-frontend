import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { OperationKeysService } from '../../../core/services/operation-keys.service';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { NavigationService } from '../../../core/services/navigation.service';
import { HistoryFilters, OperationsApiService, Product, Sale } from '../../../core/services/operations-api.service';
import { HistoryFiltersComponent } from '../../../shared/components/history-filters/history-filters.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-ventas-page', standalone: true,
  imports: [DatePipe, ReactiveFormsModule, PageHeaderComponent, PaginationComponent, HistoryFiltersComponent],
  template: `
    <section class="page">
      <app-page-header title="Ventas" subtitle="Registro simple de ventas y consulta del historial." />
      @if (permissions.hasAction('action-sales-create')) {
        <form class="panel form-grid" [formGroup]="form" (ngSubmit)="reviewSale()" [hidden]="reviewing()" aria-label="Nueva venta" novalidate>
          <div class="form-heading"><h2>1. Completa la venta</h2><p>Elige qué se llevó el cliente y cuántas unidades. En el siguiente paso revisas el importe antes de confirmar.</p></div>
          <div class="form-field"><label for="product">¿Qué producto vendiste?</label><select id="product" formControlName="productId" (change)="syncPrice()" aria-describedby="sale-product-help sale-product-error" [attr.aria-invalid]="invalid('productId')"><option value="">Selecciona un producto</option>@for (product of products(); track product.id) { <option [value]="product.id">{{ product.nombre }} · {{ product.sku }} · {{ product.stockActual }} disponibles</option> }</select><small id="sale-product-help">Selecciona la presentación exacta que se llevó el cliente.</small>@if(invalid('productId')){<small id="sale-product-error" class="field-error" role="alert">Selecciona un producto.</small>}</div>
          <div class="form-field"><label for="quantity">¿Cuántas unidades vendiste?</label><input id="quantity" type="number" min="1" step="1" formControlName="quantity" aria-describedby="sale-quantity-help sale-quantity-error" [attr.aria-invalid]="invalid('quantity') || exceedsStock()"><small id="sale-quantity-help">Ejemplo: si vendiste 2 martillos, escribe 2. Usa la misma presentación del catálogo.</small>@if(invalid('quantity')){<small id="sale-quantity-error" class="field-error" role="alert">Escribe una cantidad entera de al menos 1 unidad.</small>}</div>
          <div class="form-field"><label for="unitPrice">Precio de venta por unidad (S/)</label><input id="unitPrice" type="number" min="0" step="0.01" formControlName="unitPrice" readonly aria-describedby="sale-price-help"><small id="sale-price-help">Se toma del catálogo: es lo que cobras al cliente, no lo que pagaste al proveedor.</small></div>
          @if(selectedProduct(); as product){<p class="form-heading">Existencias consultadas de {{product.nombre}}: <strong>{{product.stockActual}} unidades</strong>.</p>}
          <div class="form-actions"><button class="button" type="submit" [disabled]="saving()">Revisar venta →</button><small>Todavía no se registra ni se descuenta stock.</small></div>
        </form>
        @if(reviewing() && selectedProduct(); as product){<section class="panel form-review" aria-label="Revisar venta" aria-live="polite"><h2>2. Revisa antes de confirmar</h2><dl><div><dt>Producto</dt><dd>{{product.nombre}} · {{product.sku}}</dd></div><div><dt>Unidades que se descontarán</dt><dd>{{form.controls.quantity.value}}</dd></div><div><dt>Precio consultado por unidad</dt><dd>{{money(product.precio)}}</dd></div><div><dt>Importe previsto de la venta</dt><dd>{{money(product.precio * form.controls.quantity.value)}}</dd></div></dl><p>Al confirmar se registra la venta y se descuentan las unidades. El servidor verifica el precio y el stock vigentes; el importe final aparecerá en la confirmación.</p><div class="review-actions"><button class="button" type="button" [disabled]="saving()" (click)="create()">{{saving()?'Confirmando…':'Confirmar y registrar venta'}}</button><button class="icon-button" type="button" [disabled]="saving()" (click)="reviewing.set(false)">Volver a editar</button></div></section>}
      }
      @if (exceedsStock()) { <p class="data-state data-state--error" role="alert">La cantidad supera las existencias consultadas. Reduce la cantidad o actualiza la disponibilidad.</p> }
      @if (success()) { <p class="data-state" role="status">{{success()}}</p> }
      <app-history-filters prefix="sales" [products]="products()" searchHint="Nombre, código de producto o referencia de venta" (changed)="applyFilters($event)" />
      @if(updatedAt()){<p class="muted">Última consulta del historial: {{updatedAt() | date:'dd/MM/yyyy HH:mm:ss':'-0500'}} (hora de Perú). Total de ventas que coinciden: {{totalItems()}}.</p>}
      @if (error()) { <p class="data-state data-state--error" role="alert">{{ error() }}</p> }
      @if (loading()) { <p class="data-state">Cargando ventas…</p> } @else if (!sales().length && !error()) { <p class="data-state">No hay ventas que coincidan con los filtros. Puedes limpiarlos para consultar todo el historial.</p> } @else if (sales().length) {
        <div class="list-summary"><div><strong>Historial de ventas</strong><small>Las ventas más nuevas aparecen primero.</small></div><span>{{ totalItems() }} registros</span></div>
        <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Fecha</th><th>Referencia</th><th>Detalle</th><th class="number">Total</th></tr></thead><tbody>
          @for (sale of sales(); track sale.id) { <tr><td>{{ sale.createdAtUtc | date:'dd/MM/yyyy HH:mm':'-0500' }}</td><td><details><summary>Ver referencia</summary><span class="document-id">{{ sale.id }}</span></details></td><td>{{ describe(sale) }}</td><td class="number"><strong>{{ money(sale.total) }}</strong></td></tr> }
        </tbody></table></div>
        <app-pagination [page]="page()" [pageSize]="pageSize()" [totalItems]="totalItems()" [totalPages]="totalPages()" controlId="sales-page-size" (pageChange)="loadSales($event)" (pageSizeChange)="changePageSize($event)" />
      }
    </section>
  `,
  styles: [`
    [hidden]{display:none!important}.form-heading{grid-column:1/-1;margin:0}.form-heading h2,.form-review h2{margin:0 0 8px;font-size:20px}.form-heading p,.form-review p{margin:0;line-height:1.6}.form-field small,.form-actions small{color:var(--sm-muted);font-size:12px;line-height:1.5}.form-field .field-error{color:var(--sm-danger)}[aria-invalid=true]{border-color:var(--sm-danger)}.form-actions,.review-actions{grid-column:1/-1;display:flex;gap:12px;flex-wrap:wrap;align-items:center}.form-review{display:grid;gap:16px}.form-review dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:0}.form-review dt{color:var(--sm-muted);font-size:12px}.form-review dd{margin:4px 0 0;font-weight:600}@media(max-width:600px){.form-review dl{grid-template-columns:1fr}}
    .list-summary{display:flex;align-items:end;justify-content:space-between;gap:16px;margin:4px 2px -10px}.list-summary>div{display:grid;gap:5px}.list-summary strong{font-size:15px}.list-summary small,.list-summary>span{color:var(--sm-muted);font-size:11px}.document-id{display:block;max-width:190px;overflow:hidden;color:var(--sm-muted);font-family:ui-monospace,monospace;font-size:11px;text-overflow:ellipsis;white-space:nowrap}@media(max-width:600px){.list-summary{align-items:flex-start;flex-direction:column}.list-summary>span{display:none}}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VentasPage {
  readonly permissions = inject(NavigationService);
  private readonly operationKeys = inject(OperationKeysService);
  private readonly api = inject(OperationsApiService); private readonly fb = inject(FormBuilder);
  readonly products = signal<Product[]>([]); readonly sales = signal<Sale[]>([]); readonly loading = signal(true); readonly saving = signal(false); readonly error = signal('');
  readonly page = signal(1); readonly pageSize = signal(10); readonly totalItems = signal(0); readonly totalPages = signal(0);
  readonly success = signal(''); readonly updatedAt = signal<string | null>(null);
  readonly reviewing = signal(false);
  readonly submitted = signal(false);
  private filters: HistoryFilters = {}; private requestId = 0;
  readonly form = this.fb.nonNullable.group({ productId: ['', Validators.required], quantity: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]], unitPrice: [0, [Validators.required, Validators.min(0)]] });
  constructor() { this.api.listProducts(1,100).subscribe({next:r=>this.products.set(r.items),error:()=>this.error.set('No se pudo consultar el catálogo.')}); this.loadSales(1); }
  syncPrice(): void { const product = this.selectedProduct(); if (product) this.form.controls.unitPrice.setValue(product.precio); }
  invalid(field: keyof typeof this.form.controls): boolean { const control=this.form.controls[field];return control.invalid && (control.touched || this.submitted()); }
  reviewSale(): void { this.submitted.set(true);this.form.markAllAsTouched();if(this.form.valid && this.selectedProduct() && !this.exceedsStock() && !this.saving())this.reviewing.set(true); }
  exceedsStock(): boolean {
    if (this.operationKeys.matches('sale', this.form.getRawValue())) return false;
    const product = this.selectedProduct(); return Boolean(product && this.form.controls.quantity.value > product.stockActual);
  }
  create(): void {
    const value = this.form.getRawValue(); const product = this.selectedProduct();
    if (!this.reviewing() || this.form.invalid || !product || this.exceedsStock() || this.saving()) return;
    let key: string;
    try { key = this.operationKeys.prepare('sale', value); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo preparar la venta.'); return; }
    this.saving.set(true); this.error.set(''); this.success.set('');
    this.api.createSale(value.productId, value.quantity, value.unitPrice, key).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (sale) => {
        const quantity = sale.details.reduce((total, detail) => total + detail.quantity, 0);
        this.success.set(`Venta registrada por ${this.money(sale.total)}. Se descontaron ${quantity} unidades de ${product.nombre}.`);
        this.operationKeys.complete('sale');
        this.api.listProducts(1, 100).subscribe({ next: (response) => this.products.set(response.items), error: () => this.error.set('Venta registrada. No se pudo actualizar el stock mostrado.') });
        this.form.reset({ productId: '', quantity: 1, unitPrice: 0 }); this.loadSales(1);
        this.reviewing.set(false);this.submitted.set(false);
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 400 || error.status === 403) this.operationKeys.complete('sale');
        this.error.set(error.status===403?'Tu usuario no tiene permiso para registrar ventas.':error.status===400?'No se pudo registrar la venta. Revisa la cantidad y la disponibilidad del producto.':'No se pudo confirmar la venta. Conserva los mismos datos y revisa el historial antes de reintentar.');
      },
    });
  }
  describe(sale: Sale): string { return sale.details.map((detail) => `${detail.quantity} × ${this.productName(detail.productId)}`).join(', '); }
  money(value: number): string { return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(value); }
  selectedProduct(): Product | undefined { return this.products().find((item) => item.id === this.form.controls.productId.value); }
  private productName(id: string): string { return this.products().find((item) => item.id === id)?.nombre ?? 'Producto de un registro anterior'; }
  applyFilters(filters: HistoryFilters): void { this.filters = filters; this.sales.set([]); this.totalItems.set(0); this.totalPages.set(0); this.updatedAt.set(null); this.loadSales(1); }
  loadSales(page: number): void {
    const request = ++this.requestId; this.loading.set(true); this.error.set('');
    this.api.listSales(page, this.pageSize(), this.filters).pipe(finalize(() => {if(request===this.requestId)this.loading.set(false);})).subscribe({
      next: response => {if(request===this.requestId)this.setSales(response);},
      error: () => {if(request===this.requestId)this.error.set('No se pudo consultar el historial. Revisa los filtros y vuelve a intentarlo.');},
    });
  }
  changePageSize(pageSize: number): void { this.pageSize.set(pageSize); this.loadSales(1); }
  private setSales(response: import('../../../core/services/operations-api.service').PagedResponse<Sale>): void { this.sales.set(response.items); this.page.set(response.page); this.totalItems.set(response.totalItems); this.totalPages.set(response.totalPages); this.updatedAt.set(new Date().toISOString()); }
}
