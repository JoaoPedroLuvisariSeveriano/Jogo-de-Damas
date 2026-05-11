//  client.js — Lógica do cliente (Socket.IO + renderização)
const socket = io();

//  Estado local do cliente
let meuNumero    = null;   // 1 ou 2
let jogoAtual    = null;   // cópia do estado recebido do servidor
let nomes        = {};     // { 1: 'nome', 2: 'nome' }
let selected     = null;   // { r, c } peça selecionada
let highlightMoves = [];   // movimentos válidos da peça selecionada

//  Referências DOM
const telaEntrada = document.getElementById('tela-entrada');
const telaJogo    = document.getElementById('tela-jogo');
const inputNome   = document.getElementById('input-nome');
const btnEntrar   = document.getElementById('btn-entrar');
const formNome    = document.getElementById('form-nome');
const statusLobby = document.getElementById('status-lobby');
const msgLobby    = document.getElementById('msg-lobby');
const salaCheia   = document.getElementById('sala-cheia');
const boardEl     = document.getElementById('board');
const statusTurno = document.getElementById('status-turno');
const nomeP1El    = document.getElementById('nome-p1');
const nomeP2El    = document.getElementById('nome-p2');
const countP1El   = document.getElementById('count-p1');
const countP2El   = document.getElementById('count-p2');
const badgeP1El   = document.getElementById('badge-p1');
const badgeP2El   = document.getElementById('badge-p2');
const cardP1El    = document.getElementById('card-p1');
const cardP2El    = document.getElementById('card-p2');
const btnInterromper = document.getElementById('btn-interromper');
const btnReiniciar   = document.getElementById('btn-reiniciar');
const overlayFim     = document.getElementById('overlay-fim');
const overlayTitulo  = document.getElementById('overlay-titulo');
const overlaySub     = document.getElementById('overlay-sub');
const overlayIcon    = document.getElementById('overlay-icon');
const btnOverlayReiniciar = document.getElementById('btn-overlay-reiniciar');

//  Entrar na sala
btnEntrar.addEventListener('click', entrar);
inputNome.addEventListener('keydown', e => { if (e.key === 'Enter') entrar(); });

function entrar() {
  const nome = inputNome.value.trim() || 'Jogador';
  formNome.classList.add('oculto');
  statusLobby.classList.remove('oculto');
  socket.emit('entrar', nome);
}

//  Eventos recebidos do servidor

socket.on('voce_e', ({ numero, nome }) => {
  meuNumero = numero;
});

socket.on('aguardando', () => {
  msgLobby.textContent = 'Aguardando o segundo jogador...';
});

socket.on('sala_cheia', () => {
  statusLobby.classList.add('oculto');
  formNome.classList.remove('oculto');
  salaCheia.classList.remove('oculto');
});

socket.on('partida_iniciada', ({ jogo, nomes: ns }) => {
  nomes = ns;
  jogoAtual = jogo;
  telaEntrada.classList.remove('ativa');
  telaJogo.classList.add('ativa');
  configurarBadges();
  renderTudo();
});

socket.on('movimentos_validos', ({ r, c, moves }) => {
  selected = { r, c };
  highlightMoves = moves;
  renderBoard();
});

socket.on('estado_atualizado', ({ jogo }) => {
  jogoAtual = jogo;
  selected = null;
  highlightMoves = [];
  renderTudo();

  if (jogo.gameOver) mostrarFim(jogo);
});

socket.on('movimento_invalido', () => {
  selected = null;
  highlightMoves = [];
  renderBoard();
});

//  Interrupção com consentimento

// Proponente: recebe confirmação de que proposta foi enviada
socket.on('aguardando_resposta_interrupcao', () => {
  mostrarModalInfo('Proposta enviada', 'Aguardando o outro jogador aceitar ou recusar...');
});

// Receptor: recebe a proposta e decide
socket.on('interrupcao_proposta', ({ nome }) => {
  mostrarModalConfirm(
    `${nome} quer interromper`,
    'Se aceitar, o jogador com mais peças será declarado vencedor agora. Aceita?',
    (aceito) => socket.emit('responder_interrupcao', { aceito })
  );
});

// Proponente: recebeu recusa
socket.on('interrupcao_recusada', ({ nome }) => {
  fecharModal();
  mostrarModalInfo('Proposta recusada', `${nome} não aceitou interromper a partida.`);
  setTimeout(fecharModal, 2800);
});

//  Adversário saiu: mostrar botão de voltar
socket.on('adversario_saiu', ({ numero, podeVoltar }) => {
  const nomeAdv = nomes[numero] || `Jogador ${numero}`;
  mostrarModalInfo(
    'Adversário saiu',
    `${nomeAdv} se desconectou da partida.`,
    podeVoltar ? voltarAoLobby : null,
    podeVoltar ? 'Voltar ao início' : null
  );
});

//  Configurar badges "você" / "adversário"
function configurarBadges() {
  nomeP1El.textContent = nomes[1];
  nomeP2El.textContent = nomes[2];

  // Mostrar badge "você" apenas no card correto
  badgeP1El.style.display = meuNumero === 1 ? 'block' : 'none';
  badgeP2El.style.display = meuNumero === 2 ? 'block' : 'none';
}

//  Renderizar tudo
function renderTudo() {
  renderBoard();
  renderStatus();
  renderCounts();
  renderBotoes();
  renderTurnoCards();
}

//  Renderizar tabuleiro
function ownerOf(v)  { return (v===1||v===3)?1:(v===2||v===4)?2:0; }
function isDama(v)   { return v===3||v===4; }
function inBoundsC(r,c){ return r>=0&&r<8&&c>=0&&c<8; }

function renderBoard() {
  boardEl.innerHTML = '';
  if (!jogoAtual) return;
  const { grid, currentPlayer } = jogoAtual;
  const minhaVez = !jogoAtual.gameOver && currentPlayer === meuNumero;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = document.createElement('div');
      cell.classList.add('cell');
      cell.classList.add((r + c) % 2 === 0 ? 'light' : 'dark');

      if (selected && selected.r === r && selected.c === c)
        cell.classList.add('selected');

      const isMove = highlightMoves.find(m => m.toR === r && m.toC === c);
      if (isMove) cell.classList.add('highlight');

      const v = grid[r][c];
      if (v !== 0) {
        const piece = document.createElement('div');
        piece.classList.add('piece', `player${ownerOf(v)}`);
        if (isDama(v)) { piece.classList.add('dama'); piece.innerHTML = '♛'; }
        cell.appendChild(piece);
      }

      // Clique — só na vez do jogador
      cell.addEventListener('click', () => onCellClick(r, c, minhaVez));
      boardEl.appendChild(cell);
    }
  }
}

function onCellClick(r, c, minhaVez) {
  if (!minhaVez || jogoAtual.gameOver) return;
  const v = jogoAtual.grid[r][c];

  // Clicou em destino válido
  const move = highlightMoves.find(m => m.toR === r && m.toC === c);
  if (move && selected) {
    socket.emit('mover', { fromR: selected.r, fromC: selected.c, move });
    selected = null;
    highlightMoves = [];
    return;
  }

  // Clicou na própria peça
  if (ownerOf(v) === meuNumero) {
    socket.emit('pedir_movimentos', { r, c });
    return;
  }

  // Clicou em outro lugar → desselecionar
  selected = null;
  highlightMoves = [];
  renderBoard();
}

//  Status de turno
function renderStatus() {
  if (!jogoAtual) return;
  if (jogoAtual.gameOver) return;
  const p = jogoAtual.currentPlayer;
  const nome = nomes[p] || `Jogador ${p}`;
  statusTurno.textContent = p === meuNumero ? '⚡ Sua vez!' : `⏳ Vez de ${nome}`;
  statusTurno.className = 'status-turno' + (p === meuNumero ? ' minha-vez' : '');
}

//  Contagem de peças
function renderCounts() {
  if (!jogoAtual) return;
  countP1El.textContent = jogoAtual.counts[1];
  countP2El.textContent = jogoAtual.counts[2];
}

//  Destacar card do jogador da vez
function renderTurnoCards() {
  if (!jogoAtual) return;
  const p = jogoAtual.currentPlayer;
  cardP1El.classList.toggle('ativo', p === 1 && !jogoAtual.gameOver);
  cardP2El.classList.toggle('ativo', p === 2 && !jogoAtual.gameOver);
}

//  Botões
function renderBotoes() {
  if (!jogoAtual) return;
  if (jogoAtual.gameOver) {
    btnInterromper.classList.add('oculto');
    btnReiniciar.classList.remove('oculto');
  } else {
    btnInterromper.classList.remove('oculto');
    btnReiniciar.classList.add('oculto');
  }
}

btnInterromper.addEventListener('click', () => {
  if (!jogoAtual || jogoAtual.gameOver) return;
  // Propõe ao servidor em vez de encerrar direto
  mostrarModalConfirm(
    'Interromper partida?',
    'Uma proposta será enviada ao adversário. Se ele aceitar, o jogador com mais peças vence.',
    (confirmou) => { if (confirmou) socket.emit('propor_interrupcao'); }
  );
});

btnReiniciar.addEventListener('click', () => socket.emit('reiniciar'));
btnOverlayReiniciar.addEventListener('click', () => {
  overlayFim.classList.add('oculto');
  socket.emit('reiniciar');
});

//  Overlay de fim de jogo
function mostrarFim(jogo) {
  fecharModal();
  const w = jogo.winner;
  if (w === 0) {
    overlayIcon.textContent   = '🤝';
    overlayTitulo.textContent = 'Empate!';
    overlaySub.textContent    = 'As duas equipes têm o mesmo número de peças.';
  } else {
    const nome = nomes[w] || `Jogador ${w}`;
    overlayIcon.textContent   = w === meuNumero ? '🏆' : '😔';
    overlayTitulo.textContent = w === meuNumero ? 'Você venceu!' : `${nome} venceu!`;
    overlaySub.textContent    = `${nomes[1]}: ${jogo.counts[1]} peças  ·  ${nomes[2]}: ${jogo.counts[2]} peças`;
  }
  overlayFim.classList.remove('oculto');
}

//  Voltar ao lobby (recarrega a página)
function voltarAoLobby() {
  location.reload();
}

//  Sistema de modal genérico (substitui confirm/alert nativos)
let modalEl = null;

function criarModal() {
  if (modalEl) return;
  modalEl = document.createElement('div');
  modalEl.id = 'modal-overlay';
  modalEl.innerHTML = `
    <div class="modal-card">
      <div class="modal-titulo" id="modal-titulo"></div>
      <div class="modal-msg"    id="modal-msg"></div>
      <div class="modal-btns"   id="modal-btns"></div>
    </div>`;
  document.body.appendChild(modalEl);

  // Estilos injetados dinamicamente para não precisar alterar o CSS
  const s = document.createElement('style');
  s.textContent = `
    #modal-overlay {
      position:fixed;inset:0;background:rgba(10,6,4,.82);
      display:flex;align-items:center;justify-content:center;
      z-index:200;backdrop-filter:blur(4px);
    }
    .modal-card {
      background:var(--panel);border:1px solid var(--border);
      border-radius:16px;padding:36px 32px;
      max-width:360px;width:90%;display:flex;
      flex-direction:column;align-items:center;gap:12px;text-align:center;
    }
    .modal-titulo { font-family:'Syne',sans-serif;font-weight:700;font-size:1.2rem;color:var(--accent); }
    .modal-msg    { color:var(--muted);font-size:.9rem;line-height:1.5; }
    .modal-btns   { display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:4px; }
    .modal-btns button { padding:9px 22px;border-radius:8px;border:none;
      font-family:'DM Sans',sans-serif;font-size:.9rem;font-weight:500;cursor:pointer; }
    .modal-btns .btn-ok  { background:var(--accent);color:#1c1410; }
    .modal-btns .btn-nao { background:transparent;border:1px solid rgba(232,160,32,.35);color:var(--muted); }
    .modal-btns .btn-nao:hover { color:var(--text);border-color:var(--accent); }
  `;
  document.head.appendChild(s);
}

function mostrarModalConfirm(titulo, msg, callback) {
  criarModal();
  document.getElementById('modal-titulo').textContent = titulo;
  document.getElementById('modal-msg').textContent    = msg;
  const btns = document.getElementById('modal-btns');
  btns.innerHTML = '';

  const sim = document.createElement('button');
  sim.className = 'btn-ok'; sim.textContent = 'Sim, interromper';
  sim.onclick = () => { fecharModal(); callback(true); };

  const nao = document.createElement('button');
  nao.className = 'btn-nao'; nao.textContent = 'Cancelar';
  nao.onclick = () => { fecharModal(); callback(false); };

  btns.appendChild(sim);
  btns.appendChild(nao);
  modalEl.style.display = 'flex';
}

function mostrarModalInfo(titulo, msg, acaoBotao = null, labelBotao = 'OK') {
  criarModal();
  document.getElementById('modal-titulo').textContent = titulo;
  document.getElementById('modal-msg').textContent    = msg;
  const btns = document.getElementById('modal-btns');
  btns.innerHTML = '';

  const ok = document.createElement('button');
  ok.className = 'btn-ok'; ok.textContent = labelBotao;
  ok.onclick = () => {
    fecharModal();
    if (acaoBotao) acaoBotao();
  };
  btns.appendChild(ok);
  modalEl.style.display = 'flex';
}

function fecharModal() {
  if (modalEl) modalEl.style.display = 'none';
}