import {background} from './region-report.mjs';
import {validPoint} from './model.mjs';
import {paddedBounds} from './region.mjs';

const ink='#16384e',teal='#117d80',palette=['#006d77','#d1495b','#7057a3','#c17d00','#2878b5','#3b803b'];
const ramp=['#2d6899','#188886','#d3ae3f','#db732f','#ad3047'];
const fmt=n=>Number(n.toPrecision(4)).toString();
const project=([lon,lat])=>[lon*111319.49079327358,6378137*Math.asinh(Math.tan(Math.max(-85.05112878,Math.min(85.05112878,lat))*Math.PI/180))];
const inverse=([x,y])=>[x/111319.49079327358,Math.atan(Math.sinh(y/6378137))*180/Math.PI];
const location=r=>[r.longitude,r.latitude];

export function mapView(rows,region,options){
  const ring=region?.points.map(project)||[];
  const coords=ring.length?ring:rows.filter(validPoint).map(r=>project(location(r)));
  if(!coords.length)return null;
  const extent=paddedBounds(coords);
  for(const i of [0,1]){
    if(extent[i+2]-extent[i]<1){extent[i]-=1000;extent[i+2]+=1000;}
  }
  const [left,bottom,right,top]=extent;
  const res=Math.max((right-left)/1030,(top-bottom)/645);
  const w=Math.max(1,Math.round((right-left)/res)),h=Math.max(1,Math.round((top-bottom)/res));
  const x=600-w/2,y=392-h/2;
  const xy=([a,b])=>[x+(a-left)/res,y+(top-b)/res];
  const image=options.base==='osm'&&globalThis.ol?background(extent,w,h,res):null;
  return {xy,extent,w,h,x,y,res,ring,image};
}

function heat(ctx,rows,xy,weight,options){
  // Accumulate a radial kernel on a separate surface so the basemap never affects intensity.
  const mask=document.createElement('canvas');mask.width=1200;mask.height=900;
  const m=mask.getContext('2d'),r=options.radius+options.blur;
  for(const row of rows){
    const [x,y]=xy(project(location(row)));
    const g=m.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#000');g.addColorStop(options.radius/r,'rgba(0,0,0,.45)');g.addColorStop(1,'transparent');
    m.globalAlpha=weight(row)*.35;m.fillStyle=g;m.fillRect(x-r,y-r,r*2,r*2);
  }
  const data=m.getImageData(0,0,1200,900);
  const stops=[[38,83,185],[26,182,188],[248,213,59],[221,61,36],[132,19,67]];
  for(let i=0;i<data.data.length;i+=4){
    const a=data.data[i+3]/255;
    if(!a)continue;
    const t=4*a,k=Math.min(3,Math.floor(t));
    for(let j=0;j<3;j++)data.data[i+j]=stops[k][j]+(stops[k+1][j]-stops[k][j])*(t-k);
    data.data[i+3]=Math.min(224,a*640);
  }
  m.putImageData(data,0,0);ctx.drawImage(mask,0,0);
}
async function mapChart(c,d,view,options){
  const {ctx,text,dot,line}=c;
  const {xy,extent,w,h,x,y,res,ring,image}=view;
  const [left,bottom,right,top]=extent;
  const base=await image;
  ctx.fillStyle='#fff';ctx.fillRect(x,y,w,h);
  if(base){ctx.globalAlpha=.75;ctx.drawImage(base,x,y,w,h);ctx.globalAlpha=1;}
  for(let i=0;i<=4;i++){
    const xx=x+i*w/4,yy=y+i*h/4;
    const [lon,lat]=inverse([left+i*w*res/4,top-i*h*res/4]);
    if(w>=380||i===2){line(xx,y,xx,y+h,'#314d622f');text(lon.toFixed(w*res<10000?5:3)+'°',xx,y+h+20,14);}
    if(h>=150||i===2){line(x,yy,x+w,yy,'#314d622f');text(lat.toFixed(h*res<10000?5:3)+'°',x-6,yy+4,14,'right');}
  }
  ctx.save();
  ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  const value=r=>d.key==='Magnitude'?r.magnitude:r.depth_km;
  let legend=[];
  if(d.key==='Heatmap'){
    heat(ctx,d.points,xy,d.weight,options);
    legend=['#2653b9','#1ab6bc','#f8d53b','#dd3d24','#841343'].map((color,i)=>[color,['Thấp','Nhẹ','Vừa','Cao','Rất cao'][i]]);
  }else if(d.key==='Grid'){
    const max=Math.max(...d.cells.map(a=>a.density));
    for(const cell of d.cells){
      const [a,b]=xy(project([cell.west,cell.north])),[u,v]=xy(project([cell.east,cell.south]));
      ctx.fillStyle=ramp[Math.min(4,Math.floor(Math.sqrt(cell.density/max)*5))];
      ctx.globalAlpha=.82;ctx.fillRect(a,b,u-a,v-b);
      if(u-a>26&&v-b>16)text(cell.count,(a+u)/2,(b+v)/2+5,13,'center','#fff');
    }
    legend=ramp.map((color,i)=>[color,'≤ '+fmt(max*((i+1)/5)**2)+' /km²']);
  }else{
    let color=()=>teal;
    if(d.key==='DBSCAN'){
      color=r=>d.labels.has(r)?palette[(d.labels.get(r)-1)%6]:'#878f98';
      legend=palette.slice(0,Math.min(6,d.groups.length)).map((v,i)=>[v,'C'+(i+1)+(d.groups.length>6?' (+6k)':'')]);
      legend.push(['#878f98','Nhiễu']);
    }else if(d.key==='Magnitude'||d.key==='Depth'){
      const step=d.key==='Depth'?options.depth:options.width;
      const min=Math.floor(Math.min(...d.points.map(value))/step);
      const max=Math.floor(Math.max(...d.points.map(value))/step);
      const stride=Math.max(1,Math.ceil((max-min+1)/5));
      color=r=>ramp[Math.floor((Math.floor(value(r)/step)-min)/stride)];
      legend=ramp.slice(0,Math.ceil((max-min+1)/stride)).map((v,i)=>[v,'['+fmt((min+i*stride)*step)+'; '+fmt((min+(i+1)*stride)*step)+')'+(d.key==='Depth'?' km':' M')]);
    }else legend=[[teal,'Tâm chấn']];
    ctx.globalAlpha=.85;
    for(const r of d.points){
      const [a,b]=xy(project(location(r)));
      dot(a,b,4.6,color(r));
    }
  }
  ctx.restore();
  ctx.lineWidth=1;ctx.strokeStyle=ink;ctx.strokeRect(x,y,w,h);
  if(ring.length){
    ctx.beginPath();
    ring.map(xy).forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));
    ctx.closePath();ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.stroke();
  }
  const lat=inverse([left,(top+bottom)/2])[1];
  const km=res/1000*Math.cos(lat*Math.PI/180);
  const scale=10**Math.floor(Math.log10(km*123));
  const size=[5,2,1].find(n=>n*scale<=km*123)*scale;
  line(48,792,48+size/km,792,ink,3);
  text(fmt(size)+' km',48,785,15,'left');
  text('↑ N',1148,90,22);
  legend.forEach(([v,label],i)=>{
    const a=600+(i-(legend.length-1)/2)*Math.min(200,1110/legend.length);
    dot(a-label.length*4.6-12,821,7,v);text(label,a,826,16);
  });
  text('WGS84 · Khung Web Mercator +12,5% mỗi phía · Tỷ lệ tại tâm · '+(base?'© OpenStreetMap contributors · openstreetmap.org/copyright':'Nền trắng'),600,862,15);
}

function chart(c,d){
  const {ctx,text,dot,line}=c;
  const xValues=d.data.map((a,i)=>d.category?i:d.time?Date.parse(a[d.x]):a[d.x]);
  const ys=d.data.map(a=>a[d.y]);
  const xmin=Math.min(...xValues),xmax=Math.max(...xValues);
  const ymin=Math.min(0,...ys),ymax=Math.max(1,...ys);
  const x=v=>d.category?107+(v+.5)*1030/d.data.length:107+1030*(xmax===xmin?.5:(v-xmin)/(xmax-xmin));
  const y=v=>d.reverse?119+625*(v-ymin)/(ymax-ymin):744-625*(v-ymin)/(ymax-ymin);
  text(d.headers[d.y],107,93,18,'left');
  for(let i=0;i<=5;i++){
    const v=ymin+(ymax-ymin)*i/5;
    line(107,y(v),1137,y(v),'#d4e0e5');
    text(fmt(v),95,y(v)+6,16,'right');
  }
  const steps=Math.min(6,d.category?d.data.length-1:xmin===xmax?0:6);
  for(let i=0;i<=steps;i++){
    const t=xmin+(xmax-xmin)*i/(steps||1),k=d.category?Math.round(t):t;
    const label=d.category?d.data[k][d.x]:d.time?new Date(k+25200000).toISOString().slice(0,xmax-xmin<86400000?16:10).replace('T',' '):fmt(k);
    text(label,x(k),782,15,i===0&&steps?'left':i===steps&&steps?'right':'center');
  }
  text(d.headers[d.x],622,830,19);
  if(d.kind==='line'){
    ctx.beginPath();
    ys.forEach((v,i)=>ctx.lineTo(x(xValues[i]),y(v)));
    ctx.lineWidth=3;ctx.strokeStyle=teal;ctx.stroke();
  }
  const bw=Math.max(.5,Math.min(90,850/d.data.length));
  ys.forEach((v,i)=>{
    const a=x(xValues[i]),b=y(v);
    if(d.kind==='bars'){
      ctx.fillStyle=teal;ctx.fillRect(a-bw/2,b,bw,y(0)-b);
    }else if(d.kind!=='line'||ys.length<120)dot(a,b,d.kind==='gr'?5:3.5,'#17788dba');
  });
  if(d.fit?.b!=null){
    const {a,b,mc}=d.fit,l=Math.max(xmin,mc,(a-ymax)/b),r=Math.min(xmax,a/b);
    if(r>l)line(x(l),y(a-b*l),x(r),y(a-b*r),'#d06329',3);
    text('Đường cam: log₁₀ N = a − bM',1137,93,17,'right','#bc5221');
  }
}
export async function renderChart(d,view,options){
  const canvas=document.createElement('canvas');
  canvas.width=2400;canvas.height=1800;
  const ctx=canvas.getContext('2d');
  ctx.scale(2,2);ctx.fillStyle='#fff';ctx.fillRect(0,0,1200,900);
  const text=(s,x,y,size=16,align='center',color=ink)=>{
    ctx.font='600 '+size+'px system-ui';ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(s,x,y);
  };
  const dot=(x,y,r,color)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
    ctx.lineWidth=.6;ctx.strokeStyle='white';ctx.stroke();
  };
  const line=(x,y,u,v,color,width=1)=>{
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  };
  text(d.title+' · '+d.used.toLocaleString('vi-VN')+' sự kiện',600,41,26);
  if(!d.data.length)text('Không đủ dữ liệu cho biểu đồ này',600,450,26);
  else if(d.points)await mapChart({ctx,text,dot,line},d,view,options);
  else chart({ctx,text,dot,line},d);
  return canvas;
}
