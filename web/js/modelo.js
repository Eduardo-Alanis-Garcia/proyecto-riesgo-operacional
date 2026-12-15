// Lógica de consulta compartida por las vistas y las pruebas de reconciliación.
const Riesgo = (() => {
  'use strict';
  const sum = (rows, key) => rows.reduce((a,d) => a + d[key], 0);
  const ratio = (num,den,mult=1) => den ? num / den * mult : null;
  const unique = items => [...new Set(items)].sort();
  const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  const fmt = (n, digits=0) => n == null ? '—' : n.toLocaleString('es-MX',
    {maximumFractionDigits:digits,minimumFractionDigits:digits});
  const money = (n, digits=0) => n == null ? '—' : '$'+fmt(n,digits);
  const short = n => n >= 1e6 ? money(n/1e6,2)+' M' : money(n);
  const esc = x => String(x).replace(/[&<>"']/g, s => (
    {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));

  function summary(rows, exp=[]) {
    const n = rows.length, exposicion = sum(exp,'total'), operaciones = sum(rows,'operaciones');
    const costo = Math.round(sum(rows,'costo')*100)/100;
    return {
      incidentes:n, operaciones, costo, monto:Math.round(sum(rows,'monto')*100)/100, exposicion,
      duracion:ratio(sum(rows,'minutos'),n), severidad:ratio(costo,n),
      tasa:ratio(n,exposicion,1e6), afectados:ratio(operaciones,exposicion,1e4),
      oportunos:ratio(rows.filter(e=>e.oportuno).length,n,100),
      cobertura:ratio(rows.filter(e=>e.control).length,n,100)
    };
  }
  function level(value,{amarillo,rojo,sentido}) {
    if (value == null) return 3;
    const test = x => sentido === 'alto' ? value >= x : value <= x;
    return test(rojo) ? 2 : test(amarillo) ? 1 : 0;
  }
  function series(rows,exp) {
    return unique(exp.map(x=>x.mes)).map(mes => ({mes,
      ...summary(rows.filter(e=>e.fecha.startsWith(mes)), exp.filter(e=>e.mes===mes))}));
  }
  function query(db,year,channel) {
    const match = (date,dest) => (!year || date.startsWith(year)) && (!channel || dest===channel);
    const rows = db.eventos.filter(e=>match(e.fecha,e.canal));
    const exp = db.exposicion.filter(e=>match(e.mes,e.canal));
    return {rows,exp, stats:summary(rows,exp), series:series(rows,exp)};
  }
  function pareto(rows) {
    const total = sum(rows,'costo');
    let cum = 0;
    return unique(rows.map(e=>e.causa)).map(causa=>({
      causa, ...summary(rows.filter(e=>e.causa===causa))
    })).sort((a,b)=>b.costo-a.costo).map(item=>{
      const share = ratio(item.costo,total,100) ?? 0;
      cum += share;
      return {...item,share,cum};
    });
  }

  // Detiene el tablero si la exportación mezcla ejecuciones o pierde denominadores.
  function validate(db) {
    const check = (ok,msg) => { if (!ok) throw new Error(msg); };
    const number = x => Number.isFinite(x) && x>=0;
    const label = x => typeof x==='string' && x.trim()!=='';
    check(db && db.resumen && db.umbrales && db.meta && db.eventos?.length &&
      db.exposicion?.length && db.escenarios?.length,'La exportación está incompleta.');
    check(db.meta.sintetico===true && db.meta.moneda==='MXN' && db.meta.version==='1.0',
      'Los datos no corresponden al ejercicio sintético en MXN.');
    const exp = new Map(), ids = new Set();
    for (const e of db.exposicion) {
      const key = e.mes+'|'+e.canal;
      check(!exp.has(key) && label(e.canal) && /^\d{4}-(0[1-9]|1[0-2])$/.test(e.mes)
        && Number.isInteger(e.total) && e.total>0,'Exposición mensual inválida.');
      exp.set(key,e.total);
    }
    const periods=unique(db.exposicion.map(e=>e.mes)), channels=unique(db.exposicion.map(e=>e.canal));
    check(periods.length===36 && periods.every((mes,i)=>mes===String(2023+Math.floor(i/12))+'-'+String(i%12+1).padStart(2,'0'))
      && channels.length===3 && exp.size===periods.length*channels.length, 'Exposición mensual incompleta.');
    for (const e of db.eventos) {
      check(e.id != null && !ids.has(String(e.id)) && label(e.causa) && label(e.canal)
        && /^\d{4}-\d{2}-\d{2}$/.test(e.fecha) && Number.isFinite(Date.parse(e.fecha))
        && new Date(e.fecha).toISOString().startsWith(e.fecha)
        && ['monto','costo','minutos','t_deteccion'].every(k=>number(e[k]))
        && Number.isInteger(e.operaciones) && e.operaciones>0
        && e.t_deteccion<e.minutos && typeof e.control==='boolean' && typeof e.atipico==='boolean'
        && e.oportuno===(e.t_deteccion<=db.meta.minutos_objetivo)
        && number(e.horas_persona) && Number.isInteger(e.contactos) && e.contactos>=0 && e.contactos<=e.operaciones,
        'Revisa los incidentes y sus identificadores.');
      ids.add(String(e.id));
      const key = e.fecha.slice(0,7)+'|'+e.canal;
      check(exp.get(key)>=e.operaciones,'El volumen demorado excede la exposición.');
      exp.set(key,exp.get(key)-e.operaciones);
    }
    for(const k of ['tasa','afectados','oportunos','cobertura']){
      const u = db.umbrales[k];
      check(u && number(u.amarillo) && number(u.rojo) &&
        (u.sentido==='alto' ? u.rojo>u.amarillo : u.sentido==='bajo' && u.rojo<u.amarillo),
        'Umbrales inválidos.');
    }
    check(db.escenarios.every(s=>label(s.nombre) && ['esperada','p95','p99','inesperada'].every(k=>number(s[k]))
      && s.p99>=s.p95) && ['Actual','Refuerzo'].every(n=>db.escenarios.some(s=>s.nombre===n)), 'Escenarios inválidos.');
    const all = summary(db.eventos, db.exposicion);
    for (const k of ['incidentes','operaciones','monto','costo','exposicion']) {
      check(number(db.resumen[k]) && Math.abs(all[k]-db.resumen[k])<0.01, 'Hay diferencias con R en '+k+'.');
    }
    return db;
  }
  async function load() {
    // file:// no permite fetch de JSON en muchos navegadores. R produce ambas copias.
    if(location.protocol==='file:'){
      await new Promise((resolve,reject)=>{
        const script = document.createElement('script');
        script.src = 'data/resultados.js';
        script.onload = resolve;
        script.onerror = ()=>reject(new Error('Falta data/resultados.js.'));
        document.head.append(script);
      });
      return validate(window.DATOS_RIESGO);
    }
    const res = await fetch('data/resultados.json',{cache:'no-store'});
    if(!res.ok) throw new Error('No se pudo leer resultados.json (HTTP '+res.status+').');
    return validate(await res.json());
  }
  return {load,validate,summary,series,query,pareto,level,unique,fmt,money,short,esc,months};
})();
if (typeof module!=='undefined') module.exports=Riesgo;
