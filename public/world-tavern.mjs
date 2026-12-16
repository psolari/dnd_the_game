import { mix } from './world-mesh.mjs';
import { gridWidth } from './creature-size.mjs';
import { ease, tavernPose } from './tavern-motion.mjs';

const WOOD = [.28,.18,.13], BRASS = [.73,.55,.31], FELT = [.21,.32,.26];
const PAPER = [.91,.83,.67], CARD_BACK = [.32,.20,.28], INK = [.18,.20,.22], RED = [.65,.20,.22];
const DIE_COLORS = [[.91,.82,.66],[.32,.59,.55]];
const PIPS = [[], [[0,0]], [[-1,-1],[1,1]], [[-1,-1],[0,0],[1,1]], [[-1,-1],[1,1],[1,-1],[-1,1]],
  [[-1,-1],[1,1],[1,-1],[-1,1],[0,0]], [[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]];
const GLYPHS = {
  0:'111101101101111', 1:'010110010010111', 2:'111001111100111', 3:'111001111001111', 4:'101101111001001',
  5:'111100111001111', 6:'111100111101111', 7:'111001010010010', 8:'111101111101111', 9:'111101111001111',
  J:'001001001101111', Q:'111101101111001', K:'101101110101101', A:'010101111101101',
};

function at(basis, along, across, height) {
  const { x, y, z, dx, dz } = basis;
  return [x + along * dx - across * dz, y + height, z + along * dz + across * dx];
}

export function tavernBlocking(scene, actors) {
  const pair = scene.game.players.map(row => actors.get(row.actorId));
  if (pair.some(entry => !entry || !entry.visible || entry.visual.moving || entry.visual.climb
    || entry.actor.hidden || entry.actor.stealth || entry.actor.lyingDown || entry.actor.hp <= 0 || entry.visual.airborne)) return null;
  const [one,two] = pair.map(entry => entry.visual);
  const dx = two.x - one.x, dz = two.z - one.z;
  const distance = Math.hypot(dx,dz);
  const reach = pair.reduce((sum, entry) => sum + (gridWidth(entry.actor) - 1) / 2, 3.08);
  if (distance < .25 || Math.max(Math.abs(dx),Math.abs(dz)) > reach || Math.abs(one.floor-two.floor) > 1) return null;
  const basis = { x:(one.x+two.x)/2, y:Math.max(one.floor,two.floor)+.058, z:(one.z+two.z)/2, dx:dx/distance, dz:dz/distance };
  const performances = pair.map(({ actor, visual }, index) => {
    const cue = tavernPose(scene, actor.id);
    const facing = Math.atan2(index ? -dx : dx, index ? dz : -dz);
    const angle = Math.atan2(Math.sin(facing-visual.yaw), Math.cos(facing-visual.yaw));
    const elapsed = Math.min(scene.startAge, scene.resultAge);
    const turn = scene.reducedMotion ? 1 : ease(elapsed / 350) * scene.strength;
    return { ...cue, actorId:actor.id, yaw:visual.yaw+angle*turn };
  });
  if (scene.game.type === 'arm-wrestling' && distance <= 2.10 && Math.abs(one.floor-two.floor) < .1) {
    const [cue] = performances;
    const result = scene.round ? scene.round.winner : null;
    const direction = result ? (result === pair[0].actor.id ? -1 : 1) : 0;
    const settle = cue.settle ?? 0;
    const shared = at(basis, direction*settle*.24 + (cue.shake??0), .07, .82-settle*.22);
    for (const cue of performances) if (cue.grip) cue.clasp = { point:shared, blend:cue.grip };
  }
  return { ...scene, pair, basis, performances };
}

function rollTransform(center, yaw, pitch = 0) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return (x,y,z) => {
    const depth = y*sp+z*cp;
    return [center[0]+x*cos-depth*sin,center[1]+y*cp-z*sp,center[2]+x*sin+depth*cos];
  };
}

function die(mesh, center, face, index, size = .126, yaw = 0, pitch = 0) {
  const transform = rollTransform(center,yaw,pitch);
  mesh.box(0,-size/2,0,size,size,size,DIE_COLORS[index],0,transform);
  for (const [x,z] of PIPS[face] ?? []) {
    mesh.box(x*size*.25,size*.502,z*size*.25,size*.12,.002,size*.12,index?PAPER:INK,0,transform);
  }
}

function card(mesh, center, information, yaw, flip = 0, scale = 1) {
  const point = rollTransform(center,yaw,flip);
  const box=(x,y,z,w,h,d,tint)=>mesh.box(x*scale,y*scale,z*scale,w*scale,h*scale,d*scale,tint,0,point);
  const back = !information || Math.cos(flip) < 0;
  box(0,0,0,.198,.011,.282,PAPER);
  if (back) {
    const y = Math.cos(flip)<0 ? -.002 : .012;
    box(0,y,0,.169,.002,.251,CARD_BACK);
    box(0,y+.003,0,.061,.002,.061,BRASS);
    box(0,y+.006,0,.033,.002,.033,CARD_BACK);
    return;
  }
  const red = ['Hearts','Diamonds'].includes(information.suit);
  const ink = red ? RED : INK;
  const rank = ({11:'J',12:'Q',13:'K',14:'A'})[information.rank] ?? String(information.rank);
  for (const [index, digit] of [...rank].entries()) {
    for (const [pixel, enabled] of [...(GLYPHS[digit] ?? '')].entries()) {
      if (enabled==='1') box(-.065+index*.037+(pixel%3)*.010,.014,-.112+Math.floor(pixel/3)*.011,.009,.002,.010,ink);
    }
  }
  const [a,b,c,d] = [[0,-.048],[.042,0],[0,.06],[-.042,0]].map(([x,z])=>point(x*scale,.014,z*scale));
  mesh.quad(a,b,c,d,ink);
  if (information.suit==='Hearts' || information.suit==='Clubs') {
    box(-.025,.016,-.028,.038,.002,.043,ink);
    box(.025,.016,-.028,.038,.002,.043,ink);
  }
  if (!red) box(0,.016,.052,.018,.002,.038,ink);
}

export function drawTavernProps(mesh, stage, anchors) {
  const { basis, game, round, reducedMotion:reduced } = stage;
  const age = reduced ? 1770 : stage.resultAge;
  if (game.type==='dice'||game.type==='cards') {
    const trayYaw = Math.atan2(basis.dz,basis.dx);
    mesh.box(basis.x,basis.y,basis.z,.84,.038,.60,WOOD,trayYaw);
    mesh.box(basis.x,basis.y+.039,basis.z,.77,.008,.53,FELT,trayYaw);
    for (const side of [-1,1]) {
      mesh.box(...at(basis,0,side*.277,.033),.80,.019,.026,BRASS,trayYaw);
    }

    for (const [index, cue] of stage.performances.entries()) {
      const side = index ? 1 : -1;
      const hand = anchors.get(cue.actorId)?.hand;
      if (hand && cue.handProp==='dice') {
        const time = round ? age : stage.time - (stage.plays[cue.actorId] ?? 0);
        const pickUp = reduced ? 1 : ease(time / 270);
        for (const offset of [-.054,.054]) {
          const rest = at(basis,side*.22,offset*1.8,.113);
          const held = [hand[0]+offset,hand[1]+.061,hand[2]];
          die(mesh,rest.map((value,i)=>mix(value,held[i],pickUp)),null,index,mix(.126,.089,pickUp),-cue.yaw,.19*pickUp);
        }
      } else if (!round && game.type==='dice') {
        for (const offset of [-.10,.10]) die(mesh,at(basis,side*.22,offset,.113),null,index,.126,trayYaw);
      } else if (hand && cue.handProp==='hand' && (reduced || stage.startAge > 730)) {
        for(const offset of [-1,0,1]) card(mesh,[hand[0]+offset*.034,hand[1]+.11,hand[2]],null,offset*.25-cue.yaw,1.04,.74);
      } else if (hand && cue.handProp==='card') {
        const location = stage.reducedMotion ? 1 : ease((stage.time-(stage.plays[cue.actorId]??0))/500);
        const placed = at(basis,side*.22,0,.052);
        card(mesh,hand.map((value,i)=>mix(value,placed[i],location)),null,trayYaw+index*Math.PI,(1-location)*.72);
      }

      if (round && game.type==='dice' && age>=860) {
        const toss = ease((age-860)/800);
        for (let second=0; second<2; second++) {
          const settle = at(basis,side*.205,(second-.5)*.205,.113);
          const launch = hand ?? at(basis,side*.58,0,.46);
          const position=settle.map((value,i)=>mix(launch[i],value,toss));
          position[1] += Math.sin(Math.PI*toss)*.37;
          const face = toss>=.999 ? round.dice?.[index]?.[second] : undefined;
          die(mesh,position,face,index,.126,trayYaw + second*.40 + (reduced?0:toss*8),reduced?0:toss*(1-toss)*18);
        }
      }
      if (round && game.type==='cards') {
        const play = ease(age/620);
        const placed = at(basis,side*.22,0,.059);
        const start = hand ?? at(basis,side*.56,0,.46);
        const faceUp = age >= 1010 ? round.cards?.[index] : undefined;
        const flip = age>850 && age<1170 && !reduced ? Math.sin(Math.PI*(age-850)/320)*1.57 : 0;
        const position = placed.map((value,i)=>mix(start[i],value,play));
        position[1]+=Math.sin(Math.PI*play)*.14+Math.sin(flip)*.11;
        card(mesh,position,faceUp,trayYaw+index*Math.PI,flip);
      }
    }
    if (!round && game.type==='cards') {
      const deal = reduced ? 1 : ease(stage.startAge/950);
      if (deal<1) {
        for (const [index,cue] of stage.performances.entries()) {
          const from=at(basis,0,0,.073);
          const hand=anchors.get(cue.actorId)?.hand??from;
          const progress=ease(deal*1.34-index*.21);
          card(mesh,from.map((value,i)=>mix(value,hand[i],progress)),null,trayYaw,progress*.8,.85);
        }
      } else card(mesh,at(basis,0,0,.053),null,trayYaw,.0,.76);
    }
  }

  const resultAt = { dice:1630,cards:1170,'arm-wrestling':2470,drinking:2350 }[game.type];
  if (!round || (!reduced&&stage.resultAge<resultAt)) return;
  const winner = round.round===3 && game.status==='complete' ? game.winner : round.winner;
  for (const { actor, visual } of stage.pair) {
    const tint = winner === null ? [.52,.70,.72] : winner===actor.id ? [.91,.73,.38] : [.55,.42,.37];
    const radius = .38+gridWidth(actor)*.13;
    mesh.ring(visual.x,visual.groundFloor+.093,visual.z,radius,.042,[...tint,.81*stage.strength],30);
    mesh.ring(visual.x,visual.groundFloor+.096,visual.z,radius-.082,.014,[...tint,.57*stage.strength],30);
  }
}
