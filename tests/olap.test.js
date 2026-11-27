import {test} from 'node:test';import assert from 'node:assert/strict';
import perspective from '@perspective-dev/client';
import {schema,config,value} from '../src/cube.js';
const facts=[
 {country:'UK',year:2011,quarter:'2011-T1',month:'2011-01',day:'2011-01-01',operation:'Venta',amount_pence:1200,units:3,lines:2},
 {country:'UK',year:2011,quarter:'2011-T1',month:'2011-02',day:'2011-02-01',operation:'Devolución / ajuste',amount_pence:-200,units:-1,lines:1},
 {country:'France',year:2011,quarter:'2011-T1',month:'2011-01',day:'2011-01-01',operation:'Venta',amount_pence:500,units:2,lines:1}
];
async function query(options){const table=await perspective.table(schema);await table.update(facts);const view=await table.view(config(options));await view.set_depth(config(options).group_by.length);const rows=await view.to_json();await view.delete();await table.delete();return rows;}
test('roll-up conserva el total con devoluciones',async()=>{const rows=await query({level:'year'});assert.equal(rows[0].amount_pence,1500);assert.equal(rows.find(r=>r.__ROW_PATH__.length===1).amount_pence,1500);});
test('drill-down mensual reconcilia las hojas con el total',async()=>{const rows=await query({level:'month'});const leaves=rows.filter(r=>r.__ROW_PATH__.length===3);assert.equal(leaves.length,2);assert.equal(leaves.reduce((s,r)=>s+r.amount_pence,0),1500);});
test('slice por país',async()=>{const rows=await query({country:'France',level:'year'});assert.equal(rows[0].amount_pence,500);});
test('dice por país, año y tipo',async()=>{const rows=await query({country:'UK',year:'2011',operation:'Venta',level:'year'});assert.equal(rows[0].amount_pence,1200);assert.equal(rows[0].units,3);});
test('pivot separa ventas y ajustes sin duplicar el total',async()=>{const rows=await query({pivot:true,level:'year'});assert.equal(rows[0]['Venta|amount_pence'],1700);assert.equal(rows[0]['Devolución / ajuste|amount_pence'],-200);assert.equal(value(rows[0],'amount_pence'),1500);});
test('filtro sin datos no inventa ventas',async()=>{const rows=await query({country:'No existe',level:'year'});assert.equal(value(rows[0]??{},'amount_pence'),0);});
test('agrupación geográfica reconcilia países',async()=>{const rows=await query({level:'country'});assert.equal(rows.filter(r=>r.__ROW_PATH__.length===1).reduce((sum,r)=>sum+r.amount_pence,0),1500);});
