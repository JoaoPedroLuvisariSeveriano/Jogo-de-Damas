# ♟ Jogo de Damas Online

Jogo de damas para 2 jogadores em tempo real via navegador.
Usa Node.js + Socket.IO. Sem banco de dados.

---

## Apresentação

- Link: https://prezi.com/view/NC3brSiykp3TW2fplSja/?referral_token=ODZ4iOlnB3FN

---

## Pré-requisitos

- [Node.js](https://nodejs.org/) versão 16 ou superior

---

## Como rodar

### 1. Instalar dependências (só na primeira vez)

```bash
cd damas-online
npm install
```

### 2. Iniciar o servidor

```bash
npm start
```

Você verá:

```
✔ Servidor rodando em http://localhost:3000
```

### 3. Conectar os jogadores

- O professor e o aluno devem estar na **mesma rede** (Wi-Fi da sala de aula).
- Descubra o IP da máquina que está rodando o servidor:
  - **Windows:** abra o Prompt e digite `ipconfig` → procure "Endereço IPv4"
  - **Mac/Linux:** no terminal, `ifconfig` ou `ip addr`
- Os dois jogadores acessam no navegador:

```
http://IP-DA-MAQUINA:3000
```

Exemplo: `http://192.168.1.10:3000`

---

## Regras implementadas

- Movimentos diagonais apenas nas casas escuras
- Captura obrigatória (se puder capturar, deve capturar)
- Captura em sequência (múltiplos saltos no mesmo turno)
- Promoção a Dama ♛ ao chegar na última fileira
- Dama se move em qualquer diagonal
- Fim de jogo: sem peças ou sem movimentos possíveis
- Interrupção: vencedor é quem tiver mais peças

---

## Estrutura do projeto

```
damas-online/
├── server.js          ← servidor Node.js (lógica + Socket.IO)
├── package.json
└── public/            ← arquivos servidos ao navegador
    ├── index.html
    ├── css/
    │   └── style.css
    └── js/
        └── client.js  ← interface + comunicação com servidor
```

---

## Como funciona a conexão

1. Primeiro jogador entra → aguarda na sala
2. Segundo jogador entra → partida inicia automaticamente
3. Sala fica **travada**: nenhum terceiro consegue entrar
4. Se um jogador sair, o outro é avisado e a sala é liberada para nova partida
