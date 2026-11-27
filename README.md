# Prisma · Exploración OLAP con Perspective

Aplicación pública: https://durdenxito.github.io/prisma-olap-lab/

Repositorio: https://github.com/Durdenxito/prisma-olap-lab

Prisma analiza ventas históricas de Online Retail mediante **Perspective**, un motor analítico que corre en un Web Worker con WebAssembly. Permite roll-up, drill-down, slice, dice y pivotes calculados en el navegador. No utiliza AWS, Druid, Pinot, ClickHouse, Snowflake ni DuckDB.

## Arquitectura

```mermaid
flowchart LR
 A[UCI Online Retail XLSX] --> B[Python y openpyxl]
 B --> C[Hecho diario CSV y manifiesto]
 C --> D[Vite: JavaScript y WASM]
 D --> E[GitHub Pages]
 E --> F[Perspective en Web Worker]
 F --> G[Vistas: jerarquías, filtros y pivotes]
```

El build prepara los hechos; las consultas OLAP se ejecutan después, cuando el usuario cambia filtros o dimensiones. Pages aloja los archivos y el navegador carga una tabla columnar. Se crea una nueva `View` de Perspective para cada configuración y se elimina la vista anterior.

## Modelo y granularidad

- Hecho: **día × país × tipo de movimiento**. Es una preagregación de las líneas válidas del XLSX.
- Dimensión geográfica: país.
- Dimensión calendario: año → trimestre → mes → día.
- Dimensión movimiento: venta o devolución/ajuste, según el signo de la cantidad.
- Medidas aditivas: importe en peniques, unidades con signo y número de líneas.

Los importes se calculan por línea con `Decimal` y redondeo `HALF_UP`, y se conservan como peniques enteros. La interfaz los presenta en GBP. El conteo de líneas no es un conteo de facturas ni clientes distintos. Se excluyen filas con fecha o país inválidos, cantidad cero/no entera o precio no positivo/no finito. Los ajustes negativos se mantienen. No se eliminan líneas repetidas: una repetición en el origen puede ser una línea comercial válida.

El CSV desnormaliza las dimensiones en cada hecho para cargar el cubo directamente; no pretende implementar un servidor de almacén de datos con tablas físicas de dimensión separadas.

## Operaciones OLAP

| Operación | Control | Cálculo de Perspective |
| --- | --- | --- |
| Roll-up | Resumir | Reduce profundidad de `group_by` dentro de calendario. |
| Drill-down | Detalle | Añade trimestre, mes o día a la jerarquía. |
| Slice | Filtro de país o año | `filter` sobre una dimensión. |
| Dice | Combinar país, año y movimiento | Intersección de varios filtros. |
| Pivot | Separar ventas y ajustes | `split_by: ['operation']`. |
| Agregación geográfica | Agrupar filas → País | `group_by: ['country']`. |

Las medidas se agregan con `sum`. Los subtotales incluyen sus detalles: sumarlos de nuevo duplicaría los importes. El CSV de consulta conserva la estructura jerárquica que devuelve Perspective. No se ofrece un ticket medio como suma de promedios ni un conteo de clientes como suma de conteos distintos.

## Fuente y resultados iniciales

Chen, D. (2015). **Online Retail**. UCI Machine Learning Repository. https://doi.org/10.24432/C5BW33. Licencia CC BY 4.0. Fuente: https://archive.ics.uci.edu/dataset/352/online+retail.

La preparación inicial leyó **541.909 líneas**, aceptó **539.392** y excluyó **2.517** por precio inválido/no positivo. El modelo resultante tiene **2.240 hechos diarios**, un importe neto de **£9.769.872,05** y **5.310.802 unidades netas**. El período es del **1 de diciembre de 2010 al 9 de diciembre de 2011**: 2010 solo aporta diciembre y diciembre de 2011 termina el día 9. Los años tienen distinta cobertura temporal.

`manifest.json` registra conteos, motivos de exclusión, totales, fecha de generación y SHA-256 del XLSX y del CSV. El navegador verifica la huella del CSV y su número de hechos antes de habilitar las consultas. No se publican identificadores de cliente ni de factura.

## Ejecutar

Node.js 24 y Python 3.12:

```sh
npm ci
pip install -r requirements.txt
python -m pipeline.prepare
npm test
python -m unittest discover -s tests -v
npm run build
npx playwright install chromium
npx playwright test
npm run preview
```

Abrir http://127.0.0.1:4210. Para reconstruir desde una descarga local: `python -m pipeline.prepare --input artifacts/retail.xlsx`. El dataset histórico es público y el proceso no usa credenciales externas.

## Automatizaciones y ubicación

| Archivo | Activación | Función |
| --- | --- | --- |
| [`.github/workflows/quality.yml`](.github/workflows/quality.yml) | Push a main, pull request o manual | Ejecuta 7 pruebas del motor Perspective y 6 de preparación de datos. |
| [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) | Push a main o manual | Prueba, descarga UCI, prepara hechos, construye con Vite y ejecuta 3 pruebas de navegador. Solo después publica en Pages. |
| [`pipeline/prepare.py`](pipeline/prepare.py) | `python -m pipeline.prepare` | Valida filas, conserva ajustes, preagrega las medidas y genera CSV y manifiesto. |
| [`src/cube.js`](src/cube.js) | Al cambiar la consulta | Construye la configuración OLAP compartida por la app y las pruebas del motor. |

El artefacto `modelo-y-evidencias` conserva hechos, manifiesto y reporte de navegador durante 30 días. Pages mantiene la última versión publicada; un job fallido no sustituye el sitio. Las consultas son locales al navegador y no escriben registros en un servidor.

## Pruebas y documentación

Las pruebas del motor ejecutan Perspective real en Node y comprueban reconciliación de totales, ajustes negativos, filtros y pivotes. Las de navegador verifican el Worker WASM, las jerarquías, la exportación y móvil. Las de Python revisan importes exactos, exclusiones y preagregación. No son pruebas de carga ni certifican la exactitud del dataset original.

[Artículo preparado para Dev.to](docs/article.md). El video explicativo se entrega como MP4 para que el usuario lo publique en su red social.
