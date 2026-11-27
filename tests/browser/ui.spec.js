import {test,expect} from '@playwright/test';
const ready=async page=>{await page.goto('./');await expect(page.locator('#app')).toBeVisible({timeout:60000});await expect(page.locator('#query-status')).toHaveText('Consulta aplicada');};
test('el Worker reconcilia el total del manifiesto y conserva el importe al profundizar',async({page,request})=>{
 const manifest=await (await request.get('./data/manifest.json')).json();await ready(page);
 const amount=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:2}).format(manifest.net_amount_pence/100);
 await expect(page.locator('#net')).toHaveText(amount);await page.locator('#level').selectOption('year');await expect(page.locator('#query-status')).toHaveText('Consulta aplicada');await expect(page.locator('#body tr')).toHaveCount(3);
 await page.getByRole('button',{name:'Ver más detalle',exact:true}).click();await expect(page.locator('#hierarchy')).toHaveText('Año / Trimestre');await expect(page.locator('#net')).toHaveText(amount);
 await page.locator('#pivot').check();await expect(page.locator('#head')).toContainText('Venta');await expect(page.locator('#head')).toContainText('Devolución / ajuste');await expect(page.locator('#net')).toHaveText(amount);
});
test('slice y dice, exportación y restablecimiento',async({page})=>{
 await ready(page);const total=await page.locator('#net').textContent();await page.locator('#country').selectOption('France');await expect(page.locator('#query-status')).toHaveText('Consulta aplicada');await expect(page.locator('#net')).not.toHaveText(total);
 await page.locator('#year').selectOption('2011');await expect(page.locator('#query-status')).toHaveText('Consulta aplicada');await page.locator('#operation').selectOption('Venta');await expect(page.locator('#query-status')).toHaveText('Consulta aplicada');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar consulta CSV'}).click();expect((await download).suggestedFilename()).toBe('prisma-consulta.csv');
 await page.getByRole('button',{name:'Restablecer filtros'}).click();await expect(page.locator('#net')).toHaveText(total);
});
test('móvil sin errores de consola ni desbordamiento de la página',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:390,height:844});await ready(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
});
