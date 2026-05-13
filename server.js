//  server.js — Servidor do Jogo de Damas Online
//  Node.js + Express + Socket.IO

const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const path    = require('path');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server);

// Serve os arquivos estáticos da pasta public/
app.use(express.static(path.join(__dirname, 'public')));

//  Estado da partida (em memória — reinicia com o servidor)

function criarTabuleiro() {
  const grid = [];
  for (let r = 0; r < 8; r++) {
    grid[r] = [];
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 !== 0) {
        if      (r < 3) grid[r][c] = 2;
        else if (r > 4) grid[r][c] = 1;
        else            grid[r][c] = 0;
      } else {
        grid[r][c] = 0;
      }
    }
  }
  return grid;
}

function estadoInicial() {
  return {
    grid:          criarTabuleiro(),
    currentPlayer: 1,
    counts:        { 1: 12, 2: 12 },
    gameOver:      false,
    winner:        null,
    // Captura em sequência: guarda posição da peça que deve continuar
    continuando:   null,
  };
}

// Sala única — só 1 partida por vez
let sala = {
  jogadores: [],   // [{ id, numero }]  — numero = 1 ou 2
  jogo: null,      // estado da partida (null = aguardando jogadores)
  lotada: false,
};

//  Lógica do jogo (espelho do client, roda no servidor)

function ownerOf(v)  { return (v===1||v===3)?1:(v===2||v===4)?2:0; }
function isDama(v)   { return v===3||v===4; }
function inBounds(r,c){ return r>=0&&r<8&&c>=0&&c<8; }

function getDirs(piece) {
  if (piece===1)              return [[-1,-1],[-1,1]];
  if (piece===2)              return [[ 1,-1],[ 1,1]];
  if (piece===3||piece===4)   return [[-1,-1],[-1,1],[1,-1],[1,1]];
  return [];
}

//  Dama anda quantas casas quiser
//  Peças normais: lógica original (1 passo)
//  Damas: percorre toda a diagonal até encontrar obstáculo
function getCaptures(grid, r, c) {
  const TODAS_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
  const piece = grid[r][c];
  const owner = ownerOf(piece);
  const caps  = [];
  const dama  = isDama(piece);

  for (const [dr,dc] of TODAS_DIRS) {
    if (dama) {
      // Dama: percorre a diagonal procurando 1 adversário seguido de casa vazia
      let foundEnemy = null;
      let step = 1;
      while (true) {
        const mr = r + dr*step, mc = c + dc*step;
        if (!inBounds(mr,mc)) break;
        const midVal = grid[mr][mc];
        const midOwner = ownerOf(midVal);

        if (foundEnemy) {
          // Já achou inimigo — próximas casas vazias são destinos de captura
          if (midVal === 0) {
            caps.push({ toR:mr, toC:mc, capR:foundEnemy.r, capC:foundEnemy.c });
          } else {
            break; // Outra peça bloqueia
          }
        } else {
          if (midOwner === owner) break;       // Própria peça bloqueia
          if (midOwner !== 0) {
            foundEnemy = { r:mr, c:mc };       // Marcou o inimigo
          }
          // Casa vazia: continua andando
        }
        step++;
      }
    } else {
      // Peça normal: 1 passo
      const mr=r+dr, mc=c+dc, tr=r+dr*2, tc=c+dc*2;
      if (!inBounds(mr,mc)||!inBounds(tr,tc)) continue;
      const mid = grid[mr][mc];
      if (ownerOf(mid)!==0 && ownerOf(mid)!==owner && grid[tr][tc]===0) {
        caps.push({ toR:tr, toC:tc, capR:mr, capC:mc });
      }
    }
  }
  return caps;
}

function getSimpleMoves(grid, r, c) {
  const piece = grid[r][c];
  const moves = [];
  const dama  = isDama(piece);

  for (const [dr,dc] of getDirs(piece)) {
    if (dama) {
      // Dama: anda quantas casas quiser na diagonal até encontrar obstáculo
      let step = 1;
      while (true) {
        const tr = r + dr*step, tc = c + dc*step;
        if (!inBounds(tr,tc) || grid[tr][tc] !== 0) break;
        moves.push({ toR:tr, toC:tc });
        step++;
      }
    } else {
      // Peça normal: 1 passo
      const tr=r+dr, tc=c+dc;
      if (inBounds(tr,tc) && grid[tr][tc]===0) moves.push({ toR:tr, toC:tc });
    }
  }
  return moves;
}

function playerHasCapture(grid, player) {
  for (let r=0;r<8;r++)
    for (let c=0;c<8;c++)
      if (ownerOf(grid[r][c])===player && getCaptures(grid,r,c).length>0) return true;
  return false;
}

function getValidMoves(jogo, r, c) {
  const { grid, currentPlayer, continuando } = jogo;
  const piece  = grid[r][c];
  const player = ownerOf(piece);
  if (player !== currentPlayer) return [];

  // Captura em sequência: só a peça que estava capturando pode agir
  if (continuando) {
    if (continuando.r !== r || continuando.c !== c) return [];
    return getCaptures(grid, r, c);
  }

  const caps = getCaptures(grid, r, c);
  if (playerHasCapture(grid, player)) return caps;
  return getSimpleMoves(grid, r, c);
}

function aplicarMovimento(jogo, fromR, fromC, move) {
  const { grid } = jogo;
  const isCapture = move.capR !== undefined;

  if (isCapture) {
    const capOwner = ownerOf(grid[move.capR][move.capC]);
    if (capOwner > 0) jogo.counts[capOwner]--;
    grid[move.capR][move.capC] = 0;
  }

  grid[move.toR][move.toC] = grid[fromR][fromC];
  grid[fromR][fromC] = 0;

  // Promoção
  let promoted = false;
  const p = grid[move.toR][move.toC];
  if (p===1 && move.toR===0) { grid[move.toR][move.toC]=3; promoted=true; }
  if (p===2 && move.toR===7) { grid[move.toR][move.toC]=4; promoted=true; }

  // Captura em sequência
  let mustContinue = false;
  if (isCapture && !promoted) {
    const next = getCaptures(grid, move.toR, move.toC);
    mustContinue = next.length > 0;
  }

  if (mustContinue) {
    jogo.continuando = { r: move.toR, c: move.toC };
  } else {
    jogo.continuando = null;
    jogo.currentPlayer = jogo.currentPlayer === 1 ? 2 : 1;
    verificarFim(jogo);
  }
}

function verificarFim(jogo) {
  const next = jogo.currentPlayer;
  if (jogo.counts[next] === 0) {
    jogo.gameOver = true;
    jogo.winner   = next === 1 ? 2 : 1;
    return;
  }
  // Sem movimentos possíveis
  const { grid } = jogo;
  for (let r=0;r<8;r++)
    for (let c=0;c<8;c++)
      if (ownerOf(grid[r][c])===next) {
        if (getCaptures(grid,r,c).length>0) return;
        if (getSimpleMoves(grid,r,c).length>0) return;
      }
  jogo.gameOver = true;
  jogo.winner   = next === 1 ? 2 : 1;
}

//  Eventos Socket.IO

io.on('connection', (socket) => {
  console.log(`[+] Conectado: ${socket.id}`);

  // --- Tentativa de entrar na sala ---
  socket.on('entrar', (nome) => {
    // Sala já cheia
    if (sala.lotada) {
      socket.emit('sala_cheia');
      return;
    }

    const numero = sala.jogadores.length + 1; // 1 ou 2
    sala.jogadores.push({ id: socket.id, numero, nome: nome || `Jogador ${numero}` });
    socket.join('sala');
    socket.emit('voce_e', { numero, nome: sala.jogadores[numero-1].nome });

    console.log(`  Jogador ${numero} entrou: ${socket.id}`);

    // Aguardando o segundo jogador
    if (sala.jogadores.length === 1) {
      socket.emit('aguardando');
      return;
    }

    // Dois jogadores conectados — travar sala e iniciar
    sala.lotada = true;
    sala.jogo   = estadoInicial();

    const nomes = {
      1: sala.jogadores[0].nome,
      2: sala.jogadores[1].nome,
    };

    io.to('sala').emit('partida_iniciada', {
      jogo: sala.jogo,
      nomes,
    });
    console.log('  Partida iniciada!');
  });

  // --- Jogador solicita movimentos válidos para uma peça ---
  socket.on('pedir_movimentos', ({ r, c }) => {
    if (!sala.jogo || sala.jogo.gameOver) return;
    const jogador = sala.jogadores.find(j => j.id === socket.id);
    if (!jogador || jogador.numero !== sala.jogo.currentPlayer) return;

    const moves = getValidMoves(sala.jogo, r, c);
    socket.emit('movimentos_validos', { r, c, moves });
  });

  // --- Jogador executa um movimento ---
  socket.on('mover', ({ fromR, fromC, move }) => {
    if (!sala.jogo || sala.jogo.gameOver) return;
    const jogador = sala.jogadores.find(j => j.id === socket.id);
    if (!jogador || jogador.numero !== sala.jogo.currentPlayer) return;

    // Validar que o move é realmente válido
    const validos = getValidMoves(sala.jogo, fromR, fromC);
    const ok = validos.find(m => m.toR===move.toR && m.toC===move.toC);
    if (!ok) {
      socket.emit('movimento_invalido');
      return;
    }

    aplicarMovimento(sala.jogo, fromR, fromC, move);

    // Transmitir novo estado para ambos
    io.to('sala').emit('estado_atualizado', { jogo: sala.jogo });
  });

  // --- Interrupção com consentimento ---
  // Quem clica "interromper" propõe; o outro precisa aceitar ou recusar.
  socket.on('propor_interrupcao', () => {
    if (!sala.jogo || sala.jogo.gameOver) return;
    const proponente = sala.jogadores.find(j => j.id === socket.id);
    if (!proponente) return;

    // Achar o outro jogador e enviar a proposta só para ele
    const outro = sala.jogadores.find(j => j.id !== socket.id);
    if (!outro) return;

    io.to(outro.id).emit('interrupcao_proposta', { de: proponente.numero, nome: proponente.nome });
    // Avisar o proponente que a proposta foi enviada
    socket.emit('aguardando_resposta_interrupcao');
  });

  socket.on('responder_interrupcao', ({ aceito }) => {
    if (!sala.jogo || sala.jogo.gameOver) return;

    if (aceito) {
      // Encerrar a partida por contagem de peças
      const { counts } = sala.jogo;
      sala.jogo.gameOver = true;
      if      (counts[1] > counts[2]) sala.jogo.winner = 1;
      else if (counts[2] > counts[1]) sala.jogo.winner = 2;
      else                             sala.jogo.winner = 0;
      io.to('sala').emit('estado_atualizado', { jogo: sala.jogo });
    } else {
      // Recusou — avisar o proponente
      const recusador = sala.jogadores.find(j => j.id === socket.id);
      const proponente = sala.jogadores.find(j => j.id !== socket.id);
      if (proponente) {
        io.to(proponente.id).emit('interrupcao_recusada', { nome: recusador?.nome });
      }
    }
  });

  // --- Reiniciar partida ---
  socket.on('reiniciar', () => {
    if (sala.jogadores.length < 2) return;
    sala.jogo = estadoInicial();
    io.to('sala').emit('estado_atualizado', { jogo: sala.jogo });
  });

  // --- Desconexão com opção de voltar ao lobby ---
  socket.on('disconnect', () => {
    console.log(`[-] Desconectado: ${socket.id}`);
    const idx = sala.jogadores.findIndex(j => j.id === socket.id);
    if (idx === -1) return;

    const numero = sala.jogadores[idx].numero;
    sala.jogadores.splice(idx, 1);

    // Avisar o jogador restante com flag para mostrar botão de voltar ao lobby
    io.to('sala').emit('adversario_saiu', { numero, podeVoltar: true });

    // Resetar sala completamente para aceitar novos jogadores
    if (sala.jogadores.length === 0) {
      sala = { jogadores: [], jogo: null, lotada: false };
    } else {
      sala.lotada = false;
      sala.jogo   = null;
    }
    console.log(`  Jogador ${numero} saiu. Sala resetada para nova conexão.`);
  });
});

//  Iniciar servidor
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n✔ Servidor rodando em http://localhost:${PORT}\n`);
});