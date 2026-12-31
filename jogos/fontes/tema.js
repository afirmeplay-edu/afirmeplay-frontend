// O AfirmePlay informa o tema em uso: as cores (--ap-*) e se está no modo escuro.
// O modo escuro é uma folha à parte, ligada só na tela. A impressão continua clara.
// Fora do AfirmePlay, como no jogo baixado, valem as cores padrão.
(()=>{
 const folha=document.getElementById('escuro');
 function aplicar(tema){
  if(!tema)return;
  folha.media=tema.escuro?'screen':'not all';
  for(const h of document.querySelectorAll('[data-arena]'))h.shadowRoot.querySelector('.escuro').media=folha.media;
  for(const [nome,cor] of Object.entries(tema.cores))document.documentElement.style.setProperty('--ap-'+nome,cor)
 }
 aplicar(JSON.parse(document.getElementById('data').textContent).tema);
 window.addEventListener('message',ev=>{if(ev.source===window.parent)aplicar(ev.data?.tema)})
})();
