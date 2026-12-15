import {validPoint} from './model.mjs';

const cross = ([x,y],[u,v],[a,b]) => (u-x)*(b-y)-(v-y)*(a-x);
const same = (a,b) => a[0]===b[0] && a[1]===b[1];
function onEdge(a,b,p) {
  const eps = 1e-11;
  return Math.abs(cross(a,b,p)) <= eps*Math.hypot(b[0]-a[0],b[1]-a[1]) &&
    p.every((v,i)=>v>=Math.min(a[i],b[i])-eps && v<=Math.max(a[i],b[i])+eps);
}
function intersects(a,b,c,d) {
  return onEdge(a,b,c)||onEdge(a,b,d)||onEdge(c,d,a)||onEdge(c,d,b)||
    (cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0);
}

export function polygon(input) {
  if (!Array.isArray(input) || input.length>1001) throw Error('Vùng hỗ trợ tối đa 1.000 đỉnh.');
  const points=input.map((p,i)=>{
    if (!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||
        Math.abs(p[0])>180||Math.abs(p[1])>85.05112878)
      throw Error('Kiểm tra kinh độ, vĩ độ tại đỉnh '+(i+1)+' (bản đồ hỗ trợ ±85,051° vĩ độ).');
    return [...p];
  });
  if (points.length>1 && same(points[0],points.at(-1))) points.pop();
  const n=points.length;
  if (n<3 || n>1000) throw Error('Cần từ 3 đến 1.000 đỉnh.');
  if (new Set(points.map(p=>p.join(','))).size!==n) throw Error('Các đỉnh không được trùng nhau.');
  for (let i=0;i<n;i++) {
    const a=points[i],b=points[(i+1)%n],c=points[(i+2)%n];
    if (Math.abs(a[0]-b[0])>180) throw Error('Chưa hỗ trợ vùng qua kinh tuyến 180°.');
    if (onEdge(a,b,c)||onEdge(b,c,a)) throw Error('Cạnh chồng nhau hoặc vùng không có diện tích.');
    for (let j=i+2;j<n;j++) {
      if (i===0 && j===n-1) continue;
      if (intersects(a,b,points[j],points[(j+1)%n])) throw Error('Các cạnh tự giao. Hãy kiểm tra thứ tự đỉnh.');
    }
  }
  return points;
}

export function contains(points,row) {
  if (!validPoint(row)) return false;
  const p=[row.longitude,row.latitude];
  let inside=false;
  for (let i=0,j=points.length-1;i<points.length;j=i++) {
    const a=points[j],b=points[i];
    if (onEdge(a,b,p)) return true;
    if ((a[1]>p[1])!==(b[1]>p[1]) && p[0]<a[0]+(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])) inside=!inside;
  }
  return inside;
}

export function areaKm2(points) {
  const rad=Math.PI/180;
  let sum=0;
  for (let i=0;i<points.length;i++) {
    const [x,y]=points[i], [u,v]=points[(i+1)%points.length];
    sum+=(u-x)*rad*(Math.sin(y*rad)+Math.sin(v*rad));
  }
  return Math.abs(sum)*6371.0088**2/2;
}

export function paddedBounds(points) {
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const w=Math.min(...xs),e=Math.max(...xs),s=Math.min(...ys),n=Math.max(...ys);
  const dx=(e-w)/8,dy=(n-s)/8;
  return [w-dx,s-dy,e+dx,n+dy];
}

export function parseList(text) {
  return polygon(text.trim().split(/\r?\n/).map(line=>{
    const parts=line.trim().split(/\s*[,;\t]\s*|\s+/);
    return parts.map(v=>v===''?NaN:Number(v));
  }));
}

export function readRegion(obj) {
  if (obj?.type==='FeatureCollection' && obj.features?.length===1) obj=obj.features[0];
  const g=obj?.type==='Feature'?obj.geometry:obj;
  if (g?.type!=='Polygon'||g.coordinates?.length!==1) throw Error('Chọn GeoJSON chứa một Polygon không có lỗ.');
  return {name:String(obj.properties?.name||'Vùng nghiên cứu').slice(0,80),points:polygon(g.coordinates[0])};
}
export function geoJSON({name,points}) {
  return {type:'Feature',properties:{name},geometry:{type:'Polygon',coordinates:[[...points,points[0]]]}};
}
