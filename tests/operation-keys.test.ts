import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OperationKeysService } from '../src/app/core/services/operation-keys.service';
import { AuthService } from '../src/app/core/services/auth.service';
import { StorageService } from '../src/app/core/services/storage.service';

function session() {
  let actor='one';const data=new Map<string,unknown>();
  const injector=Injector.create({providers:[
    {provide:AuthService,useValue:{user:()=>({id:actor})}},
    {provide:StorageService,useValue:{get:<T>(name:string)=>data.get(name) as T??null,set:(name:string,value:unknown)=>data.set(name,value),remove:(name:string)=>data.delete(name)}}
  ]});
  const service=runInInjectionContext(injector,()=>new OperationKeysService());
  return {service,switchActor:(next:string)=>{actor=next;}};
}

test('an uncertain retry retains the key and original payload',()=>{
  const {service}=session();const request={countedSkus:20,matchingSkus:19};
  const key=service.prepare('measurement',request);
  assert.equal(service.prepare('measurement',{...request}),key);
  assert.deepEqual(service.restore('measurement'),request);
});
test('changed data cannot overwrite a pending operation',()=>{
  const {service}=session();const key=service.prepare('measurement',{count:20});
  assert.throws(()=>service.prepare('measurement',{count:21}),/pendiente/);
  assert.equal(service.prepare('measurement',{count:20}),key);
});
test('completion allows a new measurement with a distinct identity',()=>{
  const {service}=session();const first=service.prepare('measurement',{count:20});
  service.complete('measurement');assert.equal(service.restore('measurement'),null);
  assert.notEqual(service.prepare('measurement',{count:20}),first);
});
test('users cannot reuse each other\'s pending operation',()=>{
  const {service,switchActor}=session();const key=service.prepare('measurement',{count:20});
  switchActor('two');assert.equal(service.restore('measurement'),null);
  assert.notEqual(service.prepare('measurement',{count:20}),key);
  switchActor('one');assert.equal(service.prepare('measurement',{count:20}),key);
});
test('sales, inventory and observations have independent identities',()=>{
  const {service}=session();const request={count:20};
  const identities=['sale','inventory','measurement'].map(scope=>service.prepare(scope as 'sale'|'inventory'|'measurement',request));
  assert.equal(new Set(identities).size,3);
  service.complete('measurement');assert.ok(service.matches('sale',request));assert.ok(service.matches('inventory',request));
});
