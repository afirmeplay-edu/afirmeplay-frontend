icons.raio='<path d="M13 2 4 14h7l-1 8 10-13h-7l1-7Z" fill="currentColor" stroke="currentColor" stroke-linejoin="round" stroke-width="1.6"/>';
function arteSala(){
 return '<svg class="av-arte" viewBox="0 0 126 106" aria-hidden="true">'+
 '<defs><linearGradient id="av-ouro" x1=".25" y1="0" x2=".7" y2=".96"><stop stop-color="#fffcc5"/><stop offset=".33" stop-color="#ffe956"/><stop offset=".72" stop-color="#ffbf00"/><stop offset="1" stop-color="#ffeb53"/></linearGradient><linearGradient id="av-luz" x2=".6" y2="1"><stop stop-color="#e3ffff"/><stop offset=".54" stop-color="#83ecff"/><stop offset="1" stop-color="#1aa9ff"/></linearGradient></defs>'+
 '<ellipse cx="64" cy="99" rx="29" ry="4" fill="#160a7b" opacity=".42"/>'+
 '<g fill="none" stroke="url(#av-luz)" stroke-width="5" stroke-linecap="round"><path d="M25 24Q6 43 18 68M101 79Q122 60 109 35M33 34Q21 47 29 61M94 69Q105 55 98 42"/></g>'+
 '<path d="M43 15L88 12L73 41L97 40L42 100L53 60L31 63Z" fill="#e97704" stroke="#49169e" stroke-width="5" stroke-linejoin="round"/>'+
 '<path d="M43 15L88 12V18L74 41H97V46L42 100L40 95L55 59L31 63L29 56Z" fill="#eb8313" stroke="#ea7b16" stroke-width="2" stroke-linejoin="round"/>'+
 '<path d="M47 12L86 9L66 40L95 37L41 94L56 54L30 56Z" fill="url(#av-ouro)" stroke="#fff090" stroke-width="2.3" stroke-linejoin="round"/>'+
 '<path d="M47 12L86 9L74 20L50 22L34 51Z" fill="#fff" opacity=".65"/><path d="M66 40L95 37L81 45L61 46Z" fill="#fff1a5"/>'+
 '<path d="M56 54L62 52L41 94Z" fill="#fff68b"/><path d="M40 87L30 88L25 98L23 87L13 83L23 81L28 70L30 81Z" fill="#ffdf44"/>'+
 '<path d="M101 5L104 15L115 18L104 21L101 32L98 21L87 18L98 15Z" fill="white"/><path d="M8 20L11 25L17 26L11 28L8 34L6 28L0 26L6 25Z" fill="#65f7e3"/>'+
 '<g fill="#ffed55"><circle cx="120" cy="72" r="3"/><circle cx="34" cy="9" r="2.5"/></g><path d="M79 92L84 83L91 86L86 95" fill="#53f6dc"/></svg>'
}
function faixaSala(){
 if(!embutido||single!==null)return '';
 const [frase,rotulo,icone]=aluno?['Entre na sala do professor com o código ou o QR Code e jogue pelo seu aparelho.','Entrar na sala','play']:['A turma joga junto, cada aluno no próprio aparelho.','Preparar sala','plus'];
 return '<section class="av-faixa" aria-labelledby="av-titulo">'+arteSala()+'<div><h2 id="av-titulo">Desafio ao Vivo</h2><p>'+frase+'</p></div><div class="av-acoes">'+btn('av-abrir',rotulo,icone,'sun')+'</div></section>'
}
// Partida em andamento e relatório não baixado só existem nesta tela.
const semSalvar=()=>!!m||!!novo||!!partidaAluno||!aluno&&history.some(r=>!r.salvo);
let destinoSaida='';
function sairPara(destino){
 if(!semSalvar())return pedir(destino);
 destinoSaida=destino;
 if(page==='play'&&!paused)pause();
 pop('Sair dos jogos?','<p>'+(m?'A partida em andamento será perdida.':'Há relatório que ainda não foi baixado. Ele será perdido ao sair.')+'</p><div class="row actions">'+btn('close','Ficar')+btn('sairja','Sair assim mesmo',null,'danger')+'</div>')
}
// O menu do AfirmePlay fica ao lado do jogo. A página de fora precisa saber se há algo
// a perder, para pedir a confirmação daqui antes de abrir outra tela.
let avisado=false;
function avisarPendencia(){
 const x=semSalvar();if(!embutido||x===avisado)return;
 avisado=x;pedir('pendente',x)
}
if(embutido){
 window.addEventListener('beforeunload',ev=>{if(semSalvar())ev.preventDefault()});
 window.addEventListener('message',ev=>{if(ev.source===window.parent&&ev.data?.abrir)sairPara('abrir')})
}
