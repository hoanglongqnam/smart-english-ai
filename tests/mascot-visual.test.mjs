import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/modules/mascot/mascot.module.css',import.meta.url),'utf8');
function rule(selector){
  const start=css.indexOf(selector+'{');
  assert.ok(start>=0,'Missing '+selector);
  return css.slice(start+selector.length+1,css.indexOf('}',start));
}
function color(selector,property){
  const value=rule(selector).match(new RegExp('(?:^|;)'+property+':(#[0-9a-f]{6})(?:!important)?(?:;|$)','i'))?.[1];
  assert.ok(value,'Missing color '+selector+' '+property);
  return value;
}
function luminance(hex){
  const values=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
  return values[0]*0.2126+values[1]*0.7152+values[2]*0.0722;
}
function contrast(a,b){
  const x=luminance(a),y=luminance(b);
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
}
test('mascot greeting and chat text have WCAG AA contrast on their own surfaces',()=>{
  const stops=rule('.bubble').match(/background:linear-gradient\([^)]*\)/)?.[0].match(/#[0-9a-f]{6}/gi);
  assert.equal(stops?.length,2);
  for(const bg of stops){
    assert.ok(contrast(color('.bubble','color'),bg)>=4.5);
    assert.ok(contrast(color('.bubble strong','color'),bg)>=4.5);
  }
  const guide=rule('.guide,.learner');
  const guideBg=guide.match(/background:(#[0-9a-f]{6})/i)?.[1];
  const guideFg=guide.match(/;color:(#[0-9a-f]{6})/i)?.[1];
  assert.ok(guideBg&&guideFg);
  assert.ok(contrast(guideFg,guideBg)>=4.5);
  assert.ok(contrast(color('.learner','color'),color('.learner','background'))>=4.5);
});
test('mascot motion remains optional and decorative layers do not intercept pointer input',()=>{
  const reduced=css.slice(css.indexOf('@media(prefers-reduced-motion:reduce)'));
  assert.match(reduced,/\.fallbackRobot/);
  assert.match(reduced,/\.energyAura/);
  assert.match(reduced,/animation:none/);
  for(const selector of ['.energyAura','.energySparkles'])assert.match(rule(selector),/pointer-events:none/);
});
