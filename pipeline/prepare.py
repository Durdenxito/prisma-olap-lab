"""Hecho diario de ventas para OLAP; medidas aditivas en peniques."""
import argparse,collections,csv,hashlib,json,math,shutil,zipfile
from datetime import datetime,timezone
from decimal import Decimal,ROUND_HALF_UP
from pathlib import Path
from urllib.request import urlopen
from openpyxl import load_workbook

URL='https://archive.ics.uci.edu/static/public/352/online+retail.zip'
COLUMNS=['country','year','quarter','month','day','operation','amount_pence','units','lines']

def normalize(row):
    invoice,stock,description,quantity,date,price,customer,country=row
    if not isinstance(date,datetime) or not isinstance(country,str) or not country.strip():raise ValueError('date_or_country')
    if isinstance(quantity,bool) or not isinstance(quantity,(int,float)) or not math.isfinite(quantity) or quantity!=int(quantity) or quantity==0:raise ValueError('quantity')
    try:price=Decimal(str(price))
    except Exception:raise ValueError('price') from None
    if not price.is_finite() or price<=0:raise ValueError('price')
    amount=int((price*int(quantity)*100).quantize(Decimal('1'),rounding=ROUND_HALF_UP))
    operation='Venta' if quantity>0 else 'Devolución / ajuste'
    return (country.strip(),date.year,f'{date.year}-T{(date.month-1)//3+1}',date.strftime('%Y-%m'),date.strftime('%Y-%m-%d'),operation),amount,int(quantity)

def aggregate(rows):
    facts=collections.defaultdict(lambda:[0,0,0]);rejected=collections.Counter();raw=0
    for row in rows:
        raw+=1
        try:key,amount,units=normalize(row)
        except ValueError as e:rejected[str(e)]+=1;continue
        values=facts[key];values[0]+=amount;values[1]+=units;values[2]+=1
    if not facts:raise ValueError('No hay hechos válidos.')
    result=[dict(zip(COLUMNS,[*key,*values])) for key,values in sorted(facts.items())]
    # El esquema integer del cubo usa int32; todos los agregados caben en este dominio.
    if sum(abs(r['amount_pence']) for r in result)>=2**31:raise ValueError('Importes fuera del dominio int32.')
    quality={'raw_lines':raw,'accepted_lines':sum(r['lines'] for r in result),'rejected_lines':sum(rejected.values()),'rejection_reasons':dict(rejected),'fact_rows':len(result),'net_amount_pence':sum(r['amount_pence'] for r in result),'net_units':sum(r['units'] for r in result),'countries':sorted({r['country'] for r in result}),'years':sorted({r['year'] for r in result}),'date_range':[min(r['day'] for r in result),max(r['day'] for r in result)],'status':'passed'}
    assert quality['raw_lines']==quality['accepted_lines']+quality['rejected_lines']
    return result,quality

def run():
    parser=argparse.ArgumentParser();parser.add_argument('--input');args=parser.parse_args();art=Path('artifacts');art.mkdir(exist_ok=True)
    source=Path(args.input) if args.input else art/'retail.xlsx'
    if not args.input:
        with urlopen(URL,timeout=90) as response,(art/'source.zip').open('wb') as f:shutil.copyfileobj(response,f)
        with zipfile.ZipFile(art/'source.zip') as z:
            filename=next(n for n in z.namelist() if n.endswith('.xlsx'))
            with z.open(filename) as f,source.open('wb') as out:shutil.copyfileobj(f,out)
    book=load_workbook(source,read_only=True,data_only=True);sheet=book.active
    header=next(sheet.iter_rows(values_only=True));expected=('InvoiceNo','StockCode','Description','Quantity','InvoiceDate','UnitPrice','CustomerID','Country')
    if header!=expected:raise ValueError('El esquema UCI cambió.')
    facts,quality=aggregate(sheet.iter_rows(min_row=2,values_only=True));book.close()
    out=Path('public/data');out.mkdir(parents=True,exist_ok=True)
    with (out/'facts.csv').open('w',encoding='utf-8',newline='') as f:writer=csv.DictWriter(f,fieldnames=COLUMNS);writer.writeheader();writer.writerows(facts)
    quality['source']=URL;quality['source_sha256']=hashlib.sha256(source.read_bytes()).hexdigest();quality['facts_sha256']=hashlib.sha256((out/'facts.csv').read_bytes()).hexdigest();quality['generated_at']=datetime.now(timezone.utc).isoformat();quality['citation']='Chen, D. (2015). Online Retail. UCI Machine Learning Repository. DOI: 10.24432/C5BW33. CC BY 4.0.'
    (out/'manifest.json').write_text(json.dumps(quality,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(json.dumps({k:v for k,v in quality.items() if k not in ['countries','citation']},ensure_ascii=False))

if __name__=='__main__':run()
