import {pick} from './inspector.mjs';
import {aggregate,localDay,period} from './temporal.mjs';
const ns='http://www.w3.org/2000/svg';
function el(tag,attrs={},text){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!=null)n.textContent=text;return n;}
function chart(host,title,data,{kind='bar',value='count',reverse=false,onPick}={}){
 host.replaceChildren();const h=document.createElement('h3');h.textContent=title;host.append(h);if(!data.length){host.append('Không có dữ liệu');return;}
 const svg=el('svg',{viewBox:'0 0 720 230',role:'img','aria-label':title});host.append(svg);const L=60,R=700,T=16,B=185;
 const vals=data.map(d=>d[value]);const lo=Math.min(0,...vals),hi=Math.max(lo+1,...vals);const y=v=>reverse?T+(v-lo)/(hi-lo)*(B-T):B-(v-lo)/(hi-lo)*(B-T);
 const x0=kind==='scatter'?Math.min(...data.map(d=>d.time)):0,x1=kind==='scatter'?Math.max(...data.map(d=>d.time)):data.length-1;
 const x=(d,i)=>kind==='scatter'?L+((d.time-x0)/(x1-x0||1))*(R-L):L+(i+.5)*(R-L)/data.length;
 for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4, yy=y(v);svg.append(el('line',{x1:L,x2:R,y1:yy,y2:yy,stroke:'#dce4e9'}),el('text',{x:L-8,y:yy+4,'text-anchor':'end',fill:'#475569','font-size':11},Number(v.toFixed(2))));}
 if(kind==='line')svg.append(el('polyline',{points:data.map((d,i)=>`${x(d,i)},${y(d[value])}`).join(' '),fill:'none',stroke:'#285975','stroke-width':2}));
 data.forEach((d,i)=>{const xx=x(d,i),yy=y(d[value]);let n;if(kind==='bar'){const w=Math.max(.3,(R-L)/data.length*.85);n=el('rect',{x:xx-w/2,y:Math.min(y(0),yy),width:w,height:Math.max(0,Math.abs(y(0)-yy)),fill:'#287e91'});}else if(kind==='scatter')n=el('circle',{cx:xx,cy:yy,r:3,fill:'#287e91','fill-opacity':.65});if(kind==='line')n=el('circle',{cx:xx,cy:yy,r:3,fill:'#285975'});if(n){n.append(el('title',{},`${d.key||d.day}: ${d[value]}`));if(onPick&&d[value]!=null&&(kind==='scatter'||d[value]>0))pick(n,(d.key||d.day)+' · '+d[value],()=>onPick(d.id??d.key));svg.append(n);}});
 if(kind==='scatter'){for(let i=0;i<=4;i++){const t=x0+(x1-x0)*i/4;svg.append(el('text',{x:L+(R-L)*i/4,y:208,'text-anchor':i===0?'start':i===4?'end':'middle','font-size':10,fill:'#475569'},new Date(t+7*3600000).toISOString().slice(0,10)));}}else{const indexes=[...new Set([0,Math.floor((data.length-1)/2),data.length-1])];for(const i of indexes)svg.append(el('text',{x:x(data[i],i),y:208,'text-anchor':i===0?'start':i===data.length-1?'end':'middle','font-size':10,fill:'#475569'},data[i].key));}
}
export function renderTemporal(rows,filters,onPick,onGroup){const panel=document.getElementById('temporal');if(panel.hidden)return;try{const grain=document.getElementById('grain').value;const group=(key,total)=>onGroup(rows.filter(r=>{
 const day=localDay(r);
 return day&&(total?period(day,grain)<=key:period(day,grain)===key);
}), (total?'Tích lũy đến ':'Kỳ ')+key);
const a=aggregate(rows,grain,filters.from,filters.to);document.getElementById('temporal-summary').textContent=`${a.dated} có thời gian · ${a.undated} thiếu thời gian trong tập đã lọc · ${a.magnitude.length} có M · ${a.depth.length} có độ sâu`;chart(document.getElementById('frequency'),'Tần suất theo '+({day:'ngày',month:'tháng',quarter:'quý',year:'năm'}[grain]),a.bins,{onPick:k=>group(k,false)});chart(document.getElementById('cumulative'),'Số sự kiện tích lũy trong khoảng lọc',a.bins,{kind:'line',value:'cumulative',onPick:k=>group(k,true)});chart(document.getElementById('magnitude-time'),'Độ lớn M theo thời gian',a.magnitude,{kind:'scatter',value:'value',onPick});chart(document.getElementById('depth-time'),'Độ sâu (km) theo thời gian',a.depth,{kind:'scatter',value:'value',reverse:true,onPick});}catch(e){document.getElementById('temporal-summary').textContent=e.message;for(const id of ['frequency','cumulative','magnitude-time','depth-time'])document.getElementById(id).replaceChildren();}}
