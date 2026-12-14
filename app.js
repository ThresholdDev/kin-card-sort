const app = document.getElementById('app');

const STORE_SESSIONS = 'kin-card-sort-sessions-v1';
const STORE_ACTIVE = 'kin-card-sort-active-v1';

let cards = [];
let sessions = loadJSON(STORE_SESSIONS, []);
let active = loadJSON(STORE_ACTIVE, null);
let page = active ? 'resume' : 'home';
let viewedSessionId = null;
let participantRef = '';

function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function saveJSON(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function removeKey(key) { localStorage.removeItem(key); }
function uid() { return `${Date.now()}-${Math.random().toString(36).slice(2,8)}`; }
function esc(value='') { return String(value).replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch])); }
function deckCards(deck) { return cards.filter(c => c.deck === deck); }
function deckName(deck) { return deck === 'activity' ? 'Activity picture cards' : 'Skill picture cards'; }
function formatDate(value) { return new Date(value).toLocaleString([], {dateStyle:'medium', timeStyle:'short'}); }
function cardById(id) { return cards.find(c => c.id === id); }

function shell(content, actions='') {
  return `<div class="shell">
    <header class="topbar">
      <button class="brand ghost-button" data-action="home"><span class="brand-mark">KIN</span><span>Card Sort</span></button>
      <div class="topbar-actions">${actions}</div>
    </header>
    ${content}
  </div>`;
}

function setActive(next) {
  active = next;
  if (next) saveJSON(STORE_ACTIVE, next); else removeKey(STORE_ACTIVE);
}
function updateActive(patch) { setActive({...active, ...patch, updatedAt: Date.now()}); }

function speak(label) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(label);
  utterance.rate = 0.92;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}

function render() {
  if (page === 'home') return renderHome();
  if (page === 'resume') return renderResume();
  if (page === 'sort') return renderSort();
  if (page === 'select') return renderSelect();
  if (page === 'rank') return renderRank();
  if (page === 'results') return renderResults();
  if (page === 'sessions') return renderSessions();
  if (page === 'session') return renderSessionView();
}

function renderHome() {
  const activityCount = deckCards('activity').length;
  const skillCount = deckCards('skill').length;
  const resume = active ? `<div class="resume-card"><div><strong>Current session in progress</strong><p>${esc(deckName(active.deck))} · ${Object.keys(active.responses||{}).length} responses recorded</p></div><button class="primary-button" data-action="resume">Resume</button></div>` : '';
  app.innerHTML = shell(`<main class="content">
    <div class="home-intro">
      <div class="eyebrow">Kin V2</div>
      <h1>Card Sort</h1>
      <p>Choose a card set. Each card will be shown one at a time and read aloud.</p>
      ${resume}
      <label class="session-field"><span>Participant / session ID <em>(optional)</em></span><input id="participantRef" value="${esc(participantRef)}" placeholder="e.g. P012" autocomplete="off"></label>
    </div>
    <section class="deck-grid">
      <button class="deck-card activity" data-deck="activity"><span class="deck-count">${activityCount} cards</span><strong>Activity picture cards</strong><span class="arrow">→</span></button>
      <button class="deck-card skill" data-deck="skill"><span class="deck-count">${skillCount} cards</span><strong>Skill picture cards</strong><span class="arrow">→</span></button>
    </section>
    <div class="source-note"><strong>Source check:</strong> the supplied PDF currently contains ${activityCount} S2 activity cards, although the brief specifies 31. Two distinct cards are labelled S2.W (Men’s group and Women’s group). Both are preserved in this prototype.</div>
  </main>`, `<button class="secondary-button" data-action="sessions">Previous sessions</button>`);
}

function renderResume() {
  page = active?.phase || 'sort';
  render();
}

function startDeck(deck) {
  participantRef = document.getElementById('participantRef')?.value.trim() || '';
  const set = deckCards(deck);
  const next = {
    id: uid(),
    participantRef,
    deck,
    startedAt: Date.now(),
    updatedAt: Date.now(),
    phase:'sort',
    index:0,
    responses:{},
    selected:[],
    ranking:[]
  };
  setActive(next);
  page = 'sort';
  render();
  if (set[0]) speak(set[0].spokenLabel);
}

function renderSort() {
  if (!active) { page='home'; return render(); }
  const set = deckCards(active.deck);
  const index = Math.min(active.index || 0, set.length-1);
  const card = set[index];
  if (!card) return finishSort();
  const current = active.responses[card.id];
  const pct = ((index + 1) / set.length) * 100;
  app.innerHTML = shell(`<main class="sort-layout">
    <section class="sort-head">
      <div class="progress-line"><span>${esc(deckName(active.deck))}</span><span>${index+1} of ${set.length}</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
    </section>
    <section class="card-stage">
      <div class="study-card-wrap">
        <img class="study-card" src="${card.image}" alt="${esc(card.label)}">
        <div class="speak-row"><button class="speak-button" data-action="speak">🔊 Hear again</button></div>
      </div>
    </section>
    <section class="answer-bar" aria-label="Choose a response">
      <button class="answer-button yes ${current==='yes'?'current':''}" data-response="yes">Yes</button>
      <button class="answer-button no ${current==='no'?'current':''}" data-response="no">No</button>
      <button class="answer-button maybe ${current==='dontknow'?'current':''}" data-response="dontknow">Don’t know</button>
    </section>
  </main>`, `<button class="secondary-button" data-action="exit">Exit session</button>`);
}

function answer(response) {
  const set = deckCards(active.deck);
  const card = set[active.index];
  if (!card) return;
  const responses = {...active.responses, [card.id]: response};
  const nextIndex = active.index + 1;
  if (nextIndex >= set.length) {
    updateActive({responses, index:nextIndex, phase:'select'});
    page='select';
    render();
    return;
  }
  const nextCard = set[nextIndex];
  updateActive({responses, index:nextIndex});
  render();
  speak(nextCard.spokenLabel);
}

function finishSort() {
  updateActive({phase:'select'});
  page='select';
  render();
}

function yesCards() {
  return deckCards(active.deck).filter(card => active.responses[card.id] === 'yes');
}

function renderSelect() {
  if (!active) { page='home'; return render(); }
  const yes = yesCards();
  const selected = active.selected || [];
  const valid = selected.length >= 5 && selected.length <= 10;
  const tooFewYes = yes.length < 5;
  app.innerHTML = shell(`<main class="content">
    <section class="selection-head">
      <div><div class="eyebrow">Step 2</div><h1>Which are most important to you?</h1><p>Choose at least 5 and up to 10 cards from your Yes pile.</p></div>
      <div class="selection-counter ${valid?'valid':''}">${selected.length} selected</div>
    </section>
    ${tooFewYes ? `<div class="warning"><strong>Not enough Yes cards yet.</strong><br>You currently have ${yes.length}. At least 5 Yes cards are needed to continue. Review the card sort and change any responses if needed.</div>` : ''}
    <section class="card-grid">
      ${yes.map(card => `<button class="pick-card ${selected.includes(card.id)?'selected':''}" data-pick="${card.id}" ${!selected.includes(card.id) && selected.length>=10 ? 'disabled':''}><img src="${card.image}" alt="${esc(card.label)}"><span class="select-badge">${selected.includes(card.id)?'✓':'+'}</span></button>`).join('')}
    </section>
    <div class="footer-actions">
      <button class="secondary-button" data-action="review">Review card sort</button>
      <button class="primary-button" data-action="to-rank" ${valid?'':'disabled'}>Order selected cards →</button>
    </div>
  </main>`);
}

function togglePick(id) {
  const selected = [...(active.selected || [])];
  const index = selected.indexOf(id);
  if (index >= 0) selected.splice(index,1);
  else if (selected.length < 10) selected.push(id);
  updateActive({selected});
  render();
}

function startRank() {
  if ((active.selected||[]).length < 5 || active.selected.length > 10) return;
  const ranking = active.ranking?.length ? active.ranking.filter(id => active.selected.includes(id)) : [...active.selected];
  active.selected.forEach(id => { if (!ranking.includes(id)) ranking.push(id); });
  updateActive({ranking, phase:'rank'});
  page='rank';
  render();
}

function renderRank() {
  const ranking = active.ranking || [];
  app.innerHTML = shell(`<main class="content">
    <div class="home-intro"><div class="eyebrow">Step 3</div><h1>Put them in order</h1><p>Move the cards from most important to least important.</p></div>
    <section class="rank-list">
      ${ranking.map((id,i) => { const card=cardById(id); return `<div class="rank-item"><span class="rank-number">${i+1}</span><img src="${card.image}" alt=""><span class="rank-label">${esc(card.label)}</span><div class="rank-controls"><button data-move="up" data-id="${id}" ${i===0?'disabled':''} aria-label="Move ${esc(card.label)} up">↑</button><button data-move="down" data-id="${id}" ${i===ranking.length-1?'disabled':''} aria-label="Move ${esc(card.label)} down">↓</button></div></div>`; }).join('')}
    </section>
    <div class="footer-actions"><button class="secondary-button" data-action="back-select">← Change selection</button><button class="primary-button" data-action="finish">Finish session</button></div>
  </main>`);
}

function moveRank(id, direction) {
  const ranking=[...active.ranking];
  const i=ranking.indexOf(id); const j=direction==='up'?i-1:i+1;
  if (i<0 || j<0 || j>=ranking.length) return;
  [ranking[i],ranking[j]]=[ranking[j],ranking[i]];
  updateActive({ranking});
  render();
}

function finishSession() {
  const completed = {...active, phase:'results', completedAt:Date.now()};
  sessions = [completed, ...sessions.filter(s => s.id !== completed.id)];
  saveJSON(STORE_SESSIONS, sessions);
  setActive(null);
  viewedSessionId = completed.id;
  page='results';
  render();
}

function renderResults() {
  const session = sessions.find(s => s.id === viewedSessionId) || sessions[0];
  if (!session) { page='home'; return render(); }
  const ranked=(session.ranking||[]).map(cardById).filter(Boolean);
  const grouped={yes:[],no:[],dontknow:[]};
  deckCards(session.deck).forEach(card => { const r=session.responses?.[card.id]; if (r && grouped[r]) grouped[r].push(card); });
  app.innerHTML = shell(`<main class="content">
    <section class="results-hero"><div class="eyebrow" style="color:#f5b2a6">Session complete</div><h1>All done ✓</h1><p>${esc(deckName(session.deck))}${session.participantRef?` · ${esc(session.participantRef)}`:''}<br>${formatDate(session.completedAt)}</p></section>
    <section class="results-grid">
      <div class="result-panel"><h2>Most important cards</h2><div class="top-list">${ranked.map((card,i)=>`<div class="top-item"><span class="rank-number">${i+1}</span><img src="${card.image}" alt=""><strong>${esc(card.label)}</strong></div>`).join('')}</div></div>
      <div class="result-panel"><h2>Card sort</h2><div class="response-columns">${[['yes','Yes'],['no','No'],['dontknow','Don’t know']].map(([key,label])=>`<div class="response-column"><h3>${label} · ${grouped[key].length}</h3><ul>${grouped[key].map(c=>`<li>${esc(c.label)}</li>`).join('')}</ul></div>`).join('')}</div></div>
    </section>
    <div class="export-row"><button class="primary-button" data-export="csv">Export CSV</button><button class="secondary-button" data-export="json">Export JSON</button><button class="secondary-button" data-action="home">Back to menu</button></div>
  </main>`);
}

function renderSessions() {
  app.innerHTML = shell(`<main class="content"><div class="home-intro"><div class="eyebrow">Saved locally</div><h1>Previous sessions</h1><p>Completed card sorts stored in this browser on this device.</p></div>${sessions.length?`<section class="sessions-list">${sessions.map(s=>`<div class="session-row"><div><strong>${esc(deckName(s.deck))}${s.participantRef?` · ${esc(s.participantRef)}`:''}</strong><p>${formatDate(s.completedAt)} · ${(s.ranking||[]).length} ranked cards</p></div><div class="session-row-actions"><button class="secondary-button" data-view-session="${s.id}">View</button><button class="ghost-button" data-delete-session="${s.id}">Delete</button></div></div>`).join('')}</section>`:`<div class="empty-state"><h2>No completed sessions yet</h2><p>Finished card sorts will appear here.</p></div>`}</main>`, `<button class="secondary-button" data-action="home">Back to menu</button>`);
}

function renderSessionView() { page='results'; renderResults(); }

function exportSession(type) {
  const session=sessions.find(s=>s.id===viewedSessionId)||sessions[0];
  if (!session) return;
  if (type==='json') {
    download(`kin-card-sort-${session.id}.json`, JSON.stringify(session,null,2), 'application/json');
    return;
  }
  const rows=[['session_id','participant_id','date','deck','card_id','source_id','label','response','rank']];
  deckCards(session.deck).forEach(card => {
    const rank=(session.ranking||[]).indexOf(card.id);
    rows.push([session.id,session.participantRef||'',new Date(session.completedAt).toISOString(),session.deck,card.id,card.sourceId,card.label,session.responses?.[card.id]||'',rank>=0?rank+1:'']);
  });
  const csv=rows.map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(',')).join('\n');
  download(`kin-card-sort-${session.id}.csv`, csv, 'text/csv');
}
function download(filename, content, type) {
  const blob=new Blob([content],{type}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url);
}

function exitSession() {
  if (!confirm('Exit this session? Your progress will remain saved and can be resumed.')) return;
  page='home'; render();
}
function discardActive() {
  if (!confirm('Discard the current session and its recorded responses?')) return;
  setActive(null); page='home'; render();
}

app.addEventListener('click', (event) => {
  const target=event.target.closest('button'); if (!target) return;
  if (target.dataset.deck) return startDeck(target.dataset.deck);
  if (target.dataset.response) return answer(target.dataset.response);
  if (target.dataset.pick) return togglePick(target.dataset.pick);
  if (target.dataset.move) return moveRank(target.dataset.id,target.dataset.move);
  if (target.dataset.export) return exportSession(target.dataset.export);
  if (target.dataset.viewSession) { viewedSessionId=target.dataset.viewSession; page='results'; return render(); }
  if (target.dataset.deleteSession) { if(confirm('Delete this saved session?')) { sessions=sessions.filter(s=>s.id!==target.dataset.deleteSession); saveJSON(STORE_SESSIONS,sessions); render(); } return; }
  const action=target.dataset.action;
  if (!action) return;
  if (action==='home') { page='home'; return render(); }
  if (action==='sessions') { page='sessions'; return render(); }
  if (action==='resume') { page=active.phase || 'sort'; return render(); }
  if (action==='speak') return speak(deckCards(active.deck)[active.index]?.spokenLabel || '');
  if (action==='exit') return exitSession();
  if (action==='review') { updateActive({phase:'sort',index:0}); page='sort'; render(); const first=deckCards(active.deck)[0]; if(first) speak(first.spokenLabel); return; }
  if (action==='to-rank') return startRank();
  if (action==='back-select') { updateActive({phase:'select'}); page='select'; return render(); }
  if (action==='finish') return finishSession();
});

document.addEventListener('keydown', (event) => {
  if (page!=='sort') return;
  if (event.key.toLowerCase()==='y') answer('yes');
  if (event.key.toLowerCase()==='n') answer('no');
  if (event.key.toLowerCase()==='d') answer('dontknow');
});

fetch('/cards.json')
  .then(r => { if(!r.ok) throw new Error('Could not load card data'); return r.json(); })
  .then(data => { cards=data; page=active ? (active.phase||'sort') : 'home'; render(); })
  .catch(error => { app.innerHTML=`<main class="content"><h1>Kin couldn’t load the card set.</h1><p>${esc(error.message)}</p></main>`; });
