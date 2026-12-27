const API_URL = 'https://script.google.com/macros/s/AKfycbyVEEnH4DV_xqeLsEjy4xA89E2qO3L_6o2X_Nn8v75J86Zo0iVS1gyTGCOow2GSlbc/exec';

let state = {
  gameCode: '',
  playerName: '',
  isLeader: false,
  pollTimer: null,
  lastTurnKey: '',
  sortable: null
};

// Elements
const els = {
  roomBadge: document.getElementById('room-badge'),
  displayCode: document.getElementById('display-code'),
  displayName: document.getElementById('display-name'),
  joinScreen: document.getElementById('join-screen'),
  lobbyScreen: document.getElementById('lobby-screen'),
  gameScreen: document.getElementById('game-screen'),
  scoreboardScreen: document.getElementById('scoreboard-screen'),
  inputCode: document.getElementById('input-code'),
  inputName: document.getElementById('input-name'),
  btnJoin: document.getElementById('btn-join'),
  joinError: document.getElementById('join-error'),
  lobbyInstructions: document.getElementById('lobby-instructions'),
  playerList: document.getElementById('player-list'),
  btnStart: document.getElementById('btn-start'),
  btnReset: document.getElementById('btn-reset'),
  roleGuesser: document.getElementById('role-guesser'),
  roleChooser: document.getElementById('role-chooser'),
  viewChooserPick: document.getElementById('view-chooser-pick'),
  viewChooserActive: document.getElementById('view-chooser-active'),
  btnWordA: document.getElementById('btn-word-a'),
  btnWordB: document.getElementById('btn-word-b'),
  chooserWordDisplay: document.getElementById('chooser-word-display'),
  btnReadChooser: document.getElementById('btn-read-chooser'),
  btnTheyGuessed: document.getElementById('btn-they-guessed'),
  cluesInputArea: document.getElementById('clues-input-area'),
  inputClues: document.getElementById('input-clues'),
  btnSubmitClues: document.getElementById('btn-submit-clues'),
  viewGuesser: document.getElementById('view-guesser'),
  guesserStatus: document.getElementById('guesser-status'),
  guesserNotes: document.getElementById('guesser-notes'),
  viewPlayer: document.getElementById('view-player'),
  playerWaiting: document.getElementById('player-waiting'),
  playerWordArea: document.getElementById('player-word-area'),
  playerWordDisplay: document.getElementById('player-word-display'),
  btnReadPlayer: document.getElementById('btn-read-player'),
  scoreTableBody: document.querySelector('#score-table tbody')
};

// Using text/plain avoids CORS preflight issues with Google Apps Script
async function apiCall(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

function speakWord(word) {
  if (!word || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(word);
  utter.rate = 0.9;
  window.speechSynthesis.speak(utter);
}

// Event Listeners
els.btnJoin.addEventListener('click', async () => {
  const gameCode = els.inputCode.value.trim().toUpperCase();
  const name = els.inputName.value.trim();

  if (gameCode.length !== 4) {
    els.joinError.textContent = 'Please enter a 4-character game code.';
    return;
  }
  if (!name) {
    els.joinError.textContent = 'Please enter your name.';
    return;
  }

  els.btnJoin.disabled = true;
  els.joinError.textContent = '';

  try {
    const data = await apiCall({ action: 'join', gameCode, name });
    if (data.error) {
      els.joinError.textContent = data.error;
      els.btnJoin.disabled = false;
      return;
    }
    state.gameCode = gameCode;
    state.playerName = name;
    els.displayCode.textContent = gameCode;
    els.displayName.textContent = name;
    els.roomBadge.classList.remove('hidden');
    els.joinScreen.classList.add('hidden');
    els.scoreboardScreen.classList.remove('hidden');

    renderGame(data);
    state.pollTimer = setInterval(pollState, 2500);
  } catch (err) {
    els.joinError.textContent = 'Could not connect to server.';
    els.btnJoin.disabled = false;
  }
});

els.btnStart.addEventListener('click', async () => {
  els.btnStart.disabled = true;
  const data = await apiCall({ action: 'start', gameCode: state.gameCode });
  renderGame(data);
  els.btnStart.disabled = false;
});

els.btnWordA.addEventListener('click', () => chooseWord(els.btnWordA.textContent));
els.btnWordB.addEventListener('click', () => chooseWord(els.btnWordB.textContent));

async function chooseWord(word) {
  els.btnWordA.disabled = true;
  els.btnWordB.disabled = true;
  const data = await apiCall({ action: 'chooseWord', gameCode: state.gameCode, word });
  renderGame(data);
  els.btnWordA.disabled = false;
  els.btnWordB.disabled = false;
}

els.btnReadChooser.addEventListener('click', () => speakWord(els.chooserWordDisplay.textContent));
els.btnReadPlayer.addEventListener('click', () => speakWord(els.playerWordDisplay.textContent));

els.btnTheyGuessed.addEventListener('click', () => {
  els.btnTheyGuessed.classList.add('hidden');
  els.cluesInputArea.classList.remove('hidden');
  els.inputClues.focus();
});

els.btnSubmitClues.addEventListener('click', async () => {
  const clues = parseInt(els.inputClues.value, 10) || 0;
  els.btnSubmitClues.disabled = true;
  const data = await apiCall({ action: 'guessed', gameCode: state.gameCode, clues });
  els.cluesInputArea.classList.add('hidden');
  els.btnTheyGuessed.classList.remove('hidden');
  els.inputClues.value = 1;
  renderGame(data);
  els.btnSubmitClues.disabled = false;
});

els.btnReset.addEventListener('click', async () => {
  if (!confirm('Reset all scores and return to the lobby?')) return;
  const data = await apiCall({ action: 'reset', gameCode: state.gameCode });
  renderGame(data);
});

async function pollState() {
  try {
    const data = await apiCall({ action: 'state', gameCode: state.gameCode });
    if (!data.error) renderGame(data);
  } catch (err) {
    // Silently retry on next interval
  }
}

function renderGame(data) {
  const me = data.players.find(p => p.name.toLowerCase() === state.playerName.toLowerCase());
  state.isLeader = me ? me.isLeader : false;

  els.btnReset.classList.toggle('hidden', !state.isLeader);

  // Update Scoreboard (sorted golf-style: lowest first)
  const sortedScores = [...data.players].sort((a, b) => a.score - b.score);
  els.scoreTableBody.innerHTML = sortedScores
    .map(p => `<tr><td>${p.name}${p.isLeader ? ' ★' : ''}</td><td>${p.score}</td></tr>`)
    .join('');

  if (data.status === 'LOBBY') {
    els.lobbyScreen.classList.remove('hidden');
    els.gameScreen.classList.add('hidden');
    renderLobby(data);
  } else {
    els.lobbyScreen.classList.add('hidden');
    els.gameScreen.classList.remove('hidden');
    renderPlay(data);
  }
}

function renderLobby(data) {
  els.lobbyInstructions.textContent = state.isLeader
    ? 'Drag players into turn order, then start the game!'
    : 'Waiting for the game leader to start...';
  els.btnStart.classList.toggle('hidden', !state.isLeader);

  const currentNames = Array.from(els.playerList.children).map(li => li.dataset.name);
  const incomingNames = data.players.map(p => p.name);

  if (JSON.stringify(currentNames) !== JSON.stringify(incomingNames)) {
    els.playerList.innerHTML = data.players
      .map(p => `<li data-name="${p.name}"><span>${p.name}${p.isLeader ? ' ★' : ''}</span>${state.isLeader ? '<span>☰</span>' : ''}</li>`)
      .join('');
  }

  els.playerList.classList.toggle('sortable', state.isLeader);

  if (state.isLeader && !state.sortable) {
    state.sortable = new Sortable(els.playerList, {
      animation: 150,
      onEnd: async () => {
        const order = Array.from(els.playerList.children).map(li => li.dataset.name);
        await apiCall({ action: 'reorder', gameCode: state.gameCode, order });
      }
    });
  }
}

function renderPlay(data) {
  const isGuesser = data.guesserName.toLowerCase() === state.playerName.toLowerCase();
  const isChooser = data.chooserName.toLowerCase() === state.playerName.toLowerCase();

  els.roleGuesser.textContent = data.guesserName;
  els.roleChooser.textContent = data.chooserName;

  // Reset notes when a new turn begins
  const turnKey = `${data.guesserIndex}-${data.wordA}`;
  if (state.lastTurnKey !== turnKey) {
    state.lastTurnKey = turnKey;
    els.guesserNotes.value = '';
    els.cluesInputArea.classList.add('hidden');
    els.btnTheyGuessed.classList.remove('hidden');
  }

  els.viewChooserPick.classList.add('hidden');
  els.viewChooserActive.classList.add('hidden');
  els.viewGuesser.classList.add('hidden');
  els.viewPlayer.classList.add('hidden');

  if (isChooser) {
    if (data.status === 'CHOOSING') {
      els.viewChooserPick.classList.remove('hidden');
      els.btnWordA.textContent = data.wordA;
      els.btnWordB.textContent = data.wordB;
    } else {
      els.viewChooserActive.classList.remove('hidden');
      els.chooserWordDisplay.textContent = data.chosenWord;
    }
  } else if (isGuesser) {
    els.viewGuesser.classList.remove('hidden');
    els.guesserStatus.textContent = data.status === 'CHOOSING'
      ? `Waiting for ${data.chooserName} to choose a word...`
      : 'The word has been chosen! Ask "Tell me about yours."';
  } else {
    els.viewPlayer.classList.remove('hidden');
    if (data.status === 'CHOOSING') {
      els.playerWaiting.classList.remove('hidden');
      els.playerWordArea.classList.add('hidden');
      els.playerWaiting.textContent = `Waiting for ${data.chooserName} to pick a word...`;
    } else {
      els.playerWaiting.classList.add('hidden');
      els.playerWordArea.classList.remove('hidden');
      els.playerWordDisplay.textContent = data.chosenWord;
    }
  }
}