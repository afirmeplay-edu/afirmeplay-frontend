// Cinco novas modalidades. Uma sala local espelha as mesmas regras da rede.
const FN=Festa,fb=FN.bot
let novo=null,turnTimer=null,etapaSolo='',rotaLocal='segura'
function itensSala(){return selected.size?bank.filter(q=>selected.has(q.id)):page==='bank'?filtered():bank}
function capaV5(){
 const heroi='<section class="fcab">'+FN.capas(11)+'<div class="ftitulo"><small>9 QUESTÕES &nbsp; · &nbsp; 36 NÚMEROS</small><h1>Bingo dos<br><span>Descritores</span></h1><div>'+btn('setup','Jogar agora','play','sun',11)+(embutido&&!aluno&&single===null?btn('av-abrir','Preparar sala','plus','vid'):'')+(aluno?'':ib('savegame','Baixar Bingo','download',11,'glass'))+'</div></div></section>'
 return heroi
}
function fnovos(){return '<div class="row between sectionhead newhead"><h2>'+ic('star',26)+'Novos desafios</h2>'+(aluno?'':btn('help','Como jogar','help','link'))+'</div><div class="shelf shelf-new">'+[12,13,14,15].map(card).join('')+'</div>'}
function prepararNova(g,salvar=false){
 const escolha=page==='bank'||!!selected.size
 const disponiveis=(escolha?itensSala():bank).filter(q=>g!==11||FN.elegivel(q))
 if(!disponiveis.length){toast('Selecione questões compatíveis no banco. Para o bingo, use quatro alternativas.');return}
 close();clearInterval(turnTimer);novo=null;page='preparar5'
 const packs=FN.pacotes(disponiveis),b=g===11,def=single===g?seed.config||{}:{}
 const campo=(t,id,opcoes)=>'<label class="f5campo">'+t+'<select id="'+id+'">'+opcoes+'</select></label>'
 const opts=(lista,first)=> (first?'<option value="">'+first+'</option>':'')+lista.map(r=>'<option value="'+e(r)+'">'+e(r)+'</option>').join('')
 const niveis=nivelLista(disponiveis)
 const ys=years(disponiveis)
 if(packs.length&&!ys.includes(4))ys.push(4)
 const modo=campo('Como jogar','ftipo',(b?'<option value="papel">Projetar para as equipes · Data show</option>':'')+'<option value="tela">Neste aparelho</option>')
 const acao='<div class="f5acoes">'+fb('jogar',salvar?'Baixar HTML':'Iniciar partida','','id="fstart"')+(salvar?'':fb('salvar','Baixar partida','clara'))+'</div>'
 screen('<section class="festival fsetup"><aside>'+FN.capas(g)+'<section><h1>'+FN.nomes[g-11]+'</h1><p>'+FN.regras[g-11]+'</p>'+(b?FN.cartela(null,{fase:'pergunta'},0,'BINGO'):'')+
 (embutido&&!aluno&&single===null?fb('aovivo','Preparar sala ao vivo','fouro flarga'):'')+'</section></aside>'+
 '<form id="fconfig" class="fpainel"><div class="f5flex"><h2>Preparar partida</h2>'+btn('home','Voltar','back','link')+'</div>'+
 (escolha?'<small>Usando '+disponiveis.length+' questões do banco selecionado.</small>':'')+
 '<div '+(packs.length?'':'hidden')+'>'+FN.blocoPacote(packs)+'</div>'+
 '<div id="ffiltros" class="fpair">'+campo('Ano','fy',ys.sort().map(n=>'<option value="'+n+'">'+n+'º ano</option>').join('').replace(/^/,'<option value="">Todos os anos</option>'))+
 campo('Componente','fd',opts([ ...new Set(disponiveis.map(q=>q.disciplina))],'Todos'))+
 campo('Nível','fn',opts(niveis,'Todos os níveis'))+campo('Descritor ou referência SAEB','fc','')+campo('Habilidade BNCC','fh','')+'</div>'+
 '<div class="fpair">'+campo(g===14?'Questões por pessoa':'Questões','fq','')+'<label class="f5campo" id="fdura">Segundos por pessoa<input id="fsec" type="number" min="5" max="300" value="'+(def.tempo|| (b?60:g===12?20:40))+'"></label></div><small id="fcont"></small>'+
 (b?FN.opBingo():'')+(g===12?campo('Pontos por estrela','fvalor',opts([5,10,15,20])):'')+
 '<div class="fpair">'+modo+campo('Participantes','fj',opts(range(g===14?100:8).map(i=>i+1).slice(g===13?1:0)))+'</div><div class="fpair" id="fnomes"></div>'+
 '<div id="fmsg" role="status"></div>'+acao+'</form></section>','fsetupbox')
 if($('fvalor'))$('fvalor').value='10'
 if(b&&packs.length)$('fpack').value=packs[0].d
 if(b){
   $('fconfig').classList.add('bsetup7')
   const bloco=$('ftipo').parentElement.parentElement
   $('fconfig').children[0].after(bloco)
   $('ftipo').value=def.projetar===false?'tela':'papel'
 }
 if(!escolha&&single===null&&ys.includes(5))$('fy').value='5'
 if(g===13)$('fj').value='2'
 if(g===14){
  $('fnomes').classList.add('m6nomes')
  if(def.pessoas)$('fj').value=String(def.pessoas)
  $('fcont').setAttribute('aria-live','polite')
 }
 let desejadas=def.porPessoa||9
 function distribuirMilhao(){
  const pessoas=+$('fj').value,max=Math.min(40,Math.floor(itens.length/pessoas)),n=Math.min(desejadas,max)
  $('fq').innerHTML=opts(range(max).map(i=>i+1))
  $('fq').disabled=!max
  $('fq').value=String(n)
  $('fcont').textContent=max?(n<desejadas?'Ajuste para evitar repetições. ':'')+pessoas+' × '+n+' = '+pessoas*n+' questões. Há '+itens.length+' distintas. Limite de '+max+' por pessoa.':
   'São necessárias '+pessoas+' questões diferentes. Há '+itens.length+'. Amplie os filtros ou diminua o grupo.'
  document.querySelectorAll('.f5acoes button').forEach(bt=>bt.disabled=!max)
 }
 if(b){
   $('fj').outerHTML='<input id="fj" type="number" min="1" required value="1" inputmode="numeric">'
   $('fnomes').classList.add('m6nomes')
   if($('acervo6'))Trilhas.conectar(()=>atualizar('fpack'),!escolha,false,single!==null?null:lista=>{
    const merged=new Map(bank.map(q=>[q.id,q]))
    for(const q of lista)if(!merged.has(q.id))merged.set(q.id,q)
    if(merged.size>10000)return toast('Exporte o banco e reduza a seleção antes de incluir novos itens.')
    bank=[...merged.values()];selected=new Set(lista.map(q=>q.id));bf=filtrosIniciais()
    returnSetup=null;bankScreen();toast(lista.length+' questões selecionadas. Clique em Escolher jogo.')
   })
 }
 let itens=[],fixa=false
 function atualizar(qual){
  const pacote=Trilhas.atual()||packs.find(p=>p.d===$('fpack').value)
  $('ffiltros').hidden=!!pacote
  const x=disponiveis.filter(q=>FN.anoOK(q,$('fy').value)&&(!$('fd').value||$('fd').value===q.disciplina)&&porNivel(q,$('fn').value))
  if(qual!=='fh'){
   const atual=$('fc').value,ds=new Map(x.filter(q=>q.descritor).map(q=>[chaveDesc(q),q]))
   $('fc').innerHTML='<option value="">Todas as referências</option>'+[...ds].map(([d,q])=>'<option value="'+e(d)+'">'+e([q.descritor,q.foco||q.disciplina,q.referencia].join(' · '))+'</option>').join('')
   if(ds.has(atual))$('fc').value=atual
  }
  const z=x.filter(q=>!$('fc').value||chaveDesc(q)===$('fc').value)
  const hs=[...new Set(z.map(q=>q.habilidade))].sort(),h=$('fh').value
  $('fh').innerHTML=opts(hs,'Todas as habilidades');if(hs.includes(h))$('fh').value=h
  itens=pacote?pacote.itens:z.filter(q=>!$('fh').value||q.habilidade===$('fh').value)
  fixa=!!pacote||single!==null
  if(g===14){
   itens=SalaNova.unicasMilhao(itens)
   return distribuirMilhao()
  }
  const m=Math.min(40,itens.length),ant=+$('fq').value
  $('fq').innerHTML=opts(b||pacote?[9]:range(m).map(i=>i+1));$('fq').disabled=!!pacote||b
  $('fq').value=String(b||pacote?9:Math.min(m,ant||9))
  const ok=itens.length>=(b?9:1)
  $('fcont').textContent=pacote?'9 questões em ordem de A a I.':itens.length+' questões disponíveis.'+(b?' O bingo exige nove questões de quatro alternativas.':'')
  document.querySelectorAll('.f5acoes button').forEach(bt=>bt.disabled=!ok)
 }
 function listaNomes(){
  const p=$('ftipo').value==='papel'
  if(b){
   $('fj').disabled=p
   $('fdura').firstChild.nodeValue=p?'Segundos por questão':'Segundos por pessoa'
   $('fconfig').classList.toggle('projetar7',p)
   if(!salvar)$('fstart').textContent=p?'Iniciar projeção':'Iniciar partida'
   if(!p&&!$('fj').checkValidity())return
  }
  $('fj').parentElement.hidden=$('fnomes').hidden=p
  if(b){$('fsorteio').dataset.papel=p?'1':'0';FN.textoSorteio()}
  $('fnomes').innerHTML=range(p?0:+$('fj').value).map(i=>'<label class="f5campo">Apelido '+(i+1)+(g===13?' · '+(i%2?'Lua':'Sol'):'')+'<input id="fj'+i+'" maxlength="30" value="'+e($('fj'+i)?.value||'Jogador '+(i+1))+'"></label>').join('')
 }
 listaNomes();atualizar()
 $('fconfig').onchange=ev=>{
  const k=ev.target.id
  if(['fy','fd','fn','fh','fc','fpack'].includes(k))atualizar(k)
  if(k==='fj'||k==='ftipo')listaNomes()
  if(g===14&&(k==='fj'||k==='fq')){
   if(k==='fq')desejadas=+$('fq').value
   distribuirMilhao()
  }
  if(k==='fsorteio'||k==='fmistura')FN.textoSorteio()
 }
 $('fconfig').onsubmit=ev=>ev.preventDefault()
 $('fconfig').onclick=ev=>{
  const a=ev.target.closest('button[data-f5]')?.dataset.f5
  if(a!=='jogar'&&a!=='salvar')return
  const t=+$('fsec').value,p=$('ftipo').value==='papel'
  if(!$('fsec').reportValidity()||(!p&&!$('fj').reportValidity()))return
  const porPessoa=+$('fq').value,pessoas=+$('fj').value
  const n=g===14?porPessoa*pessoas:porPessoa,qs=fixa?itens.slice(0,n):semRepetirTextos(shuffle(itens),n)
  const sorteio=b?$('fsorteio').value:'todos',misturarOpcoes=b&&!p&&$('fmistura').checked
  if(salvar||a==='salvar')return saveHTML(qs,g,{tempo:t,sorteio,...(b?{projetar:p}:{}),...(g===14?{pessoas,porPessoa}:{})})
  try{
   const s={g,p,qs,turno:0,ordem:[],vencedores:[],trava:0,clock:0,inicio:0,ativo:false}
   s.sala=new SalaNova({papel:p,jogo:g,porPessoa:g===14?porPessoa:undefined,titulo:FN.nomes[g-11],segundos:t,codigo:'local',questoes:qs,valorEstrela:g===12?+$('fvalor').value:10,sorteio,misturarOpcoes,agora:()=>s.ativo?s.clock+Math.max(0,performance.now()-s.inicio):s.clock})
   for(let i=0;i<(p?1:+$('fj').value);i++)s.ordem.push(s.sala.entrar(p?'Projeção':$('fj'+i).value))
   s.sala.avancar();novo=s;page='partida5';rodarSolo()
  }catch(err){$('fmsg').textContent=err.message;toast(err.message)}
 }
 document.querySelector('[data-f5="aovivo"]')?.addEventListener('click',()=>sairPara('sala'))
}
function visorSolo(html){
 const controles='<div class="f5flex fnoprint fsoloh"><b>AfirmePlay &nbsp; / &nbsp; '+(novo.p?'Projeção':'Neste aparelho')+'</b><div class="row">'+ib('sound',sound?'Desativar som':'Ativar som',sound?'audio':'silent')+ib('full','Tela cheia','full')+fb('sair','Sair','clara')+'</div></div>'
 root.innerHTML='<main class="shell fsolo">'+controles+html+'</main>';window.scrollTo(0,0)
}
function rodarSolo(){
 const s=novo,l=s.sala,pergunta=l.fase==='pergunta'
 clearInterval(turnTimer);s.ativo=false;rotaLocal='segura'
 if(s.g===14)s.turno=Math.floor(l.indice/l.porPessoa)
 const vez=s.ordem[s.turno],so=s.ordem.length===1&&!s.p
 const v=l.estado(!s.p&&(pergunta||so)?vez:null)
 if(s.p){
  v.papel=true;v.cartelas=[]
  if(v.fase==='final'&&!s.encerrado)v.fase='sorteio'
  if(s.encerrado){
   v.fase='final';v.vencedores=s.vencedores
   v.revisao=s.qs.map((q,i)=>({questao:q,numeroCorreto:i*4+1+FN.az.indexOf(q.gabarito),gabarito:q.gabarito,explicacao:q.explicacao}))
  }
 }
 etapaSolo=v.fase
 if(pergunta&&!s.p&&s.ordem.length>1&&!s.liberou){
  if(s.g===14){
   visorSolo('<div class="festival fpainel fvez">'+FN.capas(14)+'<small>PARTICIPANTE '+v.turno.ordem+' DE '+v.quantidade+'</small><h2>Vez de '+e(v.turno.nome)+'</h2><p>Entregue o aparelho a '+e(v.turno.nome)+'. São '+v.turno.porPessoa+' questões neste turno, com uma ajuda disponível.</p>'+fb('recebi','Começar meu turno','fouro')+'</div>')
   return
  }
  visorSolo('<div class="festival fpainel fvez">'+FN.capas(s.g)+'<small>QUESTÃO '+(s.g===11?FN.az[l.indice]:l.indice+1)+' DE '+s.qs.length+'</small><h2>Vez de '+e(v.eu.nome)+'</h2><p>Entregue o aparelho a quem vai responder.</p>'+fb('recebi','Mostrar questão')+'</div>');return
 }
 visorSolo(FN.desenhar(v,s.p||!pergunta,true))
 if(pergunta&&s.p){
  s.resta=l.segundos*1000
  s.pausado=false
  s.marco=performance.now()
  s.tick=()=>{
    if(novo!==s||!$('tempoRestante'))return
    const tempo=Math.max(0,s.resta-(s.pausado?0:performance.now()-s.marco))
    $('tempoRestante').textContent=tempo?Math.ceil(tempo/1000)+' s':'Tempo esgotado'
    $('tempoUI').classList.toggle('alerta',tempo<6000)
    $('progresso').style.width=100*tempo/(l.segundos*1000)+'%'
    $('pausa7').textContent=!tempo?'Mais '+l.segundos+' s':s.pausado?'Retomar':'Pausar'
    $('b7espera').textContent=!tempo?'Quando estiverem prontos, avance.':s.pausado?'Relógio pausado.':'O professor controla a passagem das questões.'
    if(!tempo){s.resta=0;clearInterval(turnTimer)}
  }
  s.tick();turnTimer=setInterval(s.tick,120)
 }
 if(pergunta&&!s.p){
  s.clock=l.inicio;s.inicio=performance.now();s.ativo=true
  function tick(){
   if(novo!==s||!s.ativo||!$('tempoRestante'))return
   const r=Math.max(0,l.segundos-(performance.now()-s.inicio)/1000)
   $('tempoRestante').textContent=Math.ceil(r)+' s';$('tempoUI').classList.toggle('alerta',r<6)
   $('progresso').style.width=100*r/l.segundos+'%'
   if(!r)encerrarVez(true)
  }
  tick();turnTimer=setInterval(tick,100)
 }
 if(v.fase==='final'){
  sfx('cheer')
  $('ffinal').innerHTML=(!s.p?fb('csv','Baixar relatório CSV'):'')+fb('imprimir','Imprimir','clara')+fb('repetir','Nova partida','clara')+fb('menu','Voltar aos jogos','clara')
 }
 if(v.fase==='sorteio'&&s.p&&s.vencedores.length){
   const btnS=document.querySelector('[data-f5="sortear"]')
   if(btnS){btnS.disabled=true;btnS.textContent='Bingo confirmado'}
   document.querySelector('.fdraw aside').insertAdjacentHTML('afterbegin','<div class="fresp"><b>Bingo!</b> '+s.vencedores.map(e).join(' • ')+'</div>')
 }
}
function encerrarVez(faltou=false){
 const s=novo,l=s.sala
 clearInterval(turnTimer);s.ativo=false;s.liberou=false;s.clock=l.inicio
 if(dlg.open)close()
 if(s.g===14){
  l.fechar()
  s.liberou=(l.indice+1)%l.porPessoa!==0
  sfx(l.estado().turno.ganho>0?'coin':'step')
  return rodarSolo()
 }
 if(s.g===11||s.ordem.length>1){
  const v=l.estado(s.ordem[s.turno])
  etapaSolo='pausa'
  visorSolo('<section class="festival fpainel fvez"><small>'+e(v.eu.nome)+'</small><h2>'+(faltou?'Tempo encerrado':s.g===11?'Número '+FN.pad(v.eu.cartela[v.indice])+' na casa '+FN.az[v.indice]:'Resposta registrada')+'</h2>'+
  (s.g===11?FN.cartela(v.eu.cartela,v):'')+fb('seguinte',s.turno+1<s.ordem.length?'Passar o aparelho':s.g===11?(l.indice===8?'Ir ao sorteio':'Próxima questão'):'Mostrar correção','flarga')+'</section>')
 }else{l.fechar();rodarSolo()}
}
function validarPapel(){
 const jog=novo.sala.estado()
 const entradas=range(9).map(i=>'<label class="f5campo">'+FN.az[i]+' · '+FN.pad(i*4+1)+'–'+FN.pad(i*4+4)+'<input type="number" inputmode="numeric" min="'+(i*4+1)+'" max="'+(i*4+4)+'" required id="cn'+i+'"></label>').join('')
 pop('Conferir cartela','<form id="conferirP"><label class="f5campo">Apelido<input id="papelnome" required maxlength="30"></label><div class="fpfil">'+entradas+'</div><p id="cpmsg"></p><button class="fbtn">Validar os nove números</button></form>')
 $('conferirP').onsubmit=ev=>{
  ev.preventDefault()
  const nome=$('papelnome').value.trim(),err=range(9).filter(i=>!jog.sorteados.includes(+$('cn'+i).value))
  if(!nome||novo.vencedores.includes(nome))return $('cpmsg').textContent='Use um apelido diferente.'
  if(err.length)return $('cpmsg').textContent='Confira as casas '+err.map(i=>FN.az[i]).join(', ')+'. Esses números ainda não saíram.'
  novo.vencedores.push(nome);close();rodarSolo();sfx('chime')
 }
}
document.addEventListener('click',ev=>{
 const btn5=ev.target.closest('button[data-f5]')
 if(!btn5||btn5.disabled||page!=='partida5'||!novo)return
 const a=btn5.dataset.f5,s=novo,l=s.sala,token=s.ordem[s.turno]
 try{
  if(a==='foto')return pop('Ampliar','<img style="display:block;width:100%;max-height:76vh;object-fit:contain" src="'+e(btn5.querySelector('img').src)+'">','preview')
  if(a==='sair'&&etapaSolo!=='final'&&!confirm('Sair desta partida? O resultado em andamento será perdido.'))return
  if(a==='sair'||a==='menu'||a==='repetir'){clearInterval(turnTimer);novo=null;home();if(a==='repetir')prepararNova(s.g);return}
  if(a==='csv')return download(l.csv(),'AfirmePlay_'+games[s.g][5]+'.csv','text/csv;charset=utf-8')
  if(a==='imprimir')return window.print()
  if(a==='recebi'){s.liberou=true;return rodarSolo()}
  if(a==='seguinte'){
   s.turno++
   if(s.turno===s.ordem.length){s.turno=0;l.fechar()}
   return rodarSolo()
  }
  if(a==='rota'){
   rotaLocal=btn5.dataset.rota
   for(const bt of document.querySelectorAll('[data-rota]'))bt.setAttribute('aria-pressed',String(bt===btn5))
   return
  }
  if(a==='ajuda'&&s.ativo){
   l.ajuda(token,l.indice)
   const v=l.estado(token)
   for(const x of document.querySelectorAll('[data-f5="ajuda"]'))x.remove()
   for(const x of document.querySelectorAll('[data-letra]'))if(v.eu.eliminadas.includes(x.dataset.letra)){
    x.parentNode.classList.add('feliminada');x.disabled=true;x.querySelector('span').textContent='Eliminada';x.parentNode.querySelector('.ffoto')?.remove()
   }
   sfx('select');return
  }
  if(a==='voto'&&s.ativo){
   l.responder(token,l.indice,btn5.dataset.letra,rotaLocal);sfx('select');return encerrarVez()
  }
  if(a==='proxima'){l.avancar();return rodarSolo()}
  if(a==='pausa7'&&s.p&&l.fase==='pergunta'){
   if(!s.resta){
    s.resta=l.segundos*1000;s.marco=performance.now();s.pausado=false
    clearInterval(turnTimer);turnTimer=setInterval(s.tick,120)
   }else if(s.pausado){s.marco=performance.now();s.pausado=false}
   else {s.resta=Math.max(0,s.resta-(performance.now()-s.marco));s.pausado=true}
   return s.tick()
  }
  if(a==='papelNext'&&s.p&&l.fase==='pergunta'){l.fechar();return rodarSolo()}
  if(a==='sortear'&&performance.now()>s.trava){
   s.trava=performance.now()+430;l.sortear(+btn5.dataset.n);sfx('spin');sfx('coin',.6,1,.26);return rodarSolo()
  }
  if(a==='conferir'&&s.p&&l.sorteados.length===9)return validarPapel()
  if(a==='fimPapel'&&s.p&&l.sorteados.length===9){
   s.encerrado=true;rodarSolo()
  }
 }catch(err){toast(err.message)}
})

document.addEventListener('keydown',ev=>{
 if(!novo?.p||page!=='partida5'||etapaSolo!=='pergunta'||dlg.open||ev.altKey||ev.ctrlKey||ev.repeat)return
 if(ev.key==='ArrowRight'||ev.key==='PageDown'){ev.preventDefault();$('avancarPapel')?.click()}
})
