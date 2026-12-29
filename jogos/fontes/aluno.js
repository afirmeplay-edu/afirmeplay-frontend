// Jogo individual do aluno. O gabarito só chega depois da resposta, junto com a correção.
let opcoesAluno=null,buscandoAluno=false;
async function setupAluno(g,preset){
 if(buscandoAluno)return;
 buscandoAluno=true;
 try{opcoesAluno??=await pedir('opcoes')}
 catch(err){return pop(games[g][0],'<p>'+e(err.message)+'</p><div class="row actions">'+btn('close','Voltar')+btn('setup','Tentar de novo','resume','blue',g)+'</div>')}
 finally{buscandoAluno=false}
 const {ano,maximo,disciplinas}=opcoesAluno,total=disciplinas.reduce((s,d)=>s+d.questoes,0),max=Math.min(maximo,total);
 if(!total)return pop(games[g][0],'<p>Ainda não há questões para o '+ano+'º ano. Fale com o seu professor.</p><div class="row actions">'+btn('close','Voltar')+'</div>');
 cfg={g};
 pop(games[g][0],'<div class="note" style="border-left:4px solid '+games[g][3]+'">'+games[g][2]+'</div>'+
 '<div class="three">'+field('Disciplina','alDisc',opt('','Todas',preset?.disc||'')+disciplinas.filter(d=>d.questoes).map(d=>opt(d.nome,d.nome,preset?.disc)).join(''))+
 numfield('Questões','alTotal',Math.min(max,preset?.total||10),1,max)+
 field('Tempo por questão','alTempo',[0,30,45,60,90,120,180].map(v=>opt(v,v?v+' segundos':'Sem limite',preset?.tempo??60)).join(''))+'</div>'+
 '<p class="muted">Questões do '+ano+'º ano.</p><div class="error" id="problem" role="alert"></div>'+
 '<div class="row actions">'+btn('close','Voltar')+btn('start','Iniciar partida','play','blue','','id="startGame"')+'</div>','setup')
}
async function iniciarAluno(){
 const campo=$('alTotal'),botao=$('startGame'),g=cfg.g;
 if(!campo.value||!campo.validity.valid){$('problem').textContent='Escolha de 1 a '+campo.max+' questões.';return}
 const quantidade=+campo.value,tempo=+$('alTempo').value,disciplina=$('alDisc').value||null;
 botao.disabled=true;$('problem').textContent='';
 try{
  const p=await pedir('iniciar',{disciplina,quantidade});
  requestMatch({g,n:1,names:[texto(seed.aluno,30)||'Você'],turma:'',ano:p.ano,disc:disciplina||'',habilidades:[],filtroDescritor:'',nivel:'',total:p.total,tempo,gol:10,defesa:3,partida:p.partida_id,prox:1},Array(p.total).fill(null));
  if(p.total<quantidade)toast('Há '+p.total+(p.total===1?' questão disponível.':' questões disponíveis.'))
 }catch(err){if(botao.isConnected){$('problem').textContent=err.message;botao.disabled=false}}
}
function partidaTerminou(){
 stopClock();
 pop('Esta partida terminou','<p>O tempo para jogar esta partida acabou. Você pode começar outra.</p><div class="row actions">'+btn('finish',m.logs.length?'Ver resultado':'Voltar aos jogos','next','blue')+'</div>')
}
async function abrirAluno(i){
 if(buscandoAluno||m.fase!=='board'||m.logs.some(l=>l.num===i))return;
 const partida=m;buscandoAluno=true;toast('Abrindo a questão…');
 try{
  while(m===partida&&page==='play'&&!paused){
   try{
    const q=await pedir('questao',{partida:m.partida,numero:m.prox});
    // Saiu ou pausou enquanto carregava: a mesma questão será pedida de novo.
    if(m!==partida||page!=='play'||paused)return;
    m.qs[m.logs.length]={...q,numero:m.prox};m.prox++;$('toast').classList.remove('show');
    return abrirQuestao(i)
   }catch(err){
    if(m!==partida)return;
    if(err.status===404)return partidaTerminou();
    if(err.status!==422)return toast(err.message);
    // Questão alterada depois do sorteio. Ela sai da partida e a próxima é aberta.
    m.prox++;m.qs.pop();toast('Uma questão não pôde ser aberta e saiu da partida.');
    if(m.qs.length===m.logs.length)return finish()
   }
  }
 }finally{buscandoAluno=false}
}
async function enviarAluno(){
 const partida=m,t=m.turn,q=m.qs[t.idx];
 t.enviando=true;$('confirm').disabled=true;$('confirm').textContent='Enviando…';
 document.querySelectorAll('.alt').forEach(b=>{b.disabled=true});
 try{
  const r=await pedir('responder',{partida:m.partida,numero:q.numero,resposta:ABC[t.ans]||null});
  t.enviando=false;if(m!==partida)return;
  // Vale a resposta que o servidor guardou, mesmo que um envio anterior tenha chegado antes.
  t.ans=r.resposta?ABC.indexOf(r.resposta):-1;t.timeout=!r.resposta;
  q.gabarito=r.gabarito;q.explicacao=r.explicacao;revelar(r.correta)
 }catch(err){
  t.enviando=false;if(m!==partida)return;
  if(err.status===404)return partidaTerminou();
  toast(err.message);
  $('confirm').disabled=false;$('confirm').textContent='Enviar de novo';
  if(!t.timeout)document.querySelectorAll('.alt').forEach(b=>{b.disabled=false})
 }
}
