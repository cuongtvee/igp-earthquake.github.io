import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dashboardRows} from './dashboard.mjs';
import {tableRows} from './catalog-table.mjs';
import {filterRows} from './model.mjs';

const events = [
  {event_id:'igp:1', item_id:'1', article_url:'https://igp-vast.vn/1', source_lines:[1,2],
   event_time_hanoi:'2026-01-01T00:05:06+07:00', magnitude:3.7, depth_km:8, location_text:'Măng Đen'},
  {event_id:'igp:2', item_id:'2', published_date:'2026-01-02', event_time_hanoi:null, magnitude:null}
];
const sources = [
  {item_id:1, event:{magnitude:7}, images:[{type:'epicenter_map'}],raw_text:'M=7'},
  {item_id:2, raw_text:'M=5'}, {item_id:3}
];

test('source articles supply evidence only, including when measurements are missing',()=>{
  const rows = dashboardRows(events,sources);
  assert.equal(rows.length,2);
  assert.deepEqual(rows[0].images,sources[0].images);
  assert.deepEqual(rows[0].source_lines,[1,2]);
  assert.deepEqual(tableRows(rows),tableRows(events));
  assert.deepEqual(tableRows(dashboardRows(events,[])),tableRows(events));
});

test('same Hanoi date, measurements and location filters on both pages',()=>{
  for (const filters of [{from:'2026-01-01'}, {minM:0}, {query:'mang den', maxD:8}, {maxM:2}]) {
    const rows = filterRows(dashboardRows(events,sources),filters,a=>a.event);
    assert.deepEqual(tableRows(rows),tableRows(filterRows(events,filters)));
  }
});

test('missing timestamps have deterministic Excel order across dashboard sorts',()=>{
  const rows = [{magnitude:3}, {magnitude:1}, {magnitude:null}];
  assert.deepEqual(tableRows(rows),tableRows(rows.slice().reverse()));
});
