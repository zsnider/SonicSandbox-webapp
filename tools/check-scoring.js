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
