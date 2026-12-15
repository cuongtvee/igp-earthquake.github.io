import {names,defaults,mapKeys,grains,reportData,contextLines} from './report-data.mjs';
import {mapView,renderChart} from './report-charts.mjs';
import {validPoint} from './model.mjs';

const groups=['Dữ liệu','Không gian','Thời gian','Địa chấn'];
const split=[0,3,9,13,17];
const keys=Object.keys(names);
const value=id=>document.getElementById(id)?.value;
const options=(items,selected)=>Object.entries(items).map(([k,v])=>'<option value="'+k+'" '+(k==selected?'selected':'')+'>'+v+'</option>').join('');
const numeric=(key,title,val,min,max,step='any')=>'<label>'+title+'<input name="'+key+'" type="number" value="'+val+'" min="'+min+'" max="'+max+'" step="'+step+'" '+(key==='mc'?'placeholder="MAXC"':'required')+'></label>';

function head(row){
  row.height=26;
  row.eachCell(c=>{
    c.font={bold:true,color:{argb:'FFFFFFFF'}};
    c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF164658'}};
    c.alignment={vertical:'middle',horizontal:'center'};
  });
}
function line(sheet,number,content,end='H'){
  sheet.mergeCells('A'+number+':'+end+number);
  const cell=sheet.getCell('A'+number);
  cell.value=content;
  cell.alignment={wrapText:true,vertical:'middle',horizontal:'left'};
  cell.font={name:'Arial',size:number===1?16:11,bold:number===1,color:{argb:'FF164658'}};
  sheet.getRow(number).height=number===1?32:26;
}
function summary(book,records,region,context,settings,selected){
  const sheet=book.addWorksheet('Summary',{views:[{state:'frozen',ySplit:1}]});
  sheet.columns=[{width:29},{width:83}];
  head(sheet.addRow(['IGP · Báo cáo','Danh mục động đất · '+records.length.toLocaleString('vi-VN')+' sự kiện']));
  const ms=records.map(r=>r.magnitude).filter(Number.isFinite);
  const ds=records.map(r=>r.depth_km).filter(Number.isFinite);
  const times=records.map(r=>r.event_time_hanoi).filter(Boolean).sort();
  const list=[
    ['Nguồn','IGP · WGS84 · Giờ Hà Nội (UTC+7)'],['Xuất lúc (UTC)',new Date().toISOString()],
    ...contextLines(context,region),['Có tọa độ',records.filter(validPoint).length],
    ['Có thời gian',times.length],['Thời gian đầu',times[0]],['Thời gian cuối',times.at(-1)],
    ['M lớn nhất',ms.length?Math.max(...ms):null],['Độ sâu lớn nhất (km)',ds.length?Math.max(...ds):null],
    ['Kỳ',grains[settings.grain]],['Ô lưới (°)',settings.step],['DBSCAN','ε = '+settings.eps+' km · MinPts = '+settings.minPts],
    ['Địa chấn','ΔM = '+settings.width+' · Mc = '+(settings.mc??'MAXC')+' · N tối thiểu = '+settings.minN],
    ['Biểu đồ','Ảnh PNG kèm số liệu. Ô trống là giá trị chưa có.']
  ];
  for(const data of list){
    const row=sheet.addRow(data);
    row.height=22;row.getCell(2).alignment={shrinkToFit:true};
  }
  head(sheet.addRow(['Trang tính','Nội dung đã chọn']));
  for(const k of selected)sheet.addRow([k==='Catalog'||k==='Region'?names[k]:k,names[k]]);
}
async function analysisSheet(book,d,view,p,scope){
  const sheet=book.addWorksheet(d.key,{pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}});
  sheet.columns=Array.from({length:Math.max(8,d.headers.length)},(_,i)=>({width:Math.max(16,Math.min(32,(d.headers[i]||'').length+4),d.headers[i]?.includes('ID')?24:0,d.headers[i]?.includes('Giờ')?34:0)}));
  line(sheet,1,d.title);
  line(sheet,2,scope);
  line(sheet,3,'Dùng '+d.used+' / '+d.total+' sự kiện · Loại '+(d.total-d.used)+' do thiếu trường cần thiết hoặc không đạt điều kiện.');
  line(sheet,4,d.params);
  const canvas=await renderChart(d,view,p);
  const id=book.addImage({base64:canvas.toDataURL('image/png'),extension:'png'});
  canvas.width=0;
  sheet.addImage(id,{tl:{col:0,row:4},ext:{width:720,height:540}});
  for(let i=5;i<33;i++)sheet.getRow(i).height=15;
  const row=sheet.getRow(33);row.values=d.headers;head(row);
  sheet.addRows(d.data);
  sheet.autoFilter={from:{row:33,column:1},to:{row:33,column:d.headers.length}};
}
export function reportPicker(dialog,records,region,context){
  const panel=document.createElement('details');
  panel.className='report-picker';
  panel.innerHTML='<summary></summary><div class="report-controls">'+
    '<label><input type="checkbox" id="report-all"> Chọn tất cả</label>'+
    '<button type="button" id="report-reset">Chỉ dữ liệu</button></div>'+
    '<div class="report-grid">'+groups.map((group,i)=>'<fieldset><legend>'+group+'</legend>'+
      keys.slice(split[i],split[i+1]).map(k=>'<label><input type="checkbox" value="'+k+'" '+(k==='Catalog'||k==='Region'&&region?'checked':'')+(k==='Region'&&!region?' disabled':'')+'>'+names[k]+(k==='Region'&&!region?' (chưa chọn)':'')+'</label>').join('')+'</fieldset>').join('')+'</div>'+
    '<details class="report-params"><summary>Tham số phân tích và nền bản đồ</summary><div>'+
    '<label>Kỳ<select name="grain">'+options(grains,value('grain'))+'</select></label>'+
    '<label>Nền<select name="base">'+options({osm:'OpenStreetMap',white:'Trắng'},'osm')+'</select></label>'+
    '<label>Ô lưới (°)<select name="step">'+options(Object.fromEntries([.05,.1,.25,.5,1].map(n=>[n,n])),value('grid-step'))+'</select></label>'+
    numeric('eps','ε (km)',value('eps'),.1,500)+numeric('minPts','MinPts',value('minpts'),2,100,1)+
    numeric('radius','Bán kính nhiệt (px)',value('heat-radius'),2,80,1)+numeric('blur','Độ mờ (px)',value('heat-blur'),1,80,1)+
    '<label>Trọng số<select name="weight">'+options({one:'Đều',m:'Theo M dương'},value('heat-weight'))+'</select></label>'+
    '<label>ΔM<select name="width">'+options({0.1:0.1,0.2:0.2,0.5:0.5,1:1},value('seis-width'))+'</select></label>'+
    numeric('depth','Lớp độ sâu (km)',10,.1,800)+numeric('mc','Mc',value('seis-mc'),-2,10)+numeric('minN','N tối thiểu',value('seis-min'),2,100000,1)+
    '</div></details><div class="report-controls"><select aria-label="Biểu đồ xem trước"></select><button type="button">Xem biểu đồ</button></div><div class="report-sample"></div>';
  const scroll=dialog.querySelector('.geo-scroll');
  scroll.prepend(panel);
  const all=panel.querySelector('#report-all'), checks=[...panel.querySelectorAll('fieldset input:not(:disabled)')];
  const select=panel.querySelector('.report-controls select'),sample=panel.querySelector('.report-sample');
  const error=dialog.querySelector('[role=alert]');
  const selection=()=>checks.filter(n=>n.checked).map(n=>n.value);
  const settings=()=>{
    const p={...defaults};
    for(const n of panel.querySelectorAll('[name]')){
      if(!n.checkValidity()){panel.querySelector('.report-params').open=true;n.reportValidity();throw Error('Kiểm tra tham số '+n.name);}
      p[n.name]=n.tagName==='SELECT'&&['weight','grain','base'].includes(n.name)?n.value:n.value===''?null:Number(n.value);
    }
    return p;
  };
  let token=0;
  function update(){
    const chosen=selection(), charts=chosen.filter(k=>keys.indexOf(k)>=3);
    all.checked=chosen.length===checks.length;
    all.indeterminate=chosen.length>0&&!all.checked;
    panel.querySelector('summary').textContent='Chọn nội dung báo cáo · '+chosen.length+' trang tính';
    select.innerHTML=options(Object.fromEntries(charts.map(k=>[k,names[k]])),select.value);
    select.parentElement.hidden=!charts.length;
    dialog.querySelector('.geo-excel').disabled=!chosen.length;
    dialog.querySelector('.geo-scroll > table').hidden=!chosen.includes('Catalog');
    const area=scroll.querySelector('.rg-report');
    if(area)area.hidden=!chosen.includes('Region');
    error.textContent=chosen.length?'':'Chọn ít nhất một trang tính.';
    token++;sample.replaceChildren();
  }
  all.onchange=()=>{for(const c of checks)c.checked=all.checked;};
  panel.onchange=update;
  panel.querySelector('#report-reset').onclick=()=>{for(const c of checks)c.checked=['Catalog','Region'].includes(c.value);update();};
  select.nextElementSibling.onclick=async()=>{
    const id=++token;
    try{
      sample.textContent='Đang vẽ…';
      const p=settings(),d=reportData(select.value,records,p,context.filters);
      const canvas=await renderChart(d,d.points?mapView(records,region,p):null,p);
      if(id!==token)return;
      const caption=document.createElement('p');caption.textContent=d.params;
      sample.replaceChildren(canvas,caption);canvas.scrollIntoView({block:'nearest'});
    }catch(e){sample.textContent=e.message;}
  };
  update();
  return async (book,addCatalog,addRegion,progress)=>{
    const chosen=selection(),p=chosen.some(k=>keys.indexOf(k)>=3)?settings():defaults;
    if(!chosen.length)throw Error('Chọn ít nhất một trang tính.');
    const view=chosen.some(k=>mapKeys.includes(k))?mapView(records,region,p):null;
    const scope=contextLines(context,region).slice(0,-1).filter(([,v])=>!['—','… – …','Tất cả','Tất cả dữ liệu','Toàn bộ kết quả lọc'].includes(v)).map(([k,v])=>k+': '+v).join(' · ');
    panel.inert=true;
    try{
      for(const [i,key] of chosen.entries()){
        progress((i+1)+'/'+chosen.length+' · '+key);
        await new Promise(resolve=>setTimeout(resolve,0));
        if(key==='Summary')summary(book,records,region,context,p,chosen);
        else if(key==='Catalog')addCatalog();
        else if(key==='Region')await addRegion(book);
        else await analysisSheet(book,reportData(key,records,p,context.filters),view,p,scope);
      }
    }finally{panel.inert=false;}
  };
}
