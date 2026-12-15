const labels = ['Năm','Tháng','Ngày','Giờ','Phút','Giây','Vĩ độ','Kinh độ','Độ sâu'];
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

export function tableRows(records, isEdited = ()=>false) {
  return records.map(record => {
    const e = record.event ?? record;
    const parts = localParts(e);
    return [...Array.from({length:6}, (_,i)=>numeric(parts[i])),
      ...[e.latitude,e.longitude,e.depth_km].map(numeric),magnitude(record,isEdited(record))];
  }).sort((a,b)=>{
    for (let i=0;i<a.length;i++) {
      if (a[i] !== b[i]) return (a[i] ?? Infinity) - (b[i] ?? Infinity);
    }
    return 0;
  }).map((row,i)=>[i+1,...row]);
}

export function showUpdated(target, stamp) {
  target.textContent = 'Cập nhật dữ liệu lần cuối: ' + (stamp ?
    new Date(stamp).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false})+' (giờ Hà Nội)' :
    'Chưa ghi nhận');
}

async function loadExcel() {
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

async function download(rows) {
  await loadExcel();
  const book = new window.ExcelJS.Workbook();
  const sheet = book.addWorksheet(title, {views:[{state:'frozen',ySplit:5}],
    pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'3:5'}});
  sheet.columns = [7,9,9,9,8,8,13,13,14,12,9].map(width=>({width}));
  sheet.addRows([[title],[source],['STT','Thời gian (giờ HN)',,,,,,'Vị trí',,,'Mag.'],
    [null,...labels],[null,null,null,null,null,null,null,null,null,'(km)']]);
  for (const range of ['A1:K1','A2:K2','A3:A5','B3:G3','H3:J3','K3:K5',
    ...Array.from('BCDEFGHI',c=>c+'4:'+c+'5')]) sheet.mergeCells(range);
  sheet.addRows(rows);
  const edge = {style:'thin'};
  sheet.eachRow((row,i)=>{
    row.height = i===1 ? 26 : 19;
    for (let col=1;col<=11;col++) {
      const cell = row.getCell(col);
      cell.font = {name:'Times New Roman',size:i===1?15:11,bold:i>=3&&i<=5,italic:i<=2};
      cell.alignment = {horizontal:'center',vertical:'middle'};
      if (i>=3) cell.border = {top:edge,bottom:edge,left:edge,right:edge};
    }
  });
  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'danh-muc-dong-dat.xlsx';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function preview(records, isEdited) {
  if (!records.length) return;
  const rows = tableRows(records, isEdited);
  const dialog = document.createElement('dialog');
  dialog.className = 'geo-preview';
  dialog.setAttribute('aria-labelledby','geo-caption');
  dialog.innerHTML = '<div class="geo-actions"><div><strong id="geo-caption">'+title+'</strong>'+
    '<div>'+rows.length.toLocaleString('vi-VN')+' dòng · Giờ Hà Nội (UTC+7)</div></div>'+
    '<button class="geo-excel">Xuất Excel (.xlsx)</button><button class="geo-close">Đóng</button></div>'+
    '<div class="geo-scroll" tabindex="0"><table><thead><tr><th rowspan="3">STT</th>'+
    '<th colspan="6">Thời gian (giờ HN)</th><th colspan="3">Vị trí</th><th rowspan="3">Mag.</th></tr><tr>'+
    labels.map((label,i)=>'<th rowspan="'+(i===8?1:2)+'">'+label+'</th>').join('')+
    '</tr><tr><th>(km)</th></tr></thead><tbody></tbody></table></div>'+
    '<div class="geo-note">'+source+' · Ô trống là dữ liệu chưa có.<div role="alert"></div></div>';
  const body = dialog.querySelector('tbody');
  for (const values of rows) {
    const tr = body.insertRow();
    for (const value of values) tr.insertCell().textContent = value ?? '';
  }
  const button = dialog.querySelector('.geo-excel');
  button.onclick = async ()=>{
    const error = dialog.querySelector('[role=alert]');
    error.textContent = '';
    button.disabled = true;
    button.textContent = 'Đang tạo Excel…';
    try { await download(rows); }
    catch { error.textContent = 'Không tạo được file Excel. Kiểm tra kết nối mạng rồi thử lại.'; }
    finally { button.disabled = false; button.textContent = 'Xuất Excel (.xlsx)'; }
  };
  dialog.querySelector('.geo-close').onclick = ()=>dialog.close();
  dialog.onclose = ()=>dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
