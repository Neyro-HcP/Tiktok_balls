(() => {
"use strict";
const canvas=document.getElementById("world"),ctx=canvas.getContext("2d",{alpha:false});
const $=id=>document.getElementById(id);
const WORLD={w:2400,h:1600},TOTAL=9000,R=7;
let balls=[],logs=[],running=false,paused=false,finished=false,lastTime=0,elapsed=0,raf=0,spawned=false;
let camera={x:WORLD.w/2,y:WORLD.h/2,zoom:.55},drag=null,mode="free",speed=1,allowFly=true,selected=null;
const walls=[],hazards=[];
const names=["pixel","shadow","neon","bublik","cat","star","fox","ghost","mango","user"];
const colors=["#fe5474","#29d8d0","#ffc857","#a78bfa","#73d69a","#ff9f43","#67a9ff"];
const rand=(a,b)=>a+Math.random()*(b-a);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function buildMaze(){
 walls.length=0;hazards.length=0;
 // Boundary and maze corridors; openings form a long winding route.
 const add=(x,y,w,h)=>walls.push({x,y,w,h});
 add(0,0,WORLD.w,22);add(0,WORLD.h-22,WORLD.w,22);add(0,0,22,WORLD.h);add(WORLD.w-22,0,22,WORLD.h);
 for(let row=0;row<8;row++){
  const y=120+row*175, gap= row%2===0?WORLD.w-210:210;
  add(row%2===0?22:gap+110,y, row%2===0?gap-22:WORLD.w-gap-132,14);
  const x= row%2===0?rand(250,650):rand(1650,2050);
  hazards.push({type:"beam",x,y:y+65,w:rand(130,210),h:13,angle:0,phase:rand(0,6)});
  if(row%2===1)hazards.push({type:"pit",x:rand(700,1450),y:y+35,w:rand(100,190),h:rand(55,85)});
  if(row%2===0)hazards.push({type:"gate",x:rand(900,1500),y:y+80,w:18,h:90,phase:rand(0,6)});
 }
 // Internal dividers with alternating openings.
 for(let i=0;i<13;i++){const x=150+i*160;const gapY=rand(260,1250);add(x,gapY+100,13,WORLD.h-gapY-122);}
}
function makeBalls(n=TOTAL){
 balls=[];for(let i=0;i<n;i++){const col=colors[i%colors.length];balls.push({id:i,name:names[i%names.length]+"_"+(1000+i),uid:"UC"+Math.random().toString(36).slice(2,22).toUpperCase(),x:65+(i%90)*15,y:70+Math.floor(i/90)*14,vx:rand(20,65),vy:rand(-18,18),r:R,color:col,alive:true,phase:rand(0,8),finish:false});}
 logs=[];renderLogs();renderTop();updateStats();
}
function resize(){const dpr=Math.min(devicePixelRatio||1,2),w=canvas.clientWidth,h=canvas.clientHeight;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);draw();}
function screen(){return {w:canvas.clientWidth,h:canvas.clientHeight};}
function toScreen(x,y){const s=screen();return {x:(x-camera.x)*camera.zoom+s.w/2,y:(y-camera.y)*camera.zoom+s.h/2};}
function fromScreen(x,y){const s=screen();return {x:(x-s.w/2)/camera.zoom+camera.x,y:(y-s.h/2)/camera.zoom+camera.y};}
function circleRect(b,rect){const cx=clamp(b.x,rect.x,rect.x+rect.w),cy=clamp(b.y,rect.y,rect.y+rect.h),dx=b.x-cx,dy=b.y-cy,d=Math.hypot(dx,dy);if(d<b.r&&d>0){const nx=dx/d,ny=dy/d;b.x+=nx*(b.r-d);b.y+=ny*(b.r-d);const dot=b.vx*nx+b.vy*ny;if(dot<0){b.vx-=1.75*dot*nx;b.vy-=1.75*dot*ny;}return true;}return false;}
function eliminate(b,reason){if(!b.alive)return;b.alive=false;logs.unshift({name:b.name,uid:b.uid,reason,time:elapsed,x:b.x,y:b.y,color:b.color});if(logs.length>9000)logs.pop();}
function update(dt){
 elapsed+=dt;const t=elapsed;
 for(const h of hazards){if(h.type==="beam")h.angle=Math.sin(t*.9+h.phase)*.75;if(h.type==="gate")h.open=Math.sin(t*1.1+h.phase)>.15;}
 let remaining=0,firstAlive=null,lastAlive=null,leader=null;
 for(let i=0;i<balls.length;i++){const b=balls[i];if(!b.alive)continue;remaining++;if(!firstAlive)firstAlive=b;lastAlive=b;
  // Movement and local wall checks; no full wall scan for every participant.
  b.vx+=13*dt;b.vy+=Math.sin(t*1.3+b.phase)*7*dt;b.vx*=.999;b.vy*=.999;b.x+=b.vx*dt;b.y+=b.vy*dt;
  for(const w of walls){if(b.x>w.x-b.r&&b.x<w.x+w.w+b.r&&b.y>w.y-b.r&&b.y<w.y+w.h+b.r)circleRect(b,w);}
  for(const h of hazards){
   if(h.type==="pit"&&b.x>h.x&&b.x<h.x+h.w&&b.y>h.y&&b.y<h.y+h.h){eliminate(b,"Пропасть");remaining--;break;}
   if(h.type==="gate"&&h.open)circleRect(b,h);
   if(h.type==="beam"){const dx=b.x-h.x-h.w/2,dy=b.y-h.y-h.h/2,c=Math.cos(h.angle),s=Math.sin(h.angle),lx=dx*c+dy*s,ly=-dx*s+dy*c;if(Math.abs(lx)<h.w/2+b.r&&Math.abs(ly)<h.h/2+b.r)b.vy-=Math.sign(ly||1)*28*dt;}
  }
  if(!allowFly&&(b.x<R||b.y<R||b.x>WORLD.w-R||b.y>WORLD.h-R)){b.x=clamp(b.x,R,WORLD.w-R);b.y=clamp(b.y,R,WORLD.h-R);b.vx*=-.7;b.vy*=-.7;}
  if(allowFly&&(b.x<-100||b.y<-100||b.x>WORLD.w+100||b.y>WORLD.h+100)){eliminate(b,"Вылет за карту");remaining--;continue;}
  if(b.x>WORLD.w-100&&b.y>WORLD.h-180){finish(b);return;}
 }
 // Spatial hash with adjacent-cell checks; prevents missed collisions across cell borders.
 const cell=R*2.5,grid=new Map(),key=(x,y)=>x+","+y;
 for(const b of balls){if(!b.alive)continue;const gx=Math.floor(b.x/cell),gy=Math.floor(b.y/cell),k=key(gx,gy);let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(b);}
 for(const [k,list] of grid){const comma=k.indexOf(","),gx=+k.slice(0,comma),gy=+k.slice(comma+1);
  for(const a of list)for(let oy=0;oy<=1;oy++)for(let ox=(oy===0?0:-1);ox<=1;ox++){
   const other=grid.get(key(gx+ox,gy+oy));if(!other)continue;
   for(const b of other){if(a.id>=b.id)continue;const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy,min=R*2;if(d2>0&&d2<min*min){const d=Math.sqrt(d2),nx=dx/d,ny=dy/d,over=(min-d)*.5;a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(rel<0){const impulse=-rel*.48;a.vx-=impulse*nx;a.vy-=impulse*ny;b.vx+=impulse*nx;b.vy+=impulse*ny;}}}
  }
 }
 if(mode==="last"||mode==="first"){const target=mode==="last"?lastAlive:firstAlive;if(target){camera.x+=(target.x-camera.x)*.04;camera.y+=(target.y-camera.y)*.04;}}
 if(mode==="leaders"&&firstAlive){camera.x+=(firstAlive.x-camera.x)*.025;camera.y+=(firstAlive.y-camera.y)*.025;}
 if(remaining<=1&&running)finish(firstAlive||lastAlive);
}
function draw(){
 const s=screen();ctx.clearRect(0,0,s.w,s.h);ctx.fillStyle="#11141c";ctx.fillRect(0,0,s.w,s.h);
 ctx.save();ctx.translate(s.w/2-camera.x*camera.zoom,s.h/2-camera.y*camera.zoom);ctx.scale(camera.zoom,camera.zoom);
 ctx.strokeStyle="#252b38";ctx.lineWidth=1;for(let x=0;x<=WORLD.w;x+=80){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,WORLD.h);ctx.stroke();}for(let y=0;y<=WORLD.h;y+=80){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(WORLD.w,y);ctx.stroke();}
 ctx.fillStyle="#263040";for(const w of walls)ctx.fillRect(w.x,w.y,w.w,w.h);
 for(const h of hazards){if(h.type==="pit"){ctx.fillStyle="#080a10";ctx.fillRect(h.x,h.y,h.w,h.h);ctx.strokeStyle="#fe2c55";ctx.lineWidth=3;ctx.strokeRect(h.x,h.y,h.w,h.h);}else if(h.type==="beam"){ctx.save();ctx.translate(h.x+h.w/2,h.y+h.h/2);ctx.rotate(h.angle);ctx.fillStyle="#ffb547";ctx.fillRect(-h.w/2,-h.h/2,h.w,h.h);ctx.restore();}else{ctx.fillStyle=h.open?"#25f4ee":"#647080";ctx.fillRect(h.x,h.y,h.w,h.h);}}
 // Draw visible balls only; simulation still tracks every participant.
 const a=fromScreen(0,0),z=fromScreen(s.w,s.h),pad=40;
 for(const b of balls){if(!b.alive||b.x<a.x-pad||b.x>z.x+pad||b.y<a.y-pad||b.y>z.y+pad)continue;
  ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,Math.PI*2);ctx.fillStyle=b.color;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle="#ffffffaa";ctx.stroke();
  ctx.beginPath();ctx.arc(b.x-2,b.y-2,b.r*.32,0,Math.PI*2);ctx.fillStyle="#ffffff88";ctx.fill();
 }
 ctx.fillStyle="#25f4ee";ctx.fillRect(WORLD.w-100,WORLD.h-180,70,150);ctx.fillStyle="#081014";ctx.font="bold 20px Arial";ctx.fillText("FINISH",WORLD.w-99,WORLD.h-190);
 if(selected){const b=balls.find(x=>x.id===selected);if(b){ctx.beginPath();ctx.arc(b.x,b.y,b.r+7,0,Math.PI*2);ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.stroke();}}
 ctx.restore();$("zoomLabel").textContent=Math.round(camera.zoom*100)+"%";$("cameraLabel").textContent="КАМЕРА · "+({free:"СВОБОДНА",last:"ПОСЛЕДНИЙ",first:"ПЕРВЫЙ",leaders:"ПЕРВЫЕ",all:"ВСЯ КАРТА"}[mode]);
}
function frame(now){if(!running)return;const dt=Math.min((now-lastTime)/1000||0,.04);lastTime=now;if(!paused){for(let i=0;i<speed;i++)update(dt/speed);if(Math.floor(elapsed*4)!==Math.floor((elapsed-dt)*4)){updateStats();renderLogs();}}draw();raf=requestAnimationFrame(frame);}
function updateStats(){const alive=balls.reduce((n,b)=>n+(b.alive?1:0),0);$("alive").textContent=alive.toLocaleString("ru-RU");$("out").textContent=(balls.length-alive).toLocaleString("ru-RU");$("debugAlive").textContent=alive.toLocaleString("ru-RU");$("debugOut").textContent=(balls.length-alive).toLocaleString("ru-RU");}
function renderLogs(){const q=$("debugSearch").value.toLowerCase(),items=logs.filter(x=>(x.name+" "+x.uid).toLowerCase().includes(q)).slice(0,300);$("logList").innerHTML=items.map(x=>'<div class="log-row" data-x="'+x.x+'" data-y="'+x.y+'"><span class="mini-avatar" style="background:'+x.color+'">'+x.name[0].toUpperCase()+'</span><span class="person"><b>'+esc(x.name)+'</b><small>'+esc(x.uid)+' · '+formatTime(x.time)+'</small></span><span class="event-tag">'+esc(x.reason)+'</span></div>').join("")||'<div class="empty">Ничего не найдено</div>';}
function renderTop(){const q=$("topSearch").value.toLowerCase();$("topList").innerHTML=balls.slice(0,50).filter(b=>b.name.toLowerCase().includes(q)||b.uid.toLowerCase().includes(q)).map((b,i)=>'<div class="top-row" data-id="'+b.id+'"><span class="rank">'+(i+1).toString().padStart(2,"0")+'</span><span class="mini-avatar" style="background:'+b.color+'">'+b.name[0].toUpperCase()+'</span><span class="person"><b>'+esc(b.name)+'</b><small>'+esc(b.uid)+'</small></span></div>').join("");}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function formatTime(t){return new Date(t*1000).toISOString().slice(14,19);}
function finish(b){running=false;finished=true;cancelAnimationFrame(raf);updateStats();$("status").textContent="ЗАВЕРШЕНО";$("pause").disabled=true;if(b){$("winnerName").textContent=b.name;$("winnerId").textContent=b.uid;$("winnerAvatar").textContent=b.name[0].toUpperCase();$("winner").classList.remove("hidden");camera.x=b.x;camera.y=b.y;}}
function start(){if(running)return;if(!spawned){makeBalls(TOTAL);spawned=true;}running=true;paused=false;finished=false;elapsed=0;lastTime=performance.now();$("welcome").classList.add("hidden");$("winner").classList.add("hidden");$("status").textContent="LIVE";$("pause").disabled=false;$("pause").textContent="ПАУЗА";raf=requestAnimationFrame(frame);}
function reset(){running=false;paused=false;finished=false;cancelAnimationFrame(raf);spawned=false;elapsed=0;makeBalls(TOTAL);$("status").textContent="ГОТОВО";$("pause").disabled=true;$("pause").textContent="ПАУЗА";$("winner").classList.add("hidden");$("welcome").classList.remove("hidden");camera={x:WORLD.w/2,y:WORLD.h/2,zoom:.55};draw();}
function zoomAt(factor,px=screen().w/2,py=screen().h/2){const before=fromScreen(px,py);camera.zoom=clamp(camera.zoom*factor,.12,2.5);const after=fromScreen(px,py);camera.x+=before.x-after.x;camera.y+=before.y-after.y;draw();}
function fit(){const s=screen();camera.zoom=Math.min(s.w/WORLD.w,s.h/WORLD.h)*.92;camera.x=WORLD.w/2;camera.y=WORLD.h/2;draw();}
canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cx:camera.x,cy:camera.y};});
canvas.addEventListener("pointermove",e=>{if(!drag)return;if(mode!=="free")return;camera.x=drag.cx-(e.clientX-drag.x)/camera.zoom;camera.y=drag.cy-(e.clientY-drag.y)/camera.zoom;draw();});
canvas.addEventListener("pointerup",e=>{if(!drag)return;const moved=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);drag=null;if(moved<5){const p=fromScreen(e.offsetX,e.offsetY);let best=null,dist=18/camera.zoom;for(const b of balls){if(!b.alive)continue;const d=Math.hypot(b.x-p.x,b.y-p.y);if(d<dist){best=b;dist=d;}}if(best){selected=best.id;camera.x=best.x;camera.y=best.y;draw();}}});
canvas.addEventListener("wheel",e=>{e.preventDefault();zoomAt(e.deltaY<0?1.12:.89,e.offsetX,e.offsetY);},{passive:false});
$("zoomIn").onclick=()=>zoomAt(1.2);$("zoomOut").onclick=()=>zoomAt(.83);$("fit").onclick=fit;$("start").onclick=start;$("reset").onclick=reset;$("closeWinner").onclick=()=>$("winner").classList.add("hidden");
$("pause").onclick=()=>{paused=!paused;$("pause").textContent=paused?"ПРОДОЛЖИТЬ":"ПАУЗА";};
$("debugToggle").onclick=()=>$("debugPanel").classList.toggle("open");$("topToggle").onclick=()=>$("topPanel").classList.toggle("open");
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).classList.remove("open"));
$("cameraMode").onchange=e=>{mode=e.target.value;if(mode==="all")fit();else draw();};$("allowFly").onchange=e=>allowFly=e.target.checked;$("speed").onchange=e=>speed=Number(e.target.value);
$("debugSearch").oninput=renderLogs;$("topSearch").oninput=renderTop;
$("logList").onclick=e=>{const row=e.target.closest(".log-row");if(row){mode="free";$("cameraMode").value="free";camera.x=Number(row.dataset.x);camera.y=Number(row.dataset.y);draw();}};
$("topList").onclick=e=>{const row=e.target.closest(".top-row");if(row){const b=balls[Number(row.dataset.id)];if(b){mode="free";$("cameraMode").value="free";camera.x=b.x;camera.y=b.y;selected=b.id;draw();}}};
let touchDist=0;canvas.addEventListener("touchstart",e=>{if(e.touches.length===2)touchDist=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);},{passive:true});canvas.addEventListener("touchmove",e=>{if(e.touches.length===2){const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);if(touchDist)zoomAt(d/touchDist);touchDist=d;}},{passive:true});
buildMaze();makeBalls(TOTAL);fit();window.addEventListener("resize",resize);resize();
})();