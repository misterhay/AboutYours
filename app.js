const API_URL = 'https://script.google.com/macros/s/AKfycbyVEEnH4DV_xqeLsEjy4xA89E2qO3L_6o2X_Nn8v75J86Zo0iVS1gyTGCOow2GSlbc/exec';

let state = {
  gameCode: '',
  playerName: '',
  isLeader: false,
  pollTimer: null,
  lastTurnKey: '',
  currentWord: '',
  wordHidden: false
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
  btnNewWord: document.getElementById('btn-new-word'),
  btnReset: document.getElementById('btn-reset'),
  roleGuesser: document.getElementById('role-guesser'),
  roleChooser: document.getElementById('role-chooser'),
  viewChooserPick: document.getElementById('view-chooser-pick'),
  viewChooserActive: document.getElementById('view-chooser-active'),
  btnWordA: document.getElementById('btn-word-a'),
  btnWordB: document.getElementById('btn-word-b'),
  btnNextWords: document.getElementById('btn-next-words'),
  chooserStatus: document.getElementById('chooser-status'),
  chooserError: document.getElementById('chooser-error'),
  chooserWordDisplay: document.getElementById('chooser-word-display'),
  btnReadChooser: document.getElementById('btn-read-chooser'),
  btnToggleChooserWord: document.getElementById('btn-toggle-chooser-word'),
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
  btnTogglePlayerWord: document.getElementById('btn-toggle-player-word'),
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

function setButtonLoading(btn, isLoading, loadingText) {
  if (!btn) return;
  if (isLoading) {
    if (!btn.dataset.originalText) {
      btn.dataset.originalText = btn.textContent;
    }
    btn.disabled = true;
    btn.classList.add('loading');
    btn.setAttribute('aria-busy', 'true');
    if (loadingText) btn.textContent = loadingText;
  } else {
    btn.disabled = false;
    btn.classList.remove('loading');
    btn.removeAttribute('aria-busy');
    if (btn.dataset.originalText) {
      btn.textContent = btn.dataset.originalText;
      delete btn.dataset.originalText;
    }
  }
}

let activeUtterance = null;
let speakDelayTimer = null;
let cachedVoices = [];

function refreshVoices() {
  if (!('speechSynthesis' in window)) return;
  const voices = window.speechSynthesis.getVoices();
  if (voices && voices.length > 0) cachedVoices = voices;
}

if ('speechSynthesis' in window) {
  refreshVoices();
  if ('onvoiceschanged' in window.speechSynthesis) {
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
  }
}

function getPreferredVoice() {
  if (cachedVoices.length === 0) refreshVoices();
  const isEnglish = (v) => v.lang && v.lang.toLowerCase().startsWith('en');
  return (
    cachedVoices.find((v) => isEnglish(v) && v.localService) ||
    cachedVoices.find(isEnglish) ||
    cachedVoices[0] ||
    null
  );
}

function speakWord(word) {
  if (!word || !('speechSynthesis' in window)) return;

  const synth = window.speechSynthesis;
  if (speakDelayTimer) {
    clearTimeout(speakDelayTimer);
    speakDelayTimer = null;
  }

  const doSpeak = () => {
    const utter = new SpeechSynthesisUtterance(String(word));
    const voice = getPreferredVoice();
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = 'en-US';
    }
    utter.rate = 0.9;
    utter.volume = 1;
    utter.onend = () => {
      if (activeUtterance === utter) activeUtterance = null;
    };
    utter.onerror = (err) => {
      if (activeUtterance === utter) activeUtterance = null;
      console.warn('Speech synthesis error:', err.error);
    };

    activeUtterance = utter;
    if (synth.paused) synth.resume();
    synth.speak(utter);
  };

  // Avoid Chromium's cancel()+speak() race that swallows audio on Windows
  if (synth.speaking || synth.pending) {
    synth.cancel();
    speakDelayTimer = setTimeout(() => {
      speakDelayTimer = null;
      doSpeak();
    }, 60);
  } else {
    // Call synchronously inside click handler so iOS Safari allows playback
    doSpeak();
  }
}

const STORAGE_KEYS = {
  gameCode: 'aboutYours.gameCode',
  playerName: 'aboutYours.playerName'
};

function loadSavedJoinInfo() {
  try {
    const savedCode = localStorage.getItem(STORAGE_KEYS.gameCode);
    const savedName = localStorage.getItem(STORAGE_KEYS.playerName);
    if (savedCode) els.inputCode.value = savedCode;
    if (savedName) els.inputName.value = savedName;
  } catch (err) {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

function saveJoinInfo(gameCode, playerName) {
  try {
    localStorage.setItem(STORAGE_KEYS.gameCode, gameCode);
    localStorage.setItem(STORAGE_KEYS.playerName, playerName);
  } catch (err) {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

function clearSavedName() {
  try {
    localStorage.removeItem(STORAGE_KEYS.playerName);
  } catch (err) {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

loadSavedJoinInfo();

// Tap name in header to clear it and return to join screen
els.displayName.addEventListener('click', () => {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }

  clearSavedName();
  els.inputName.value = '';
  els.joinError.textContent = '';
  setButtonLoading(els.btnJoin, false);

  state.playerName = '';
  state.isLeader = false;
  state.lastTurnKey = '';
  state.currentWord = '';
  state.wordHidden = false;

  els.roomBadge.classList.add('hidden');
  els.lobbyScreen.classList.add('hidden');
  els.gameScreen.classList.add('hidden');
  els.scoreboardScreen.classList.add('hidden');
  els.joinScreen.classList.remove('hidden');
  els.inputName.focus();
});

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

  setButtonLoading(els.btnJoin, true, 'Joining...');
  els.joinError.textContent = '';

  try {
    const data = await apiCall({ action: 'join', gameCode, name });
    if (data.error) {
      els.joinError.textContent = data.error;
      return;
    }
    state.gameCode = gameCode;
    state.playerName = name;
    saveJoinInfo(gameCode, name);
    els.displayCode.textContent = gameCode;
    els.displayName.textContent = name;
    els.roomBadge.classList.remove('hidden');
    els.joinScreen.classList.add('hidden');
    els.scoreboardScreen.classList.remove('hidden');

    renderGame(data);
    state.pollTimer = setInterval(pollState, 2500);
  } catch (err) {
    els.joinError.textContent = 'Could not connect to server.';
  } finally {
    setButtonLoading(els.btnJoin, false);
  }
});

els.btnStart.addEventListener('click', async () => {
  setButtonLoading(els.btnStart, true, 'Starting...');
  try {
    const data = await apiCall({ action: 'start', gameCode: state.gameCode });
    if (!data.error) renderGame(data);
  } catch (err) {
    // Allow retry if request fails
  } finally {
    setButtonLoading(els.btnStart, false);
  }
});

els.btnWordA.addEventListener('click', () => chooseWord(els.btnWordA));
els.btnWordB.addEventListener('click', () => chooseWord(els.btnWordB));

async function chooseWord(selectedBtn) {
  const word = selectedBtn.textContent;
  const otherBtn = selectedBtn === els.btnWordA ? els.btnWordB : els.btnWordA;

  els.btnWordA.disabled = true;
  els.btnWordB.disabled = true;
  els.btnNextWords.disabled = true;
  selectedBtn.classList.add('selected');
  otherBtn.classList.add('dimmed');
  els.chooserError.textContent = '';
  els.chooserStatus.textContent = `Submitting "${word}"...`;
  els.chooserStatus.classList.remove('hidden');

  try {
    const data = await apiCall({ action: 'chooseWord', gameCode: state.gameCode, word });
    if (data.error) {
      els.chooserError.textContent = data.error;
    } else {
      renderGame(data);
    }
  } catch (err) {
    els.chooserError.textContent = 'Could not connect to server.';
  } finally {
    selectedBtn.classList.remove('selected');
    otherBtn.classList.remove('dimmed');
    els.chooserStatus.textContent = '';
    els.chooserStatus.classList.add('hidden');
    els.btnWordA.disabled = false;
    els.btnWordB.disabled = false;
    els.btnNextWords.disabled = false;
  }
}

els.btnNextWords.addEventListener('click', async () => {
  els.btnWordA.disabled = true;
  els.btnWordB.disabled = true;
  setButtonLoading(els.btnNextWords, true, 'Loading next two...');
  els.chooserError.textContent = '';
  try {
    const data = await apiCall({ action: 'nextWords', gameCode: state.gameCode });
    if (data.error) {
      els.chooserError.textContent = data.error;
    } else {
      renderGame(data);
    }
  } catch (err) {
    els.chooserError.textContent = 'Could not connect to server.';
  } finally {
    els.btnWordA.disabled = false;
    els.btnWordB.disabled = false;
    setButtonLoading(els.btnNextWords, false);
  }
});

let readArmTimer = null;

function disarmReadButtons() {
  if (readArmTimer) {
    clearTimeout(readArmTimer);
    readArmTimer = null;
  }
  els.btnReadChooser.classList.remove('armed');
  els.btnReadPlayer.classList.remove('armed');
  delete els.btnReadChooser.dataset.armed;
  delete els.btnReadPlayer.dataset.armed;
}

function handleReadClick(btn) {
  if (btn.dataset.armed === 'true') {
    disarmReadButtons();
    speakWord(state.currentWord);
    return;
  }

  disarmReadButtons();
  btn.dataset.armed = 'true';
  btn.classList.add('armed');
  readArmTimer = setTimeout(disarmReadButtons, 3000);
}

function applyWordVisibility() {
  const display = state.wordHidden ? '••••••' : state.currentWord;
  const label = state.wordHidden ? 'Show word' : 'Hide word';

  if (state.wordHidden) disarmReadButtons();

  els.chooserWordDisplay.textContent = display;
  els.chooserWordDisplay.classList.toggle('word-hidden', state.wordHidden);
  els.btnReadChooser.classList.toggle('hidden', state.wordHidden);
  els.btnToggleChooserWord.textContent = label;

  els.playerWordDisplay.textContent = display;
  els.playerWordDisplay.classList.toggle('word-hidden', state.wordHidden);
  els.btnReadPlayer.classList.toggle('hidden', state.wordHidden);
  els.btnTogglePlayerWord.textContent = label;
}

function toggleWordVisibility() {
  state.wordHidden = !state.wordHidden;
  applyWordVisibility();
}

els.btnReadChooser.addEventListener('click', () => handleReadClick(els.btnReadChooser));
els.btnReadPlayer.addEventListener('click', () => handleReadClick(els.btnReadPlayer));
els.btnToggleChooserWord.addEventListener('click', toggleWordVisibility);
els.btnTogglePlayerWord.addEventListener('click', toggleWordVisibility);

// Auto-insert "• " bullet points in guesser notes
const BULLET = '• ';

function autoResizeNotes() {
  els.guesserNotes.style.height = 'auto';
  const borderHeight = els.guesserNotes.offsetHeight - els.guesserNotes.clientHeight;
  els.guesserNotes.style.height = `${els.guesserNotes.scrollHeight + borderHeight}px`;
}

els.guesserNotes.addEventListener('focus', () => {
  if (els.guesserNotes.value === '') {
    els.guesserNotes.value = BULLET;
    els.guesserNotes.setSelectionRange(BULLET.length, BULLET.length);
  }
  autoResizeNotes();
});

els.guesserNotes.addEventListener('blur', () => {
  if (els.guesserNotes.value.trim() === '•') {
    els.guesserNotes.value = '';
    autoResizeNotes();
  }
});

els.guesserNotes.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    const start = els.guesserNotes.selectionStart;
    const end = els.guesserNotes.selectionEnd;
    const val = els.guesserNotes.value;
    const insert = '\n' + BULLET;
    els.guesserNotes.value = val.slice(0, start) + insert + val.slice(end);
    const caret = start + insert.length;
    els.guesserNotes.setSelectionRange(caret, caret);
    autoResizeNotes();
  }
});

els.guesserNotes.addEventListener('input', (e) => {
  if (e.inputType === 'insertLineBreak' || e.data === '\n') {
    const pos = els.guesserNotes.selectionStart;
    const val = els.guesserNotes.value;
    if (pos > 0 && val[pos - 1] === '\n') {
      els.guesserNotes.value = val.slice(0, pos) + BULLET + val.slice(pos);
      const caret = pos + BULLET.length;
      els.guesserNotes.setSelectionRange(caret, caret);
    }
  }
  autoResizeNotes();
});

els.btnTheyGuessed.addEventListener('click', () => {
  els.btnTheyGuessed.classList.add('hidden');
  els.cluesInputArea.classList.remove('hidden');
  els.inputClues.focus();
});

els.btnSubmitClues.addEventListener('click', async () => {
  const clues = parseInt(els.inputClues.value, 10) || 0;
  setButtonLoading(els.btnSubmitClues, true, 'Submitting...');
  try {
    const data = await apiCall({ action: 'guessed', gameCode: state.gameCode, clues });
    if (!data.error) {
      els.cluesInputArea.classList.add('hidden');
      els.btnTheyGuessed.classList.remove('hidden');
      els.inputClues.value = '';
      renderGame(data);
    }
  } catch (err) {
    // Allow retry if request fails
  } finally {
    setButtonLoading(els.btnSubmitClues, false);
  }
});

els.btnNewWord.addEventListener('click', async () => {
  if (!confirm('Pick a new word for this turn?')) return;
  setButtonLoading(els.btnNewWord, true, 'Loading...');
  try {
    const data = await apiCall({ action: 'newWord', gameCode: state.gameCode });
    if (data.error) {
      alert(data.error);
    } else {
      renderGame(data);
    }
  } catch (err) {
    alert('Could not connect to server.');
  } finally {
    setButtonLoading(els.btnNewWord, false);
  }
});

els.btnReset.addEventListener('click', async () => {
  if (!confirm('Reset all scores and return to the lobby?')) return;
  setButtonLoading(els.btnReset, true, 'Resetting...');
  try {
    const data = await apiCall({ action: 'reset', gameCode: state.gameCode });
    if (!data.error) renderGame(data);
  } catch (err) {
    // Allow retry if request fails
  } finally {
    setButtonLoading(els.btnReset, false);
  }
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
  els.btnNewWord.classList.toggle('hidden', !state.isLeader || data.status === 'LOBBY');

  // Update Scoreboard (sorted golf-style: lowest first)
  const sortedScores = [...data.players].sort((a, b) => a.score - b.score);
  els.scoreTableBody.innerHTML = sortedScores
    .map(p => `<tr><td>${p.name}${p.isLeader ? ' ★' : ''}</td><td>${p.turns ?? 0}</td><td>${p.score}</td></tr>`)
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

async function savePlayerOrder() {
  const order = Array.from(els.playerList.children).map(li => li.dataset.name);
  try {
    await apiCall({ action: 'reorder', gameCode: state.gameCode, order });
  } catch (err) {
    // Next poll will resync order if save fails
  }
}

function updateReorderButtons() {
  const items = Array.from(els.playerList.children);
  items.forEach((li, index) => {
    const upBtn = li.querySelector('.btn-move-up');
    const downBtn = li.querySelector('.btn-move-down');
    if (upBtn) upBtn.disabled = index === 0;
    if (downBtn) downBtn.disabled = index === items.length - 1;
  });
}

els.playerList.addEventListener('click', async (e) => {
  if (!state.isLeader) return;
  const btn = e.target.closest('.btn-move');
  if (!btn || btn.disabled) return;

  const li = btn.closest('li');
  if (!li) return;

  if (btn.classList.contains('btn-move-up') && li.previousElementSibling) {
    els.playerList.insertBefore(li, li.previousElementSibling);
  } else if (btn.classList.contains('btn-move-down') && li.nextElementSibling) {
    els.playerList.insertBefore(li.nextElementSibling, li);
  } else {
    return;
  }

  updateReorderButtons();
  await savePlayerOrder();
});

// Built-in pointer drag-and-drop reordering (mouse + touch)
let dragItem = null;
let dragStartOrder = '';

els.playerList.addEventListener('pointerdown', (e) => {
  if (!state.isLeader || e.button > 0) return;
  if (e.target.closest('.btn-move')) return;
  if (e.pointerType === 'touch' && !e.target.closest('.drag-handle')) return;

  const li = e.target.closest('li');
  if (!li || li.parentElement !== els.playerList) return;

  dragItem = li;
  dragStartOrder = JSON.stringify(Array.from(els.playerList.children).map(el => el.dataset.name));
  dragItem.classList.add('dragging');
  els.playerList.setPointerCapture(e.pointerId);
});

els.playerList.addEventListener('pointermove', (e) => {
  if (!dragItem) return;

  const siblings = Array.from(els.playerList.children).filter(el => el !== dragItem);
  for (const sib of siblings) {
    const rect = sib.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    if (e.clientY < midY) {
      if (sib.previousElementSibling !== dragItem) {
        els.playerList.insertBefore(dragItem, sib);
      }
      return;
    }
  }
  if (els.playerList.lastElementChild !== dragItem) {
    els.playerList.appendChild(dragItem);
  }
});

async function finishDrag(e) {
  if (!dragItem) return;
  dragItem.classList.remove('dragging');
  if (e && els.playerList.hasPointerCapture(e.pointerId)) {
    els.playerList.releasePointerCapture(e.pointerId);
  }
  dragItem = null;

  const endOrder = JSON.stringify(Array.from(els.playerList.children).map(el => el.dataset.name));
  updateReorderButtons();
  if (endOrder !== dragStartOrder) {
    await savePlayerOrder();
  }
}

els.playerList.addEventListener('pointerup', finishDrag);
els.playerList.addEventListener('pointercancel', finishDrag);

function renderLobby(data) {
  els.lobbyInstructions.textContent = state.isLeader
    ? 'Use the arrows or drag players into turn order, then start the game!'
    : 'Waiting for the game leader to start...';
  els.btnStart.classList.toggle('hidden', !state.isLeader);

  const currentNames = Array.from(els.playerList.children).map(li => li.dataset.name);
  const incomingNames = data.players.map(p => p.name);
  const leaderFlag = String(state.isLeader);

  if (!dragItem && (JSON.stringify(currentNames) !== JSON.stringify(incomingNames) || els.playerList.dataset.leader !== leaderFlag)) {
    els.playerList.dataset.leader = leaderFlag;
    els.playerList.innerHTML = data.players
      .map(p => `<li data-name="${p.name}"><span>${p.name}${p.isLeader ? ' ★' : ''}</span>${state.isLeader ? '<div class="player-actions"><button type="button" class="btn-move btn-move-up" aria-label="Move up" title="Move up">▲</button><button type="button" class="btn-move btn-move-down" aria-label="Move down" title="Move down">▼</button><span class="drag-handle" aria-hidden="true">☰</span></div>' : ''}</li>`)
      .join('');
    updateReorderButtons();
  }

  els.playerList.classList.toggle('sortable', state.isLeader);
}

function renderPlay(data) {
  const isGuesser = data.guesserName.toLowerCase() === state.playerName.toLowerCase();
  const isChooser = data.chooserName.toLowerCase() === state.playerName.toLowerCase();

  els.roleGuesser.textContent = data.guesserName;
  els.roleChooser.textContent = data.chooserName;

  // Reset notes when a new turn begins
  const turnKey = `${data.guesserIndex}-${data.wordA}`;
  const turnChanged = state.lastTurnKey !== turnKey;
  if (turnChanged) {
    state.lastTurnKey = turnKey;
    els.guesserNotes.value = '';
    els.cluesInputArea.classList.add('hidden');
    els.btnTheyGuessed.classList.remove('hidden');
    els.inputClues.value = '';
    els.chooserError.textContent = '';
    els.chooserStatus.textContent = '';
    els.chooserStatus.classList.add('hidden');
    state.wordHidden = false;
    disarmReadButtons();
  }

  state.currentWord = data.chosenWord || '';

  const wasGuesserHidden = els.viewGuesser.classList.contains('hidden');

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
      applyWordVisibility();
    }
  } else if (isGuesser) {
    els.viewGuesser.classList.remove('hidden');
    els.guesserStatus.textContent = data.status === 'CHOOSING'
      ? `Waiting for ${data.chooserName} to choose a word...`
      : 'The word has been chosen! Ask "Tell me about yours."';
    if (wasGuesserHidden || turnChanged) autoResizeNotes();
  } else {
    els.viewPlayer.classList.remove('hidden');
    if (data.status === 'CHOOSING') {
      els.playerWaiting.classList.remove('hidden');
      els.playerWordArea.classList.add('hidden');
      els.playerWaiting.textContent = `Waiting for ${data.chooserName} to pick a word...`;
    } else {
      els.playerWaiting.classList.add('hidden');
      els.playerWordArea.classList.remove('hidden');
      applyWordVisibility();
    }
  }
}