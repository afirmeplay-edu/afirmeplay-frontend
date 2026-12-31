// Monta as duas páginas dos jogos, cada uma em um único arquivo:
//   jogos.txt  catálogo dos 16 jogos (equipes e individual)
//   sala.txt   sala online (professor e aluno)
// O Vite chama gerarJogos() ao iniciar e no build. As páginas saem em src/assets/jogos,
// fora do Git, e são abertas em um iframe isolado por src/components/games/QuadroJogo.tsx.
// A extensão é .txt para o servidor de desenvolvimento do Vite não alterar o HTML.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'

const raiz=new URL('./',import.meta.url)
const SAIDA=new URL('../src/assets/jogos/',import.meta.url)
const ler=f=>readFileSync(new URL('fontes/'+f,raiz),'utf8').replaceAll('\r\n','\n')
const lerWeb=f=>readFileSync(new URL('web/'+f,raiz),'utf8').replaceAll('\r\n','\n')
const base64=f=>readFileSync(new URL(f,raiz)).toString('base64')
const festaCss=()=>lerWeb('festival.css').replaceAll('/novidades.webp','data:image/webp;base64,'+base64('web/novidades.webp'))
const montar=fs=>fs.map(ler).join('\n')
function trocar(texto,trecho,novo){
 const partes=texto.split(trecho)
 if(partes.length!==2)throw Error('Esperava encontrar uma vez: '+trecho)
 return partes[0]+novo+partes[1]
}
const preencher=(modelo,partes)=>Object.entries(partes).reduce((t,[k,v])=>trocar(t,'@@'+k+'@@',v),modelo)
const ate=(s,b)=>{if(!s.includes(b))throw Error('Confira '+b);return s.slice(0,s.indexOf(b))}
const desde=(s,b)=>{if(!s.includes(b))throw Error('Confira '+b);return s.slice(s.indexOf(b))}
const sons=()=>JSON.stringify(Object.fromEntries(['engine','rocket','shot','splash','explosion','cheer'].map(k=>[k,base64('fontes/sons/'+k+'.wav')])))

function catalogo(){
 const js=preencher(lerWeb('trilhas.js')+'\n'+lerWeb('modalidades.js')+'\n'+lerWeb('festival.js')+'\n'+montar(['compacto.js','word.js','ponte.js','interface.js','aovivo.js','aluno.js','audio.js','banco.js','cenas.js','par.js','dupla.js','setup.js','partida.js','safari.js','desafios.js','resultados.js','novas.js','alunoNovas.js','acoes.js']),
  {marca:base64('fontes/arte/logo.png'),sons:sons()})
 // O campo @@data@@ continua na página: quem abre o iframe preenche.
 return preencher(ler('layout.html'),{
  reg:base64('fontes/arte/Nunito_400Regular.ttf'),bold:base64('fontes/arte/Nunito_700Bold.ttf'),
  css:montar(['layout.css','partida.css','mobile.css','aovivo.css','modernizar.css','cenas.css','par.css','dupla.css'])+festaCss()+lerWeb('milhao.css')+lerWeb('trilhas.css'),
  penCss:ler('penalti.css'),escuro:ler('escuro.css'),tema:ler('tema.js'),pen:ler('penalti.js'),
  art:base64('fontes/arte/capas.webp'),novos:base64('fontes/arte/novos.webp'),js,ofl:ler('arte/OFL.txt')
 })
}

// Área de jogo da sala. O servidor continua sendo o único responsável pelo estado e pelos pontos.
function arena(){
 const folha=fs=>montar(fs.map(x=>x+'.css')).replaceAll(':root',':host')
 const css=folha(['layout','partida','mobile','modernizar','cenas','par','dupla','penalti'])
 const base=ate(desde(ler('interface.js'),'const e='),'const logo=')
 const imagens=montar(['penalti.js','cenas.js','safari.js'])
  .replace('anda=last?.team===i&&last.pts>0','anda=m.logs[i].passos>0').replace('anda?last.pts:0','anda?m.logs[i].passos:0')
 const roleta=ate(ler('par.js'),'function parAction').replaceAll('PONTOS','ESTRELAS').replaceAll('PONTO','ESTRELA')
 const desafio=ate(desde(ler('desafios.js'),'function sack'),'function resolve')
  .replace('O acerto já vale 1 ponto.','A jogada já vale 1 estrela.')
  .replace("btn('continue',nextLabel(),'next','theme')","''")
 const mapas=desde(ler('dupla.js'),'function dpArteMar')
  .replace(/const partes=mar[\s\S]+?const pista=/,"const ponta=(d.fim?'Novo mapa a seguir':d.contagem+(mar?' de 3 navios afundados':' de 5 minas reveladas'));const pista=")
  .replace(/const n=partes.filter.*?;/,'const n=(col?d.colunas:d.linhas)[i];')
  .replace(/const barco=d.frota.find.*?;/,"const barco=d.visiveis[i]!=='agua',afundou=d.visiveis[i]==='afundou';")
  .replace(/const perigo=d.minas.includes.*?;/,'const perigo=d.visiveis[i]===-1,n=d.visiveis[i];')
 if(/d\.minas|d\.frota|dpTerminou/.test(mapas))throw Error('As pistas dos mapas precisam ser públicas.')
 return ["'use strict';window.Arena=(()=>{",base,imagens,roleta,"const dpCoord=i=>'ABCDE'[Math.floor(i/5)]+(1+i%5);",mapas,desafio,'const css='+JSON.stringify(css)+',escuro='+JSON.stringify(folha(['escuro']))+';',
  readFileSync(new URL('projecao.js',raiz),'utf8'),'})();'].join('\n')
}

function efeitos(){
 const audio=preencher(ate(ler('audio.js'),"document.addEventListener('pointerdown'"),{sons:sons()})
 return "'use strict';window.Efeitos=(()=>{let sound=true,ctx;const read=(k,d)=>d;\n"+audio+`
return {
 iniciar(ativo,nivel){sound=ativo;volume=nivel*100;if(!ativo)calar();else somPronto();if(master)master.gain.value=nivel},
 parar:calar,
 tocar(g,t){
 if(!sound||document.hidden)return
 calar();cenaSom(g,t.estrelas,t)
 if(g===6)sfx('step')
 if(g===7){
  sfx('spin',.57)
  for(let a=15;a<t.graus;a+=30){
   const time=1-Math.cbrt(1-a/t.graus)
   sfx('tick',.25+time*.4,1.26-.44*time,time*2.8)
  }
  sfx('chime',.7,1.15,2.8)
 }
 if(g===8){sfx('shot');sfx('impact',.75,1,.3)}
 if(g>=9){sfx(g===9?'shot':'dig');sfx(t.dpEfeito,1,1,g===9?.24:.17)}
 }
}
})();`
}

function sala(){
 return preencher(lerWeb('index.html'),{
  css:preencher(lerWeb('estilo.css'),{reg:base64('fontes/arte/Nunito_400Regular.ttf'),bold:base64('fontes/arte/Nunito_700Bold.ttf')})+festaCss()+lerWeb('milhao.css'),
  escuro:lerWeb('escuro.css'),tema:ler('tema.js'),
  logo:base64('fontes/arte/logo.png'),raio:base64('web/raio.svg'),
  capas:base64('fontes/arte/capas.webp'),novos:base64('fontes/arte/novos.webp'),torcida:base64('fontes/sons/cheer.wav'),
  arena:arena(),efeitos:efeitos(),app:ler('ponte.js')+lerWeb('festival.js')+lerWeb('app.js'),ofl:ler('arte/OFL.txt')
 })
}

export function gerarJogos(){
 mkdirSync(SAIDA,{recursive:true})
 for(const [nome,pagina] of [['jogos',catalogo()],['sala',sala()]]){
  if(pagina.split('@@data@@').length!==2)throw Error('A página '+nome+' precisa de um campo de dados.')
  writeFileSync(new URL(nome+'.txt',SAIDA),pagina)
 }
}
