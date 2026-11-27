import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NavigationService } from '../../core/services/navigation.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-guia-page',
  standalone: true,
  imports: [RouterLink, PageHeaderComponent],
  template: `<section class="page">
    <app-page-header title="Cómo usar StockMind" subtitle="Registra lo que sucede en el negocio y usa ese historial para revisar las próximas compras." />
    <section class="panel purpose"><h2>¿Para qué sirve?</h2><p>StockMind conecta tus productos, ventas y compras con el inventario. A partir del historial estima la demanda y propone qué reponer. Tú revisas la cantidad, el presupuesto y el proveedor antes de comprar.</p></section>
    <section aria-labelledby="workflow-title"><h2 id="workflow-title">Empieza por aquí</h2>
      <ol class="workflow">
        @for(step of steps; track step.route; let i=$index){
          <li class="panel"><span class="step-number" aria-hidden="true">{{i+1}}</span><div><h3>{{step.title}}</h3><p>{{step.description}}</p><small>{{step.result}}</small>
            @if(permissions.hasAction(step.permission)){<a [routerLink]="step.route">{{step.link}} →</a>}@else{<small>Esta tarea la realiza la persona con acceso a {{step.area}}.</small>}
          </div></li>
        }
      </ol>
    </section>
    <section class="panel" aria-labelledby="movement-title"><h2 id="movement-title">¿Dónde registro cada cosa?</h2>
      <dl class="situations"><dt>Un cliente compra un producto</dt><dd>Registra una venta. El sistema descuenta las unidades; no registres otra salida en inventario.</dd>
        <dt>Llega un pedido de un proveedor</dt><dd>En Compras, confirma la llegada de la compra aprobada. Esto aumenta las existencias; no registres además una entrada por esa misma entrega.</dd>
        <dt>Un producto se rompe o se retira para otro uso</dt><dd>En Control de stock, registra una salida y explica el motivo.</dd>
        <dt>El conteo físico no coincide con el sistema</dt><dd>Revisa los movimientos pendientes. Si corresponde corregir, registra un ajuste con el total contado, no con la diferencia. Ejemplo: si el sistema dice 10 y contaste 8, el nuevo saldo es 8.</dd>
      </dl>
    </section>
    <section class="panel"><h2>Una estimación no es una compra</h2><p>Demanda futura estima las ventas de las semanas indicadas. Reposición combina existencias, plazo de entrega y costos para proponer una cantidad. Calidad del pronóstico compara estimaciones con ventas observadas y permite ver cuánto se equivocó el método.</p><p>El sistema puede elegir XGBoost o el promedio de las últimas cuatro semanas según la comparación interna. Usar inteligencia artificial no garantiza menor error ni una compra rentable.</p></section>
    <details class="panel" id="replenishment-help"><summary>Entender los datos de reposición</summary><dl class="situations">
      <dt>Plazo del proveedor</dt><dd>Días desde el pedido hasta la entrega. Durante esa espera necesitas seguir atendiendo ventas.</dd>
      <dt>Gasto por pedido</dt><dd>Transporte y gestión de hacer un pedido; no incluye el precio de la mercadería.</dd>
      <dt>Gasto anual por unidad almacenada</dt><dd>Lo que cuesta mantener una unidad durante un año. Consúltalo con administración; un valor inventado puede producir cantidades de compra poco útiles.</dd>
      <dt>Reserva de seguridad</dt><dd>Unidades previstas para variaciones de demanda. Una protección más alta puede aumentar el dinero invertido en stock.</dd>
      <dt>Lote económico (EOQ)</dt><dd>Referencia que equilibra gastos de pedir y almacenar. Revisa también pedidos en curso, capacidad y presupuesto antes de usarla.</dd>
      <dt>Código del producto (SKU)</dt><dd>Identifica una presentación concreta. Usa el mismo código al seguir ventas, compras y pronósticos.</dd>
    </dl></details>
    <section class="panel"><h2>Si no aparecen estimaciones</h2><p>Registrar un producto no crea historial de ventas. Comprueba que tenga ventas semanales suficientes y que existan pronósticos guardados para su código. Actualizar un reporte consulta los resultados disponibles; no genera nuevos pronósticos. Si faltan, solicita al responsable del análisis que revise el procesamiento.</p><p>Comprueba las fechas: un pronóstico de un periodo finalizado sirve como antecedente, no como estimación para comprar hoy.</p></section>
  </section>`,
  styles: [`
    h2{font-size:21px;margin:0 0 12px}h3{font-size:17px;margin:0}p{margin:8px 0;line-height:1.7;max-width:85ch}
    .workflow{list-style:none;padding:0;margin:0;display:grid;gap:12px}.workflow li{display:flex;gap:16px;align-items:flex-start}
    .step-number{display:grid;place-items:center;flex:0 0 32px;height:32px;border-radius:50%;background:var(--sm-primary-soft);color:var(--sm-primary);font-weight:700}
    small{display:block;color:var(--sm-muted);line-height:1.6}.workflow a{display:inline-block;margin-top:10px;color:var(--sm-blue);text-decoration:underline;font-weight:600}
    .situations{margin:0;display:grid;grid-template-columns:minmax(150px,1fr) 3fr;gap:14px 24px}.situations dt{font-weight:600}.situations dd{margin:0;line-height:1.6}
    summary{cursor:pointer;font-weight:600;color:var(--sm-primary)}details[open] summary{margin-bottom:18px}
    @media(max-width:650px){.situations{grid-template-columns:1fr;gap:6px}.situations dd{margin-bottom:16px}.workflow li{gap:12px}}
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuiaPage {
  readonly permissions = inject(NavigationService);
  readonly steps = [
    {route:'/productos',permission:'action-products-view',area:'Productos',title:'Prepara el catálogo',description:'Busca primero el producto. Si no existe, créalo con su precio, existencias iniciales y datos de reposición.',result:'Cada producto se registra una sola vez. Los cambios de stock posteriores se registran como operaciones.',link:'Ir a productos'},
    {route:'/ventas',permission:'action-sales-view',area:'Ventas',title:'Registra las ventas del día',description:'Selecciona el producto y la cantidad vendida. Revisa el importe antes de confirmar.',result:'La venta confirmada descuenta stock y alimenta el historial que se usa para estimar demanda.',link:'Ir a ventas'},
    {route:'/alertas',permission:'action-alerts-view',area:'Reposición',title:'Revisa qué necesitas comprar',description:'Consulta por qué aparece el producto y de dónde sale la cantidad sugerida. Revisa si hay compras pendientes de recibir.',result:'Compara la sugerencia con el presupuesto, el espacio disponible y los datos del proveedor.',link:'Revisar reposición'},
    {route:'/compras',permission:'action-purchases-view',area:'Compras',title:'Registra, aprueba y recibe la compra',description:'Completa proveedor, documento, cantidad y costo. La solicitud pasa por revisión y luego por recepción.',result:'Las existencias aumentan al confirmar la llegada, no al registrar ni aprobar la solicitud.',link:'Ir a compras'},
    {route:'/reportes',permission:'action-reports-view',area:'Reportes',title:'Comprueba cómo va la operación',description:'Consulta las ventas y existencias. Revisa la calidad del pronóstico antes de confiar en nuevas estimaciones.',result:'Observa tanto faltantes como exceso de inventario: tener más stock también tiene un costo.',link:'Ver ventas y existencias'},
  ];
}
