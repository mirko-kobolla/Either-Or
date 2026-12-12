"use strict";

const MAX_PLAYERS = 24;
const STORAGE_PREFIX = "either-or:";
const TOWER_BLOCKS = ["3", "-2", "+5", "-7", "+7", "×3", "×5", "+3", "5", "+2", "-5", "2", "-3", "7", "×2", "×7"];
const TOWER_BUILD_DURATION = 30_000;
const POKER_MEMORY_DURATION = 30_000;
const POKER_SELECTION_DURATION = 20_000;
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
      ["challenge", "Herausforderung", "Einzelspieler: zusätzliche Rechteckrunde mit den anderen Herausforderern; Sieger +3, übrige -3"],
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

const GAME_FLOW = [
  { kind: "decision", number: 1 },
  { kind: "minigame", type: "cubes" },
  { kind: "decision", number: 2 },
  { kind: "minigame", type: "rectangles" },
  { kind: "decision", number: 3 },
  { kind: "decision", number: 4 },
  { kind: "decision", number: 5 },
  { kind: "minigame", type: "tower" },
  { kind: "decision", number: 6 },
  { kind: "decision", number: 7 },
  { kind: "minigame", type: "poker" }
];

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
let rectangleRoundTimer = null;
let towerBuildTimer = null;
let cubeUnlockTimer = null;
let pokerMemoryTimer = null;
let pokerSelectionTimer = null;
let pokerDraftPositions = [];
let pokerDraftDuelKey = null;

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

function getPublicState(playerId = null) {
  const game = lobbyState.minigame;
  let publicMinigame = null;
  if (game) {
    publicMinigame = { ...game };
    if ((game.type === "rectangles" || game.type === "rectangleBonus") && game.puzzle) {
      const publicPuzzle = { ...game.puzzle };
      delete publicPuzzle.answer;
      publicMinigame.puzzle = publicPuzzle;
    }
    if (game.type === "poker") {
      const revealHands = game.phase === "result" || game.resolved;
      publicMinigame.cards = game.cardsRevealed || revealHands
        ? game.cards
        : Array(16).fill(null);
      publicMinigame.community = game.communityRevealed || revealHands
        ? game.community
        : [];
      publicMinigame.selections = revealHands
        ? game.selections
        : playerId && game.selections?.[playerId]
          ? { [playerId]: game.selections[playerId] }
          : {};
      publicMinigame.bets = revealHands
        ? game.bets
        : playerId && game.bets?.[playerId]
          ? { [playerId]: game.bets[playerId] }
          : {};
      publicMinigame.selectionCount = Object.keys(game.selections || {}).length;
      publicMinigame.betCount = Object.keys(game.bets || {}).filter(id =>
        lobbyState.players.some(player => player.id === id && player.connected)
      ).length;
    }
  }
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
    minigame: publicMinigame,
    players: lobbyState.players.map(player => ({
      id: player.id,
      name: player.name,
      host: player.host,
      connected: player.connected,
      cubesFirstErrorUsed: player.cubesFirstErrorUsed || false,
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
  for (const [playerId, connection] of hostConnections) {
    const player = lobbyState.players.find(item => item.id === playerId);
    send(connection, {
      type: "STATE_SYNC",
      state: getPublicState(playerId),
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
  if (lobbyState.minigame?.type === "poker" && lobbyState.minigame.phase === "betting") {
    maybeResolvePokerDuel(lobbyState.minigame);
  }
  saveHostState();
  broadcastState();
  renderLobby();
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

function currentFlowIndex() {
  if (lobbyState.phase === "MINIGAME_RECTANGLE_BONUS") {
    return GAME_FLOW.findIndex(stage => stage.kind === "decision" && stage.number === 3);
  }
  if (lobbyState.phase?.startsWith("CHOICE_")) {
    const number = Number(lobbyState.phase.slice("CHOICE_".length));
    return GAME_FLOW.findIndex(stage => stage.kind === "decision" && stage.number === number);
  }
  if (lobbyState.phase?.startsWith("MINIGAME_")) {
    const type = lobbyState.minigame?.type || lobbyState.phase.slice("MINIGAME_".length).toLowerCase();
    return GAME_FLOW.findIndex(stage => stage.kind === "minigame" && stage.type === type);
  }
  return -1;
}

function nextFlowStage() {
  const index = currentFlowIndex();
  return index < 0 ? null : GAME_FLOW[index + 1] || null;
}

function decisionOptionsForPlayer(player) {
  const number = lobbyState?.decision?.number;
  const options = DECISION_CONFIG[number]?.options || [];
  if (number !== 3 || !player) return options;

  const team = lobbyState.teams?.find(item => item.memberIds.includes(player.id));
  if (!team) return options.filter(([choice]) => choice === "challenge" || choice === "safety");

  const winning = team.memberIds.some(id => (lobbyState.minigame?.wins?.[id] || 0) >= 2);
  const teamChoices = winning ? ["egoism", "devotion"] : ["sacrifice", "blame"];
  return options.filter(([choice]) => teamChoices.includes(choice));
}

function majorityChoice(players, firstChoice, secondChoice) {
  const firstVotes = players.filter(player => player.choice === firstChoice).length;
  const secondVotes = players.filter(player => player.choice === secondChoice).length;
  if (firstVotes === secondVotes) return null;
  return firstVotes > secondVotes ? firstChoice : secondChoice;
}

function resolveDecisionThree() {
  const game = lobbyState.minigame;
  const teams = lobbyState.teams || [];
  const teamMemberIds = new Set(teams.flatMap(team => team.memberIds));

  for (const team of teams) {
    const members = lobbyState.players.filter(player => team.memberIds.includes(player.id));
    const winning = team.memberIds.some(id => (game?.wins?.[id] || 0) >= 2);
    if (winning) {
      const choice = majorityChoice(members, "egoism", "devotion");
      if (choice === "egoism") {
        for (const member of members) {
          lobbyState.scores[member.id] = (lobbyState.scores[member.id] || 0)
            + (member.id === team.captainId ? 5 : 1);
        }
      } else if (choice === "devotion") {
        for (const member of members) {
          lobbyState.scores[member.id] = (lobbyState.scores[member.id] || 0)
            + (member.id === team.captainId ? 1 : 3);
        }
      }
    } else {
      const choice = majorityChoice(members, "sacrifice", "blame");
      if (choice === "sacrifice" && team.captainId) {
        lobbyState.scores[team.captainId] = (lobbyState.scores[team.captainId] || 0) - 3;
      } else if (choice === "blame") {
        for (const member of members) {
          if (member.id !== team.captainId) {
            lobbyState.scores[member.id] = (lobbyState.scores[member.id] || 0) - 2;
          }
        }
      }
    }
  }

  const challengers = lobbyState.players.filter(player =>
    !teamMemberIds.has(player.id) && player.choice === "challenge"
  );
  if (challengers.length === 1) {
    const winnerId = challengers[0].id;
    lobbyState.scores[winnerId] = (lobbyState.scores[winnerId] || 0) + 3;
  }
  return challengers.map(player => player.id);
}

function nextFlowLabel() {
  const stage = nextFlowStage();
  if (!stage) return "Rangliste anzeigen";
  return stage.kind === "decision"
    ? `Entscheidung ${stage.number} starten`
    : `Minispiel ${GAME_FLOW.filter(item => item.kind === "minigame").findIndex(item => item.type === stage.type) + 1} starten`;
}

function advanceGameFlow() {
  const stage = nextFlowStage();
  if (!stage) {
    lobbyState.phase = "FINAL";
    lobbyState.decision = null;
    lobbyState.minigame = null;
    lobbyState.eventLog ||= [];
    lobbyState.eventLog.push({ at: Date.now(), text: "Das Spiel wurde abgeschlossen." });
    saveHostState();
    broadcastState();
    showGame();
    return;
  }
  if (stage.kind === "decision") startDecision(stage.number);
  else startMinigame(stage.type);
}

function resolveDecision() {
  const number = lobbyState.decision?.number;
  if (!number || lobbyState.decision.resolved) return;

  const counts = {};
  let challengePlayerIds = [];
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
    const buzzerVotes = lobbyState.players.filter(player => String(player.choice || "").endsWith("buzzer")).length;
    const inputVotes = lobbyState.players.filter(player => String(player.choice || "").endsWith("input")).length;
    lobbyState.rectangleMode = buzzerVotes > inputVotes ? "buzzer" : "input";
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
  } else if (number === 3) {
    challengePlayerIds = resolveDecisionThree();
  } else if (number === 4) {
    if ((counts.common || 0) >= 13) {
      lobbyState.prizeMission = {
        achieved: true,
        token: "Token of Prize"
      };
      const topPlayers = [...lobbyState.players]
        .sort((a, b) =>
          (lobbyState.scores[b.id] || 0) - (lobbyState.scores[a.id] || 0)
          || a.name.localeCompare(b.name, "de")
        )
        .slice(0, 5);
      lobbyState.prizeTopFive = topPlayers.map(player => player.id);
      lobbyState.eventLog.push({
        at: Date.now(),
        text: `Preisgeld-Mission erreicht: ${topPlayers.map(player => player.name).join(", ")} erhalten den Gewinn und ein Token of Prize.`
      });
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
  if (number === 3 && challengePlayerIds.length > 1) {
    startRectangleBonusRound(challengePlayerIds);
    return;
  }
  showGame();
}

function startMinigame(type) {
  if (!lobbyState) return;
  clearTimeout(pokerMemoryTimer);
  clearTimeout(pokerSelectionTimer);
  clearTimeout(towerBuildTimer);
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
    ladderIndex: 0,
    roundNumber: 0
  };

  if (type === "rectangles") startNextRectangleRound(lobbyState.minigame);
  if (type === "tower") {
    startNextTowerRound(lobbyState.minigame);
  }
  if (type === "cubes") {
    const cells = createCubeStructure();
    lobbyState.minigame.cubeCells = createCubeShell(cells);
    lobbyState.minigame.cubeShellVersion = 1;
    lobbyState.cubeCount = cells.length;
  }
  if (type === "poker") {
    lobbyState.minigame.pokerOrder = [...lobbyState.players]
      .filter(player => player.connected)
      .sort((a, b) =>
        (lobbyState.scores?.[b.id] || 0) - (lobbyState.scores?.[a.id] || 0)
        || a.name.localeCompare(b.name, "de")
      )
      .map(player => player.id);
    lobbyState.minigame.eliminatedIds = [];
    startNextPokerDuel(lobbyState.minigame);
  }

  lobbyState.eventLog ||= [];
  lobbyState.eventLog.push({ at: Date.now(), text: `Minispiel ${type} wurde gestartet.` });
  saveHostState();
  broadcastState();
  showGame();
  if (type === "poker") schedulePokerMemoryPhase();
}

function createPokerDeck() {
  const suits = ["H", "D", "C", "S"];
  const ranks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const deck = [];
  for (const suit of suits) {
    for (const rank of ranks) deck.push({ suit, rank });
  }
  return deck;
}

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function evaluateTowerSequence(sequence) {
  if (!sequence.length || !/^\d+$/.test(sequence[0])) return null;
  let total = Number(sequence[0]);
  for (const block of sequence.slice(1)) {
    const match = /^([+×÷-]?)(\d+)$/.exec(block);
    if (!match) return null;
    const value = Number(match[2]);
    if (match[1] === "×") total *= value;
    else if (match[1] === "÷") {
      if (!value || total % value !== 0) return null;
      total /= value;
    } else if (match[1] === "-") total -= value;
    else total += value;
    if (!Number.isSafeInteger(total)) return null;
  }
  return total;
}

function createSolvableTowerTarget() {
  const startingBlocks = TOWER_BLOCKS.filter(block => /^\d+$/.test(block));
  for (let attempt = 0; attempt < 5000; attempt++) {
    const first = startingBlocks[Math.floor(Math.random() * startingBlocks.length)];
    const remaining = TOWER_BLOCKS.filter(block => block !== first);
    const target = evaluateTowerSequence([first, ...shuffle(remaining)]);
    if (target >= 10 && target <= 99) return target;
  }
  return 52;
}

function startNextTowerRound(game) {
  clearTimeout(towerBuildTimer);
  const previousResult = game.lastRoundResult;
  game.roundNumber = (game.roundNumber || 0) + 1;
  game.phase = "bidding";
  game.target = createSolvableTowerTarget();
  game.towers = [shuffle(TOWER_BLOCKS), [], [], []];
  game.bids = {};
  game.builderId = null;
  game.builderBid = null;
  game.buildDeadline = null;
  game.movesUsed = 0;
  game.towerPoints ||= {};
  game.lastRoundResult = previousResult || null;
}

function processTowerBid(player, bid) {
  const game = lobbyState.minigame;
  if (!player.connected || game.type !== "tower" || game.phase !== "bidding" || !Number.isInteger(bid) || bid < 1) return "invalid";
  const currentLowest = Math.min(...Object.values(game.bids), Infinity);
  const previousBid = game.bids[player.id];
  if (bid > currentLowest || (bid === currentLowest && !player.equalBid && previousBid !== bid)) return "not-lower";
  game.bids[player.id] = bid;
  game.lastRoundResult = null;
  return "accepted";
}

function processTowerMove(player, { from, to, count, reverse }) {
  const game = lobbyState.minigame;
  if (
    game.type !== "tower" ||
    game.phase !== "building" ||
    game.builderId !== player.id ||
    Date.now() >= game.buildDeadline ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from >= game.towers.length ||
    to < 0 ||
    to >= game.towers.length ||
    from === to ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > game.towers[from].length ||
    game.movesUsed >= game.builderBid
  ) return "invalid";

  const moved = game.towers[from].splice(game.towers[from].length - count, count);
  if (reverse) moved.reverse();
  game.towers[to].push(...moved);
  game.movesUsed++;

  if (game.movesUsed === game.builderBid) finishTowerBuild(player);
  return "accepted";
}

function applyScoreChange(player, change) {
  const current = lobbyState.scores[player.id] || 0;
  const next = current + change;
  lobbyState.scores[player.id] = player.noMinus ? Math.max(0, next) : next;
}

function finishTowerBuild(player) {
  const game = lobbyState.minigame;
  if (game.type !== "tower" || game.phase !== "building" || game.builderId !== player.id) return;
  clearTimeout(towerBuildTimer);

  const nonEmptyTowers = game.towers.filter(tower => tower.length);
  const finalStack = nonEmptyTowers.length === 1 ? nonEmptyTowers[0] : [];
  const topToBottom = [...finalStack].reverse();
  const valid = Date.now() < game.buildDeadline
    && game.movesUsed === game.builderBid
    && finalStack.length === TOWER_BLOCKS.length
    && evaluateTowerSequence(topToBottom) === game.target;
  const change = valid ? 1 : -1;
  game.towerPoints[player.id] = (game.towerPoints[player.id] || 0) + change;
  applyScoreChange(player, change);
  game.lastRoundResult = valid
    ? `${player.name} baut den Rechenturm richtig: +1 Punkt.`
    : `${player.name} schafft den Rechenturm nicht: -1 Punkt.`;
  lobbyState.eventLog.push({ at: Date.now(), text: game.lastRoundResult });

  if (game.towerPoints[player.id] >= 4) {
    game.winnerId = player.id;
    game.phase = "finished";
    game.resolved = true;
  } else {
    startNextTowerRound(game);
  }
  saveHostState();
  broadcastState();
  renderGame();
}

function scheduleTowerBuildTimeout() {
  const game = lobbyState?.minigame;
  if (!isHost || game?.type !== "tower" || game.phase !== "building" || !game.builderId) return;
  clearTimeout(towerBuildTimer);
  towerBuildTimer = setTimeout(() => {
    const currentGame = lobbyState?.minigame;
    if (currentGame?.type !== "tower" || currentGame.phase !== "building") return;
    const builder = lobbyState.players.find(item => item.id === currentGame.builderId);
    if (builder) finishTowerBuild(builder);
  }, Math.max(0, game.buildDeadline - Date.now()));
}

function schedulePokerMemoryPhase() {
  const game = lobbyState?.minigame;
  if (!isHost || lobbyState?.phase !== "MINIGAME_POKER" || game?.type !== "poker" || game.phase !== "memory" || game.resolved) return;
  clearTimeout(pokerMemoryTimer);
  pokerMemoryTimer = setTimeout(() => {
    const currentGame = lobbyState?.minigame;
    if (lobbyState?.phase !== "MINIGAME_POKER" || currentGame?.type !== "poker" || currentGame.phase !== "memory" || currentGame.resolved) return;
    if (currentGame.memoryDeadline > Date.now()) {
      renderGame();
      schedulePokerMemoryPhase();
      return;
    }
    startPokerSelectionPhase(currentGame);
    saveHostState();
    broadcastState();
    renderGame();
  }, Math.min(1000, Math.max(0, game.memoryDeadline - Date.now())));
}

function pokerCardLabel(card) {
  const ranks = { 11: "J", 12: "Q", 13: "K", 14: "A" };
  const suits = { H: "♥", D: "♦", C: "♣", S: "♠" };
  return `${ranks[card.rank] || card.rank}${suits[card.suit]}`;
}

function pokerSelectionDuration() {
  return POKER_SELECTION_DURATION + (lobbyState.memoryPokerExtraTime ? 20_000 : 0);
}

function pokerHand(cards) {
  const ranks = cards.map(card => card.rank).sort((a, b) => b - a);
  const counts = new Map();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every(card => card.suit === cards[0].suit);
  const uniqueRanks = [...new Set(ranks)];
  const straightHigh = uniqueRanks.length === 5
    ? uniqueRanks[0] - uniqueRanks[4] === 4
      ? uniqueRanks[0]
      : uniqueRanks.join(",") === "14,5,4,3,2" ? 5 : 0
    : 0;

  if (flush && straightHigh === 14) return [9, 14];
  if (flush && straightHigh) return [8, straightHigh];
  if (groups[0][1] === 4) return [7, groups[0][0], groups[1][0]];
  if (groups[0][1] === 3 && groups[1][1] === 2) return [6, groups[0][0], groups[1][0]];
  if (flush) return [5, ...ranks];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][1] === 3) {
    return [3, groups[0][0], ...groups.slice(1).map(([rank]) => rank).sort((a, b) => b - a)];
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    return [2, Math.max(groups[0][0], groups[1][0]), Math.min(groups[0][0], groups[1][0]), groups[2][0]];
  }
  if (groups[0][1] === 2) {
    return [1, groups[0][0], ...groups.slice(1).map(([rank]) => rank).sort((a, b) => b - a)];
  }
  return [0, ...ranks];
}

function comparePokerHands(first, second) {
  const firstRank = pokerHand(first);
  const secondRank = pokerHand(second);
  for (let index = 0; index < Math.max(firstRank.length, secondRank.length); index++) {
    const difference = (firstRank[index] || 0) - (secondRank[index] || 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}

function pokerHandName(cards) {
  const names = [
    "Höchste Karte", "Ein Paar", "Zwei Paare", "Drilling", "Straße",
    "Flush", "Full House", "Vierling", "Straight Flush", "Royal Flush"
  ];
  return names[pokerHand(cards)[0]];
}

function startPokerMemoryRound(game) {
  clearTimeout(pokerMemoryTimer);
  clearTimeout(pokerSelectionTimer);
  const deck = shuffle(createPokerDeck());
  game.roundNumber = (game.roundNumber || 0) + 1;
  game.cards = deck.slice(0, 16);
  game.community = deck.slice(16, 19);
  game.cardsRevealed = true;
  game.communityRevealed = false;
  game.selections = {};
  game.bets = {};
  game.phase = "memory";
  game.memoryDeadline = Date.now() + POKER_MEMORY_DURATION;
  game.selectionDeadline = null;
  game.lastRoundResult = null;
  schedulePokerMemoryPhase();
}

function startNextPokerDuel(game) {
  game.pokerOrder ||= lobbyState.players
    .filter(player => player.connected)
    .sort((a, b) => (lobbyState.scores?.[b.id] || 0) - (lobbyState.scores?.[a.id] || 0))
    .map(player => player.id);
  game.eliminatedIds ||= [];
  game.currentClimberId = game.currentClimberId || null;

  if (game.pokerOrder.length < 2) {
    game.phase = "result";
    game.resolved = true;
    game.winnerId = game.pokerOrder[0] || null;
    return;
  }

  let challengerIndex = game.currentClimberId
    ? game.pokerOrder.indexOf(game.currentClimberId)
    : -1;
  if (challengerIndex < 1) challengerIndex = game.pokerOrder.length - 1;
  const challengerId = game.pokerOrder[challengerIndex];
  const opponentId = lobbyState.eliminationMode === "nomination" ? null : game.pokerOrder[challengerIndex - 1];
  game.duel = {
    challengerId,
    opponentId,
    isFinal: game.pokerOrder.length === 2
  };
  game.cards = [];
  game.community = [];
  game.cardsRevealed = false;
  game.communityRevealed = false;
  game.selections = {};
  game.bets = {};
  if (opponentId) startPokerMemoryRound(game);
  else game.phase = "nomination";
}

function startPokerSelectionPhase(game) {
  game.cardsRevealed = false;
  game.communityRevealed = true;
  game.phase = "selection";
  game.selectionDeadline = Date.now() + pokerSelectionDuration();
  game.selections = {};
  schedulePokerSelectionPhase();
}

function processPokerNomination(player, opponentId) {
  const game = lobbyState.minigame;
  if (!player.connected || game?.type !== "poker" || game.phase !== "nomination" || game.duel?.challengerId !== player.id) return false;
  const challengerIndex = game.pokerOrder.indexOf(player.id);
  const opponentIndex = game.pokerOrder.indexOf(opponentId);
  const opponent = lobbyState.players.find(item => item.id === opponentId);
  if (!opponent?.connected || opponentIndex < 0 || opponentIndex >= challengerIndex) return false;
  game.duel.opponentId = opponentId;
  startPokerMemoryRound(game);
  return true;
}

function processPokerSelection(player, positions) {
  const game = lobbyState.minigame;
  if (
    game?.type !== "poker" ||
    game.phase !== "selection" ||
    !player.connected ||
    ![game.duel?.challengerId, game.duel?.opponentId].includes(player.id) ||
    Date.now() >= game.selectionDeadline ||
    !Array.isArray(positions) ||
    positions.length !== 2 ||
    positions.some(position => !Number.isInteger(position) || position < 0 || position >= 16) ||
    positions[0] === positions[1] ||
    positions.some(position =>
      game.selections[game.duel.challengerId === player.id ? game.duel.opponentId : game.duel.challengerId]
        ?.includes(position)
    ) ||
    game.selections[player.id]
  ) return false;

  game.selections[player.id] = positions;
  if ([game.duel.challengerId, game.duel.opponentId].every(id => game.selections[id]?.length === 2)) {
    game.phase = "betting";
    game.selectionDeadline = null;
    clearTimeout(pokerSelectionTimer);
    if (!getPokerSpectators(game).length) resolvePokerDuel(game);
  }
  return true;
}

function fillMissingPokerSelections(game) {
  const usedPositions = new Set(Object.values(game.selections).flat());
  for (const playerId of [game.duel.challengerId, game.duel.opponentId]) {
    if (!game.selections[playerId]) {
      const available = Array.from({ length: 16 }, (_, index) => index)
        .filter(index => !usedPositions.has(index));
      game.selections[playerId] = shuffle(available).slice(0, 2);
      game.selections[playerId].forEach(index => usedPositions.add(index));
    }
  }
}

function getPokerSpectators(game) {
  return lobbyState.players.filter(player =>
    player.connected &&
    player.id !== game.duel?.challengerId &&
    player.id !== game.duel?.opponentId
  );
}

function processPokerBet(player, targetId, amount) {
  const game = lobbyState.minigame;
  const score = lobbyState.scores?.[player.id] || 0;
  if (
    game?.type !== "poker" ||
    game.phase !== "betting" ||
    !getPokerSpectators(game).some(spectator => spectator.id === player.id) ||
    game.bets[player.id] ||
    ![game.duel.challengerId, game.duel.opponentId].includes(targetId) ||
    !Number.isInteger(amount) ||
    amount < 1 ||
    amount > score
  ) return false;
  game.bets[player.id] = { targetId, amount, abstained: false };
  lobbyState.scores[player.id] = score - amount;
  maybeResolvePokerDuel(game);
  return true;
}

function processPokerAbstain(player) {
  const game = lobbyState.minigame;
  if (
    game?.type !== "poker" ||
    game.phase !== "betting" ||
    !getPokerSpectators(game).some(spectator => spectator.id === player.id) ||
    game.bets[player.id]
  ) return false;
  game.bets[player.id] = { abstained: true };
  maybeResolvePokerDuel(game);
  return true;
}

function maybeResolvePokerDuel(game) {
  const spectators = getPokerSpectators(game);
  if (spectators.every(player => game.bets[player.id])) resolvePokerDuel(game);
}

function resolvePokerDuel(game) {
  if (game.type !== "poker" || game.phase !== "betting") return;
  const duel = game.duel;
  const challengerHand = [
    ...game.selections[duel.challengerId].map(index => game.cards[index]),
    ...game.community
  ];
  const opponentHand = [
    ...game.selections[duel.opponentId].map(index => game.cards[index]),
    ...game.community
  ];
  const comparison = comparePokerHands(challengerHand, opponentHand);

  if (comparison === 0) {
    for (const [id, bet] of Object.entries(game.bets)) {
      if (!bet.abstained) lobbyState.scores[id] = (lobbyState.scores[id] || 0) + bet.amount;
    }
    const tieMessage = "Unentschieden: Alle Einsätze werden zurückgegeben, neu gemischt.";
    startPokerMemoryRound(game);
    game.lastRoundResult = tieMessage;
    return;
  }

  const winnerId = comparison > 0 ? duel.challengerId : duel.opponentId;
  for (const [id, bet] of Object.entries(game.bets)) {
    if (!bet.abstained && bet.targetId === winnerId) {
      lobbyState.scores[id] = (lobbyState.scores[id] || 0) + bet.amount * 2;
    }
  }

  const loserId = winnerId === duel.challengerId ? duel.opponentId : duel.challengerId;
  const challengerIndex = game.pokerOrder.indexOf(duel.challengerId);
  game.duelWinnerId = winnerId;
  if (winnerId === duel.challengerId && challengerIndex > 0) {
    [game.pokerOrder[challengerIndex - 1], game.pokerOrder[challengerIndex]] =
      [game.pokerOrder[challengerIndex], game.pokerOrder[challengerIndex - 1]];
    game.currentClimberId = challengerIndex - 1 > 0 ? duel.challengerId : null;
  } else {
    game.currentClimberId = null;
    if (challengerIndex === game.pokerOrder.length - 1) {
      game.pokerOrder.splice(challengerIndex, 1);
      game.eliminatedIds.push(loserId);
    }
  }

  const challenger = lobbyState.players.find(player => player.id === duel.challengerId);
  const opponent = lobbyState.players.find(player => player.id === duel.opponentId);
  game.lastRoundResult = `${challenger?.name || "Herausforderer"}: ${pokerHandName(challengerHand)} · ${opponent?.name || "Gegner"}: ${pokerHandName(opponentHand)}. ${lobbyState.players.find(player => player.id === winnerId)?.name || "Der Sieger"} gewinnt.`;
  game.phase = "result";
  if (duel.isFinal || game.pokerOrder.length < 2) {
    game.resolved = true;
    game.winnerId = game.pokerOrder[0] || winnerId;
  }
  lobbyState.eventLog.push({ at: Date.now(), text: game.lastRoundResult });
}

function schedulePokerSelectionPhase() {
  const game = lobbyState?.minigame;
  if (!isHost || lobbyState?.phase !== "MINIGAME_POKER" || game?.type !== "poker" || game.phase !== "selection") return;
  clearTimeout(pokerSelectionTimer);
  pokerSelectionTimer = setTimeout(() => {
    const currentGame = lobbyState?.minigame;
    if (lobbyState?.phase !== "MINIGAME_POKER" || currentGame?.type !== "poker" || currentGame.phase !== "selection") return;
    fillMissingPokerSelections(currentGame);
    currentGame.phase = "betting";
    currentGame.selectionDeadline = null;
    if (!getPokerSpectators(currentGame).length) resolvePokerDuel(currentGame);
    saveHostState();
    broadcastState();
    renderGame();
  }, Math.max(0, game.selectionDeadline - Date.now()));
}

function createCubeStructure() {
  const cells = [];
  for (let z = 0; z < 3; z++) {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) cells.push({ x, y, z });
    }
  }
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) cells.push({ x, y, z: 3 });
  }
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) cells.push({ x, y, z: 4 });
  }
  return cells;
}

function createCubeShell(cells) {
  const occupied = new Set(cells.map(cell => `${cell.x},${cell.y},${cell.z}`));
  const directions = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];
  return cells.filter(cell => directions.some(([dx, dy, dz]) =>
    !occupied.has(`${cell.x + dx},${cell.y + dy},${cell.z + dz}`)
  ));
}

function countRectanglesWithSum(values, target) {
  const rows = values.length;
  const columns = values[0].length;
  let count = 0;
  for (let top = 0; top < rows; top++) {
    const columnSums = Array(columns).fill(0);
    for (let bottom = top; bottom < rows; bottom++) {
      for (let column = 0; column < columns; column++) {
        columnSums[column] += values[bottom][column];
      }
      for (let left = 0; left < columns; left++) {
        let sum = 0;
        for (let right = left; right < columns; right++) {
          sum += columnSums[right];
          if (sum === target) count++;
        }
      }
    }
  }
  return count;
}

function createRectanglePuzzle() {
  const rows = 4;
  const columns = 4;
  const values = Array.from({ length: rows }, () =>
    Array.from({ length: columns }, () => 1 + Math.floor(Math.random() * 9))
  );
  const targetCounts = new Map();
  for (let top = 0; top < rows; top++) {
    for (let left = 0; left < columns; left++) {
      let sum = 0;
      for (let bottom = top; bottom < rows; bottom++) {
        for (let right = left; right < columns; right++) {
          sum = 0;
          for (let y = top; y <= bottom; y++) {
            for (let x = left; x <= right; x++) sum += values[y][x];
          }
          targetCounts.set(sum, (targetCounts.get(sum) || 0) + 1);
        }
      }
    }
  }
  const repeatedTargets = [...targetCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([target]) => target);
  const targets = repeatedTargets.length ? repeatedTargets : [...targetCounts.keys()];
  const target = targets[Math.floor(Math.random() * targets.length)];
  return {
    rows,
    columns,
    values,
    target,
    answer: countRectanglesWithSum(values, target)
  };
}

function currentPlayerId() {
  if (isHost) return lobbyState?.players.find(player => player.host)?.id || null;
  return ownPlayerId || getToken();
}

function processCubeAnswer(player, answer) {
  const game = lobbyState.minigame;
  if (!Number.isInteger(answer)) return "invalid";
  if (game.ranks.includes(player.id)) return "done";
  if ((game.wrongUntil[player.id] || 0) > Date.now()) return "locked";

  if (answer === lobbyState.cubeCount) {
    game.ranks.push(player.id);
    player.cubeRank = game.ranks.length;
    const connectedCount = lobbyState.players.filter(item => item.connected).length;
    if (connectedCount > 0 && game.ranks.length >= connectedCount - 1) {
      const lastPlayer = lobbyState.players.find(item => item.connected && !game.ranks.includes(item.id));
      if (lastPlayer) {
        game.ranks.push(lastPlayer.id);
        lastPlayer.cubeRank = game.ranks.length;
      }
      game.resolved = true;
    }
    return "correct";
  }

  const immune = player.cubesFirstErrorImmune && !player.cubesFirstErrorUsed;
  if (immune) {
    player.cubesFirstErrorUsed = true;
    game.wrongUntil[player.id] = 0;
    return "immune";
  } else {
    const seconds = player.minigameOneAdvantage === "confident" ? 40 : 20;
    game.wrongUntil[player.id] = Date.now() + seconds * 1000;
    return "incorrect";
  }
}

function startNextRectangleRound(game) {
  game.roundNumber = (game.roundNumber || 0) + 1;
  game.puzzle = createRectanglePuzzle();
  game.roundWinnerId = null;
  game.roundLockedPlayers = {};
  game.buzzedBy = null;
  game.nextRoundAt = null;
  game.lastRoundResult = null;
  game.awaitingFinalization = false;
}

function scheduleNextRectangleRound() {
  const game = lobbyState?.minigame;
  if (!isHost || game?.type !== "rectangles" || !game.roundWinnerId || game.resolved || rectangleRoundTimer) return;
  game.nextRoundAt ||= Date.now() + 1800;
  const winningRound = game.roundNumber;
  saveHostState();
  rectangleRoundTimer = setTimeout(() => {
    rectangleRoundTimer = null;
    if (
      !lobbyState ||
      lobbyState.phase !== "MINIGAME_RECTANGLES" ||
      lobbyState.minigame?.resolved ||
      lobbyState.minigame?.roundNumber !== winningRound ||
      !lobbyState.minigame.roundWinnerId
    ) return;
    const activePlayers = lobbyState.players.filter(player => player.connected);
    if (activePlayers.length && activePlayers.every(player => (lobbyState.minigame.wins[player.id] || 0) >= 2)) {
      lobbyState.minigame.nextRoundAt = null;
      lobbyState.minigame.awaitingFinalization = true;
      resolveMinigame();
      return;
    }
    startNextRectangleRound(lobbyState.minigame);
    saveHostState();
    broadcastState();
    renderGame();
  }, Math.max(0, game.nextRoundAt - Date.now()));
}

function startRectangleBonusRound(playerIds) {
  const game = {
    type: "rectangleBonus",
    resolved: false,
    puzzle: createRectanglePuzzle(),
    roundNumber: 1,
    wins: {},
    ranks: [],
    roundWinnerId: null,
    roundLockedPlayers: {},
    buzzedBy: null,
    bonusPlayerIds: playerIds,
    nextRoundAt: null
  };
  lobbyState.phase = "MINIGAME_RECTANGLE_BONUS";
  lobbyState.minigame = game;
  lobbyState.eventLog.push({
    at: Date.now(),
    text: "Die Herausforderer spielen eine zusätzliche Rechteckrunde."
  });
  saveHostState();
  broadcastState();
  showGame();
}

function scheduleRectangleBonusResolution() {
  const game = lobbyState?.minigame;
  if (!isHost || game?.type !== "rectangleBonus" || !game.roundWinnerId || rectangleRoundTimer) return;
  game.nextRoundAt ||= Date.now() + 1800;
  const winnerId = game.roundWinnerId;
  saveHostState();
  rectangleRoundTimer = setTimeout(() => {
    rectangleRoundTimer = null;
    if (
      lobbyState?.phase !== "MINIGAME_RECTANGLE_BONUS" ||
      lobbyState.minigame?.type !== "rectangleBonus" ||
      lobbyState.minigame.roundWinnerId !== winnerId ||
      lobbyState.minigame.resolved
    ) return;
    resolveMinigame();
  }, Math.max(0, game.nextRoundAt - Date.now()));
}

function processRectangleBuzz(player) {
  const game = lobbyState.minigame;
  if (game.type === "rectangleBonus" && !game.bonusPlayerIds.includes(player.id)) return;
  if (game.roundWinnerId || game.roundLockedPlayers[player.id] || (game.wins[player.id] || 0) >= 2) return;
  if (lobbyState.rectangleMode !== "buzzer" || game.buzzedBy) return;
  game.buzzedBy = player.id;
  saveHostState();
  broadcastState();
  renderGame();
}

function processRectangleAnswer(player, answer) {
  const game = lobbyState.minigame;
  if (game.type === "rectangleBonus" && !game.bonusPlayerIds.includes(player.id)) return "invalid";
  if (
    game.roundWinnerId ||
    game.roundLockedPlayers[player.id] ||
    (game.wins[player.id] || 0) >= 2 ||
    !Number.isInteger(answer)
  ) return "invalid";
  if (lobbyState.rectangleMode === "buzzer" && game.buzzedBy !== player.id) return "not-buzzed";
  if (answer === game.puzzle.answer) {
    game.roundWinnerId = player.id;
    if (game.type === "rectangleBonus") {
      game.lastRoundResult = `${player.name} gewinnt die Herausforderungsrunde.`;
      scheduleRectangleBonusResolution();
      return "correct";
    }
    game.wins[player.id] = (game.wins[player.id] || 0) + 1;
    if (game.wins[player.id] >= 2 && !game.ranks.includes(player.id)) game.ranks.push(player.id);
    const winner = lobbyState.players.find(item => item.id === player.id);
    game.lastRoundResult = `${winner?.name || "Spieler"} gewinnt Runde ${game.roundNumber}.`;
    scheduleNextRectangleRound();
    return "correct";
  } else {
    game.roundLockedPlayers[player.id] = true;
    if (game.buzzedBy === player.id) game.buzzedBy = null;
    return "incorrect";
  }
}

function handleHostMessage(connection, data) {
  if (!data || typeof data !== "object") return;

  if (data.type === "MOVE_TOWER" || data.type === "FINISH_TOWER") {
    if (lobbyState.phase !== "MINIGAME_TOWER" || lobbyState.minigame?.resolved) return;
    const player = lobbyState.players.find(item => item.id === connection.playerId);
    if (!player) return;
    if (data.type === "MOVE_TOWER") {
      const result = processTowerMove(player, data);
      if (result !== "accepted") {
        send(connection, { type: "MINIGAME_FEEDBACK", message: "Dieser Zug ist ungültig oder du bist nicht an der Reihe.", status: "error" });
        return;
      }
    } else {
      if (lobbyState.minigame.phase !== "building" || lobbyState.minigame.builderId !== player.id) {
        send(connection, { type: "MINIGAME_FEEDBACK", message: "Du darfst diesen Turm nicht auflösen.", status: "error" });
        return;
      }
      finishTowerBuild(player);
      return;
    }
    saveHostState();
    broadcastState();
    renderGame();
    return;
  }

  if (data.type?.startsWith("POKER_")) {
    if (lobbyState.phase !== "MINIGAME_POKER" || lobbyState.minigame?.resolved) return;
    const player = lobbyState.players.find(item => item.id === connection.playerId);
    if (!player) return;
    const accepted = data.type === "POKER_SELECT"
      ? processPokerSelection(player, data.positions)
      : data.type === "POKER_BET"
        ? processPokerBet(player, data.targetId, Number(data.amount))
        : data.type === "POKER_ABSTAIN"
          ? processPokerAbstain(player)
          : data.type === "POKER_NOMINATE"
            ? processPokerNomination(player, data.opponentId)
            : false;
    if (!accepted) {
      send(connection, {
        type: "MINIGAME_FEEDBACK",
        message: "Diese Poker-Aktion ist ungültig oder gerade nicht möglich.",
        status: "error"
      });
      return;
    }
    saveHostState();
    broadcastState();
    renderGame();
    return;
  }

  if (data.type === "BUZZ_RECTANGLES") {
    if (
      !["MINIGAME_RECTANGLES", "MINIGAME_RECTANGLE_BONUS"].includes(lobbyState.phase) ||
      lobbyState.minigame?.resolved
    ) return;
    const player = lobbyState.players.find(item => item.id === connection.playerId);
    if (!player) return;
    processRectangleBuzz(player);
    return;
  }

  if (data.type === "SUBMIT_MINIGAME") {
    if (!lobbyState.phase?.startsWith("MINIGAME_") || lobbyState.minigame?.resolved) return;
    const player = lobbyState.players.find(item => item.id === connection.playerId);
    if (!player) return;
    const game = lobbyState.minigame;
    let feedback = "";
    let feedbackType = "";

    if (game.type === "cubes") {
      const result = processCubeAnswer(player, Number(data.answer));
      if (result === "correct") feedback = "Richtige Zahl!";
      if (result === "immune") feedback = "Falsch, aber deine erste Fehlantwort ist ohne Sperre.";
      if (result === "incorrect") {
        feedback = "Falsche Antwort. Deine Eingabe ist vorübergehend gesperrt.";
        feedbackType = "error";
      }
    }

    if (game.type === "rectangles" || game.type === "rectangleBonus") {
      const result = processRectangleAnswer(player, Number(data.answer));
      if (result === "correct") feedback = game.lastRoundResult;
      if (result === "incorrect") {
        feedback = "Falsche Antwort: Für diese Runde gesperrt.";
        feedbackType = "error";
      }
    }

    if (game.type === "tower") {
      const result = processTowerBid(player, Number(data.answer));
      if (result !== "accepted") {
        feedback = result === "not-lower"
          ? "Dein Gebot muss niedriger sein; nur mit „Gleiches Gebot“ ist ein Gleichstand erlaubt."
          : "Bitte gib eine gültige positive Zugzahl ab.";
        feedbackType = "error";
      }
    }

    saveHostState();
    broadcastState();
    if (feedback) send(connection, { type: "MINIGAME_FEEDBACK", message: feedback, status: feedbackType });
    renderGame();
    return;
  }

  if (data.type === "SUBMIT_DECISION") {
    if (!lobbyState.phase?.startsWith("CHOICE_") || lobbyState.decision?.resolved) return;
    const number = lobbyState.decision.number;
    const player = lobbyState.players.find(item => item.id === connection.playerId);
    if (!decisionOptionsForPlayer(player).some(([choice]) => choice === data.choice)) return;
    if (lobbyState.decision.deadline && Date.now() > lobbyState.decision.deadline) {
      send(connection, { type: "ERROR", code: "CHOICE_CLOSED", message: "Die Abgabefrist ist abgelaufen." });
      return;
    }
    if (!player) return;
    player.choice = data.choice;
    saveHostState();
    broadcastState();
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
      state: getPublicState(player.id),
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

function renderCubeStructure(container, cells) {
  const scene = document.createElement("div");
  scene.className = "cube-scene";
  scene.setAttribute("role", "img");
  scene.setAttribute("aria-label", "Langsam rotierendes dreidimensionales Würfelgebilde");
  const structure = document.createElement("div");
  structure.className = "cube-structure";
  const unit = 34;
  const width = 4;
  const height = 4;
  const depth = 5;
  const half = unit / 2;
  for (const cell of cells) {
    const cube = document.createElement("div");
    cube.className = "cubelet";
    cube.style.left = `${(cell.x - (width - 1) / 2) * unit}px`;
    cube.style.top = `${((height - 1) / 2 - cell.y) * unit}px`;
    cube.style.transform = `translateZ(${(cell.z - (depth - 1) / 2) * unit}px)`;
    for (const faceName of ["front", "back", "left", "right", "top", "bottom"]) {
      const face = document.createElement("span");
      face.className = `cube-face ${faceName}`;
      face.style.setProperty("--half-cube", `${half}px`);
      cube.append(face);
    }
    structure.append(cube);
  }
  scene.append(structure);
  container.append(scene);
}

function renderMinigame() {
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = null;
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
    elements.choiceDescription.textContent = "Zählt alle Würfel des langsam rotierenden 3D-Gebildes, auch die verdeckten im Inneren.";
    renderCubeStructure(elements.choiceOptions, game.cubeCells || []);
    const form = document.createElement("div");
    form.className = "join-row";
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.required = true;
    input.placeholder = "Gesamtanzahl";
    input.id = "cube-answer";
    const submit = document.createElement("button");
    submit.textContent = "Antwort senden";
    submit.onclick = () => submitMinigameAnswer(input.value);
    const playerId = currentPlayerId();
    const isLocked = (game.wrongUntil[playerId] || 0) > Date.now();
    const alreadyRanked = game.ranks.includes(playerId);
    const firstErrorUsed = lobbyState.players.find(player => player.id === playerId)?.cubesFirstErrorUsed;
    input.disabled = game.resolved || isLocked || alreadyRanked;
    submit.disabled = input.disabled;
    if (isLocked && !cubeUnlockTimer) {
      cubeUnlockTimer = setTimeout(() => {
        cubeUnlockTimer = null;
        renderGame();
      }, game.wrongUntil[playerId] - Date.now());
    }
    form.append(input, submit);
    elements.choiceOptions.append(form);
    elements.submissionCount.textContent = `${game.ranks.length} richtig`;
    setStatus(
      elements.gameStatus,
      alreadyRanked
        ? "Du hast die richtige Zahl bereits eingegeben."
        : isLocked
          ? `Eingabe gesperrt: ${formatRemaining(game.wrongUntil[playerId])}`
          : firstErrorUsed
            ? "Deine erste Fehlantwort war ohne Sperre."
          : ""
    );
  } else if (game.type === "rectangles" || game.type === "rectangleBonus") {
    elements.gamePhaseLabel.textContent = "Minispiel 2";
    elements.gameTitle.textContent = game.type === "rectangleBonus"
      ? "Zusatzrunde: Count the Rectangles"
      : "Count the Rectangles";
    elements.choiceDescription.textContent = `Wie viele zusammenhängende Rechtecke ergeben die Zielsumme ${game.puzzle.target}?`;
    const grid = document.createElement("div");
    grid.className = "number-grid-wrap";
    const table = document.createElement("table");
    table.className = "number-grid";
    for (const row of game.puzzle.values) {
      const tableRow = document.createElement("tr");
      for (const value of row) {
        const cell = document.createElement("td");
        cell.textContent = String(value);
        tableRow.append(cell);
      }
      table.append(tableRow);
    }
    grid.append(table);
    const target = document.createElement("p");
    target.className = "target-sum";
    target.textContent = `Zielsumme: ${game.puzzle.target}`;
    const form = document.createElement("div");
    form.className = "join-row";
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.required = true;
    input.placeholder = "Anzahl Rechtecke";
    input.id = "rectangle-answer";
    const submit = document.createElement("button");
    submit.textContent = "Antwort senden";
    submit.onclick = () => submitMinigameAnswer(input.value);
    const playerId = currentPlayerId();
    const locked = Boolean(game.roundLockedPlayers[playerId]);
    const completed = game.type === "rectangles" && (game.wins[playerId] || 0) >= 2;
    const eligible = game.type !== "rectangleBonus" || game.bonusPlayerIds.includes(playerId);
    const canAnswer = eligible && !game.resolved && !game.roundWinnerId && !locked && !completed;
    const buzz = document.createElement("button");
    buzz.type = "button";
    buzz.className = "secondary";
    buzz.textContent = game.buzzedBy === playerId ? "Du hast den Buzz" : "Buzzern";
    buzz.hidden = lobbyState.rectangleMode !== "buzzer";
    buzz.disabled = !canAnswer || Boolean(game.buzzedBy);
    buzz.onclick = () => submitRectangleBuzz();
    const hasTurn = lobbyState.rectangleMode !== "buzzer" || game.buzzedBy === playerId;
    input.disabled = !canAnswer || !hasTurn;
    submit.disabled = input.disabled;
    form.append(input, submit);
    elements.choiceOptions.append(grid, target, buzz, form);
    const roundWinner = lobbyState.players.find(player => player.id === game.roundWinnerId);
    elements.submissionCount.textContent = game.roundWinnerId
      ? `Runde ${game.roundNumber} · Gewinner: ${roundWinner?.name || "Spieler"}`
      : game.type === "rectangleBonus"
        ? `${game.bonusPlayerIds.length} Herausforderer · Runde läuft`
        : `Runde ${game.roundNumber} · läuft`;
    const status = game.lastRoundResult
      || (game.roundWinnerId
        ? game.type === "rectangleBonus" ? "Die Herausforderungsrunde wird gewertet." : "Das nächste Raster erscheint gleich."
        : locked
          ? "Falsche Antwort: Für diese Runde gesperrt."
          : completed
            ? "Du hast zwei Runden gewonnen und bist fertig."
            : "");
    setStatus(elements.gameStatus, status, locked ? "error" : "success");
  } else if (game.type === "tower") {
    elements.gamePhaseLabel.textContent = "Minispiel 3";
    elements.gameTitle.textContent = "Rechenturm";
    const playerId = currentPlayerId();
    const builder = lobbyState.players.find(player => player.id === game.builderId);
    elements.choiceDescription.textContent = game.phase === "building"
      ? `${builder?.name || "Der Gewinner"} baut den Turm. Zielzahl: ${game.target}.`
      : game.resolved
        ? `${lobbyState.players.find(player => player.id === game.winnerId)?.name || "Ein Spieler"} erreicht vier Rechenturm-Punkte.`
        : `Zielzahl: ${game.target}. Nennt eure benötigte Zugzahl. Der niedrigste gültige Bieter baut.`;
    const progress = document.createElement("p");
    progress.className = "target-sum";
    progress.textContent = `Runde ${game.roundNumber} · Deine Rechenturm-Punkte: ${game.towerPoints?.[playerId] || 0}/4`;
    elements.choiceOptions.append(progress);
    const board = document.createElement("div");
    board.className = "tower-board";
    for (const [index, tower] of (game.towers || [[], [], [], []]).entries()) {
      const area = document.createElement("section");
      area.className = "tower-area";
      const heading = document.createElement("h3");
      heading.textContent = `Turm ${index + 1}`;
      const stack = document.createElement("div");
      stack.className = "tower-stack";
      for (const block of [...tower].reverse()) {
        const tile = document.createElement("span");
        tile.className = "tower-block";
        tile.textContent = block;
        stack.append(tile);
      }
      if (!tower.length) {
        const empty = document.createElement("span");
        empty.className = "tower-empty";
        empty.textContent = "leer";
        stack.append(empty);
      }
      area.append(heading, stack);
      board.append(area);
    }
    elements.choiceOptions.append(board);
    if (game.phase === "bidding" && !game.resolved) {
      const form = document.createElement("div");
      form.className = "tower-bid-form";
      const input = document.createElement("input");
      input.type = "number";
      input.min = "1";
      input.step = "1";
      input.placeholder = "Zugzahl";
      input.id = "tower-bid";
      const submit = document.createElement("button");
      submit.textContent = "Gebot senden";
      submit.onclick = () => submitMinigameAnswer(input.value);
      form.append(input, submit);
      elements.choiceOptions.append(form);
      elements.submissionCount.textContent = `${Object.keys(game.bids).length} Gebote`;
    } else if (game.phase === "building" && !game.resolved) {
      const moveCount = document.createElement("p");
      moveCount.className = "tower-move-count";
      moveCount.textContent = `Zug ${game.movesUsed} von ${game.builderBid} · verbleibend ${formatRemaining(game.buildDeadline)}`;
      elements.choiceOptions.append(moveCount);
      elements.submissionCount.textContent = `Zug ${game.movesUsed}/${game.builderBid}`;
      elements.choiceTimer.textContent = formatRemaining(game.buildDeadline);
      if (playerId === game.builderId) {
        const form = document.createElement("div");
        form.className = "tower-move-form";
        const source = document.createElement("select");
        source.id = "tower-move-source";
        const destination = document.createElement("select");
        destination.id = "tower-move-destination";
        for (let index = 0; index < game.towers.length; index++) {
          const sourceOption = document.createElement("option");
          sourceOption.value = String(index);
          sourceOption.textContent = `Von Turm ${index + 1} (${game.towers[index].length} Blöcke)`;
          sourceOption.disabled = !game.towers[index].length;
          source.append(sourceOption);
          const destinationOption = document.createElement("option");
          destinationOption.value = String(index);
          destinationOption.textContent = `Auf Turm ${index + 1}`;
          destination.append(destinationOption);
        }
        const count = document.createElement("input");
        count.type = "number";
        count.id = "tower-move-count";
        count.min = "1";
        count.value = "1";
        count.placeholder = "Blöcke von oben";
        const reverseLabel = document.createElement("label");
        reverseLabel.className = "tower-reverse";
        const reverse = document.createElement("input");
        reverse.type = "checkbox";
        reverse.id = "tower-move-reverse";
        reverseLabel.append(reverse, document.createTextNode(" Stapel umdrehen"));
        const move = document.createElement("button");
        move.textContent = "Zug ausführen";
        move.onclick = () => submitTowerMove(
          Number(source.value),
          Number(destination.value),
          Number(count.value),
          reverse.checked
        );
        const updateMoveOptions = () => {
          for (const option of destination.options) {
            option.disabled = option.value === source.value;
          }
          const firstAvailable = [...destination.options].find(option => !option.disabled);
          if (firstAvailable) destination.value = firstAvailable.value;
          count.max = String(game.towers[Number(source.value)]?.length || 1);
        };
        source.addEventListener("change", updateMoveOptions);
        updateMoveOptions();
        const finish = document.createElement("button");
        finish.className = "secondary";
        finish.textContent = "Bau abschließen";
        finish.onclick = () => submitTowerFinish();
        form.append(source, destination, count, reverseLabel, move, finish);
        elements.choiceOptions.append(form);
      }
    } else {
      elements.submissionCount.textContent = `${Object.values(game.towerPoints || {}).filter(points => points >= 4).length} Gewinner`;
    }
    setStatus(elements.gameStatus, game.lastRoundResult || "");
  } else if (game.type === "poker") {
    elements.gamePhaseLabel.textContent = "Minispiel 4";
    elements.gameTitle.textContent = "Memory Poker";
    const challenger = lobbyState.players.find(player => player.id === game.duel?.challengerId);
    const opponent = lobbyState.players.find(player => player.id === game.duel?.opponentId);
    const playerId = currentPlayerId();
    const isDuelist = [game.duel?.challengerId, game.duel?.opponentId].includes(playerId);
    const ownSelection = game.selections?.[playerId] || [];
    const ownBet = game.bets?.[playerId];
    const duelKey = `${game.roundNumber}:${game.duel?.challengerId}:${game.duel?.opponentId}`;
    if (pokerDraftDuelKey !== duelKey) {
      pokerDraftDuelKey = duelKey;
      pokerDraftPositions = [];
    }
    if (ownSelection.length === 2) pokerDraftPositions = ownSelection;
    elements.choiceDescription.textContent = game.phase === "memory"
      ? "Merkt euch die 16 Karten. Danach werden sie verdeckt."
      : game.phase === "nomination"
        ? `${challenger?.name || "Der Herausforderer"} nominiert einen höher platzierten Gegner.`
        : game.phase === "selection"
          ? "Die Duellanten wählen geheim je zwei Karten. Die Auswahl wird erst nach beiden Abgaben aufgedeckt."
          : game.phase === "betting"
            ? "Die Duellanten wählen nicht mehr. Die übrigen aktiven Spieler setzen oder enthalten sich."
            : game.lastRoundResult || "Das Duell ist beendet.";
    const orderPosition = id => game.pokerOrder?.indexOf(id) ?? -1;
    const duelInfo = document.createElement("p");
    duelInfo.className = "target-sum";
    duelInfo.textContent = game.duel?.opponentId
      ? `Runde ${game.roundNumber} · Rang ${orderPosition(game.duel.challengerId) + 1}: ${challenger?.name || "?"} gegen Rang ${orderPosition(game.duel.opponentId) + 1}: ${opponent?.name || "?"}`
      : `Runde ${game.roundNumber} · ${challenger?.name || "?"} nominiert`;
    elements.choiceOptions.append(duelInfo);

    if (game.phase === "nomination" && playerId === game.duel?.challengerId) {
      const nomination = document.createElement("div");
      nomination.className = "tower-bid-form";
      const select = document.createElement("select");
      select.id = "poker-nomination";
      for (const id of game.pokerOrder.slice(0, orderPosition(playerId)).filter(candidateId =>
        lobbyState.players.some(player => player.id === candidateId && player.connected)
      )) {
        const candidate = lobbyState.players.find(player => player.id === id);
        const option = document.createElement("option");
        option.value = id;
        option.textContent = `${candidate?.name || "Spieler"} · Rang ${orderPosition(id) + 1}`;
        select.append(option);
      }
      const nominate = document.createElement("button");
      nominate.textContent = "Duellgegner nominieren";
      nominate.disabled = !select.options.length;
      nominate.onclick = () => submitPokerNomination(select.value);
      nomination.append(select, nominate);
      elements.choiceOptions.append(nomination);
    }

    const grid = document.createElement("div");
    grid.className = "poker-grid";
    const shownSelections = game.phase === "result" || game.resolved
      ? Object.values(game.selections || {}).flat()
      : pokerDraftPositions;
    const selections = new Set(shownSelections);
    const faceUp = game.cardsRevealed || game.phase === "result" || game.resolved;
    const canSelect = game.phase === "selection" && isDuelist && !ownSelection.length;
    for (let index = 0; index < 16; index++) {
      const card = document.createElement("button");
      card.type = "button";
      const cardData = game.cards?.[index];
      card.textContent = faceUp && cardData ? pokerCardLabel(cardData) : selections.has(index) ? "✓" : "?";
      card.className = `poker-card${selections.has(index) && !faceUp ? " selected" : ""}${faceUp ? " face-up" : ""}`;
      card.dataset.suit = faceUp ? cardData?.suit || "" : "";
      card.disabled = !canSelect;
      card.setAttribute("aria-label", faceUp && cardData ? pokerCardLabel(cardData) : `Karte ${index + 1}`);
      card.onclick = () => {
        const draft = new Set(pokerDraftPositions);
        if (draft.has(index)) draft.delete(index);
        else if (draft.size < 2) draft.add(index);
        pokerDraftPositions = [...draft];
        renderMinigame();
      };
      grid.append(card);
    }
    elements.choiceOptions.append(grid);
    if (canSelect) {
      const confirm = document.createElement("button");
      confirm.className = "primary";
      confirm.textContent = `Zwei Karten bestätigen (${pokerDraftPositions.length}/2)`;
      confirm.disabled = pokerDraftPositions.length !== 2;
      confirm.onclick = () => submitPokerPositions(pokerDraftPositions);
      elements.choiceOptions.append(confirm);
    }
    if (game.communityRevealed) {
      const community = document.createElement("div");
      community.className = "poker-community";
      const heading = document.createElement("h3");
      heading.textContent = "Gemeinschaftskarten";
      const cards = document.createElement("div");
      cards.className = "poker-community-cards";
      for (const item of game.community) {
        const face = document.createElement("span");
        face.className = "poker-community-card";
        face.dataset.suit = item.suit;
        face.textContent = pokerCardLabel(item);
        cards.append(face);
      }
      community.append(heading, cards);
      elements.choiceOptions.append(community);
    }
    if (game.phase === "memory") {
      elements.submissionCount.textContent = `Merkzeit: ${formatRemaining(game.memoryDeadline)}`;
    } else if (game.phase === "selection") {
      elements.submissionCount.textContent = `${game.selectionCount ?? Object.keys(game.selections).length} / 2 Duellanten haben gewählt`;
    } else if (game.phase === "betting") {
      const eligibleCount = getPokerSpectators(game).length;
      elements.submissionCount.textContent = `${game.betCount ?? Object.keys(game.bets).length} / ${eligibleCount} Einsätze oder Enthaltungen`;
      if (!isDuelist && !ownBet) {
        const form = document.createElement("div");
        form.className = "tower-bid-form";
        const target = document.createElement("select");
        target.id = "poker-bet-target";
        for (const id of [game.duel.challengerId, game.duel.opponentId]) {
          const option = document.createElement("option");
          option.value = id;
          option.textContent = lobbyState.players.find(player => player.id === id)?.name || "Spieler";
          target.append(option);
        }
        const amount = document.createElement("input");
        amount.type = "number";
        amount.min = "1";
        amount.max = String(lobbyState.scores?.[playerId] || 0);
        amount.step = "1";
        amount.placeholder = `Einsatz (max. ${amount.max})`;
        const bet = document.createElement("button");
        bet.textContent = "Einsatz setzen";
        bet.disabled = Number(amount.max) < 1;
        bet.onclick = () => submitPokerBet(target.value, amount.value);
        const abstain = document.createElement("button");
        abstain.className = "secondary";
        abstain.textContent = "Enthalten";
        abstain.onclick = submitPokerAbstain;
        form.append(target, amount, bet, abstain);
        elements.choiceOptions.append(form);
      } else if (ownBet) {
        const waiting = document.createElement("p");
        waiting.className = "target-sum";
        waiting.textContent = ownBet.abstained
          ? "Du hast dich enthalten."
          : "Dein Einsatz ist abgegeben und bleibt bis zur Auflösung geheim.";
        elements.choiceOptions.append(waiting);
      }
    } else if (game.phase === "result" || game.resolved) {
      elements.submissionCount.textContent = game.winnerId
        ? `Sieger: ${lobbyState.players.find(player => player.id === game.winnerId)?.name || "?"}`
        : `Rangliste: ${game.pokerOrder.map(id => lobbyState.players.find(player => player.id === id)?.name || "Spieler").join(" → ")}`;
    } else {
      elements.submissionCount.textContent = "Warte auf Duellgegner";
    }
    setStatus(elements.gameStatus, game.lastRoundResult || "");
  }

  if (game.resolved) {
    elements.choiceDescription.textContent = "Das Minispiel wurde beendet.";
  }

  elements.resolveChoice.textContent = game.resolved
    ? nextFlowLabel()
    : game.type === "poker"
      ? ({
          selection: "Auswahl beenden",
          betting: "Einsätze auflösen",
          result: "Nächste Duellrunde"
        }[game.phase] || (game.phase === "nomination" ? "Warten auf Nominierung" : "Merkphase läuft"))
      : game.type === "tower"
      ? game.phase === "bidding" ? "Gebote auflösen" : "Bauphase läuft"
      : "Minispiel auflösen";
  elements.resolveChoice.disabled = game.type === "poker"
    ? !game.resolved && !["selection", "betting", "result"].includes(game.phase)
    : game.type === "tower"
    ? !game.resolved && game.phase !== "bidding"
    : game.type === "rectangleBonus" && !game.resolved && !game.roundWinnerId;
  const activeDeadline = game.type === "tower" && game.phase === "building"
    ? game.buildDeadline
    : game.type === "poker" && game.phase === "memory"
      ? game.memoryDeadline
      : game.type === "poker" && game.phase === "selection"
        ? game.selectionDeadline
      : null;
  if (activeDeadline) {
    timerHandle = setInterval(() => {
      elements.choiceTimer.textContent = formatRemaining(activeDeadline);
    }, 250);
  }
  renderScoreboard();
}

function renderScoreboard(includeDisconnected = false) {
  const sortedPlayers = [...lobbyState.players].sort((a, b) =>
    ((lobbyState.scores?.[b.id] ?? 0) - (lobbyState.scores?.[a.id] ?? 0))
    || a.name.localeCompare(b.name, "de")
  ).filter(player => includeDisconnected || player.connected);
  elements.scoreList.replaceChildren();
  for (const player of sortedPlayers) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = player.name;
    if (lobbyState.prizeTopFive?.includes(player.id)) {
      const prize = document.createElement("small");
      prize.className = "prize-badge";
      prize.textContent = "Gewinn";
      item.append(name, prize);
    } else {
      item.append(name);
    }
    const score = document.createElement("strong");
    score.textContent = `${lobbyState.scores?.[player.id] ?? 0} P`;
    item.append(score);
    elements.scoreList.append(item);
  }
}

function renderFinal() {
  elements.choiceCard.hidden = true;
  elements.gamePhaseLabel.textContent = "Spiel abgeschlossen";
  elements.gameTitle.textContent = "Finale Rangliste";
  elements.gameConnectionStatus.textContent = "Final";
  elements.choiceTimer.textContent = "Beendet";
  elements.submissionCount.textContent = `${lobbyState.players.length} Spieler`;
  elements.hostControls.classList.add("hidden");
  renderScoreboard(true);
  setStatus(
    elements.gameStatus,
    lobbyState.prizeMission?.achieved
      ? `Alle Spielphasen sind abgeschlossen. Die Top 5 erhalten den Gewinn und ein ${lobbyState.prizeMission.token}.`
      : "Alle Spielphasen sind abgeschlossen."
  );
}

function submitMinigameAnswer(answer) {
  if (!lobbyState?.phase?.startsWith("MINIGAME_")) return;
  if (typeof answer === "string" && !answer.trim()) {
    setStatus(elements.gameStatus, "Bitte zuerst eine Antwort eingeben.", "error");
    return;
  }
  if (isHost) {
    const hostPlayer = lobbyState.players.find(player => player.host);
    if (!hostPlayer) return;
    const game = lobbyState.minigame;
    if (game.type === "tower") {
      const result = processTowerBid(hostPlayer, Number(answer));
      setStatus(
        elements.gameStatus,
        result === "accepted"
          ? "Gebot gespeichert."
          : result === "not-lower"
            ? "Dein Gebot muss niedriger sein; nur mit „Gleiches Gebot“ ist ein Gleichstand erlaubt."
            : "Bitte gib eine gültige positive Zugzahl ab.",
        result === "accepted" ? "success" : "error"
      );
    } else if (game.type === "rectangles" || game.type === "rectangleBonus") {
      const result = processRectangleAnswer(hostPlayer, Number(answer));
      setStatus(
        elements.gameStatus,
        result === "correct" ? game.lastRoundResult : result === "incorrect" ? "Falsche Antwort: Für diese Runde gesperrt." : "",
        result === "incorrect" ? "error" : "success"
      );
    } else if (game.type === "cubes") {
      const result = processCubeAnswer(hostPlayer, Number(answer));
      setStatus(
        elements.gameStatus,
        result === "correct"
          ? "Richtige Zahl!"
          : result === "immune"
            ? "Falsch, aber deine erste Fehlantwort ist ohne Sperre."
            : result === "incorrect"
              ? "Falsche Antwort. Deine Eingabe ist vorübergehend gesperrt."
              : "",
        result === "incorrect" ? "error" : "success"
      );
    }
    saveHostState();
    broadcastState();
    renderGame();
  } else if (hostConnection) {
    send(hostConnection, { type: "SUBMIT_MINIGAME", answer });
  }
}

function submitRectangleBuzz() {
  if (!["MINIGAME_RECTANGLES", "MINIGAME_RECTANGLE_BONUS"].includes(lobbyState?.phase)) return;
  if (isHost) {
    const player = lobbyState.players.find(item => item.host);
    if (!player) return;
    processRectangleBuzz(player);
  } else if (hostConnection) {
    send(hostConnection, { type: "BUZZ_RECTANGLES" });
  }
}

function submitPokerPositions(positions) {
  const game = lobbyState?.minigame;
  if (game?.type !== "poker" || game.phase !== "selection") return;
  const playerId = currentPlayerId();
  const player = lobbyState.players.find(item => item.id === playerId);
  if (!player || game.selections[playerId]) return;
  if (isHost) {
    if (!processPokerSelection(player, positions)) return;
    saveHostState();
    broadcastState();
    renderGame();
  } else if (hostConnection) {
    send(hostConnection, { type: "POKER_SELECT", positions });
  }
}

function submitPokerNomination(opponentId) {
  const game = lobbyState?.minigame;
  const player = lobbyState?.players.find(item => item.id === currentPlayerId());
  if (game?.type !== "poker" || !player || game.phase !== "nomination") return;
  if (isHost) {
    if (!processPokerNomination(player, opponentId)) return;
    saveHostState();
    broadcastState();
    renderGame();
  } else if (hostConnection) {
    send(hostConnection, { type: "POKER_NOMINATE", opponentId });
  }
}

function submitPokerBet(targetId, amount) {
  const player = lobbyState?.players.find(item => item.id === currentPlayerId());
  if (!player || lobbyState.minigame?.type !== "poker") return;
  if (isHost) {
    if (!processPokerBet(player, targetId, Number(amount))) return;
    saveHostState();
    broadcastState();
    renderGame();
  } else if (hostConnection) {
    send(hostConnection, { type: "POKER_BET", targetId, amount: Number(amount) });
  }
}

function submitPokerAbstain() {
  const player = lobbyState?.players.find(item => item.id === currentPlayerId());
  if (!player || lobbyState.minigame?.type !== "poker") return;
  if (isHost) {
    if (!processPokerAbstain(player)) return;
    saveHostState();
    broadcastState();
    renderGame();
  } else if (hostConnection) {
    send(hostConnection, { type: "POKER_ABSTAIN" });
  }
}

function submitTowerMove(from, to, count, reverse) {
  if (lobbyState?.phase !== "MINIGAME_TOWER") return;
  const move = { from, to, count, reverse };
  if (isHost) {
    const player = lobbyState.players.find(item => item.host);
    if (!player) return;
    const result = processTowerMove(player, move);
    if (result !== "accepted") {
      setStatus(elements.gameStatus, "Dieser Zug ist ungültig oder du bist nicht an der Reihe.", "error");
      return;
    }
    saveHostState();
    broadcastState();
    renderGame();
  } else if (hostConnection) {
    send(hostConnection, { type: "MOVE_TOWER", ...move });
  }
}

function submitTowerFinish() {
  if (lobbyState?.phase !== "MINIGAME_TOWER") return;
  if (isHost) {
    const player = lobbyState.players.find(item => item.host);
    if (player) finishTowerBuild(player);
  } else if (hostConnection) {
    send(hostConnection, { type: "FINISH_TOWER" });
  }
}

function resolveMinigame() {
  const game = lobbyState?.minigame;
  if (!game) return;

  if (game.type === "poker") {
    if (game.resolved) return;
    if (game.phase === "result") {
      startNextPokerDuel(game);
    } else if (game.phase === "selection") {
      fillMissingPokerSelections(game);
      game.phase = "betting";
      game.selectionDeadline = null;
      clearTimeout(pokerSelectionTimer);
      if (!getPokerSpectators(game).length) resolvePokerDuel(game);
    } else if (game.phase === "betting") {
      for (const player of getPokerSpectators(game)) {
        if (!game.bets[player.id]) game.bets[player.id] = { abstained: true };
      }
      resolvePokerDuel(game);
    } else {
      return;
    }
    saveHostState();
    broadcastState();
    renderGame();
    return;
  }

  if (game.type === "tower") {
    if (game.phase !== "bidding") return;
    const entries = Object.entries(game.bids)
      .filter(([id]) => lobbyState.players.some(player => player.id === id && player.connected))
      .map(([id, bid]) => ({ id, bid }));
    if (!entries.length) {
      setStatus(elements.gameStatus, "Es gibt noch kein gültiges Gebot.", "error");
      return;
    }
    entries.sort((a, b) => {
      const playerA = lobbyState.players.find(player => player.id === a.id);
      const playerB = lobbyState.players.find(player => player.id === b.id);
      return a.bid - b.bid
        || (playerA?.cubeRank || Infinity) - (playerB?.cubeRank || Infinity)
        || lobbyState.players.findIndex(player => player.id === a.id)
          - lobbyState.players.findIndex(player => player.id === b.id);
    });
    const winner = entries[0];
    game.phase = "building";
    game.builderId = winner.id;
    game.builderBid = winner.bid;
    game.movesUsed = 0;
    game.buildDeadline = Date.now() + TOWER_BUILD_DURATION;
    game.lastRoundResult = `${lobbyState.players.find(player => player.id === winner.id)?.name || "Spieler"} baut mit ${winner.bid} Zügen.`;
    scheduleTowerBuildTimeout();
    saveHostState();
    broadcastState();
    renderGame();
    return;
  }

  lobbyState.scores ||= {};
  lobbyState.eventLog ||= [];

  if (game.type === "rectangles") {
    for (const player of lobbyState.players) {
      if (!lobbyState.teams?.some(team => team.memberIds.includes(player.id))) {
        lobbyState.scores[player.id] ||= 0;
        if ((game.wins[player.id] || 0) >= 2) lobbyState.scores[player.id] += 7;
        else lobbyState.scores[player.id] -= 3;
      }
    }
  }

  if (game.type === "rectangleBonus") {
    for (const id of game.bonusPlayerIds) {
      lobbyState.scores[id] ||= 0;
      lobbyState.scores[id] += game.roundWinnerId === id ? 3 : -3;
    }
  }

  if (game.type === "cubes") {
    for (const player of lobbyState.players.filter(item => item.connected && !game.ranks.includes(item.id))) {
      game.ranks.push(player.id);
      player.cubeRank = game.ranks.length;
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
  if (lobbyState.phase === "FINAL") {
    renderFinal();
    return;
  }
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
  const player = lobbyState.players.find(item => item.id === currentPlayerId());
  for (const [choice, title, detail] of decisionOptionsForPlayer(player)) {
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
  if (resolved && number === 4 && lobbyState.prizeMission?.achieved) {
    const prize = document.createElement("p");
    prize.className = "prize-mission";
    const winners = lobbyState.prizeTopFive
      .map(id => lobbyState.players.find(item => item.id === id)?.name)
      .filter(Boolean);
    prize.textContent = `Preisgeld-Mission erreicht: ${winners.join(", ")} erhalten den Gewinn und ein Token of Prize.`;
    elements.choiceOptions.append(prize);
  }

  elements.hostControls.classList.toggle("hidden", !isHost);
  elements.resolveChoice.textContent = resolved
    ? nextFlowLabel()
    : "Entscheidung auflösen";
  elements.resolveChoice.disabled = false;
  elements.choiceTimer.textContent = resolved ? "Beendet" : formatRemaining(decision?.deadline);

  renderScoreboard();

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

      if (lobbyState.minigame?.type === "cubes") {
        if (lobbyState.minigame.cubeShellVersion !== 1) {
          const cells = lobbyState.minigame.cubeCells?.length
            ? lobbyState.minigame.cubeCells
            : createCubeStructure();
          lobbyState.cubeCount ||= cells.length;
          lobbyState.minigame.cubeCells = createCubeShell(cells);
          lobbyState.minigame.cubeShellVersion = 1;
        }
        lobbyState.cubeCount ||= createCubeStructure().length;
        lobbyState.minigame.wrongUntil ||= {};
        lobbyState.minigame.ranks ||= [];
      }
      if (lobbyState.minigame?.type === "rectangles") {
        lobbyState.minigame.wins ||= {};
        lobbyState.minigame.ranks ||= [];
        lobbyState.minigame.roundLockedPlayers ||= {};
        lobbyState.minigame.roundNumber ||= 0;
        if (!lobbyState.minigame.puzzle) startNextRectangleRound(lobbyState.minigame);
      }
      if (lobbyState.minigame?.type === "tower") {
        lobbyState.minigame.towerPoints ||= {};
        lobbyState.minigame.bids ||= {};
        lobbyState.minigame.towers ||= [shuffle(TOWER_BLOCKS), [], [], []];
        lobbyState.minigame.roundNumber ||= 1;
        lobbyState.minigame.phase ||= lobbyState.minigame.resolved ? "finished" : "bidding";
      }
      if (lobbyState.minigame?.type === "poker") {
        const game = lobbyState.minigame;
        game.selections ||= {};
        game.bets ||= {};
        game.eliminatedIds ||= [];
        game.phase ||= game.resolved ? "result" : game.cardsRevealed ? "memory" : "selection";
        if (!game.pokerOrder || !game.duel) {
          game.pokerOrder = [...lobbyState.players]
            .filter(player => player.connected)
            .sort((a, b) =>
              (lobbyState.scores?.[b.id] || 0) - (lobbyState.scores?.[a.id] || 0)
              || a.name.localeCompare(b.name, "de")
            )
            .map(player => player.id);
          startNextPokerDuel(game);
        }
      }

      elements.connectionStatus.textContent = "Verbunden";
      if (lobbyState.phase?.startsWith("CHOICE_")) {
        showLobby(code);
        showGame();
      } else if (lobbyState.phase?.startsWith("MINIGAME_")) {
        showLobby(code);
        showGame();
      } else if (lobbyState.phase === "FINAL") {
        showLobby(code);
        showGame();
      } else {
        showLobby(code);
      }
      saveHostState();
      if (
        lobbyState.phase === "MINIGAME_RECTANGLES" &&
        lobbyState.minigame?.roundWinnerId &&
        lobbyState.minigame.nextRoundAt &&
        !lobbyState.minigame.resolved
      ) {
        scheduleNextRectangleRound();
      }
      if (
        lobbyState.phase === "MINIGAME_RECTANGLE_BONUS" &&
        lobbyState.minigame?.roundWinnerId &&
        lobbyState.minigame.nextRoundAt &&
        !lobbyState.minigame.resolved
      ) {
        scheduleRectangleBonusResolution();
      }
      if (lobbyState.phase === "MINIGAME_TOWER" && lobbyState.minigame?.phase === "building") {
        scheduleTowerBuildTimeout();
      }
      if (lobbyState.phase === "MINIGAME_POKER" && lobbyState.minigame?.phase === "memory") {
        schedulePokerMemoryPhase();
      }
      if (lobbyState.phase === "MINIGAME_POKER" && lobbyState.minigame?.phase === "selection") {
        schedulePokerSelectionPhase();
      }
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

  if (data.type === "MINIGAME_FEEDBACK") {
    setStatus(elements.gameStatus, data.message, data.status || "");
    return;
  }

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
    } else if (lobbyState.phase === "FINAL") {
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
  clearTimeout(pokerMemoryTimer);
  clearTimeout(pokerSelectionTimer);
  clearTimeout(towerBuildTimer);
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
    if (!decisionOptionsForPlayer(hostPlayer).some(([option]) => option === choice)) return;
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
      advanceGameFlow();
    }
    return;
  }
  if (lobbyState.decision?.resolved) {
    advanceGameFlow();
  } else {
    resolveDecision();
  }
});

elements.cancelChoice.addEventListener("click", () => {
  if (!isHost) return;
  clearTimeout(pokerMemoryTimer);
  clearTimeout(pokerSelectionTimer);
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
