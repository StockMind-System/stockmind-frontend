export interface HistoryFilters {
  search?: string;
  productId?: string;
  from?: string;
  to?: string;
  state?: string;
}

export function historyParams(page: number, pageSize: number, filters: HistoryFilters): Record<string, string | number> {
  const params: Record<string, string | number> = {page, pageSize};
  for (const [key, value] of Object.entries(filters)) if (value) params[key] = value;
  return params;
}

export function confirmHistoryFilters<T extends {appliedFilters?: HistoryFilters | null}>(page: T, filters: HistoryFilters): T {
  for (const [key, value] of Object.entries(filters)) {
    if (value && page.appliedFilters?.[key as keyof HistoryFilters] !== value)
      throw new Error('No se pudo confirmar la aplicación de los filtros seleccionados. Actualiza la consulta antes de usar sus resultados.');
  }
  return page;
}
