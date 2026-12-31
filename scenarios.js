'use strict';
function sampleRoster(){
  return {slots:12,need:2,people:[
    {name:'Maya',from:0,to:6,max:6},{name:'Dev',from:0,to:6,max:6},
    {name:'Noor',from:6,to:12,max:6},{name:'Ravi',from:7,to:12,max:6}
  ]};
}

// A new row is a draft until the coordinator selects a positive shift limit.
function newVolunteer(slots) {
  return {name:'',from:0,to:slots,max:0};
}

// Keep the entered windows intact. Clip only the solver's copy, retaining the
// roster indices even for people whose entire window falls after closing.
function planningRoster({people,slots,need}) {
  return {slots,need,people:people.map(p=>({
    ...p,from:Math.min(p.from,slots),to:Math.min(p.to,slots),max:Math.min(p.max,slots)
  }))};
}

// The solver identifies volunteers by roster index. Keep this distinction in
// print and handovers too, even if an entered name collides with a fallback.
function rosterLabels(people) {
  const names=people.map((p,i)=>p.name.trim()||'Person '+(i+1));
  const keys=names.map(s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' '));
  return new Set(keys).size===keys.length ? names : names.map((s,i)=>'['+(i+1)+'] '+s);
}

// Extending someone's availability can move several assignments. Compare
// the schedules, including off-duty transitions and slots losing coverage.
function previewOptions(input,solve,current=solve(input)) {
  const moves=[];
  if(current.covered===current.required) return moves;
  const missing=(result,t)=>result.gaps.find(g=>t>=g.from&&t<g.to)?.missing||0;
  for(let i=0;i<input.people.length;i++) {
    const p=input.people[i];
    if(!p.max||p.from===p.to) continue;
    for(const [key,step] of [['from',-1],['to',1]]) {
      const time=p[key]+step;
      if(time<0||time>input.slots) continue;
      const people=input.people.map((v,j)=>j===i?{...v,[key]:time}:v);
      const changed=solve({...input,people});
      const gain=changed.covered-current.covered;
      if(gain<=0) continue;
      const changes=[],lost=[];
      for(let person=0;person<people.length;person++) {
        const before=current.shifts.find(s=>s.person===person);
        const after=changed.shifts.find(s=>s.person===person);
        if(before?.from!==after?.from||before?.to!==after?.to) changes.push({person,before,after});
      }
      for(let t=0;t<input.slots;t++) {
        if(missing(changed,t)>missing(current,t)) lost.push(t);
      }
      moves.push({person:i,key,time,gain,changes,lost});
    }
  }
  return moves.sort((a,b)=>b.gain-a.gain || a.lost.length-b.lost.length || a.changes.length-b.changes.length);
}
function requestOptions(input,solve) {
  return previewOptions(input,solve).map(({person,key,time,gain})=>({person,key,time,gain}));
}
if(typeof module!=='undefined') module.exports={sampleRoster,newVolunteer,planningRoster,requestOptions,previewOptions,rosterLabels};
