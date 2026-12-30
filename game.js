import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

window.THREE = THREE;
const $ = s => document.querySelector(s);

let carried=[], keyState={}, messageTimer;
let inGame=false, paused=false, firstPerson=false;
let selectedMode='standard', selection='single', multiplayerCode='', playerName='SUBJECT 0001';
let hangoutType='peaceful', playerHealth=100, playerSpeed=4.5, sectorNow=1;
let crystalCount=0, bossSpawned=false, gameClock=0, boostTimer=0;
let swingTime=0, jumpVelocity=0, yaw=0, pitch=0, damageCooldown=0;

const world=$('#world');
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x101715);
scene.fog=new THREE.FogExp2(0x101715,.023);
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.1,180);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
world.appendChild(renderer.domElement);

const hemi=new THREE.HemisphereLight(0xaed1c7,0x18201c,1.15); scene.add(hemi);
const keyLight=new THREE.DirectionalLight(0xcde1d3,1.8); keyLight.position.set(8,18,10); keyLight.castShadow=true; scene.add(keyLight);

function mat(color,rough=.7,metal=.1){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal})}
const darkMetal=mat(0x202824,.55,.5), floorMat=mat(0x26302b,.9,.05), yellow=mat(0xd1af58,.5,.15);
function box(parent,x,y,z,w,h,d,material,r=0,rx=0,rz=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.rotation.set(rx,r,rz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}

const floor=new THREE.Mesh(new THREE.PlaneGeometry(70,70),floorMat); floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; scene.add(floor);
const grid=new THREE.GridHelper(70,35,0x718078,0x35413b); grid.position.y=.012; scene.add(grid);

// Five-sector industrial facility
for(let s=0;s<5;s++){
  const z=-s*13;
  box(scene,-13,2,z,1,4,12,darkMetal);
  box(scene,13,2,z,1,4,12,darkMetal);
  box(scene,0,4,z,27,.25,12,darkMetal);
  for(let i=-10;i<=10;i+=5){box(scene,i,.25,z,3,.5,.55,s===4?yellow:mat(0x5a6961,.8,.1))}
  const lamp=new THREE.PointLight(s===4?0xffa75a:0x9abca8,1.2,13); lamp.position.set(0,3.4,z); scene.add(lamp);
  if(s<4){box(scene,-10,1.5,z-6,2.5,3,.35,mat(0x2c3833,.5,.4));box(scene,10,1.5,z-6,2.5,3,.35,mat(0x2c3833,.5,.4))}
}

function createGilla(scale=1,color=0x5f3f2e){
  const g=new THREE.Group();
  const skin=mat(color,.75,.05);
  const torso=box(g,0,1.2,0,.85*scale,1.15*scale,.58*scale,skin);
  const head=box(g,0,2.05*scale,0,.62*scale,.66*scale,.62*scale,skin);
  const eyeMat=mat(0xf0d6aa,.3,.2);
  box(g,-.19*scale,2.12*scale,.31*scale,.11*scale,.08*scale,eyeMat);
  box(g,.19*scale,2.12*scale,.31*scale,.11*scale,.08*scale,eyeMat);
  for(const x of [-.45,.45]){const arm=box(g,x*scale,.95*scale,.05,.22*scale,1.25*scale,.24*scale,skin);arm.name='arm'}
  g.userData={health:60+scale*20,alive:true,phase:Math.random()*6};
  return g;
}
function createMonster(scale=1,color=0x15100f){
  const g=createGilla(scale,color); g.scale.setScalar(1.18); g.traverse(o=>{if(o.isMesh)o.material=mat(color,.45,.25)}); return g;
}

const player=createGilla(.72,0x8f9e98); player.position.set(0,0,5); scene.add(player);
const monsterPlayer=createMonster(1.05,0x15100f); monsterPlayer.visible=false; scene.add(monsterPlayer);
const gillas=[];
for(let i=0;i<6;i++){const g=createGilla(.72+i*.025,i%2?0x493429:0x6a4b35);g.position.set((i%3-1)*7,0,-4-Math.floor(i/3)*7);scene.add(g);gillas.push(g)}

function makePickup(x,z,type){
  const group=new THREE.Group();
  const c=type==='crystal'?0x9dcfe0:type==='coin'?0xd8ba50:0x65b995;
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(type==='crystal'?.42:.32),mat(c,.25,.4)); core.castShadow=true; group.add(core);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.55,.035,8,24),mat(c,.3,.5)); ring.rotation.x=Math.PI/2; group.add(ring);
  group.position.set(x,.65,z); group.userData={type,alive:true}; scene.add(group); return group;
}
const pickups=[];
for(let i=0;i<12;i++) pickups.push(makePickup((i%5-2)*5+(i%2)*.7,-10-i*5.1%48,i%4===0?'med':i%3===0?'coin':'crystal'));

let hangoutObjects=[];
function clearHangout(){hangoutObjects.forEach(o=>scene.remove(o));hangoutObjects=[]}
function buildHangout(){clearHangout();const colors=[0xf0783e,0x53c7b5,0xc0e76a,0xe05a75];for(let i=0;i<8;i++){const x=(i%4-1.5)*3.1,z=-7-Math.floor(i/4)*4;const tramp=new THREE.Group();box(tramp,0,.4,0,2.4,.4,1.8,darkMetal);const top=box(tramp,0,.68,0,2.15,.12,1.5,mat(colors[i%4],.3,.3));top.material.emissive=new THREE.Color(colors[i%4]);top.material.emissiveIntensity=.2;tramp.position.set(x,0,z);scene.add(tramp);hangoutObjects.push(tramp)}for(let i=0;i<3;i++){const ramp=box(scene,-5+i*5,.45,-14,2.7,.45,6,yellow,0,0,i===0?-.2:i===2?.2:0);hangoutObjects.push(ramp)}for(let i=0;i<8;i++){const a=i*Math.PI/4;const light=new THREE.PointLight(colors[i%4],1.6,8);light.position.set(Math.cos(a)*7,3,-12+Math.sin(a)*7);scene.add(light);hangoutObjects.push(light)}}

function setWorldMode(mode){scene.fog.density=mode==='nightmare'?.062:mode==='hangout'?.012:.023;scene.background=new THREE.Color(mode==='nightmare'?0x030605:mode==='hangout'?0x244335:0x101715);scene.traverse(o=>{if(o.isPointLight&&o!==keyLight)o.intensity=mode==='nightmare'?Math.min(o.intensity,.25):o.intensity})}

function message(text){const el=$('#gameMessage');el.textContent=text;el.classList.add('show');clearTimeout(messageTimer);messageTimer=setTimeout(()=>el.classList.remove('show'),2100)}
function showPrompt(text){const p=$('#interactPrompt');if(text){p.classList.add('show');p.querySelector('span').textContent=text}else p.classList.remove('show')}

function interact(){
  const actor=selectedMode==='monster'?monsterPlayer:player;
  let nearest=null,dist=2.2;
  pickups.forEach(p=>{if(p.userData.alive){const d=actor.position.distanceTo(p.position);if(d<dist){dist=d;nearest=p}}});
  if(nearest){nearest.userData.alive=false;nearest.visible=false;if(nearest.userData.type==='crystal'){crystalCount++;message(`ARTIFACT COLLECTED · ${crystalCount}/3`)}if(nearest.userData.type==='coin'){playerHealth=Math.min(100,playerHealth+8);message('HEALTH GEL ACQUIRED')}else if(nearest.userData.type==='med'){playerHealth=Math.min(100,playerHealth+20);message('MEDKIT ACQUIRED')}updateHUD();return}
  message('NO INTERACTION TARGET');
}

function updateHUD(){
  $('#healthNum').textContent=Math.max(0,Math.ceil(playerHealth)); $('#healthFill').style.width=Math.max(0,playerHealth)+'%';
  $('#hudSector').innerHTML=`SECTOR ${String(sectorNow).padStart(2,'0')} <i>·</i> ${sectorNow===1?'CONTAINMENT':sectorNow===2?'POWER GRID':sectorNow===3?'FREEZER':sectorNow===4?'BIO-LAB':'THE PIT'}`;
}

function startGame(mode,multi){
  selectedMode=mode;selection=multi?'multi':'single'; $('#menuView').classList.remove('active'); $('#gameView').classList.add('active');
  inGame=true;paused=false;firstPerson=false;gameClock=0;damageCooldown=0;crystalCount=0;sectorNow=1;bossSpawned=mode==='boss';
  player.position.set(0,0,5); player.visible=mode!=='monster'; monsterPlayer.position.set(0,0,5); monsterPlayer.visible=mode==='monster';
  playerHealth=100;playerSpeed=mode==='nightmare'?9:4.5;yaw=0;pitch=0;pickups.forEach(p=>{p.userData.alive=true;p.visible=true});
  gillas.forEach((g,i)=>{g.visible=mode!=='hangout';g.userData.alive=mode!=='hangout';g.position.set((i%3-1)*7,0,-4-Math.floor(i/3)*7)});
  setWorldMode(mode);if(mode==='hangout')buildHangout();else clearHangout();
  $('#hudMode').textContent=mode==='nightmare'?'NIGHTMARE MODE':mode==='boss'?'BOSS RUSH':mode==='monster'?'BE THE MONSTER':mode==='hangout'?'HANGOUT ROOM':'STANDARD SURVIVAL';
  $('#objective').textContent=mode==='boss'?'ELIMINATE THE SECTOR BOSS':mode==='hangout'?'EXPLORE · EMOTE · PLAY':'COLLECT 3 ARTIFACTS';
  $('#headerStatus').textContent=multi?'MULTIPLAYER LOBBY · '+(multiplayerCode||'LOCAL'):'SOLO MATCH · 6 AI GILLAS';
  $('#regionLabel').textContent=mode==='hangout'?'SOCIAL PLAYGROUND · ONLINE':'NORTH SECTOR · 03';
  updateHUD();renderer.domElement.style.cursor='none';renderer.domElement.requestPointerLock?.();
  message(mode==='hangout'?'HANGOUT ROOM · PEACEFUL PLAYGROUND':mode==='boss'?'BOSS RUSH · EXIT THE PIT':'SECTOR 01: CONTAINMENT LAB');
}

function togglePause(){if(!inGame)return;paused=!paused;$('#pauseMenu').classList.toggle('open',paused);if(!paused)renderer.domElement.requestPointerLock?.()}

document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!inGame&&!$('#modalBackdrop').classList.contains('open')) $('#launchBtn')?.click();
  if(e.key==='Escape'){if($('#modalBackdrop').classList.contains('open'))closeModal();else if(inGame)togglePause()}
  if(['KeyW','KeyA','KeyS','KeyD','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  keyState[e.code]=true;if(inGame&&!paused&&e.code==='KeyE')interact();
  if(inGame&&!paused&&e.code==='KeyV'){firstPerson=!firstPerson;message(firstPerson?'FIRST-PERSON VIEW':'THIRD-PERSON VIEW')}
  if(inGame&&!paused&&e.code==='KeyF')swingTime=.28;
});
document.addEventListener('keyup',e=>keyState[e.code]=false);
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement&&inGame&&!paused){yaw-=e.movementX*.0025;pitch-=e.movementY*.0020;pitch=Math.max(-1.2,Math.min(.8,pitch))}});

$('#pauseBtn').onclick=togglePause;
$('#resumeBtn').onclick=togglePause;
$('#exitBtn').onclick=()=>{inGame=false;paused=false;$('#gameView').classList.remove('active');$('#menuView').classList.add('active');$('#pauseMenu').classList.remove('open');renderer.domElement.style.cursor='default';document.exitPointerLock?.()};

function updateMovement(dt){
  if(!inGame||paused)return;
  const actor=selectedMode==='monster'?monsterPlayer:player;
  let forward=(keyState.KeyW||keyState.ArrowUp?1:0)-(keyState.KeyS||keyState.ArrowDown?1:0);
  let right=(keyState.KeyD||keyState.ArrowRight?1:0)-(keyState.KeyA||keyState.ArrowLeft?1:0);
  if(forward||right){const len=Math.hypot(forward,right);forward/=len;right/=len;const sin=Math.sin(yaw),cos=Math.cos(yaw);actor.position.x+=(right*cos-forward*sin)*playerSpeed*dt;actor.position.z+=(-forward*cos-right*sin)*playerSpeed*dt;actor.rotation.y=yaw}
  actor.position.x=Math.max(-12,Math.min(12,actor.position.x));actor.position.z=Math.max(-61,Math.min(6,actor.position.z));
  if(keyState.Space&&actor.position.y<=.01)jumpVelocity=5.8;if(actor.position.y>0||jumpVelocity>0){jumpVelocity-=14*dt;actor.position.y+=jumpVelocity*dt;if(actor.position.y<0){actor.position.y=0;jumpVelocity=0}}
  if(sectorNow!==Math.min(5,1+Math.floor(Math.max(0,-actor.position.z)/13))){sectorNow=Math.min(5,1+Math.floor(Math.max(0,-actor.position.z)/13));message(`SECTOR ${String(sectorNow).padStart(2,'0')} ENTERED`);updateHUD()}
}

function updateEnemies(dt){
  if(!inGame||paused||selectedMode==='hangout'||selectedMode==='monster'){
    if(selectedMode==='monster')gillas.forEach(g=>{if(g.userData.alive){const d=monsterPlayer.position.distanceTo(g.position);if(d<9){g.position.add(g.position.clone().sub(monsterPlayer.position).normalize().multiplyScalar(dt*1.4)}if(d<1.3&&swingTime>0){g.userData.alive=false;g.visible=false;message('GILLA DEFEATED')}}});return}
  const actor=player;
  gillas.forEach(g=>{if(!g.userData.alive)return;const d=g.position.distanceTo(actor.position);if(d<11){g.position.add(actor.position.clone().sub(g.position).normalize().multiplyScalar(dt*(selectedMode==='nightmare'?2.2:1.25));g.lookAt(actor.position.x,g.position.y,actor.position.z);if(d<1.15&&damageCooldown<=0){playerHealth-=selectedMode==='nightmare'?13:7;damageCooldown=.75;updateHUD();message('GILLA ATTACK · YOU ARE LOSING VITALS')}}});
  if(playerHealth<=0){playerHealth=100;sectorNow=1;player.position.set(0,0,5);message('CONTAINMENT REVIVED YOU')}
}

function updateCamera(){
  const actor=selectedMode==='monster'?monsterPlayer:player;
  if(firstPerson){camera.position.set(actor.position.x,actor.position.y+1.9,actor.position.z);camera.rotation.set(pitch,yaw,0,'YXZ')}
  else{const dist=6.2,dx=Math.sin(yaw)*dist,dz=Math.cos(yaw)*dist;camera.position.set(actor.position.x+dx,actor.position.y+3.4+pitch*2,actor.position.z+dz);camera.lookAt(actor.position.x,actor.position.y+1.1,actor.position.z)}
}

function animate(){requestAnimationFrame(animate);const dt=Math.min(.033,clock.getDelta());if(inGame&&!paused){gameClock+=dt;if(damageCooldown>0)damageCooldown-=dt;if(swingTime>0)swingTime-=dt;updateMovement(dt);updateEnemies(dt);updateCamera();pickups.forEach(p=>{if(p.userData.alive){p.rotation.y+=dt*1.4;p.position.y=.65+Math.sin(gameClock*2+p.position.x)*.08}})}else if(!inGame)camera.position.set(0,5,14),camera.lookAt(0,1,-3);renderer.render(scene,camera)}

const clock=new THREE.Clock();animate();

// Existing UI interaction layer
let lobbyModal, roomCode, escapeHtml;
roomCode=()=>Math.random().toString(36).slice(2,7).toUpperCase();
escapeHtml=t=>t.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function openModal(html){$('#modalContent').innerHTML=html;$('#modalBackdrop').classList.add('open')}
function closeModal(){ $('#modalBackdrop').classList.remove('open') }
function toast(text){const t=document.createElement('div');t.className='toast';t.textContent=text;$('#toasts').appendChild(t);setTimeout(()=>t.remove(),2600)}

lobbyModal=mode=>{multiplayerCode=roomCode();openModal(`<div class="modal-kicker">ONLINE MATCHMAKING / REGION: NORTH AMERICA</div><h2 class="modal-title">FIND YOUR CREW.</h2><p class="modal-sub">Prototype lobby · room codes and name tags are simulated locally.</p><div class="inventory-row"><div><b>ROOM CODE</b><small>Share this code with your crew.</small></div><b style="font:700 19px var(--mono);letter-spacing:3px;color:var(--lime)">${multiplayerCode}</b></div><div class="room-join"><input class="room-input" id="joinCode" placeholder="ENTER ROOM CODE"><button class="btn-secondary" id="joinRoom">JOIN ROOM</button><button class="btn-secondary" id="copyRoom">COPY CODE</button></div><div class="chat-log" id="chatLog"><div class="sys">[SYSTEM] Lobby created · ${multiplayerCode}</div><div>GillaScout: anyone know what’s in sector 3?</div></div><div class="chat-compose"><input id="chatInput" placeholder="TEAM CHAT MESSAGE"><button class="btn-secondary" id="sendChat">SEND</button></div><div class="inventory-row"><div><b>CREW</b><small id="crewCount">1 / 8 players · waiting</small></div><button class="btn-secondary" id="readyBtn">READY</button></div><div class="modal-actions"><button class="launch-btn" id="deployLobby">DEPLOY ${mode==='hangout'?'HANGOUT':'MATCH'} <b>↗</b></button></div>`);
  $('#copyRoom').onclick=()=>navigator.clipboard?.writeText(multiplayerCode).then(()=>toast('ROOM CODE COPIED'));
  $('#joinRoom').onclick=()=>{const code=$('#joinCode').value.trim().toUpperCase();if(code.length<4)return toast('ENTER A VALID ROOM CODE');multiplayerCode=code;$('#chatLog').insertAdjacentHTML('beforeend',`<div class="sys">[SYSTEM] Joined room ${code}</div>`);$('#crewCount').textContent='2 / 8 players · 1 teammate nearby';toast(`JOINED ROOM ${code}`)};
  $('#readyBtn').onclick=e=>{e.currentTarget.textContent='READY ✓';e.currentTarget.style.color='var(--lime)'};
  $('#sendChat').onclick=()=>{const i=$('#chatInput'),v=i.value.trim();if(v){$('#chatLog').insertAdjacentHTML('beforeend',`<div>${playerName}: ${escapeHtml(v)}</div>`);i.value='';$('#chatLog').scrollTop=$('#chatLog').scrollHeight}};
  $('#chatInput').onkeydown=e=>{if(e.key==='Enter')$('#sendChat').click()};$('#deployLobby').onclick=()=>{closeModal();startGame(mode,true)};
}

window.openModal=openModal;window.closeModal=closeModal;window.toast=toast;window.lobbyModal=lobbyModal;

let modes=[{id:'standard',name:'STANDARD',sub:'SURVIVAL · 6 GILLAS',icon:'◉'},{id:'nightmare',name:'NIGHTMARE',sub:'HIGH THREAT · 2× DAMAGE',icon:'△'},{id:'boss',name:'BOSS RUSH',sub:'SECTOR BOSS · NO ESCAPE',icon:'♜'},{id:'monster',name:'BE THE MONSTER',sub:'HUNT THE GILLAS',icon:'◆'},{id:'hangout',name:'HANGOUT ROOM',sub:'SOCIAL · PEACEFUL',icon:'⌂'}];
function drawModes(){const grid=$('#modeGrid');if(!grid)return;grid.innerHTML=modes.map(m=>`<button class="mode-card ${m.id===selectedMode?'selected':''} ${m.id==='hangout'?'hangout':''}" data-mode="${m.id}"><span class="mode-icon">${m.icon}</span><span><b>${m.name}</b><small>${m.sub}</small></span><i>${m.id===selectedMode?'✓':'+'}</i></button>`).join('');document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{selectedMode=b.dataset.mode;drawModes();$('#modeNote').textContent=selectedMode==='hangout'?'SOCIAL SERVER · 1–8 PLAYERS':selectedMode==='monster'?'ROLE LOCKED · BE THE HUNTER':selection==='multi'?'MULTIPLAYER MATCHMAKING':'SOLO MATCH · AI CREW ENABLED'})}
drawModes();
document.querySelectorAll('[data-selector]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-selector]').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');selection=b.dataset.selector;$('#modeNote').textContent=selection==='multi'?'MULTIPLAYER MATCHMAKING':'SOLO MATCH · AI CREW ENABLED'});
$('#launchBtn').onclick=()=>selection==='multi'?lobbyModal(selectedMode):startGame(selectedMode,false);
$('#modalClose').onclick=closeModal;$('#modalBackdrop').onclick=e=>{if(e.target===e.currentTarget)closeModal()};
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{const key=b.dataset.open;if(key==='daily')openModal('<div class="modal-kicker">DAILY PROTOCOL</div><h2 class="modal-title">STREAK ACTIVE.</h2><p class="modal-sub">Return each day to increase facility rewards.</p><button class="launch-btn" onclick="closeModal()">CLAIM 50 COINS <b>↗</b></button>');else if(key==='armory'||key==='jukebox'||key==='secret'||key==='settings'||key==='spin')openModal(`<div class="modal-kicker">FACILITY SYSTEM</div><h2 class="modal-title">${key.toUpperCase()}.</h2><p class="modal-sub">Your ${key} system is ready for deployment.</p><button class="launch-btn" onclick="closeModal()">CLOSE <b>×</b></button>`)});
