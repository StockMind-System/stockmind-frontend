import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmHistoryFilters, historyParams} from '../src/app/core/services/history-query';

test('blank filters do not restrict the initial history request', () => {
  assert.deepEqual(historyParams(2,10,{search:'',from:'',to:'',state:'',productId:''}),{page:2,pageSize:10});
});
test('a server that ignores a requested filter cannot be presented as filtered history', () => {
  assert.throws(()=>confirmHistoryFilters({appliedFilters:undefined},{from:'2026-11-11'}));
  assert.throws(()=>confirmHistoryFilters({appliedFilters:{state:'Pending'}},{state:'Received'}));
});
test('confirmed combined filters preserve the server page and total', () => {
  const filters={productId:'p1',from:'2026-11-11',to:'2026-11-11',state:'Approved'};
  const page={items:[{id:'purchase-1'}],totalItems:8,totalPages:4,appliedFilters:filters};
  assert.equal(confirmHistoryFilters(page,filters),page);
  assert.equal(page.totalItems,8);
  assert.equal(historyParams(1,2,filters).to,'2026-11-11');
});
