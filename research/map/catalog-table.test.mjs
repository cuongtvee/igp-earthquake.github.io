import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tableRows} from './catalog-table.mjs';

test('preserves Hanoi wall time, converts UTC and sorts the entire selection',()=>{
  const records = [
    {event_time_utc:'2025-12-31T18:00:00Z',magnitude:0},
    {event:{event_time_hanoi:'2025-12-31T22:32:33.125+00:00',latitude:9.74,longitude:108.027,depth_km:14.9,magnitude:3.2}},
    {published_date:'2024-01-01',depth_km:0}
  ];
  assert.deepEqual(tableRows(records),[
    [1,2025,12,31,22,32,33.125,9.74,108.027,14.9,3.2],
    [2,2026,1,1,1,0,0,null,null,null,0],
    [3,null,null,null,null,null,null,null,null,0,null]
  ]);
  assert.equal(records[0].magnitude,0);
});

test('numbers beyond the first page and handles empty results',()=>{
  assert.deepEqual(tableRows([]),[]);
  assert.equal(tableRows(Array(120).fill({}))[119][0],120);
});

test('source column follows sorted records, keeps the default layout and excludes unsafe links',()=>{
  const rows = [
    {event_time_utc:'2026-01-02T00:00:00Z',article_url:'https://igp-vast.vn/item/2'},
    {event_time_utc:'2026-01-01T00:00:00Z',article_url:'http://igp-vast.vn/item/1'},
    {article_url:'javascript:alert(1)'}, {}
  ];
  const linked = tableRows(rows,undefined,true);
  assert.deepEqual(linked.map(row=>row[11]),[rows[1].article_url,rows[0].article_url,null,null]);
  assert.deepEqual(linked.map(row=>row.slice(0,11)),tableRows(rows));
});

test('recovers raw magnitude only for unedited legacy articles',()=>{
  const article = {event:{magnitude:null},raw_text:'có độ lớn M = 3,7'};
  assert.equal(tableRows([article])[0][10],3.7);
  assert.equal(tableRows([article],()=>true)[0][10],null);
  article.event.magnitude = 0;
  assert.equal(tableRows([article])[0][10],0);
});

test('compact worksheet is newest first, preserves minute precision, and puts unknown dates last',()=>{
  const rows=tableRows([{}, {event_time_hanoi:'2026-01-02T01:02+07:00'},
    {event_time_hanoi:'2026-12-14T17:18:24+07:00',latitude:14.781,longitude:108.304,depth_km:8.1,magnitude:2.6,article_url:'https://igp-vast.vn/item/1'}],undefined,true,true);
  assert.deepEqual(rows[0],[1,'2026/12/14','17:18:24',14.781,108.304,8.1,2.6,'M','https://igp-vast.vn/item/1']);
  assert.equal(rows[1][2],'01:02');
  assert.equal(rows[2][1],null);
});
