import fs from 'node:fs';import assert from 'node:assert/strict';
import {frequency,analyze} from './seismic.mjs';
const rows=JSON.parse(fs.readFileSync(process.argv[2]||'research/data/events.json'));
const t=performance.now();const a=analyze(rows);assert.equal(a.count,rows.length);assert.equal(a.frequency.n+a.frequency.excluded,rows.length);assert.equal(a.frequency.bins.reduce((s,x)=>s+x.count,0),a.frequency.n);assert.equal(a.intervals.gaps.length,Math.max(0,a.intervals.dated-1));assert.equal(a.comparison.reduce((s,x)=>s+x.count,0),rows.length);assert.equal(a.provenance.length,rows.length);assert.ok(Number.isFinite(a.energy.total));if(a.fit?.b!=null)assert.ok(a.fit.b>0);console.log(JSON.stringify({rows:rows.length,ms:Math.round(performance.now()-t),mc:a.autoMc,b:a.fit?.b??null}));
