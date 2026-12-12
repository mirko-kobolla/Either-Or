"use strict";

const MAX_PLAYERS = 24;
const STORAGE_PREFIX = "either-or:";
const peerConfig = {
  debug: 1
};

const DECISION_CONFIG = {
  1: {
    title: "Selbstbewusstsein vs. Vorsicht",
    options: [
      ["confident", "Selbstbewusstsein", "+2 Punkte zum Start von Minispiel 1. Bei einem Fehler: Sperre 40 Sekunden"],
      ["cautious", "Vorsicht", "0 Punkte zum Start. Beim ersten Fehler: keine 20-Sekunden-Sperre"]
    ]
  },
  2: {
    title: "Team vs. Einzelspieler",
    options: [
      ["team-input", "3er-Team + Eingabe", "Als Team spielen und alle Antworten gleichzeitig eingeben"],
      ["team-buzzer", "3er-Team + Buzzern", "Als Team spielen und per Buzzermodus antworten"],
      ["single-input", "Einzelspieler + Eingabe", "Allein spielen und alle Antworten gleichzeitig eingeben"],
      ["single-buzzer", "Einzelspieler + Buzzern", "Allein spielen und per Buzzermodus antworten"]
    ]
  },
  3: {
    title: "Punkteverteilung",
    options: [
      ["egoism", "Egoismus", "Gewinnende Teams: Kapitän +5, Mitglieder je +1"],
      ["devotion", "Hingabe", "Gewinnende Teams: Kapitän +1, Mitglieder je +3"],
      ["sacrifice", "Opfer", "Verlierende Teams: nur dem Kapitän werden 3 Punkte abgezogen"],
      ["blame", "Vorwurf", "Verlierende Teams: nur den Mitgliedern werden je 2 Punkte abgezogen"],
      ["challenge", "Herausforderung", "Einzelspieler: Zusatz-Duell um +3 beziehungsweise -3 Punkte"],
      ["safety", "Sicherheit", "Einzelspieler: Kein Zusatz-Duell"]
    ]
  },
  4: {
    title: "Gemeinwohl vs. Eigeninteresse",
    options: [
      ["common", "Gemeinwohl", "Ab 13 Stimmen erhalten die Top 5 den Gewinn und das Spiel gewinnt ein Preisgeld-Token"],
      ["personal", "Eigeninteresse", "Du erhältst sofort +5 Siegpunkte"]
    ]
  },
  5: {
    title: "Vorteile",
    options: [
      ["no-minus", "Kein Minusbereich", "Deine Punktzahl kann nicht unter 0 sinken"],
      ["same-bid", "Gleiches Gebot", "Beim Rechenturm darfst du dasselbe Gebot nennen"]
    ]
  },
  6: {
    title: "Mehr Zeit",
    options: [
      ["no-extra-time", "Nein", "Die Zeit bleibt unverändert"],
      ["extra-time", "Ja", "Die Zeit wird um 20 Sekunden erhöht"]
    ]
  },
  7: {
    title: "Modus fürs Ausscheidungs-Duell",
    options: [
      ["nomination", "Nominierung", "Ab 12 Stimmen dürfen die Letztplatzierten einen höher platzierten Spieler herausfordern"],
      ["ladder", "Treppen-System", "Ab 13 Stimmen müssen sich die Letztplatzierten von unten nach oben hocharbeiten"]
    ]
  }
};

const elements = {
  entryPanel: document.querySelector("#entry-panel"),
  lobbyPanel: document.querySelector("#lobby-panel"),
  playerName: document.querySelector("#player-name"),
  roomCode: document.querySelector("#room-code"),
  createRoom: document.querySelector("#create-room"),
  joinRoom: document.querySelector("#join-room"),
  entryStatus: document.querySelector("#entry-status"),
  roomHeading: document.querySelector("#room-heading"),
  roomCodeDisplay: document.querySelector("#room-code-display"),
  copyCode: document.querySelector("#copy-code"),
  connectionStatus: document.querySelector("#connection-status"),
  playerCount: document.querySelector("#player-count"),
  playerList: document.querySelector("#player-list"),
  leaveRoom: document.querySelector("#leave-room"),
  startGame: document.querySelector("#start-game"),
  lobbyStatus: document.querySelector("#lobby-status"),
  lobbyPanel: document.querySelector("#lobby-panel"),
  gamePanel: document.querySelector("#game-panel"),
  gamePhaseLabel: document.querySelector("#game-phase-label"),
  gameTitle: document.querySelector("#game-title"),
  gameConnectionStatus: document.querySelector("#game-connection-status"),
  choiceCard: document.querySelector("#choice-card"),
  choiceDescription: document.querySelector("#choice-description"),
  choiceOptions: document.querySelector("#choice-options"),
  choiceStatus: document.querySelector("#choice-status"),
  choiceTimer: document.querySelector("#choice-timer"),
  submissionCount: document.querySelector("#submission-count"),
  scoreList: document.querySelector("#score-list"),
  hostControls: document.querySelector("#host-controls"),
  cancelChoice: document.querySelector("#cancel-choice"),
  resolveChoice: document.querySelector("#resolve-choice"),
  gameStatus: document.querySelector("#game-status")
};

let role = null;
let peer = null;
let hostConnection = null;
let roomCode = null;
let isHost = false;
let hostConnections = new Map();
let lobbyState = null;
let selfToken = null;
let ownPlayerId = null;
let ownChoice = null;
let timerHandle = null;

function createToken() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function getToken() {
  if (!selfToken) {
    selfToken = localStorage.getItem(`${STORAGE_PREFIX}player-token`) || createToken();
    localStorage.setItem(`${STORAGE_PREFIX}player-token`, selfToken);
  }
  return selfToken;
}

function setStatus(element, message, type = "") {
  element.textContent = message;
  element.className = `status${type ? ` ${type}` : ""}`;
}

function normalizeCode(value) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

function generateCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () =>
    alphabet[Math.floor(Math.random() * alphabet.length)]
  ).join("");
}

function peerIdFor(code) {
  return `either-or-${code.toLowerCase()}`;
}

function sanitizeName(value) {
  return value.trim().replace(/\s+/g, " ").slice(0, 24);
}

function storageKey(code) {
  return `${STORAGE_PREFIX}room:${code}`;
}

function saveHostState() {
  if (isHost && lobbyState) {
    const serializable = {
      code: lobbyState.code,
      phase: lobbyState.phase,
      decision: lobbyState.decision,
      scores: lobbyState.scores,
      eventLog: lobbyState.eventLog,
      teams: lobbyState.teams,
      rectangleMode: lobbyState.rectangleMode,
      prizeMission: lobbyState.prizeMission,
      prizeTopFive: lobbyState.prizeTopFive,
      memoryPokerExtraTime: lobbyState.memoryPokerExtraTime,
      eliminationMode: lobbyState.eliminationMode,
      minigame: lobbyState.minigame,
      cubeCount: lobbyState.cubeCount,
      players: lobbyState.players.map(({ connectionId, connection, choice, ...player }) => ({
        ...player,
        choice
      }))
    };
    localStorage.setItem(storageKey(roomCode), JSON.stringify(serializable));
  }
}

function loadHostState(code) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(code)));
  } catch {
    return null;
  }
}

function getPublicState() {
  return {
    code: roomCode,
    phase: lobbyState.phase,
    decision: lobbyState.decision,
    scores: lobbyState.scores,
    eventLog: lobbyState.eventLog,
    submissionCount: lobbyState.players.filter(player => player.choice).length,
    teams: lobbyState.teams,
    rectangleMode: lobbyState.rectangleMode,
    prizeMission: lobbyState.prizeMission,
    prizeTopFive: lobbyState.prizeTopFive,
    memoryPokerExtraTime: lobbyState.memoryPokerExtraTime,
    eliminationMode: lobbyState.eliminationMode,
    minigame: lobbyState.minigame,
    cubeCount: lobbyState.cubeCount,
    players: lobbyState.players.map(player => ({
      id: player.id,
      name: player.name,
      host: player.host,
      connected: player.connected,
      score: lobbyState.scores?.[player.id] || 0,
      choice: lobbyState.decision?.resolved ? player.choice : null
    }))
  };
}

function send(connection, message) {
  if (connection && connection.open) {
    connection.send(message);
  }
}

function broadcastState() {
  if (!lobbyState) return;
  const state = getPublicState();
  for (const [playerId, connection] of hostConnections) {
    const player = lobbyState.players.find(item => item.id === playerId);
    send(connection, {
      type: "STATE_SYNC",
      state,
      privateChoice: lobbyState.phase?.startsWith("CHOICE_") ? player?.choice || null : null
    });
  }
}

function playerByToken(token) {
  return lobbyState?.players.find(player => player.token === token);
}

function addHostConnection(connection) {
  connection.on("open", () => {
    connection.on("data", data => handleHostMessage(connection, data));
  });
  connection.on("close", () => {
    const playerId = connection.playerId;
    if (playerId) markDisconnected(playerId);
  });
  connection.on("error", error => {
    setStatus(elements.lobbyStatus, `Verbindungsfehler: ${error.type || "Unbekannt"}`, "error");
  });
}

function markDisconnected(playerId) {
  const player = lobbyState?.players.find(item => item.id === playerId);
  if (!player) return;
  player.connected = false;
  hostConnections.delete(player.id);
  saveHostState();
  broadcastState();
  renderLobby();
}

function resolveChoiceOne() {
  let confidentCount = 0;
  let cautiousCount = 0;

  lobbyState.scores ||= {};
  lobbyState.eventLog ||= [];

  for (const player of lobbyState.players) {
    lobbyState.scores[player.id] ||= 0;
    if (player.choice === "confident") {
      confidentCount++;
      lobbyState.scores[player.id] += 2;
      player.minigameOneAdvantage = "confident";
    } else if (player.choice === "cautious") {
      cautiousCount++;
      player.minigameOneAdvantage = "cautious";
      player.cubesFirstErrorImmune = true;
    } else {
      player.minigameOneAdvantage = "none";
    }
  }

  lobbyState.decision.resolved = true;
  lobbyState.decision.result = {
    confidentCount,
    cautiousCount,
    text: "Die Entscheidungen sind aufgelöst."
  };
  lobbyState.eventLog.push({
    at: Date.now(),
    text: `Entscheidung 1: ${confidentCount} Selbstbewusstsein, ${cautiousCount} Vorsicht.`
  });
  saveHostState();
  broadcastState();
  showGame();
}

function startDecision(number) {
  if (!DECISION_CONFIG[number] || !lobbyState) return;
  lobbyState.phase = `CHOICE_${number}`;
  lobbyState.decision = {
    number,
    title: DECISION_CONFIG[number].title,
    deadline: Date.now() + 60 * 1000,
    resolved: false,
    result: null
  };
  lobbyState.scores ||= {};
  lobbyState.eventLog ||= [];
  for (const player of lobbyState.players) {
    player.choice = null;
    lobbyState.scores[player.id] ||= 0;
  }
  lobbyState.eventLog.push({ at: Date.now(), text: `Entscheidung ${number} wurde enthüllt: ${DECISION_CONFIG[number].title}.` });
  saveHostState();
  broadcastState();
  showGame();
}

function resolveDecision() {
  const number = lobbyState.decision?.number;
  if (!number || lobbyState.decision.resolved) return;

  const counts = {};
  lobbyState.scores ||= {};
  lobbyState.eventLog ||= [];

  for (const player of lobbyState.players) {
    lobbyState.scores[player.id] ||= 0;
    if (player.choice) counts[player.choice] = (counts[player.choice] || 0) + 1;
  }

  if (number === 1) {
    for (const player of lobbyState.players) {
      if (player.choice === "confident") {
        lobbyState.scores[player.id] += 2;
        player.minigameOneAdvantage = "confident";
      } else if (player.choice === "cautious") {
        player.minigameOneAdvantage = "cautious";
        player.cubesFirstErrorImmune = true;
      }
    }
  } else if (number === 2) {
    const teamPlayers = lobbyState.players.filter(player => String(player.choice || "").startsWith("team"));
    const teamMode = teamPlayers.some(player => String(player.choice).endsWith("buzzer")) ? "buzzer" : "input";
    lobbyState.rectangleMode = teamMode;
    lobbyState.teams = [];
    for (let index = 0; index < teamPlayers.length; index += 3) {
      const members = teamPlayers.slice(index, index + 3);
      if (members.length === 3) {
        lobbyState.teams.push({
          id: lobbyState.teams.length + 1,
          memberIds: members.map(member => member.id),
          captainId: members[0].id
        });
      }
    }
  } else if (number === 4) {
    if ((counts.common || 0) >= 13) {
      lobbyState.prizeMission = {
        achieved: true,
        token: "Token of Prize"
      };
      const topPlayers = [...lobbyState.players]
        .sort((a, b) => (lobbyState.scores[b.id] || 0) - (lobbyState.scores[a.id] || 0))
        .slice(0, 5);
      lobbyState.prizeTopFive = topPlayers.map(player => player.id);
    }
    for (const player of lobbyState.players) {
      if (player.choice === "personal") lobbyState.scores[player.id] += 5;
    }
  } else if (number === 5) {
    for (const player of lobbyState.players) {
      player.noMinus = player.choice === "no-minus";
      player.equalBid = player.choice === "same-bid";
    }
  } else if (number === 6) {
    lobbyState.memoryPokerExtraTime = (counts["extra-time"] || 0) >= 13;
  } else if (number === 7) {
    lobbyState.eliminationMode = (counts.nomination || 0) >= 12
      ? "nomination"
      : (counts.ladder || 0) >= 13
        ? "ladder"
        : "none";
  }

  lobbyState.decision.resolved = true;
  lobbyState.decision.result = {
    counts,
    text: Object.entries(counts).map(([choice, count]) => `${choice}: ${count}`).join(", ")
  };
  lobbyState.eventLog.push({
    at: Date.now(),
    text: `Entscheidung ${number}: ${lobbyState.decision.result.text || "Keine Abgabe"}`
  });
  saveHostState();
  broadcastState();
  showGame();
}

function startMinigame(type) {
  if (!lobbyState) return;
  lobbyState.phase = `MINIGAME_${type.toUpperCase()}`;
  lobbyState.minigame = {
    type,
    resolved: false,
    answers: {},
    ranks: [],
    wrongUntil: {},
    wins: {},
    target: null,
    bids: {},
    builderId: null,
    builderSeconds: 30,
    cards: [],
    community: [],
    selections: {},
    bets: {},
    duel: null,
    ladderIndex: 0
  };

  if (type === "rectangles") {
    lobbyState.minigame.rows = 3 + Math.floor(Math.random() * 4);
    lobbyState.minigame.columns = 3 + Math.floor(Math.random() * 4);
  }
  if (type === "tower") {
    lobbyState.minigame.target = 10 + Math.floor(Math.random() * 90);
  }
  if (type === "cubes") {
    lobbyState.cubeCount = 18 + Math.floor(Math.random() * 35);
  }
  if (type === "poker") {
    lobbyState.minigame.cards = createPokerDeck().sort(() => Math.random() - 0.5).slice(0, 16);
  }

  lobbyState.eventLog ||= [];
  lobbyState.eventLog.push({ at: Date.now(), text: `Minispiel ${type} wurde gestartet.` });
  saveHostState();
  broadcastState();
  showGame();
}

function createPokerDeck() {
  const suits = ["H", "D", "C", "S"];
  const ranks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const deck = [];
  for (const suit of suits) {
    for (const rank of ranks) deck.push({ suit, rank });
  }
  return deck.sort(() => Math.random() - 0.5);
}

function handleHostMessage(connection, data) {
  if (!data || typeof data !== "object") return;

  if (data.type === "START_MINIGAME") {
    if (!["cubes", "rectangles", "tower", "poker"].includes(data.game)) return;
    startMinigame(data.game);
    return;
  }

  if (data.type === "SUBMIT_MINIGAME") {
    if (!lobbyState.phase?.startsWith("MINIGAME_") || lobbyState.minigame?.resolved) return;
    const player = lobbyState.players.find(item => item.id === connection.playerId);
    if (!player) return;
    const game = lobbyState.minigame;
    const now = Date.now();

    if (game.type === "cubes") {
      if (game.ranks.includes(player.id) || (game.wrongUntil[player.id] || 0) > now) return;
      const answer = Number(data.answer);
      const count = lobbyState.cubeCount;
      if (!Number.isInteger(answer) || Number.isNaN(answer)) return;
      if (answer === count) {
        game.ranks.push(player.id);
        if (game.ranks.length === lobbyState.players.filter(p => p.connected).length - 1) game.resolved = true;
      } else {
        const lockSeconds = player.minigameOneAdvantage === "confident" ? 40 : player.cubesFirstErrorImmune ? 0 : 20;
        if (lockSeconds > 0) game.wrongUntil[player.id] = now + lockSeconds * 1000;
      }
    }

    if (game.type === "rectangles") {
      const answer = Number(data.answer);
      const expected = (game.rows * (game.rows + 1) / 2) * (game.columns * (game.columns + 1) / 2);
      if (answer === expected) {
        game.wins[player.id] = (game.wins[player.id] || 0) + 1;
        if (game.wins[player.id] >= 2) game.ranks.push(player.id);
        if (game.ranks.length >= lobbyState.players.filter(p => p.connected).length) game.resolved = true;
      }
    }

    if (game.type === "tower") {
      const bid = Number(data.answer);
      if (Number.isInteger(bid) && bid > 0) game.bids[player.id] = bid;
    }

    if (game.type === "poker") {
      if (!Array.isArray(data.positions)) return;
      const positions = data.positions.map(Number).filter((value, index, array) =>
        Number.isInteger(value) && value >= 0 && value < 16 && array.indexOf(value) === index
      ).slice(0, 2);
      if (positions.length === 2) game.selections[player.id] = positions;
    }

    saveHostState();
    broadcastState();
    renderGame();
    return;
  }

  if (data.type === "START_DECISION") {
    if (lobbyState.phase !== "LOBBY") return;
    const number = Number(data.number);
    if (number >= 1 && number <= 7) startDecision(number);
    return;
  }

  if (data.type === "SUBMIT_DECISION") {
    if (!lobbyState.phase?.startsWith("CHOICE_") || lobbyState.decision?.resolved) return;
    const number = lobbyState.decision.number;
    const allowed = DECISION_CONFIG[number]?.options.map(option => option[0]) || [];
    if (!allowed.includes(data.choice)) return;
    if (lobbyState.decision.deadline && Date.now() > lobbyState.decision.deadline) {
      send(connection, { type: "ERROR", code: "CHOICE_CLOSED", message: "Die Abgabefrist ist abgelaufen." });
      return;
    }
    const player = lobbyState.players.find(item => item.id === connection.playerId);
    if (!player) return;
    player.choice = data.choice;
    saveHostState();
    broadcastState();
    return;
  }

  if (data.type === "RESOLVE_DECISION") {
    if (!lobbyState.phase?.startsWith("CHOICE_") || lobbyState.decision?.resolved) return;
    resolveDecision();
    return;
  }

  if (data.type === "START_CHOICE_1") {
    if (lobbyState.phase !== "LOBBY") return;
    lobbyState.phase = "CHOICE_1";
    lobbyState.decision = {
      number: 1,
      title: "Selbstbewusstsein vs. Vorsicht",
      deadline: Date.now() + 60 * 1000,
      resolved: false,
      result: null
    };
    lobbyState.scores ||= {};
    lobbyState.eventLog ||= [];
    for (const player of lobbyState.players) {
      player.choice = null;
      lobbyState.scores[player.id] ||= 0;
    }
    lobbyState.eventLog.push({ at: Date.now(), text: "Entscheidung 1 wurde enthüllt." });
    saveHostState();
    broadcastState();
    renderLobby();
    showGame();
    return;
  }

  if (data.type === "CHOICE_1") {
    if (lobbyState.phase !== "CHOICE_1" || lobbyState.decision?.resolved) return;
    if (!["confident", "cautious"].includes(data.choice)) return;
    if (lobbyState.decision.deadline && Date.now() > lobbyState.decision.deadline) {
      send(connection, { type: "ERROR", code: "CHOICE_CLOSED", message: "Die Abgabefrist ist abgelaufen." });
      return;
    }
    const player = lobbyState.players.find(item => item.id === connection.playerId);
    if (!player) return;
    player.choice = data.choice;
    saveHostState();
    broadcastState();
    return;
  }

  if (data.type === "RESOLVE_CHOICE_1") {
    if (lobbyState.phase !== "CHOICE_1" || lobbyState.decision?.resolved) return;
    resolveChoiceOne();
    return;
  }

  if (data.type === "RETURN_LOBBY") {
    lobbyState.phase = "LOBBY";
    lobbyState.decision = null;
    lobbyState.eventLog ||= [];
    lobbyState.eventLog.push({ at: Date.now(), text: "Die Runde wurde zur Lobby zurückgesetzt." });
    for (const player of lobbyState.players) player.choice = null;
    saveHostState();
    broadcastState();
    renderLobby();
    showLobby(roomCode);
    return;
  }

  if (data.type === "HELLO") {
    const name = sanitizeName(data.name);
    if (!name) {
      send(connection, { type: "ERROR", code: "INVALID_NAME", message: "Bitte einen Spielernamen eingeben." });
      return;
    }

    let player = playerByToken(data.token);
    if (player) {
      player.name = name;
      player.connected = true;
    } else {
      if (lobbyState.phase !== "LOBBY") {
        send(connection, { type: "ERROR", code: "GAME_STARTED", message: "Das Spiel hat bereits begonnen." });
        return;
      }
      if (lobbyState.players.filter(item => item.connected).length >= MAX_PLAYERS) {
        send(connection, { type: "ERROR", code: "ROOM_FULL", message: "Der Raum ist voll." });
        return;
      }
      player = {
        id: data.token,
        token: data.token,
        name,
        host: false,
        connected: true
      };
      lobbyState.players.push(player);
    }

    connection.playerId = player.id;
    hostConnections.set(player.id, connection);
    saveHostState();
    broadcastState();
    renderLobby();
    send(connection, {
      type: "WELCOME",
      playerId: player.id,
      state: getPublicState(),
      privateChoice: lobbyState.phase?.startsWith("CHOICE_") ? player.choice || null : null
    });
  }
}

function showLobby(code) {
  roomCode = code;
  elements.roomCodeDisplay.textContent = code;
  elements.roomHeading.textContent = `Raum ${code}`;
  elements.entryPanel.classList.add("hidden");
  elements.lobbyPanel.classList.remove("hidden");
  elements.gamePanel.classList.add("hidden");
  elements.roomCode.value = code;
  const url = new URL(window.location.href);
  url.searchParams.set("room", code);
  history.replaceState({}, "", url);
  renderLobby();
}

function showGame() {
  if (!lobbyState) return;
  elements.entryPanel.classList.add("hidden");
  elements.lobbyPanel.classList.add("hidden");
  elements.gamePanel.classList.remove("hidden");
  renderGame();
}

function formatRemaining(deadline) {
  if (!deadline) return "--:--";
  const remaining = Math.max(0, deadline - Date.now());
  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function renderMinigame() {
  const game = lobbyState.minigame;
  elements.choiceCard.hidden = false;
  elements.gameConnectionStatus.textContent = game.resolved ? "Minispiel beendet" : "Minispiel aktiv";
  elements.choiceOptions.replaceChildren();
  elements.choiceDescription.textContent = "";
  elements.choiceTimer.textContent = "Aktiv";
  elements.hostControls.classList.toggle("hidden", !isHost);
  elements.resolveChoice.disabled = false;

  if (game.type === "cubes") {
    elements.gamePhaseLabel.textContent = "Minispiel 1";
    elements.gameTitle.textContent = "Count the Cubes";
    elements.choiceDescription.textContent = "Zählt alle Würfel, einschließlich der verdeckten Würfel.";
    const cubeView = document.createElement("div");
    cubeView.className = "cube-preview";
    cubeView.textContent = "🧊".repeat(12);
    const form = document.createElement("div");
    form.className = "join-row";
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.placeholder = "Gesamtanzahl";
    input.id = "cube-answer";
    const submit = document.createElement("button");
    submit.textContent = "Antwort senden";
    submit.onclick = () => submitMinigameAnswer(input.value);
    form.append(input, submit);
    elements.choiceOptions.append(cubeView, form);
    elements.submissionCount.textContent = `${game.ranks.length} richtig`;
  } else if (game.type === "rectangles") {
    elements.gamePhaseLabel.textContent = "Minispiel 2";
    elements.gameTitle.textContent = "Count the Rectangles";
    elements.choiceDescription.textContent = `Zählt alle Rechtecke in einem ${game.rows} × ${game.columns} Raster.`;
    const grid = document.createElement("div");
    grid.className = "rectangle-preview";
    grid.style.setProperty("--columns", game.columns);
    grid.textContent = "■ ".repeat(game.rows * game.columns);
    const form = document.createElement("div");
    form.className = "join-row";
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.placeholder = "Anzahl Rechtecke";
    input.id = "rectangle-answer";
    const submit = document.createElement("button");
    submit.textContent = "Antwort senden";
    submit.onclick = () => submitMinigameAnswer(input.value);
    form.append(input, submit);
    elements.choiceOptions.append(grid, form);
    elements.submissionCount.textContent = `${Object.values(game.wins).filter(wins => wins >= 2).length} fertig`;
  } else if (game.type === "tower") {
    elements.gamePhaseLabel.textContent = "Minispiel 3";
    elements.gameTitle.textContent = "Rechenturm";
    elements.choiceDescription.textContent = `Zielzahl: ${game.target}. Nennt eure benötigte Zugzahl.`;
    const form = document.createElement("div");
    form.className = "join-row";
    const input = document.createElement("input");
    input.type = "number";
    input.min = "1";
    input.placeholder = "Zugzahl";
    input.id = "tower-bid";
    const submit = document.createElement("button");
    submit.textContent = "Gebot senden";
    submit.onclick = () => submitMinigameAnswer(input.value);
    form.append(input, submit);
    elements.choiceOptions.append(form);
    elements.submissionCount.textContent = `${Object.keys(game.bids).length} Gebote`;
  } else if (game.type === "poker") {
    elements.gamePhaseLabel.textContent = "Minispiel 4";
    elements.gameTitle.textContent = "Memory Poker";
    elements.choiceDescription.textContent = "Wählt zwei Kartenpositionen aus dem 4 × 4-Raster.";
    const grid = document.createElement("div");
    grid.className = "poker-grid";
    const selections = new Set(game.selections?.[getToken()] || []);
    for (let index = 0; index < 16; index++) {
      const card = document.createElement("button");
      card.type = "button";
      card.textContent = selections.has(index) ? "♥" : "?";
      card.className = selections.has(index) ? "poker-card selected" : "poker-card";
      card.onclick = () => {
        if (selections.has(index)) selections.delete(index);
        else if (selections.size < 2) selections.add(index);
        submitPokerPositions([...selections]);
      };
      grid.append(card);
    }
    elements.choiceOptions.append(grid);
    elements.submissionCount.textContent = `${Object.keys(game.selections).length} Auswahlen`;
  }

  if (game.resolved) {
    elements.choiceDescription.textContent = "Das Minispiel wurde beendet.";
  }

  const names = lobbyState.minigame?.ranks || [];
  const orderedGames = ["cubes", "rectangles", "tower", "poker"];
  const index = orderedGames.indexOf(game.type);
  elements.resolveChoice.textContent = game.resolved
    ? (index < orderedGames.length - 1 ? "Nächstes Minispiel" : "Minispiele abgeschlossen")
    : "Minispiel auflösen";
  elements.resolveChoice.disabled = game.resolved && index === orderedGames.length - 1;
}

function submitMinigameAnswer(answer) {
  if (!lobbyState?.phase?.startsWith("MINIGAME_")) return;
  if (isHost) {
    const hostPlayer = lobbyState.players.find(player => player.host);
    if (!hostPlayer) return;
    const game = lobbyState.minigame;
    if (game.type === "tower") {
      const bid = Number(answer);
      if (Number.isInteger(bid) && bid > 0) game.bids[hostPlayer.id] = bid;
    } else if (game.type === "rectangles") {
      const expected = (game.rows * (game.rows + 1) / 2) * (game.columns * (game.columns + 1) / 2);
      if (Number(answer) === expected) {
        game.wins[hostPlayer.id] = (game.wins[hostPlayer.id] || 0) + 1;
        if (game.wins[hostPlayer.id] >= 2) game.ranks.push(hostPlayer.id);
      }
    } else if (game.type === "cubes") {
      if (Number(answer) === lobbyState.cubeCount && !game.ranks.includes(hostPlayer.id)) {
        game.ranks.push(hostPlayer.id);
      }
    }
    saveHostState();
    broadcastState();
    renderMinigame();
  } else if (hostConnection) {
    send(hostConnection, { type: "SUBMIT_MINIGAME", answer });
  }
}

function submitPokerPositions(positions) {
  if (!lobbyState?.minigame) return;
  if (isHost) {
    const hostPlayer = lobbyState.players.find(player => player.host);
    if (!hostPlayer) return;
    lobbyState.minigame.selections[hostPlayer.id] = positions;
  } else if (hostConnection) {
    send(hostConnection, { type: "SUBMIT_MINIGAME", positions });
  }
  saveHostState();
  broadcastState();
  renderMinigame();
}

function resolveMinigame() {
  const game = lobbyState?.minigame;
  if (!game) return;

  lobbyState.scores ||= {};
  lobbyState.eventLog ||= [];

  if (game.type === "rectangles") {
    for (const team of lobbyState.teams || []) {
      const winning = team.memberIds.some(id => (game.wins[id] || 0) >= 2);
      for (const id of team.memberIds) {
        lobbyState.scores[id] ||= 0;
        if (winning) lobbyState.scores[id] += 7 / 3;
        else lobbyState.scores[id] -= 4 / 3;
      }
    }
    for (const player of lobbyState.players) {
      lobbyState.scores[player.id] ||= 0;
      if (!lobbyState.teams?.some(team => team.memberIds.includes(player.id))) {
        if ((game.wins[player.id] || 0) >= 2) lobbyState.scores[player.id] += 7;
        else lobbyState.scores[player.id] -= 3;
      }
    }
  }

  if (game.type === "tower") {
    const entries = Object.entries(game.bids).map(([id, bid]) => ({ id, bid }));
    entries.sort((a, b) => a.bid - b.bid);
    const lowest = entries[0];
    if (lowest) {
      const player = lobbyState.players.find(item => item.id === lowest.id);
      if (player) {
        lobbyState.scores[lowest.id] ||= 0;
        lobbyState.scores[lowest.id] += 1;
      }
    }
  }

  game.resolved = true;
  lobbyState.eventLog.push({ at: Date.now(), text: `Minispiel ${game.type} wurde aufgelöst.` });
  saveHostState();
  broadcastState();
  renderGame();
}

function renderGame() {
  if (!lobbyState) return;
  const decision = lobbyState.decision;
  const resolved = Boolean(decision?.resolved);
  const number = decision?.number || 1;
  const config = DECISION_CONFIG[number];
  if (lobbyState.phase?.startsWith("MINIGAME_") && lobbyState.minigame) {
    renderMinigame();
    return;
  }
  elements.gameConnectionStatus.textContent = resolved
    ? "Aufgelöst"
    : "Entscheidung aktiv";
  elements.choiceCard.hidden = !decision;
  elements.gamePhaseLabel.textContent = resolved
    ? `Entscheidung ${number} - Aufgelöst`
    : `Entscheidung ${number}`;
  elements.gameTitle.textContent = config?.title || "Entscheidung";
  elements.choiceDescription.textContent = resolved
    ? decision.result.text
    : "Entscheidet euch geheim. Die Auswahl bleibt bis zur Auflösung verborgen.";

  const connectedCount = lobbyState.players.filter(player => player.connected).length;
  const submissionCount = isHost
    ? lobbyState.players.filter(player => player.choice).length
    : lobbyState.submissionCount || 0;
  elements.submissionCount.textContent = `${submissionCount} / ${connectedCount}`;

  elements.choiceOptions.replaceChildren();
  for (const [choice, title, detail] of config?.options || []) {
    const button = document.createElement("button");
    button.className = "choice-option";
    button.dataset.choice = choice;
    const strong = document.createElement("strong");
    const span = document.createElement("span");
    strong.textContent = resolved
      ? `${title} - ${decision.result.counts[choice] || 0}`
      : title;
    span.textContent = detail;
    button.append(strong, span);
    button.classList.toggle("selected", ownChoice === choice);
    button.disabled = resolved || lobbyState.phase !== `CHOICE_${number}`;
    elements.choiceOptions.append(button);
  }

  elements.hostControls.classList.toggle("hidden", !isHost);
  elements.resolveChoice.textContent = resolved
    ? (number < 7 ? "Nächste Entscheidung" : "Minispiel 1 starten")
    : "Entscheidung auflösen";
  elements.resolveChoice.disabled = false;
  elements.choiceTimer.textContent = resolved ? "Beendet" : formatRemaining(decision?.deadline);

  const sortedPlayers = [...lobbyState.players]
    .filter(player => player.connected)
    .sort((a, b) =>
      ((lobbyState.scores?.[b.id] ?? b.score ?? 0) - (lobbyState.scores?.[a.id] ?? a.score ?? 0))
      || a.name.localeCompare(b.name, "de")
    );
  elements.scoreList.replaceChildren();
  for (const player of sortedPlayers) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = player.name;
    const score = document.createElement("strong");
    score.textContent = `${lobbyState.scores?.[player.id] ?? player.score ?? 0} P`;
    item.append(name, score);
    elements.scoreList.append(item);
  }

  if (timerHandle) clearInterval(timerHandle);
  if (!resolved && decision?.deadline) {
    timerHandle = setInterval(() => {
      const remaining = formatRemaining(decision.deadline);
      elements.choiceTimer.textContent = remaining;
      if (remaining === "0:00") clearInterval(timerHandle);
    }, 250);
  }
}

function renderLobby() {
  if (!lobbyState) return;
  elements.playerCount.textContent = `${lobbyState.players.filter(player => player.connected).length} / ${MAX_PLAYERS}`;
  elements.playerList.replaceChildren();

  for (const player of lobbyState.players) {
    if (!player.connected) continue;
    const item = document.createElement("li");
    item.textContent = player.name;
    if (player.host) item.classList.add("host");
    elements.playerList.append(item);
  }

  elements.startGame.classList.toggle("hidden", !isHost);
  elements.startGame.disabled = lobbyState.players.filter(player => player.connected).length < 1;
}

function createRoom(codeOverride = null) {
  const name = sanitizeName(elements.playerName.value);
  if (!name) {
    setStatus(elements.entryStatus, "Bitte einen Spielernamen eingeben.", "error");
    elements.playerName.focus();
    return;
  }

  localStorage.setItem(`${STORAGE_PREFIX}name`, name);
  let code = typeof codeOverride === "string"
    ? normalizeCode(codeOverride)
    : generateCode();
  if (!code) code = generateCode();
  localStorage.setItem(`${STORAGE_PREFIX}host-room`, code);
  elements.createRoom.disabled = true;
  setStatus(elements.entryStatus, "Raum wird erstellt...");
  let attempts = 0;

  const attemptCreate = () => {
    const existing = peer;
    if (existing) existing.destroy();

    peer = new Peer(peerIdFor(code), peerConfig);
    peer.on("open", () => {
      role = "host";
      isHost = true;
      const saved = loadHostState(code);
      const hostToken = getToken();
      lobbyState = {
        code,
        phase: saved?.phase || "LOBBY",
        decision: saved?.decision || null,
        scores: saved?.scores || {},
        eventLog: saved?.eventLog || [],
        teams: saved?.teams || [],
        rectangleMode: saved?.rectangleMode || null,
        prizeMission: saved?.prizeMission || null,
        prizeTopFive: saved?.prizeTopFive || [],
        memoryPokerExtraTime: saved?.memoryPokerExtraTime || false,
        eliminationMode: saved?.eliminationMode || null,
        minigame: saved?.minigame || null,
        cubeCount: saved?.cubeCount || null,
        players: saved?.players
          ? saved.players
          : [{
              id: hostToken,
              token: hostToken,
              name,
              host: true,
              connected: true
            }]
      };

      if (!lobbyState.players.some(player => player.token === hostToken)) {
        lobbyState.players.unshift({
          id: hostToken,
          token: hostToken,
          name,
          host: true,
          connected: true
        });
      } else {
        const hostPlayer = lobbyState.players.find(player => player.token === hostToken);
        hostPlayer.name = name;
        hostPlayer.host = true;
        hostPlayer.connected = true;
        if (lobbyState.phase?.startsWith("CHOICE_")) ownChoice = hostPlayer.choice || null;
      }

      elements.connectionStatus.textContent = "Verbunden";
      if (lobbyState.phase?.startsWith("CHOICE_")) {
        showLobby(code);
        showGame();
      } else if (lobbyState.phase?.startsWith("MINIGAME_")) {
        showLobby(code);
        showGame();
      } else {
        showLobby(code);
      }
      saveHostState();
      setStatus(elements.lobbyStatus, "Der Raum ist bereit.");
    });
    peer.on("connection", connection => addHostConnection(connection));
    peer.on("error", error => {
      if (error.type === "unavailable-id" && attempts < 5) {
        attempts++;
        code = generateCode();
        attemptCreate();
      } else {
        elements.createRoom.disabled = false;
        setStatus(elements.entryStatus, `Raum konnte nicht erstellt werden: ${error.type || "Unbekannter Fehler"}`, "error");
      }
    });
  };

  attemptCreate();
}

function joinRoom() {
  const name = sanitizeName(elements.playerName.value);
  const code = normalizeCode(elements.roomCode.value);
  if (!name) {
    setStatus(elements.entryStatus, "Bitte einen Spielernamen eingeben.", "error");
    elements.playerName.focus();
    return;
  }
  if (code.length !== 6) {
    setStatus(elements.entryStatus, "Der Raumcode muss aus 6 Zeichen bestehen.", "error");
    elements.roomCode.focus();
    return;
  }

  localStorage.setItem(`${STORAGE_PREFIX}name`, name);
  elements.joinRoom.disabled = true;
  setStatus(elements.entryStatus, "Verbinde...");

  role = "client";
  isHost = false;
  roomCode = code;
  lobbyState = { code, phase: "LOBBY", players: [] };
  showLobby(code);

  peer = new Peer(undefined, peerConfig);
  peer.on("open", () => {
    hostConnection = peer.connect(peerIdFor(code), {
      reliable: true,
      serialization: "json"
    });
    hostConnection.on("open", () => {
      elements.connectionStatus.textContent = "Verbunden";
      send(hostConnection, {
        type: "HELLO",
        name,
        token: getToken()
      });
    });
    hostConnection.on("data", data => handleClientMessage(data));
    hostConnection.on("close", () => {
      elements.connectionStatus.textContent = "Getrennt";
      setStatus(elements.lobbyStatus, "Verbindung verloren. Neu laden, um wieder beizutreten.", "error");
      for (const player of lobbyState.players) player.connected = false;
      renderLobby();
    });
    hostConnection.on("error", error => {
      elements.connectionStatus.textContent = "Getrennt";
      setStatus(elements.lobbyStatus, `Verbindung fehlgeschlagen: ${error.type || "Unbekannter Fehler"}`, "error");
    });
  });
  peer.on("error", error => {
    elements.joinRoom.disabled = false;
    elements.connectionStatus.textContent = "Getrennt";
    const message = error.type === "peer-unavailable"
      ? "Der Raum wurde nicht gefunden."
      : `Verbindung fehlgeschlagen: ${error.type || "Unbekannter Fehler"}`;
    setStatus(elements.lobbyStatus, message, "error");
  });
}

function handleClientMessage(data) {
  if (!data || typeof data !== "object") return;

  if (data.type === "WELCOME") {
    lobbyState = data.state;
    ownPlayerId = data.playerId;
    ownChoice = data.privateChoice || null;
    elements.joinRoom.disabled = false;
    elements.connectionStatus.textContent = "Verbunden";
    setStatus(elements.lobbyStatus, "Erfolgreich beigetreten.");
    renderLobby();
  }

  if (data.type === "STATE_SYNC") {
    lobbyState = data.state;
    ownChoice = data.privateChoice || null;
    elements.connectionStatus.textContent = "Verbunden";
    if (lobbyState.phase?.startsWith("CHOICE_")) {
      showGame();
    } else if (lobbyState.phase?.startsWith("MINIGAME_")) {
      showGame();
    } else if (lobbyState.phase === "LOBBY") {
      elements.gamePanel.classList.add("hidden");
      elements.lobbyPanel.classList.remove("hidden");
    }
    renderLobby();
  }

  if (data.type === "ERROR") {
    elements.joinRoom.disabled = false;
    setStatus(elements.lobbyStatus, data.message, "error");
  }
}

function leaveRoom() {
  if (hostConnection) hostConnection.close();
  if (peer) peer.destroy();
  localStorage.removeItem(`${STORAGE_PREFIX}host-room`);
  peer = null;
  hostConnection = null;
  isHost = false;
  role = null;
  lobbyState = null;
  elements.lobbyPanel.classList.add("hidden");
  elements.entryPanel.classList.remove("hidden");
  setStatus(elements.entryStatus, "Raum verlassen.");
  history.replaceState({}, "", window.location.pathname);
}

elements.createRoom.addEventListener("click", createRoom);
elements.joinRoom.addEventListener("click", joinRoom);
elements.leaveRoom.addEventListener("click", leaveRoom);
elements.roomCode.addEventListener("input", event => {
  event.target.value = normalizeCode(event.target.value);
});
elements.playerName.addEventListener("keydown", event => {
  if (event.key === "Enter") elements.createRoom.click();
});
elements.roomCode.addEventListener("keydown", event => {
  if (event.key === "Enter") elements.joinRoom.click();
});
elements.copyCode.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(roomCode);
    setStatus(elements.lobbyStatus, "Raumcode kopiert.", "success");
  } catch {
    setStatus(elements.lobbyStatus, `Raumcode: ${roomCode}`);
  }
});
elements.startGame.addEventListener("click", () => {
  if (!isHost) return;
  startDecision(1);
});

elements.choiceOptions.addEventListener("click", event => {
  const button = event.target.closest("[data-choice]");
  if (!button) return;
  const choice = button.dataset.choice;
  if (!lobbyState?.phase?.startsWith("CHOICE_") || lobbyState.decision?.resolved) return;

  if (isHost) {
    const hostPlayer = lobbyState.players.find(player => player.host);
    if (!hostPlayer) return;
    hostPlayer.choice = choice;
    ownChoice = choice;
    saveHostState();
    broadcastState();
    renderGame();
  } else if (hostConnection) {
    send(hostConnection, { type: "SUBMIT_DECISION", choice });
  }
});

elements.resolveChoice.addEventListener("click", () => {
  if (!isHost) return;
  if (lobbyState.phase?.startsWith("MINIGAME_")) {
    const game = lobbyState.minigame;
    if (!game.resolved) {
      resolveMinigame();
    } else {
      const next = {
        cubes: "rectangles",
        rectangles: "tower",
        tower: "poker"
      }[game.type];
      if (next) startMinigame(next);
    }
    return;
  }
  if (lobbyState.decision?.resolved) {
    const nextNumber = lobbyState.decision.number + 1;
    if (nextNumber <= 7) startDecision(nextNumber);
    else startMinigame("cubes");
  } else {
    resolveDecision();
  }
});

elements.cancelChoice.addEventListener("click", () => {
  if (!isHost) return;
  lobbyState.phase = "LOBBY";
  lobbyState.decision = null;
  lobbyState.eventLog ||= [];
  lobbyState.eventLog.push({ at: Date.now(), text: "Die Runde wurde zur Lobby zurückgesetzt." });
  for (const player of lobbyState.players) player.choice = null;
  saveHostState();
  broadcastState();
  showLobby(roomCode);
});

const savedName = localStorage.getItem(`${STORAGE_PREFIX}name`);
if (savedName) elements.playerName.value = savedName;

const urlCode = normalizeCode(new URL(window.location.href).searchParams.get("room") || "");
if (urlCode) {
  elements.roomCode.value = urlCode;
  const savedName = localStorage.getItem(`${STORAGE_PREFIX}name`);
  if (savedName) {
    elements.playerName.value = savedName;
    const hostRoom = localStorage.getItem(`${STORAGE_PREFIX}host-room`);
    if (hostRoom === urlCode) {
      createRoom(urlCode);
    } else {
      joinRoom();
    }
  }
}
