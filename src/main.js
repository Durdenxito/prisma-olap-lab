import perspective from '@perspective-dev/client';
import CLIENT from '@perspective-dev/client/dist/wasm/perspective-js.wasm?url';
import SERVER from '@perspective-dev/server/dist/wasm/perspective-server.wasm?url';
import {schema,config,hierarchy,value} from './cube.js';import './styles.css';
const $=id=>document.getElementById(id),money=v=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:2}).format(v/100),number=v=>new Intl.NumberFormat('es-PE').format(v),label={country:'País',year:'Año',quarter:'Trimestre',month:'Mes',day:'Día'},names={amount_pence:'Importe neto',units:'Unidades',lines:'Líneas'};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
let worker,table,current,sequence=0;
function format(v,m){return m==='amount_pence'?money(v):number(v);}
function busy(disabled){for(const id of ['country','year','operation','level','pivot','measure','up','down','download','reset'])$(id).disabled=disabled;}
async function render(){
 const revision=++sequence;busy(true);$('query-status').textContent='Consultando…';
 try{
  const options={level:$('level').value,pivot:$('pivot').checked,country:$('country').value,year:$('year').value,operation:$('operation').value};
  const query=config(options),view=await table.view(query);await view.set_depth(query.group_by.length);const rows=await view.to_json();
  if(revision!==sequence){await view.delete();return;}if(current)await current.delete();current=view;
  const total=rows[0]??{};for(const [id,measure]of [['net','amount_pence'],['units','units'],['lines','lines']])$(id).textContent=format(value(total,measure),measure);
  $('hierarchy').textContent=query.group_by.map(k=>label[k]).join(' / ');$('query-status').textContent='Consulta aplicada';
  const measure=$('measure').value,keys=options.pivot?Object.keys(total).filter(k=>k.endsWith('|'+measure)):['amount_pence','units','lines'];
  const head=node('tr');head.append(node('th','Grupo'),...keys.map(k=>node('th',options.pivot?k.split('|')[0]:names[k])));if(options.pivot)head.append(node('th','Total'));$('head').replaceChildren(head);
  const body=rows.map(row=>{const path=row.__ROW_PATH__??[],tr=node('tr',undefined,path.length===0?'total':path.length===query.group_by.length?'leaf':'subtotal');const title=node('td');title.append(node('span',path.length?path.join(' / '):'Total de la consulta','cell-label'));tr.append(title);
   for(const key of keys){const v=row[key]??0;tr.append(node('td',format(v,options.pivot?measure:key),v<0?'negative':''));}if(options.pivot)tr.append(node('td',format(value(row,measure),measure)));return tr;});$('body').replaceChildren(...body);
  $('empty').hidden=value(total,'lines')!==0;
  const leaves=rows.filter(r=>r.__ROW_PATH__?.length===query.group_by.length).sort((a,b)=>Math.abs(value(b,measure))-Math.abs(value(a,measure))).slice(0,8);chart(leaves,measure);
 }catch(e){$('error').textContent='No se pudo ejecutar la consulta: '+e.message;$('error').hidden=false;}finally{busy(false);const level=$('level').value;$('up').disabled=level==='country'||level==='year';$('down').disabled=level==='country'||level==='day';}
}
function chart(rows,measure){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 300 '+Math.max(140,rows.length*52+10));svg.setAttribute('role','img');svg.setAttribute('aria-label','Grupos por '+names[measure]);
 const max=Math.max(...rows.map(r=>Math.abs(value(r,measure))),1);
 rows.forEach((r,i)=>{const v=value(r,measure),label=document.createElementNS(ns,'text');label.setAttribute('x','0');label.setAttribute('y',String(i*52+17));label.setAttribute('class','bar-label');label.textContent=r.__ROW_PATH__.at(-1);svg.append(label);
  const bar=document.createElementNS(ns,'rect');for(const[k,val]of Object.entries({x:0,y:i*52+25,width:Math.max(1,Math.abs(v)/max*190),height:9,rx:3,fill:v<0?'#c38b8d':'#a18bbd'}))bar.setAttribute(k,String(val));svg.append(bar);
  const text=document.createElementNS(ns,'text');text.setAttribute('x','200');text.setAttribute('y',String(i*52+34));text.setAttribute('class','bar-number');text.textContent=format(v,measure);svg.append(text);});$('chart').replaceChildren(svg);
}
for(const id of ['country','year','operation','level','pivot','measure'])$(id).addEventListener('change',render);
$('up').addEventListener('click',()=>{$('level').value=hierarchy[hierarchy.indexOf($('level').value)-1];render();});$('down').addEventListener('click',()=>{$('level').value=hierarchy[hierarchy.indexOf($('level').value)+1];render();});
$('reset').addEventListener('click',()=>{for(const id of ['country','year','operation'])$(id).value='';$('level').value='month';$('pivot').checked=false;render();});
$('download').addEventListener('click',async()=>{try{const csv=await current.to_csv();const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));const a=node('a');a.href=url;a.download='prisma-consulta.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){$('error').hidden=false;$('error').textContent=e.message;}});
try{
 const [response,m]=await Promise.all([fetch('./data/facts.csv'),fetch('./data/manifest.json').then(r=>{if(!r.ok)throw Error('Manifiesto no disponible');return r.json();})]);if(!response.ok)throw Error('Hechos no disponibles');const csv=await response.text();
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(csv)))).map(b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==m.facts_sha256)throw Error('La huella de los hechos no coincide');
 await perspective.init({client:fetch(CLIENT),server:fetch(SERVER)});worker=await perspective.worker();table=await worker.table(schema);await table.update(csv);
 if(await table.size()!==m.fact_rows)throw Error('El tamaño del cubo no coincide');
 for(const c of m.countries)$('country').add(new Option(c,c));for(const y of m.years)$('year').add(new Option(y,y));
 $('date-range').textContent=m.date_range.join(' — ');$('fact-count').textContent=number(m.fact_rows);$('accepted-count').textContent=number(m.accepted_lines);$('rejected-count').textContent=number(m.rejected_lines);$('reasons').textContent='Exclusiones: '+Object.entries(m.rejection_reasons).map(([k,v])=>k+': '+number(v)).join('; ')+'.';
 $('loading').hidden=true;$('app').hidden=false;await render();
}catch(e){$('loading').hidden=true;$('error').hidden=false;$('error').textContent='No se pudo cargar el cubo: '+e.message;console.error(e);}
