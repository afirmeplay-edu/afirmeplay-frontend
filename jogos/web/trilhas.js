// AfirmePlay | preparação de cartelas e sequências. O banco só abre no computador do professor.
;(function(){
 'use strict'
 const $=id=>document.getElementById(id),letters='ABCDEFGHI',pad=n=>String(n).padStart(2,'0')
 const niveis=['Abaixo do Básico','Básico','Adequado','Avançado'], comps={M:'Matemática',P:'Língua Portuguesa'}
 const escape=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 const option=(v,t)=>'<option value="'+escape(v)+'">'+escape(t)+'</option>'
 function salvar(dados,nome,tipo,abrir=false){
   const url=URL.createObjectURL(new Blob([dados],{type:tipo})),a=document.createElement('a')
   a.href=url
   if(abrir){a.target='_blank';a.rel='noopener'}else a.download=nome
   a.click();setTimeout(()=>URL.revokeObjectURL(url),180000)
 }
 // Página A4 vetorial, 2 colunas e 3 linhas. PDF em ASCII e texto WinAnsi por escapes octais.
 function pdf(total,sala='',inicio=1,tema=''){
   const esc=s=>String(s).replace(/[–—]/g,'-').replace(/[^\x20-\x7e()\\]|[()\\]/g,c=>c.charCodeAt(0)>255?' ':'\\'+c.charCodeAt(0).toString(8).padStart(3,'0'))
   const pg=Math.ceil(total/6),objs=['','<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
   const pages=[],ink='.12 .12 .26',violet='.28 .19 .59',sea='.02 .36 .35'
   for(let j=0;j<pg;j++){
     let s='0.7 w\n'
     const box=(x,y,w,h,c,fill=false)=>{s+=c+(fill?' rg ':' RG ')+x+' '+(842-y-h)+' '+w+' '+h+' re '+(fill?'f':'S')+'\n'}
     const txt=(x,y,t,font=10,color=ink,bold=0)=>{s+=color+' rg BT /F'+bold+' '+font+' Tf '+x+' '+(842-y)+' Td ('+esc(t)+') Tj ET\n'}
     for(let k=0;k<6&&6*j+k<total;k++){
       const x=19+(k%2)*282,y=21+Math.floor(k/2)*268
       box(x,y,275,260,'.55 .59 .71')
       box(x+1,y+1,273,32,'.93 .93 .99',true)
       txt(x+10,y+14,'AFIRMEPLAY     /     BINGO DOS DESCRITORES',9,violet,1)
       txt(x+10,y+26,tema.substring(0,37)||'MARQUE UMA RESPOSTA POR LETRA',8,sea,1)
       txt(x+210,y+26,'Nº '+String(inicio+6*j+k).padStart(3,'0'),10,violet,1)
       txt(x+10,y+49,'Nome  ________________________________________',10)
       txt(x+10,y+64,'Turma  '+(sala.trim()||'_______________'),9)
       txt(x+165,y+64,'Data ___ / ___ / _____',9)
       for(let i=0;i<9;i++){
        const a=x+10+(i%3)*86,b=y+73+Math.floor(i/3)*53
        box(a,b,82,49,'.38 .41 .59')
        box(a+1,b+1,80,17,'.95 .97 .99',true)
        txt(a+6,b+14,letters[i],13,violet,1)
        txt(a+41,b+13,pad(i*4+1)+' a '+pad(i*4+4),9,sea,1)
        box(a+21,b+41,40,0.5,'.69 .73 .81',true)
       }
       txt(x+10,y+242,'Anote o número escolhido na casa da questão.',9,ink,1)
       txt(x+10,y+253,'Circule os números sorteados. Fechou as 9 casas? Bingo!',8.9,ink)
     }
     const id=objs.length;pages.push(id+' 0 R')
     objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F0 3 0 R /F1 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+s.length+' >>\nstream\n'+s+'endstream')
   }
   objs[2]='<< /Type /Pages /Count '+pg+' /Kids ['+pages.join(' ')+'] >>'
   let res='%PDF-1.4\n',xref='xref\n0 '+objs.length+'\n0000000000 65535 f \n'
   for(let i=1;i<objs.length;i++){
    xref+=String(res.length).padStart(10,'0')+' 00000 n \n'
    res+=i+' 0 obj\n'+objs[i]+'\nendobj\n'
   }
   return res+xref+'trailer\n<< /Root 1 0 R /Size '+objs.length+' >>\nstartxref\n'+res.length+'\n%%EOF'
 }
 function papel(){
   const div=$('papel6')
   div.innerHTML='<details><summary>Gerar cartelas para imprimir</summary><div class="t6cols"><label class="f5campo">Quantidade<input id="tqt" type="number" inputmode="numeric" value="30"></label><label class="f5campo">Primeira cartela<input id="tini" type="number" value="1"></label></div><div class="t6row">'+[15,20,30,45].map(n=>'<button type="button" data-qt="'+n+'">'+n+'</button>').join('')+'</div><label class="f5campo">Turma (opcional)<input id="tturma" maxlength="22" placeholder="Ex. 5º B"></label><p id="tpags"></p><div class="t6row"><button class="tdest" id="tpdf" type="button">Baixar PDF</button><button id="timp" type="button">Abrir para imprimir</button></div></details>'
   const total=() => +$('tqt').value, ini=()=>+$('tini').value
   function descrever(){
     const n=total(),i=ini(),ok=Number.isSafeInteger(n+i)&&Number.isInteger(n)&&n>0&&i>0
     $('tpags').textContent=ok?Math.ceil(n/6)+' pág. em A4 · Cartelas '+i+' a '+(n+i-1)+' · 6 por folha':'Informe dois números inteiros positivos.'
     $('tpdf').disabled=$('timp').disabled=!ok
   }
   div.oninput=descrever
   div.onclick=ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    if(b.dataset.qt){$('tqt').value=b.dataset.qt;descrever();return}
    const q=atual()?.itens[0],tag=q?q.ano+'º ANO  /  '+q.habilidade+'  /  '+q.dificuldade.toUpperCase():$('fpack')?.value?.match(/^D\d+$/)?'MATEMÁTICA  /  '+$('fpack').value:''
    salvar(pdf(total(),$('tturma').value,ini(),tag),'AfirmePlay_Cartelas_'+ini()+'_a_'+(ini()+total()-1)+'.pdf','application/pdf',b.id==='timp')
   }
   descrever()
 }
 let banco,promessa
 async function abrir(){
    const bloco=$('acervo6')
    let stream
    if(bloco){
      const t=bloco.textContent,partes=[]
      for(let i=0;i<t.length;i+=1048576){
        const x=atob(t.slice(i,i+1048576)),bytes=new Uint8Array(x.length)
        for(let j=0;j<x.length;j++)bytes[j]=x.charCodeAt(j)
        partes.push(bytes)
      }
      stream=new Blob(partes).stream()
    }else{
      const r=await fetch('/trilhas.gz')
      if(!r.ok)throw Error('Abra a página pelo computador do professor.')
      stream=r.body
    }
    banco=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).json()
 }
 function gerar(b,g,ano,nv){
    const [anos,d,m,c,desc,ids]=g,t=nv*9
    return ids.slice(t,t+9).map((id,i)=>{
      const [texto,enunciado,alternativas,gabarito,explicacao,imgs,op]=b.q[id]
      return {id:['V6',ano,d,c,nv,i+1].join('-'),ano:+ano,disciplina:comps[d],habilidade:c,referencia:m,descritor:m==='BNCC'?'':c,
       dificuldade:niveis[nv],foco:desc.slice(0,239),texto,enunciado,alternativas,gabarito,explicacao,
       imagens:imgs.map(k=>b.im[k]),imagensAlternativas:op.map(k=>k<0?'':b.im[k])}
    })
 }
 let seq={d:'trilhas',itens:[]}
 function atual(){return $('fpack')?.value==='trilhas'?seq:null}
 function habilitada(){return !!$('tbox')}
 const pref=['ty','td','tm','th','tn']
 function guardar(){try{sessionStorage.setItem('afirme:cfg6',JSON.stringify(pref.map(k=>$(k)?.value)))}catch{}}
 function exibir(b){
   const el=$('tbox')
   if(!el)return
   const op=$('fpack').querySelector('option[value="trilhas"]')
   op.hidden=op.disabled=!b
   if(!b)delete el.dataset.foi; if(!b&&atual())$('fpack').value=''
   if(b&&!el.dataset.foi){$('fpack').value='trilhas';el.dataset.foi='1'}
   el.hidden=!atual()
   if(!el.hidden)el.iniciar()
 }
 function prova(qs,gab){
  const q=qs[0]
  const text='<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AfirmePlay · '+escape(q.habilidade)+'</title><style>body{max-width:760px;margin:auto;padding:16px;font:16px/1.45 Arial;color:#16233a}h1{font-size:26px;color:#452391}article{margin-top:22px;break-inside:avoid;border-top:1px solid #999}p{white-space:pre-wrap;font-variant-numeric:tabular-nums}img{display:block;max-width:100%;max-height:245px;margin:7px auto}b{color:#492997}strong{display:block;background:#eef9f6;padding:12px;color:#005747}button{padding:12px;border:none;background:#492997;color:white;border-radius:12px;cursor:pointer} @media print{button{display:none}body{font-size:12pt;padding:0} @page{size:A4;margin:15mm}}</style><body><button onclick="print()">Imprimir ou salvar PDF</button><h1>AfirmePlay · '+(gab?'Gabarito comentado':'Bingo dos Descritores')+'</h1><b>'+escape(q.disciplina+' · '+q.ano+'º ano · '+q.habilidade+' · '+q.dificuldade)+'</b>'+(gab?'':'<p>Nome ____________________________________ Turma __________</p>')
  const pic=x=>x?'<img alt="Imagem de apoio" src="'+escape(x)+'">':''
  const corpo=qs.map((q,i)=>{
    const k=4*i+1
    return '<article><h3>Questão '+letters[i]+'</h3><p>'+escape(q.texto)+'</p>'+q.imagens.map(pic).join('')+'<p><b>'+escape(q.enunciado)+'</b></p>'+q.alternativas.map((s,j)=>'<div><b>'+pad(k+j)+'</b> &nbsp; '+escape(s)+pic(q.imagensAlternativas?.[j])+'</div>').join('')+(gab?'<strong>Resposta '+pad(k+letters.indexOf(q.gabarito))+' · '+escape(q.explicacao)+'</strong>':'')+'</article>'
  }).join('')
  salvar(text+corpo+'</body></html>','AfirmePlay.html','text/html;charset=utf-8',true)
 }
 function conectar(mudou,ativo,rede=false,incluir=null){
   papel()
   if(!ativo)return
   seq={d:'trilhas',itens:[]}
   const f=$('fpack')
   f.insertAdjacentHTML('afterbegin',option('trilhas','Bingo por habilidade · 1º ao 9º ano'))
   f.parentNode.insertAdjacentHTML('afterend','<div id="tbox" hidden><span>Preparando as atividades…</span></div>')
   const el=$('tbox')
   function montar(){
    let p=['5','M','SAEB 5º','D14','2']
    try{p=JSON.parse(sessionStorage.getItem('afirme:cfg6'))||p}catch{}
    function campo(t,k,ls){return '<label class="f5campo">'+t+'<select id="'+k+'">'+ls.map(x=>option(...x)).join('')+'</select></label>'}
    el.innerHTML='<div class="t6cols">'+campo('Ano','ty',[...letters].map((_,i)=>[i+1,i+1+'º ano']))+campo('Componente','td',Object.entries(comps))+campo('Matriz','tm',[])+campo('Nível','tn',niveis.map((t,i)=>[i,t]))+'</div>'+campo('Descritor ou habilidade','th',[])+'<p id="tdesc"></p><div class="t6row"><button type="button" id="tq">Caderno do aluno</button><button type="button" id="tg">Gabarito comentado</button><button type="button" id="tjson">Baixar JSON</button></div>'
    if(incluir){
     $('tjson').parentElement.insertAdjacentHTML('afterend','<details class="mais6"><summary>Usar nos outros jogos</summary><p>Acrescente estas questões ao banco do catálogo. Depois, clique em Escolher jogo.</p><div class="t6row"><button type="button" id="t9">Usar as 9 questões</button><button type="button" id="t36">Usar os 4 níveis · 36 questões</button></div></details>')
     $('t9').onclick=()=>incluir(seq.itens)
     $('t36').onclick=()=>{
       const g=banco.g.find(a=>a[0].includes($('ty').value)&&a[1]===$('td').value&&a[2]===$('tm').value&&a[3]===$('th').value)
       incluir(niveis.flatMap((_,n)=>gerar(banco,g,$('ty').value,n)))
     }
    }
    const escolher=(k,v)=>{if([...$(k).options].some(o=>o.value===v))$(k).value=v}
    escolher('ty',p[0]);escolher('td',p[1]);escolher('tn',p[4])
    function aplicar(ini){
     const ano=$('ty').value,grupo=banco.g.filter(a=>a[0].includes(ano)&&a[1]===$('td').value),ant=ini?p[2]:$('tm').value,hab=ini?p[3]:$('th').value
     const ms=[...new Set(grupo.map(a=>a[2]))]
     $('tm').innerHTML=ms.map(t=>option(t,t)).join('')
     escolher('tm',ant)
     const vec=grupo.filter(a=>a[2]===$('tm').value)
     $('th').innerHTML=vec.map(a=>option(a[3],a[3]+' · '+a[4].slice(0,136))).join('')
     escolher('th',hab)
     const g=vec.find(a=>a[3]===$('th').value)
     $('tdesc').textContent=g[4]
     seq.itens=gerar(banco,g,ano,+$('tn').value)
     guardar();mudou()
    }
    el.onchange=()=>aplicar(false)
    $('tg').onclick=()=>prova(seq.itens,true)
    $('tq').onclick=()=>prova(seq.itens,false)
    $('tjson').onclick=()=>salvar(JSON.stringify(seq.itens),'Bingo_'+$('ty').value+'ano_'+$('th').value+'_'+niveis[$('tn').value]+'.json','application/json')
    aplicar(true)
   }
   el.iniciar=()=>{
     if(el.dataset.inicio)return
     el.dataset.inicio='1'
     ;(promessa??=abrir()).then(()=>{if(el.isConnected)montar()}).catch(e=>{el.textContent='Erro ao abrir as atividades. Use Chrome ou Edge atual. '+e.message;console.error(e)})
   }
   f.addEventListener('change',()=>{el.hidden=!atual();if(!el.hidden)el.iniciar()})
   if(!rede)exibir(true)
 }
 globalThis.Trilhas={conectar,habilitada,atual,exibir,guardar,gerar,pdf}
})()

