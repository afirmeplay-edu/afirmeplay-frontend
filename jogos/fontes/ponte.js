// A página roda isolada dentro do AfirmePlay, sem acesso ao login. Tudo o que depende
// da conta é pedido à página de fora, que chama a API e devolve a resposta.
const embutido=window.parent!==window;
let ultimoPedido=0;const pedidos=new Map();
window.addEventListener('message',ev=>{
 if(ev.source!==window.parent)return;
 const p=pedidos.get(ev.data?.resposta);if(!p)return;
 pedidos.delete(ev.data.resposta);
 if(ev.data.erro)p.falhou(Object.assign(Error(ev.data.erro),{status:ev.data.status}));else p.ok(ev.data.dados)
});
function pedir(tipo,dados){
 return new Promise((ok,falhou)=>{
  const pedido=++ultimoPedido;pedidos.set(pedido,{ok,falhou});
  window.parent.postMessage({pedido,tipo,dados},'*')
 })
}
