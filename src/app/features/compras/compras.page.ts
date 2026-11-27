import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { NavigationService } from '../../core/services/navigation.service';
import { HistoryFilters, OperationsApiService, Product, Purchase, PagedResponse } from '../../core/services/operations-api.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { HistoryFiltersComponent } from '../../shared/components/history-filters/history-filters.component';

@Component({
  selector: 'app-compras-page', standalone: true,
  imports: [CurrencyPipe, DatePipe, ReactiveFormsModule, PageHeaderComponent, PaginationComponent, HistoryFiltersComponent],
  template: `<section class="page">
    <app-page-header title="Compras" subtitle="Prepara la solicitud, revisa su aprobación y confirma la mercadería recibida." />
    <ol class="purchase-steps" aria-label="Etapas de una compra">
      <li><strong>1. Registrar</strong><span>La solicitud queda pendiente de revisión.</span></li>
      <li><strong>2. Aprobar</strong><span>Se autoriza la compra; las existencias todavía no cambian.</span></li>
      <li><strong>3. Recibir</strong><span>Al confirmar la llegada, los productos ingresan al inventario.</span></li>
    </ol>
    @if(prefilled()){<p class="data-state" role="status">{{prefilled()}}</p>}
    @if (permissions.hasAction('action-purchases-create')) {
      <form class="panel form-grid" [formGroup]="form" (ngSubmit)="create()" aria-label="Nueva solicitud de compra" novalidate>
        <div class="form-heading"><h2>Prepara lo que pedirás al proveedor</h2><p>Completa los datos de esta compra. La solicitud se registra para revisión; confirma la llegada en el historial cuando recibas los productos.</p></div>
        <div class="form-field"><label for="supplier">¿A quién le comprarás?</label><input id="supplier" formControlName="supplier" placeholder="Nombre del proveedor" aria-describedby="supplier-error" [attr.aria-invalid]="invalid('supplier')">@if(invalid('supplier')){<small id="supplier-error" class="field-error" role="alert">Escribe el nombre del proveedor.</small>}</div>
        <div class="form-field"><label for="document">Referencia de esta compra</label><input id="document" formControlName="documentNumber" placeholder="Ej. OC-0001" aria-describedby="document-help document-error" [attr.aria-invalid]="invalid('documentNumber')"><small id="document-help">Código de tu orden o documento. Usa uno distinto para cada compra.</small>@if(invalid('documentNumber')){<small id="document-error" class="field-error" role="alert">Escribe una referencia para identificar esta compra.</small>}</div>
        <div class="form-field"><label for="purchase-product">¿Qué producto vas a pedir?</label><select id="purchase-product" formControlName="productId" aria-describedby="purchase-product-error" [attr.aria-invalid]="invalid('productId')"><option value="">Selecciona un producto</option>@for(product of products();track product.id){<option [value]="product.id">{{product.nombre}} · {{product.sku}}</option>}</select>@if(invalid('productId')){<small id="purchase-product-error" class="field-error" role="alert">Selecciona el producto de esta solicitud.</small>}</div>
        <div class="form-field"><label for="purchase-quantity">Unidades que vas a pedir</label><input id="purchase-quantity" type="number" min="1" step="1" formControlName="quantity" aria-describedby="purchase-quantity-error" [attr.aria-invalid]="invalid('quantity')">@if(invalid('quantity')){<small id="purchase-quantity-error" class="field-error" role="alert">Ingresa una cantidad entera de al menos 1 unidad.</small>}</div>
        <div class="form-field"><label for="unit-cost">Precio que pagarás al proveedor por unidad (S/)</label><input id="unit-cost" type="number" min="0" step="0.01" formControlName="unitCost" placeholder="Importe acordado con el proveedor" aria-describedby="unit-cost-help unit-cost-error" [attr.aria-invalid]="invalid('unitCost')"><small id="unit-cost-help">Es el costo de la mercadería, distinto del precio que cobras al cliente y del gasto de hacer un pedido. Escribe 0 solo si la unidad se recibe sin costo.</small>@if(invalid('unitCost')){<small id="unit-cost-error" class="field-error" role="alert">Ingresa el costo por unidad, igual o mayor que S/ 0.</small>}</div>
        @if(form.controls.unitCost.value!==null && form.controls.unitCost.valid && form.controls.quantity.valid){<p class="form-heading purchase-preview" aria-live="polite">Importe previsto de mercadería: <strong>{{form.controls.quantity.value * form.controls.unitCost.value | currency:'PEN':'symbol-narrow'}}</strong> por {{form.controls.quantity.value}} unidades. El servidor confirma el importe al registrar.</p>}
        <div class="form-actions"><button class="button" type="submit" [disabled]="saving() || busyId()">{{saving()?'Guardando…':'Registrar solicitud para revisión'}}</button><small>Las existencias solo aumentan al confirmar la llegada de una compra aprobada.</small></div>
      </form>
    }
    @if(success()){<p class="data-state" role="status">{{success()}}</p>}
    @if(reviewing();as review){
      <form class="panel review-form" (submit)="submitReview($event)">
        <h2>{{review.approve?'Aprobar compra':'Rechazar solicitud'}} {{review.item.documentNumber}}</h2>
        <p>{{describe(review.item)}} · {{review.item.total | currency:'PEN':'symbol-narrow'}}</p>
        <p>{{review.approve?'La compra quedará pendiente de recepción. El stock no cambia al aprobar.':'La solicitud se cerrará como rechazada y no ingresará mercadería.'}}</p>
        <label for="review-reason">{{review.approve?'Motivo (opcional)':'Motivo del rechazo'}}<input id="review-reason" [formControl]="reviewReason" [required]="!review.approve" maxlength="500"></label>
        <div class="review-actions"><button class="button" type="submit" [disabled]="busyId() || (!review.approve && !reviewReason.value.trim())">Confirmar {{review.approve?'aprobación':'rechazo'}}</button><button class="icon-button" type="button" (click)="reviewing.set(null)" [disabled]="busyId()">Cancelar</button></div>
      </form>
    }
    <app-history-filters prefix="purchases" [products]="products()" [states]="purchaseStates" searchHint="Producto, código, documento o proveedor" (changed)="applyFilters($event)" />
    @if(updatedAt()){<p class="muted">Última consulta del historial: {{updatedAt() | date:'dd/MM/yyyy HH:mm:ss':'-0500'}} (hora de Perú). Compras que coinciden: {{totalItems()}}.</p>}
    @if(error()){<p class="data-state data-state--error" role="alert">{{error()}}</p>}
    @if(loading()){<p class="data-state">Cargando compras…</p>}@else if(!purchases().length && !error()){<p class="data-state">No hay compras que coincidan con los filtros. Puedes limpiarlos para consultar todo el historial.</p>}@else if(purchases().length){
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th scope="col">Fecha de registro</th><th scope="col">Documento</th><th scope="col">Proveedor</th><th scope="col">Productos</th><th scope="col" class="number">Total</th><th scope="col">Etapa y siguiente paso</th><th scope="col">Acciones</th></tr></thead><tbody>
      @for(item of purchases();track item.id){<tr>
        <td>{{item.createdAtUtc|date:'dd/MM/yyyy HH:mm':'-0500'}}</td><td><strong>{{item.documentNumber}}</strong></td><td>{{item.supplier}}</td><td>{{describe(item)}}</td><td class="number">{{item.total|currency:'PEN':'symbol-narrow'}}</td>
        <td class="stage"><span class="status-chip" [class.status-chip--success]="item.status==='Received'" [class.status-chip--warning]="item.status==='Pending' || item.status==='Approved'">{{status(item.status)}}</span><p>{{nextStep(item.status)}}</p>
          <details><summary>Ver seguimiento</summary><p>Registrada: {{item.createdAtUtc|date:'dd/MM/yyyy HH:mm':'-0500'}}</p>@if(item.reviewedAtUtc){<p>{{item.status==='Rejected'?'Rechazada':'Aprobada'}}: {{item.reviewedAtUtc|date:'dd/MM/yyyy HH:mm':'-0500'}}</p>}@if(item.reviewReason){<p>Motivo: {{item.reviewReason}}</p>}@if(item.receivedAtUtc){<p>Recibida: {{item.receivedAtUtc|date:'dd/MM/yyyy HH:mm':'-0500'}}</p>}</details>
        </td><td>
          @if(item.status==='Pending' && permissions.hasAction('action-purchases-review')){<button class="icon-button" type="button" [disabled]="!!busyId()" (click)="review(item,true)">Aprobar</button><button class="icon-button" type="button" [disabled]="!!busyId()" (click)="review(item,false)">Rechazar</button>}
          @if(item.status==='Approved' && permissions.hasAction('action-purchases-receive')){<button class="button" type="button" [disabled]="!!busyId()" (click)="receive(item)">{{busyId()===item.id?'Confirmando…':'Confirmar llegada'}}</button>}
        </td></tr>}
      </tbody></table></div><app-pagination [page]="page()" [pageSize]="pageSize()" [totalItems]="totalItems()" [totalPages]="totalPages()" controlId="purchase-page-size" (pageChange)="load($event)" (pageSizeChange)="changePageSize($event)" />
    }
  </section>`,
  styles: [`.purchase-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;list-style:none;margin:0;padding:0}.purchase-steps li{display:grid;gap:5px;padding:14px;background:var(--sm-primary-soft);border:1px solid var(--sm-border);border-radius:var(--sm-radius)}.purchase-steps span,.stage p{font-size:12px;color:var(--sm-muted);line-height:1.5}.stage{min-width:230px;max-width:300px}.stage p{margin:8px 0}summary{cursor:pointer;font-size:12px;color:var(--sm-primary)}.review-form{display:grid;gap:12px}.review-form h2,.review-form p{margin:0}.review-form label{display:grid;gap:6px}.review-form input{padding:8px;border:1px solid var(--sm-border)}.review-actions{display:flex;gap:8px}@media(max-width:700px){.purchase-steps{grid-template-columns:1fr}}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComprasPage {
  readonly permissions=inject(NavigationService);private readonly api=inject(OperationsApiService);private readonly fb=inject(FormBuilder);private readonly route=inject(ActivatedRoute);
  readonly products=signal<Product[]>([]);readonly purchases=signal<Purchase[]>([]);readonly loading=signal(true);readonly saving=signal(false);readonly busyId=signal<string|null>(null);readonly error=signal('');readonly success=signal('');readonly prefilled=signal('');readonly updatedAt=signal<string|null>(null);
  readonly reviewing=signal<{item:Purchase;approve:boolean}|null>(null);readonly reviewReason=new FormControl('',{nonNullable:true});
  readonly submitted=signal(false);
  readonly page=signal(1);readonly pageSize=signal(10);readonly totalItems=signal(0);readonly totalPages=signal(0);
  readonly purchaseStates=[{value:'Pending',label:'Pendiente de revisión'},{value:'Approved',label:'Aprobada, por recibir'},{value:'Received',label:'Recibida'},{value:'Rejected',label:'Rechazada'}];
  private filters:HistoryFilters={};private requestId=0;
  readonly form=this.fb.nonNullable.group({supplier:['',[Validators.required,Validators.pattern(/\S/)]],documentNumber:['',[Validators.required,Validators.pattern(/\S/)]],productId:['',Validators.required],quantity:[1,[Validators.required,Validators.min(1),Validators.pattern(/^\d+$/)]],unitCost:this.fb.control<number|null>(null,[Validators.required,Validators.min(0)])});
  constructor(){
    this.api.listProducts(1,100).subscribe({next:r=>{this.products.set(r.items);const id=this.route.snapshot.queryParamMap.get('productId');const quantity=Number(this.route.snapshot.queryParamMap.get('quantity'));const product=r.items.find(p=>p.id===id);if(product && Number.isSafeInteger(quantity) && quantity>0){this.form.patchValue({productId:product.id,quantity});this.prefilled.set('Solicitud preparada desde el reporte de reposición. Revisa proveedor, cantidad y costo antes de registrarla.');}},error:()=>this.error.set('No se pudo consultar el catálogo de productos.')});
    this.load(1);
  }
  create():void{
    if(this.saving()||this.busyId())return;this.submitted.set(true);this.form.markAllAsTouched();const v=this.form.getRawValue();if(this.form.invalid||v.unitCost===null)return;this.saving.set(true);this.error.set('');this.success.set('');
    this.api.createPurchase(v.supplier.trim(),v.documentNumber.trim(),v.productId,v.quantity,v.unitCost).pipe(finalize(()=>this.saving.set(false))).subscribe({next:item=>{this.success.set(`Solicitud ${item.documentNumber} registrada y pendiente de revisión. El stock todavía no cambia.`);this.form.reset({supplier:'',documentNumber:'',productId:'',quantity:1,unitCost:null});this.submitted.set(false);this.prefilled.set('');this.load(1);},error:()=>this.error.set('No se pudo registrar la solicitud. Revisa los datos y que el documento no esté repetido.')});
  }
  invalid(field:keyof typeof this.form.controls):boolean {const control=this.form.controls[field];return control.invalid&&(control.touched||this.submitted());}
  review(item:Purchase,approve:boolean):void{if(this.busyId()||this.saving())return;this.reviewReason.reset('');this.reviewing.set({item,approve});this.error.set('');}
  submitReview(event:Event):void{
    event.preventDefault();const review=this.reviewing();if(!review||this.busyId()||this.saving()||(!review.approve&&!this.reviewReason.value.trim()))return;
    this.busyId.set(review.item.id);this.error.set('');this.success.set('');
    const request=review.approve?this.api.approvePurchase(review.item.id,this.reviewReason.value.trim()):this.api.rejectPurchase(review.item.id,this.reviewReason.value.trim());
    request.pipe(finalize(()=>this.busyId.set(null))).subscribe({next:item=>{this.reviewing.set(null);this.success.set(`Compra ${item.documentNumber}: ${this.status(item.status)}. ${this.nextStep(item.status)}`);this.load(1);},error:()=>this.error.set('No se pudo actualizar la compra. Revisa su estado actual antes de volver a intentarlo.')});
  }
  receive(item:Purchase):void{
    if(this.busyId()||this.saving()||!confirm(`¿Ya recibiste físicamente los productos de ${item.documentNumber}? Al confirmar se ingresarán ${item.details.reduce((sum,d)=>sum+d.quantity,0)} unidades al inventario. Registra esta recepción una sola vez.`))return;
    this.busyId.set(item.id);this.error.set('');this.success.set('');
    this.api.receivePurchase(item.id).pipe(finalize(()=>this.busyId.set(null))).subscribe({next:updated=>{this.success.set(`Compra ${updated.documentNumber}: ${this.status(updated.status)}. ${this.nextStep(updated.status)}`);this.load(1);},error:()=>this.error.set('No se pudo confirmar la recepción. Consulta el estado de la compra antes de volver a intentarlo.')});
  }
  applyFilters(filters:HistoryFilters):void{this.filters=filters;this.purchases.set([]);this.totalItems.set(0);this.totalPages.set(0);this.updatedAt.set(null);this.load(1);}
  load(page:number):void{const request=++this.requestId;this.loading.set(true);this.error.set('');this.api.listPurchases(page,this.pageSize(),this.filters).pipe(finalize(()=>{if(request===this.requestId)this.loading.set(false);})).subscribe({next:r=>{if(request===this.requestId)this.setPage(r);},error:()=>{if(request===this.requestId)this.error.set('No se pudo consultar el historial. Revisa los filtros y vuelve a intentarlo.');}});}
  changePageSize(size:number):void{this.pageSize.set(size);this.load(1);}
  describe(item:Purchase):string{return item.details.map(d=>`${d.quantity} unidades de ${this.products().find(p=>p.id===d.productId)?.nombre??'producto de un registro anterior'}`).join(', ');}
  status(value:Purchase['status']):string{return ({Pending:'Pendiente de revisión',Approved:'Aprobada, por recibir',Rejected:'Rechazada',Received:'Recibida'} as const)[value]??'Estado por revisar';}
  nextStep(value:Purchase['status']):string{return ({Pending:'Espera la revisión de la persona autorizada. El stock no cambia.',Approved:'Confirma la llegada solo cuando recibas la mercadería.',Rejected:'La solicitud se cerró sin ingresar productos al inventario.',Received:'La recepción está confirmada y las existencias fueron actualizadas.'} as const)[value]??'Consulta el detalle antes de continuar.';}
  private setPage(r:PagedResponse<Purchase>):void{this.purchases.set(r.items);this.page.set(r.page);this.totalItems.set(r.totalItems);this.totalPages.set(r.totalPages);this.updatedAt.set(new Date().toISOString());}
}
