const app = document.getElementById('app');

const STORAGE_KEY = 'kinCardSortSessions';
let data = null;
let screen = 'home';
let chosenDeckId = null;
let participant = null;
let cardIndex = 0;
let responses = {};
let selected = [];
let ranking = [];
let sessionSaved = false;

const escapeHtml = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

const deck = () => data.decks.find(d => d.id === chosenDeckId);
const cardById = id => data.decks.flatMap(d => d.cards).find(c => c.id === id);

function getSessions() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSessions(sessions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function normalizedParticipant(session) {
  const p = session.participant || {};
  const legacy = session.participantId || session.participantSessionId || '';
  return {
    name: p.name || session.participantName || '',
    participantId: p.participantId || legacy || ''
  };
}

function participantKey(p) {
  if (p.participantId) return `id:${p.participantId.trim().toLowerCase()}`;
  return `name:${(p.name || '').trim().toLowerCase()}`;
}

function previousParticipants() {
  const map = new Map();
  getSessions().forEach(session => {
    const p = normalizedParticipant(session);
    if (!p.participantId && !p.name) return;
    const key = participantKey(p);
    if (!map.has(key)) map.set(key, p);
    else {
      const existing = map.get(key);
      map.set(key, {
        name: existing.name || p.name,
        participantId: existing.participantId || p.participantId
      });
    }
  });
  return [...map.values()].sort((a, b) =>
    (a.name || a.participantId).localeCompare(b.name || b.participantId)
  );
}

function speak(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}

function shell(content, { compact = false } = {}) {
  app.innerHTML = `
    <div class="app-shell ${compact ? 'compact-shell' : ''}">
      <header class="topbar">
        <button class="brand-button" data-action="home" aria-label="Go to home">
          <span class="brand-mark" aria-hidden="true">K</span>
          <span>Card Sort</span>
        </button>
      </header>
      ${content}
    </div>
  `;
  bindCommon();
}

function bindCommon() {
  app.querySelectorAll('[data-action="home"]').forEach(btn => {
    btn.addEventListener('click', () => {
      window.speechSynthesis?.cancel();
      resetWorkingSession();
      screen = 'home';
      render();
    });
  });
}

function resetWorkingSession() {
  chosenDeckId = null;
  participant = null;
  cardIndex = 0;
  responses = {};
  selected = [];
  ranking = [];
  sessionSaved = false;
}

function renderHome() {
  const sessions = getSessions();
  shell(`
    <section class="home-wrap">
      <div class="home-title-row">
        <h1>Card Sort</h1>
      </div>
      <div class="deck-grid">
        ${data.decks.map(d => `
          <button class="deck-card" data-deck="${d.id}">
            <span class="deck-icon" aria-hidden="true">${d.id === 'activities' ? '☀️' : '⭐'}</span>
            <span class="deck-copy">
              <strong>${escapeHtml(d.name)}</strong>
              <small>${d.cards.length} cards</small>
            </span>
            <span class="deck-arrow" aria-hidden="true">→</span>
          </button>
        `).join('')}
      </div>
      <button class="secondary-wide" id="previousSessionsBtn" ${sessions.length ? '' : 'disabled'}>
        Previous sessions${sessions.length ? ` <span class="count-pill">${sessions.length}</span>` : ''}
      </button>
    </section>
  `);

  app.querySelectorAll('[data-deck]').forEach(btn => {
    btn.addEventListener('click', () => openParticipantModal(btn.dataset.deck));
  });
  document.getElementById('previousSessionsBtn').addEventListener('click', () => {
    screen = 'sessions';
    render();
  });
}

function openParticipantModal(deckId) {
  chosenDeckId = deckId;
  const people = previousParticipants();
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="participantTitle">
      <button class="modal-close" aria-label="Close">×</button>
      <h2 id="participantTitle">Participant information</h2>
      <div class="participant-tabs" role="tablist">
        <button class="participant-tab active" data-tab="new">New participant</button>
        <button class="participant-tab" data-tab="repeat" ${people.length ? '' : 'disabled'}>Repeat participant</button>
      </div>

      <div class="participant-panel" data-panel="new">
        <label class="field-label" for="participantName">Name</label>
        <input id="participantName" class="text-input" type="text" autocomplete="off" placeholder="Participant name" />

        <label class="field-label" for="participantId">Participant ID <span aria-hidden="true">*</span></label>
        <input id="participantId" class="text-input" type="text" autocomplete="off" placeholder="Required" />
        <p class="field-note">Participant ID is required.</p>

        <button class="primary-wide" id="startNewParticipant" disabled>Start card sort</button>
      </div>

      <div class="participant-panel hidden" data-panel="repeat">
        ${people.length ? `
          <label class="field-label" for="repeatParticipant">Select participant</label>
          <select id="repeatParticipant" class="text-input select-input">
            <option value="">Choose a participant…</option>
            ${people.map((p, index) => `
              <option value="${index}">${escapeHtml(p.name || 'Unnamed participant')} — ${escapeHtml(p.participantId || 'No ID')}</option>
            `).join('')}
          </select>
          <button class="primary-wide" id="startRepeatParticipant" disabled>Start card sort</button>
        ` : '<p>No previous participants yet.</p>'}
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const close = () => {
    chosenDeckId = null;
    modal.remove();
  };
  modal.querySelector('.modal-close').addEventListener('click', close);
  modal.addEventListener('click', e => { if (e.target === modal) close(); });

  modal.querySelectorAll('.participant-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      if (tab.disabled) return;
      modal.querySelectorAll('.participant-tab').forEach(x => x.classList.remove('active'));
      tab.classList.add('active');
      modal.querySelectorAll('.participant-panel').forEach(x => x.classList.add('hidden'));
      modal.querySelector(`[data-panel="${tab.dataset.tab}"]`).classList.remove('hidden');
    });
  });

  const idInput = modal.querySelector('#participantId');
  const nameInput = modal.querySelector('#participantName');
  const startNew = modal.querySelector('#startNewParticipant');
  const validateNew = () => {
    startNew.disabled = !idInput.value.trim();
  };
  idInput.addEventListener('input', validateNew);
  startNew.addEventListener('click', () => {
    participant = { name: nameInput.value.trim(), participantId: idInput.value.trim() };
    modal.remove();
    startSort();
  });

  const repeatSelect = modal.querySelector('#repeatParticipant');
  const startRepeat = modal.querySelector('#startRepeatParticipant');
  if (repeatSelect && startRepeat) {
    repeatSelect.addEventListener('change', () => startRepeat.disabled = repeatSelect.value === '');
    startRepeat.addEventListener('click', () => {
      participant = people[Number(repeatSelect.value)];
      modal.remove();
      startSort();
    });
  }
}

function startSort() {
  cardIndex = 0;
  responses = {};
  selected = [];
  ranking = [];
  sessionSaved = false;
  screen = 'sort';
  render();
}

function participantBadge() {
  if (!participant) return '';
  const display = participant.name || participant.participantId;
  return `<span class="participant-badge">${escapeHtml(display)}</span>`;
}

function renderSort() {
  const d = deck();
  const card = d.cards[cardIndex];
  shell(`
    <section class="sort-screen">
      <div class="session-meta">
        <span>${escapeHtml(d.name)}</span>
        ${participantBadge()}
      </div>
      <div class="progress-row">
        <span>${cardIndex + 1} of ${d.cards.length}</span>
        <div class="progress-track"><div class="progress-fill" style="width:${((cardIndex + 1) / d.cards.length) * 100}%"></div></div>
      </div>

      <div class="card-stage">
        <div class="source-card-crop">
          <img src="${card.image}" alt="${escapeHtml(card.label)}" class="source-card-image" />
        </div>
      </div>

      <div class="response-grid">
        <button class="response-button yes" data-response="yes"><span class="response-emoji">👍</span><span>Yes</span></button>
        <button class="response-button no" data-response="no"><span class="response-emoji">👎</span><span>No</span></button>
        <button class="response-button unsure" data-response="dont-know"><span class="response-emoji">🤷</span><span>I don’t know</span></button>
      </div>

      <div class="sort-footer">
        <button class="back-button" id="previousCard" ${cardIndex === 0 ? 'disabled' : ''}>← Back</button>
      </div>
    </section>
  `, { compact: true });

  speak(card.label);

  app.querySelectorAll('[data-response]').forEach(btn => {
    btn.addEventListener('click', () => answerCard(btn.dataset.response));
  });
  document.getElementById('previousCard').addEventListener('click', previousCard);
}

function answerCard(value) {
  const d = deck();
  responses[d.cards[cardIndex].id] = value;
  if (cardIndex < d.cards.length - 1) {
    cardIndex += 1;
    render();
    return;
  }

  const yesCards = d.cards.filter(c => responses[c.id] === 'yes');
  if (!yesCards.length) {
    selected = [];
    ranking = [];
    screen = 'results';
  } else {
    screen = 'select';
  }
  render();
}

function previousCard() {
  if (cardIndex <= 0) return;
  const d = deck();
  delete responses[d.cards[cardIndex - 1].id];
  cardIndex -= 1;
  render();
}

function renderSelect() {
  const d = deck();
  const yesCards = d.cards.filter(c => responses[c.id] === 'yes');
  const minimum = Math.min(5, yesCards.length);
  const maximum = Math.min(10, yesCards.length);

  shell(`
    <section class="step-screen">
      <div class="step-head">
        <span class="step-kicker">Step 2</span>
        <h1>Choose your most important cards</h1>
        <p>Select ${minimum === maximum ? minimum : `${minimum}–${maximum}`} ${minimum === 1 ? 'card' : 'cards'}.</p>
        <div class="selection-counter"><strong id="selectedCount">${selected.length}</strong> selected</div>
      </div>

      <div class="selection-grid">
        ${yesCards.map(card => `
          <button class="selection-card ${selected.includes(card.id) ? 'selected' : ''}" data-card-id="${card.id}" aria-pressed="${selected.includes(card.id)}">
            <div class="selection-image-wrap"><img src="${card.image}" alt="${escapeHtml(card.label)}" /></div>
            <span>${escapeHtml(card.label)}</span>
            <span class="selection-check">✓</span>
          </button>
        `).join('')}
      </div>

      <div class="sticky-actions">
        <button class="back-button" id="backToSort">← Back</button>
        <button class="primary-button" id="continueToRank" ${selected.length < minimum ? 'disabled' : ''}>Continue</button>
      </div>
    </section>
  `);

  app.querySelectorAll('.selection-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.cardId;
      if (selected.includes(id)) selected = selected.filter(x => x !== id);
      else if (selected.length < maximum) selected.push(id);
      renderSelect();
    });
  });

  document.getElementById('backToSort').addEventListener('click', () => {
    cardIndex = d.cards.length - 1;
    delete responses[d.cards[cardIndex].id];
    screen = 'sort';
    render();
  });
  document.getElementById('continueToRank').addEventListener('click', () => {
    if (selected.length < minimum) return;
    ranking = [...selected];
    screen = 'rank';
    render();
  });
}

function renderRank() {
  shell(`
    <section class="step-screen rank-screen">
      <div class="step-head">
        <span class="step-kicker">Step 3</span>
        <h1>Put your cards in order</h1>
        <p>Drag the cards into position. Top is most important; bottom is least important.</p>
      </div>

      <div class="rank-list" id="rankList">
        ${ranking.map((id, index) => rankItem(id, index)).join('')}
      </div>

      <div class="sticky-actions">
        <button class="back-button" id="backToSelect">← Back</button>
        <button class="primary-button" id="finishSession">Finish</button>
      </div>
    </section>
  `);

  bindRankingDrag();
  document.getElementById('backToSelect').addEventListener('click', () => {
    screen = 'select';
    render();
  });
  document.getElementById('finishSession').addEventListener('click', () => {
    readRankingFromDom();
    screen = 'results';
    render();
  });
}

function rankItem(id, index) {
  const card = cardById(id);
  return `
    <div class="rank-item" data-card-id="${id}" draggable="true">
      <div class="rank-number">${index + 1}</div>
      <div class="rank-image-wrap"><img src="${card.image}" alt="${escapeHtml(card.label)}" /></div>
      <div class="rank-label">${escapeHtml(card.label)}</div>
      <div class="drag-handle" aria-label="Drag to reorder">☰</div>
    </div>
  `;
}

function renumberRanking() {
  document.querySelectorAll('.rank-item').forEach((item, index) => {
    item.querySelector('.rank-number').textContent = index + 1;
  });
}

function readRankingFromDom() {
  const list = document.getElementById('rankList');
  if (!list) return;
  ranking = [...list.querySelectorAll('.rank-item')].map(item => item.dataset.cardId);
}

function bindRankingDrag() {
  const list = document.getElementById('rankList');
  let dragged = null;

  list.querySelectorAll('.rank-item').forEach(item => {
    item.addEventListener('dragstart', e => {
      dragged = item;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', item.dataset.cardId);
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      dragged = null;
      renumberRanking();
      readRankingFromDom();
    });
  });

  list.addEventListener('dragover', e => {
    e.preventDefault();
    if (!dragged) return;
    const target = e.target.closest('.rank-item');
    if (!target || target === dragged) return;
    const rect = target.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    list.insertBefore(dragged, after ? target.nextSibling : target);
    renumberRanking();
  });

  let touchItem = null;
  let touchStarted = false;
  list.querySelectorAll('.rank-item').forEach(item => {
    const handle = item.querySelector('.drag-handle');
    handle.addEventListener('touchstart', e => {
      touchItem = item;
      touchStarted = true;
      item.classList.add('dragging');
      document.body.classList.add('reordering');
      e.preventDefault();
    }, { passive: false });
  });

  document.addEventListener('touchmove', e => {
    if (!touchStarted || !touchItem) return;
    const touch = e.touches[0];
    touchItem.style.visibility = 'hidden';
    const target = document.elementFromPoint(touch.clientX, touch.clientY)?.closest('.rank-item');
    touchItem.style.visibility = '';
    if (target && target !== touchItem && list.contains(target)) {
      const rect = target.getBoundingClientRect();
      const after = touch.clientY > rect.top + rect.height / 2;
      list.insertBefore(touchItem, after ? target.nextSibling : target);
      renumberRanking();
    }
    e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchend', () => {
    if (!touchStarted) return;
    touchItem?.classList.remove('dragging');
    document.body.classList.remove('reordering');
    touchItem = null;
    touchStarted = false;
    renumberRanking();
    readRankingFromDom();
  }, { once: false });
}

function buildSession() {
  return {
    id: `session-${Date.now()}`,
    participant: { ...participant },
    deckId: chosenDeckId,
    deckName: deck().name,
    completedAt: new Date().toISOString(),
    responses: { ...responses },
    selected: [...selected],
    ranking: [...ranking]
  };
}

function saveCurrentSession() {
  if (sessionSaved) return;
  if (!participant?.participantId && !participant?.name) return;
  const sessions = getSessions();
  sessions.unshift(buildSession());
  saveSessions(sessions);
  sessionSaved = true;
}

function renderResults() {
  saveCurrentSession();
  const d = deck();
  const counts = {
    yes: Object.values(responses).filter(x => x === 'yes').length,
    no: Object.values(responses).filter(x => x === 'no').length,
    unsure: Object.values(responses).filter(x => x === 'dont-know').length
  };
  shell(`
    <section class="results-screen">
      <div class="done-icon">✓</div>
      <h1>Card sort complete</h1>
      <div class="result-participant">
        ${participant.name ? `<strong>${escapeHtml(participant.name)}</strong>` : ''}
        <span>Participant ID: ${escapeHtml(participant.participantId || '—')}</span>
        <span>${escapeHtml(d.name)}</span>
      </div>

      <div class="result-counts">
        <div><strong>${counts.yes}</strong><span>👍 Yes</span></div>
        <div><strong>${counts.no}</strong><span>👎 No</span></div>
        <div><strong>${counts.unsure}</strong><span>🤷 I don’t know</span></div>
      </div>

      ${ranking.length ? `
        <section class="final-ranking">
          <h2>Most important cards</h2>
          ${ranking.map((id, index) => {
            const card = cardById(id);
            return `<div class="final-rank-row"><span>${index + 1}</span><img src="${card.image}" alt=""><strong>${escapeHtml(card.label)}</strong></div>`;
          }).join('')}
        </section>
      ` : ''}

      <div class="result-actions">
        <button class="secondary-button" id="viewSessions">Previous sessions</button>
        <button class="primary-button" id="doneHome">Done</button>
      </div>
    </section>
  `);

  document.getElementById('viewSessions').addEventListener('click', () => {
    screen = 'sessions';
    render();
  });
  document.getElementById('doneHome').addEventListener('click', () => {
    resetWorkingSession();
    screen = 'home';
    render();
  });
}

function renderSessions() {
  const sessions = getSessions().filter(session => {
    const p = normalizedParticipant(session);
    return p.participantId || p.name;
  });
  const groups = new Map();
  sessions.forEach(session => {
    const p = normalizedParticipant(session);
    const key = participantKey(p);
    if (!groups.has(key)) groups.set(key, { participant: p, sessions: [] });
    groups.get(key).sessions.push(session);
  });

  shell(`
    <section class="sessions-screen">
      <div class="sessions-head">
        <button class="back-button" id="sessionsBack">← Back</button>
        <h1>Previous sessions</h1>
      </div>
      ${groups.size ? `
        <div class="participant-groups">
          ${[...groups.values()].map(group => `
            <section class="participant-group">
              <div class="participant-group-head">
                <div>
                  <h2>${escapeHtml(group.participant.name || 'Participant')}</h2>
                  <p>${group.participant.participantId ? `ID: ${escapeHtml(group.participant.participantId)}` : 'Name only'}</p>
                </div>
                <span class="session-total">${group.sessions.length} ${group.sessions.length === 1 ? 'session' : 'sessions'}</span>
              </div>
              <div class="session-list">
                ${group.sessions.map(session => sessionRow(session)).join('')}
              </div>
            </section>
          `).join('')}
        </div>
      ` : '<div class="empty-state"><h2>No previous sessions</h2><p>Completed card sorts will appear here.</p></div>'}
    </section>
  `);

  document.getElementById('sessionsBack').addEventListener('click', () => {
    screen = 'home';
    render();
  });
  app.querySelectorAll('[data-export-session]').forEach(btn => {
    btn.addEventListener('click', () => exportSession(btn.dataset.exportSession));
  });
}

function sessionRow(session) {
  const completed = session.completedAt || session.date || session.createdAt;
  const date = completed ? new Date(completed) : null;
  const responseValues = Object.values(session.responses || {});
  return `
    <div class="session-row">
      <div>
        <strong>${escapeHtml(session.deckName || session.deckId || 'Card sort')}</strong>
        <span>${date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : 'Saved session'}</span>
      </div>
      <div class="session-summary">
        <span>👍 ${responseValues.filter(x => x === 'yes').length}</span>
        <span>👎 ${responseValues.filter(x => x === 'no').length}</span>
        <span>🤷 ${responseValues.filter(x => x === 'dont-know').length}</span>
      </div>
      <button class="small-button" data-export-session="${escapeHtml(session.id || '')}">Export CSV</button>
    </div>
  `;
}

function exportSession(sessionId) {
  const session = getSessions().find(s => s.id === sessionId);
  if (!session) return;
  const p = normalizedParticipant(session);
  const d = data.decks.find(x => x.id === session.deckId);
  const cards = d?.cards || [];
  const rows = [['Participant Name','Participant ID','Deck','Card ID','Card Label','Response','Priority Rank']];
  cards.forEach(card => {
    const rankIndex = (session.ranking || []).indexOf(card.id);
    rows.push([
      p.name,
      p.participantId,
      session.deckName || d?.name || '',
      card.id,
      card.label,
      session.responses?.[card.id] || '',
      rankIndex >= 0 ? rankIndex + 1 : ''
    ]);
  });
  const csv = rows.map(row => row.map(cell => `"${String(cell ?? '').replaceAll('"','""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${p.participantId || p.name || 'participant'}-${session.deckId || 'card-sort'}.csv`.replace(/[^a-z0-9-_\.]/gi,'-');
  a.click();
  URL.revokeObjectURL(url);
}

function render() {
  window.speechSynthesis?.cancel();
  switch (screen) {
    case 'sort': return renderSort();
    case 'select': return renderSelect();
    case 'rank': return renderRank();
    case 'results': return renderResults();
    case 'sessions': return renderSessions();
    default: return renderHome();
  }
}

fetch('/cards.json')
  .then(response => {
    if (!response.ok) throw new Error('Could not load cards');
    return response.json();
  })
  .then(json => {
    data = json;
    render();
  })
  .catch(error => {
    console.error(error);
    app.innerHTML = '<div class="load-error"><h1>Could not load the card set.</h1><p>Please refresh the page.</p></div>';
  });
