// Ejecutar con node tests/validar_web.cjs desde la raíz. Sin paquetes npm.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const model = require('../web/js/modelo.js');
const dir = path.resolve(__dirname,'../web');
const read = file => fs.readFileSync(path.join(dir,file),'utf8');
const db = model.validate(JSON.parse(read('data/resultados.json')));
assert.equal(read('data/resultados.js').trim(), 'window.DATOS_RIESGO = '+read('data/resultados.json').trim()+';');
const same = (a,b) => assert.ok(a===b || (Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-6),a+' difiere de '+b);
function reconcile(observed,expected){
  for(const key of Object.keys(observed)) same(observed[key],expected[key]);
}
const full=model.query(db,'','');
reconcile(full.stats,db.resumen);
assert.equal(full.series.length,db.mensual.length);
for(const {mes,...stats} of full.series) reconcile(stats,db.mensual.find(row=>row.mes===mes));
for(const row of db.anual) reconcile(model.query(db,row.anio,'').stats,row);
for(const row of db.canales) reconcile(model.query(db,'',row.canal).stats,row);
const causes=model.pareto(db.eventos);
for(const cause of causes) {
  const item=db.pareto.find(p=>p.causa===cause.causa);
  same(cause.costo,item.costo);
  same(cause.share,item.porcentaje);
  same(cause.cum,item.acumulado);
}
for(const item of db.controles) {
  const stats=model.summary(db.eventos.filter(e=>e.control===item.control));
  for(const k of ['incidentes','oportunos','duracion','severidad']) same(stats[k],item[k]);
}
for (const u of Object.values(db.umbrales)){
  assert.equal(model.level(u.amarillo,u),1);
  assert.equal(model.level(u.rojo,u),2);
  assert.equal(model.level(null,u),3);
  assert.equal(model.level(u.amarillo+(u.sentido==='alto'?-1:1),u),0);
}
for(const mutate of [
  d=>{d.eventos[1].id=d.eventos[0].id;},
  d=>{d.meta.sintetico=false;},
  d=>{d.eventos[0].costo=null;},
  d=>{d.exposicion.pop();},
  d=>{d.resumen.monto+=1;},
  d=>{d.umbrales.tasa.rojo=0;}
]){
  const bad=structuredClone(db);
  mutate(bad);
  assert.throws(()=>model.validate(bad));
}
for(const ref of read('index.html').matchAll(/(?:href|src)="([^"#]+)"/g)) {
  assert.ok(fs.existsSync(path.join(dir,ref[1])),ref[1]);
}
for(const ref of read('css/styles.css').matchAll(/url\(([^)]+)\)/g)){
  assert.ok(fs.existsSync(path.join(dir,'css',ref[1])),ref[1]);
}
console.log('Correcto. Coinciden ambas exportaciones, métricas de R por periodo y destino, controles y Pareto. Umbrales, archivos locales y entradas inválidas comprobados.');
