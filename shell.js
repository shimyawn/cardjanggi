/* Shared shell for the two-player games: lobby, direct browser-to-browser connection (PeerJS),
   state sync by merge patches, score and round handling. Each game page calls Shell.start(cfg). */
(function(){'use strict';
const $=function(id){return document.getElementById(id);};
function h(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch(e){}return null;}
function opp(s){return s==='a'?'b':'a';}
function clone(x){return JSON.parse(JSON.stringify(x));}
function merge(t,p){
  for(const k in p){
    const v=p[k];
    if(v&&typeof v==='object'&&v.__r)t[k]=v.v;
    else if(v&&typeof v==='object'&&!Array.isArray(v)){
      if(!t[k]||typeof t[k]!=='object'||Array.isArray(t[k]))t[k]={};
      merge(t[k],v);
    }else t[k]=v;
  }
  return t;
}
const CREDIT="이 게임은 넷플릭스 예능 <b>데블스 플랜: 데드 어게인(데블스 플랜 3)</b>에 나온 게임을 바탕으로 했으며, 원작 게임과 프로그램에 관한 모든 권리는 넷플릭스와 프로그램 제작진에게 있습니다. 이 페이지는 팬이 만든 비공식·비영리 팬게임으로, 방송 영상이나 공식 이미지를 쓰지 않았습니다. 권리자가 요청하면 내리겠습니다.";

let cfg=null;
const G={mode:'',code:'',fresh:false,S:null,me:'a',pid:''};
const N={peer:null,conn:null,up:false,sig:false,last:0,tryAt:0,fails:0};
const mem={};
let K='';

function started(){return !!(G.S&&G.S.seats.b.pid);}
function nameOf(seat){const n=G.S.seats[seat].name;return n||(seat==='a'?'플레이어 1':'플레이어 2');}
function showBanner(t){const b=$('banner');b.textContent=t;b.hidden=!t;}
function lobbyMsg(t){$('lobbyMsg').textContent=t||'';}
function getName(){return ($('nameIn').value||'').trim().slice(0,12)||'플레이어';}
function genCode(){const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<4;i++)s+=a[Math.floor(Math.random()*a.length)];return s;}
function inviteUrl(){return location.origin+location.pathname+'?room='+G.code;}
function persist(){if(G.mode==='online'&&G.S)ls(K+'S:'+G.code,JSON.stringify(G.S));}
function saveSess(){ls(K+'sess',JSON.stringify({code:G.code,seat:G.me}));ls('cj:name',getName());}
function loadSaved(code){try{const S=JSON.parse(ls(K+'S:'+code)||'null');return S&&S.code===code?S:null;}catch(e){return null;}}

function newState(code,pid,name){
  const first=Math.random()<0.5?'a':'b';
  return {code:code,rev:1,seats:{a:{pid:pid,name:name},b:{pid:'',name:''}},round:1,first:first,score:{a:0,b:0},winner:'',why:'',g:cfg.init(first,1)};
}

/* ---------- writes ---------- */
function write(p){
  const s=JSON.stringify(p);
  if(G.mode!=='online'){merge(G.S,JSON.parse(s));refresh();return true;}
  if(!N.up||!N.conn){showBanner('상대와 연결이 끊겨 있어요. 다시 연결되면 한 번 더 눌러 주세요.');return false;}
  try{N.conn.send({t:'patch',p:JSON.parse(s)});}catch(e){}
  merge(G.S,JSON.parse(s));G.S.rev=(G.S.rev||0)+1;persist();
  refresh();return true;
}
function refresh(){render();after();}
function after(){
  if(!cfg.after||!G.S||!started())return;
  if(G.mode==='online'&&!N.up)return;
  cfg.after(ctx());
}
function secretKey(seat){return K+'sec:'+G.code+':'+G.S.round+':'+seat;}
function ctx(){
  const S=G.S,local=G.mode!=='online';
  return {
    S:S,g:S.g,mode:G.mode,me:local?'':G.me,view:local?'a':G.me,up:local||N.up,stage:$('stage'),h:h,opp:opp,clone:clone,
    seats:local?['a','b']:[G.me],
    my:function(seat){return !S.winner&&(local||(seat===G.me&&N.up));},
    name:nameOf,
    write:function(gp,top){const p=top||{};p.g=gp;return write(p);},
    win:function(seat,why,gp){
      const p={winner:seat,why:why||''};
      if(seat!=='draw'){p.score={};p.score[seat]=S.score[seat]+1;}
      if(gp)p.g=gp;
      return write(p);
    },
    status:function(t,mine){$('statusText').textContent=t;$('status').className=mine?'mine':'';},
    rep:function(v){return {__r:1,v:v};},
    secret:function(seat){
      const k=secretKey(seat);
      return {
        get:function(){if(k in mem)return mem[k];if(local)return null;try{const v=JSON.parse(ls(k)||'null');if(v!==null)mem[k]=v;return v;}catch(e){return null;}},
        set:function(v){mem[k]=v;if(!local)ls(k,JSON.stringify(v));}
      };
    },
    redraw:render
  };
}

/* ---------- render ---------- */
function render(){
  const S=G.S;
  $('lobby').hidden=!!S;$('game').hidden=!S;
  const meta=$('meta');meta.textContent='';
  if(!S)return;
  if(G.mode==='online'){
    meta.appendChild(h('span','chip','방 '+S.code));
    if(started())meta.appendChild(h('span','chip',N.up?'연결됨':'연결 끊김, 재연결 중'));
  }else meta.appendChild(h('span','chip',G.mode==='solo'?'혼자 하기':'한 기기'));
  if(cfg.target>1||S.round>1)meta.appendChild(h('span','',S.round+(cfg.target>1?'라운드':'번째 판')));
  const pls=$('players');pls.textContent='';pls.hidden=G.mode==='solo';
  const c=ctx();
  if(G.mode!=='solo'){
    const view=c.view;
    [opp(view),view].forEach(function(seat){
      const el=h('div','pl'+(cfg.turn&&started()&&!S.winner&&cfg.turn(c)===seat?' turn':''));
      const top=h('div','top');
      top.appendChild(h('span','dot '+seat));
      top.appendChild(h('span','nm',S.seats[seat].pid?nameOf(seat):'기다리는 중'));
      if(G.mode==='online'&&seat===G.me)top.appendChild(h('span','tag','나'));
      el.appendChild(top);
      el.appendChild(h('div','sc',S.score[seat]+(cfg.unit||'승')));
      if(cfg.seatInfo&&started()){const t=cfg.seatInfo(c,seat);if(t)el.appendChild(h('div','info',t));}
      pls.appendChild(el);
    });
  }
  const st=$('stage');
  if(!started()){
    st.textContent='';
    c.status(N.sig?'초대 링크를 친구에게 보내세요. 방 코드는 '+S.code+' 입니다. 이 페이지는 열어 두세요.':'방을 여는 중…',true);
  }else{
    cfg.render(c);
    if(S.winner&&G.mode!=='solo'){
      const over=cfg.target>1&&(S.score.a>=cfg.target||S.score.b>=cfg.target);
      c.status((S.winner==='draw'?'무승부':(over?'최종 승리: ':'승리: ')+nameOf(S.winner))+(S.why?' ('+S.why+')':''),false);
    }
  }
  renderActions(c);
}
function nextRound(first,resetScore){
  const S=G.S,p={round:resetScore?1:S.round+1,first:first,winner:'',why:''};
  if(resetScore)p.score={a:0,b:0};
  p.g={__r:1,v:cfg.init(first,p.round)};
  write(p);
}
let resignArm=0;
function renderActions(c){
  const S=G.S,el=$('actions');el.textContent='';
  if(!started()&&G.mode==='online'){
    const url=inviteUrl();
    const b=h('button','primary','초대 링크 복사');
    b.onclick=function(){try{navigator.clipboard.writeText(url).then(function(){b.textContent='복사했어요';},function(){showBanner(url);});}catch(e){showBanner(url);}};
    el.appendChild(b);
    if(navigator.share){
      const s=h('button','','링크 보내기');
      s.onclick=function(){try{navigator.share({title:cfg.title,text:cfg.title+' 한 판 하자',url:url}).catch(function(){});}catch(e){}};
      el.appendChild(s);
    }
  }
  if(S.winner){
    const over=cfg.target>1&&(S.score.a>=cfg.target||S.score.b>=cfg.target);
    if(G.mode==='solo'||over||S.winner==='draw'||!cfg.loserChooses){
      const n=h('button','primary',G.mode==='solo'?'새 문제':over?'새 매치 시작':cfg.target>1?'다음 라운드':'한 판 더');
      n.onclick=function(){nextRound(over?(Math.random()<0.5?'a':'b'):opp(S.first),over);};
      el.appendChild(n);
    }else{
      const loser=opp(S.winner);
      if(G.mode!=='online'||G.me===loser){
        el.appendChild(h('span','note',(G.mode==='online'?'':nameOf(loser)+': ')+'진 쪽이 다음 라운드 순서를 고릅니다.'));
        const b1=h('button','primary','내가 선공'),b2=h('button','','내가 후공');
        b1.onclick=function(){nextRound(loser,false);};b2.onclick=function(){nextRound(opp(loser),false);};
        el.appendChild(b1);el.appendChild(b2);
      }else el.appendChild(h('span','note','상대가 다음 라운드 순서를 고르는 중…'));
    }
  }
  el.appendChild(h('span','grow'));
  if(started()&&!S.winner&&G.mode!=='solo'){
    const seat=G.mode==='online'?G.me:(cfg.turn?cfg.turn(c):'')||'a';
    const armed=resignArm&&Date.now()-resignArm<4000;
    const r=h('button','ghost',armed?'정말 기권할까요? 한 번 더':'기권');
    r.onclick=function(){
      if(!(resignArm&&Date.now()-resignArm<4000)){resignArm=Date.now();renderActions(ctx());setTimeout(function(){if(G.S)renderActions(ctx());},4100);return;}
      resignArm=0;const o=opp(seat),p={winner:o,why:'기권',score:{}};p.score[o]=S.score[o]+1;write(p);
    };
    el.appendChild(r);
  }
  const lv=h('button','ghost','나가기');lv.onclick=leave;el.appendChild(lv);
}

/* ---------- network ---------- */
function setUp(v){if(N.up===v)return;N.up=v;if(v)showBanner('');if(G.S)render();}
function killPeer(){const p=N.peer;N.peer=null;N.conn=null;N.sig=false;N.up=false;if(p){try{p.destroy();}catch(e){}}}
function validState(S){return !!S&&typeof S==='object'&&S.code===G.code&&!!S.seats&&!!S.seats.a&&!!S.seats.b&&!!S.score&&!!S.g&&typeof S.g==='object';}
function attach(conn){
  conn.on('open',function(){
    if(N.conn&&N.conn!==conn){try{N.conn.close();}catch(e){}}
    N.conn=conn;N.last=Date.now();N.fails=0;setUp(true);
    try{conn.send(G.S?{t:'state',S:G.S}:{t:'hello'});}catch(e){}
  });
  conn.on('data',function(m){if(N.conn!==conn)return;N.last=Date.now();onMsg(m);});
  conn.on('close',function(){if(N.conn===conn){N.conn=null;setUp(false);}});
  conn.on('error',function(){});
}
function onMsg(m){
  if(!m||typeof m!=='object')return;
  if(m.t==='state'){
    if(validState(m.S)&&(!G.S||(m.S.rev||0)>(G.S.rev||0))){G.S=m.S;persist();}
    if(!G.S)return;
    if(G.me==='b'&&G.S.seats.b.pid!==G.pid){write({seats:{b:{pid:G.pid,name:getName()}}});return;}
    refresh();
  }else if(m.t==='hello'){
    if(G.S){try{N.conn.send({t:'state',S:G.S});}catch(e){}}
  }else if(m.t==='patch'&&G.S&&m.p&&typeof m.p==='object'){
    merge(G.S,m.p);G.S.rev=(G.S.rev||0)+1;persist();refresh();
  }
}
function hostOpen(){
  if(G.mode!=='online'||G.me!=='a')return;
  killPeer();N.tryAt=Date.now();
  let peer;
  try{peer=new Peer(cfg.prefix+G.code);}catch(e){showBanner('연결 모듈을 불러오지 못했어요. 새로고침해 주세요.');return;}
  N.peer=peer;
  peer.on('open',function(){if(N.peer!==peer)return;N.sig=true;if(G.S)render();});
  peer.on('connection',function(c){if(N.peer===peer)attach(c);});
  peer.on('disconnected',function(){if(N.peer===peer){N.sig=false;if(G.S)render();}});
  peer.on('error',function(e){
    if(N.peer!==peer)return;
    if(e&&e.type==='unavailable-id'&&G.fresh&&G.S&&!started()){
      ls(K+'S:'+G.code,null);G.code=genCode();G.S.code=G.code;persist();saveSess();hostOpen();render();
    }
  });
}
function guestConnect(){
  if(G.mode!=='online'||G.me!=='b'||N.up)return;
  killPeer();N.tryAt=Date.now();
  let peer;
  try{peer=new Peer();}catch(e){lobbyMsg('연결 모듈을 불러오지 못했어요. 새로고침해 주세요.');return;}
  N.peer=peer;
  peer.on('open',function(){if(N.peer!==peer)return;N.sig=true;attach(peer.connect(cfg.prefix+G.code,{reliable:true}));});
  peer.on('error',function(e){
    if(N.peer!==peer)return;
    if(e&&e.type==='peer-unavailable'){
      N.fails++;
      const t='방장이 지금 접속해 있지 않아요. 방장이 페이지를 열어 두면 자동으로 연결됩니다.';
      if(G.S)showBanner(t);else lobbyMsg(N.fails>1?t+' 코드와 게임 종류가 맞는지도 확인해 주세요.':'방을 찾는 중…');
    }
  });
}
setInterval(function(){
  if(G.mode!=='online')return;
  const now=Date.now();
  if(N.up){
    if(now-N.last>14000){const c=N.conn;N.conn=null;setUp(false);try{if(c)c.close();}catch(e){}}
    else{try{N.conn.send({t:'ping'});}catch(e){}}
  }
  if(G.me==='b'){if(!N.up&&now-N.tryAt>7000)guestConnect();}
  else if(!N.peer||N.peer.destroyed){if(now-N.tryAt>4000)hostOpen();}
  else if(N.peer.disconnected){try{N.peer.reconnect();}catch(e){}}
},4000);

/* ---------- lobby ---------- */
function startOnline(seat,code,S){killPeer();showBanner('');G.mode='online';G.me=seat;G.code=code;G.S=S;saveSess();}
function noPeer(){
  if(typeof Peer!=='undefined')return false;
  lobbyMsg('연결 모듈을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.');return true;
}
function createRoom(){
  if(noPeer())return;
  const code=genCode();G.code=code;
  startOnline('a',code,newState(code,G.pid,getName()));G.fresh=true;persist();hostOpen();render();
}
function joinRoom(code){
  code=(code||'').toUpperCase().trim();
  if(!/^[A-Z0-9]{4}$/.test(code)){lobbyMsg('방 코드는 4글자예요.');return;}
  if(noPeer())return;
  const saved=loadSaved(code);
  startOnline('b',code,saved&&saved.seats.b.pid===G.pid?saved:null);
  lobbyMsg('방에 연결하는 중…');render();guestConnect();
}
function resume(sess){
  if(sess.seat!=='a'){joinRoom(sess.code);return;}
  if(noPeer())return;
  const S=loadSaved(sess.code);
  if(!S){lobbyMsg('저장된 게임을 찾지 못했어요. 새로 방을 만들어 주세요.');ls(K+'sess',null);$('resumeBtn').hidden=true;return;}
  startOnline('a',sess.code,S);G.fresh=false;hostOpen();render();
}
function startOffline(mode){
  killPeer();showBanner('');G.mode=mode;G.code=mode.toUpperCase();G.me='a';
  for(const k in mem)delete mem[k];
  const S=newState(G.code,'x',mode==='solo'?'나':'빨강');
  S.seats.b={pid:'x',name:mode==='solo'?'문제':'파랑'};
  G.S=S;refresh();
}
function leave(){
  killPeer();G.S=null;G.mode='';ls(K+'sess',null);showBanner('');
  $('resumeBtn').hidden=true;lobbyMsg('');render();
}

const Shell={h:h,opp:opp,clone:clone};
Shell.start=function(c){
  cfg=c;cfg.target=cfg.target||1;cfg.prefix='dp3-'+cfg.id+'-v1-';K='dp3:'+cfg.id+':';
  G.pid=ls('cj:pid')||('p'+Math.random().toString(36).slice(2,10)+Date.now().toString(36));ls('cj:pid',G.pid);
  document.title=cfg.title;
  $('app').innerHTML=
    '<header><a class="back" href="./">게임 목록</a><h1></h1><div id="meta"></div></header>'+
    '<section id="lobby">'+
      '<div class="box"><h2 id="tagline"></h2><p id="blurb"></p></div>'+
      '<div class="box" id="onlineBox"><h2>친구와 온라인 대전</h2><p>가입 없이 초대 링크만 보내면 됩니다. 두 기기가 직접 연결되므로 방을 만든 사람은 게임이 끝날 때까지 이 페이지를 열어 두세요.</p>'+
        '<div><label for="nameIn">닉네임</label><input id="nameIn" maxlength="12" placeholder="플레이어" autocomplete="off"></div>'+
        '<div class="row"><button class="primary" id="createBtn">방 만들기</button><span class="or">또는</span><input id="codeIn" maxlength="4" placeholder="코드" autocomplete="off" aria-label="방 코드"><button id="joinBtn">참가</button></div>'+
        '<button id="resumeBtn" hidden></button><div id="lobbyMsg" role="status"></div></div>'+
      '<div class="box" id="localBox" hidden><h2>한 기기에서 둘이</h2><p>폰 하나를 번갈아 넘기며 둡니다.</p><div><button id="localBtn">한 기기로 시작</button></div></div>'+
      '<div class="box" id="soloBox" hidden><h2>혼자 하기</h2><p id="soloBlurb"></p><div><button id="soloBtn">혼자 시작</button></div></div>'+
    '</section>'+
    '<section id="game" hidden><div id="banner" hidden role="alert"></div><div id="players"></div><div id="status"><span id="statusText" role="status"></span></div><div id="stage"></div><div id="actions" class="actions"></div></section>'+
    '<details id="rules"><summary>규칙</summary><div id="rulesBody"></div></details>'+
    '<footer id="credit"></footer>';
  $('app').querySelector('h1').textContent=cfg.title;
  $('tagline').textContent=cfg.tagline||cfg.title;$('blurb').textContent=cfg.blurb||'';
  $('rulesBody').innerHTML=cfg.rules||'';
  $('credit').innerHTML=CREDIT;
  $('localBox').hidden=!cfg.local;$('soloBox').hidden=!cfg.solo;$('soloBlurb').textContent=cfg.soloBlurb||'';
  $('createBtn').onclick=createRoom;
  $('joinBtn').onclick=function(){joinRoom($('codeIn').value);};
  $('codeIn').addEventListener('keydown',function(e){if(e.key==='Enter')joinRoom($('codeIn').value);});
  $('localBtn').onclick=function(){startOffline('local');};
  $('soloBtn').onclick=function(){startOffline('solo');};
  $('nameIn').value=ls('cj:name')||'';
  let room='';
  try{room=(new URLSearchParams(location.search).get('room')||'').toUpperCase();}catch(e){}
  if(/^[A-Z0-9]{4}$/.test(room)){$('codeIn').value=room;lobbyMsg('초대받은 방 '+room+' 입니다. 닉네임을 정하고 참가를 눌러 주세요.');}
  let sess=null;try{sess=JSON.parse(ls(K+'sess')||'null');}catch(e){}
  if(sess&&sess.code&&(!room||room===sess.code)){
    const rb=$('resumeBtn');rb.hidden=false;rb.textContent='하던 게임 이어서 하기 (방 '+sess.code+')';
    rb.onclick=function(){resume(sess);};
  }
  render();
};
window.Shell=Shell;
})();
