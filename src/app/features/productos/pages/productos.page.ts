import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { NavigationService } from '../../../core/services/navigation.service';
import { OperationsApiService, Product, ProductCategory, SaveProductRequest } from '../../../core/services/operations-api.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'app-productos-page',
  standalone: true,
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, PageHeaderComponent, PaginationComponent],
  templateUrl: './productos.page.html',
  styleUrl: './productos.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductosPage {
  readonly permissions = inject(NavigationService);
  private readonly api = inject(OperationsApiService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  readonly products = signal<Product[]>([]);
  readonly page = signal(1); readonly pageSize = signal(10); readonly totalItems = signal(0); readonly totalPages = signal(0);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly deletingId = signal<string | null>(null);
  readonly error = signal('');
  readonly submitted = signal(false);
  readonly creating = signal(false);
  readonly productStep = signal(1);
  readonly stepError = signal('');
  readonly createdMessage = signal('');
  readonly categories = signal<ProductCategory[]>([]);
  readonly categoriesLoading = signal(false);
  readonly categoryError = signal('');
  readonly generatedSku = signal('');
  readonly search=new FormControl('',{nonNullable:true});
  private appliedSearch='';
  readonly editingProduct = signal<Product | null>(null);
  readonly planningSaving = signal(false);
  readonly planningError = signal('');
  readonly planningMessage = signal('');
  readonly planningForm = this.fb.group({
    leadTimeDays: this.fb.nonNullable.control(7, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]),
    orderingCost: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    annualHoldingCost: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    serviceLevel: this.fb.nonNullable.control(0.95, [Validators.required, Validators.min(0.01), Validators.max(0.999)]),
  });
  private loadRequestId = 0;
  private skuNumber: number | null = null;
  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.pattern(/\S/)]], categoriaId: ['', Validators.required],
    precio: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    stockActual: [0, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
    stockMinimo: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
    leadTimeDays: this.fb.control<number | null>(null, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]),
    orderingCost: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    annualHoldingCost: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    serviceLevel: [0.95, [Validators.required, Validators.min(0.01), Validators.max(0.999)]],
  });

  constructor() {
    this.appliedSearch = this.route.snapshot.queryParamMap.get('search')?.trim() ?? '';
    this.search.setValue(this.appliedSearch);
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updateSkuPreview());
    this.load();
    effect(() => {
      if (this.permissions.hasAction('action-products-create')) untracked(() => this.loadCategories());
    });
  }

  invalid(field: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }
  nextProductStep(): void {
    const fields: (keyof typeof this.form.controls)[][] = [
      ['nombre','categoriaId'], ['precio','stockActual','stockMinimo'],
      ['leadTimeDays','orderingCost','annualHoldingCost','serviceLevel'],
    ];
    const current=fields[this.productStep()-1];
    if(!current || this.saving())return;
    current.forEach(name=>this.form.controls[name].markAsTouched());
    if(current.some(name=>this.form.controls[name].invalid)) {this.stepError.set('Revisa los campos señalados para continuar. Los datos que escribiste se conservan.');return;}
    this.stepError.set('');this.productStep.update(step=>step+1);
  }
  previousProductStep(): void { if(!this.saving()){this.stepError.set('');this.productStep.update(step=>Math.max(1,step-1));} }
  submitProduct(): void { if(this.productStep()<4)this.nextProductStep();else this.create(); }
  categoryName(): string { return this.categories().find(category=>category.id===this.form.controls.categoriaId.value)?.nombre ?? 'Sin categoría'; }

  loadCategories(): void {
    if (this.categoriesLoading()) return;
    this.categoriesLoading.set(true); this.categoryError.set('');
    this.api.listCategories().pipe(finalize(() => this.categoriesLoading.set(false))).subscribe({
      next: values => {
        this.categories.set(values);
        if (!values.length) this.categoryError.set('No hay categorías disponibles. Solicita su configuración al administrador.');
      },
      error: () => this.categoryError.set('No se pudieron consultar las categorías. Vuelve a cargarlas antes de guardar.'),
    });
  }

  configureReplenishment(product: Product): void {
    if (this.planningSaving()) return;
    this.editingProduct.set(product);
    this.planningError.set('');
    this.planningMessage.set('');
    this.planningForm.reset({ leadTimeDays: product.leadTimeDays, orderingCost: product.orderingCost,
      annualHoldingCost: product.annualHoldingCost, serviceLevel: product.serviceLevel });
  }

  saveReplenishment(): void {
    const product = this.editingProduct();
    const value = this.planningForm.getRawValue();
    if (!product || this.planningForm.invalid || this.planningSaving() || value.orderingCost === null || value.annualHoldingCost === null) return;
    this.planningSaving.set(true);
    this.planningError.set('');
    this.api.updateReplenishment(product.id, { ...value, orderingCost: value.orderingCost, annualHoldingCost: value.annualHoldingCost })
      .pipe(finalize(() => this.planningSaving.set(false))).subscribe({
        next: (updated) => {
          this.products.update(items => items.map(item => item.id === updated.id ? updated : item));
          this.editingProduct.set(null);
          this.planningMessage.set('Configuración guardada. Las alertas de reposición usarán estos valores al volver a consultarlas.');
        },
        error: () => this.planningError.set('No se pudo guardar la configuración. Verifica los importes y vuelve a intentarlo.'),
      });
  }

  create(): void {
    if (this.saving() || this.productStep()!==4) return;
    this.submitted.set(true); this.form.markAllAsTouched();
    if (this.form.invalid || this.categoriesLoading() || !this.categories().length) return;
    const value = this.form.getRawValue();
    if (value.precio === null || value.leadTimeDays === null || value.orderingCost === null || value.annualHoldingCost === null) return;
    this.saving.set(true); this.error.set(''); this.createdMessage.set('');
    const request: SaveProductRequest = { ...value, nombre: value.nombre.trim(), sku: this.generatedSku(), categoriaId: value.categoriaId.trim(),
      precio: value.precio, leadTimeDays: value.leadTimeDays, orderingCost: value.orderingCost, annualHoldingCost: value.annualHoldingCost };
    this.api.createProduct(request).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (product) => {
        this.skuNumber = null;
        this.form.reset({ nombre: '', categoriaId: '', precio: null, stockActual: 0, stockMinimo: 1, leadTimeDays: null, orderingCost: null, annualHoldingCost: null, serviceLevel: 0.95 });
        this.submitted.set(false);
        this.creating.set(false);
        this.productStep.set(1);this.stepError.set('');
        this.createdMessage.set(`Producto ${product.nombre} creado con el código ${product.sku} y ${product.stockActual} unidades iniciales.`);
        this.search.reset();this.appliedSearch='';this.load(1, product);
      },
      error: (error: {status: number}) => this.error.set(error.status === 400
        ? 'No se guardó el producto. Revisa los importes, las cantidades y que la categoría siga disponible.'
        : `No se pudo confirmar el registro. Busca el código ${request.sku} en el catálogo antes de volver a guardar. Tus datos se conservan.`),
    });
  }

  remove(product: Product): void {
    if (!confirm(`¿Desactivar ${product.nombre}?`)) return;
    this.deletingId.set(product.id); this.error.set('');
    this.api.deleteProduct(product.id).pipe(finalize(() => this.deletingId.set(null))).subscribe({
      next: () => this.load(this.products().length === 1 && this.page() > 1 ? this.page() - 1 : this.page()),
      error: () => this.error.set('No se pudo desactivar el producto.'),
    });
  }

  load(page = this.page(), createdProduct?: Product): void {
    const requestId = ++this.loadRequestId;
    this.loading.set(true);
    this.error.set('');
    this.api.listProducts(page, this.pageSize(), this.appliedSearch).pipe(finalize(() => {
      if (requestId === this.loadRequestId) this.loading.set(false);
    })).subscribe({
      next: (response) => {
        if (requestId !== this.loadRequestId) return;
        const items = createdProduct
          ? [createdProduct, ...response.items.filter((item) => item.id !== createdProduct.id)].slice(0, this.pageSize())
          : response.items;
        this.products.set(items);
        this.page.set(response.page);
        this.totalItems.set(response.totalItems);
        this.totalPages.set(response.totalPages);
      },
      error: () => {
        if (requestId === this.loadRequestId)
          this.error.set('No se pudo conectar con el backend para cargar productos.');
      },
    });
  }
  changePageSize(pageSize: number): void { this.pageSize.set(pageSize); this.load(1); }

  applySearch(event:Event):void{event.preventDefault();this.appliedSearch=this.search.value.trim();this.products.set([]);this.load(1);}
  clearSearch():void{this.search.reset();this.appliedSearch='';this.products.set([]);this.load(1);}

  private updateSkuPreview(): void {
    const name = this.form.controls.nombre.value.trim();
    const category = this.form.controls.categoriaId.value.trim();
    if (!name || !category) {
      this.skuNumber = null;
      this.generatedSku.set('');
      return;
    }

    this.skuNumber ??= this.randomSkuNumber();
    this.generatedSku.set(`${this.prefix(category.replace(/^cat-/i, ''), 2, 'PR')}-${this.prefix(name, 3, 'PRO')}-${this.skuNumber}`);
  }

  private prefix(value: string, length: number, fallback: string): string {
    const normalized = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    return normalized ? normalized.slice(0, length).padEnd(length, 'X') : fallback;
  }

  private randomSkuNumber(): number {
    const value = new Uint32Array(1);
    crypto.getRandomValues(value);
    return 100 + value[0] % 900;
  }
}
