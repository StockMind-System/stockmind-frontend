import { map } from 'rxjs';
import { HistoryFilters, historyParams, confirmHistoryFilters } from './history-query';
export type { HistoryFilters } from './history-query';
import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export interface Product {
  id: string;
  sku: string;
  nombre: string;
  categoriaId: string | null;
  precio: number;
  stockActual: number;
  stockMinimo: number;
  activo: boolean;
  leadTimeDays: number;
  orderingCost: number | null;
  annualHoldingCost: number | null;
  serviceLevel: number;
}

export interface ProductCategory { id: string; nombre: string; descripcion: string | null; }

export interface SaveProductRequest {
  sku: string;
  nombre: string;
  categoriaId: string | null;
  precio: number;
  stockActual: number;
  stockMinimo: number;
  leadTimeDays: number;
  orderingCost: number | null;
  annualHoldingCost: number | null;
  serviceLevel: number;
}

export interface ReplenishmentSettings {
  leadTimeDays: number;
  orderingCost: number;
  annualHoldingCost: number;
  serviceLevel: number;
}

export interface SaleDetail {
  productId: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Sale {
  id: string;
  createdAtUtc: string;
  details: SaleDetail[];
  total: number;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  type: 'Entrada' | 'Salida' | 'Ajuste';
  quantity: number;
  reason: string | null;
  createdAtUtc: string;
  createdBy: string | null;
  previousStock: number | null;
  newStock: number | null;
  status: string;
}

export interface ReplenishmentAlert {
  id: string;
  productId: string;
  suggestedQuantity: number;
  status: string;
  sku: string;
  productName: string;
  abcClass: string;
  currentStock: number;
  minimumStock: number;
  annualDemand: number;
  meanWeeklyDemand: number;
  safetyStock: number;
  reorderPoint: number;
  eoq: number | null;
  missingInputs: string[];
  leadTimeDays: number;
  serviceLevel: number;
  createdAtUtc: string;
  demandSource: 'Forecast' | 'Historical' | 'Unavailable';
  demandDuringLeadTime: number;
  forecastId: string | null;
  forecastMethod: string | null;
  forecastCutoffDate: string | null;
  forecastModelVersion: string | null;
  forecastDatasetVersion: string | null;
  forecastReason: string | null;
  approvedIncoming?: number;
  pendingApproval?: number;
  inventoryPosition?: number;
  targetStock?: number | null;
  reviewPeriodDays?: number;
  historyWeeks?: number;
  planningReason?: string | null;
}

export interface ReportSummary {
  products: number;
  sales: number;
  revenue: number;
  stockouts: number;
  excessUnits: number;
  forecastAccuracy: number | null;
  planningMinutes: number | null;
  planningReason: string | null;
  periodStartUtc: string | null;
  periodEndUtc: string | null;
  forecastWape: number | null;
  activity?: InventoryActivitySummary | null;
}

export interface InventoryActivitySummary {
  stockUnits: number;
  lowStockProducts: number;
  soldUnits: number;
  incomingUnits: number;
  outgoingUnits: number;
  completedAdjustments: number;
  pendingMovements: number;
  calculatedAtUtc: string;
}

export interface MeasurementRequest {
  study: string; scope: string; phase: 'Before' | 'After'; evidence: string; synthetic: boolean;
  periodStartUtc: string; periodEndUtc: string;
  demandOpportunities: number | null; unservedDemand: number | null;
  inventoryValue: number | null; excessValue: number | null;
  countedSkus: number | null; matchingSkus: number | null;
  planningStartedUtc: string | null; planningEndedUtc: string | null;
}
export interface OperationalMeasurement extends MeasurementRequest {
  id: string; createdBy: string; createdAtUtc: string;
  stockoutRate: number | null; excessRate: number | null;
  inventoryAccuracy: number | null; planningMinutes: number | null;
}

export interface PurchaseDetail { productId: string; quantity: number; unitCost: number; subtotal: number; }
export interface Purchase {
  id: string; supplier: string; documentNumber: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Received';
  details: PurchaseDetail[]; total: number; createdBy: string; createdAtUtc: string;
  reviewedBy: string | null; reviewedAtUtc: string | null; reviewReason: string | null;
  receivedBy: string | null; receivedAtUtc: string | null;
}

export interface PagedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  appliedFilters?: HistoryFilters | null;
}

@Injectable({ providedIn: 'root' })
export class OperationsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  listProducts(page = 1, pageSize = 10, search = '') {
    let params = { page, pageSize, search };
    return this.http.get<PagedResponse<Product>>(`${this.baseUrl}/productos`, { params });
  }
  createProduct(request: SaveProductRequest) { return this.http.post<Product>(`${this.baseUrl}/productos`, request); }
  listCategories() { return this.http.get<ProductCategory[]>(`${this.baseUrl}/productos/categorias`); }
  updateReplenishment(id: string, request: ReplenishmentSettings) {
    return this.http.patch<Product>(`${this.baseUrl}/productos/${encodeURIComponent(id)}/replenishment`, request);
  }
  deleteProduct(id: string) { return this.http.delete<void>(`${this.baseUrl}/productos/${encodeURIComponent(id)}`); }

  listSales(page = 1, pageSize = 10, filters: HistoryFilters = {}) { return this.http.get<PagedResponse<Sale>>(`${this.baseUrl}/ventas`, { params: historyParams(page, pageSize, filters) }).pipe(map(response => confirmHistoryFilters(response, filters))); }
  createSale(productId: string, quantity: number, unitPrice: number, idempotencyKey: string) {
    return this.http.post<Sale>(`${this.baseUrl}/ventas`, {
      detalles: [{ productoId: productId, cantidad: quantity, precioUnitario: unitPrice }],
    }, { headers: { 'Idempotency-Key': idempotencyKey } });
  }

  listInventory(page = 1, pageSize = 10, filters: HistoryFilters = {}) { return this.http.get<PagedResponse<InventoryMovement>>(`${this.baseUrl}/inventario`, { params: historyParams(page, pageSize, filters) }).pipe(map(response => confirmHistoryFilters(response, filters))); }
  registerMovement(productId: string, type: InventoryMovement['type'], quantity: number, reason: string, idempotencyKey: string) {
    return this.http.post<void>(`${this.baseUrl}/inventario`, {
      productoId: productId,
      tipo: type,
      cantidad: quantity,
      motivo: reason || null,
    }, { headers: { 'Idempotency-Key': idempotencyKey } });
  }

  listPurchases(page = 1, pageSize = 10, filters: HistoryFilters = {}) { return this.http.get<PagedResponse<Purchase>>(`${this.baseUrl}/compras`, { params: historyParams(page, pageSize, filters) }).pipe(map(response => confirmHistoryFilters(response, filters))); }
  createPurchase(supplier: string, documentNumber: string, productId: string, quantity: number, unitCost: number) {
    return this.http.post<Purchase>(`${this.baseUrl}/compras`, { supplier, documentNumber, details: [{ productId, quantity, unitCost }] });
  }
  approvePurchase(id: string, reason: string) { return this.http.patch<Purchase>(`${this.baseUrl}/compras/${encodeURIComponent(id)}/approve`, { reason }); }
  rejectPurchase(id: string, reason: string) { return this.http.patch<Purchase>(`${this.baseUrl}/compras/${encodeURIComponent(id)}/reject`, { reason }); }
  receivePurchase(id: string) { return this.http.patch<Purchase>(`${this.baseUrl}/compras/${encodeURIComponent(id)}/receive`, {}); }

  listAlerts(page = 1, pageSize = 10, search = '') { return this.http.get<PagedResponse<ReplenishmentAlert>>(`${this.baseUrl}/alertas`, { params: { page, pageSize, search } }); }
  getSummary() { return this.http.get<ReportSummary>(`${this.baseUrl}/reportes/resumen`); }
  listMeasurements(study = '', scope = '', page = 1) {
    return this.http.get<PagedResponse<OperationalMeasurement>>(`${this.baseUrl}/reportes/mediciones`, { params: { study, scope, page, pageSize: 10 } });
  }
  createMeasurement(request: MeasurementRequest, key: string) {
    return this.http.post<OperationalMeasurement>(`${this.baseUrl}/reportes/mediciones`, request, { headers: { 'Idempotency-Key': key } });
  }
}
