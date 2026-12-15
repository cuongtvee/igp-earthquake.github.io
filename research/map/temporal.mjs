const DAY=86400000;
export function localDay(r){const s=r.event_time_utc;if(typeof s!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(s))return null;const t=Date.parse(s);return Number.isFinite(t)?new Date(t+7*3600000).toISOString().slice(0,10):null;}
export function period(day,grain){if(grain==='quarter')return day.slice(0,4)+'-Q'+Math.ceil(Number(day.slice(5,7))/3);return day.slice(0,grain==='year'?4:grain==='month'?7:10);}
function step(key,grain){if(grain==='quarter')return key.endsWith('4')?(Number(key.slice(0,4))+1)+'-Q1':key.slice(0,-1)+(Number(key.at(-1))+1);const d=new Date(key.length===4?key+'-01-01':key.length===7?key+'-01':key);if(grain==='year')d.setUTCFullYear(d.getUTCFullYear()+1);else if(grain==='month')d.setUTCMonth(d.getUTCMonth()+1);else d.setTime(d.getTime()+DAY);return period(d.toISOString().slice(0,10),grain);}
export function aggregate(rows,grain='month',from='',to=''){
 if(!['day','month','quarter','year'].includes(grain))throw Error('Invalid grain');
 const dated=rows.map(r=>({r,day:localDay(r)})).filter(x=>x.day).sort((a,b)=>a.day.localeCompare(b.day));
 const selected=dated.filter(x=>(!from||x.day>=from)&&(!to||x.day<=to));
 const counts=new Map();for(const {day} of selected){const k=period(day,grain);counts.set(k,(counts.get(k)||0)+1);}
 const first=from||selected[0]?.day,last=to||selected.at(-1)?.day;let bins=[],total=0;
 if(first&&last){let k=period(first,grain),end=period(last,grain);while(k<=end){if(bins.length>=20000)throw Error('Khoảng thời gian quá dài; chọn tháng hoặc năm');const count=counts.get(k)||0;total+=count;bins.push({key:k,count,cumulative:total});k=step(k,grain);}}
 const points=k=>selected.filter(x=>Number.isFinite(x.r[k])).map(({r,day})=>({day,time:Date.parse(r.event_time_utc),value:r[k],id:r.event_id}));
 return {bins,dated:selected.length,undated:rows.length-dated.length,magnitude:points('magnitude'),depth:points('depth_km')};
}
