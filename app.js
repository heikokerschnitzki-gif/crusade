const STORAGE_KEY = "crusade-command-state";

const initialState = {
  authMode: "login",
  currentUserId: null,
  messages: [],
  users: [],
  campaigns: [
    {
      id: "campaign-001",
      name: "Nachmund Rift Offensive",
      description: "Eine laufende Crusade-Kampagne mit rotierenden Begegnungen.",
      players: [],
      matches: [],
      createdAt: new Date().toISOString(),
    },
  ],
};

const ADMIN_EMAIL = "admin@crusade.local";
const ADMIN_PASSWORD = "crusade-admin";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createAdminUser() {
  return {
    id: "user-admin",
    name: "Campaign Admin",
    email: ADMIN_EMAIL,
    faction: "Administratum",
    password: ADMIN_PASSWORD,
    role: "admin",
    playerId: null,
  };
}

function ensureAdminUser(nextState) {
  nextState.users = nextState.users.map((user) => ({
    ...user,
    role: user.role ?? "player",
  }));

  const existingAdmin = nextState.users.find((user) => user.role === "admin" || user.email === ADMIN_EMAIL);
  if (existingAdmin) {
    existingAdmin.role = "admin";
    existingAdmin.playerId = null;
    return nextState;
  }

  nextState.users.unshift(createAdminUser());
  return nextState;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return ensureAdminUser(clone(initialState));
    }
    return ensureAdminUser({ ...clone(initialState), ...JSON.parse(raw) });
  } catch (error) {
    console.error("State loading failed", error);
    return ensureAdminUser(clone(initialState));
  }
}

let state = loadState();

const authCard = document.querySelector("#auth-card");
const campaignSummary = document.querySelector("#campaign-summary");
const playersPanel = document.querySelector("#players-panel");
const matchmakingPanel = document.querySelector("#matchmaking-panel");
const resultsPanel = document.querySelector("#results-panel");
const historyPanel = document.querySelector("#history-panel");
const seedDemoButton = document.querySelector("#seed-demo");

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[character];
  });
}

function getCampaign() {
  return state.campaigns[0];
}

function getCurrentUser() {
  return state.users.find((user) => user.id === state.currentUserId) ?? null;
}

function isAdmin(user = getCurrentUser()) {
  return user?.role === "admin";
}

function getPlayerById(playerId) {
  return getCampaign().players.find((player) => player.id === playerId);
}

function pushMessage(type, text) {
  state.messages = [{ id: uid("msg"), type, text }, ...state.messages].slice(0, 4);
  saveState();
}

function getPlayerStats(playerId) {
  const matches = getCampaign().matches.filter((match) => !match.pending);
  return matches.reduce(
    (stats, match) => {
      if (match.winnerId === playerId) {
        stats.wins += 1;
      }
      if (match.loserId === playerId) {
        stats.losses += 1;
      }
      if (match.playerAId === playerId || match.playerBId === playerId) {
        stats.games += 1;
      }
      return stats;
    },
    { wins: 0, losses: 0, games: 0 },
  );
}

function getOpenPairings() {
  return getCampaign().matches.filter((match) => match.pending);
}

function havePlayersMet(playerAId, playerBId) {
  return getCampaign().matches.some((match) => {
    const pair = [match.playerAId, match.playerBId];
    return pair.includes(playerAId) && pair.includes(playerBId);
  });
}

function createPairings(players) {
  const sortedPlayers = [...players].sort((left, right) => {
    const leftStats = getPlayerStats(left.id);
    const rightStats = getPlayerStats(right.id);
    return rightStats.wins - leftStats.wins || left.name.localeCompare(right.name, "de");
  });

  const remaining = [...sortedPlayers];
  const pairings = [];

  while (remaining.length > 1) {
    const player = remaining.shift();
    const opponentIndex = remaining.findIndex((candidate) => !havePlayersMet(player.id, candidate.id));
    const safeIndex = opponentIndex === -1 ? 0 : opponentIndex;
    const opponent = remaining.splice(safeIndex, 1)[0];

    pairings.push({
      id: uid("match"),
      playerAId: player.id,
      playerBId: opponent.id,
      scheduledAt: new Date().toISOString(),
      pending: true,
      winnerId: null,
      loserId: null,
      notes: "",
    });
  }

  return {
    pairings,
    byePlayer: remaining[0] ?? null,
  };
}

function setAuthMode(mode) {
  state.authMode = mode;
  saveState();
  render();
}

function registerUser(formData) {
  const name = formData.get("name").trim();
  const email = formData.get("email").trim().toLowerCase();
  const faction = formData.get("faction").trim();
  const password = formData.get("password");
  const campaign = getCampaign();

  if (!name || !email || !faction || !password) {
    pushMessage("error", "Bitte alle Felder fuer die Registrierung ausfuellen.");
    return render();
  }

  if (state.users.some((user) => user.email === email)) {
    pushMessage("error", "Fuer diese E-Mail existiert bereits ein Konto.");
    return render();
  }

  const userId = uid("user");
  const playerId = uid("player");
  const newUser = { id: userId, name, email, faction, password, playerId, role: "player" };
  const newPlayer = { id: playerId, userId, name, faction, joinedAt: new Date().toISOString() };

  state.users.push(newUser);
  campaign.players.push(newPlayer);
  state.currentUserId = userId;
  pushMessage("success", `${name} wurde registriert und der Kampagne hinzugefuegt.`);
  saveState();
  render();
}

function loginUser(formData) {
  const email = formData.get("email").trim().toLowerCase();
  const password = formData.get("password");
  const user = state.users.find((candidate) => candidate.email === email && candidate.password === password);

  if (!user) {
    pushMessage("error", "Login fehlgeschlagen. Bitte E-Mail und Passwort pruefen.");
    return render();
  }

  state.currentUserId = user.id;
  pushMessage("success", `${user.name} ist jetzt eingeloggt.`);
  saveState();
  render();
}

function logoutUser() {
  state.currentUserId = null;
  pushMessage("success", "Du wurdest abgemeldet.");
  saveState();
  render();
}

function addGuestPlayer(formData) {
  const currentUser = getCurrentUser();
  const name = formData.get("name").trim();
  const faction = formData.get("faction").trim();

  if (!currentUser || !isAdmin(currentUser)) {
    pushMessage("error", "Nur der Admin darf Spieler zur Kampagne hinzufuegen.");
    return render();
  }

  if (!name || !faction) {
    pushMessage("error", "Name und Fraktion sind Pflichtfelder.");
    return render();
  }

  getCampaign().players.push({
    id: uid("player"),
    userId: currentUser.id,
    name,
    faction,
    joinedAt: new Date().toISOString(),
  });

  pushMessage("success", `${name} wurde dem Crusade-Roster hinzugefuegt.`);
  saveState();
  render();
}

function rollPairings() {
  if (!isAdmin()) {
    pushMessage("error", "Nur der Admin darf neue Runden ausrollen.");
    return render();
  }

  const openPairings = getOpenPairings();
  if (openPairings.length > 0) {
    pushMessage("error", "Bitte zuerst alle offenen Paarungen abschliessen.");
    return render();
  }

  const players = getCampaign().players;
  if (players.length < 2) {
    pushMessage("error", "Mindestens zwei Spieler werden fuer Paarungen benoetigt.");
    return render();
  }

  const { pairings, byePlayer } = createPairings(players);
  getCampaign().matches.push(...pairings);
  if (byePlayer) {
    pushMessage("success", `Neue Runde erzeugt. ${byePlayer.name} erhaelt diese Runde ein Bye.`);
  } else {
    pushMessage("success", "Neue Runde erfolgreich ausgewuerfelt.");
  }
  saveState();
  render();
}

function reportResult(formData) {
  const currentUser = getCurrentUser();
  const matchId = formData.get("matchId");
  const winnerId = formData.get("winnerId");
  const notes = formData.get("notes").trim();
  const match = getCampaign().matches.find((entry) => entry.id === matchId);

  if (!match) {
    pushMessage("error", "Die gewaehlte Paarung wurde nicht gefunden.");
    return render();
  }

  if (!winnerId) {
    pushMessage("error", "Bitte einen Sieger auswaehlen.");
    return render();
  }

  if (
    !currentUser ||
    (!isAdmin(currentUser) &&
      ![match.playerAId, match.playerBId].includes(currentUser.playerId))
  ) {
    pushMessage("error", "Du darfst nur Ergebnisse fuer deine eigenen Spiele eintragen.");
    return render();
  }

  if (![match.playerAId, match.playerBId].includes(winnerId)) {
    pushMessage("error", "Der Sieger muss Teil der ausgewaehlten Paarung sein.");
    return render();
  }

  match.pending = false;
  match.winnerId = winnerId;
  match.loserId = match.playerAId === winnerId ? match.playerBId : match.playerAId;
  match.notes = notes;
  match.reportedAt = new Date().toISOString();

  pushMessage("success", "Spielergebnis gespeichert.");
  saveState();
  render();
}

function seedDemoData() {
  state = ensureAdminUser(clone(initialState));

  const demoUsers = [
    { name: "Helena Voss", email: "helena@crusade.local", faction: "Adepta Sororitas" },
    { name: "Marek Stahl", email: "marek@crusade.local", faction: "Astra Militarum" },
    { name: "Skarvok", email: "skarvok@crusade.local", faction: "Orks" },
    { name: "Ilyan Zeph", email: "ilyan@crusade.local", faction: "Aeldari" },
  ];

  demoUsers.forEach((user, index) => {
    const userId = uid("user");
    const playerId = uid("player");
    state.users.push({ ...user, id: userId, playerId, password: `demo${index}`, role: "player" });
    getCampaign().players.push({
      id: playerId,
      userId,
      name: user.name,
      faction: user.faction,
      joinedAt: new Date(Date.now() - (index + 1) * 86400000).toISOString(),
    });
  });

  state.currentUserId = state.users.find((user) => user.role === "admin")?.id ?? null;
  const { pairings } = createPairings(getCampaign().players);
  getCampaign().matches.push(
    {
      ...pairings[0],
      pending: false,
      winnerId: pairings[0].playerAId,
      loserId: pairings[0].playerBId,
      notes: "Sieg durch sekundere Missionsziele.",
      reportedAt: new Date().toISOString(),
    },
    pairings[1],
  );

  pushMessage("success", "Demo-Daten geladen. Du bist als Helena Voss angemeldet.");
  saveState();
  render();
}

function handleSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);
  const action = form.dataset.action;

  if (action === "register") {
    registerUser(formData);
  }
  if (action === "login") {
    loginUser(formData);
  }
  if (action === "add-player") {
    addGuestPlayer(formData);
  }
  if (action === "report-result") {
    reportResult(formData);
  }
  form.reset();
}

function renderMessages() {
  if (state.messages.length === 0) {
    return "";
  }

  return `
    <div class="message-stack">
      ${state.messages
        .map(
          (message) => `
            <div class="message message--${message.type}">
              ${escapeHtml(message.text)}
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}

function renderAuth() {
  const currentUser = getCurrentUser();

  if (currentUser) {
    authCard.innerHTML = `
      <p class="section-label">Commander Online</p>
      <h2>${escapeHtml(currentUser.name)}</h2>
      <p>Fraktion: ${escapeHtml(currentUser.faction)}</p>
      <p class="hint">
        ${isAdmin(currentUser)
          ? "Admin-Rechte aktiv: Spieler verwalten, Paarungen ausrollen und alle Ergebnisse pflegen."
          : "Spieler-Login aktiv: Du kannst nur Ergebnisse fuer deine eigenen offenen Spiele eintragen."}
      </p>
      <div class="stack">
        <button id="logout-button" class="button button--primary button--full" type="button">Abmelden</button>
      </div>
      ${renderMessages()}
    `;
    document.querySelector("#logout-button").addEventListener("click", logoutUser);
    return;
  }

  const isLogin = state.authMode === "login";
  authCard.innerHTML = `
    <div class="auth-tabs" role="tablist" aria-label="Anmeldung">
      <button class="tab ${isLogin ? "is-active" : ""}" type="button" data-mode="login">Login</button>
      <button class="tab ${!isLogin ? "is-active" : ""}" type="button" data-mode="register">Registrieren</button>
    </div>
    ${
      isLogin
        ? `
          <form class="auth-form" data-action="login">
            <label>E-Mail
              <input name="email" type="email" placeholder="kommandeur@segmentum.de" required>
            </label>
            <label>Passwort
              <input name="password" type="password" placeholder="••••••••" required>
            </label>
            <button class="button button--primary button--full" type="submit">Einloggen</button>
          </form>
        `
        : `
          <form class="auth-form" data-action="register">
            <label>Spielername
              <input name="name" type="text" placeholder="Inquisitorin Vahl" required>
            </label>
            <label>E-Mail
              <input name="email" type="email" placeholder="kommandeur@segmentum.de" required>
            </label>
            <label>Fraktion
              <input name="faction" type="text" placeholder="Black Templars" required>
            </label>
            <label>Passwort
              <input name="password" type="password" placeholder="Mindestens ein lokales Passwort" required>
            </label>
            <button class="button button--primary button--full" type="submit">Konto erstellen</button>
          </form>
        `
    }
    ${renderMessages()}
    <p class="hint">Standard-Admin: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}</p>
  `;

  authCard.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => setAuthMode(button.dataset.mode));
  });
  authCard.querySelector("form").addEventListener("submit", handleSubmit);
}

function renderCampaignSummary() {
  const campaign = getCampaign();
  const players = campaign.players;
  const openPairings = getOpenPairings();
  const finishedMatches = campaign.matches.filter((match) => !match.pending);

  campaignSummary.innerHTML = `
    <p>${campaign.description}</p>
    <div class="stats">
      <article class="stat">
        <p class="section-label">Spieler</p>
        <div class="stat__value">${players.length}</div>
      </article>
      <article class="stat">
        <p class="section-label">Gespielte Partien</p>
        <div class="stat__value">${finishedMatches.length}</div>
      </article>
      <article class="stat">
        <p class="section-label">Offene Paarungen</p>
        <div class="stat__value">${openPairings.length}</div>
      </article>
      <article class="stat">
        <p class="section-label">Angemeldet</p>
        <div class="stat__value">${getCurrentUser() ? "Ja" : "Nein"}</div>
      </article>
    </div>
  `;
}

function renderWinnerOptions(matchId) {
  const match = getCampaign().matches.find((entry) => entry.id === matchId);
  if (!match) {
    return '<option value="">Bitte erst eine Paarung waehlen</option>';
  }

  return [match.playerAId, match.playerBId]
    .map((playerId) => {
      const player = getPlayerById(playerId);
      return `<option value="${playerId}">${escapeHtml(player?.name ?? "Unbekannt")}</option>`;
    })
    .join("");
}

function renderPlayers() {
  const currentUser = getCurrentUser();
  const players = getCampaign().players;

  playersPanel.innerHTML = `
    ${
      currentUser && isAdmin(currentUser)
        ? `
          <form class="stack" data-action="add-player">
            <label>Zusatzspieler / Gastspieler
              <input name="name" type="text" placeholder="Neuer Kommandeur">
            </label>
            <label>Fraktion
              <input name="faction" type="text" placeholder="Tyranids">
            </label>
            <button class="button button--primary" type="submit">Spieler hinzufuegen</button>
          </form>
        `
        : '<p class="empty-state">Nur der Admin darf das Roster bearbeiten.</p>'
    }
    <div class="list">
      ${
        players.length === 0
          ? '<p class="empty-state">Noch keine Spieler in der Kampagne.</p>'
          : players
              .map((player) => {
                const stats = getPlayerStats(player.id);
                return `
                  <article class="list-item">
                    <div>
                      <h3>${escapeHtml(player.name)}</h3>
                      <div class="list-item__meta">
                        <span class="badge badge--accent">${escapeHtml(player.faction)}</span>
                        <span class="badge">${stats.wins}W / ${stats.losses}L</span>
                        <span class="badge">${stats.games} Spiele</span>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join("")
      }
    </div>
  `;

  const addPlayerForm = playersPanel.querySelector("form");
  if (addPlayerForm) {
    addPlayerForm.addEventListener("submit", handleSubmit);
  }
}

function renderMatchmaking() {
  const currentUser = getCurrentUser();
  const pairings = getOpenPairings();

  matchmakingPanel.innerHTML = `
    ${
      currentUser && isAdmin(currentUser)
        ? '<button id="roll-pairings" class="button button--primary" type="button">Naechste Runde ausrollen</button>'
        : '<p class="empty-state">Nur der Admin darf neue Begegnungen erzeugen.</p>'
    }
    <div class="list">
      ${
        pairings.length === 0
          ? '<p class="empty-state">Keine offenen Paarungen. Du kannst eine neue Runde ausrollen.</p>'
          : pairings
              .map((match) => {
                const playerA = getPlayerById(match.playerAId);
                const playerB = getPlayerById(match.playerBId);
                return `
                  <div class="pairing">
                    <div>
                      <strong>${escapeHtml(playerA?.name ?? "Unbekannt")}</strong>
                      <p class="hint">${escapeHtml(playerA?.faction ?? "")}</p>
                    </div>
                    <div class="versus">VS</div>
                    <div>
                      <strong>${escapeHtml(playerB?.name ?? "Unbekannt")}</strong>
                      <p class="hint">${escapeHtml(playerB?.faction ?? "")}</p>
                    </div>
                  </div>
                `;
              })
              .join("")
      }
    </div>
  `;

  const rollButton = document.querySelector("#roll-pairings");
  if (rollButton) {
    rollButton.addEventListener("click", rollPairings);
  }
}

function renderResults() {
  const currentUser = getCurrentUser();
  const pairings = currentUser
    ? getOpenPairings().filter((match) => {
        if (isAdmin(currentUser)) {
          return true;
        }
        return [match.playerAId, match.playerBId].includes(currentUser.playerId);
      })
    : [];

  if (!currentUser) {
    resultsPanel.innerHTML = '<p class="empty-state">Bitte einloggen, um Resultate hochzuladen.</p>';
    return;
  }

  resultsPanel.innerHTML = `
    ${
      pairings.length === 0
        ? '<p class="empty-state">Es gibt aktuell keine offenen Paarungen.</p>'
        : `
          <form class="stack" data-action="report-result">
            <label>Paarung
              <select name="matchId" required>
                <option value="">Bitte waehlen</option>
                ${pairings
                  .map((match) => {
                    const playerA = getPlayerById(match.playerAId);
                    const playerB = getPlayerById(match.playerBId);
                    return `<option value="${match.id}">${escapeHtml(playerA?.name ?? "Unbekannt")} vs ${escapeHtml(playerB?.name ?? "Unbekannt")}</option>`;
                  })
                  .join("")}
              </select>
            </label>
            <label>Sieger
              <select name="winnerId" required disabled>
                <option value="">Bitte erst eine Paarung waehlen</option>
              </select>
            </label>
            <label>Notizen / Missionsbericht
              <textarea name="notes" placeholder="Primaries, Agenda, Requisition, dramatische Wendungen..."></textarea>
            </label>
            <button class="button button--primary" type="submit">Ergebnis speichern</button>
          </form>
        `
    }
  `;

  const resultForm = resultsPanel.querySelector("form");
  if (resultForm) {
    resultForm.addEventListener("submit", handleSubmit);
    const matchSelect = resultForm.querySelector('select[name="matchId"]');
    const winnerSelect = resultForm.querySelector('select[name="winnerId"]');
    matchSelect.addEventListener("change", () => {
      winnerSelect.disabled = !matchSelect.value;
      winnerSelect.innerHTML = matchSelect.value
        ? `<option value="">Bitte waehlen</option>${renderWinnerOptions(matchSelect.value)}`
        : '<option value="">Bitte erst eine Paarung waehlen</option>';
    });
  }
}

function renderHistory() {
  const history = [...getCampaign().matches]
    .filter((match) => !match.pending)
    .sort((left, right) => new Date(right.reportedAt) - new Date(left.reportedAt))
    .slice(0, 6);

  historyPanel.innerHTML = `
    <div class="list">
      ${
        history.length === 0
          ? '<p class="empty-state">Noch keine abgeschlossenen Spiele.</p>'
          : history
              .map((match) => {
                const winner = getPlayerById(match.winnerId);
                const loser = getPlayerById(match.loserId);
                return `
                  <article class="match-card">
                    <div class="inline-actions">
                      <span class="badge badge--success">Sieg: ${escapeHtml(winner?.name ?? "Unbekannt")}</span>
                      <span class="badge badge--danger">Niederlage: ${escapeHtml(loser?.name ?? "Unbekannt")}</span>
                    </div>
                    <p>${escapeHtml(match.notes || "Kein Missionsbericht hinterlegt.")}</p>
                  </article>
                `;
              })
              .join("")
      }
    </div>
  `;
}

function bindGlobalEvents() {
  seedDemoButton.addEventListener("click", seedDemoData);
}

function render() {
  renderAuth();
  renderCampaignSummary();
  renderPlayers();
  renderMatchmaking();
  renderResults();
  renderHistory();
}

bindGlobalEvents();
render();
