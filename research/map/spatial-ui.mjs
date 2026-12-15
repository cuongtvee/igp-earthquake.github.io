import {action} from './inspector.mjs';
import {grid,dbscan,regional,magnitudeDepth} from './spatial.mjs';
import {validPoint} from './model.mjs';
const $=id=>document.getElementById(id), ns='http://www.w3.org/2000/svg';
function el(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
function svg(tag,attrs){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
export function renderSpatial(rows,select,selectEvent,zoom,groups=[]){
 const mapped=rows.filter(validPoint);
 $('spatial-summary').textContent=rows.length+' sự kiện · '+mapped.length+' có tọa độ · '+(rows.length-mapped.length)+' thiếu tọa độ';
 const table=$('regional');table.replaceChildren();
 const head=el('tr','');
 for(const t of ['Địa danh / nhóm','Số trận','Có tọa độ','M TB','Độ sâu TB (km)','M lớn nhất','Sâu nhất (km)'])head.append(el('th',t));
 table.append(head);
 for(const g of [...groups,...regional(rows)]){
   const tr=table.insertRow(), located=g.rows.filter(validPoint);
   const name=action(g.name,()=>{if(located.length)zoom(located);select(g.rows,g.name);});
   tr.insertCell().append(name);
   tr.insertCell().append(action(g.rows.length,()=>select(g.rows,g.name)));
   tr.insertCell().append(located.length?action(located.length,()=>select(located,g.name)):0);
   for(const k of ['magnitude','depth_km']){
     const subset=g.rows.filter(r=>Number.isFinite(r[k]));
     const avg=subset.reduce((n,r)=>n+r[k],0)/subset.length;
     tr.insertCell().append(subset.length?action(avg.toFixed(2),()=>select(subset,g.name)):'—');
   }
   for(const k of ['magnitude','depth_km']){
     const values=g.rows.filter(r=>Number.isFinite(r[k]));
     const max=Math.max(...values.map(r=>r[k]));
     const ties=values.filter(r=>r[k]===max);
     tr.insertCell().append(ties.length?action(max,()=>ties.length===1?selectEvent(ties[0]):select(ties,g.name+' · '+max)):'—');
   }
 }
 const a=magnitudeDepth(rows),plot=$('magnitude-depth');plot.replaceChildren();const s=svg('svg',{viewBox:'0 0 520 250',role:'img','aria-label':'Độ lớn và độ sâu'});const min=Math.min(0,...a.map(r=>r.magnitude)),max=Math.max(1,...a.map(r=>r.magnitude)),d=Math.max(1,...a.map(r=>r.depth_km));for(let i=0;i<=5;i++){const y=20+i*40,x=45+i*90;s.append(svg('line',{x1:45,x2:495,y1:y,y2:y,stroke:'#dce4e9'}));const t=svg('text',{x:40,y:y+4,'text-anchor':'end','font-size':10});t.textContent=(d*i/5).toFixed(1);s.append(t);const u=svg('text',{x,y:237,'text-anchor':'middle','font-size':10});u.textContent=(min+(max-min)*i/5).toFixed(1);s.append(u);}for(const r of a){const c=svg('circle',{cx:45+(r.magnitude-min)/(max-min)*450,cy:20+r.depth_km/d*200,r:3,fill:'#287e91',opacity:.65,tabindex:0,role:'button','aria-label':`${r.event_id}: M ${r.magnitude}, ${r.depth_km} km`});const t=svg('title',{});t.textContent=`${r.event_id} · M ${r.magnitude} · ${r.depth_km} km`;c.append(t);c.onclick=()=>selectEvent(r);c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectEvent(r);}};s.append(c);}plot.append(s,el('p',`${a.length} sự kiện có cả M và độ sâu; trục ngang M, trục đứng km (hướng xuống).`));}
export function spatialLayers(ol,map,rows,mode,step,eps,minPts,select){const mapped=rows.filter(validPoint);const src=new ol.source.Vector();let layer;const groupsForTable=[];const feature=(r)=>new ol.Feature({geometry:new ol.geom.Point(ol.proj.fromLonLat([r.longitude,r.latitude])),members:[r]});if(mode==='heat'){src.addFeatures(mapped.map(feature));const radius=Math.min(80,Math.max(2,Number($('heat-radius').value))),blur=Math.min(80,Math.max(1,Number($('heat-blur').value)));
 const byM=$('heat-weight').value==='m',max=Math.max(1,...mapped.map(r=>r.magnitude||0));
 layer=new ol.layer.Heatmap({source:src,blur,radius,weight:f=>byM?Math.max(0,f.get('members')[0].magnitude||0)/max:1});
 $('spatial-result').textContent='Nhấp để xem các trận trong '+(radius+blur)+' px. Cường độ tương đối.';}else if(mode==='grid'){const cells=grid(mapped,step),max=Math.max(0,...cells.map(c=>c.density));for(const c of cells){groupsForTable.push({name:'Ô '+c.key+' · '+c.density.toPrecision(3)+' trận/km²',rows:c.rows});const ring=[[c.west,c.south],[c.east,c.south],[c.east,c.north],[c.west,c.north],[c.west,c.south]].map(p=>ol.proj.fromLonLat([p[0],Math.max(-85.05112878,Math.min(85.05112878,p[1]))]));src.addFeature(new ol.Feature({geometry:new ol.geom.Polygon([ring]),members:c.rows,density:c.density,count:c.count}));}layer=new ol.layer.Vector({source:src,style:f=>new ol.style.Style({fill:new ol.style.Fill({color:`rgba(180,55,20,${.15+.65*f.get('density')/(max||1)})`}),stroke:new ol.style.Stroke({color:'#a44b25',width:1}),text:new ol.style.Text({text:String(f.get('count')),fill:new ol.style.Fill({color:'#222'})})})});$('spatial-result').textContent=`${cells.length} ô có sự kiện · ${step}° · mật độ tối đa ${max.toFixed(4)} trận/km² (toàn khoảng lọc).`;}else if(mode==='dbscan'){const {groups,noise}=dbscan(mapped,eps,minPts);groups.forEach((rows,i)=>groupsForTable.push({name:'Cụm C'+(i+1),rows}));if(noise.length)groupsForTable.push({name:'Nhiễu',rows:noise});const colors=['#006d77','#d1495b','#7057a3','#c17d00','#2878b5','#3b803b'];groups.forEach((g,i)=>g.forEach(r=>{const f=feature(r);f.set('members',g);f.set('color',colors[i%colors.length]);src.addFeature(f);}));noise.forEach(r=>{const f=feature(r);f.set('color','#777');src.addFeature(f);});layer=new ol.layer.Vector({source:src,style:f=>new ol.style.Style({image:new ol.style.Circle({radius:6,fill:new ol.style.Fill({color:f.get('color')}),stroke:new ol.style.Stroke({color:'#fff',width:1})})})});$('spatial-result').textContent=`${groups.length} cụm DBSCAN · ${noise.length} điểm noise · ε ${eps} km · minPts ${minPts} (gồm chính điểm).`;}if(layer){layer.set('groups',groupsForTable);layer.setZIndex(5);map.addLayer(layer);}return layer;}
