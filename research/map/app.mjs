import {inspector} from './inspector.mjs';
import {createRegion} from './region-ui.mjs';
import {createSeismic} from './seismic-ui.mjs';
import {createSpaceTime} from './spacetime-ui.mjs';
import {renderSpatial,spatialLayers} from './spatial-ui.mjs';
import {renderTemporal} from './temporal-ui.mjs';
import {missingOptions,validPoint,filterRows,validateFilters,magnitudeStyle,safeUrl} from './model.mjs';
import {preview,showUpdated} from './catalog-table.mjs';
const $=id=>document.getElementById(id);let rows=[],filtered=[],page=0,selected=null,map,source,clusters,layer,highlight,features=new Map();const size=30;
const missingLabel=document.createElement('label');
missingLabel.className='wide';
missingLabel.textContent='Trường trống (null)';
const missingSelect=document.createElement('select');
missingSelect.name='missing';
for(const [key,label] of Object.entries(missingOptions)) missingSelect.add(new Option(label,key));
missingLabel.append(missingSelect);
$('filters').querySelector('[type=reset]').before(missingLabel);
let region, lastUpdate;
function showRegionMap(){
  if(seismicActive)setSeismic(false);
  if(st.active)setST(false);
  if(spatialActive)setSpatial(false);
  setTemporal(false);
  close();
}
const filters=()=>Object.fromEntries(new FormData($('filters')));
function openReports(list,group='',search=''){
  const active=region?.current();
  const context={filters:filters(),updated:lastUpdate,group,search,inspect:r=>inspect.event(r,list)};
  preview(list,undefined,active && {...active,...context},context);
}
$('geo-preview').onclick=()=>openReports(filtered);
const inspect=inspector({zoom,exportGroup:openReports});
function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n;}
function zoom(list){
  if(!map)return;
  showRegionMap();
  const found=list.map(r=>features.get(r.event_id)).filter(Boolean);
  if(!found.length)return;
  highlight.clear();
  highlight.addFeatures(found.map(f=>f.clone()));
  map.getView().fit(highlight.getExtent(),{padding:[45,45,45,45],maxZoom:10,duration:250});
  $('map').scrollIntoView({block:'nearest'});
}
function detail(r){inspect.event(r,filtered);}
function close(){inspect.close();selected=null;highlight?.clear();renderList();}
function requestedEvent(){
  const id=new URLSearchParams(location.search).get('event');
  if(!id)return;
  const r=rowsById.get(id)||rows.find(x=>String(x.item_id)===id);
  if(!r){$('error').textContent='Không tìm thấy sự kiện '+id;return;}
  if(validPoint(r))zoom([r]);
  detail(r);
}
function renderList(){const e=$('events');e.replaceChildren();for(const r of filtered.slice(page*size,(page+1)*size)){const b=node('button','');b.className='event'+(r.event_id===selected?' active':'');b.append(node('strong',`M ${r.magnitude??'?'} · ${r.location_text??'Chưa rõ'}`),node('span',`${r.event_time_hanoi??'Chưa rõ giờ'} · ${r.depth_km??'?'} km${validPoint(r)?'':' · Thiếu tọa độ'}`));b.onclick=()=>detail(r,true);e.append(b);}const pages=Math.max(1,Math.ceil(filtered.length/size));$('page').textContent=`${page+1}/${pages}`;$('prev').disabled=page===0;$('next').disabled=page+1>=pages;}
function updateTemporal(){renderTemporal(filtered,filters(),id=>detail(rowsById.get(id)),inspect.group);}
function setTemporal(show){if(show&&seismicActive)setSeismic(false);if(show&&st.active)setST(false);if(show&&spatialActive)setSpatial(false);$('temporal').hidden=!show;$('map').hidden=show;$('toggle-temporal').setAttribute('aria-expanded',String(show));$('toggle-temporal').textContent=show?'Bản đồ':'Phân tích thời gian';if(show){close();updateTemporal();}else map?.updateSize();}
function apply(){const f=Object.fromEntries(new FormData($('filters'))),err=validateFilters(f);$('error').textContent=err;$('geo-preview').disabled=true;if(err)return;const candidates=filterRows(rows,f);filtered=region?region.filter(candidates,features):candidates;$('geo-preview').disabled=!filtered.length||!!region?.pending();page=0;close();const mapped=filtered.map(r=>features.get(r.event_id)).filter(Boolean);if(source){source.clear();source.addFeatures(mapped);} $('status').textContent=`${filtered.length}/${rows.length} sự kiện · ${filtered.filter(validPoint).length} có tọa độ · ${filtered.filter(r=>!validPoint(r)).length} thiếu điểm hợp lệ`;renderList();updateTemporal();if(spatialActive)refreshSpatial();if(st.active)st.refresh();if(seismicActive)seismic.refresh();}
function fit(){if(!map||!source.getFeatures().length)return;map.getView().fit(source.getExtent(),{padding:[40,40,40,40],maxZoom:10,duration:250});}
function setup(){if(!globalThis.ol)throw Error('Không tải được OpenLayers');source=new ol.source.Vector();clusters=new ol.source.Cluster({distance:36,source});highlight=new ol.source.Vector();const styleCache=new Map();function style(f){const group=f.get('features')||[f];const count=group.length;const spec=count>1?{color:'#285975',radius:Math.min(26,12+Math.log2(count)*2)}:magnitudeStyle(group[0].get('magnitude'));const key=`${count}:${spec.color}:${spec.radius}`;if(!styleCache.has(key))styleCache.set(key,new ol.style.Style({image:new ol.style.Circle({radius:spec.radius,fill:new ol.style.Fill({color:spec.color}),stroke:new ol.style.Stroke({color:'#fff',width:1.5})}),text:count>1?new ol.style.Text({text:String(count),fill:new ol.style.Fill({color:'#fff'})}):undefined}));return styleCache.get(key);}
layer=new ol.layer.Vector({source:clusters,style});map=new ol.Map({target:'map',layers:[new ol.layer.Tile({source:new ol.source.OSM()}),layer,new ol.layer.Vector({source:highlight,zIndex:10,style:new ol.style.Style({image:new ol.style.Circle({radius:22,stroke:new ol.style.Stroke({color:'#173447',width:3})})})})],view:new ol.View({center:ol.proj.fromLonLat([106,16]),zoom:5})});map.on('singleclick',evt=>{if(region?.editing())return;if(st.active&&stLayer){const hit=map.forEachFeatureAtPixel(evt.pixel,f=>f,{layerFilter:l=>l===stLayer});if(hit?.get('members')){showMembers(hit.get('members'));return;}}if(spatialActive&&spatialLayer){
if($('spatial-mode').value==='heat'){
  const radius=spatialLayer.getRadius()+spatialLayer.getBlur();
  const near=filtered.filter(r=>{
    if(!validPoint(r))return false;
    const [x,y]=map.getPixelFromCoordinate(ol.proj.fromLonLat([r.longitude,r.latitude]));
    return Math.hypot(x-evt.pixel[0],y-evt.pixel[1])<=radius;
  });
  if(near.length)inspect.group(near,'Vùng nhiệt · bán kính '+radius+' px');
  return;
}
const sp=map.forEachFeatureAtPixel(evt.pixel,f=>f,{layerFilter:l=>l===spatialLayer});if(sp?.get('members')){showMembers(sp.get('members'));return;}}const hit=map.forEachFeatureAtPixel(evt.pixel,f=>f,{layerFilter:l=>l===layer});if(!hit){close();return;}const group=hit.get('features')||[hit];if(group.length===1){const r=rowsById.get(String(group[0].getId()));if(r)detail(r);return;}inspect.group(group.map(g=>rowsById.get(String(g.getId()))).filter(Boolean),'Cụm trên bản đồ');});$('cluster').onchange=e=>layer.setSource(e.target.checked?clusters:source);}
let rowsById=new Map();async function start(){try{const [a,b]=await Promise.all(['../data/events.json','../data/events.geojson'].map(async u=>{const r=await fetch(u,{cache:"no-cache"});if(!r.ok)throw Error(`${u}: HTTP ${r.status}`);return r.json();}));if(!Array.isArray(a)||b.type!=='FeatureCollection')throw Error('Dataset không đúng schema GEO-02');rows=a.slice().sort((x,y)=>(y.event_time_utc||'').localeCompare(x.event_time_utc||''));rowsById=new Map(rows.map(r=>[r.event_id,r]));if(!globalThis.ol){$('map').textContent='Không tải được OpenLayers. Phân tích thời gian và thống kê địa chấn vẫn khả dụng.';for(const id of ['toggle-spatial','toggle-st','cluster','fit'])$(id).disabled=true;apply();return;}setup();for(const f of new ol.format.GeoJSON().readFeatures(b,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'})){const id=String(f.getId()??f.get('event_id'));if(rowsById.has(id)&&validPoint(rowsById.get(id)))features.set(id,f);}region=createRegion(map,apply,showRegionMap);apply();if(region.current())region.zoom();else fit();}catch(e){$('status').textContent='Không thể khởi tạo bản đồ';$('error').textContent=e.message;}}
let spatialActive=false,spatialLayer=null;
function showMembers(members,title){if(members.length===1)detail(members[0]);else inspect.group(members,title);}
function refreshSpatial(){if(!map)return;const eps=Number($('eps').value),minPts=Number($('minpts').value);if(!Number.isFinite(eps)||eps<=0||eps>500||!Number.isInteger(minPts)||minPts<2||minPts>100){$('spatial-result').textContent='Tham số DBSCAN không hợp lệ';return;}if(spatialLayer)map.removeLayer(spatialLayer);spatialLayer=spatialLayers(ol,map,filtered,$('spatial-mode').value,Number($('grid-step').value),eps,minPts,showMembers);layer.setVisible(false);renderSpatial(filtered,inspect.group,detail,zoom,spatialLayer.get('groups'));}
function setSpatial(show){if(show&&seismicActive)setSeismic(false);if(show&&st.active)setST(false);if(show&&!map)return;spatialActive=show;$('toggle-spatial').setAttribute('aria-expanded',String(show));$('spatial-controls').hidden=!show;$('spatial').hidden=true;if(show){setTemporal(false);refreshSpatial();}else{if(spatialLayer)map.removeLayer(spatialLayer);spatialLayer=null;layer?.setVisible(true);$('map').hidden=false;map?.updateSize();}}
$('toggle-spatial').onclick=()=>setSpatial(!spatialActive);$('spatial-run').onclick=refreshSpatial;$('spatial-stats').onclick=()=>{const show=$('spatial').hidden;close();$('spatial').hidden=!show;$('map').hidden=show;if(!show)map?.updateSize();};
$('toggle-temporal').onclick=()=>setTemporal($('temporal').hidden);$('grain').onchange=updateTemporal;$('filters').addEventListener('input',apply);$('filters').addEventListener('reset',()=>{region?.reset();setTimeout(apply,0);}); // Run after the browser's native reset default action.
$('filters').addEventListener('submit',e=>e.preventDefault());$('fit').onclick=fit;$('prev').onclick=()=>{if(page>0){page--;renderList();}};$('next').onclick=()=>{if((page+1)*size<filtered.length){page++;renderList();}};
let stLayer=null;function clearSTLayer(){if(stLayer&&map)map.removeLayer(stLayer);stLayer=null;layer?.setVisible(true);}
function setSourceRows(rs){if(!source)return;close();source.clear();source.addFeatures(rs.map(r=>features.get(r.event_id)).filter(Boolean));}
const st=createSpaceTime({getRows:()=>filtered,getFilters:()=>Object.fromEntries(new FormData($('filters'))),onFrame:rs=>{clearSTLayer();setSourceRows(rs);},onRestore:()=>{clearSTLayer();setSourceRows(filtered);},onClusters:result=>{clearSTLayer();layer.setVisible(false);const fs=[];[...result.groups,result.noise].forEach((g,i)=>{for(const r of g){const f=features.get(r.event_id)?.clone();if(!f)continue;f.set('members',[r]);f.set('color',i===result.groups.length?'#888':`hsl(${i*137.508%360} 65% 42%)`);fs.push(f);}});stLayer=new ol.layer.Vector({source:new ol.source.Vector({features:fs}),style:f=>new ol.style.Style({image:new ol.style.Circle({radius:6,fill:new ol.style.Fill({color:f.get('color')}),stroke:new ol.style.Stroke({color:'#fff',width:1})})})});map.addLayer(stLayer);},onMigration:centers=>{clearSTLayer();layer.setVisible(false);const fs=centers.filter(validPoint).map(c=>new ol.Feature({geometry:new ol.geom.Point(ol.proj.fromLonLat([c.longitude,c.latitude])),members:filtered.filter(r=>validPoint(r)&&r.event_time_hanoi?.startsWith(c.key)),label:c.key}));stLayer=new ol.layer.Vector({source:new ol.source.Vector({features:fs}),style:f=>new ol.style.Style({image:new ol.style.Circle({radius:7,fill:new ol.style.Fill({color:'#285975'})}),text:new ol.style.Text({text:f.get('label'),offsetY:-15,fill:new ol.style.Fill({color:'#173447'}),stroke:new ol.style.Stroke({color:'#fff',width:3})})})});map.addLayer(stLayer);},onSelect:inspect.group});
function setST(show){if(show&&seismicActive)setSeismic(false);if(show&&!map)return;if(show){if(spatialActive)setSpatial(false);setTemporal(false);$('st-controls').hidden=false;st.enable();}else{st.disable();$('st-controls').hidden=true;}$('toggle-st').setAttribute('aria-expanded',String(show));map?.updateSize();} $('toggle-st').onclick=()=>setST(!st.active);let seismicActive=false;const seismic=createSeismic(()=>filtered,filters,inspect.group);function setSeismic(show){if(show){if(st.active)setST(false);if(spatialActive)setSpatial(false);setTemporal(false);close();}seismicActive=show;$('seismic').hidden=!show;$('map').hidden=show;$('toggle-seismic').setAttribute('aria-expanded',String(show));if(show)seismic.refresh();else map?.updateSize();}$('toggle-seismic').onclick=()=>setSeismic(!seismicActive);start().then(requestedEvent);

async function loadCatalogMetadata(){const target=$('catalog-meta');try{const r=await fetch('../data/catalog-metadata.json',{cache:'no-cache'});if(!r.ok)throw Error('metadata unavailable');const m=await r.json();lastUpdate=m.last_data_update_utc;showUpdated($('geo-updated'),m.last_data_update_utc);const fmt=v=>v?new Date(v).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Chưa ghi nhận';const result=m.update_status==='updated'?`Đã bổ sung ${m.new_articles} bản tin`:m.update_status==='no_change'?'Không có bản tin mới':'Chưa ghi nhận lần kiểm tra thành công';target.textContent=`Kiểm tra gần nhất: ${fmt(m.last_checked_utc)} · Trạng thái lần kiểm tra đã công bố: ${result} · Bản tin mới nhất (thời điểm động đất): ${fmt(m.latest_event_utc)} · Build: ${fmt(m.built_at_utc)} (UTC+7)`;}catch{showUpdated($('geo-updated'),null);target.textContent='Chưa có metadata cập nhật của bộ dữ liệu.';}}
loadCatalogMetadata();
