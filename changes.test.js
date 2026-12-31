'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sampleRoster,newVolunteer,planningRoster,requestOptions,previewOptions,rosterLabels}=require('./scenarios');
const {plan}=require('./engine');

test('same coverage gain prefers leaving the other volunteer in place',()=>{
  const roster={slots:5,need:1,people:[
    {name:'A',from:0,to:5,max:2},{name:'B',from:1,to:4,max:4}
  ]};
  assert.deepEqual(requestOptions(roster,plan)[0],{person:1,key:'to',time:5,gain:1});
});

test('avoid moving a shortfall to a previously covered time',()=>{
  const roster={slots:7,need:2,people:[
    {name:'A',from:3,to:6,max:3},{name:'B',from:2,to:6,max:2},
    {name:'C',from:0,to:5,max:6}
  ]};
  assert.deepEqual(requestOptions(roster,plan)[0],{person:1,key:'to',time:7,gain:1});
  const offers=previewOptions(roster,plan);
  assert.equal(offers[0].lost.length,0);
  assert.deepEqual(offers.find(m=>m.person===0).lost,[5]);
});

test('explain the complete shift change when the planner also moves someone else',()=>{
  const roster={slots:6,need:1,people:[
    {name:'A',from:1,to:4,max:5},{name:'B',from:2,to:6,max:5}
  ]};
  const [offer]=previewOptions(roster,plan);
  assert.deepEqual(offer.changes.map(c=>[c.person,c.before?.from,c.before?.to,c.after?.from,c.after?.to]),
    [[0,1,4,0,3],[1,4,6,3,6]]);
  assert.equal(offer.gain,1);
});

test('the sample only changes Ravi, with no edits to the input',()=>{
  const input=sampleRoster();
  const [offer]=previewOptions(input,plan);
  assert.deepEqual(offer.changes,[{person:3,before:{person:3,from:7,to:12},after:{person:3,from:6,to:12}}]);
  assert.deepEqual(input,sampleRoster());
});

test('distinguish repeated names and placeholders without renaming the roster',()=>{
  const input=[{name:'Sam'},{name:' sam '},{name:'[1] Sam'},{name:''},{name:'Person 4'}];
  assert.deepEqual(rosterLabels(input),['[1] Sam','[2] sam','[3] [1] Sam','[4] Person 4','[5] Person 4']);
  assert.deepEqual(rosterLabels(sampleRoster().people),['Maya','Dev','Noor','Ravi']);
});

test('adding a volunteer leaves coverage unchanged until a shift limit is set',()=>{
  const roster=sampleRoster();
  const person=newVolunteer(roster.slots);
  roster.people.push(person);
  const before=plan(roster);
  assert.equal(before.covered,23);
  assert.equal(before.shifts.some(s=>s.person===4),false);
  assert.deepEqual(requestOptions(roster,plan),requestOptions(sampleRoster(),plan));
  Object.assign(person,{name:'Anu',from:6,to:7});
  assert.deepEqual(plan(roster),before);
  person.max=1;
  assert.equal(plan(roster).covered,24);
});

test('shorter events preserve volunteers, original windows and maximum shifts',()=>{
  const roster=sampleRoster();
  const original=structuredClone(roster);
  for(const slots of [8,6,1,12]){
    const request=planningRoster({...roster,slots});
    assert.equal(request.people.length,4);
    assert.deepEqual(request.people.map(p=>p.name),original.people.map(p=>p.name));
    assert.deepEqual(roster,original);
    if(slots<=6){
      assert.equal(request.people[3].from,slots);
      assert.equal(request.people[3].to,slots);
      assert.equal(plan(request).covered,slots*2);
      assert.deepEqual(requestOptions(request,plan),[]);
    }else{
      assert.equal(plan(request).covered,slots*2-1);
      assert.deepEqual(requestOptions(request,plan),[{person:3,key:'from',time:6,gain:1}]);
    }
  }
  assert.deepEqual(planningRoster(roster),original);
});

test('each proposed change has the advertised gain after adjusting event duration',()=>{
  // Replay the same 80 rosters across all sixteen event durations.
  let seed=173;
  const rand=n=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed%n;
  };
  let previews=0;
  for(let i=0;i<80;i++){
    const need=1+rand(2),n=i%7;
    const people=Array.from({length:n},(_,person)=>{
      const from=rand(16);
      return {name:person%2?'Alex':'',from,to:from+1+rand(16-from),max:rand(17)};
    });
    const saved=structuredClone(people);
    for(let slots=1;slots<=16;slots++){
      const state={need,people,slots};
      const active=planningRoster(state),actual=plan(active);
      for(const shift of actual.shifts){
        const p=people[shift.person];
        assert.ok(p.from<=shift.from && shift.to<=p.to && shift.to<=slots && shift.to-shift.from<=p.max);
      }
      if(n<6){
        const extra={...state,people:[...people,newVolunteer(slots)]};
        assert.deepEqual(plan(planningRoster(extra)),actual);
      }
      for(const offer of previewOptions(active,plan,actual)){
        const accepted=structuredClone(state);
        accepted.people[offer.person][offer.key]=offer.time;
        const after=plan(planningRoster(accepted));
        assert.equal(after.covered,actual.covered+offer.gain);
        assert.ok(people[offer.person].max>0);
        previews++;
      }
      assert.deepEqual(people,saved);
    }
  }
  assert.ok(previews>=1000,'exercise at least a thousand proposed changes');
});
