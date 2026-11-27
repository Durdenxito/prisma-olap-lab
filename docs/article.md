---
title: "OLAP en el navegador: explorar ventas con Perspective y GitHub Pages"
published: false
description: "Un cubo de ventas con jerarquías, filtros y pivotes calculados por un motor WebAssembly."
tags: dataengineering, javascript, analytics, githubactions
---

## Introducción de la aplicación

Prisma permite examinar ventas desde diferentes dimensiones. El usuario puede pasar del año al mes o al día, seleccionar un país y separar ventas de devoluciones o ajustes. La pantalla combina indicadores, una tabla con subtotales y un gráfico de los grupos de mayor magnitud.

El [repositorio público](https://github.com/Durdenxito/prisma-olap-lab) incluye la preparación de datos, el código del cubo, las pruebas y los workflows. La [aplicación se publica en GitHub Pages](https://durdenxito.github.io/prisma-olap-lab/). La herramienta OLAP elegida es **Perspective**, distinta de Druid, Pinot, ClickHouse, Snowflake y DuckDB. El proyecto no utiliza AWS.

## Propósito y herramientas utilizadas

La pregunta es cómo consultar el mismo conjunto de ventas desde distintas perspectivas y conservar totales consistentes. Un cambio de nivel debería revelar detalle sin modificar el resultado general. Un pivote debería separar movimientos sin duplicar sus medidas. Esas propiedades se pueden comprobar con ejemplos pequeños antes de cargar el conjunto histórico.

Perspective mantiene una tabla columnar y permite crear vistas mediante `group_by`, `split_by`, filtros y agregaciones. Su [documentación de vistas](https://perspective-dev.github.io/guide/explanation/view.html) explica que las configuraciones son inmutables: para cambiar una consulta se crea otra vista sobre la misma tabla.

En Prisma el motor se ejecuta en un Web Worker con WebAssembly. Vite empaqueta JavaScript y los binarios que inicializan cliente y servidor del motor, siguiendo la [guía de integración](https://perspective-dev.github.io/guide/how_to/javascript/importing.html). El término servidor aquí identifica el motor dentro del Worker; no implica que Pages ejecute un backend permanente.

Python y openpyxl preparan el archivo de entrada. `node:test` verifica consultas contra Perspective real y Playwright comprueba que esas operaciones también funcionen en el navegador. GitHub Actions coordina las pruebas y el despliegue.

## Desarrollo

La fuente es [Online Retail de UCI](https://archive.ics.uci.edu/dataset/352/online+retail), atribuida a Daqing Chen, con DOI 10.24432/C5BW33 y licencia CC BY 4.0. Contiene operaciones de un comercio británico entre diciembre de 2010 y diciembre de 2011. Los precios están expresados en libras esterlinas.

El proceso lee 541.909 líneas. Acepta fecha y país válidos, cantidad entera distinta de cero y precio positivo. Las cantidades negativas se mantienen como devoluciones o ajustes. En la preparación inicial quedaron 539.392 líneas aceptadas y 2.517 excluidas por precio inválido o no positivo. El manifiesto conserva esos motivos para que la selección sea auditable.

El importe se calcula como cantidad por precio mediante `Decimal`, redondeando cada línea al penique con `HALF_UP`. Después se agrega por día, país y tipo de movimiento. El resultado son 2.240 hechos diarios. Cada hecho contiene unidades con signo, importe en peniques y cantidad de líneas representadas. No se publican identificadores de cliente ni factura.

Ese grano limita el detalle disponible: el usuario llega hasta el día, no hasta una factura individual. Las dimensiones se desnormalizan en el CSV para cargar el cubo directamente. El calendario conserva año, trimestre, mes y día como una jerarquía explícita. El país y el tipo de movimiento completan el análisis multidimensional.

Una consulta mensual usa esta configuración:

```js
const view = await table.view({
  group_by: ['year', 'quarter', 'month'],
  columns: ['amount_pence', 'units', 'lines'],
  aggregates: { amount_pence: 'sum', units: 'sum', lines: 'sum' },
  filter: [['country', '==', 'France']]
});
```

Resumir reduce la profundidad del calendario. Detalle añade el siguiente nivel. Slice fija una dimensión, como país; dice combina país, año y movimiento. Al activar el pivote, `split_by: ['operation']` crea columnas para ventas y ajustes. Es Perspective quien calcula esas vistas al interactuar, no una colección de tablas HTML preconstruidas.

La reconciliación se prueba con tres hechos: ventas de 1200 y 500 peniques, y un ajuste de menos 200. El total debe ser 1500. El detalle mensual y la agrupación geográfica deben producir el mismo total. Con un pivote, las columnas deben contener 1700 de ventas y menos 200 de ajustes. Los subtotales ya contienen sus hojas; sumarlos otra vez duplicaría el resultado.

El proyecto incluye siete pruebas del motor, seis de preparación y tres de navegador. Las de Python comprueban exactitud de importes y conservación de líneas durante la preagregación. Las del navegador verifican el Worker WASM, los filtros combinados, la exportación y la disposición móvil. El CSV cargado se contrasta con la huella SHA-256 y el número de hechos del manifiesto.

La interfaz indica el período observado: del 1 de diciembre de 2010 al 9 de diciembre de 2011. Es un detalle importante al comparar meses o años: diciembre de 2011 es parcial y 2010 solo aporta el último mes del año. Los años no representan períodos completos. Tampoco se presenta el conteo de líneas como si fuera un conteo de facturas o clientes distintos.

`quality.yml` ejecuta las pruebas del motor y de preparación con cada cambio o pull request. `deploy.yml` repite esas verificaciones, descarga el XLSX, prepara los hechos y construye con Vite. Después ejecuta Playwright y publica en Pages solo si las pruebas aprueban. El modelo y el reporte de navegador quedan como artefactos durante treinta días.

La arquitectura permite ese alojamiento estático porque la ejecución analítica ocurre en el navegador. Pages entrega la interfaz, el CSV y WebAssembly. El Worker carga la tabla y responde a nuevas configuraciones de vista; la interfaz representa los resultados y permite descargarlos. No hay escritura de ventas en un backend ni un servidor de base de datos que mantener.

## Conclusiones

Prisma demuestra operaciones OLAP sobre tres dimensiones con medidas aditivas. La preparación reduce el volumen sin perder los totales que corresponden a ese grano, y Perspective conserva la posibilidad de cambiar agrupaciones y filtros durante la exploración.

Las pruebas se centran en consistencia: total frente a detalle, ventas frente a ajustes y filtros frente al conjunto seleccionado. El modelo exige respetar la granularidad y las fechas parciales del origen. Mantener esos límites visibles permite interpretar los resultados sin atribuir al cubo un detalle o una cobertura temporal que no tiene.
