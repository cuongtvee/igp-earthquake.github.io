import {areaKm2,paddedBounds} from './region.mjs';
import {magnitudeStyle,missingOptions} from './model.mjs';

const fmt=date=>date?new Date(date).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Chưa ghi nhận';
const range=(a,b)=>(a||'…')+' – '+(b||'…');
const headings=['Đỉnh','Kinh độ (°)','Vĩ độ (°)'];
const colors=['#168879','#d69a16','#df6c2e','#b92d35','#718096'];
const legend=['M < 3','3 ≤ M < 4','4 ≤ M < 5','M ≥ 5','Thiếu M'];

// A separate OpenLayers viewport keeps the report independent of screen zoom and pan.
export async function background(extent,width,height,resolution) {
  const target=document.createElement('div');
  target.style.cssText='position:fixed;left:-10000px;top:0;width:'+width+'px;height:'+height+'px';
  document.body.append(target);
  let map;
  try{
    const source=new ol.source.OSM({transition:0});
    let failed=false;
    source.on('tileloaderror',()=>{failed=true;});
    map=new ol.Map({target,pixelRatio:1,controls:[],interactions:[],
      layers:[new ol.layer.Tile({source,preload:0})],
      view:new ol.View({center:ol.extent.getCenter(extent),resolution,constrainResolution:false,
        maxZoom:28,multiWorld:true})});
    const ready=await new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(false),6500);
      map.once('rendercomplete',()=>{clearTimeout(timer);resolve(!failed);});
      map.renderSync();
    });
    const canvas=target.querySelector('canvas');
    if(!ready||!canvas||Math.abs(map.getView().getResolution()/resolution-1)>1e-6)return null;
    const copy=document.createElement('canvas');copy.width=width;copy.height=height;
    const ctx=copy.getContext('2d');
    ctx.setTransform(new DOMMatrix(canvas.style.transform||undefined));
    ctx.drawImage(canvas,0,0);
    ctx.getImageData(0,0,1,1);
    return copy;
  }catch{return null;}
  finally{map?.dispose();target.remove();}
}

async function draw(canvas,points,rows) {
  const projected=points.map(p=>ol.proj.fromLonLat(p));
  const extent=paddedBounds(projected);
  const [west,south,east,north]=extent;
  const res=Math.max((east-west)/1100,(north-south)/850);
  const w=Math.max(1,Math.round((east-west)/res)),h=Math.max(1,Math.round((north-south)/res));
  const W=1280,H=1020;
  canvas.width=W;canvas.height=H;
  const x0=(W-w)/2,y0=65+(850-h)/2;
  const ctx=canvas.getContext('2d');
  const xy=([x,y])=>[x0+(x-west)/res,y0+(north-y)/res];
  const text=(str,x,y,size=19,color='#18374a',align='center')=>{
    ctx.font='600 '+size+'px system-ui';ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(str,x,y);
  };
  function circle(x,y,r,fill){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1.5;ctx.stroke();
  }
  function plot(base){
    ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
    text('Phân bố tâm chấn · '+rows.length.toLocaleString('vi-VN')+' sự kiện',W/2,35,26);
    ctx.fillStyle='#edf4f6';ctx.fillRect(x0,y0,w,h);
    if(base){ctx.globalAlpha=.75;ctx.drawImage(base,x0,y0);ctx.globalAlpha=1;}
    ctx.lineWidth=1;ctx.strokeStyle='#254659';ctx.strokeRect(x0,y0,w,h);
    for(let i=0;i<=4;i++){
      const x=x0+i*w/4,y=y0+i*h/4;
      const [lon,lat]=ol.proj.toLonLat([west+i*(east-west)/4,north-i*(north-south)/4]);
      ctx.beginPath();ctx.strokeStyle='#13466133';
      if(w>=400||i===2){
        ctx.moveTo(x,y0);ctx.lineTo(x,y0+h);
        text(lon.toFixed(w*res<10000?5:3)+'°',x,y0+h+23,16);
      }
      if(h>=150||i===2){
        ctx.moveTo(x0,y);ctx.lineTo(x0+w,y);
        text(lat.toFixed(h*res<10000?5:3)+'°',x0-7,y+5,15,'#29485c','right');
      }
      ctx.stroke();
    }
    ctx.beginPath();
    projected.forEach((p,i)=>{const [x,y]=xy(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
    ctx.closePath();ctx.fillStyle='#1484861a';ctx.fill();
    ctx.lineWidth=3;ctx.strokeStyle='#075686';ctx.stroke();
    for(const r of rows){
      const style=magnitudeStyle(r.magnitude);
      const [x,y]=xy(ol.proj.fromLonLat([r.longitude,r.latitude]));
      circle(x,y,style.radius*.8,style.color);
    }
    projected.forEach((p,i)=>{
      const [x,y]=xy(p);circle(x,y,7,'#075686');
      if(points.length<=40){
        ctx.font='bold 19px system-ui';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='white';
        ctx.strokeText(i+1,x,y-12);text(i+1,x,y-12);
      }
    });
    text('↑ N',W-46,58,22);
    legend.forEach((label,i)=>{
      const x=135+i*220;circle(x,963,8,colors[i]);text(label,x+18,970,19,'#18374a','left');
    });
    text('IGP · WGS84 / Web Mercator · Đệm 12,5% mỗi phía · '+(base?'© OpenStreetMap contributors · openstreetmap.org/copyright':'Lưới tọa độ (không có nền bản đồ)'),W/2,1006,16);
  }
  plot(null);
  const base=await background(extent,w,h,res);
  if(base)plot(base);
}

export function regionReport(container,region,rows) {
  const {points,name,filters:f,updated}=region;
  const metadata=[
    ['Tên vùng',name],['Hệ tọa độ','WGS84 · EPSG:4326'],['Số đỉnh',points.length],
    ['Diện tích (km²)',Number(areaKm2(points).toPrecision(9))],['Sự kiện trong vùng',rows.length],
    ['Ngày (giờ Hà Nội)',range(f.from,f.to)],['Độ lớn M',range(f.minM,f.maxM)],
    ['Độ sâu (km)',range(f.minD,f.maxD)],['Khu vực',f.query||'Tất cả'],
    ['Trường trống',missingOptions[f.missing||'']],['Cập nhật dữ liệu',fmt(updated)],['Đệm khung hình','12,5% mỗi phía']
  ];
  const coords=points.map(([x,y],i)=>[i+1,x,y]);
  const panel=document.createElement('section');
  panel.className='rg-report';
  panel.innerHTML='<div><h3></h3><p></p><div class="rg-coords"><table><thead></thead><tbody></tbody></table></div></div><figure><canvas role="img" aria-label="Bản đồ phân bố tâm chấn trong vùng lọc"></canvas><figcaption>Phân bố tâm chấn · Đệm 12,5% mỗi phía</figcaption></figure>';
  panel.querySelector('h3').textContent=name;
  panel.querySelector('p').textContent=metadata.slice(1,5).map(([k,v])=>k+': '+(typeof v==='number'?v.toLocaleString('vi-VN'):v)).join(' · ');
  const details=document.createElement('dl');
  for(const [label,value] of metadata.slice(5,11)){
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;
    details.append(dt,dd);
  }
  panel.querySelector('.rg-coords').after(details);
  const head=panel.querySelector('thead').insertRow();
  headings.forEach(v=>{const th=document.createElement('th');th.textContent=v;head.append(th);});
  const body=panel.querySelector('tbody');
  for(const row of coords){
    const tr=body.insertRow();row.forEach((v,i)=>tr.insertCell().textContent=i?v.toFixed(6):v);
  }
  container.prepend(panel);
  const canvas=panel.querySelector('canvas');
  const ready=draw(canvas,points,rows);
  return async book=>{
    await ready;
    const sheet=book.addWorksheet('Vùng nghiên cứu',{pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0}});
    sheet.columns=[24,19,19,3,...Array(10).fill(11)].map(width=>({width}));
    const values=[['Thông tin vùng nghiên cứu'],...metadata,['Xuất Excel (giờ HN)',fmt(Date.now())]];
    for(const [i,line] of values.entries()){
      const row=sheet.addRow(line);row.height=21;
      sheet.mergeCells((i?'B':'A')+row.number+':C'+row.number);
      row.getCell(i?2:1).alignment={vertical:'middle',shrinkToFit:true};
      row.getCell(1).font={bold:true,color:{argb:'FF173447'}};
    }
    const first=sheet.addRow(headings);
    for(const line of coords)sheet.addRow(line);
    for(let i=first.number;i<=sheet.rowCount;i++){
      const row=sheet.getRow(i);row.height=19;
      for(let j=1;j<=3;j++){
        const cell=row.getCell(j);
        cell.alignment={horizontal:'center'};
        if(i===first.number){
          cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173447'}};
          cell.font={bold:true,color:{argb:'FFFFFFFF'}};
        }else if(j>1)cell.numFmt='0.000000';
      }
    }
    const id=book.addImage({base64:canvas.toDataURL('image/png'),extension:'png'});
    sheet.addImage(id,{tl:{col:4,row:0},ext:{width:720,height:574}});
    sheet.pageSetup.printArea='A1:N'+Math.max(27,sheet.rowCount);
  };
}
