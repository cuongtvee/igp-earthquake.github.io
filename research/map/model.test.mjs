import {test} from 'node:test';import assert from 'node:assert/strict';import {validPoint,filterRows,validateFilters,magnitudeStyle,safeUrl} from './model.mjs';
const rows=[{latitude:14,longitude:108,magnitude:2.6,depth_km:8,event_time_hanoi:'2026-05-11T05:34:18+07:00',location_text:'Măng Đen'},{latitude:null,longitude:null,magnitude:null,depth_km:null,location_text:'Kon Tum'}];
test('coordinates: null not zero, bounds and signed points',()=>{assert.equal(validPoint(rows[1]),false);assert.equal(validPoint({latitude:0,longitude:0}),true);assert.equal(validPoint({latitude:-12,longitude:-180}),true);assert.equal(validPoint({latitude:91,longitude:0}),false)});
test('local date inclusive',()=>assert.deepEqual(filterRows(rows,{from:'2026-05-11',to:'2026-05-11'}),[rows[0]]));
test('no filters retains unmapped',()=>assert.equal(filterRows(rows,{}).length,2));
test('numeric filters exclude missing',()=>assert.deepEqual(filterRows(rows,{minM:'0',maxM:'3',minD:'8',maxD:'8'}),[rows[0]]));
test('Vietnamese location search',()=>assert.deepEqual(filterRows(rows,{query:'mang den'}),[rows[0]]));
test('invalid ranges',()=>{assert.ok(validateFilters({minM:'4',maxM:'3'}));assert.ok(validateFilters({from:'2026-02-01',to:'2026-01-01'}));assert.equal(validateFilters({minM:'',maxM:'3'}),'')});
test('magnitude bands',()=>{assert.notEqual(magnitudeStyle(null).color,magnitudeStyle(0).color);assert.notEqual(magnitudeStyle(3).color,magnitudeStyle(2.9).color);assert.ok(magnitudeStyle(5).radius>magnitudeStyle(2).radius)});
test('safe provenance links',()=>{assert.equal(safeUrl('javascript:alert(1)'),null);assert.equal(safeUrl('https://igp-vast.vn/'),'https://igp-vast.vn/')});

test('missing filters preserve zero, work for nested records and combine with numeric bounds',()=>{
  const all = [{event_time_hanoi:'2025-12-15T12:30+07:00',magnitude:0,latitude:0,longitude:0,depth_km:0,risk_level:0},
    {magnitude:3,latitude:null,longitude:106}, {event_time_hanoi:'2023-07-01T09:10:33+07:00'}];
  const results=missing=>filterRows(all,{missing});
  assert.deepEqual(results('complete'),[all[0]]);
  assert.deepEqual(results('any'),all.slice(1));
  assert.deepEqual(results('event_time_hanoi'),[all[1]]);
  assert.deepEqual(results('seconds'),[all[0]]);
  assert.deepEqual(results('risk_level'),all.slice(1));
  assert.deepEqual(results('magnitude'),[all[2]]);
  assert.deepEqual(filterRows(all.map(event=>({event})),{missing:'coordinates',minM:2},a=>a.event),[{event:all[1]}]);
});
