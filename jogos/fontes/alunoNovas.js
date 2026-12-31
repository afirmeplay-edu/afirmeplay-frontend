// Partida individual dos cinco jogos novos. O gabarito fica no servidor até a correção.
let partidaAluno=null,relogioAluno=null,rotaAluno='segura',ocupadoAluno=false
async function setupAlunoNovo(g){
 if(buscandoAluno)return;
 buscandoAluno=true;
 try{opcoesAluno??=await pedir('opcoes')}
 catch(err){return pop(games[g][0],'<p>'+e(err.message)+'</p><div class="row actions">'+btn('close','Voltar')+btn('setup','Tentar de novo','resume','blue',g)+'</div>')}
 finally{buscandoAluno=false}
 const bingo=g===11,max=bingo?opcoesAluno.bingo:Math.min(opcoesAluno.maximo,opcoesAluno.disciplinas.reduce((s,d)=>s+d.questoes,0))
 if(bingo&&max<9)return pop(games[g][0],'<p>O bingo precisa de nove questões com quatro alternativas. Ainda não há o bastante para o '+opcoesAluno.ano+'º ano.</p><div class="row actions">'+btn('close','Voltar')+'</div>');
 if(!max)return pop(games[g][0],'<p>Ainda não há questões para o '+opcoesAluno.ano+'º ano. Fale com o seu professor.</p><div class="row actions">'+btn('close','Voltar')+'</div>');
 cfg={g};
 const tempo=g===11?60:g===12?20:40
 pop(games[g][0],'<div class="note" style="border-left:4px solid '+games[g][3]+'">'+games[g][2]+'</div>'+
 '<div class="three">'+field('Disciplina','alDisc',opt('','Todas','')+opcoesAluno.disciplinas.filter(d=>d.questoes).map(d=>opt(d.nome,d.nome)).join(''))+
 (bingo?'<p class="muted">O bingo usa 9 questões com quatro alternativas.</p>':numfield('Questões','alTotal',Math.min(max,10),1,max))+
 field('Tempo por questão','alTempo',[15,20,30,40,45,60,90,120].map(v=>opt(v,v+' segundos',tempo)).join(''))+'</div>'+
 '<p class="muted">Questões do '+opcoesAluno.ano+'º ano. A correção aparece depois da sua resposta'+(bingo?', no sorteio do final.':'.')+'</p><div class="error" id="problem" role="alert"></div>'+
 '<div class="row actions">'+btn('close','Voltar')+btn('start','Iniciar partida','play','blue','','id="startGame"')+'</div>','setup')
}
async function iniciarAlunoNovo(){
 const botao=$('startGame'),g=cfg.g,bingo=g===11
 const quantidade=bingo?9:+$('alTotal').value,segundos=+$('alTempo').value,disciplina=$('alDisc').value||null
 if(!bingo&&(!$('alTotal').value||!$('alTotal').validity.valid)){$('problem').textContent='Escolha de 1 a '+$('alTotal').max+' questões.';return}
 botao.disabled=true;$('problem').textContent='';
 try{
  const p=await pedir('iniciarModalidade',{jogo:g,disciplina,quantidade,segundos});
  close();partidaAluno={id:p.partida_id,g,estado:p.estado};rotaAluno='segura';page='partidaAluno';mostrarAlunoNovo()
 }catch(err){if(botao.isConnected){$('problem').textContent=err.message;botao.disabled=false}}
}
function mostrarAlunoNovo(){
 const v=partidaAluno?.estado;if(!v)return;
 clearInterval(relogioAluno);
 const pergunta=v.fase==='pergunta',prof=!pergunta||v.fase==='sorteio'||v.fase==='final'
 // Na pergunta o aluno responde. Na correção, no sorteio e no fim a tela mostra os botões de seguir.
 const visao={...v,local:true}
 root.innerHTML='<main class="shell fsolo"><div class="f5flex fnoprint fsoloh"><b>AfirmePlay</b><div class="row">'+ib('sound',sound?'Desativar som':'Ativar som',sound?'audio':'silent')+fbAluno('sair','Sair')+'</div></div>'+
  Festa.desenhar(visao,prof&&v.fase!=='pergunta',true)+extrasAluno(v)+'</main>'
 window.scrollTo(0,0)
 if(pergunta&&!v.eu?.resposta&&!v.tempoEsgotado){
  if(v.prazo<=v.agora){setTimeout(atualizarAlunoNovo,400);return}
  const fim=v.prazo,base=v.agora,marco=performance.now()
  const tick=()=>{
   if(!partidaAluno||!$('tempoRestante'))return;
   const resta=Math.max(0,fim-(base+(performance.now()-marco)))
   $('tempoRestante').textContent=Math.ceil(resta/1000)+' s'
   $('tempoUI')?.classList.toggle('alerta',resta<6000)
   const barra=$('progresso');if(barra)barra.style.width=100*resta/(v.segundos*1000)+'%'
   if(!resta){clearInterval(relogioAluno);atualizarAlunoNovo()}
  }
  tick();relogioAluno=setInterval(tick,200)
 }
 if(v.fase==='final')sfx('cheer')
}
function fbAluno(acao,rotulo){return '<button type="button" class="fbtn clara" data-aluno="'+acao+'">'+rotulo+'</button>'}
function extrasAluno(v){
 if(v.fase==='pergunta'&&(v.eu?.resposta||v.tempoEsgotado)&&v.jogo===11)
  return '<div class="f5acoes">'+fbAluno('seguir',v.indice===8?'Ir ao sorteio':'Próxima questão')+'</div>'
 if(v.fase==='final')return '<div class="f5acoes" id="ffinal">'+fbAluno('menu','Voltar aos jogos')+fbAluno('repetir','Nova partida')+'</div>'
 return ''
}
async function atualizarAlunoNovo(){
 if(!partidaAluno||ocupadoAluno)return;
 ocupadoAluno=true
 try{partidaAluno.estado=await pedir('estadoModalidade',{partida:partidaAluno.id});mostrarAlunoNovo()}
 catch(err){toast(err.message)}
 finally{ocupadoAluno=false}
}
async function agirAlunoNovo(tipo,dados){
 if(!partidaAluno||ocupadoAluno)return;
 ocupadoAluno=true
 try{
  partidaAluno.estado=await pedir(tipo,{partida:partidaAluno.id,...dados})
  mostrarAlunoNovo()
 }catch(err){toast(err.message);if(err.status===409)atualizarAlunoNovo()}
 finally{ocupadoAluno=false}
}
document.addEventListener('click',ev=>{
 const rota=ev.target.closest('[data-rota]')
 if(rota&&page==='partidaAluno'){
  rotaAluno=rota.dataset.rota
  for(const bt of document.querySelectorAll('[data-rota]'))bt.setAttribute('aria-pressed',String(bt===rota))
  return
 }
 const voto=ev.target.closest('button[data-f5]')
 if(voto&&page==='partidaAluno'&&partidaAluno&&!voto.disabled){
  const a=voto.dataset.f5,v=partidaAluno.estado
  if(a==='foto')return pop('Ampliar','<img style="display:block;width:100%;max-height:76vh;object-fit:contain" src="'+e(voto.querySelector('img').src)+'">','preview')
  if(a==='voto')return agirAlunoNovo('responderModalidade',{indice:v.indice,letra:voto.dataset.letra,rota:rotaAluno})
  if(a==='ajuda')return agirAlunoNovo('ajudaModalidade',{indice:v.indice})
  if(a==='proxima'||a==='sortear')return agirAlunoNovo(a==='sortear'?'sortearModalidade':'avancarModalidade',a==='sortear'?{n:+voto.dataset.n}:{indice:v.indice,fase:v.fase})
 }
 const acao=ev.target.closest('[data-aluno]')?.dataset.aluno
 if(!acao||page!=='partidaAluno')return
 if(acao==='sair'&&partidaAluno?.estado.fase!=='final'&&!confirm('Sair desta partida? O resultado em andamento será perdido.'))return
 if(acao==='sair'||acao==='menu'||acao==='repetir'){
  const g=partidaAluno?.g;clearInterval(relogioAluno);partidaAluno=null;home();if(acao==='repetir')setupAlunoNovo(g);return
 }
 if(acao==='seguir')return agirAlunoNovo('avancarModalidade',{indice:partidaAluno.estado.indice,fase:partidaAluno.estado.fase})
})
