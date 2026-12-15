import {fold,safeUrl,validPoint} from './model.mjs';


function node(tag,text){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  return el;
}
export function action(text,fn){
  const b=node('button',text);
  b.type='button'; b.className='inspect-link'; b.onclick=fn;
  return b;
}
export function pick(mark,label,fn){
  mark.setAttribute('role','button');
  mark.setAttribute('tabindex','0');
  mark.setAttribute('aria-label',label);
  mark.style.cursor='pointer';
  mark.onclick=fn;
  mark.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}
  };
}
function link(text,url){
  const a=node('a',text);
  a.href=url;a.target='_blank';a.rel='noopener noreferrer';
  return a;
}
let archive;
async function originals(lines){
  archive??=fetch('../../data/articles.jsonl',{cache:'no-cache'}).then(async r=>{
    if(!r.ok)throw Error(r.status);
    return (await r.text()).split(/\r?\n/);
  }).catch(e=>{archive=null;throw e;});
  const all=await archive;
  return lines.map(i=>JSON.parse(all[i-1]));
}

export function inspector({zoom,exportGroup}){
  const dialog=document.getElementById('detail'),body=document.getElementById('detailBody');
  const close=()=>dialog.close();
  document.getElementById('close').onclick=close;
  function open(title){
    body.replaceChildren(node('h2',title));
    if(dialog.open && document.querySelector("dialog.geo-preview[open]"))close();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  function locate(list){
    close();
    document.querySelectorAll('dialog.geo-preview[open]').forEach(d=>d.close());
    zoom(list);
  }
  function event(row,list=[row],back){
    if(!row)return;
    const index=list.indexOf(row);
    open(row.location_text||row.title||'Thông tin sự kiện');
    const nav=node('div');nav.className='inspect-actions';
    if(back)nav.append(action('← Danh sách',back));
    if(index>0)nav.append(action('Trước',()=>event(list[index-1],list,back)));
    if(index>=0 && index<list.length-1)nav.append(action('Sau',()=>event(list[index+1],list,back)));
    if(validPoint(row)){
      nav.append(action('Xem trên bản đồ',()=>locate([row])));
      const coords=row.longitude+', '+row.latitude;
      const copy=action('Sao chép tọa độ',async()=>{
        try{await navigator.clipboard.writeText(coords);copy.textContent='Đã sao chép';}
        catch{copy.textContent=coords;}
      });
      nav.append(copy);
    }
    if(safeUrl(row.article_url))nav.append(link('Bản tin gốc ↗',row.article_url));
    const dl=node('dl');
    for(const [key,value] of [
      ['ID',row.event_id],['Ngày công bố',row.published_date],['Giờ Hà Nội',row.event_time_hanoi],
      ['UTC',row.event_time_utc],['Vĩ độ',row.latitude],['Kinh độ',row.longitude],
      ['Độ sâu (km)',row.depth_km],['Độ lớn M',row.magnitude],['Cấp rủi ro',row.risk_level],
      ['Dòng nguồn',row.source_lines?.join(', ')],['Chất lượng',row.quality_flags?.join(' · ')||'Không có cờ cảnh báo']]){
      dl.append(node('dt',key+':'),node('dd',value??'Chưa có'));
    }
    const json=node('details');
    json.append(node('summary','JSON sự kiện đã chuẩn hóa'),node('pre',JSON.stringify(row,null,2)));
    const raw=node('div','Đang tải bản tin…');
    body.append(nav,dl,json,raw);
    originals(row.source_lines||[]).then(articles=>{
      if(!raw.isConnected)return;
      raw.replaceChildren();
      articles.forEach((a,i)=>{
        const d=node('details');d.open=i===0;
        d.append(node('summary','Dòng '+row.source_lines[i]+' · '+(a.title||a.item_id)));
        if(safeUrl(a.article_url))d.append(link('Bài gốc '+a.item_id+' ↗',a.article_url));
        const photos=node('div');photos.className='inspect-photos';
        for(const img of a.images||[]){
          const local=/^data\/images\/[\w/-]+\.[a-z0-9]+$/i.test(img.local_path)?'../../'+img.local_path:null;
          const url=local||safeUrl(img.url);
          if(!url)continue;
          const a=link('',url),image=node('img');
          image.alt=img.heading_context||img.alt||img.type||'Ảnh bản tin';
          image.loading='lazy';image.src=url;
          image.onerror=()=>{a.textContent='Mở ảnh gốc ↗';a.href=safeUrl(img.url)||url;};
          a.append(image);photos.append(a);
        }
        const data=node('details');
        data.append(node('summary','JSON bản tin gốc'),node('pre',JSON.stringify(a,null,2)));
        d.append(photos,node('p',a.raw_text||'Chưa có nội dung.'),data);raw.append(d);
      });
    }).catch(()=>{raw.textContent='Không tải được bản lưu. Hãy mở liên kết bản tin gốc.';});
  }
  function group(rows,title='Nhóm sự kiện',query=''){
    if(!rows.length)return;
    open(title);
    const input=node('input');input.type='search';input.placeholder='Tìm địa danh, ID, ngày giờ…';input.value=query;
    const count=node('strong'),list=node('div'),nav=node('div');
    nav.className='inspect-actions';list.className='inspect-list';
    let matches=[];
    const fit=action('Xem nhóm trên bản đồ',()=>locate(matches));
    const save=action('Xuất nhóm',()=>exportGroup(matches,title,input.value));
    nav.append(input,count,fit,save);body.append(nav,list);
    input.oninput=()=>{
      const q=fold(input.value);
      matches=rows.filter(r=>!q||fold([r.event_id,r.location_text,r.event_time_hanoi,r.title].join(' ')).includes(q));
      fit.disabled=!matches.some(validPoint);save.disabled=!matches.length;
      count.textContent=matches.length+' / '+rows.length;
      list.replaceChildren();
      for(const r of matches){
        const b=action('',()=>event(r,matches,()=>group(rows,title,input.value)));
        b.append(node('span',r.event_time_hanoi?.replace('T',' ').split('+')[0]||'Thiếu giờ'),
          node('strong','M '+(r.magnitude??'—')),node('span',r.location_text||r.event_id));
        list.append(b);
      }
    };
    input.oninput();
  }
  return {event,group,close};
}
