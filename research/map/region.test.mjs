import test from 'node:test';
import assert from 'node:assert/strict';
import {polygon,contains,areaKm2,paddedBounds,parseList,readRegion,geoJSON} from './region.mjs';
const box=[[105,5],[115,5],[115,15],[105,15]];
const inside=(points,longitude,latitude)=>contains(points,{longitude,latitude});
test('closed rings, Excel paste and GeoJSON roundtrip',()=>{
  assert.deepEqual(polygon([...box,box[0]]),box);
  assert.deepEqual(parseList('105,5\n115\t5\n115 15\n105;15'),box);
  const region={name:'Nam Trung Bộ',points:box};
  assert.deepEqual(readRegion(geoJSON(region)),region);
  assert.throws(()=>readRegion({type:'Polygon',coordinates:[box,box]}));
});
test('boundary inclusive, concave, no null coordinate coercion',()=>{
  const ring=polygon([[0,0],[2,0],[2,2],[1,1],[0,2]]);
  assert.ok(inside(ring,0,0)&&inside(ring,1.5,1.5)&&inside(ring,1,.9));
  assert.ok(!inside(ring,1,1.5)&&!inside(ring,null,0)&&!inside(ring,3,1));
});
test('invalid coordinates, crossings, duplicates and overlapping edges',()=>{
  for (const ring of [box.slice(1,3),[...box,box[1]],[[0,0],[2,2],[0,2],[2,0]],[[0,0],[2,0],[1,0]],
    [[105,500],...box],[[NaN,4],...box]]) assert.throws(()=>polygon(ring));
});
test('12.5 percent padding on every side and spherical area',()=>{
  assert.deepEqual(paddedBounds(box),[103.75,3.75,116.25,16.25]);
  assert.ok(areaKm2(box)>1200000 && areaKm2(box)<1230000);
  assert.ok(Math.abs(areaKm2(box)-areaKm2(box.slice().reverse()))<1e-6);
});
