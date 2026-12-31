// Regras comuns ao HTML independente e ao computador que coordena a sala.
// O participante só recebe uma vista pública, gerada por estado(token).
;(function () {
  'use strict'
  const LETRAS = 'ABCDE'
  const CASAS = 'ABCDEFGHI'
  const MODOS = ['Bingo dos Descritores', 'Quiz Relâmpago', 'Duelo de Saberes', 'Rumo ao Milhão', 'Expedição do Saber']
  const exigir = (ok, erro) => { if (!ok) throw new Error(erro) }
  const numero = (i, letra) => letra ? 4 * i + LETRAS.indexOf(letra) + 1 : null
  function embaralhar(xs) {
    const a = xs.slice()
    for (let i = a.length - 1; i > 0; i--) {
      // Truncar o intervalo a um múltiplo do número de posições evita viés no sorteio.
      const limite = 4294967296 - 4294967296 % (i + 1)
      let n
      do { n = globalThis.crypto.getRandomValues(new Uint32Array(1))[0] } while (n >= limite)
      const j = n % (i + 1)
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  function ficha(q, ordem) {
    return {
      modeloBingo:/^BINGO-D(1[4-9]|20)-[A-I]$/.test(q.id || ''),
      ano:q.ano, disciplina:q.disciplina, habilidade:q.habilidade, dificuldade:q.dificuldade || '',
      descritor:q.descritor || '', referencia:q.referencia || '',
      texto:q.texto || '', enunciado:q.enunciado, imagens:[...(q.imagens || [])],
      alternativas:ordem ? ordem.map(i => q.alternativas[i]) : [...q.alternativas],
      imagensAlternativas:ordem && q.imagensAlternativas?.length
        ? ordem.map(i => q.imagensAlternativas[i]) : [...(q.imagensAlternativas || [])]
    }
  }
  function linha(campos) {
    return campos.map(v => {
      const s = String(v ?? '')
      const cuidado = typeof v === 'string' && /^[\s\p{Cf}\p{Cc}]*[=@+\-＝＠＋－]/u.test(s)
      return '"' + (cuidado ? "'" : '') + s.replaceAll('"', '""') + '"'
    }).join(';')
  }
  globalThis.SalaNova = class SalaNova {
    #agora
    #contagens = []
    #respondidas = 0
    #bolas = []
    #esgotou = false
    #limitesBingo = []
    #times = []
    #fila = []

    // Na modalidade individual, o mesmo item não pode aparecer em dois turnos,
    // mesmo que uma importação tenha atribuído outro ID ao mesmo enunciado.
    static unicasMilhao(lista) {
      const usados = new Set(), textos = new Set()
      const normal = v => String(v || '').normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('pt-BR')
      return lista.filter(q => {
        const id = normal(q.id), chave = normal([q.texto, q.enunciado].join(' '))
        if ((id && usados.has(id)) || (chave && textos.has(chave))) return false
        if (id) usados.add(id)
        if (chave) textos.add(chave)
        return true
      })
    }

    constructor({codigo, titulo, segundos, questoes, jogo, valorEstrela=10, sorteio='corretos',papel=false, misturarOpcoes=false, agora=Date.now, porPessoa} = {}) {
      exigir(Number.isInteger(jogo) && jogo >= 11 && jogo <= 15, 'Selecione uma modalidade disponível.')
      exigir(typeof codigo === 'string' && codigo.trim(), 'Informe o PIN da sala.')
      exigir(Number.isInteger(segundos) && segundos >= 5 && segundos <= 300, 'Use de 5 a 300 segundos por questão.')
      exigir(typeof agora === 'function', 'O relógio da sala é inválido.')
      exigir([5,10,15,20].includes(valorEstrela), 'Selecione 5, 10, 15 ou 20 pontos por estrela.')
      if (jogo === 14) {
        exigir(Array.isArray(questoes) && questoes.length >= 1 && questoes.length <= 4000, 'Selecione de 1 a 4.000 questões para os turnos.')
        questoes = SalaNova.unicasMilhao(questoes)
        this.porPessoa = porPessoa ?? Math.min(40, questoes.length)
        exigir(Number.isInteger(this.porPessoa) && this.porPessoa >= 1 && this.porPessoa <= 40, 'Escolha de 1 a 40 questões por participante.')
      } else exigir(Array.isArray(questoes) && questoes.length >= 1 && questoes.length <= 40, 'Escolha de 1 a 40 questões.')
      if (jogo === 11) {
        exigir(questoes.length === 9 && questoes.every(q => q?.alternativas?.length === 4),
          'O bingo precisa de nove questões, cada uma com quatro alternativas.')
        exigir(['todos','corretos'].includes(sorteio) && typeof misturarOpcoes === 'boolean', 'Confira as opções do sorteio.')
      }
      for (const q of questoes) {
        const a = q?.alternativas
        exigir(Array.isArray(a) && a.length >= 2 && a.length <= 5 && typeof q.gabarito === 'string'
          && q.gabarito.length === 1 && LETRAS.slice(0, a.length).includes(q.gabarito),
          'Confira as alternativas e o gabarito das questões.')
      }
      this.jogo = jogo
      this.nomeJogo = MODOS[jogo - 11]
      this.codigo = codigo.trim()
      this.titulo = (typeof titulo === 'string' && titulo.trim()) || this.nomeJogo
      this.valorEstrela = valorEstrela
      this.questoes = [...questoes]
      this.segundos = segundos
      this.#agora = agora
      this.jogadores = new Map()
      this.fase = 'espera'
      this.indice = -1
      this.inicio = 0
      this.prazo = 0
      this.papel = papel === true
      this.sorteio = 'corretos'
      this.misturarOpcoes = false
      this.sorteados = []
      this.limiteBolas = 9
      if (jogo === 13) this.#times = ['Sol','Lua'].map(nome => ({nome, membros:0, acertos:0, taxa:0, vitorias:0}))
      this.#premios(this.porPessoa || questoes.length)
    }

    #premios(n) {
      this.escada = Array.from({length:n}, (_, i) => Math.round(1000000 * ((i+1)/n)**2))
      this.protecoes = [...new Set([Math.floor(n/3), Math.floor(2*n/3)].filter(k => k > 0))]
    }

    #pessoa(token) {
      const pessoa = this.jogadores.get(token)
      exigir(pessoa, 'Participante não encontrado nesta sala.')
      return pessoa
    }

    #equilibrar() {
      if (this.jogo !== 13) return
      for (const t of this.#times) t.membros = 0
      let i = 0
      for (const j of this.jogadores.values()) {
        const time = this.#times[i++ % 2]
        j.equipe = time.nome
        time.membros++
      }
    }

    entrar(nome) {
      exigir(this.fase === 'espera', 'A partida já começou. Aguarde a próxima sala.')
      exigir(this.jogo===11 || this.jogadores.size < 100, 'A sala atingiu o limite de 100 participantes.')
      exigir(typeof nome === 'string', 'Informe um nome para participar.')
      const apelido = nome.normalize('NFC').replace(/[\p{Cf}\p{Cc}\s]+/gu, ' ').trim()
      exigir(apelido && [...apelido].length <= 30, 'Use um nome de 1 a 30 caracteres.')
      const chave = apelido.toLocaleLowerCase('pt-BR')
      for (const j of this.jogadores.values()) {
        exigir(j.nome.toLocaleLowerCase('pt-BR') !== chave, 'Esse nome já está na sala. Escolha outro.')
      }
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(24))
      const token = btoa(String.fromCharCode(...bytes)).replaceAll('/','_').replaceAll('+','-')
      const ordens = this.misturarOpcoes ? this.questoes.map(() => embaralhar([0,1,2,3])) : []
      this.jogadores.set(token, {
        nome:apelido, pontos:0, acertos:0, estrelas:0, bonus:0, respostas:[],
        equipe:'', sequencia:0, casas:0, degrau:0, protegido:0, ajudaEm:-1, eliminadas:[],
        cartela:Array(9).fill(null), marcados:0, ordens
      })
      this.#equilibrar()
      return token
    }

    remover(token) {
      exigir(this.fase === 'espera', 'Só é possível remover participantes antes do início.')
      this.#pessoa(token)
      this.jogadores.delete(token)
      this.#equilibrar()
    }

    #pergunta() {
      this.indice++
      this.inicio = this.#agora()
      this.prazo = this.inicio + this.segundos * 1000
      this.#esgotou = false
      if (this.jogo === 11) this.#limitesBingo[this.indice] = this.segundos
      this.#respondidas = 0
      this.#contagens = this.questoes[this.indice].alternativas.map(() => 0)
      this.fase = 'pergunta'
    }

    #dono(i) {
      return this.#fila[Math.floor(i / this.porPessoa)]
    }

    avancar(porPessoa = this.porPessoa) {
      exigir(this.fase === 'espera' || this.fase === 'correcao', 'Avance depois da correção.')
      exigir(this.jogadores.size > 0, 'Aguarde a entrada de pelo menos um participante.')
      if (this.jogo === 14 && this.fase === 'espera') {
        const n = this.jogadores.size, max = Math.floor(this.questoes.length / n)
        exigir(Number.isInteger(porPessoa) && porPessoa >= 1 && porPessoa <= 40, 'Escolha de 1 a 40 questões por participante.')
        exigir(max >= 1, 'Não há uma questão diferente para cada participante. Amplie a seleção no banco ou reduza o grupo.')
        exigir(porPessoa <= max, 'Reduza para até ' + max + ' por participante ou amplie a seleção no banco.')
        this.porPessoa = porPessoa
        this.#fila = [...this.jogadores.values()]
        this.questoes = this.questoes.slice(0, n * porPessoa)
        this.#premios(porPessoa)
      }
      if (this.indice + 1 === this.questoes.length) return this.finalizar()
      this.#pergunta()
    }

    #disponivel(token, indice, instante) {
      const j = this.#pessoa(token)
      exigir(this.fase === 'pergunta', 'Aguarde uma questão aberta.')
      exigir(indice === this.indice, 'A questão mudou. Confira a tela e tente novamente.')
      if (this.jogo === 14) exigir(j === this.#dono(indice), 'Aguarde a sua vez de jogar.')
      exigir(!this.#esgotou && instante < this.prazo, 'O tempo desta questão terminou.')
      exigir(!j.respostas[indice], 'Sua resposta já foi registrada.')
      return j
    }

    maisTempo() {
      exigir(this.jogo === 11 && !this.papel && this.fase === 'pergunta', 'Reabra o tempo somente em uma pergunta do bingo ao vivo.')
      const agora = this.#agora()
      exigir(this.#esgotou || agora >= this.prazo, 'O tempo atual ainda está em andamento.')
      // O intervalo que a turma passou aguardando o professor não conta no tempo de resposta.
      this.#limitesBingo[this.indice] += this.segundos
      this.inicio = agora
      this.prazo = agora + this.segundos * 1000
      this.#esgotou = false
    }

    // Com opções individualizadas, gabarito local e resposta original são duas letras distintas.
    #chave(j, i) {
      const correta = this.questoes[i].gabarito
      const ordem = j?.ordens[i]
      return ordem ? LETRAS[ordem.indexOf(LETRAS.indexOf(correta))] : correta
    }

    ajuda(token, indice) {
      exigir(this.jogo === 14, 'A ajuda pertence ao Rumo ao Milhão.')
      const j = this.#disponivel(token, indice, this.#agora())
      exigir(j.ajudaEm < 0, 'Você já usou a ajuda nesta partida.')
      const q = this.questoes[indice]
      exigir(q.alternativas.length >= 4, 'A ajuda exige quatro ou cinco alternativas.')
      const erradas = LETRAS.slice(0, q.alternativas.length).split('').filter(l => l !== q.gabarito)
      j.eliminadas = embaralhar(erradas).slice(0, 2).sort()
      j.ajudaEm = indice
      return [...j.eliminadas]
    }

    responder(token, indice, letra, rota='segura') {
      const agora = this.#agora()
      const j = this.#disponivel(token, indice, agora)
      exigir(typeof letra === 'string' && letra.length === 1 && LETRAS.slice(0, this.#contagens.length).includes(letra),
        'Selecione uma alternativa válida.')
      exigir(j.ajudaEm !== indice || !j.eliminadas.includes(letra), 'Esta alternativa foi eliminada.')
      if (this.jogo === 15) exigir(rota === 'segura' || rota === 'ousada', 'Escolha uma rota válida.')
      const original = j.ordens[indice] ? LETRAS[j.ordens[indice][LETRAS.indexOf(letra)]] : letra
      const usados = this.jogo === 11 ? (this.#limitesBingo[indice] - this.segundos) * 1000 : 0
      j.respostas[indice] = {letra, original, tempoMs:usados + Math.max(0, agora - this.inicio), rota:this.jogo === 15 ? rota : ''}
      if (this.jogo === 11) j.cartela[indice] = numero(indice, letra)
      this.#respondidas++
      return true
    }

    #pontuar(j, q) {
      const r = j.respostas[this.indice]
      const ok = r?.original === q.gabarito
      if (ok) j.acertos++
      if (r) this.#contagens[LETRAS.indexOf(r.original)]++
      const antes = j.pontos
      if (this.jogo === 12 || this.jogo === 13) {
        j.sequencia = ok ? j.sequencia + 1 : 0
        const estrelas = this.jogo === 12 && ok ? Math.min(5, j.sequencia - 1) : 0
        const bonus = estrelas * this.valorEstrela
        j.estrelas += estrelas
        j.bonus += bonus
        if (r) {
          r.estrelas = estrelas
          r.bonus = bonus
          r.base = ok ? 500 + Math.round(500 * (1 - r.tempoMs / (this.segundos * 1000))) : 0
          j.pontos += r.base + bonus
        }
      } else if (this.jogo === 14) {
        j.degrau = ok ? j.degrau + 1 : j.protegido
        if (this.protecoes.includes(j.degrau)) j.protegido = j.degrau
        j.pontos = this.escada[j.degrau - 1] || 0
      } else if (this.jogo === 15) {
        const ousada = r?.rota === 'ousada'
        j.casas = Math.max(0, j.casas + (ok ? (ousada ? 2 : 1) : (ousada ? -1 : 0)))
        j.pontos = j.casas
      }
      // Uma questão em branco também pode devolver o competidor a um degrau protegido.
      j.variacao = j.pontos - antes
      if (!j.movimentos) j.movimentos = []
      j.movimentos[this.indice] = j.variacao
      if (r) r.ganho = j.variacao
    }

    #duelo() {
      const [a,b] = this.#times
      for (const t of this.#times) {
        t.acertos = 0
        for (const j of this.jogadores.values()) {
          if (j.equipe === t.nome && j.respostas[this.indice]?.original === this.questoes[this.indice].gabarito) t.acertos++
        }
        t.taxa = t.membros ? Math.round(10000*t.acertos/t.membros)/100 : 0
      }
      if (!a.membros || !b.membros) return
      const diferenca = a.acertos*b.membros - b.acertos*a.membros
      if (diferenca) (diferenca > 0 ? a : b).vitorias++
    }

    fechar() {
      exigir(this.fase === 'pergunta', 'Não há uma questão aberta para encerrar.')
      if (this.jogo === 11) {
        // Só o comando do professor passa de A a I. Não há correção entre as perguntas.
        if (this.indice < 8) return this.#pergunta()
        // Uma bola por letra, inclusive para questões sem respostas ou sem acertos.
        this.#bolas = embaralhar(this.questoes.map((item, i) => numero(i, item.gabarito)))
        this.fase = 'sorteio'
        this.inicio = this.prazo = 0
        return
      }
      const q = this.questoes[this.indice]
      if (this.jogo === 14) this.#pontuar(this.#dono(this.indice), q)
      else for (const j of this.jogadores.values()) this.#pontuar(j, q)
      if (this.jogo === 13) this.#duelo()
      this.fase = 'correcao'
    }

    sortear(nSorteios) {
      exigir(this.fase === 'sorteio', 'O sorteio só está disponível após as nove perguntas.')
      exigir(nSorteios === this.sorteados.length, 'Essa bola já foi sorteada. Confira o painel.')
      const bola = this.#bolas.pop()
      this.sorteados.push(bola)
      for (const j of this.jogadores.values()) {
        if (j.cartela.includes(bola)) {
          j.marcados++
          j.pontos = j.marcados
          j.acertos = j.marcados
        }
      }
      if (!this.#bolas.length) this.fase = 'final'
      return bola
    }

    #correcaoBola() {
      const bola = this.sorteados.at(-1)
      if (!bola) return null
      const i = Math.floor((bola - 1) / 4), k = (bola - 1) % 4, q = this.questoes[i]
      return {letra:CASAS[i], numero:bola, alternativa:q.alternativas[k],
        imagem:q.imagensAlternativas?.[k] || '', explicacao:q.explicacao || ''}
    }

    expirar() {
      if (this.fase !== 'pergunta' || this.#agora() < this.prazo) return false
      if (this.jogo === 11) {
        if (this.#esgotou) return false
        this.#esgotou = true
        return true // sinaliza uma única atualização, mantendo a questão projetada
      }
      this.fechar()
      return true
    }

    finalizar() {
      exigir(this.fase === 'correcao', 'Conclua a rodada antes de encerrar a partida.')
      if (this.jogo === 14) exigir(this.indice + 1 === this.questoes.length, 'Aguarde a conclusão de todos os turnos.')
      this.fase = 'final'
      this.inicio = this.prazo = 0
    }

    #balanco() {
      const grupos = new Map()
      for (let i = 0; i <= this.indice; i++) {
        const q = this.questoes[i]
        const chave = JSON.stringify([q.ano,q.disciplina,q.habilidade,q.referencia,q.descritor,q.dificuldade])
        if (!grupos.has(chave)) grupos.set(chave, {
          ano:q.ano, disciplina:q.disciplina, habilidade:q.habilidade, referencia:q.referencia,
          descritor:q.descritor, foco:q.foco, dificuldade:q.dificuldade, itens:0, total:0, acertos:0, erros:0, ausentes:0
        })
        const linha = grupos.get(chave)
        linha.itens++
        for (const j of this.jogo === 14 ? [this.#dono(i)] : this.jogadores.values()) {
          const r = j.respostas[i]
          linha.total++
          if (!r) linha.ausentes++
          else if (r.original === q.gabarito) linha.acertos++
          else linha.erros++
        }
      }
      return [...grupos.values()].sort((a,b) => a.acertos/a.total - b.acertos/b.total)
    }

    #ranking() {
      const sigilo = this.jogo === 11 && this.fase !== 'final'
      const ordem = [...this.jogadores.values()].sort((a,b) => b.pontos - a.pontos)
      let posicao = 0
      return ordem.map((p, i) => {
        if (!i || ordem[i-1].pontos !== p.pontos) posicao = i + 1
        return {
          nome:p.nome, posicao, pontos:p.pontos, acertos:sigilo ? 0 : p.acertos, bonus:p.bonus, estrelas:p.estrelas,
          pontosRespostas:p.pontos - p.bonus, equipe:p.equipe, sequencia:p.sequencia, casas:p.casas,
          degrau:p.degrau, protegido:p.protegido,
          ...(this.jogo === 11 ? {marcados:p.marcados, preenchidos:p.cartela.filter(Boolean).length} : {})
        }
      })
    }

    #vencedores(ranking) {
      if (this.fase !== 'final') return []
      if (this.jogo === 13 && this.#times.every(t => t.membros)) {
        const max = Math.max(...this.#times.map(t => t.vitorias))
        return this.#times.filter(t => t.vitorias === max).map(t => t.nome)
      }
      if (this.jogo === 11 && ranking[0]?.marcados !== 9) return []
      return ranking.filter(p => p.posicao === 1 && p.pontos > 0).map(p => p.nome)
    }

    #revisao(j) {
      return this.questoes.slice(0, this.indice + 1).map((q, i) => {
        const gabarito = this.#chave(j, i)
        const resposta = j?.respostas[i]?.letra || null
        return {
          indice:i, letra:CASAS[i], questao:ficha(q, j?.ordens[i]), gabarito, numeroCorreto:numero(i, gabarito),
          explicacao:q.explicacao || '', resposta, numero:numero(i, resposta), acertou:resposta === gabarito
        }
      })
    }

    #turno(j) {
      const n = this.porPessoa, i = this.indice, vez = Math.floor(i / n), p = this.#dono(i)
      const numero = i < 0 ? 0 : 1 + i % n, cor = this.fase === 'correcao'
      const maximo = Math.min(40, Math.floor(this.questoes.length / Math.max(1, this.jogadores.size)))
      const turno = {porPessoa:n, maximo, ordem:vez+1, numero, nome:p?.nome || '',
        minha:!!p && p === j, proximo:this.#fila[vez+1]?.nome || '',
        posicao:j ? [...this.jogadores.values()].indexOf(j) + 1 : 0}
      if (p && this.fase !== 'final') Object.assign(turno, {
        pontos:p.pontos, degrau:p.degrau, protegido:this.escada[p.protegido-1] || 0,
        ganho:cor ? p.variacao : null, resposta:cor ? p.respostas[i]?.letra || null : null,
        ajudaUsada:p.ajudaEm !== -1
      })
      if (this.fase === 'final') turno.historico = this.#fila.flatMap((p,k) =>
        j && p !== j ? [] : [{nome:p.nome, pontos:p.pontos, ganhos:p.movimentos.slice(k*n,(k+1)*n)}])
      return turno
    }

    estado(token = null) {
      const agora = this.#agora()
      const j = token === null ? null : this.#pessoa(token)
      const final = this.fase === 'final'
      const cor = this.fase === 'correcao'
      const pergunta = this.fase === 'pergunta'
      const q = cor || pergunta ? this.questoes[this.indice] : null
      const ranking = this.#ranking()
      const r = j?.respostas[this.indice]
      const eu = j ? {
        ...ranking.find(p => p.nome === j.nome),
        resposta:q ? r?.letra || null : null, ganho:cor ? j.movimentos?.[this.indice] || 0 : null,
        bonusRodada:cor ? r?.bonus || 0 : null, rota:r?.rota || '',
        ajudaDisponivel:this.jogo === 14 && pergunta && this.#dono(this.indice) === j && !r && j.ajudaEm < 0 && q.alternativas.length >= 4,
        eliminadas:j.ajudaEm === this.indice ? [...j.eliminadas] : [],
        ...(this.jogo === 11 ? {cartela:[...j.cartela]} : {})
      } : null
      const vencedores = this.#vencedores(ranking)
      const pessoas = !j && this.fase === 'espera'
        ? Array.from(this.jogadores, ([token, p]) => ({nome:p.nome, token, equipe:p.equipe})) : []
      return {
        codigo:this.codigo, titulo:this.titulo, fase:this.fase, indice:this.indice,
        total:this.questoes.length, segundos:this.segundos, inicio:this.inicio, prazo:this.prazo,
        agora, quantidade:this.jogadores.size, respondidas:q ? this.#respondidas : 0,
        questao:q ? ficha(q, j?.ordens[this.indice]) : null, gabarito:cor ? q.gabarito : null,
        explicacao:cor ? q.explicacao || '' : null, contagens:cor ? [...this.#contagens] : [],
        ranking, eu, participantes:pessoas, vencedores,
        ...(!j && final ? {balanco:this.#balanco()} : {}),
        valorEstrela:this.valorEstrela, jogo:this.jogo, nomeJogo:this.nomeJogo, duracaoJogo:0, habilitados:0,
        ...(this.jogo === 11 ? {
          sorteio:this.sorteio, misturarOpcoes:this.misturarOpcoes,
          tempoEsgotado:pergunta && (this.#esgotou || agora >= this.prazo),
          correcaoBola:this.#correcaoBola(),
          sorteados:[...this.sorteados], ultimaBola:this.sorteados.at(-1) || null,
          limiteBolas:this.limiteBolas, semBingo:final && !vencedores.length,
          revisao:final ? this.#revisao(j) : [],
          cartelas:!j && (this.fase === 'sorteio' || final) ? Array.from(this.jogadores.values(), p => ({
            nome:p.nome, cartela:[...p.cartela], marcados:p.marcados, preenchidos:p.cartela.filter(Boolean).length
          })) : []
        } : {}),
        ...(this.jogo === 13 ? {equipes:this.#times.map(t => ({...t}))} : {}),
        ...(this.jogo === 14 ? {turno:this.#turno(j),escada:[...this.escada], protecoes:[...this.protecoes]} : {})
      }
    }

    csv() {
      exigir(this.fase === 'final' || this.fase === 'correcao', 'Aguarde o resultado para baixar o relatório.')
      const linhas = [linha([
        'Sala','PIN','Jogo','Participante','Equipe','Posição individual','Pontos totais','Acertos totais',
        'Questão','ID','Ano','Componente','Habilidade','Descritor','Referência','Foco','Nível de aprendizagem',
        'Enunciado','Resposta na tela','Gabarito na tela','Resposta original','Gabarito original','Situação',
        'Tempo de resposta (ms)','Tempo limite (s)','Variação da rodada','Bônus da questão','Bônus acumulado',
        'Rota','Ajuda usada','Número da cartela','Número correto','Número sorteado','Marcas','Ordem do sorteio',
        'Vitórias da equipe','Venceu',...(this.jogo === 14 ? ['Total após a questão'] : [])
      ])]
      const porNome = new Map([...this.jogadores.values()].map(j => [j.nome, j]))
      const ranking = this.#ranking()
      const vencedores = this.#vencedores(ranking)
      for (const {nome, posicao} of ranking) {
        const j = porNome.get(nome)
        const time = this.#times.find(t => t.nome === j.equipe)
        const bingo = this.jogo === 11
        const venceu = vencedores.includes(time && this.#times.every(t => t.membros) ? j.equipe : j.nome)
        let acumulado = 0
        for (let i = 0; i <= this.indice; i++) {
          if (this.jogo === 14 && this.#dono(i) !== j) continue
          const q = this.questoes[i], r = j.respostas[i], correta = this.#chave(j, i)
          const marcada = bingo && this.sorteados.includes(j.cartela[i])
          linhas.push(linha([
            this.titulo,this.codigo,this.nomeJogo,nome,j.equipe,posicao,j.pontos,j.acertos,
            bingo ? CASAS[i] : this.jogo === 14 ? 1+i%this.porPessoa : i+1,q.id,q.ano,q.disciplina,q.habilidade,q.descritor,q.referencia,q.foco,q.dificuldade,
            q.enunciado,r?.letra,correta,r?.original,q.gabarito,!r ? 'Sem resposta' : r.original === q.gabarito ? 'Acerto' : 'Erro',
            r?.tempoMs,bingo ? this.#limitesBingo[i] : this.segundos,bingo ? Number(marcada) : j.movimentos[i],r?.bonus || 0,j.bonus,r?.rota,
            this.jogo === 14 ? (i === j.ajudaEm ? 'Sim' : 'Não') : '', bingo ? j.cartela[i] : '',
            bingo ? numero(i,correta) : '', bingo && j.cartela[i] ? (marcada ? 'Sim' : 'Não') : '',
            bingo ? j.marcados : '', bingo ? this.sorteados.join(' ') : '',time?.vitorias,
            this.fase === 'final' ? (venceu ? 'Sim' : 'Não') : '',
            ...(this.jogo === 14 ? [acumulado += j.movimentos[i]] : [])
          ]))
        }
      }
      return '\uFEFF' + linhas.join('\r\n') + '\r\n'
    }
  }
})()
