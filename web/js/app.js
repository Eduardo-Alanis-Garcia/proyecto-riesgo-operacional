// Controlador de interfaz. El historial solo cambia de sección, sin recargar el conjunto.
(() => {
  'use strict';
  const {esc,fmt,money,short,months,query,summary,pareto,level,unique} = Riesgo;
  const {value,names,spark,chart,donut,heat} = Graficas;
  const $ = s=>document.querySelector(s);
  const root=$('#vista'), tip=$('#tooltip'), dialog=$('dialog');
  const state = {year:'', channel:'', metric:'incidentes', cause:'', month:'', search:'',
    sort:'fecha', asc:false, page:0, investment:0};
  const icons = {
    book:'M12 6Q6 3 2 5v15q4-2 10 1 6-3 10-1V5q-4-2-10 1v15',
    calendar:'M3 7q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2zM7 3v4m10-4v4M3 10h18M7 14h2m3 0h1m3 0h1M7 17h2m3 0h1',
    filter:'M3 4h18l-7 9v6l-4 2v-8z',
    out:'M6 18 18 6M7 6h11v11',
    download:'M12 3v12m-5-5 5 5 5-5M4 16v3q0 2 2 2h12q2 0 2-2v-3',
    close:'M6 6l12 12M6 18 18 6',
    incidentes:'M10 4Q12 1 14 4L22 18Q23 21 20 21H4Q1 21 2 18ZM12 9v4m0 3.5v.5',
    operaciones:'M3 7h18m-5-5 5 5-5 5M21 17H3m5-5-5 5 5 5',
    costo:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15.5 8.5C14 6 8 6.5 8.5 10c.5 2.8 6.5 1 7 4s-5.4 4-7.3 1.4M12 5.5v13',
    duracion:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
    arrow:'M4 12h16m-6-6 6 6-6 6', left:'M14 6l-6 6 6 6',right:'M10 6l6 6-6 6',
    bulb:'M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4',
    down:'M5 5l13 13M7 18h11V7',up:'M5 19 18 6M7 6h11v11',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
    grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
  };
  const icon = key=>`<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="${icons[key]}"/></svg>`;
  const info = (key,title)=>`<button class="info" data-help="${key}" aria-label="Acerca de ${title}">${icon('info')}</button>`;
  const options = (pairs,selected)=>pairs.map(([v,t])=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(t)}</option>`).join('');
  const pageSize=12;
  let db,years,current,prev,group,visible=[],section,trendObserver;
  const actions={
    'Réplica rezagada':'Tecnología debe medir el atraso de la réplica antes y después de cada actualización, probar la reversión y conciliar los abonos pendientes.',
    'Error de conciliación':'Operaciones debe cotejar las partidas pendientes con la bitácora de liquidación y revisar excepciones con una segunda persona.',
    'Saturación de cola':'Ingeniería debe probar los picos de demanda y activar alertas por antigüedad de la cola.',
    'Cambio de versión':'Gestión de Cambios debe validar la conciliación en una liberación gradual y documentar los criterios de reversión.',
    'Intermitencia de enlace':'Continuidad debe probar la conmutación y verificar que los reintentos eviten duplicar abonos.',
    'Validación de cuenta':'Medios de Pago debe separar los motivos de excepción por identificador y revisar las reglas de validación.'
  };
  const metrics={
    tasa:['Frecuencia','Incidentes por millón de abonos','KRI'],
    afectados:['Afectación','Abonos demorados por cada 10 mil','KRI'],
    oportunos:['Detección oportuna','Incidentes detectados en 15 min o menos','KPI'],
    cobertura:['Cobertura de monitoreo','Incidentes con monitoreo automático','KPI']
  };
  const pct=(n,d=1)=>n==null?'—':fmt(n,d)+'%';
  const metricValue=(k,n)=>metrics[k][2]==='KPI'?pct(n):fmt(n,2);
  function traffic(){
    return `<section class="card traffic"><div class="split"><h2>Semáforo de riesgo ${info('umbrales','los umbrales')}</h2>
      <a class="link" href="#controles">Ver controles ${icon('arrow')}</a></div>
      <div class="kri">${Object.entries(metrics).map(([k,[name,desc]])=>{
        const v=current.stats[k], lvl=level(v,db.umbrales[k]);
        return `<div><p>${name}</p><div class="reading"><strong>${metricValue(k,v)}</strong>
          <span class="badge l${lvl}">${['Normal','Atención','Alerta','Sin dato'][lvl]}</span></div><small>${desc}</small></div>`;
      }).join('')}</div></section>`;
  }
  function headline(){
    return `<div class="cards">${['incidentes','operaciones','costo','duracion'].map((k,i)=>{
      const now=current.stats[k], last=prev?.stats[k], change=last&&now!=null?(now/last-1)*100:null;
      const compare=change==null? (state.year?'Sin año anterior':k==='duracion'?'Media del periodo':'Total del periodo') :
        `<b class="delta ${change<0?'good':change>0?'bad':''}">${change?icon(change<0?'down':'up'):''}${pct(Math.abs(change))}</b> vs. ${Number(state.year)-1}`;
      const color=['#145de2','#7952d2','#049889','#df8c08'][i];
      return `<article class="card stat" style="--accent:${color}"><div class="statTitle">
        <span class="tile">${icon(k)}</span><h2>${names[k]}</h2>${info(k,names[k])}</div>
        <div class="statMain"><div><strong>${value(k,now)}</strong><small>${compare}</small></div>
        ${spark(current.series,k,color)}</div></article>`;
    }).join('')}</div>`;
  }
  function priority(){
    if(!group.length) return '';
    const lead=group[0];
    return `<aside class="insight"><span class="tile">${icon('bulb')}</span><div>
      <h2>${esc(lead.causa)} concentra el ${pct(lead.share)} del costo</h2>
      <p>${actions[lead.causa]||'Revisar los casos y priorizar la causa de mayor costo.'}</p></div>
      <button class="link" data-cause="${esc(lead.causa)}">Ver ${lead.incidentes} incidentes ${icon('arrow')}</button></aside>`;
  }
  function overview(){
    root.innerHTML = headline()+`<div class="charts">
      <section class="card trend">
        <div class="split"><h2>Evolución mensual</h2>
          <label class="select mini"><select aria-label="Indicador mensual" id="metric">${options(Object.entries(names),state.metric)}</select></label>
        </div>
        <div class="legend"><span>${state.year||years[0]+' – '+years.at(-1)}</span>
          ${prev?`<span>${Number(state.year)-1}</span>`:''}</div>
        <div id="chart"></div>
      </section>
      <section class="card causes">
        <div class="split"><h2>Costo por causa ${info('causa','las causas')}</h2><a class="link" href="#controles">Pareto ${icon('arrow')}</a></div>
        <div class="donut">${donut(group,current.stats)}</div>
        <div class="severity"><span>Costo medio por incidente</span><b>${money(current.stats.severidad,2)}</b></div>
      </section></div>`+traffic()+priority();
    const node=$('#chart');
    const plot=()=>chart(node,current.series,prev?.series||[],state.metric);
    $('#metric').onchange=e=>{state.metric=e.target.value; plot();};
    trendObserver=new ResizeObserver(plot);
    trendObserver.observe(node);
  }
  function records(){
    const causes=unique(db.eventos.map(x=>x.causa));
    root.innerHTML=`<section class="card">
      <div class="split"><h2>Registro de incidentes</h2><button id="reset" class="link">Limpiar búsqueda y filtros</button></div>
      <div class="searches">
        <label class="search">${icon('search')}<input id="query" type="search" aria-label="Buscar incidente" placeholder="Folio o causa" value="${esc(state.search)}"></label>
        <label class="select"><select id="month" aria-label="Mes">${options([['','Todos los meses'],...current.series.map(d=>[d.mes,months[Number(d.mes.slice(-2))-1]+' '+d.mes.slice(0,4)])],state.month)}</select></label>
        <label class="select"><select id="cause" aria-label="Causa">${options([['','Todas las causas'],...causes.map(c=>[c,c])],state.cause)}</select></label>
      </div>
      <div id="records"></div></section>`;
    $('#query').oninput=e=>{state.search=e.target.value;state.page=0;fillTable();};
    for(const id of ['month','cause']){
      $('#'+id).onchange=e=>{state[id]=e.target.value;state.page=0;fillTable();};
    }
    $('#reset').onclick=()=>{
      state.channel=state.year=$('#channel').value=$('#year').value='';
      resetRecords(); render();
    };
    fillTable();
  }
  function resetRecords(){
    state.page=0;
    state.search=state.cause=state.month='';
  }
  const lower=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function fillTable(){
    const {month,cause,search,sort,asc,page}=state;
    visible=current.rows.filter(d=>(!month||d.fecha.startsWith(month))&&(!cause||d.causa===cause)
      && lower(d.id+' '+d.causa).includes(lower(search.trim()))).sort((a,b)=>
      (asc?1:-1)*(typeof a[sort]==='string'?a[sort].localeCompare(b[sort]):a[sort]-b[sort]));
    const stats=summary(visible), start=page*pageSize, n=visible.length;
    const cols={id:'Folio',fecha:'Fecha',canal:'Destino',causa:'Causa',operaciones:'Abonos',monto:'Monto demorado',minutos:'Resolución',costo:'Costo'};
    const headers=Object.entries(cols).map(([k,name])=>`<th aria-sort="${sort===k?(asc?'ascending':'descending'):'none'}">
      <button data-sort="${k}">${name} ${sort===k?(asc?'↑':'↓'):'↕'}</button></th>`).join('');
    const result=visible.slice(start,start+pageSize).map(e=>`<tr>
      <td><button class="link" data-id="${esc(e.id)}">${esc(e.id)}</button></td>
      <td>${e.fecha.split('-').reverse().join('/')}</td><td>${esc(e.canal)}</td><td>${esc(e.causa)}</td>
      <td>${fmt(e.operaciones)}</td><td>${money(e.monto,2)}</td><td>${e.minutos} min</td><td>${money(e.costo,2)}</td>
    </tr>`).join('');
    $('#records').innerHTML= n ? `<p class="hint" role="status">${fmt(n)} incidentes · ${fmt(stats.operaciones)} abonos por ${money(stats.monto,2)} · Costo de atención de ${money(stats.costo,2)}</p>
      <div class="table-scroll"><table class="events"><thead><tr>${headers}</tr></thead><tbody>${result}</tbody></table></div>
      <div class="pager">${start+1}–${Math.min(start+pageSize,n)} de ${n}
        <button data-step="-1" aria-label="Página anterior" ${page===0?'disabled':''}>${icon('left')}</button>
        <button data-step="1" aria-label="Página siguiente" ${start+pageSize>=n?'disabled':''}>${icon('right')}</button>
      </div>`:'<p class="empty" role="status">Sin coincidencias. Prueba con otro mes o borra los filtros.</p>';
    $('#export').disabled=!n;
  }

  function controls(){
    const levels=['Normal','Atención','Alerta','Sin dato'];
    const limitRows=Object.entries(metrics).map(([k,[label,,type]])=>{
      const v=current.stats[k], u=db.umbrales[k], l=level(v,u), op=u.sentido==='alto'?'≥':'≤';
      return `<tr><td>${type} · ${label}</td><td>${metricValue(k,v)}</td>
        <td>${op} ${metricValue(k,u.amarillo)}</td><td>${op} ${metricValue(k,u.rojo)}</td>
        <td><span class="badge l${l}">${levels[l]}</span></td></tr>`;
    }).join('');
    const byControl=[true,false].map(flag=>{
      const set=current.rows.filter(e=>e.control===flag), stats=summary(set);
      const avg=set.length?set.reduce((a,e)=>a+e.t_deteccion,0)/set.length:null;
      return `<tr><td>${flag?'Activo':'Inactivo'}</td><td>${set.length}</td><td>${fmt(avg,1)}</td>
        <td>${pct(stats.oportunos)}</td><td>${fmt(stats.duracion,1)}</td><td>${money(stats.severidad,2)}</td></tr>`;
    }).join('');
    const rows=group.map(d=>`<tr>
      <td><button class="link" data-cause="${esc(d.causa)}">${esc(d.causa)}</button></td><td>${d.incidentes}</td>
      <td>${money(d.costo,2)}</td><td>${pct(d.share)}</td>
      <td><div class="bar"><i style="width:${d.cum}%"></i></div></td><td>${pct(d.cum)}</td></tr>`).join('');
    const count=group.findIndex(e=>e.cum>=80)+1;
    root.innerHTML=`<section class="card"><h2>Indicadores y umbrales ${info('umbrales','los umbrales')}</h2>
      <p>Base de cálculo de ${fmt(current.stats.exposicion)} abonos recibidos. Los límites son didácticos e inclusivos.</p>
      <div class="table-scroll"><table><thead><tr><th>Indicador</th><th>Valor</th><th>Atención</th><th>Alerta</th><th>Estado</th></tr></thead>
      <tbody>${limitRows}</tbody></table></div></section>
      <section class="card"><h2>Monitoreo automático</h2>
      <p>¿Cuánto tarda el equipo en detectar y resolver un incidente con y sin monitoreo?</p>
      <div class="table-scroll"><table><thead><tr><th>Monitoreo</th><th>Incidentes</th><th>Detección media (min)</th><th>En ≤ 15 min</th><th>Resolución media (min)</th><th>Costo medio</th></tr></thead><tbody>${byControl}</tbody></table></div>
      <p class="hint">La simulación asigna tiempos de detección diferentes según el monitoreo. La composición de los grupos también varía. Para validar el efecto real se necesitaría un piloto con grupos comparables.</p></section>
      <section class="card"><h2>Pareto de costos</h2>
      <p>Las primeras ${count} causas acumulan al menos el 80% del costo. Selecciona una causa para revisar sus incidentes.</p>
      <div class="table-scroll"><table><thead><tr><th>Causa</th><th>Incidentes</th><th>Costo</th><th>Participación</th><th colspan="2">Acumulado</th></tr></thead>
      <tbody>${rows}</tbody></table></div></section>`+priority()+
      `<section class="card"><h2>Frecuencia mensual</h2><p>Los tonos más intensos indican más incidentes dentro del periodo. Selecciona un mes para ver sus registros.</p>${heat(current.series)}</section>`;
  }
  function scenarios(){
    const base=db.escenarios.find(s=>s.nombre==='Actual');
    const improved=db.escenarios.find(s=>s.nombre==='Refuerzo');
    const saving=base.esperada-improved.esperada;
    const peak=Math.max(...db.escenarios.map(s=>s.p99));
    root.innerHTML=`<section class="card"><h2>Costo operativo anual bajo tres escenarios</h2>
      <p>${fmt(db.meta.simulaciones)} simulaciones por escenario · Base ${db.meta.base_mc} con todos los destinos. Los filtros históricos no se aplican aquí.</p>
      <div class="sims">${db.escenarios.map(s=>`<div><h3>${esc(s.nombre)}</h3>
        <strong>${money(s.esperada,2)}</strong><small>Costo anual esperado</small>
        <div class="range" title="Costo esperado más costo inesperado hasta P99"><i style="width:${100*s.esperada/peak}%"></i><i style="width:${100*s.inesperada/peak}%"></i></div>
        <p>${esc(s.supuestos)}</p>
        <dl><dt>Percentil 95</dt><dd>${money(s.p95,2)}</dd>
        <dt>Percentil 99</dt><dd>${money(s.p99,2)}</dd>
        <dt>Inesperado</dt><dd>${money(s.inesperada,2)}</dd></dl></div>`).join('')}</div>
      <p class="hint">Cada barra suma el costo esperado en azul y el inesperado en amarillo. El percentil 99 es el costo que supera aproximadamente el 1% de los años simulados. El modelo podría subestimar las crisis que afectan varios meses a la vez.</p>
    </section>
    <section class="card calculator"><h2>¿Cuánto podría costar el refuerzo?</h2>
      <p>El costo esperado bajaría ${money(saving,2)} al año bajo estos supuestos. Compara esa diferencia con el costo anual del monitoreo y de la prevención.</p>
      <label for="investment">Costo anual del refuerzo (MXN)</label>
      <div class="budget"><input id="investment" type="number" min="0" step="0.01" value="${state.investment}"><output for="investment" id="net"></output></div>
      <p class="hint">El cálculo supone que se logra todo el beneficio del escenario. Incluye los gastos de operación y el costo anualizado de implementación antes de proponer un piloto.</p>
    </section>`;
    const field=$('#investment');
    const update=()=>{
      const cost=field.valueAsNumber;
      if(!Number.isFinite(cost)||cost<0||!field.validity.valid) {
        $('#net').textContent='Introduce un monto a partir de cero con hasta dos decimales.';
        return;
      }
      state.investment=cost;
      const delta=Math.round((saving-cost)*100)/100;
      $('#net').textContent=delta===0?'Punto de equilibrio':(delta>0?'Ahorro neto esperado de ':'Costo neto adicional de ')+money(Math.abs(delta),2);
    };
    field.oninput=update;
    update();
  }
  function show(title,body) {
    $('#dialogTitle').textContent=title;
    $('#detail').innerHTML=body;
    dialog.showModal();
  }
  function help(key){
    const descriptions={
      incidentes:'Cada incidente corresponde a un lote con uno o más abonos demorados. La frecuencia ajustada divide el conteo entre los abonos recibidos y multiplica por un millón.',
      operaciones:'Se suman los abonos afectados por cada incidente. Una persona podría recibir varias transferencias. El tablero no cuenta clientes únicos.',
      costo:'Costo directo modelado en MXN por incidente. Se suman $480 por movilización, $365 por hora de trabajo y $56 por contacto de atención. Los fondos en tránsito quedan excluidos.',
      duracion:'Minutos desde el inicio del incidente hasta la normalización del lote, incluida la detección. La media da el mismo peso a cada lote. El tiempo de espera de cada abono puede ser diferente.',
      causa:'Se asigna una causa primaria por incidente. La participación es el costo por causa dividido entre el costo total del filtro. Al elegir un segmento se abre el detalle de sus incidentes.',
      umbrales:'Los indicadores clave de riesgo (KRI) alertan sobre frecuencia y afectación. Los de desempeño (KPI) miden la detección y el monitoreo. Los límites son ilustrativos. Atención requiere investigar la tendencia y alerta requiere acordar acciones con el responsable. Se evalúan antes de redondear.'
    };
    if(descriptions[key]){
      const n=current.stats[key];
      show(names[key]|| (key==='causa'?'Costo por causa':'Lectura del semáforo'),
        `<p>${descriptions[key]}</p>`+(n!=null?`<p><b>Selección actual</b> · ${value(key,n,true)}</p>`:''));
      return;
    }
    show('Guía de lectura',`<h3>El caso que inspira el ejercicio</h3>
      <p>El reporte de BanCoppel del segundo trimestre de 2025 describe abonos SPEI pendientes mientras una réplica de datos se recuperaba después de una actualización. El equipo esperó para conciliar antes de acreditar los fondos.</p>
      <p>Esta demostración independiente usa un banco ficticio. Los datos del tablero son sintéticos y no representan los resultados de BanCoppel.</p>
      <h3>Cómo explorar</h3><p>Elige año y tipo de identificador de la cuenta receptora. Las tarjetas comparan el periodo con el año previo disponible. Selecciona un mes o una causa para ver los folios. Exportar CSV descarga los registros filtrados o la tabla de escenarios.</p>
      <h3>SPEI</h3><p>El Sistema de Pagos Electrónicos Interbancarios permite transferir fondos entre participantes. El monto demorado pertenece a los abonos. Solo el gasto de atención y recuperación se registra aquí como costo operativo.</p>
      <h3>Frecuencia y severidad</h3><p>Frecuencia es cuántos incidentes ocurren. Severidad es el costo por incidente. El Pareto ordena las causas de mayor a menor costo y acumula su participación.</p>
      <h3>Controles y escenarios</h3><p>Se considera oportuna la detección interna en hasta ${db.meta.minutos_objetivo} minutos. Es una meta didáctica distinta de los plazos de acreditación del SPEI. Los escenarios combinan la frecuencia de incidentes y su severidad para estimar el costo anual.</p>
      <a class="link" target="_blank" rel="noopener" href="../analysis/informe_riesgo_operacional.html">Consultar informe y fuentes ${icon('out')}</a>`);
  }
  function detail(id) {
    const row=db.eventos.find(e=>String(e.id)===id);
    show('Incidente '+id,`<p>${esc(row.causa)} · ${row.fecha} · ${esc(row.canal)}</p>
      <dl><dt>Abonos demorados</dt><dd>${fmt(row.operaciones)}</dd>
      <dt>Monto demorado</dt><dd>${money(row.monto,2)}</dd>
      <dt>Detección</dt><dd>${row.t_deteccion} min</dd><dt>Resolución total</dt><dd>${row.minutos} min</dd>
      <dt>Monitoreo automático</dt><dd>${row.control?'Activo':'Inactivo'}</dd>
      <dt>Horas de trabajo</dt><dd>${fmt(row.horas_persona,2)}</dd><dt>Contactos</dt><dd>${fmt(row.contactos)}</dd>
      <dt>Costo estimado</dt><dd>${money(row.costo,2)}</dd></dl>
      <p>${row.atipico?'Costo atípico según el rango intercuartílico de toda la muestra. ':''}${actions[row.causa]||''}</p>`);
  }

  function download(){
    const scenario=section==='escenarios';
    const data=scenario?db.escenarios:section==='incidentes'?visible:current.rows;
    const keys=Object.keys(data[0]);
    const cell=x=>{
      const v=typeof x==='string' && /^[=+@\-\t\r]/.test(x)?"'"+x:String(x);
      return '"'+v.replaceAll('"','""')+'"';
    };
    const csv=[keys.join(','),...data.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    a.download='SPEI_sintetico_'+(scenario?'escenarios':'incidentes_'+(state.year||'historico'))+'.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function render(){
    if(!db) return;
    trendObserver?.disconnect();
    tip.hidden=true;
    const parts={resumen:overview,controles:controls,incidentes:records,escenarios:scenarios};
    const hash=location.hash.slice(1);
    section=Object.hasOwn(parts,hash)?hash:'resumen';
    document.querySelectorAll('nav a').forEach(a=>{
      if(a.hash==='#'+section) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.actions label').forEach(x=>x.hidden=section==='escenarios');
    $('#export').disabled=false;
    current=query(db,state.year,state.channel);
    group=pareto(current.rows);
    const last=String(Number(state.year)-1);
    prev=years.includes(last)?query(db,last,state.channel):null;
    parts[section]();
    $('#status').textContent=section==='escenarios'?'Escenarios anuales':fmt(current.stats.incidentes)+' incidentes en la selección.';
  }
  function drill(d){
    resetRecords();
    if(d.month) state.month=d.month;
    if(d.cause) state.cause=d.cause;
    location.hash='incidentes';
  }
  function hover(event) {
    const node=event.target.closest('[data-tip]');
    if(!node){tip.hidden=true;return;}
    const box=node.getBoundingClientRect();
    tip.textContent=node.dataset.tip;
    tip.hidden=false;
    const x=event.clientX||box.x+box.width/2;
    const y=event.clientY||box.y+box.height/2;
    tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,x-tip.offsetWidth/2))+'px';
    tip.style.top=(y<tip.offsetHeight+20?y+16:y-tip.offsetHeight-12)+'px';
  }
  function bind(){
    $('.skip').onclick=e=>{e.preventDefault();root.focus();};
    document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
    $('#year').onchange=e=>{state.year=e.target.value;resetRecords();render();};
    $('#channel').onchange=e=>{state.channel=e.target.value;resetRecords();render();};
    $('#export').onclick=download;
    $('#close').onclick=()=>dialog.close();
    dialog.onclick=e=>{if(e.target===dialog) dialog.close();};
    window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
    document.addEventListener('click',event=>{
      const el=event.target.closest('button,[data-month],[data-cause]');
      if(!el||!db)return;
      const d=el.dataset;
      tip.hidden=true;
      if(d.help) help(d.help);
      if(d.id) detail(d.id);
      if(d.cause||d.month) drill(d);
      if(d.sort){
        state.asc=state.sort===d.sort?!state.asc:true;
        state.sort=d.sort;state.page=0;fillTable();
        $('[data-sort="'+d.sort+'"]').focus({preventScroll:true});
      }
      if(d.step){
        state.page+=Number(d.step);fillTable();
        const button=$('[data-step="'+d.step+'"]');
        (button.disabled?$('.pager button:not(:disabled)'):button)?.focus({preventScroll:true});
      }
    });
    root.addEventListener('keydown',e=>{
      if(['Enter',' '].includes(e.key)&&e.target.matches('g[data-month]')){
        e.preventDefault();drill(e.target.dataset);
      }
      if(e.key==='Escape')tip.hidden=true;
    });
    root.addEventListener('pointermove',hover);
    root.addEventListener('focusin',hover);
    root.addEventListener('pointerleave',()=>tip.hidden=true);
    root.addEventListener('focusout',()=>tip.hidden=true);
    document.addEventListener('scroll',()=>tip.hidden=true,true);
  }
  async function init(){
    bind();
    try {
      db=await Riesgo.load();
      years=unique(db.exposicion.map(e=>e.mes.slice(0,4)));
      state.year=years.at(-1);
      $('#year').innerHTML=options([...years.slice().reverse().map(y=>[y,'Año '+y]),['','Todo el periodo']],state.year);
      const channels=unique(db.exposicion.map(e=>e.canal));
      $('#channel').innerHTML=options([['','Todos los destinos'],...channels.map(x=>[x,x])],'');
      $('.actions').hidden=false;
      render();
    } catch(error) {
      $('.actions').hidden=true;
      root.innerHTML=`<section role="alert" class="card"><h2>No se pudieron mostrar los resultados</h2><p>${esc(error.message)}</p>
        <p>Vuelve a generar los archivos con R y comprueba la carpeta web/data.</p><button id="retry" class="primary">Reintentar</button></section>`;
      $('#retry').onclick=()=>location.reload();
    }
  }
  init();
})();
