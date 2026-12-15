import {reportPicker} from './reports.mjs';
import {regionReport} from './region-report.mjs';
import {safeUrl} from './model.mjs';

const labels = ['Năm','Tháng','Ngày','Giờ','Phút','Giây','Vĩ độ','Kinh độ','Độ sâu'];
const columns = ['STT','Ngày','Thời gian','Vĩ độ (°N)','Kinh độ (°E)','Độ sâu (km)','Độ lớn','Kiểu'];
const title = 'Danh mục động đất';
const source = 'Nguồn: IGP · http://igp-vast.vn/index.php/vi/tin-dong-dat';
const numeric = value => Number.isFinite(value) ? value : null;

function localParts(event) {
  // Legacy Hanoi timestamps have a misleading +00:00 suffix. Preserve their wall clock.
  let time = event.event_time_hanoi;
  if (!time) {
    const utc = event.event_time_utc || event.event_time_gmt;
    if (!utc) return [];
    const ms = Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(utc) ? utc : utc+'Z');
    if (!Number.isFinite(ms)) return [];
    time = new Date(ms + 7*3600000).toISOString();
  }
  const parts = String(time).match(/^(\d{4})[-/](\d\d)[-/](\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d(?:\.\d+)?))?)?/);
  return parts ? parts.slice(1).map(Number) : [];
}

function magnitude(record, edited) {
  const value = (record.event ?? record).magnitude;
  if (value != null || edited || record.event_id || !record.event) return numeric(value);
  // Match the raw-text fallback in research/normalize.py for older JSONL articles.
  const match = String(record.raw_text ?? '').match(/(?:độ lớn\s*(?:M\s*)?=?\s*|\bM\s*=\s*)([+-]?\d+(?:[.,]\d+)?)/i);
  if (!match) return null;
  const parsed = Number(match[1].replace(',', '.'));
  return parsed >= -2 && parsed <= 10 ? parsed : null;
}

export function tableRows(records, isEdited = ()=>false, includeSource = false, compact = false, ordered) {
  return records.map(record => {
    const e = record.event ?? record;
    const parts = localParts(e);
    const values = [...Array.from({length:6}, (_,i)=>numeric(parts[i])),
      ...[e.latitude,e.longitude,e.depth_km].map(numeric),magnitude(record,isEdited(record))];
    return {record,values, url:safeUrl(record.article_url), type:record.type || 'M'};
  }).sort(({values:a,url:urlA},{values:b,url:urlB})=>{
    for (let i=0;i<a.length;i++) {
      if (a[i] === b[i]) continue;
      if (a[i] == null) return 1;
      if (b[i] == null) return -1;
      return compact && i<6 ? b[i]-a[i] : a[i]-b[i];
    }
    return (urlA ?? '').localeCompare(urlB ?? '');
  }).map(({record,values,url,type},i)=>{
    ordered?.push(record);
    let cells=values;
    if (compact) {
      const [y,m,d,h,min,sec,...measurements]=values;
      const pad=n=>String(n).padStart(2,'0');
      const date=y==null ? null : [y,pad(m),pad(d)].join('/');
      const clock=[pad(h),pad(min)];
      if (sec!=null) clock.push((sec<10?'0':'')+sec);
      const time=h==null ? null : clock.join(':');
      cells=[date,time,...measurements,type];
    }
    return includeSource ? [i+1,...cells,url] : [i+1,...cells];
  });
}

export function showUpdated(target, stamp) {
  target.textContent = 'Cập nhật dữ liệu lần cuối: ' + (stamp ?
    new Date(stamp).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false})+' (giờ Hà Nội)' :
    'Chưa ghi nhận');
}

export async function loadExcel() {
  if (window.ExcelJS) return;
  await new Promise((resolve,reject)=>{
    const tag = document.createElement('script');
    tag.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
    tag.integrity = 'sha384-Pqp51FUN2/qzfxZxBCtF0stpc9ONI6MYZpVqmo8m20SoaQCzf+arZvACkLkirlPz';
    tag.crossOrigin = 'anonymous';
    tag.onload = resolve;
    tag.onerror = reject;
    document.head.append(tag);
  });
}

function catalogSheet(book,rows,includeSource,compact) {
  const sheet = book.addWorksheet(title, {views:[{state:'frozen',ySplit:compact?1:5}],
    pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:compact?'1:1':'3:5'}});
  const widths = compact ? [8,16,18,14,15,15,12,10] : [7,9,9,9,8,8,13,13,14,12,9];
  if (includeSource) widths.push(17);
  sheet.columns = widths.map(width=>({width}));
  if (compact) {
    sheet.addRow(includeSource ? [...columns,'Ghi chú'] : columns);
    sheet.autoFilter=includeSource?'A1:I1':'A1:H1';
  } else {
    sheet.addRows([[title],[source],['STT','Thời gian (giờ HN)',,,,,,'Vị trí',,,'Mag.'],
      [null,...labels],[null,null,null,null,null,null,null,null,null,'(km)']]);
    const last = includeSource ? 'L' : 'K';
    if (includeSource) {
      sheet.getCell('L3').value = 'Ghi chú';
      sheet.mergeCells('L3:L5');
    }
    for (const range of ['A1:'+last+'1','A2:'+last+'2','A3:A5','B3:G3','H3:J3','K3:K5',
      ...Array.from('BCDEFGHI',c=>c+'4:'+c+'5')]) sheet.mergeCells(range);
  }
  for (const row of rows) {
    const values = row.slice(0,-1);
    if (includeSource && row.at(-1)) values.push({text:'Bản tin gốc',hyperlink:row.at(-1)});
    sheet.addRow(values);
  }
  const edge = {style:'thin'};
  sheet.eachRow((row,i)=>{
    row.height = i===1 ? 26 : 19;
    for (let col=1;col<=widths.length;col++) {
      const cell = row.getCell(col);
      cell.font = {name:'Times New Roman',size:!compact&&i===1?15:11,bold:compact?i===1:i>=3&&i<=5,italic:!compact&&i<=2};
      if (cell.hyperlink) cell.font = {...cell.font,underline:true,color:{argb:'FF0755A5'}};
      cell.alignment = {horizontal:'center',vertical:'middle'};
      if (compact && i===1) cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE1EFF1'}};
      if (compact || i>=3) cell.border = {top:edge,bottom:edge,left:edge,right:edge};
    }
  });
}
async function download(rows,includeSource,addRegion,compact,picker,button){
  await loadExcel();
  const book=new window.ExcelJS.Workbook();
  const addCatalog=()=>catalogSheet(book,rows,includeSource,compact);
  if(picker)await picker(book,addCatalog,addRegion,text=>button.textContent=text);
  else addCatalog();
  button.textContent='Đang đóng gói…';
  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'danh-muc-dong-dat.xlsx';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function preview(records, isEdited, region, context) {
  if (!records.length) return;
  let rows;
  const dialog = document.createElement('dialog');
  dialog.className = 'geo-preview';
  dialog.setAttribute('aria-labelledby','geo-caption');
  dialog.innerHTML = '<div class="geo-actions"><div><strong id="geo-caption">'+title+'</strong>'+
    '<div>'+records.length.toLocaleString('vi-VN')+' dòng · Giờ Hà Nội (UTC+7)</div></div>'+
    '<select class="geo-format" aria-label="Mẫu Excel"><option value="compact">Ngày và thời gian</option><option value="split">Tách năm, tháng, ngày</option></select>'+
    '<label class="geo-source-option"><input type="checkbox" checked> Ghi chú (link bản tin gốc)</label>'+
    '<button class="geo-excel">Xuất Excel (.xlsx)</button><button class="geo-close">Đóng</button></div>'+
    '<div class="geo-scroll" tabindex="0"><table><thead><tr><th rowspan="3">STT</th>'+
    '<th colspan="6">Thời gian (giờ HN)</th><th colspan="3">Vị trí</th><th rowspan="3">Mag.</th></tr><tr>'+
    labels.map((label,i)=>'<th rowspan="'+(i===8?1:2)+'">'+label+'</th>').join('')+
    '</tr><tr><th>(km)</th></tr></thead><tbody></tbody></table></div>'+
    '<div class="geo-note">'+source+' · Ô trống là dữ liệu chưa có.<div role="alert"></div></div>';
  const body = dialog.querySelector('tbody');
  const head = dialog.querySelector('thead');
  const splitHead=head.innerHTML;
  const option=dialog.querySelector('.geo-source-option input');
  const format=dialog.querySelector('.geo-format');
  function render(){
    const compact = format.value==='compact';
    const ordered=[];
    rows=tableRows(records,isEdited,true,compact,ordered);
    head.innerHTML=compact?'<tr>'+columns.map(c=>'<th>'+c+'</th>').join('')+'</tr>':splitHead;
    if (option.checked) {
      const heading=document.createElement('th');
      heading.rowSpan=compact?1:3;
      heading.textContent='Ghi chú';
      head.rows[0].append(heading);
    }
    body.replaceChildren();
    for (const values of rows) {
      const tr=body.insertRow();
      for (const v of values.slice(0,-1)) tr.insertCell().textContent=v??'';
      if(context?.inspect){
        const r=ordered[values[0]-1];
        tr.dataset.event=r.event_id;
        const cell=tr.cells[0];
        cell.tabIndex=0;cell.setAttribute('role','button');cell.setAttribute('aria-label','Xem sự kiện '+r.event_id);
        tr.onclick=e=>{if(!e.target.closest('a'))context.inspect(r);};
        cell.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();context.inspect(r);}};
      }
      if (!option.checked) continue;
      const cell=tr.insertCell();
      const url=values.at(-1);
      if (!url) continue;
      const link=document.createElement('a');
      link.href=url;
      link.target='_blank';
      link.rel='noopener noreferrer';
      link.textContent='Bản tin gốc';
      link.title=url;
      cell.append(link);
    }
  }
  format.onchange=option.onchange=render;
  render();
  const addRegion=region && regionReport(dialog.querySelector('.geo-scroll'),region,records);
  const button = dialog.querySelector('.geo-excel');
  const picker=context&&reportPicker(dialog,records,region,context);
  button.onclick = async ()=>{
    const error = dialog.querySelector('[role=alert]');
    error.textContent = '';
    button.disabled = true;
    format.disabled = option.disabled = true;
    button.textContent = 'Đang tạo Excel…';
    try { await download(rows,option.checked,addRegion,format.value==='compact',picker,button); }
    catch(e) { error.textContent = e.message || 'Không tạo được file Excel. Kiểm tra kết nối mạng rồi thử lại.'; }
    finally { format.disabled = option.disabled = button.disabled = false; button.textContent = 'Xuất Excel (.xlsx)'; }
  };
  dialog.querySelector('.geo-close').onclick = ()=>dialog.close();
  dialog.onclose = ()=>dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
