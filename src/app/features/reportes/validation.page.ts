import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { OperationalMeasurementsComponent } from './operational-measurements.component';

@Component({
  selector: 'app-validation-page',
  standalone: true,
  imports: [RouterLink, PageHeaderComponent, OperationalMeasurementsComponent],
  template: `<section class="page">
    <app-page-header title="Registros de validación" subtitle="Evidencias complementarias para estudios, simulaciones y auditorías." />
    <p>Los indicadores de ventas y movimientos se consultan automáticamente en Indicadores.
      Este registro conserva observaciones adicionales para comparar periodos antes y después.</p>
    <div><a class="button" routerLink="/reportes">Volver a indicadores automáticos</a></div>
    <app-operational-measurements />
  </section>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ValidationPage {}
