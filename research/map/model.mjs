export function validPoint(r){return Number.isFinite(r.latitude)&&Number.isFinite(r.longitude)&&Math.abs(r.latitude)<=90&&Math.abs(r.longitude)<=180;}
export function fold(s){return String(s??'').normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/gi,'d').toLowerCase().trim();}
export const missingOptions = {
  '':'Tất cả dữ liệu', complete:'Đủ 5 trường chính', any:'Thiếu ít nhất 1 trường chính',
  event_time_hanoi:'Thiếu ngày giờ / năm', seconds:'Thiếu giây (có giờ, phút)',
  coordinates:'Thiếu tọa độ', latitude:'Thiếu vĩ độ', longitude:'Thiếu kinh độ',
  depth_km:'Thiếu độ sâu', magnitude:'Thiếu độ lớn', location_text:'Thiếu địa danh',
  risk_level:'Thiếu cấp rủi ro'
};
export function matchesMissing(r,mode) {
  if (!mode) return true;
  const empty = k => r[k] == null || r[k] === '';
  if (mode==='coordinates') return !validPoint(r);
  if (mode==='seconds') return /T\d\d:\d\d(?:Z|[+-]|$)/.test(r.event_time_hanoi||'');
  if (mode==='complete'||mode==='any') {
    const missing=['event_time_hanoi','latitude','longitude','depth_km','magnitude'].some(empty);
    return mode==='any' ? missing : !missing;
  }
  return empty(mode);
}
export function filterRows(rows,f,select=r=>r){const bounds=[['magnitude','minM','maxM'],['depth_km','minD','maxD']];return rows.filter(item=>{const r=select(item);if(!matchesMissing(r,f.missing))return false;const day=r.event_time_hanoi?.slice(0,10);if(f.from&&(!day||day<f.from)||f.to&&(!day||day>f.to))return false;for(const [k,min,max] of bounds){if(f[min]!==''&&f[min]!=null&&(!Number.isFinite(r[k])||r[k]<Number(f[min])))return false;if(f[max]!==''&&f[max]!=null&&(!Number.isFinite(r[k])||r[k]>Number(f[max])))return false;}return !f.query||fold(r.location_text).includes(fold(f.query));});}
export function validateFilters(f){if(f.from&&f.to&&f.from>f.to)return 'Khoảng ngày không hợp lệ';for(const [a,b] of [['minM','maxM'],['minD','maxD']])if(f[a]!==''&&f[b]!==''&&f[a]!=null&&f[b]!=null&&Number(f[a])>Number(f[b]))return 'Khoảng giá trị không hợp lệ';return '';}
export function magnitudeStyle(m){return !Number.isFinite(m)?{color:'#718096',radius:5}: {color:m<3?'#168879':m<4?'#d69a16':m<5?'#df6c2e':'#b92d35',radius:Math.max(4,Math.min(18,4+Math.max(0,m)*1.8))};}
export function safeUrl(s){try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}}
