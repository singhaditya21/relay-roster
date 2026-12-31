const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sampleRoster,requestOptions}=require('./scenarios');
const {plan}=require('./engine');
test('the one request that closes the gap keeps the duty cap and original intact',()=>{
  const s=sampleRoster();
  assert.deepEqual(requestOptions(s,plan),[{person:3,key:'from',time:6,gain:1}]);
  assert.deepEqual(s,sampleRoster());
  s.people[3].from=6;
  assert.deepEqual(requestOptions(s,plan),[]);
  assert.equal(plan(s).covered,24);
});
test('does not override a cap or invent a volunteer',()=>{
  const s=sampleRoster();s.people[3].max=5;
  assert.deepEqual(requestOptions(s,plan),[]);
  s.people=[];assert.deepEqual(requestOptions(s,plan),[]);
});
