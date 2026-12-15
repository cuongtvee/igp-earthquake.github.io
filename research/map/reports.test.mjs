import test from 'node:test';
import assert from 'node:assert/strict';
import {names,reportData} from './report-data.mjs';

const point={event_id:'a',latitude:14,longitude:108,magnitude:3,depth_km:0,
  event_time_utc:'2025-12-31T17:00:00Z',event_time_hanoi:'2026-01-01T00:00:00+07:00'};
const rows=[point,{...point,event_id:'b',magnitude:null,depth_km:null,event_time_utc:null,event_time_hanoi:null},
  {...point,event_id:'c',latitude:null}];

test('All 14 chart sheets handle empty inputs and incomplete records',()=>{
  const charts=Object.keys(names).slice(3);
  assert.equal(charts.length,14);
  for(const key of charts){
    assert.equal(reportData(key,[]).used,0,key);
    const report=reportData(key,rows);
    assert.equal(report.total,3);
    for(const row of report.data){
      assert.equal(row.length,report.headers.length,key);
      assert.ok(row.every(x=>typeof x!=='number'||Number.isFinite(x)),key);
    }
  }
});
test('Grid, weighted heatmap and depth use only required fields',()=>{
  const [cell]=reportData('Grid',rows).data;
  assert.equal(cell[6],2);
  assert.equal(cell[7],2/cell[5]);
  assert.equal(reportData('Heatmap',rows,{weight:'m'}).used,1);
  assert.equal(reportData('Depth',rows).used,1);
  assert.equal(reportData('DepthTime',rows).used,2);
});
test('Hanoi quarter rollover, empty bins and missing dates',()=>{
  const report=reportData('Frequency',rows,{grain:'quarter'},{from:'2025-10-01',to:'2026-04-01'});
  assert.deepEqual(report.data,[['2025-Q4',0,0],['2026-Q1',2,2],['2026-Q2',0,2]]);
});
