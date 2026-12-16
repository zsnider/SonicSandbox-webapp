// Prints every game's min/max multiplier and fails if EQ Match isn't the highest.
// Run from the repo root:  node tools/check-scoring.js
global.window={}; global.localStorage={getItem:()=>null};
require(require('path').join(__dirname,'..','scoring.js')); const S=window.ScoringEngine;
const prod=(o)=>Object.entries(o).reduce((acc,[k,vs])=>acc.flatMap(a=>vs.map(v=>({...a,[k]:v}))),[{}]);
const D3=['easy','medium','hard'], D4=['easy','medium','hard','pro','custom'];
const G={
 'eq-match':{gainThreshold:[10,8,6,4,2,0,-1],difficulty:[1,2,3]},
 'freq-quiz':{gainAmount:[12,9,6,4,3,2],numBands:[2,3,4,5,6,7,8,9],direction:['boost','both','cut']},
 'level-logic':{difficulty:['easy','medium','hard','expert'],direction:['up','both']},
 'quick-eq':{difficulty:D3,numBands:[1,2,3]},
 'signal-chain-architect':{difficulty:D3,chainLength:[2,3,4]},
 'compressor':{difficulty:D4,numParams:[1,2,3,4,5,6]},
 'reverb-master':{difficulty:D4,numParams:[1,2,3,4]},
 'distortion-master':{difficulty:D4,numParams:[1,2,3,4]},
 'delay-master':{difficulty:D3,numParams:[1,2,3]},
 'interval-master':{difficulty:['beginner','intermediate','advanced'],playback:['melodic','harmonic'],mode:['ascending','descending']},
 'scale-quiz':{difficulty:['beginner','intermediate','advanced'],direction:['ascending','both']},
 'chord-quiz':{difficulty:['beginner','intermediate','advanced']},
 'progression-detection':{difficulty:['beginner','intermediate','advanced']},
 'quick-compress':{tier:['easy','medium','hard','subtle']},
 'freq-hunter':{mode:['freq','pan','freqpan']},
 'spatial-specialist':{mode:['panning','width']},
 'staff-specialist':{mode:['notes','chords'],chordFilter:['major','both']},
 'scale-sight':{types:[['Major'],['Major','Natural Minor','Harmonic Minor','Melodic Minor']]},
};
const rows=Object.entries(G).map(([g,ax])=>{let best=null,min=1e9;for(const s of prod(ax)){const m=S.rawMultiplier(g,s);min=Math.min(min,m);if(!best||m>best.m)best={m,s};}return [g,min,best];}).sort((a,b)=>b[2].m-a[2].m);
for(const [g,min,b] of rows) console.log(g.padEnd(24),'min',min.toFixed(2),' max',b.m.toFixed(2),' ',JSON.stringify(b.s));
const top=rows[0][0]; if(top!=='eq-match'){console.log('FAIL: top is',top);process.exit(1);} 
console.log('OK: EQ Match is the highest, next is',rows[1][0],rows[1][2].m.toFixed(2));

// ── Ear Score tables (ear-score.js) must match the ladders and these maxima ──
{
  global.document={readyState:'complete',querySelectorAll:()=>[],addEventListener(){}};
  global.location={search:'',pathname:'/'}; window.addEventListener=()=>{};
  window.DemoKit={injectCSS(){},setAccentVars(){},esc:x=>x};
  require(require('path').join(__dirname,'..','dynamic.js'));
  require(require('path').join(__dirname,'..','ear-score.js'));
  const L=window.DynamicTraining.LADDERS, E=window.EarScore.GAMES, maxOf=Object.fromEntries(rows.map(([g,,b])=>[g,b.m]));
  let bad=0;
  for (const id of Object.keys(L)) if (!E.find(g=>g.id===id)) { console.log('FAIL: ear-score.js is missing',id); bad++; }
  for (const g of E) {
    if (!L[g.id]) { console.log('FAIL: no Dynamic ladder for',g.id); bad++; continue; }
    if (L[g.id].levels.length!==g.levels) { console.log(`FAIL: ${g.id} has ${L[g.id].levels.length} levels, ear-score.js says ${g.levels}`); bad++; }
    if (maxOf[g.id]!==undefined && Math.abs(maxOf[g.id]-g.weight)>0.01) { console.log(`FAIL: ${g.id} max ×${maxOf[g.id].toFixed(2)}, ear-score.js weight ${g.weight}`); bad++; }
  }
  if (bad) process.exit(1);
  console.log('OK: ear-score.js matches the Dynamic ladders and multiplier maxima');
}

// ── The leaderboard SQL must use the same Ear Score table ──
{
  const fs=require('fs'), path=require('path');
  const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20261216_leaderboards.sql'),'utf8');
  const block=sql.split('EAR_SCORE_WEIGHTS_START')[1].split('EAR_SCORE_WEIGHTS_END')[0];
  const rowsSql=[...block.matchAll(/\('([a-z-]+)',\s*(\d+),\s*([\d.]+)\)/g)].map(m=>({id:m[1],levels:+m[2],weight:+m[3]}));
  let bad=0;
  for (const g of window.EarScore.GAMES) {
    const r=rowsSql.find(x=>x.id===g.id);
    if (!r) { console.log('FAIL: leaderboard SQL is missing',g.id); bad++; continue; }
    if (r.levels!==g.levels || Math.abs(r.weight-g.weight)>1e-9) { console.log(`FAIL: leaderboard SQL ${g.id} = ${r.levels}/${r.weight}, ear-score.js = ${g.levels}/${g.weight}`); bad++; }
  }
  if (rowsSql.length!==window.EarScore.GAMES.length) { console.log('FAIL: leaderboard SQL has',rowsSql.length,'games'); bad++; }
  if (bad) process.exit(1);
  console.log('OK: leaderboard SQL matches ear-score.js');
}
