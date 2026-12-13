(() => {
"use strict";
const canvas=document.getElementById("world"),ctx=canvas.getContext("2d",{alpha:false});
const $=id=>document.getElementById(id);
let TOTAL=8265;const R=7.8,W=1200,H=8400,G=980;
const colors=["#ff477e","#25d9d0","#ffc857","#a78bfa","#73d69a","#ff9f43","#67a9ff","#f1f5f9"];
const rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const names=["pixel","shadow","neon","bublik","cat","star","fox","ghost","mango","user"];
let balls=[],logs=[],pins=[],paddles=[],platforms=[],participants=[],finishedBalls=[],aliveCount=0,eliminatedCount=0,avatarCache=new Map(),avatarQueue=[],avatarActive=0,avatarTotal=0,avatarDone=0,avatarSkipped=false,finishWindowStart=0,running=false,paused=false,finished=false,elapsed=0,last=0,raf=0,acc=0;
let cam={x:W/2,y:300,zoom:.65},drag=null,mode="free",speed=.35,targetSpeed=.35,selected=null,showNames=false,showAvatars=true;
let grid=new Map(),cell=R*2.35,gameMode="survival",topEntries=[],lastOut=null,pointers=new Map(),pinchStart=null,manualCameraUntil=0,customPlayers=[],exploring=false;
function buildTower(){
 pins=[];paddles=[];platforms=[];
 // Wide rolling decks create several alternating routes through the tower.
 for(let level=0;level<11;level++){
  const y=2200+level*500,shift=level%2?150:0;
  const decks=level%2?[[45,350],[425,760],[835,1155]]:[[45,390],[460,760],[830,1155]];
  for(const [x1,x2] of decks)platforms.push({x1:x1+shift*.15,x2:x2+shift*.15,y:y+rand(-8,8),slope:level%2?.018:-.018});
  // Short side ramps feed balls toward the next open lane.
  platforms.push({x1:level%2?80:820,x2:level%2?340:1120,y:y+115,slope:level%2?-.11:.11});
 }
 // staggered pin fields guide the crowd through a tall pachinko tower
 for(let level=0;level<13;level++){
  const y=2200+level*390;
  for(let row=0;row<3;row++){
   const py=y+row*58;
   for(let col=0;col<13;col++){
    const x=75+col*69+(row%2)*34;
    if(x>W-45)continue;
    pins.push({x,y:py,r:7+(level%3===0?1:0)});
   }
  }
  paddles.push({y:y+205,len:rand(340,520),angle:rand(-.25,.25),phase:rand(0,6),dir:level%2?1:-1,thick:13});
 }
}
function activeRoster(){return gameMode==="custom"?customPlayers:participants;}
function updateRosterControls(){
 const count=activeRoster().length;TOTAL=count;
 const countEl=$("participantCount");if(countEl)countEl.textContent=count.toLocaleString("ru-RU");
 for(const id of ["start","startNow","startGameBottom"]){const el=$(id);if(el)el.disabled=count===0;}
 const start=$("start");if(start)start.textContent=gameMode==="custom"?"ЗАПУСТИТЬ КАСТОМНУЮ ГОНКУ":"ЗАПУСТИТЬ ИСПЫТАНИЕ";
 const hint=$("customHint");if(hint)hint.textContent=count?("Выбрано участников: "+count.toLocaleString("ru-RU")+" · победит первый на финише"):"Добавь хотя бы одного участника, чтобы запустить гонку.";
}
function renderCustomPicker(){
 const input=$("customSearch"),results=$("customResults"),selected=$("customSelected");if(!input||!results||!selected)return;
 const q=input.value.trim().toLowerCase().replace(/^@/,"");
 const chosen=new Set(customPlayers.map(p=>String(p.id)));
 const matches=q?participants.filter(p=>!chosen.has(String(p.id))&&(String(p.username||"").toLowerCase().includes(q)||String(p.nickname||"").toLowerCase().includes(q)||String(p.id||"").includes(q))).slice(0,18):[];
 results.innerHTML=matches.map(p=>'<button type="button" class="custom-result" data-add-id="'+esc(p.id)+'">'+avatarHtml(p)+'<span class="person"><b>'+esc(p.nickname||p.username||"Участник")+'</b><small>@'+esc(p.username||"")+'</small></span><span class="custom-add-mark">+</span></button>').join("")||(q?'<div class="custom-empty">Совпадений не найдено</div>':'<div class="custom-empty">Введи ник или @username, чтобы найти участника</div>');
 selected.innerHTML=customPlayers.map(p=>'<div class="custom-chip">'+avatarHtml(p)+'<span>'+esc(p.username?"@"+p.username:(p.nickname||"Участник"))+'</span><button type="button" data-remove-id="'+esc(p.id)+'" aria-label="Убрать участника">×</button></div>').join("");
 updateRosterControls();
}
function addCustomPlayer(p){if(!p||customPlayers.some(x=>String(x.id)===String(p.id)))return;customPlayers.push(p);makeBalls();renderCustomPicker();}
function makeBalls(){
 const roster=activeRoster();TOTAL=roster.length;exploring=false;
 balls=new Array(TOTAL);
 for(let i=0;i<TOTAL;i++){
  const p=roster[i]||{},col=i%72,row=Math.floor(i/72);
  balls[i]={id:i,name:p.nickname||p.username||("participant_"+(i+1)),username:p.username||"",uid:String(p.id||""),profileUrl:p.url||("https://www.tiktok.com/@"+encodeURIComponent(p.username||"")),avatarUrl:p.avatarUrl||"",x:38+col*15.8+rand(-.35,.35),y:70+row*16.2,vx:rand(-8,8),vy:rand(-3,3),r:R,color:colors[i%colors.length],alive:true};
 }
 logs=[];finishedBalls=[];topEntries=[];lastOut=null;finishWindowStart=0;aliveCount=TOTAL;eliminatedCount=0;renderLogs();renderTop();updateStats();updateRosterControls();
}
function updateAvatarProgress(){
 const pct=avatarTotal?Math.min(100,avatarDone/avatarTotal*100):0;
 const label=$("loadingPercent");if(label)label.textContent="Загрузка "+pct.toFixed(2)+"%";
 const bar=$("loadingBar");if(bar)bar.style.width=pct.toFixed(2)+"%";
 const count=$("loadingCount");if(count)count.textContent=avatarDone.toLocaleString("ru-RU")+" / "+avatarTotal.toLocaleString("ru-RU")+" аватарок";
 if(avatarDone>=avatarTotal&&!avatarSkipped){$("avatarLoader").classList.add("hidden");}
}
function pumpAvatarQueue(){
 if(avatarSkipped)return;
 while(avatarActive<8&&avatarQueue.length){
  const item=avatarQueue.shift();avatarActive++;
  item.img.onload=()=>{item.loaded=true;item.sprite=makeAvatarSprite(item.img);avatarActive--;avatarDone++;updateAvatarProgress();pumpAvatarQueue();};
  item.img.onerror=()=>{item.failed=true;avatarActive--;avatarDone++;updateAvatarProgress();pumpAvatarQueue();};
  item.img.src=item.url;
 }
}
function requestAvatar(url){
 if(!url)return null;
 const item=avatarCache.get(url);return item&&item.loaded?item.sprite:null;
}
function makeAvatarSprite(img){
 const c=document.createElement("canvas");c.width=32;c.height=32;
 const g=c.getContext("2d");g.beginPath();g.arc(16,16,16,0,Math.PI*2);g.clip();
 g.drawImage(img,0,0,32,32);return c;
}
function preloadAllAvatars(){
 avatarSkipped=false;avatarQueue=[];avatarDone=0;avatarCache.clear();
 const urls=[...new Set(participants.map(p=>p.avatarUrl).filter(Boolean))];
 avatarTotal=urls.length;
 $("avatarLoader").classList.remove("hidden");updateAvatarProgress();
 for(const url of urls){
  const img=new Image();img.decoding="async";
  const item={url,img,loaded:false,failed:false};
  avatarCache.set(url,item);avatarQueue.push(item);
 }
 updateAvatarProgress();pumpAvatarQueue();
}
function skipAvatarLoading(){
 avatarSkipped=true;avatarQueue.length=0;$("avatarLoader").classList.add("hidden");
}
function size(){return {w:canvas.clientWidth,h:canvas.clientHeight};}
function screenToWorld(x,y){const s=size();return {x:(x-s.w/2)/cam.zoom+cam.x,y:(y-s.h/2)/cam.zoom+cam.y};}
function draw(){
 const s=size();ctx.fillStyle="#090d15";ctx.fillRect(0,0,s.w,s.h);
 ctx.save();ctx.translate(s.w/2-cam.x*cam.zoom,s.h/2-cam.y*cam.zoom);ctx.scale(cam.zoom,cam.zoom);
 // tower frame
 ctx.fillStyle="#111a28";ctx.fillRect(0,0,W,H);
 ctx.strokeStyle="#263449";ctx.lineWidth=2;ctx.strokeRect(22,0,W-44,H);
 ctx.strokeStyle="#1c2a3c";ctx.lineWidth=1;
 for(let y=0;y<H;y+=100){ctx.beginPath();ctx.moveTo(24,y);ctx.lineTo(W-24,y);ctx.stroke();}
 // Broad, slightly sloped decks: balls can roll along them before choosing a gap.
 for(const p of platforms){
  const y1=p.y-p.slope*(p.x2-p.x1)/2,y2=p.y+p.slope*(p.x2-p.x1)/2;
  ctx.save();ctx.lineCap="round";ctx.shadowColor="#31c7ff";ctx.shadowBlur=13;ctx.strokeStyle="#238bb8";ctx.lineWidth=18;ctx.beginPath();ctx.moveTo(p.x1,y1);ctx.lineTo(p.x2,y2);ctx.stroke();ctx.shadowBlur=0;ctx.strokeStyle="#a6efff";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(p.x1,y1-3);ctx.lineTo(p.x2,y2-3);ctx.stroke();ctx.restore();
 }
 // rails and moving paddles
 for(const p of paddles){
  ctx.save();ctx.translate(W/2,p.y);ctx.rotate(p.angle);
  ctx.shadowColor="#20d9d2";ctx.shadowBlur=14;ctx.fillStyle="#25d9d0";ctx.fillRect(-p.len/2,-p.thick/2,p.len,p.thick);
  ctx.fillStyle="#b6fffb";ctx.fillRect(-p.len/2,-2,p.len,3);ctx.restore();
 }
 for(const p of pins){ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle="#344b68";ctx.fill();ctx.strokeStyle="#7eabc9";ctx.lineWidth=1.5;ctx.stroke();}
 // Bright, wide funnel and glowing finish gate.
 ctx.save();ctx.lineCap="round";ctx.lineJoin="round";ctx.shadowColor="#ffc85a";ctx.shadowBlur=22;ctx.strokeStyle="#ffc85a";ctx.lineWidth=24;
 ctx.beginPath();ctx.moveTo(32,H-590);ctx.lineTo(W/2-165,H-112);ctx.moveTo(W-32,H-590);ctx.lineTo(W/2+165,H-112);ctx.stroke();ctx.shadowBlur=0;
 ctx.strokeStyle="#fff1b5";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(32,H-590);ctx.lineTo(W/2-165,H-112);ctx.moveTo(W-32,H-590);ctx.lineTo(W/2+165,H-112);ctx.stroke();
 ctx.fillStyle="#ffc85a";ctx.fillRect(W/2-184,H-126,368,24);ctx.fillStyle="#fff8d8";ctx.fillRect(W/2-172,H-121,344,5);
 ctx.fillStyle="#ffc85a";ctx.font="900 42px system-ui";ctx.textAlign="center";ctx.shadowColor="#ffc85a";ctx.shadowBlur=18;ctx.fillText("★ FINISH ★",W/2,H-160);ctx.restore();
 const a=screenToWorld(0,0),b=screenToWorld(s.w,s.h),visible=[],buckets=new Map(colors.map(color=>[color,[]]));
 for(const ball of balls){if((ball.alive||(exploring&&gameMode==="custom"))&&ball.x>=a.x-20&&ball.x<=b.x+20&&ball.y>=a.y-20&&ball.y<=b.y+20){visible.push(ball);buckets.get(ball.color).push(ball);}}
 for(const color of colors){const list=buckets.get(color);if(!list.length)continue;ctx.beginPath();for(const ball of list){ctx.moveTo(ball.x+R,ball.y);ctx.arc(ball.x,ball.y,R,0,Math.PI*2);}ctx.fillStyle=color;ctx.fill();}
 for(const ball of visible){
  const sprite=requestAvatar(ball.avatarUrl);
  if(sprite&&showAvatars)ctx.drawImage(sprite,ball.x-R,ball.y-R,R*2,R*2);
 }
 if(cam.zoom>.55&&visible.length<1200){
  ctx.beginPath();
  for(const ball of visible){ctx.moveTo(ball.x+R,ball.y);ctx.arc(ball.x,ball.y,R,0,Math.PI*2);}
  ctx.strokeStyle="#ffffffaa";ctx.lineWidth=1.1;ctx.stroke();
 }
 if(showNames&&cam.zoom>.35&&visible.length<=1800){ctx.textAlign="left";ctx.textBaseline="middle";ctx.font="bold 10px system-ui";
  for(const ball of visible){const label=ball.username?"@"+ball.username:ball.name;ctx.lineWidth=3;ctx.strokeStyle="#07111d";ctx.strokeText(label,ball.x+R+4,ball.y-10);ctx.fillStyle="#fff";ctx.fillText(label,ball.x+R+4,ball.y-10);}
 }
 ctx.restore();
 $("zoomLabel").textContent=Math.round(cam.zoom*100)+"%";
 $("cameraLabel").textContent="КАМЕРА · "+(mode==="free"?"СВОБОДНАЯ":mode==="all"?"ВСЯ БАШНЯ":"ЛИДЕР ГОНКИ");
}
function addLog(b,reason){logs.unshift({name:b.name,username:b.username,uid:b.uid,reason,time:elapsed,x:b.x,y:b.y,color:b.color,avatarUrl:b.avatarUrl});if(logs.length>9000)logs.pop();if(logs.length<10||logs.length%40===0)renderLogs();}
function recordTop(b,reason){if(topEntries.some(x=>x.id===b.id))return;topEntries.push({id:b.id,name:b.name,username:b.username,uid:b.uid,color:b.color,avatarUrl:b.avatarUrl,reason});if(topEntries.length>50)topEntries.length=50;renderTop();}
function eliminate(b,reason){if(!b.alive)return;b.alive=false;lastOut=b;aliveCount--;eliminatedCount++;recordTop(b,reason);addLog(b,reason);}
function registerCandidate(b){if(!b.alive||finished)return;b.alive=false;lastOut=b;aliveCount--;finishedBalls.push(b);recordTop(b,"ДОШЁЛ ДО ФИНИША");if(!finishWindowStart)finishWindowStart=elapsed;addLog(b,"ДОШЁЛ ДО ФИНИША");if(gameMode==="race"||gameMode==="custom")finish(b);}
function collidePin(b,p){
 const dx=b.x-p.x,dy=b.y-p.y,d2=dx*dx+dy*dy,min=R+p.r;
 if(d2>=min*min||d2<.0001)return;
 const d=Math.sqrt(d2),nx=dx/d,ny=dy/d,over=min-d;
 b.x+=nx*over;b.y+=ny*over;
 const dot=b.vx*nx+b.vy*ny;
 if(dot<0){b.vx-=1.72*dot*nx;b.vy-=1.72*dot*ny;}
}
function collidePaddle(b,p){
 const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=b.x-W/2,dy=b.y-p.y;
 const lx=dx*c+dy*s,ly=-dx*s+dy*c;
 const qx=clamp(lx,-p.len/2,p.len/2),qy=clamp(ly,-p.thick/2,p.thick/2);
 const ex=lx-qx,ey=ly-qy,d2=ex*ex+ey*ey,min=R+1.5;
 if(d2>=min*min||d2<.0001)return;
 const d=Math.sqrt(d2),nx=(ex*c-ey*s)/d,ny=(ex*s+ey*c)/d;
 b.x+=nx*(min-d);b.y+=ny*(min-d);
 const dot=b.vx*nx+b.vy*ny;
 if(dot<0){b.vx-=1.82*dot*nx;b.vy-=1.82*dot*ny;}
}
function step(dt){
 elapsed+=dt;
 for(const p of paddles)p.angle=Math.sin(elapsed*1.35+p.phase)*.52*p.dir;
 let first=null;
 for(const b of balls){
  if(!b.alive)continue;if(!first)first=b;
  const prevY=b.y;
  b.vy=Math.min(1450,b.vy+G*dt);b.vx*=.9992;
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  if(b.x<R+24){b.x=R+24;b.vx=Math.abs(b.vx)*.72;}
  if(b.x>W-R-24){b.x=W-R-24;b.vx=-Math.abs(b.vx)*.72;}
  // Land on nearby decks and roll along their shallow slope.
  const plLevel=clamp(Math.floor((b.y-2200)/500),0,10);
  for(let li=Math.max(0,plLevel-1);li<=Math.min(10,plLevel+1);li++)for(let pi=0;pi<4;pi++){
   const p=platforms[li*4+pi];if(!p)continue;
   if(b.x<p.x1-R||b.x>p.x2+R||Math.abs(b.y-p.y)>42)continue;
   const surface=p.y+p.slope*(b.x-(p.x1+p.x2)/2);
   if(b.vy>=0&&prevY+R<=surface+4&&b.y+R>=surface&&b.y-R<surface+30){b.y=surface-R;b.vy=0;b.vx+=p.slope*G*dt*1.6;b.vx*=.994;}
  }
  // Local obstacle windows: only inspect nearby pins and one/two paddles.
  const row=Math.floor((b.y-2200)/390),col=Math.floor((b.x-75)/69);
  for(let rr=Math.max(0,row-1);rr<=Math.min(12,row+1);rr++){
   const base=rr*39;
   for(let pr=0;pr<3;pr++)for(let pc=Math.max(0,col-2);pc<=Math.min(12,col+2);pc++){
    const p=pins[base+pr*13+pc];if(p&&Math.abs(p.y-b.y)<95&&Math.abs(p.x-b.x)<75)collidePin(b,p);
   }
   const p=paddles[rr];if(p&&Math.abs(p.y-b.y)<p.len*.6+25)collidePaddle(b,p);
  }
  if(b.y>H-600&&b.y<H-100){
   const t=clamp((b.y-(H-600))/488,0,1),half=560-t*405,left=W/2-half+R,right=W/2+half-R;
   if(b.x<left){b.x=left;b.vx=Math.abs(b.vx)*.62;}
   if(b.x>right){b.x=right;b.vx=-Math.abs(b.vx)*.62;}
  }
  if(b.y>=H-112){
   if(Math.abs(b.x-W/2)<=168)registerCandidate(b);
   else if(b.y>H+60)eliminate(b,"Не попал в финиш");
   continue;
  }
  if(b.y>H+80)eliminate(b,"Вылет с арены");
 }
 // Spatial hash: local contacts only, no all-pairs scan.
 grid.clear();
 for(const b of balls){if(!b.alive)continue;const gx=Math.floor(b.x/cell),gy=Math.floor(b.y/cell),key=gy*256+gx;let a=grid.get(key);if(!a)grid.set(key,a=[]);a.push(b);}
 for(const [key,list] of grid){
  const gy=Math.floor(key/256),gx=key-gy*256;
  for(const a of list)for(let oy=0;oy<=1;oy++)for(let ox=oy===0?0:-1;ox<=1;ox++){
   const other=grid.get((gy+oy)*256+gx+ox);if(!other)continue;
   for(const b of other){if(a.id>=b.id)continue;const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy,min=R*2;if(d2<=0||d2>=min*min)continue;
    const d=Math.sqrt(d2),nx=dx/d,ny=dy/d,over=(min-d)*.5;a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;
    const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(rel<0){const j=-rel*.42;a.vx-=j*nx;a.vy-=j*ny;b.vx+=j*nx;b.vy+=j*ny;}
   }
  }
 }
 if(mode==="leader"&&running&&performance.now()>manualCameraUntil){let leader=null;for(const b of balls){if(b.alive&&(!leader||b.y>leader.y))leader=b;}if(leader){cam.x+=(leader.x-cam.x)*.055;cam.y+=(leader.y-cam.y)*.055;}}
 if(gameMode==="survival"&&aliveCount===0&&running){const winner=lastOut||balls[Math.floor(Math.random()*balls.length)];finish(winner);}
}
function formatTime(t){const m=Math.floor(t/60),s=Math.floor(t%60);return String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");}
function updateStats(){const n=aliveCount;const out=TOTAL-n;$("alive").textContent=n.toLocaleString("ru-RU");$("out").textContent=out.toLocaleString("ru-RU");$("debugAlive").textContent=n.toLocaleString("ru-RU");$("debugOut").textContent=out.toLocaleString("ru-RU");}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function avatarHtml(p){const url=p.avatarUrl||"";const fallback=esc((p.name||p.nickname||p.username||"?")[0].toUpperCase());return '<span class="mini-avatar" style="background:'+(p.color||"#263449")+'">'+(url?'<img loading="lazy" decoding="async" src="'+esc(url)+'" alt="">':fallback)+'</span>';}
function renderLogs(){
 const q=$("debugSearch").value.trim().toLowerCase();
 const events=logs.filter(x=>(x.name+" "+x.username+" "+x.uid).toLowerCase().includes(q)).slice(0,160).map(x=>'<div class="log-row" data-x="'+x.x+'" data-y="'+x.y+'">'+avatarHtml(x)+'<span class="person"><b>'+esc(x.name)+'</b><small>@'+esc(x.username)+' · TikTok ID '+esc(x.uid)+' · '+formatTime(x.time)+'</small></span><span class="event-tag">'+esc(x.reason)+'</span></div>');
 const people=q?participants.map((p,i)=>({p,i})).filter(o=>(String(o.p.nickname||"")+" "+String(o.p.username||"")+" "+String(o.p.id||"")).toLowerCase().includes(q)).slice(0,80):[];
 const found=people.map(o=>'<div class="log-row player-result" data-player-id="'+o.i+'">'+avatarHtml(o.p)+'<span class="person"><b>'+esc(o.p.nickname||o.p.username||"Участник")+'</b><small>@'+esc(o.p.username||"")+' · TikTok ID '+esc(o.p.id||"")+'</small></span><span class="event-tag">НАЙДЕН</span></div>');
 $("logList").innerHTML=(q?found.concat(events):events).join("")||'<div class="empty">Ничего не найдено</div>';
}
function renderTop(){const q=$("topSearch").value.toLowerCase();$("topList").innerHTML=topEntries.filter(b=>(b.name+" "+b.username+" "+b.uid).toLowerCase().includes(q)).map((b,i)=>'<div class="top-row" data-id="'+b.id+'"><span class="rank">'+String(i+1).padStart(2,"0")+'</span>'+avatarHtml(b)+'<span class="person"><b>'+esc(b.name)+'</b><small>@'+esc(b.username)+' · '+esc(b.reason)+'</small></span></div>').join("")||'<div class="empty">Пока никто не выбыл</div>';}
function finish(b){running=false;finished=true;exploring=false;$("gameMode").disabled=false;cancelAnimationFrame(raf);updateStats();renderLogs();$("status").textContent="ЗАВЕРШЕНО";$("pause").disabled=true;if(b){$("winnerName").textContent=b.name;$("winnerId").textContent="@"+b.username+" · TikTok ID "+b.uid;const el=$("winnerAvatar");el.dataset.profileUrl=b.profileUrl||("https://www.tiktok.com/@"+encodeURIComponent(b.username||""));el.setAttribute("role","link");el.setAttribute("tabindex","0");el.setAttribute("aria-label","Открыть профиль победителя в TikTok");el.textContent=(b.name||"?")[0].toUpperCase();el.style.backgroundImage=b.avatarUrl?'url("'+b.avatarUrl.replace(/"/g,"%22")+'")':"none";el.style.backgroundSize="cover";el.style.backgroundPosition="center";$("winner").classList.remove("hidden");cam.x=b.x;cam.y=b.y;}}
function frame(now){
 if(!running)return;const real=Math.min((now-last)/1000,.05);last=now;
 speed+=(targetSpeed-speed)*Math.min(1,real*3.5);if(!paused){acc+=real*speed;const fixed=1/20;let n=0;while(acc>=fixed&&n<2){step(fixed);acc-=fixed;n++;}if(elapsed>0&&Math.floor(elapsed*3)!==Math.floor((elapsed-real)*3)){updateStats();}}
 draw();raf=requestAnimationFrame(frame);
}
function start(){if(running||!balls.length)return;running=true;paused=false;finished=false;exploring=false;$("exploreHint").classList.add("hidden");$("gameMode").disabled=true;elapsed=0;acc=0;last=performance.now();mode="leader";$("cameraMode").value="leader";$("avatarLoader").classList.add("hidden");$("welcome").classList.add("hidden");$("winner").classList.add("hidden");$("status").textContent="LIVE";$("pause").disabled=false;$("pause").textContent="ПАУЗА";raf=requestAnimationFrame(frame);}
function reset(){running=false;paused=false;finished=false;exploring=false;$("exploreHint").classList.add("hidden");canvas.style.cursor="grab";$("gameMode").disabled=false;cancelAnimationFrame(raf);elapsed=0;makeBalls();$("status").textContent="ГОТОВО";$("pause").disabled=true;$("pause").textContent="ПАУЗА";$("winner").classList.add("hidden");$("welcome").classList.remove("hidden");cam={x:W/2,y:360,zoom:.65};draw();}
function zoom(f,x=size().w/2,y=size().h/2){const p=screenToWorld(x,y);cam.zoom=clamp(cam.zoom*f,.035,3.8);const q=screenToWorld(x,y);cam.x+=p.x-q.x;cam.y+=p.y-q.y;draw();}
function setCamera(next){mode=next;$("cameraMode").value=next;if(next==="all")fit();else draw();}
function setSpeedLabel(){const out=$("speedValue");if(out)out.textContent=Number(targetSpeed).toFixed(3)+"×";}
function fit(){const s=size();cam.zoom=Math.min(s.w/W,s.h/H)*.92;cam.x=W/2;cam.y=H/2;draw();}
function resize(){const d=Math.min(devicePixelRatio||1,1.15),s=size();canvas.width=Math.round(s.w*d);canvas.height=Math.round(s.h*d);ctx.setTransform(d,0,0,d,0,0);draw();}
canvas.addEventListener("pointerdown",e=>{e.preventDefault();canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1){drag={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y};pinchStart=null;}else if(pointers.size===2){const p=[...pointers.values()];pinchStart={distance:Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y),zoom:cam.zoom};drag=null;}});
canvas.addEventListener("pointermove",e=>{if(!pointers.has(e.pointerId))return;e.preventDefault();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size>=2){const p=[...pointers.values()],d=Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y),mx=(p[0].x+p[1].x)/2,my=(p[0].y+p[1].y)/2,rect=canvas.getBoundingClientRect(),x=mx-rect.left,y=my-rect.top,anchor=screenToWorld(x,y);if(pinchStart)cam.zoom=clamp(pinchStart.zoom*d/Math.max(1,pinchStart.distance),.035,3.8);const after=screenToWorld(x,y);cam.x+=anchor.x-after.x;cam.y+=anchor.y-after.y;draw();return;}if(drag){cam.x=drag.cx-(e.clientX-drag.x)/cam.zoom;cam.y=drag.cy-(e.clientY-drag.y)/cam.zoom;manualCameraUntil=performance.now()+5000;draw();}});
function endPointer(e){const tap=pointers.size===1&&drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8;if(tap&&exploring&&gameMode==="custom")openBallProfileAt(e.clientX,e.clientY);pointers.delete(e.pointerId);if(pointers.size<2)pinchStart=null;if(!pointers.size)drag=null;else{const p=[...pointers.values()][0];drag={x:p.x,y:p.y,cx:cam.x,cy:cam.y};}}
canvas.addEventListener("pointerup",endPointer);canvas.addEventListener("pointercancel",endPointer);
canvas.addEventListener("wheel",e=>{e.preventDefault();zoom(e.deltaY<0?1.12:.89,e.offsetX,e.offsetY);},{passive:false});
$("skipAvatarLoading").onclick=skipAvatarLoading;$("startNow").onclick=()=>{$("avatarLoader").classList.add("hidden");start();};$("startGameBottom").onclick=start;$("zoomIn").onclick=()=>zoom(1.2);$("zoomOut").onclick=()=>zoom(.83);$("start").onclick=start;$("reset").onclick=reset;$("closeWinner").onclick=()=>{$("winner").classList.add("hidden");exploring=gameMode==="custom"&&finished;if(exploring){mode="free";$("cameraMode").value="free";canvas.style.cursor="pointer";$("exploreHint").classList.remove("hidden");draw();}};const openWinnerProfile=()=>{const url=$("winnerAvatar").dataset.profileUrl;if(url)window.open(url,"_blank","noopener,noreferrer");};$("winnerAvatar").onclick=openWinnerProfile;$("winnerAvatar").onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openWinnerProfile();}};
function openBallProfileAt(clientX,clientY){const rect=canvas.getBoundingClientRect(),point=screenToWorld(clientX-rect.left,clientY-rect.top);let nearest=null,best=Infinity;for(const b of balls){const dx=b.x-point.x,dy=b.y-point.y,d=dx*dx+dy*dy;if(d<best){best=d;nearest=b;}}const limit=Math.max(R+8,18/cam.zoom);if(nearest&&best<=limit*limit&&nearest.profileUrl)window.open(nearest.profileUrl,"_blank","noopener,noreferrer");}
$("pause").onclick=()=>{paused=!paused;$("pause").textContent=paused?"ПРОДОЛЖИТЬ":"ПАУЗА";};
$("debugToggle").onclick=()=>$("debugPanel").classList.toggle("open");$("topToggle").onclick=()=>$("topPanel").classList.toggle("open");
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).classList.remove("open"));
$("cameraMode").onchange=e=>setCamera(e.target.value);$("gameMode").onchange=e=>{if(running)return;gameMode=e.target.value;exploring=false;canvas.style.cursor="grab";$("customBuilder").classList.toggle("hidden",gameMode!=="custom");makeBalls();renderCustomPicker();};
$("customSearch").oninput=renderCustomPicker;$("customSearch").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();const q=$("customSearch").value.trim().toLowerCase().replace(/^@/,"");const p=participants.find(p=>q&&(String(p.username||"").toLowerCase()===q||String(p.nickname||"").toLowerCase()===q||String(p.id||"")===q));if(p)addCustomPlayer(p);}};
$("customResults").onclick=e=>{const b=e.target.closest("[data-add-id]");if(!b)return;const p=participants.find(p=>String(p.id)===b.dataset.addId);if(p)addCustomPlayer(p);};$("customSelected").onclick=e=>{const b=e.target.closest("[data-remove-id]");if(!b)return;customPlayers=customPlayers.filter(p=>String(p.id)!==b.dataset.removeId);makeBalls();renderCustomPicker();};$("speed").oninput=e=>{targetSpeed=Number(e.target.value);setSpeedLabel();};$("speed").onchange=e=>{targetSpeed=Number(e.target.value);setSpeedLabel();};$("toggleNames").onclick=()=>{showNames=!showNames;$("toggleNames").textContent=showNames?"СКРЫТЬ НИКИ":"ПОКАЗАТЬ НИКИ";$("toggleNames").classList.toggle("active",showNames);draw();};$("toggleAvatars").onclick=()=>{showAvatars=!showAvatars;$("toggleAvatars").textContent=showAvatars?"СКРЫТЬ АВАТАРКИ":"ПОКАЗАТЬ АВАТАРКИ";$("toggleAvatars").classList.toggle("active",!showAvatars);draw();};$("cameraFree").onclick=()=>setCamera("free");$("cameraAll").onclick=()=>setCamera("all");$("cameraLeader").onclick=()=>setCamera("leader");
$("debugSearch").oninput=renderLogs;$("topSearch").oninput=renderTop;
$("logList").onclick=e=>{const r=e.target.closest(".log-row");if(!r)return;mode="free";$("cameraMode").value="free";if(r.dataset.playerId!==undefined){const p=participants[+r.dataset.playerId],b=p&&balls.find(x=>x.uid===String(p.id));if(b){cam.x=b.x;cam.y=b.y;}}else{cam.x=+r.dataset.x;cam.y=+r.dataset.y;}draw();};
$("topList").onclick=e=>{const r=e.target.closest(".top-row"),b=r&&balls[+r.dataset.id];if(b){setCamera("free");cam.x=b.x;cam.y=b.y;draw();}};
async function loadParticipants(){
 $("status").textContent="ЗАГРУЗКА";$("start").disabled=true;
 try{
  const response=await fetch("./participants.json",{cache:"force-cache"});
  if(!response.ok)throw new Error("HTTP "+response.status);
  const list=await response.json(),seen=new Set();participants=[];
  for(const p of list){if(p&&p.id&&!seen.has(String(p.id))){seen.add(String(p.id));participants.push(p);}}
  if(participants.length!==8265)throw new Error("В базе "+participants.length+" вместо 8265");
  TOTAL=participants.length;makeBalls();renderCustomPicker();$("participantCount").textContent=TOTAL.toLocaleString("ru-RU");
  $("alive").textContent=TOTAL.toLocaleString("ru-RU");$("debugAlive").textContent=TOTAL.toLocaleString("ru-RU");
  updateRosterControls();$("status").textContent="ГОТОВО";fit();draw();preloadAllAvatars();
 }catch(error){$("status").textContent="ОШИБКА ДАННЫХ";$("start").disabled=true;$("loadingPercent").textContent="Не удалось загрузить список участников";$("skipAvatarLoading").textContent="ЗАКРЫТЬ";console.error("Participants load failed:",error);}
}
buildTower();makeBalls();fit();window.addEventListener("resize",resize);resize();loadParticipants();
})();