// SVG local. Las líneas unen mediciones mensuales sin estimar meses sin dato.
const Graficas = (() => {
  'use strict';
  const {esc,fmt,money,short,months} = Riesgo;
  const palette = ['#165ee4','#00a49c','#ffba22','#7959cf','#fa7853','#68b5f5'];
  const names = {costo:'Costo operativo',incidentes:'Incidentes',operaciones:'Abonos demorados',
    duracion:'Resolución media',monto:'Monto demorado'};
  const value = (k,n,full=false) => n==null ? '—' : (k==='monto'||k==='costo') ?
    (full ? money(n,2) : short(n)) : k==='duracion' ? fmt(n,1)+' min' : fmt(n);
  function curve(points) {
    // Curva monótona por tramo, con tangentes horizontales en los extremos.
    return points.reduce((s,[x,y],i)=>{
      if(!i) return `M${x} ${y}`;
      const [a,b]=points[i-1], mid = (x+a)/2;
      return s+` C${mid} ${b},${mid} ${y},${x} ${y}`;
    },'');
  }
  function gradient(id,color,opacity) {
    return `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity="${opacity}"/>
      <stop offset="100%" stop-color="${color}" stop-opacity=".01"/>
    </linearGradient></defs>`;
  }
  function spark(series,key,color) {
    const a=series.map(x=>x[key]);
    if(a.includes(null)||a.length<2) return '';
    const max=Math.max(...a), min=Math.min(...a);
    const line=curve(a.map((v,i)=>[1+i*94/(a.length-1),4+30*(max-v)/(max-min||1)]));
    return `<svg aria-hidden="true" class="spark" viewBox="0 0 96 44">${gradient(key,color,.20)}
      <path d="${line} L95 44 H1 Z" fill="url(#${key})"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  function niceStep(max) {
    const unit = 10**Math.floor(Math.log10(max/4||1));
    return Math.max(1,unit*[1,1.2,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*unit>=max/4));
  }
  function chart(node,series,previous,key) {
    const w=Math.max(240,node.clientWidth), h=238, t=14, bottom=h-30;
    const step=niceStep(Math.max(...series.concat(previous).map(d=>d[key]||0)));
    const cash = key==='monto'||key==='costo';
    const tick = n => {
      const prefix=cash ? '$' : '';
      if(n>=1e6) return prefix+ +(n/1e6).toFixed(2)+' M';
      if(n>=1000) return prefix+ +(n/1000).toFixed(1)+' mil';
      return prefix+fmt(n,Number.isInteger(n)?0:1);
    };
    const left=15+tick(4*step).length*7, dx=(w-left-20)/(series.length-1);
    const X=i=>left+i*dx, Y=v=>bottom-(bottom-t)*v/(step*4);
    const grid = Array.from({length:5},(_,i)=>{
      const y=Y(i*step);
      return `<text x="${left-12}" y="${y+4}" text-anchor="end">${tick(step*i)}</text>
        <path stroke="#dce4f0" stroke-dasharray="${i?'4 4':'0'}" d="M${left} ${y} H${w-18}"/>`;
    }).join('');
    function plot(data,main) {
      const chunks=[[]];
      data.forEach((d,i)=>{
        if(d[key]==null) chunks.push([]);
        else chunks.at(-1).push([X(i),Y(d[key])]);
      });
      return chunks.filter(c=>c.length).map(points=>{
        const path=curve(points);
        return (main?`<path d="${path} L${points.at(-1)[0]} ${bottom} H${points[0][0]} Z" fill="url(#area)"/>`:'')+
          `<path fill="none" stroke="${main?'#175fe5':'#859fc8'}" stroke-width="${main?3:2}" stroke-dasharray="${main?'0':'6 5'}" d="${path}"/>`+
          (main||points.length===1?points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="${data.length>12?2.5:4}" fill="#fff" stroke="${main?'#175fe5':'#859fc8'}" stroke-width="2"/>`).join(''):'');
      }).join('');
    }
    const labels=series.map((d,i)=>{
      const month=months[Number(d.mes.slice(-2))-1], year=d.mes.slice(0,4);
      const label=series.length>12 ? month+' '+year.slice(2) : month;
      const tip=month+' '+year+' · '+value(key,d[key],true)+(previous.length?
        '\n'+month+' '+previous[i].mes.slice(0,4)+' · '+value(key,previous[i][key],true):'');
      const show=i%Math.ceil(series.length/(w/(series.length>12?72:39)))===0;
      const start=Math.max(0,X(i)-dx/2), end=Math.min(w,X(i)+dx/2);
      return (show?`<text x="${X(i)}" y="${h-4}" text-anchor="middle">${label}</text>`:'')+
        `<g role="button" tabindex="0" data-month="${d.mes}" data-tip="${esc(tip)}" aria-label="${esc(tip)}. Consultar incidentes">
          <rect x="${start}" y="0" width="${end-start}" height="${bottom}" fill="transparent"/>
          <path d="M${X(i)} ${t} V${bottom}" stroke-dasharray="3 3" stroke="#3977d2" class="pointer"/>
        </g>`;
    }).join('');
    node.innerHTML=`<svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" aria-label="${names[key]} por mes">
      ${gradient('area','#1b73fa',.24)}${grid}${plot(previous,false)}${plot(series,true)}${labels}</svg>`;
  }

  function donut(group,stats) {
    if(!group.length || !stats.costo) return '<p>Sin costo en la selección.</p>';
    let pos=0;
    const parts=group.map((e,i)=>{
      const offset=pos;
      pos+=e.share;
      const gap=group.length>1?Math.min(e.share/4,.52):0;
      return `<circle class="part" cx="100" cy="100" r="83" pathLength="100" fill="none" stroke-width="30"
        stroke="${palette[i%palette.length]}" stroke-dasharray="${e.share-gap} ${100-e.share+gap}" stroke-dashoffset="-${offset}"
        data-cause="${esc(e.causa)}" data-tip="${esc(e.causa)} · ${money(e.costo,2)}" transform="rotate(-90 100 100)"/>`;
    }).join('');
    return `<div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true">${parts}</svg>
      <div><b>${short(stats.costo)}</b><small>Total MXN</small></div></div>
      <div class="causeList">${group.map((e,i)=>`<button data-cause="${esc(e.causa)}" data-tip="${money(e.costo,2)} · Ver incidentes">
        <i style="background:${palette[i%palette.length]}"></i><span>${esc(e.causa)}</span><b>${fmt(e.share,1)}%</b></button>`).join('')}</div>`;
  }

  function heat(series) {
    const max=Math.max(...series.map(x=>x.incidentes),1);
    const yearList=Riesgo.unique(series.map(d=>d.mes.slice(0,4)));
    return `<div class="table-scroll"><table class="heat"><thead><tr><th>Año</th>${months.map(m=>`<th>${m}</th>`).join('')}</tr></thead>
      <tbody>${yearList.map(year=>`<tr><th>${year}</th>${series.filter(d=>d.mes.startsWith(year)).map(d=>{
        const score=d.incidentes/max;
        return `<td><button class="heatCell" style="background:rgba(13,82,196,${.04+.96*score});color:${score>.58?'#fff':'#061e48'}"
          data-month="${d.mes}" aria-label="${d.mes}, ${d.incidentes} incidentes">${d.incidentes}</button></td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  return {names,value,spark,chart,donut,heat};
})();
