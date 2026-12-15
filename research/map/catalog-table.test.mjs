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

test('recovers raw magnitude only for unedited legacy articles',()=>{
  const article = {event:{magnitude:null},raw_text:'có độ lớn M = 3,7'};
  assert.equal(tableRows([article])[0][10],3.7);
  assert.equal(tableRows([article],()=>true)[0][10],null);
  article.event.magnitude = 0;
  assert.equal(tableRows([article])[0][10],0);
});
