export const schema={country:'string',year:'integer',quarter:'string',month:'string',day:'string',operation:'string',amount_pence:'integer',units:'integer',lines:'integer'};
export const hierarchy=['year','quarter','month','day'];
export function config({level='month',pivot=false,country='',year='',operation=''}={}){
 const groups=level==='country'?['country']:hierarchy.slice(0,hierarchy.indexOf(level)+1);
 if(!groups.length)throw new Error('Nivel desconocido');
 const filter=[];if(country)filter.push(['country','==',country]);if(year)filter.push(['year','==',Number(year)]);if(operation)filter.push(['operation','==',operation]);
 return{group_by:groups,split_by:pivot?['operation']:[],columns:['amount_pence','units','lines'],aggregates:{amount_pence:'sum',units:'sum',lines:'sum'},filter};
}
export function value(row,measure){return Object.entries(row).filter(([key])=>key===measure||key.endsWith('|'+measure)).reduce((sum,[,v])=>sum+(v??0),0);}
