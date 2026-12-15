import assert from 'node:assert/strict';
import test from 'node:test';
import { createTavernTimeline, tavernPose } from '../public/tavern-motion.mjs';
import { drawTavernProps, tavernBlocking } from '../public/world-tavern.mjs';
import { actorMesh } from '../public/world-terrain.mjs';
import { Mesh } from '../public/world-mesh.mjs';

const players = [{ actorId:'a' }, { actorId:'b' }];
const dice = { round:1, resolvedAt:1150, winner:'a', dice:[[6,4],[1,1]] };
const cards = { round:1, resolvedAt:1150, winner:'b', cards:[{rank:9,suit:'Hearts'},{rank:14,suit:'Spades'}] };
const game = (type, status='active', extra={}) => ({
  id:type, mapId:'inn', type, status, players, rounds:[], playedIds:[], round:1,
  motion:{startedAt:1100,playedAt:{}}, ...extra,
});

function participants() {
  return new Map(players.map(({actorId},index)=>[actorId,{
    actor:{id:actorId,kind:'player',hp:10,size:'Medium',ancestryId:'human'},
    visual:{ x:4.5, z:4.5+index, floor:0, groundFloor:0, yaw:0, gait:0, phase:0 }, visible:true,
  }]));
}

function timeline(accepted) {
  const result=createTavernTimeline();
  result.update([], 'inn', 1000);
  result.update([accepted], 'inn', 1160);
  return result;
}

test('dice and cards draw real transient meshes after mutual commit and queue fast rounds once', () => {
  for (const [type, round] of [['dice',dice],['cards',cards]]) {
    const start=game(type,'active',{rounds:[round],round:2});
    const sequence=timeline(start);
    const first=sequence.frame(1560,false)[0];
    assert.equal(first.round.round,1);
    const stage=tavernBlocking(first,participants());
    assert.equal(stage.performances.length,2);
    const mesh=new Mesh();
    drawTavernProps(mesh,stage,new Map());
    assert.ok(mesh.values.length>100);
    const final=game(type,'active',{rounds:[round,{...round,round:2,resolvedAt:1580}],round:3});
    sequence.update([final],'inn',1590);
    assert.equal(sequence.frame(1600,false)[0].round.round,1);
    const second=type==='dice'?3810:3660;
    assert.equal(sequence.frame(second,false)[0].round.round,2);
    sequence.update([final],'inn',second+700);
    assert.equal(sequence.frame(second+900,false)[0].round.round,2);
    assert.equal(sequence.frame(second+3000,false)[0].round,null);
  }
});

test('the card hold only uses backs, and cancellation, reconnect and scene changes clear transient play', () => {
  const hidden=game('cards','active',{playedIds:['a'],motion:{startedAt:1100,playedAt:{a:1120}}});
  const live=timeline(hidden);
  const open=live.frame(1430,false)[0];
  assert.equal(tavernPose(open,'a').handProp,'card');
  assert.equal(tavernPose(open,'b').handProp,'hand');
  assert.equal(open.round,null);
  live.update([game('cards','cancelled')],'inn',1450);
  assert.deepEqual(live.frame(1455,false),[]);

  const reconnect=createTavernTimeline();
  const resolved=game('cards','complete',{rounds:[cards]});
  reconnect.update([resolved],'inn',cards.resolvedAt);
  reconnect.update([resolved],'inn',cards.resolvedAt);
  assert.deepEqual(reconnect.frame(1500,false),[],'same-timestamp rerenders do not replay a committed result');
  live.update([resolved],'cellar',1460);
  assert.deepEqual(live.frame(1465,false),[]);
});

test('wrestling connects the wrists and releases them for distinct win, loss and draw poses', () => {
  const contest=game('arm-wrestling','complete',{rounds:[{round:1,resolvedAt:1150,winner:'a'}]});
  const seq=timeline(contest);
  const stage=tavernBlocking(seq.frame(2230,false)[0],participants());
  assert.deepEqual(stage.performances[0].clasp.point,stage.performances[1].clasp.point);
  const model=(id, performance)=>{
    const {actor,visual}=participants().get(id);
    return actorMesh(new Mesh(),actor,visual,{tavern:performance,emote:performance.gesture});
  };
  assert.deepEqual(model('a',stage.performances[0]).hand,model('b',stage.performances[1]).hand);
  const release=seq.frame(4340,false)[0];
  assert.ok(tavernPose(release,'a').gesture.right[1]>tavernPose(release,'b').gesture.right[1]);
  const draw=timeline({...contest,rounds:[{...contest.rounds[0],winner:null}]});
  assert.deepEqual(tavernPose(draw.frame(4000,false)[0],'a').gesture,tavernPose(draw.frame(4000,false)[0],'b').gesture);
});

test('drinking raises, tilts and lowers tankards and has a stationary reduced-motion pose', () => {
  const contest=game('drinking','complete',{rounds:[{round:1,resolvedAt:1150,winner:'b'}]});
  const seq=timeline(contest);
  assert.equal(tavernPose(seq.frame(1450,false)[0],'a').drink.tilt,0);
  const sipping=tavernPose(seq.frame(2400,false)[0],'a');
  assert.ok(sipping.drink.tilt>1);
  assert.equal(tavernPose(seq.frame(3770,false)[0],'a').drink,undefined);
  assert.deepEqual(tavernPose(seq.frame(1550,true)[0],'a'),tavernPose(seq.frame(2310,true)[0],'a'));
  const poses=participants();
  poses.get('b').visible=false;
  assert.equal(tavernBlocking(seq.frame(2200,false)[0],poses),null);
  poses.get('b').visible=true;
  poses.get('b').visual.moving=true;
  assert.equal(tavernBlocking(seq.frame(2200,false)[0],poses),null);
});
