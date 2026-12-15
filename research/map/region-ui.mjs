import {polygon,contains,areaKm2,parseList,readRegion,geoJSON} from './region.mjs';

export function createRegion(map,apply,showMap) {
  const card=document.createElement('details');
  card.id='region';
  card.innerHTML=`<summary>Vùng nghiên cứu <span id="rg-count"></span></summary>
    <label class="rg-check"><input type="checkbox" id="rg-enabled" disabled>Lọc theo đa giác đã áp dụng</label>
    <input id="rg-name" aria-label="Tên vùng" placeholder="Tên vùng nghiên cứu" maxlength="80">
    <div class="rg-tools"><button id="rg-draw">Vẽ trên bản đồ</button><button id="rg-edit">Sửa đỉnh</button>
    <button id="rg-undo">Hoàn tác</button><button id="rg-zoom">Phóng tới vùng</button></div>
    <small>WGS84 · Kinh độ trước, vĩ độ sau. Nhấp đúp để khép vùng. Khi sửa, kéo đỉnh hoặc cạnh để thêm điểm, Alt + nhấp để xóa.</small>
    <div id="rg-table"><div class="rg-row"><b>#</b><b>Kinh độ</b><b>Vĩ độ</b></div><div id="rg-list"></div></div>
    <div class="rg-tools"><button id="rg-add">+ Thêm điểm</button><button id="rg-paste">Dán tọa độ</button></div>
    <div id="rg-bulk" hidden><textarea id="rg-text" aria-label="Danh sách tọa độ" placeholder="105,5&#10;115,5&#10;115,15&#10;105,15"></textarea>
    <button id="rg-read">Nhập danh sách</button></div>
    <div id="rg-info"></div><div id="rg-message" role="status"></div>
    <div class="rg-tools"><button id="rg-apply">Áp dụng</button><button id="rg-cancel">Hủy sửa</button><button id="rg-clear">Xóa vùng</button></div>
    <label class="rg-check"><input id="rg-faint" type="checkbox">Hiện mờ điểm ngoài vùng</label>
    <details><summary>Vùng đã lưu và GeoJSON</summary>
    <select id="rg-saved" aria-label="Vùng đã lưu"></select>
    <div class="rg-tools"><button id="rg-save">Lưu vùng</button><button id="rg-open">Mở</button>
    <button id="rg-rename">Đổi tên</button><button id="rg-copy">Nhân bản</button><button id="rg-delete">Xóa bản lưu</button>
    <button id="rg-import">Nhập GeoJSON</button><button id="rg-export">Xuất GeoJSON</button></div>
    <input hidden id="rg-file" type="file" accept=".geojson,.json"></details>`;
  document.getElementById('filters').after(card);
  const el=id=>card.querySelector('#rg-'+id);
  const msg=text=>el('message').textContent=text;
  const key='igp.regions.v1';
  let active=null,saved=[],points=[],history=[],tool=null,dirty=false;
  const enabled=el('enabled');
  try {
    const state=JSON.parse(localStorage.getItem(key)||'{}');
    saved=(state.saved||[]).map(readRegion);
    if (state.active) active=readRegion(state.active);
    enabled.checked=!!active && !!state.enabled;
  } catch { msg('Không đọc được vùng đã lưu.'); }
  const current=()=>enabled.checked?active:null;
  function persist() {
    try {localStorage.setItem(key,JSON.stringify({saved:saved.map(geoJSON),active:active&&geoJSON(active),enabled:enabled.checked}));}
    catch {msg('Không lưu được trên máy. Hãy xuất GeoJSON.');}
  }
  function choices(index=0) {
    el('saved').replaceChildren(...saved.map((r,i)=>new Option(r.name,i)));
    el('saved').selectedIndex=index;
    for(const id of ['open','copy','delete','rename']) el(id).disabled=!saved.length;
  }
  const source=new ol.source.Vector({wrapX:false}),outside=new ol.source.Vector();
  const outline=new ol.layer.Vector({source,zIndex:8,style:new ol.style.Style({
    stroke:new ol.style.Stroke({color:'#126399',width:2.5}),
    fill:new ol.style.Fill({color:'rgba(22,133,173,.09)'})})});
  const markers=new ol.source.Vector();
  const markerLayer=new ol.layer.Vector({source:markers,zIndex:9});
  const faint=new ol.layer.Vector({source:outside,zIndex:0,style:new ol.style.Style({
    image:new ol.style.Circle({radius:4,fill:new ol.style.Fill({color:'#44556850'})})})});
  for(const layer of [faint,outline,markerLayer]) map.addLayer(layer);
  const project=p=>ol.proj.fromLonLat(p);
  const unproject=p=>ol.proj.toLonLat(p);
  function stop(){
    if(tool) map.removeInteraction(tool);
    tool=null;
    card.classList.remove('drawing');
  }
  function paint() {
    source.clear();markers.clear();
    if(!dirty&&!current()) return;
    const coords=points.filter(p=>p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=85.05112878).map(project);
    if(coords.length>=3) source.addFeature(new ol.Feature(new ol.geom.Polygon([[...coords,coords[0]]])));
    coords.forEach((xy,i)=>{
      const f=new ol.Feature(new ol.geom.Point(xy));
      f.setStyle(new ol.style.Style({text:new ol.style.Text({text:String(i+1),font:'bold 12px sans-serif',
        offsetY:-15,fill:new ol.style.Fill({color:'#103e67'}),stroke:new ol.style.Stroke({color:'#fff',width:3})}),
        image:new ol.style.Circle({radius:5,fill:new ol.style.Fill({color:'#fff'}),stroke:new ol.style.Stroke({color:'#126399',width:2})})}));
      markers.addFeature(f);
    });
  }
  function zoom(){
    if(!markers.getFeatures().length)return;
    showMap();
    map.getView().fit(markers.getExtent(),{padding:[45,45,45,45],maxZoom:15});
  }
  function remember(){history.push(points);if(history.length>50)history.shift();}
  function setDraft(next){
    stop();remember();points=next;dirty=true;render();
  }
  function info(){
    enabled.disabled=!active||dirty;
    el('count').textContent=dirty?'Bản nháp':current()?'Đang lọc':'';
    el('info').textContent=active && !dirty?
      active.name+' · '+points.length+' đỉnh · '+areaKm2(points).toLocaleString('vi-VN',{maximumFractionDigits:2})+' km²':
      points.length+' đỉnh';
    el('undo').disabled=!history.length && !(tool instanceof ol.interaction.Draw);
    el('edit').disabled=points.length<3;
    el('cancel').disabled=!dirty&&!tool;
    el('zoom').disabled=!points.length;
    msg(dirty?'Bấm Áp dụng để cập nhật kết quả lọc.':'');
    document.getElementById('geo-preview').disabled=dirty||!canPreview||!!document.getElementById('error').textContent;
  }
  let canPreview=false;
  function render(){
    const list=el('list');list.replaceChildren();
    points.forEach((p,i)=>{
      const row=document.createElement('div');row.className='rg-row';
      row.innerHTML='<span></span><input type="number" step="any"><input type="number" step="any"><button>↑</button><button>↓</button><button>×</button>';
      row.firstChild.textContent=i+1;
      row.querySelectorAll('input').forEach((input,j)=>{
        input.setAttribute('aria-label',(j?'Vĩ độ ':'Kinh độ ')+(i+1));
        input.value=Number.isFinite(p[j])?Number(p[j].toFixed(6)):'';
        let changed=false;
        input.onfocus=()=>{changed=false;};
        input.oninput=()=>{
          if(!changed){remember();changed=true;}
          stop();dirty=true;points=points.map((v,k)=>k===i?v.map((a,b)=>b===j?input.valueAsNumber:a):v);
          paint();info();
        };
      });
      row.querySelectorAll('button').forEach((btn,j)=>{
        btn.title=['Lên','Xuống','Xóa'][j]+' điểm '+(i+1);
        const dest=i+(j===0?-1:1);
        btn.disabled=j<2 && !points[dest];
        btn.onclick=()=>{
          const next=points.slice();
          if(j===2)next.splice(i,1);else [next[i],next[dest]]=[next[dest],next[i]];
          setDraft(next);
        };
      });
      list.append(row);
    });
    paint();info();
  }
  function restore(){
    stop();dirty=false;history=[];points=active?.points||[];
    el('name').value=active?.name||'';
    render();
  }
  function commit(){
    if(tool instanceof ol.interaction.Draw)throw Error('Nhấp đúp trên bản đồ để kết thúc vẽ.');
    active={name:el('name').value.trim()||'Vùng nghiên cứu',points:polygon(points)};
    enabled.checked=true;restore();persist();apply();zoom();
  }
  function click(id,fn){
    el(id).onclick=()=>{try{fn();}catch(e){msg(e.message);}};
  }
  el('name').oninput=()=>{dirty=true;info();};
  enabled.onchange=()=>{stop();paint();persist();apply();if(enabled.checked)zoom();};
  el('faint').onchange=apply;
  click('apply',commit);
  click('cancel',restore);
  click('zoom',zoom);
  click('clear',()=>{active=null;enabled.checked=false;restore();persist();apply();});
  click('add',()=>{
    if(points.length>=1000)throw Error('Vùng hỗ trợ tối đa 1.000 đỉnh.');
    setDraft([...points,[NaN,NaN]]);el('list').lastChild.querySelector('input').focus();
  });
  click('paste',()=>{el('bulk').hidden=!el('bulk').hidden;el('text').focus();});
  click('read',()=>{setDraft(parseList(el('text').value));el('bulk').hidden=true;zoom();});
  click('undo',()=>{
    if(tool instanceof ol.interaction.Draw){tool.removeLastPoint();return;}
    if(history.length){stop();points=history.pop();dirty=true;render();}
  });
  click('draw',()=>{
    showMap();setDraft([]);
    const draw=new ol.interaction.Draw({type:'Polygon',stopClick:true,wrapX:false,maxPoints:1000});
    tool=draw;map.addInteraction(draw);card.classList.add('drawing');info();
    msg('Nhấp các đỉnh, nhấp đúp hoặc nhấp điểm đầu để kết thúc.');
    draw.on('drawstart',e=>{
      // The sketch ends with a moving pointer and a closed-ring duplicate.
      const sketch=e.feature.getGeometry();
      const update=()=>{
        if(tool!==draw)return;
        const ring=sketch.getCoordinates()[0].slice(0,-2);
        if(points.length===ring.length)return;
        points=ring.map(unproject);render();
        msg('Nhấp đúp hoặc nhấp điểm đầu để kết thúc.');
      };
      sketch.on('change',update);update();
    });
    draw.on('drawend',e=>{
      points=e.feature.getGeometry().getCoordinates()[0].slice(0,-1).map(unproject);
      stop();render();
    });
  });
  click('edit',()=>{
    polygon(points);stop();showMap();dirty=true;paint();zoom();
    tool=new ol.interaction.Modify({source});
    tool.on('modifyend',()=>{
      const ring=source.getFeatures()[0].getGeometry().getCoordinates()[0];
      remember();points=ring.slice(0,-1).map(unproject);render();
    });
    map.addInteraction(tool);info();msg('Kéo đỉnh hoặc cạnh, sau đó bấm Áp dụng.');
  });
  click('save',()=>{
    commit();
    const index=saved.findIndex(r=>r.name===active.name);
    if(index>=0&&!confirm('Ghi đè vùng cùng tên?'))return;
    const i=index<0?saved.length:index;saved[i]=active;choices(i);persist();
  });
  click('open',()=>{
    const r=saved[el('saved').selectedIndex];
    stop();points=r.points;el('name').value=r.name;commit();
  });
  for(const id of ['copy','rename','delete'])click(id,()=>{
    const i=el('saved').selectedIndex,r=saved[i];
    if(id==='delete'){
      if(!confirm('Xóa bản lưu '+r.name+'?'))return;
      saved.splice(i,1);choices();
    }else{
      const name=prompt('Tên vùng',r.name+(id==='copy'?' (bản sao)':''))?.trim().slice(0,80);
      if(!name)return;
      if(saved.some(s=>s.name===name))throw Error('Tên đã tồn tại.');
      const dest=id==='copy'?saved.length:i;
      saved[dest]={...r,name};choices(dest);
      if(id==='rename' && active?.name===r.name){
        active={...active,name};
        if(!dirty)restore();
      }
    }
    persist();
  });
  click('export',()=>{
    const feature=geoJSON({name:el('name').value||'Vùng nghiên cứu',points:polygon(points)});
    const a=document.createElement('a');a.download='region.geojson';
    a.href=URL.createObjectURL(new Blob([JSON.stringify(feature)],{type:'application/geo+json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  click('import',()=>el('file').click());
  el('file').onchange=async()=>{
    try{
      const file=el('file').files[0];if(!file)return;
      if(file.size>1000000)throw Error('Tệp quá lớn.');
      const r=readRegion(JSON.parse(await file.text()));
      el('name').value=r.name;setDraft(r.points);zoom();
    }catch(e){msg(e.message);}finally{el('file').value='';}
  };
  choices();restore();card.open=!!current();
  return {
    current,zoom,
    reset(){enabled.checked=false;el('faint').checked=false;restore();persist();},
    editing:()=>!!tool,
    filter(rows,features){
      const region=current();
      outside.clear();
      const result=region?rows.filter(r=>contains(region.points,r)):rows;
      if(region && el('faint').checked){
        const inside=new Set(result);
        outside.addFeatures(rows.filter(r=>!inside.has(r)).map(r=>features.get(r.event_id)).filter(Boolean));
      }
      canPreview=result.length>0;
      return result;
    },
    pending:()=>dirty
  };
}
