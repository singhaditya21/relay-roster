'use strict';
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{
  const e=document.createElement(tag);
  if(text!==undefined)e.textContent=text;
  if(cls)e.className=cls;
  return e;
};
const initial=()=>({...sampleRoster(),start:20,title:'Cooling room',example:true});
let state=initial(), previous=[], notes='';
const clock=x=>String(Math.floor(x/2)%24).padStart(2,'0')+':'+(x%2?'30':'00');
const when=x=>clock(x+state.start)+(x+state.start>=48?' +1':'');
const span=(a,b)=>when(a)+'–'+when(b);
const hours=x=>String(x/2)+' h';
// Keep the agreed availability untouched until the coordinator confirms it.
function peopleInView(){
  const trial=state.preview;
  if(!trial)return state.people;
  return state.people.map((p,i)=>i===trial.person?{...p,[trial.key]:trial.time}:p);
}
const shiftTime=s=>s?span(s.from,s.to):'Off duty';
function options(el,min,max,val,format){
  el.replaceChildren();
  for(let i=min;i<=max;i++) el.add(new Option(format(i),String(i),false,i===val));
}
function commit(change,focus){
  previous.push(structuredClone(state));
  if(previous.length>30)previous.shift();
  state.example=false;
  change();
  render();
  if(focus)$(focus)?.focus({preventScroll:true});
}
function fillPeople(){
  const area=$('people'); area.replaceChildren();
  peopleInView().forEach((p,i)=>{
    const row=make('div',undefined,'person');
    const label=(caption,field)=>{
      const l=make('label',caption);l.append(field);row.append(l);
    };
    const who=make('input');
    who.type='text';who.id='volunteer'+i;who.value=p.name;who.maxLength=24;who.placeholder='Person '+(i+1);
    who.setAttribute('aria-label','Volunteer name '+(i+1));
    who.setAttribute('aria-describedby','volunteerHelp');
    who.oninput=()=>{
      if(who.value===p.name)return;
      if(!who.dataset.changed){
        previous.push(structuredClone(state));if(previous.length>30)previous.shift();
        who.dataset.changed='1';
      }
      p.name=who.value;state.example=false;draw();
    };
    who.onblur=()=>delete who.dataset.changed;
    label('Volunteer',who);
    for(const [caption,key,min,max,f] of [
      ['From','from',0,p.to-1,when],
      ['Until','to',p.from+1,Math.max(state.slots,p.to),when],
      ['Max shift','max',0,Math.max(state.slots,p.max),x=>x?hours(x):'Off duty']
    ]){
      const sel=make('select');sel.id=key+i;options(sel,min,max,p[key],f);
      sel.setAttribute('aria-label',caption+' for person '+(i+1));
      sel.onchange=()=>commit(()=>p[key]=Number(sel.value),sel.id);
      label(caption,sel);
    }
    const remove=make('button','×','remove');remove.setAttribute('aria-label','Remove person '+(i+1));
    remove.onclick=()=>commit(()=>state.people.splice(i,1),'add');
    row.append(remove);area.append(row);
  });
  if(!state.people.length)area.append(make('p','Add up to six volunteers to begin.'));
}
function bar(title,caption,getClass,detail){
  const row=make('div',undefined,'line');
  const label=make('div',undefined,'caption');label.append(make('b',title),make('small',caption));
  const grid=make('div',undefined,'grid');
  grid.style.gridTemplateColumns='repeat('+state.slots+',minmax(0,1fr))';
  for(let j=0;j<state.slots;j++){
    const c=make('span','',getClass(j));c.title=span(j,j+1)+' · '+detail(j);
    c.setAttribute('aria-hidden','true');grid.append(c);
  }
  row.append(label,grid);$('roster').append(row);return grid;
}
function draw(){
  const request=planningRoster({...state,people:peopleInView()});
  const {people}=request,labels=rosterLabels(people);
  const nameAt=i=>labels[i];
  const result=plan(request),{shifts,gaps,covered,required}=result;
  const trial=state.preview;
  $('undo').disabled=!trial&&!previous.length;$('notice').textContent='';
  $('kind').textContent=trial?'UNCONFIRMED PREVIEW':state.example?'SAMPLE ROSTER':'DRAFT ROSTER';
  $('privacy').textContent=(state.example?'Fictional example. ':'')+'Edits stay in this tab. Save a copy before closing.';
  $('name').textContent=state.title.trim()||'Volunteer shift';
  $('description').textContent=span(0,state.slots)+'   ·   '+state.need+' needed at a time   ·   '+people.length+' on roster';
  $('score').replaceChildren(make('b',covered+' / '+required),make('small',trial?'proposed half-hours':'half-hours filled'));
  $('roster').replaceChildren();
  const axis=bar('Local time','',()=>'',()=>'' );axis.className='axis';
  axis.replaceChildren();
  const ticks=Math.min(state.slots,innerWidth<600?3:6);
  for(let k=0;k<=ticks;k++){
    const idx=Math.round(k*state.slots/ticks);
    const tick=make('span',clock(state.start+idx));
    tick.style.left=String(idx*100/state.slots)+'%';
    axis.append(tick);
  }
  const lines=[$('name').textContent,$('description').textContent,
    trial?'UNCONFIRMED PREVIEW · Do not circulate as an agreed schedule.':'Draft · confirm shifts with everyone before use.',
    covered+' / '+required+' person half-hours '+(trial?'proposed':'filled'),''];
  people.forEach((p,i)=>{
    const s=shifts.find(v=>v.person===i);
    const time=p.from===p.to?'Off duty (outside event)':shiftTime(s);
    const cls=j=>s&&j>=s.from&&j<s.to?'on':p.max>0&&j>=p.from&&j<p.to?'free':'';
    bar(nameAt(i),time,cls,j=>nameAt(i)+' · '+({on:'Assigned',free:'Available'}[cls(j)]||'Unavailable'));
    lines.push(nameAt(i)+'   '+time);
  });
  const needed=j=>gaps.find(g=>j>=g.from&&j<g.to)?.missing||0;
  bar('Open time',hours(required-covered)+' to fill',j=>needed(j)?'gap':'ok',j=>needed(j)+' missing');
  const issue=gaps.map(g=>span(g.from,g.to)+' · '+g.missing+' more needed');
  const panel=$('next'); panel.replaceChildren();panel.classList.toggle('all',!gaps.length&&!trial);
  panel.append(make('p',trial?'AWAITING CONFIRMATION':gaps.length?'NEXT STEP':'READY TO REVIEW','eyebrow'));
  const missing=required-covered;
  const short=missing===1?'30 min short':String(missing/2)+' person-hour'+(missing===2?'':'s')+' short';
  panel.append(make('h2',gaps.length?short:trial?'Gap closed in preview':'All shifts covered'));
  if(!gaps.length&&!trial)panel.append(make('p','Confirm the proposed hours with each volunteer, then print or save the plan.'));
  for(const text of issue)panel.append(make('p',text,'issue'));
  const offer=trial||previewOptions(request,plan,result)[0];
  if(offer){
    const person=nameAt(offer.person);
    const q='Could '+person+(offer.key==='from'?' start at ':' stay until ')+when(offer.time)+'?';
    const changes=offer.changes.map(c=>nameAt(c.person)+' · '+shiftTime(c.before)+' → '+shiftTime(c.after));
    const warning=offer.lost.length?'Less coverage at '+offer.lost.map(t=>span(t,t+1)).join(', ')+'.':'';
    if(warning)changes.push(warning);
    if(trial){
      panel.append(make('p','Ask '+person+' to confirm the new availability. No one has been contacted.'));
      for(const line of changes)panel.append(make('p',line,'issue'));
      if(offer.changes.length>1)panel.append(make('p','Review every changed shift before sharing.'));
      lines.push('Changes awaiting review',...changes,'');
      const approve=make('button','I confirmed availability','try');
      approve.id='approve';
      approve.onclick=()=>{
        delete state.preview;
        commit(()=>state.people[trial.person][trial.key]=trial.time,'undo');
        $('notice').textContent='Availability updated. Confirm assigned shifts separately.';
      };
      const discard=make('button','Discard preview');
      discard.onclick=()=>{$('undo').click();$('try')?.focus({preventScroll:true});};
      panel.append(approve,discard);
    }else{
      panel.append(make('p',q,'question'),make('p','Adds '+(30*offer.gain)+' minutes of coverage within the shift limit.'));
      const others=offer.changes.length-1;
      if(others)panel.append(make('p','Also changes '+others+' other shift'+(others===1?'':'s')+'.'));
      if(warning)panel.append(make('p',warning,'issue'));
      const change=make('button','Try this change →','try');
      change.id='try';
      change.onclick=()=>{
        state.preview=offer;
        render();
        $('approve').focus({preventScroll:true});
      };
      panel.append(change,make('small','Preview only. No one is contacted.'));
    }
  }else if(gaps.length)panel.append(make('p','A single 30-minute extension won’t help. Check shift limits or ask another volunteer to cover the gap.'));
  const points=[...new Set(shifts.flatMap(s=>[s.from,s.to]))].sort((a,b)=>a-b);
  const handover=points.map(t=>{
    const arr=shifts.filter(s=>s.from===t).map(s=>nameAt(s.person));
    const dep=shifts.filter(s=>s.to===t).map(s=>nameAt(s.person));
    return when(t)+'   '+[arr.length?'Start '+arr.join(', '):'',dep.length?'Finish '+dep.join(', '):''].filter(Boolean).join('   ·   ');
  });
  $('notes').textContent=(trial?'Unconfirmed preview · check changed shifts before use.\n':'')+(handover.join('\n')||'No shifts assigned yet.');
  notes=lines.concat([''],issue.length?issue:[trial?'Coverage depends on confirmation.':'All shifts covered.'],['','Handover'],handover).join('\n')+'\n';
}
function render(){
  $('eventName').value=state.title;
  options($('start'),0,47,state.start,clock);options($('duration'),1,16,state.slots,hours);
  $('need').value=String(state.need);
  fillPeople();
  // Avoid mixing unrelated edits into a reversible one-change preview.
  for(const el of document.querySelectorAll('#settings input,#settings select,#people input,#people select,#people button')){
    el.disabled=!!state.preview;
  }
  $('setup').disabled=$('reset').disabled=!!state.preview;
  $('add').disabled=!!state.preview||state.people.length>=6;
  $('volunteerHelp').textContent=state.preview
    ?'Confirm or discard the preview to edit availability.'
    :'One continuous shift each. Set hours and a maximum shift to include a new volunteer.';
  draw();
}
window.matchMedia('(max-width:599px)').addEventListener('change',draw);
$('setup').onclick=()=>{const el=$('settings');el.hidden=!el.hidden;$('setup').setAttribute('aria-expanded',String(!el.hidden));$('setup').textContent=el.hidden?'Edit event':'Done';};
$('eventName').onchange=()=>commit(()=>state.title=$('eventName').value);
$('start').onchange=()=>commit(()=>state.start=Number($('start').value),'start');
$('need').onchange=()=>commit(()=>state.need=Number($('need').value),'need');
$('duration').onchange=()=>commit(()=>state.slots=Number($('duration').value),'duration');
$('add').onclick=()=>{
  commit(()=>state.people.push(newVolunteer(state.slots)));
  $('volunteer'+(state.people.length-1)).focus();
};
$('undo').onclick=()=>{
  if(state.preview)delete state.preview;
  else if(previous.length)state=previous.pop();
  render();
};
$('reset').onclick=()=>commit(()=>state=initial());
$('save').onclick=()=>{
  const a=make('a');a.href=URL.createObjectURL(new Blob([notes],{type:'text/plain;charset=utf-8'}));a.download=state.preview?'relay-roster-preview.txt':'relay-roster.txt';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('print').onclick=()=>window.print();
render();
