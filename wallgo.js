/* Wall Go I and II (two players). Loaded after shell.js; each page calls WallGo.start(1) or WallGo.start(2). */
const WN=7;
const WSTEP=[-WN,1,WN,-1]; /* up, right, down, left */
function wgWall(g,i,d){
  const r=(i/WN)|0,c=i%WN;
  if(d===0)return r===0?'#':g.H[(r-1)*WN+c];
  if(d===2)return r===WN-1?'#':g.H[r*WN+c];
  if(d===1)return c===WN-1?'#':g.V[r*(WN-1)+c];
  return c===0?'#':g.V[r*(WN-1)+c-1];
}
function wgNb(g,i,d){return wgWall(g,i,d)==='0'?i+WSTEP[d]:-1;}
function wgFree(g,i){for(let d=0;d<4;d++)if(wgWall(g,i,d)==='0')return true;return false;}
function wgSetWall(g,i,d,s){
  const r=(i/WN)|0,c=i%WN,H=g.H.split(''),V=g.V.split('');
  if(d===0)H[(r-1)*WN+c]=s;else if(d===2)H[r*WN+c]=s;else if(d===1)V[r*(WN-1)+c]=s;else V[r*(WN-1)+c-1]=s;
  return {H:H.join(''),V:V.join('')};
}
/* cells piece number pi may end its move on */
function wgDests(g,pi){
  const p=g.pcs[pi],i=p.i,occ={},out={};
  g.pcs.forEach(function(q,k){if(k!==pi)occ[q.i]=1;});
  const ok=function(j){return j>=0&&!occ[j];};
  for(let d=0;d<4;d++){
    const j=wgNb(g,i,d);if(!ok(j))continue;
    out[j]=1;
    if(g.v===1){for(let e=0;e<4;e++){const k=wgNb(g,j,e);if(ok(k)&&k!==i)out[k]=1;}}
    else if(p.k==='q'){const k=wgNb(g,j,d);if(ok(k))out[k]=1;}
    else{[(d+1)%4,(d+3)%4].forEach(function(e){const k=wgNb(g,j,e);if(ok(k))out[k]=1;});}
  }
  const moved=Object.keys(out).length>0;
  if(g.v===1&&moved)out[i]=1; /* staying is allowed in Wall Go I when the piece could have moved */
  return Object.keys(out).map(Number).filter(function(j){return wgFree(g,j);});
}
function wgCanMove(g,s){return g.pcs.some(function(p,k){return p.s===s&&wgDests(g,k).length>0;});}
function wgRegions(g){
  const id=[],regs=[];for(let i=0;i<WN*WN;i++)id.push(-1);
  for(let s=0;s<WN*WN;s++){
    if(id[s]>=0)continue;
    const q=[s],cells=[];id[s]=regs.length;
    while(q.length){const x=q.pop();cells.push(x);for(let d=0;d<4;d++){const j=wgNb(g,x,d);if(j>=0&&id[j]<0){id[j]=regs.length;q.push(j);}}}
    regs.push({cells:cells,a:0,b:0});
  }
  g.pcs.forEach(function(p){regs[id[p.i]][p.s]++;});
  let mixed=false;const sc={a:0,b:0},big={a:0,b:0},own=[];for(let i=0;i<WN*WN;i++)own.push('');
  regs.forEach(function(r){
    if(r.a&&r.b){mixed=true;return;}
    const s=r.a?'a':r.b?'b':'';
    if(s){sc[s]+=r.cells.length;if(r.cells.length>big[s])big[s]=r.cells.length;r.cells.forEach(function(c){own[c]=s;});}
  });
  const stuck={a:0,b:0};
  g.pcs.forEach(function(p){const r=regs[id[p.i]];if(r.a&&r.b)stuck[p.s]++;});
  return {mixed:mixed,sc:sc,big:big,own:own,stuck:stuck};
}
function wgNew(v,first){
  const H=[],V=[];for(let i=0;i<(WN-1)*WN;i++){H.push('0');V.push('0');}
  return {v:v,pcs:[{s:'a',k:'o',i:8},{s:'a',k:'o',i:40},{s:'b',k:'o',i:12},{s:'b',k:'o',i:36}],H:H.join(''),V:V.join(''),
    phase:'place',pl:0,first:first,turn:first,last:{i:-1,d:-1}};
}
/* the patch after seat s moves piece pi to cell `to` and walls side d */
function wgCommit(g,s,pi,to,d){
  const pcs=g.pcs.map(function(p,k){return k===pi?{s:p.s,k:p.k,i:to}:{s:p.s,k:p.k,i:p.i};});
  const w=wgSetWall(g,to,d,s),ng={v:g.v,pcs:pcs,H:w.H,V:w.V},o=s==='a'?'b':'a';
  const R=wgRegions(ng),patch={pcs:pcs,H:w.H,V:w.V,last:{i:to,d:d}};
  let over=!R.mixed,next=o;
  if(!over&&!wgCanMove(ng,o)){if(wgCanMove(ng,s))next=s;else over=true;}
  if(!over){patch.turn=next;return {patch:patch,over:false};}
  const fa=R.sc.a+(R.mixed?R.stuck.a:0),fb=R.sc.b+(R.mixed?R.stuck.b:0);
  patch.phase='done';patch.fin={a:fa,b:fb};
  let win=fa>fb?'a':fb>fa?'b':'draw',why=fa+' 대 '+fb;
  if(win==='draw'&&g.v===2&&R.big.a!==R.big.b){win=R.big.a>R.big.b?'a':'b';why+=', 가장 큰 구역 '+R.big.a+' 대 '+R.big.b;}
  return {patch:patch,over:true,win:win,why:why};
}

const WallGo={};
WallGo.start=function(v){'use strict';
  const h=Shell.h,opp=Shell.opp;
  let sel=-1,to=-1,key='';
  function turnOf(ctx){return ctx.g.turn;}
  function render(ctx){
    const S=ctx.S,g=ctx.g,st=ctx.stage;
    const k=S.code+':'+S.round+':'+g.pl+':'+g.H+g.V+g.turn;if(k!==key){key=k;sel=-1;to=-1;}
    st.textContent='';
    const seat=ctx.mode==='online'?ctx.me:g.turn;
    const act=!S.winner&&g.turn===seat&&ctx.my(seat);
    const R=wgRegions(g);
    const view={v:g.v,H:g.H,V:g.V,pcs:g.pcs.map(function(p,i){return {s:p.s,k:p.k,i:(i===sel&&to>=0)?to:p.i};})};
    const at={};view.pcs.forEach(function(p,i){at[p.i]=i;});
    const ds=act&&g.phase==='move'&&sel>=0?wgDests(g,sel):[];
    const bd=h('div');bd.id='wg';
    for(let i=0;i<WN*WN;i++){
      const r=(i/WN)|0,c=i%WN,cell=h('div','wc'+(R.own[i]?' own-'+R.own[i]:''));
      if(g.last.i===i)cell.classList.add('last');
      const tap=h('button','tap');tap.type='button';
      const pi=at[i];
      if(pi!==undefined){
        const p=view.pcs[pi];
        tap.appendChild(h('span','wp '+p.s+' '+p.k+(pi===sel?' sel':'')));
        tap.setAttribute('aria-label',(p.s==='a'?'빨강 ':'파랑 ')+(p.k==='q'?'사각 말':'원형 말'));
      }else tap.setAttribute('aria-label','빈 칸');
      if(ds.indexOf(i)>=0&&!(to===i))cell.classList.add('dst');
      if(act&&g.phase==='place'&&pi===undefined){
        cell.classList.add('can');
        tap.onclick=function(){
          const pcs=g.pcs.concat([{s:seat,k:g.v===2?'q':'o',i:i}]),pl=g.pl+1,seq=[g.first,opp(g.first),opp(g.first),g.first];
          ctx.write(pl>=4?{pcs:pcs,pl:pl,phase:'move',turn:g.first}:{pcs:pcs,pl:pl,turn:seq[pl]});
        };
      }else if(act&&g.phase==='move'){
        tap.onclick=function(){
          const own=g.pcs.findIndex(function(p,k2){return p.s===seat&&((k2===sel&&to>=0)?to:p.i)===i;});
          if(ds.indexOf(i)>=0){to=i;}
          else if(own>=0&&!(own===sel&&to>=0)){sel=own;to=-1;}
          else if(own<0){sel=-1;to=-1;}
          render(ctx);
        };
      }
      cell.appendChild(tap);
      if(c<WN-1&&g.V[r*(WN-1)+c]!=='0')cell.appendChild(h('i','wr '+g.V[r*(WN-1)+c]));
      if(r<WN-1&&g.H[r*WN+c]!=='0')cell.appendChild(h('i','wb '+g.H[r*WN+c]));
      if(act&&g.phase==='move'&&sel>=0&&to===i){
        ['t','r','b','l'].forEach(function(nm,d){
          if(wgWall(g,i,d)!=='0')return;
          const b=h('button','ws '+nm);b.type='button';b.setAttribute('aria-label',['위','오른쪽','아래','왼쪽'][d]+'에 벽 세우기');
          b.onclick=function(){
            const res=wgCommit(g,seat,sel,to,d);sel=-1;to=-1;
            if(res.over)ctx.win(res.win,res.why,res.patch);else ctx.write(res.patch);
          };
          cell.appendChild(b);
        });
      }
      bd.appendChild(cell);
    }
    st.appendChild(bd);
    if(S.winner)return;
    const who=ctx.mode==='online'?(act?'내 차례':ctx.name(g.turn)+' 차례'):ctx.name(g.turn)+' 차례';
    if(g.phase==='place')ctx.status(who+': '+(act?'빈 칸을 눌러 '+(g.v===2?'사각 말':'말')+'을 놓으세요.':'말을 놓는 중…')+' (배치 '+(g.pl+1)+'/4)',act);
    else if(!act)ctx.status(who+'…',false);
    else if(sel<0)ctx.status(who+': 움직일 말을 고르세요.',true);
    else if(to<0)ctx.status(who+': 초록 점이 찍힌 칸으로 옮기세요.'+(g.v===1?' 말을 다시 누르면 제자리에 둡니다.':''),true);
    else ctx.status(who+': 금색 막대를 눌러 벽을 세울 면을 고르세요. 다른 칸이나 말을 누르면 다시 고를 수 있습니다.',true);
    if(g.v===1&&act&&g.phase==='move'&&sel>=0&&to<0&&ds.indexOf(g.pcs[sel].i)>=0){
      const b=h('button','','제자리에 두고 벽만 세우기');b.onclick=function(){to=g.pcs[sel].i;render(ctx);};
      const row=h('div','row');row.appendChild(b);st.appendChild(row);
    }
  }
  const common='<li>7×7 판. 각자 말 4개 중 2개는 정해진 자리에서 시작하고, 나머지 2개는 선공, 후공, 후공, 선공 순서로 하나씩 빈 칸에 놓습니다.</li>';
  const tail='<li>움직인 뒤에는 그 말이 선 칸의 네 면 중 벽이 없는 한 면에 반드시 벽을 세웁니다. 판 가장자리에는 세울 수 없습니다.</li>'+
    '<li>다른 말이 있는 칸과 벽 너머로는 갈 수 없고, 벽을 세울 면이 남지 않은 칸으로는 갈 수 없습니다. 움직일 말이 없으면 차례를 넘깁니다.</li>'+
    '<li>모든 구역에 한 사람의 말만 남으면 끝납니다. 내 말만 있는 구역의 칸 수를 모두 더한 것이 점수이고, 말이 없는 구역은 누구의 점수도 아닙니다.</li>';
  Shell.start({
    id:'wallgo'+v,title:v===1?'벽바둑':'벽바둑 II',tagline:'벽을 세워 더 넓은 땅 차지하기',
    blurb:v===1?'말을 옮기고 벽을 하나씩 세워 내 구역을 넓히는 땅따먹기입니다. 시즌 2에 나온 원조 벽바둑 규칙.':'같은 판에 말이 두 종류입니다. 사각 말은 곧게만, 원형 말은 꺾어서 움직입니다. 시즌 3의 벽바둑.',
    local:true,
    init:function(first){return wgNew(v,first);},
    turn:turnOf,
    seatInfo:function(ctx,seat){const g=ctx.g;return g.fin?'최종 '+g.fin[seat]+'칸':'확보한 땅 '+wgRegions(g).sc[seat]+'칸';},
    render:render,
    rules:'<ul>'+common+(v===1
      ?'<li>내 차례에 말 하나를 상하좌우로 0~2칸 옮깁니다. 두 칸은 곧게 가도 되고 한 번 꺾어도 됩니다. 움직일 수 있는 말이라면 제자리에 둘 수도 있습니다.</li>'
      :'<li>정해진 자리의 말은 원형, 직접 놓는 말은 사각입니다.</li><li>사각 말은 한 방향으로 곧게 1칸 또는 2칸 움직입니다. 원형 말은 1칸 움직이거나, 1칸 간 뒤 좌우로 꺾어 1칸 더 갑니다. 곧게 2칸은 못 갑니다.</li><li>제자리에 둘 수 없습니다. 반드시 움직여야 합니다.</li>')+
      tail+'<li>동점이면 '+(v===1?'무승부입니다.':'가장 큰 구역 하나가 더 넓은 쪽이 이기고, 그것도 같으면 무승부입니다.')+'</li></ul>'+
      '<p>2인전 규칙만 넣었습니다. 방송 화면을 직접 확인하지 못해 세부 규칙은 팬 사이트의 정리를 따랐고, 제한 시간과 3인전의 벽 부수기는 넣지 않았습니다.</p>'
  });
};
