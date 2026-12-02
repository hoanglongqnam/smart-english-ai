// Presentation-only original synthetic dialogue. No identity, score, reward or evidence.
import {validateWorld,moveWorld,HOI_AN_LAB} from './world-contract.mjs';
const world=validateWorld(HOI_AN_LAB);
const guides=Object.freeze({
 'town-square':Object.freeze({name:'Mai — Town guide',greeting:'Hello! Welcome to the town square.',reply:'The lantern street is next to the square.'}),
 'lantern-street':Object.freeze({name:'An — Lantern maker',greeting:'Hello! Would you like to see the lanterns?',reply:'You can visit the riverside from here.'}),
 'riverside':Object.freeze({name:'Linh — Riverside guide',greeting:'Welcome to the riverside!',reply:'The town square is nearby.'})
});
const validLocation=id=>typeof id==='string'&&world.locations.some(l=>l.id===id)&&Object.hasOwn(guides,id);
const fail=()=>{throw new TypeError('invalid world interaction');};
export function initialWorldInteraction(){return {locationId:world.startId,camera:'overview',dialogue:'closed'};}
function validState(s){
 if(!s||typeof s!=='object'||Object.keys(s).length!==3||!['locationId','camera','dialogue'].every(k=>Object.hasOwn(s,k))||!validLocation(s.locationId)||!['overview','street'].includes(s.camera)||!['closed','greeting','directions'].includes(s.dialogue))fail();
}
export function transitionWorld(s,a){
 validState(s);
 if(!a||typeof a!=='object'||!Object.hasOwn(a,'type'))fail();
 const bare=Object.keys(a).length===1;
 switch(a.type){
 case 'move':
  if(Object.keys(a).length!==2||!Object.hasOwn(a,'destinationId'))fail();
  return {...s,locationId:moveWorld(world,s.locationId,a.destinationId),dialogue:'closed'};
 case 'reset':
  if(!bare)fail();
  return initialWorldInteraction();
 case 'camera':
  if(Object.keys(a).length!==2||!Object.hasOwn(a,'preset')||!['overview','street'].includes(a.preset))fail();
  return {...s,camera:a.preset};
 case 'talk':
  if(!bare||s.dialogue!=='closed')fail();
  return {...s,dialogue:'greeting'};
 case 'directions':
  if(!bare||s.dialogue!=='greeting')fail();
  return {...s,dialogue:'directions'};
 case 'close':
  if(!bare||s.dialogue==='closed')fail();
  return {...s,dialogue:'closed'};
 default:fail();
 }
}
export function worldGuide(s){
 validState(s);
 const guide=guides[s.locationId];
 return {name:guide.name,line:s.dialogue==='closed'?null:s.dialogue==='greeting'?guide.greeting:guide.reply};
}
export function worldCamera(s){
 validState(s);
 const l=world.locations.find(l=>l.id===s.locationId);
 return s.camera==='overview'?{position:[9,10,12],target:[0,0,0]}:{position:[l.x+2,2.4,l.z+3],target:[l.x,0.8,l.z]};
}
