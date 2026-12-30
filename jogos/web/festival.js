;globalThis.Festa=(()=>{
const nomes=['Bingo dos Descritores','Quiz Relâmpago','Duelo de Saberes','Rumo ao Milhão','Expedição do Saber']
const linha=['Complete a cartela de A a I.','Acumule bônus em sequência.','Time Sol contra time Lua.','Suba até 1 milhão de pontos.','Escolha o risco de cada trilha.']
const regras=[
'Projete de A até I. Cada equipe anota o número escolhido na cartela. O professor passa as questões e, no final, sorteia os nove números corretos. Vencem as cartelas com nove acertos.',
'Cada acerto rende de 500 a 1.000 pontos pela rapidez. A partir do segundo acerto consecutivo, ganhe uma estrela extra por acerto na sequência, até cinco por rodada. Um erro quebra a sequência.',
'A entrada alterna os times Sol e Lua. O maior percentual de acertos em cada questão vale uma vitória para a equipe. Em empate, ninguém pontua na rodada. Vence o time com mais vitórias.',
'Cada pessoa responde a toda a sua sequência antes de passar a vez. As questões são diferentes para cada participante. Acerte para subir até 1 milhão de pontos. Um erro ou o fim do tempo leva ao último prêmio protegido. Uma vez por turno, elimine duas opções erradas em questões com 4 ou 5 alternativas.',
'Escolha a trilha antes de responder. Na segura, avance uma casa ao acertar. Na ousada, avance duas se acertar e recue uma se errar. Ganha quem chegar mais longe.'
]
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pad=n=>String(n).padStart(2,'0'),az='ABCDEFGHI',fmt=n=>Number(n||0).toLocaleString('pt-BR'),range=n=>Array.from({length:n},(_,k)=>k)
const pack=q=>q.modeloBingo||/^BINGO-D(1[4-9]|20)-[A-I]$/.test(q.id)
const anoOK=(q,y)=>!y||q.ano==y||(y==4&&pack(q))
const elegivel=q=>(q.nop??q.alternativas?.length)===4
const capas=g=>'<i class="fcapa capa'+g+'" aria-hidden="true"></i>'
function pacotes(qs){
 const lista=qs.filter(q=>pack(q)&&elegivel(q))
 return range(7).map(i=>'D'+(14+i)).map(d=>({d,itens:lista.filter(q=>q.descritor===d).sort((a,b)=>a.id.localeCompare(b.id))})).filter(m=>m.itens.length===9)
}
function blocoPacote(lista){
 return '<label class="f5campo">Atividade<select id="fpack"><option value="">Escolher no banco de questões</option>'+lista.map(m=>'<option value="'+m.d+'">4º e 5º · '+m.d+' · '+e(m.itens[0].foco||'Matemática')+'</option>').join('')+'</select></label>'
}
function opBingo(){
 return '<section class="f5modes" id="fmodes"><input type="hidden" id="fsorteio" value="corretos"><input type="checkbox" id="fmistura" hidden disabled><p id="fexp"></p><div id="papel6"></div></section>'
}
function textoSorteio(){
 const c=document.getElementById('fsorteio');c.value='corretos'
 document.getElementById('fmistura').checked=false
 document.getElementById('fexp').textContent=c.dataset.papel==='1'?'Cada equipe anota as respostas na cartela. O relógio é um aviso. Avance quando a turma estiver pronta.':'O professor controla a passagem das questões. Após a questão I, o sorteio mostra as nove respostas corretas, inclusive as que ninguém marcou.'
}
const modo=v=>'Sorteio do gabarito'
const bot=(k,t,cl='',attr='')=>'<button type="button" data-f5="'+k+'" class="fbtn '+cl+'" '+attr+'>'+t+'</button>'
function foto(x,label){return x?bot('foto','<img src="'+e(x)+'" alt="'+e(label)+'"><small>Ampliar</small>','ffoto'):''}
function cartela(a,v,i=-1,nome='Minha cartela'){
 const sorteados=v.sorteados||[],xs=range(9).map(k=>a?.[k]||null),ac=xs.filter(n=>sorteados.includes(n)).length
 return '<section class="f5cartela"><div class="f5flex"><strong>'+e(nome)+'</strong><small>'+(v.fase==='pergunta'?xs.filter(Boolean).length+' de 9':ac+' de 9 marcadas')+'</small></div><div class="f5grade">'+xs.map((n,k)=>{
   const sim=n&&sorteados.includes(n)
   return '<div class="f5casa '+(sim?'acertada':n?'ocupada':k===i?'atual':'')+'" aria-label="'+az[k]+' '+(n?pad(n):'vazia')+(sim?' sorteada':'')+'"><small>'+az[k]+'</small><b>'+(n?pad(n):'')+'</b>'+(n?'':'<em>'+pad(k*4+1)+'–'+pad(k*4+4)+'</em>')+(sim?'<i>✓</i>':'')+'</div>'
 }).join('')+'</div></section>'
}
function banner(v,etapa,noclock){
 return '<div class="f5flex ftop"><div>'+capas(v.jogo)+'<div><small>'+e(v.nomeJogo||nomes[v.jogo-11])+(v.local?'':' &nbsp; · &nbsp; Sala '+e(v.codigo))+'</small><h2>'+e(etapa)+'</h2></div></div>'+(noclock?'':'<span id="tempoUI" class="ftempo"><b id="tempoRestante"></b></span>')+'</div>'+(noclock?'':'<div class="flinha"><i id="progresso"></i></div>')
}
function questao(q,i,bingo,resposta,gab,comentario,ver,eliminadas=[],votos=null){
 const aberto=!ver&&!resposta&&!gab
 return '<article class="fpainel fpergunta pergunta"><div class="fmeta">'+e([pack(q)?'4º e 5º ano':q.ano+'º ano',q.disciplina,q.descritor===q.habilidade?null:q.descritor,q.habilidade,q.dificuldade].filter(Boolean).join(' · '))+'</div>'+
 (q.texto||q.imagens?.length?'<div class="fsup">'+(q.texto?'<div class="fleitura">'+e(q.texto)+'</div>':'')+(q.imagens||[]).map(s=>foto(s,'Apoio da questão')).join('')+'</div>':'')+
 '<h2>'+e(q.enunciado)+'</h2><div class="fops">'+q.alternativas.map((t,k)=>{
  const l=az[k],s=gab===l?'correta':resposta===l?gab?'erro':'marcada':'',el=eliminadas?.includes(l)
  const n=bingo?pad(i*4+k+1):l
  return '<div class="fopt '+s+' '+(el?'feliminada':'')+'">'+bot('voto','<b>'+n+'</b><span>'+e(el?'Eliminada':t)+'</span>'+(gab===l?'✓':l===resposta?'●':'')+(votos?'<small>'+Number(votos[k]||0)+' voto(s)</small>':''),'fopc op','data-letra="'+l+'" '+(aberto&&!el?'':'disabled'))+(!el?foto(q.imagensAlternativas?.[k],'Opção '+n):'')+'</div>'
 }).join('')+'</div>'+(gab?'<section class="fresp feedback"><b>Resposta correta · '+(bingo?pad(i*4+az.indexOf(gab)+1):gab)+'</b><div>'+e(comentario)+'</div></section>':'')+'</article>'
}
const pontos=(r,g)=>g===11?(r.marcados||0)+'/9':g===15?fmt(r.casas)+' casa'+(r.casas===1?'':'s'):fmt(r.pontos)+' pts'
function placar(v,fim=false){
 let p=fim?v.ranking:v.ranking.slice(0,5)
 if(!fim&&v.eu&&!p.some(r=>r.nome===v.eu.nome))p=[...p,v.eu]
 return '<section class="fpainel frank"><h3>'+(v.jogo===11?'Cartelas':v.jogo===13?'Desempenho individual':'Classificação')+'</h3>'+p.map(r=>'<div class="'+(v.eu?.nome===r.nome?'minha':'')+'"><span>'+e(r.posicao)+'º</span><div><b>'+e(r.nome)+'</b><small>'+(v.jogo===11&&!fim?fmt(r.preenchidos)+' preenchidas':(r.equipe?e(r.equipe)+' · ':'')+fmt(r.acertos)+' acerto(s)'+(v.jogo===12?' · '+fmt(r.sequencia)+' em série':''))+'</small></div><strong>'+pontos(r,v.jogo)+'</strong></div>').join('')+'</section>'
}
const variacaoMilhao=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n))+' pts'
function premiosMilhao(v){
 const t=v.turno
 if(v.fase==='final')return '<section class="fpainel m6historico"><h3>Prêmio por questão</h3>'+t.historico.map((p,i)=>{
  let soma=0
  return '<details '+(!i?'open':'')+'><summary>'+e(p.nome)+' · '+fmt(p.pontos)+' pts</summary><div><b>Questão</b><b>Variação</b><b>Total</b></div>'+
  p.ganhos.map((a,k)=>'<div><span>'+(k+1)+'</span><b class="'+(a<0?'m6perda':'')+'">'+variacaoMilhao(a)+'</b><span>'+fmt(soma+=a)+'</span></div>').join('')+'</details>'
 }).join('')+'</section>'
 const concluido=v.fase==='correcao'&&t.numero===t.porPessoa
 const visible=(i)=>t.porPessoa<=10||Math.abs(i-t.degrau)<=2||i===t.porPessoa-1||v.protecoes.includes(i+1)
 const degraus=v.escada.map((n,i)=>visible(i)?'<div class="'+(i<t.degrau?'passou':i===t.degrau&&!concluido?'alvo':'')+'"><span>'+(i+1)+'º '+(v.protecoes.includes(i+1)?' ◆':'')+'</span><b>'+fmt(n)+'</b></div>':'')
 return '<section class="fcoisa fmilhao"><small>'+(concluido?'Prêmio final':'Acumulado')+' · '+e(t.nome)+'</small><strong>'+fmt(t.pontos)+' pts</strong><div class="fdegraus">'+degraus.reverse().join('')+'</div><small>◆ Protegidos · '+fmt(t.protegido)+' pts</small><small>'+(t.ajudaUsada?'Ajuda já usada':'Uma ajuda em questões com 4 ou 5 opções')+'</small></section>'
}
function telaMilhao(v,prof,local){
 const t=v.turno,u=v.eu,cor=v.fase==='correcao',ultimo=t.numero===t.porPessoa
 const ativo=!prof&&t.minha&&!cor
 const terminou=ultimo&&cor,proximo=terminou&&t.proximo
 const rotulo=(cor?'Correção':'Questão')+' '+t.numero+' de '+t.porPessoa
 const cabecalho='Participante '+t.ordem+' de '+v.quantidade
 const resultado=!t.resposta?'Sem resposta':t.resposta===v.gabarito?'Acertou!':'Errou'
 const orientacao=terminou?(proximo?'A seguir, '+proximo:'Todos concluíram'):cor?'Prêmio acumulado':
   t.minha?'É sua vez de responder':prof?'Aguarde a resposta':'Você '+(t.posicao<t.ordem?'já concluiu seu turno':'joga em '+t.posicao+'º lugar')
 const descricao=cor?resultado+' · '+variacaoMilhao(t.ganho):'Vale '+variacaoMilhao(v.escada[t.degrau]-t.pontos)
 const correcao=cor?' '+(t.ganho>0?'m6sobe':'m6volta'):''
 const seguir=ultimo?(proximo?(local?'Passar para ':'Começar turno de ')+e(proximo):'Ver classificação'):'Próxima questão'
 const ajuda=ativo&&u?.ajudaDisponivel?bot('ajuda','Eliminar duas opções','fouro'):''
 const fechar=prof&&!cor&&!local?bot('fechar','Encerrar tempo','clara','id="fechar"'):''
 return banner(v,rotulo,cor)+
 '<section class="m6faixa'+correcao+'" aria-live="polite"><div><small>'+cabecalho+'</small><h3>'+e(t.nome)+'</h3></div>'+
 '<div><small>'+(cor?'Nesta questão':'Se acertar')+'</small><strong>'+descricao+'</strong></div>'+
 '<div><small>'+e(orientacao)+'</small><b>Total · '+fmt(t.pontos)+' pts</b></div>'+(ajuda||fechar)+'</section>'+
 '<div class="fcols"><div>'+questao(v.questao,v.indice,false,cor?t.resposta:u?.resposta,cor?v.gabarito:null,v.explicacao,!ativo,u?.eliminadas)+
 (cor&&prof?bot('proxima',seguir,'flarga'):'')+'</div><aside>'+premiosMilhao(v)+(cor?placar(v):'')+'</aside></div>'
}
function etapa(v,prof,cor){
 const u=v.eu,g=v.jogo,lista=u?[u]:v.ranking.slice(0,3)
 if(g===11)return u?cartela(u.cartela,v,v.indice):'<div class="fpainel"><h3>'+modo(v)+'</h3>'+cartela(null,v,v.indice,'Mapa das questões')+'<p>'+(v.papel?'Anote o número escolhido na casa da letra.':'As casas são preenchidas nos aparelhos dos participantes.')+'</p></div>'
 if(g===12)return '<section class="fcoisa"><h3>⚡ Sequência de acertos</h3>'+lista.map(r=>'<div class="fbar"><b>'+e(r.nome)+'</b><span>'+fmt(r.sequencia)+' seguidos</span></div><div class="fraios">'+range(6).map(i=>'<i class="'+(i<r.sequencia?'ativo':'')+'">ϟ</i>').join('')+'</div>').join('')+'<small>Por rodada, até +'+5*v.valorEstrela+' pontos em bônus.</small></section>'
 if(g===13)return '<section class="fduelo">'+(v.equipes||[]).map(t=>'<div><strong>'+(t.nome==='Sol'?'☀':'☾')+' '+e(t.nome)+'</strong><b>'+t.vitorias+'</b><small>vitórias · '+t.membros+' no time</small>'+(cor?'<small>'+fmt(t.taxa)+'% de acerto</small>':'')+'</div>').join('')+'</section>'+(u?'<h3>Você joga no time '+e(u.equipe)+'</h3>':'')
 if(g===14)return premiosMilhao(v)
 if(g===15)return '<section class="fcoisa ftrilha"><h3>Trilha da expedição</h3>'+lista.map(r=>'<div class="fbar"><b>'+e(r.nome)+'</b><span>'+fmt(r.casas)+' casas</span></div><div class="fcaminho"><i style="left:'+Math.min(99,100*r.casas/(2*v.total))+'%"></i></div>').join('')+'<small>Distância máxima de '+v.total*2+' casas</small></section>'
 return ''
}
function jogo(v,prof,local=false){
 if(v.jogo===14)return telaMilhao(v,prof,local)
 if(v.jogo===11&&prof&&v.fase==="pergunta")return projetar(v)
 const co=v.fase==='correcao',u=v.eu,i=v.indice,g=v.jogo,b=g===11,papel=!!v.papel
 const rotulo=b?'Questão '+az[i]+' · '+pad(i*4+1)+' a '+pad(i*4+4):(co?'Correção':'Questão')+' '+(i+1)+' de '+v.total
 const fim=i+1===v.total
 return banner(v,rotulo,co||papel)+(prof&&!co&&!local?'<div class="fparticipa"><b id="contador"></b><div><i id="barraVotos"></i></div>'+bot('fechar',b?(fim?'Abrir sorteio':'Próxima questão'):'Mostrar correção','','id="fechar"')+'</div>':'')+
 (u?'<div class="fme"><strong>'+e(u.nome)+(u.equipe?' · '+e(u.equipe):'')+'</strong><span>'+(co?(v.gabarito===u.resposta?'Acertou!':'Resposta incorreta ou ausente'):!u.resposta?(b&&v.tempoEsgotado?'Tempo encerrado. Aguarde o professor.':''):b?'Número '+pad(i*4+az.indexOf(u.resposta)+1)+' na cartela':'Resposta registrada')+'</span></div>':'')+
 (g===15&&u&&!co&&!u.resposta?'<div class="frotas" role="group" aria-label="Escolha da trilha">'+bot('rota','Segura · +1','clara','data-rota="segura" aria-pressed="true"')+bot('rota','Ousada · +2 ou −1','clara','data-rota="ousada" aria-pressed="false"')+'</div>':'')+
 '<div class="fcols"><div>'+(b&&v.misturarOpcoes&&prof?'<p class="fmemo">Cada aluno deve usar o número do próprio aparelho. A ordem das alternativas varia.</p>':'')+
 questao(v.questao,i,b,u?.resposta,co?v.gabarito:null,v.explicacao,prof||(b&&v.tempoEsgotado),u?.eliminadas,co?v.contagens:null)+
 (u?.resposta&&!co?'<p class="fmemo">'+(local?'Resposta registrada.':'Resposta registrada. Aguarde o professor.')+'</p>':'')+
 (co&&prof?bot('proxima',fim?'Ver resultado':'Próxima questão','flarga'):'')+(papel?bot('papelNext',fim?'Iniciar sorteio':'Próxima questão','flarga'):'')+'</div><aside>'+
 etapa(v,prof,co)+(co?placar(v):'')+(b&&!co&&prof&&!papel?'<p class="fmemo">Avance quando a turma estiver pronta. O sorteio inclui as nove respostas corretas.</p>':'')+'</aside></div>'
}
function projetar(v){
 const i=v.indice,letra=az[i],p=v.papel,fim=i===8
 const proxima=bot(p?'papelNext':'fechar',fim?'Iniciar sorteio':'Próxima questão','b7next',p?'id="avancarPapel"':'id="fechar"')
 const clic=p?bot('pausa7','Pausar','b7pausa','id="pausa7"'):v.tempoEsgotado?bot('maisTempo','Mais '+v.segundos+' s','b7pausa','id="maisTempo"'):''
 const relogio='<div class="b7timer"><span id="tempoUI" class="ftempo"><b id="tempoRestante">'+v.segundos+' s</b></span>'+clic+'</div>'
 const progresso=range(9).map(k=>'<i class="'+(k<i?'passou':i===k?'aqui':'')+'">'+az[k]+'</i>').join('')
 const instrucao=p?'Equipes, anotem o número na casa '+letra+'.':v.tempoEsgotado?'Tempo encerrado. Aguarde o professor.':'Responda no seu aparelho.'
 return '<div class="b7prof">'+
 '<div class="b7comando"><div class="b7letra" aria-label="Questão '+letra+'">'+letra+'</div>'+
 '<div class="b7titulo"><small>'+(p?'Bingo dos Descritores':'Sala '+e(v.codigo))+' &nbsp; · &nbsp; '+(i+1)+' de 9</small><h2>Questão '+letra+'<em>'+pad(i*4+1)+' a '+pad(i*4+4)+'</em></h2></div>'+
 '<div class="b7centro"><div class="b7passos">'+progresso+'</div>'+(p?'':'<div class="b7respond"><b id="contador"></b><span><i id="barraVotos"></i></span></div>')+'</div>'+relogio+proxima+'</div>'+
 '<div class="flinha"><i id="progresso"></i></div>'+
 questao(v.questao,i,true,null,null,null,true)+
 '<div class="b7aviso"><b>'+instrucao+'</b><span id="b7espera">'+(p?'O professor controla a passagem das questões.':'A correção começa depois da questão I.')+'</span></div></div>'
}
function respostaDaBola(v){
 const q=v.correcaoBola
 if(!q)return '<section class="b7explica b7antes"><b>Vamos corrigir?</b><p>Cada bola revela uma resposta correta. Marque na cartela somente se o número coincidir com o que você escolheu.</p></section>'
 return '<section class="b7explica" aria-live="polite"><small>Correção da questão '+e(q.letra)+'</small><div class="b7resposta"><strong>'+pad(q.numero)+'</strong><b>'+e(q.alternativa)+'</b></div>'+(q.imagem?foto(q.imagem,'Alternativa correta'):'')+(q.explicacao?'<p>'+e(q.explicacao)+'</p>':'')+'</section>'
}
function bolas(v,prof){
 const xs=v.sorteados||[],ultima=v.ultimaBola
 const grade=range(9).map(i=>{
   const n=xs.find(k=>Math.floor((k-1)/4)===i)
   return '<span class="'+(n&&n===ultima?'ultimo':n?'saiu':'')+'"><small>'+az[i]+'</small><b>'+(n?pad(n):'–')+'</b></span>'
 }).join('')
 const btn=prof&&v.fase==='sorteio'&&xs.length<9?bot('sortear',xs.length?'Sortear próxima bola':'Sortear primeira bola','fouro','data-n="'+xs.length+'"'):''
 return '<div class="fbolas b7bolas"><section class="fglobo"><small>'+(ultima?'Questão '+az[Math.floor((ultima-1)/4)]:'Sorteio do gabarito')+'</small><div class="fball" aria-live="polite"><b>'+(ultima?pad(ultima):'★')+'</b></div><strong>'+xs.length+' de 9 bolas</strong>'+btn+'</section>'+
 '<section class="fpainel b7gabarito"><h3>Gabarito da turma</h3><div class="sorte6">'+grade+'</div><p>'+(xs.length?'Ordem do sorteio &nbsp; '+xs.map(pad).join(' · '):'As nove casas serão reveladas no sorteio.')+'</p></section>'+respostaDaBola(v)+'</div>'
}
function instrucoesPapel(v){
 const pronto=v.sorteados.length===9
 const texto=pronto?'Compare com a cartela de cada equipe. Todas as respostas corretas já foram sorteadas.':'Se o número sorteado estiver na cartela, circule-o. A conferência fica disponível após a nona bola.'
 return '<div class="fpainel b7papel"><h3>Cartelas das equipes</h3><p>'+texto+'</p>'+(pronto?bot('conferir','Conferir cartela','flarga')+bot('fimPapel','Ver gabarito completo','clara flarga'):'')+'</div>'
}

function cartoes(v){
 return v.cartelas?.length?'<details class="fpainel ftodas" '+(v.fase==='sorteio'&&v.local?'open':'')+'><summary>Conferir as cartelas da turma</summary><div>'+v.cartelas.map(j=>cartela(j.cartela,v,-1,j.nome)).join('')+'</div></details>':''
}
function revisao(v){
 return v.revisao?.length?'<section class="frevisao"><h2>Gabarito comentado</h2>'+v.revisao.map((q,i)=>'<details class="fpainel"><summary>'+az[i]+' &nbsp;·&nbsp; '+(v.eu?'Você marcou '+(q.numero?pad(q.numero):'—')+' &nbsp;·&nbsp; ':'')+'Resposta '+pad(q.numeroCorreto)+'</summary>'+questao(q.questao,i,true,q.resposta,q.gabarito,q.explicacao,true)+'</details>').join('')+'</section>':''
}
function desenhar(v,prof,local=false){
 v.local=local
 const fim=v.fase==='final',b=v.jogo===11
 let s=''
 if(v.fase==='sorteio'){
  s=banner(v,'Correção do bingo',true)+'<div class="fcols fdraw">'+bolas(v,prof)+'<aside>'+(v.eu?cartela(v.eu.cartela,v):'')+(v.papel?instrucoesPapel(v):placar(v))+'</aside></div>'+cartoes(v)
 }else if(fim){
  const win=v.vencedores||[]
  s='<div class="fvitoria"><span>'+e(v.nomeJogo||nomes[v.jogo-11])+(b&&v.ultimaBola?' · Última bola '+pad(v.ultimaBola):'')+'</span><h2>'+(win.length?((b?'Bingo! ':'')+e(win.join(' • '))):(b?(v.papel?'Gabarito completo':'Ninguém completou as nove casas'):'Fim de jogo'))+'</h2><p>'+(win.length?(win.length>1?'Vitória compartilhada':'Parabéns pela vitória!'):'Confira o resultado da turma.')+'</p></div>'+
  '<div id="ffinal"></div><div class="fcols"><div>'+(b?bolas(v,false):etapa(v,prof,true))+(v.eu&&b?cartela(v.eu.cartela,v):'')+'</div><aside>'+(!v.papel?placar(v,true):'')+'</aside></div>'+cartoes(v)+revisao(v)
 }else s=jogo(v,prof,local)
 return '<section class="festival jogo'+v.jogo+'">'+s+'</section>'
}
return {nomes,linha,regras,pad,az,pack,anoOK,elegivel,capas,pacotes,blocoPacote,opBingo,textoSorteio,bot,cartela,desenhar}
})();
