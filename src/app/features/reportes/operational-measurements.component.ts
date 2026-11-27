import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { NavigationService } from '../../core/services/navigation.service';
import { OperationKeysService } from '../../core/services/operation-keys.service';
import { MeasurementRequest, OperationalMeasurement, OperationsApiService } from '../../core/services/operations-api.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-operational-measurements', standalone: true,
  imports: [ReactiveFormsModule, DecimalPipe, DatePipe, PaginationComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="panel"><h2>Mediciones operativas</h2>
    <p>Registra periodos antes y después con el mismo estudio, conjunto de SKU y protocolo. Conserva el acta o archivo indicado como evidencia. Los registros de simulación se muestran identificados.</p>
    @if (error()) { <p class="data-state data-state--error" role="alert">{{error()}}</p> }
    @if (message()) { <p role="status">{{message()}}</p> }
    @if (navigation.hasAction('action-inventory-create') && navigation.hasAction('action-reports-view')) {
      <form [formGroup]="form" (ngSubmit)="save()">
        <fieldset [disabled]="saving()"><legend>Nueva observación</legend><div class="form-grid">
          <label>Estudio<input formControlName="study" maxlength="120" required></label>
          <label>SKU y protocolo incluidos<input formControlName="scope" maxlength="300" required></label>
          <label>Fase<select formControlName="phase"><option value="Before">Antes</option><option value="After">Después</option></select></label>
          <label>Origen<select formControlName="synthetic"><option [ngValue]="true">Simulación</option><option [ngValue]="false">Observación de campo respaldada</option></select></label>
          <label>Inicio del periodo (UTC)<input type="datetime-local" formControlName="periodStartUtc" required></label>
          <label>Fin del periodo (UTC)<input type="datetime-local" formControlName="periodEndUtc" required></label>
          <label class="wide">Referencia del acta o archivo de evidencia<input formControlName="evidence" maxlength="500" required></label>
          @for (field of numericFields; track field.name) {<label>{{field.label}}<input type="number" min="0" [step]="field.step" [formControlName]="field.name"></label>}
          <label>Inicio de planificación (UTC)<input type="datetime-local" formControlName="planningStartedUtc"></label>
          <label>Fin de planificación (UTC)<input type="datetime-local" formControlName="planningEndedUtc"></label>
        </div><p>Deja vacíos los indicadores sin medición. Los numeradores y denominadores deben registrarse juntos. Un conteo no modifica el stock: cualquier ajuste se realiza y audita desde Inventario.</p>
        <button type="submit" [disabled]="form.invalid || saving()">{{saving()?'Guardando…':'Guardar medición'}}</button></fieldset>
      </form>
    }
    <form class="filters" [formGroup]="filters" (ngSubmit)="load(1)"><label>Filtrar estudio<input formControlName="study"></label><label>Filtrar SKU y protocolo<input formControlName="scope"></label><button type="submit">Consultar</button></form>
    @if (loading()) {<p role="status">Cargando mediciones.</p>} @else if (!items().length) {<p>Sin mediciones registradas para estos filtros.</p>} @else {
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Estudio y periodo</th><th>Fase / origen</th><th>Quiebres</th><th>Excedente</th><th>Exactitud física</th><th>Planificación</th><th>Responsable y evidencia</th></tr></thead><tbody>
        @for (item of items(); track item.id) {<tr><td>{{item.study}}<br>{{item.scope}}<br>{{item.periodStartUtc|date:'dd/MM/yyyy'}} – {{item.periodEndUtc|date:'dd/MM/yyyy'}}</td><td>{{item.phase==='Before'?'Antes':'Después'}}<br>{{item.synthetic?'Simulación':'Campo declarado'}}</td><td>{{item.stockoutRate===null?'No calculable':(item.stockoutRate|number:'1.1-2')+' %'}}<br>{{item.unservedDemand??'—'}} / {{item.demandOpportunities??'—'}}</td><td>{{item.excessRate===null?'No calculable':(item.excessRate|number:'1.1-2')+' %'}}<br>{{item.excessValue??'—'}} / {{item.inventoryValue??'—'}}</td><td>{{item.inventoryAccuracy===null?'No calculable':(item.inventoryAccuracy|number:'1.1-2')+' %'}}<br>{{item.matchingSkus??'—'}} / {{item.countedSkus??'—'}}</td><td>{{item.planningMinutes===null?'Sin medición':(item.planningMinutes|number:'1.1-2')+' min'}}</td><td>{{item.createdBy}}<br>{{item.evidence}}</td></tr>}
      </tbody></table></div><app-pagination [page]="page()" [pageSize]="10" [totalItems]="total()" [totalPages]="pages()" controlId="measurements-page-size" (pageChange)="load($event)" />
    }
    <p class="muted">Quiebres = demanda no atendida / oportunidades. Excedente = valor excedente / valor total. Exactitud física = SKU sin diferencia / SKU contados. Un denominador cero se informa como no calculable.</p>
  </section>`,
  styles: [`.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}label{display:flex;flex-direction:column;gap:6px}input,select{padding:9px;border:1px solid var(--sm-border,#ccd3dc);border-radius:6px;background:var(--sm-surface,#fff);color:inherit}.wide{grid-column:1/-1}.filters{display:flex;align-items:end;gap:12px;margin:24px 0;flex-wrap:wrap}fieldset{border:1px solid var(--sm-border,#ccd3dc);border-radius:8px}p{line-height:1.6}@media(max-width:700px){.form-grid{grid-template-columns:1fr}}`],
})
export class OperationalMeasurementsComponent {
  private readonly api=inject(OperationsApiService); private readonly keys=inject(OperationKeysService);
  readonly navigation=inject(NavigationService); private readonly fb=inject(FormBuilder);
  readonly items=signal<OperationalMeasurement[]>([]); readonly saving=signal(false); readonly loading=signal(false);
  readonly error=signal(''); readonly message=signal(''); readonly page=signal(1); readonly pages=signal(0); readonly total=signal(0);
  readonly filters=this.fb.nonNullable.group({study:'',scope:''});
  readonly form=this.fb.nonNullable.group({study:['',[Validators.required,Validators.maxLength(120)]],scope:['',[Validators.required,Validators.maxLength(300)]],phase:'Before',evidence:['',[Validators.required,Validators.maxLength(500)]],synthetic:true,periodStartUtc:['',Validators.required],periodEndUtc:['',Validators.required],demandOpportunities:new FormControl<number|null>(null),unservedDemand:new FormControl<number|null>(null),inventoryValue:new FormControl<number|null>(null),excessValue:new FormControl<number|null>(null),countedSkus:new FormControl<number|null>(null),matchingSkus:new FormControl<number|null>(null),planningStartedUtc:'',planningEndedUtc:''});
  readonly numericFields=[{name:'demandOpportunities',label:'Oportunidades de demanda',step:1},{name:'unservedDemand',label:'Oportunidades no atendidas',step:1},{name:'inventoryValue',label:'Valor total del inventario (S/)',step:0.01},{name:'excessValue',label:'Valor del excedente (S/)',step:0.01},{name:'countedSkus',label:'SKU contados físicamente',step:1},{name:'matchingSkus',label:'SKU sin diferencias',step:1}];
  constructor(){
    const pending=this.keys.restore<MeasurementRequest>('measurement');
    if(pending){this.form.patchValue({...pending,periodStartUtc:pending.periodStartUtc.slice(0,16),periodEndUtc:pending.periodEndUtc.slice(0,16),planningStartedUtc:pending.planningStartedUtc?.slice(0,16)??'',planningEndedUtc:pending.planningEndedUtc?.slice(0,16)??''});this.message.set('Se recuperó una medición pendiente. Reintenta conservando sus datos.');}
    this.load(1);
  }
  load(page:number):void{
    this.loading.set(true);const f=this.filters.getRawValue();
    this.api.listMeasurements(f.study,f.scope,page).pipe(finalize(()=>this.loading.set(false))).subscribe({next:r=>{this.items.set(r.items);this.page.set(r.page);this.pages.set(r.totalPages);this.total.set(r.totalItems);},error:()=>this.error.set('No se pudieron consultar las mediciones.')});
  }
  save():void{
    if(this.form.invalid||this.saving())return;this.error.set('');this.message.set('');
    let request:MeasurementRequest;let key:string;
    try{const v=this.form.getRawValue();const utc=(s:string)=>new Date(s+'Z').toISOString();request={...v,phase:v.phase==='After'?'After':'Before',periodStartUtc:utc(v.periodStartUtc),periodEndUtc:utc(v.periodEndUtc),planningStartedUtc:v.planningStartedUtc?utc(v.planningStartedUtc):null,planningEndedUtc:v.planningEndedUtc?utc(v.planningEndedUtc):null};key=this.keys.prepare('measurement',request);}catch(e){this.error.set(e instanceof Error?e.message:'Revisa las fechas y los datos.');return;}
    this.saving.set(true);this.api.createMeasurement(request,key).pipe(finalize(()=>this.saving.set(false))).subscribe({next:()=>{this.keys.complete('measurement');this.form.reset({phase:'Before',synthetic:true});this.message.set('Medición guardada. La evidencia de campo debe conservarse para su revisión.');this.load(1);},error:(e:HttpErrorResponse)=>{if(e.status===400)this.keys.complete('measurement');this.error.set(e.error?.message??e.error?.detail??'No se confirmó el registro. Conserva los datos y reintenta con la misma clave.');}});
  }
}
