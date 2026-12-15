import {validPoint,missingOptions} from './model.mjs';
import {aggregate} from './temporal.mjs';
import {grid,dbscan,magnitudeDepth} from './spatial.mjs';
import {frequency,maxc,gr,intervals} from './seismic.mjs';

export const names={
  Summary:'Tổng hợp',Catalog:'Danh mục động đất',Region:'Vùng nghiên cứu',
  Epicenter:'Phân bố tâm chấn',Heatmap:'Bản đồ nhiệt',Grid:'Lưới mật độ',DBSCAN:'Phân cụm DBSCAN',
  Magnitude:'Phân bố độ lớn',Depth:'Phân bố độ sâu',
  Frequency:'Tần suất theo thời gian',MTime:'Độ lớn theo thời gian',DepthTime:'Độ sâu theo thời gian',Cumulative:'Số trận tích lũy',
  FMD:'Phân bố tần suất độ lớn',GR:'Gutenberg–Richter',MDepth:'Độ lớn và độ sâu',Intervals:'Khoảng cách thời gian giữa các trận'
};
export const mapKeys=Object.keys(names).slice(3,9);
export const grains={day:'Ngày',month:'Tháng',quarter:'Quý',year:'Năm'};
export const defaults={grain:'month',step:.25,eps:10,minPts:5,width:.1,mc:null,minN:50,radius:12,blur:18,weight:'one',base:'osm',depth:10};
const mean=values=>values.length?values.reduce((s,v)=>s+v,0)/values.length:null;
const coord=['ID','Giờ Hà Nội','Kinh độ','Vĩ độ','M','Độ sâu (km)'];
const point=r=>[r.event_id,r.event_time_hanoi,r.longitude,r.latitude,r.magnitude,r.depth_km];
export function contextLines(context,region){
  const f=context.filters||{};
  return [
    ['Vùng',region?.name||'Không giới hạn theo đa giác'],
    ['Nhóm',context.group||'Toàn bộ kết quả lọc'],['Tìm trong nhóm',context.search||'—'],
    ['Ngày (UTC+7)',(f.from||'…')+' – '+(f.to||'…')],['M',(f.minM||'…')+' – '+(f.maxM||'…')],
    ['Độ sâu (km)',(f.minD||'…')+' – '+(f.maxD||'…')],['Địa danh',f.query||'Tất cả'],
    ['Trường trống',missingOptions[f.missing||'']],['Cập nhật (UTC)',context.updated||'Chưa ghi nhận']
  ];
}
export function reportData(key,rows,opt,filters={}){
  const p={...defaults,...opt};
  const result={key,title:names[key],total:rows.length,used:rows.length,params:'',data:[],headers:[]};
  const set=(used,headers,data,params,extra={})=>({...result,used,headers,data,params,...extra});
  if(mapKeys.includes(key)){
    let points=rows.filter(validPoint);
    if(key==='Magnitude'||(key==='Heatmap'&&p.weight==='m'))points=points.filter(r=>Number.isFinite(r.magnitude)&&(key!=='Heatmap'||r.magnitude>0));
    if(key==='Depth')points=points.filter(r=>Number.isFinite(r.depth_km));
    if(key==='Grid'){
      const cells=grid(points,p.step);
      const data=cells.map(c=>{
        const ms=c.rows.map(r=>r.magnitude).filter(Number.isFinite);
        return [c.key,c.west,c.south,c.east,c.north,c.area,c.count,c.density,ms.length?Math.max(...ms):null,mean(ms)];
      });
      return set(points.length,['Ô','Tây','Nam','Đông','Bắc','km²','Số trận','Trận/km²','M max','M TB'],data,
        'Ô '+p.step+'° × '+p.step+'° · Số trận trong vùng chia cho diện tích toàn ô · Chỉ liệt kê ô có sự kiện',{points,cells});
    }
    if(key==='DBSCAN'){
      const {groups,noise}=dbscan(points,p.eps,p.minPts);
      const labels=new Map();
      groups.forEach((g,i)=>g.forEach(r=>labels.set(r,i+1)));
      return set(points.length,['Cụm','Số trận trong cụm',...coord],points.map(r=>{
        const id=labels.get(r);
        return [id?'C'+id:'Nhiễu',id?groups[id-1].length:null,...point(r)];
      }),'ε = '+p.eps+' km · MinPts = '+p.minPts+' (gồm chính điểm) · '+groups.length+' cụm · '+noise.length+' điểm nhiễu',{points,labels,groups});
    }
    if(key==='Heatmap'){
      const max=Math.max(1,...points.map(r=>r.magnitude||0));
      const weight=r=>p.weight==='m'?r.magnitude/max:1;
      return set(points.length,[...coord,'Trọng số'],points.map(r=>[...point(r),weight(r)]),
        'Cường độ tương đối · Bán kính '+p.radius+' px · Mờ '+p.blur+' px · '+(p.weight==='m'?'M dương / max(1, M lớn nhất)':'Trọng số đều')+' · Không phải số trận/km²',{points,weight});
    }
    return set(points.length,coord,points.map(point),key==='Depth'?'Khoảng lớp '+p.depth+' km':key==='Magnitude'?'Khoảng lớp ΔM = '+p.width:'Mỗi điểm là một tâm chấn',{points});
  }
  if(['Frequency','Cumulative','MTime','DepthTime'].includes(key)){
    const t=aggregate(rows,p.grain,filters.from,filters.to);
    if(key==='Frequency'||key==='Cumulative'){
      return set(t.dated,['Kỳ','Số trận','Tích lũy'],t.bins.map(b=>[b.key,b.count,b.cumulative]),
        'Đơn vị: '+grains[p.grain]+' · Giờ Hà Nội · Kỳ không có sự kiện ghi 0',
        {kind:key==='Frequency'?'bars':'line',x:0,y:key==='Frequency'?1:2,category:true});
    }
    const isM=key==='MTime',list=rows.filter(r=>Number.isFinite(Date.parse(r.event_time_utc))&&Number.isFinite(isM?r.magnitude:r.depth_km)).sort((a,b)=>Date.parse(a.event_time_utc)-Date.parse(b.event_time_utc));
    return set(list.length,['Giờ Hà Nội',isM?'M':'Độ sâu (km)','ID'],list.map(r=>[r.event_time_hanoi,isM?r.magnitude:r.depth_km,r.event_id]),
      'Thời điểm theo UTC+7'+(isM?'':' · Độ sâu tăng xuống dưới'),{kind:'scatter',x:0,y:1,time:true,reverse:!isM});
  }
  if(key==='MDepth'){
    const list=magnitudeDepth(rows);
    return set(list.length,['M','Độ sâu (km)','ID'],list.map(r=>[r.magnitude,r.depth_km,r.event_id]),'Độ sâu tăng xuống dưới',{kind:'scatter',x:0,y:1,reverse:true});
  }
  if(key==='Intervals'){
    const a=intervals(rows),lookup=new Map(rows.map(r=>[r.event_id,r.event_time_hanoi]));
    return set(a.dated,['Giờ Hà Nội','Khoảng cách (giờ)','ID trước','ID sau'],a.gaps.map(g=>[lookup.get(g.id),g.hours,g.previous,g.id]),
      a.gaps.length+' khoảng · Trung vị '+(a.medianHours?.toFixed(3)??'—')+' giờ · '+a.zero+' cặp trùng thời điểm',{kind:'scatter',time:true,x:0,y:1});
  }
  if(key==='GR'||key==='FMD'){
    const f=frequency(rows,p.width),mc=p.mc??maxc(rows,p.width);
    const fit=key==='GR'&&mc!=null?gr(rows,mc,p.width,p.minN):null;
    const params='ΔM = '+p.width+' · Mc '+(p.mc==null?'MAXC':'đặt tay')+' = '+(mc??'—')+
      (fit?' · N tối thiểu '+p.minN+' · N≥Mc '+fit.n+(fit.b==null?' · Không đủ mẫu hoặc biến thiên':' · a = '+fit.a.toFixed(3)+' · b = '+fit.b.toFixed(3)):'');
    return set(f.n,['Tâm lớp M','Số trận','N tích lũy','log₁₀ N','a − bM'],f.bins.map(b=>[b.m,b.count,b.cumulative,b.logN,
      fit?.b!=null&&b.m>=fit.mc?fit.a-fit.b*b.m:null]),params,{kind:key==='GR'?'gr':'bars',x:0,y:key==='GR'?3:1,category:key==='FMD',fit});
  }
  throw Error('Báo cáo không xác định');
}
