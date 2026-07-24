(function () {
  "use strict";

  const CSV_PATH = "./Card.csv";
  const STORAGE_KEY = "trust-or-do.cache.v2";
  const MAX_GROUP_PLAYERS = 12;
  const COUPLE_PLAYERS = 2;
  const MAX_LOG_ITEMS = 120;

  const LEVEL_IDS = new Map([
    ["Gia đình/Nhóm | Cơ bản / Nhẹ nhàng (Classic / Casual)", "group-classic"],
    ["Gia đình/Nhóm | Sâu sắc / Thân thiết (Deep / Intimate)", "group-deep"],
    ["Gia đình/Nhóm | Táo bạo / Bốc lửa (Spicy / Party)", "group-spicy"],
    ["Gia đình/Nhóm | Cực hạn (Extreme)", "group-extreme"],
    ["Couple | Lãng mạn & Đáng yêu (Romantic / Cute)", "couple-cute"],
    ["Couple | Thấu hiểu & Chiều sâu (Deep Connection)", "couple-deep"],
    ["Couple | Táo bạo & Quyến rũ (Spicy / Flirty)", "couple-spicy"],
  ]);

  const LEVEL_HINTS = new Map([
    ["group-classic", "Nhẹ nhàng, vui, dễ phá băng."],
    ["group-deep", "Thân thiết, thật lòng, nhiều chia sẻ."],
    ["group-spicy", "Tiệc người lớn, thân mật hơn, luôn cần đồng thuận."],
    ["group-extreme", "Oái oăm, chịu quê, vẫn giữ an toàn."],
    ["couple-cute", "Ngọt ngào, lãng mạn, dễ thương."],
    ["couple-deep", "Thấu hiểu, ranh giới, kết nối sâu."],
    ["couple-spicy", "Riêng tư, quyến rũ, thân mật có đồng thuận."],
  ]);

  const els = {
    gameLayout: document.querySelector(".game-layout"),
    cacheStatus: document.getElementById("cacheStatus"),
    modeButtons: Array.from(document.querySelectorAll(".mode-btn")),
    levelSelect: document.getElementById("levelSelect"),
    playersList: document.getElementById("playersList"),
    playerTemplate: document.getElementById("playerRowTemplate"),
    playerCount: document.getElementById("playerCount"),
    startGameBtn: document.getElementById("startGameBtn"),
    editRoomBtn: document.getElementById("editRoomBtn"),
    addPlayerBtn: document.getElementById("addPlayerBtn"),
    quickAddPlayerBtn: document.getElementById("quickAddPlayerBtn"),
    removePlayerBtn: document.getElementById("removePlayerBtn"),
    rolesGrid: document.getElementById("rolesGrid"),
    roundBadge: document.getElementById("roundBadge"),
    gameCard: document.getElementById("gameCard"),
    cardCornerA: document.getElementById("cardCornerA"),
    cardCornerB: document.getElementById("cardCornerB"),
    cardKicker: document.getElementById("cardKicker"),
    cardTitle: document.getElementById("cardTitle"),
    cardText: document.getElementById("cardText"),
    cardMode: document.getElementById("cardMode"),
    cardLevel: document.getElementById("cardLevel"),
    choiceActions: document.getElementById("choiceActions"),
    cardNextActions: document.getElementById("cardNextActions"),
    drawTruthBtn: document.getElementById("drawTruthBtn"),
    drawDareBtn: document.getElementById("drawDareBtn"),
    nextTurnBtn: document.getElementById("nextTurnBtn"),
    skipTurnBtn: document.getElementById("skipTurnBtn"),
    clearLogBtn: document.getElementById("clearLogBtn"),
    resetDeckBtn: document.getElementById("resetDeckBtn"),
    clearAllBtn: document.getElementById("clearAllBtn"),
    stateGrid: document.getElementById("stateGrid"),
    deckRemainText: document.getElementById("deckRemainText"),
    deckProgress: document.getElementById("deckProgress"),
    logList: document.getElementById("logList"),
    logCount: document.getElementById("logCount"),
  };

  const genderLabels = {
    female: "Nữ",
    male: "Nam",
    other: "Khác",
    private: "Không nói",
  };

  const starterNames = {
    group: [],
    couple: [],
  };

  let DATA = { levels: [], cards: [] };
  let state = null;
  let drag = null;

  bindEvents();
  renderLoading();
  init();

  async function init() {
    try {
      DATA = await loadDeck();
      state = normalizeState(loadState());
      saveState();
      render();
    } catch (error) {
      console.error(error);
      DATA = { levels: [], cards: [] };
      state = normalizeState(null);
      state.notice = {
        title: "Không đọc được Card.csv",
        text: "Hãy mở app qua local server để trình duyệt tải được file CSV.",
        tone: "dare",
      };
      setCacheStatus("Lỗi CSV", true);
      render();
    }
  }

  function bindEvents() {
    els.modeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        if (!state) return;
        setMode(button.dataset.mode);
      });
    });

    els.levelSelect.addEventListener("change", () => {
      if (!state) return;
      const selectedLevelId = els.levelSelect.value || "all";
      const isValid = selectedLevelId === "all" || validLevels(state.mode).some((level) => level.id === selectedLevelId);
      state.levelId = isValid ? selectedLevelId : "all";
      state.currentDraw = null;
      state.notice = null;
      state.usedCardIds = state.usedCardIds.filter((id) => {
        const card = DATA.cards.find((item) => item.id === id);
        return card && card.mode !== state.mode;
      });
      saveState();
      render();
    });

    els.startGameBtn.addEventListener("click", startGame);
    els.editRoomBtn.addEventListener("click", editRoom);
    els.addPlayerBtn.addEventListener("click", addPlayer);
    els.quickAddPlayerBtn.addEventListener("click", addPlayer);
    els.removePlayerBtn.addEventListener("click", removeLastPlayer);
    els.drawTruthBtn.addEventListener("click", () => drawCard("truth"));
    els.drawDareBtn.addEventListener("click", () => drawCard("dare"));
    els.nextTurnBtn.addEventListener("click", finishCurrentCard);
    els.skipTurnBtn.addEventListener("click", skipTurn);
    els.clearLogBtn.addEventListener("click", clearLog);
    els.resetDeckBtn.addEventListener("click", resetDeck);
    els.clearAllBtn.addEventListener("click", clearAll);

    els.playersList.addEventListener("input", (event) => {
      if (!state) return;
      const row = event.target.closest(".player-row");
      if (!row) return;
      const player = state.players.find((item) => item.id === row.dataset.playerId);
      if (!player) return;

      if (event.target.classList.contains("player-name")) {
        player.name = event.target.value;
      }

      saveState();
      renderLiveSections();
    });

    els.playersList.addEventListener("change", (event) => {
      if (!state) return;
      const row = event.target.closest(".player-row");
      if (!row) return;
      const player = state.players.find((item) => item.id === row.dataset.playerId);
      if (!player) return;

      if (event.target.classList.contains("player-gender")) {
        player.gender = event.target.value;
      }

      saveState();
      renderLiveSections();
    });

    els.playersList.addEventListener("click", (event) => {
      if (!state) return;
      const removeButton = event.target.closest(".remove-player");
      if (!removeButton) return;
      const row = removeButton.closest(".player-row");
      if (!row) return;
      removePlayer(row.dataset.playerId);
    });

    els.gameCard.addEventListener("pointerdown", startSwipe);
    els.gameCard.addEventListener("pointermove", moveSwipe);
    els.gameCard.addEventListener("pointerup", endSwipe);
    els.gameCard.addEventListener("pointercancel", cancelSwipe);
  }

  async function loadDeck() {
    if (window.location.protocol === "file:" && window.TRUST_OR_DO_CSV) {
      return loadDeckFromCsvText(window.TRUST_OR_DO_CSV);
    }

    try {
      return await loadDeckFromCsv(CSV_PATH);
    } catch (error) {
      if (window.TRUST_OR_DO_CSV) {
        console.warn("Card.csv fetch failed; using embedded CSV fallback.", error);
        return loadDeckFromCsvText(window.TRUST_OR_DO_CSV);
      }
      throw error;
    }
  }

  async function loadDeckFromCsv(path) {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Cannot load ${path}: ${response.status}`);
    }

    const text = await response.text();
    return loadDeckFromCsvText(text);
  }

  function loadDeckFromCsvText(text) {
    const rows = parseCsv(text).filter((row) => row.some((cell) => String(cell || "").trim()));
    if (rows.length < 2) {
      throw new Error("Card.csv is empty");
    }

    const headers = rows.shift().map((header) => cleanCsvValue(header));
    const questIndex = headers.indexOf("Quests");
    const challengeIndex = headers.indexOf("Challenges");
    const levelIndex = headers.indexOf("Level");
    if (questIndex < 0 || challengeIndex < 0 || levelIndex < 0) {
      throw new Error("Card.csv must include Quests, Challenges, Level");
    }

    return buildDeck(rows, { questIndex, challengeIndex, levelIndex });
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    const input = String(text || "").replace(/^\uFEFF/, "");

    for (let index = 0; index < input.length; index += 1) {
      const char = input[index];

      if (quoted) {
        if (char === '"' && input[index + 1] === '"') {
          field += '"';
          index += 1;
        } else if (char === '"') {
          quoted = false;
        } else {
          field += char;
        }
        continue;
      }

      if (char === '"') {
        quoted = true;
      } else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else if (char !== "\r") {
        field += char;
      }
    }

    row.push(field);
    if (row.length > 1 || row[0] !== "") {
      rows.push(row);
    }
    return rows;
  }

  function buildDeck(rows, indexes) {
    const levels = [];
    const levelsByLabel = new Map();
    const truthCounts = new Map();
    const dareCounts = new Map();
    const cards = [];

    rows.forEach((row) => {
      const levelLabel = normalizeSpaces(row[indexes.levelIndex]);
      const question = cleanCsvValue(row[indexes.questIndex]);
      const challenge = cleanCsvValue(row[indexes.challengeIndex]);
      if (!levelLabel) return;

      let level = levelsByLabel.get(levelLabel);
      if (!level) {
        level = createLevel(levelLabel, levels.length);
        levelsByLabel.set(levelLabel, level);
        levels.push(level);
      }

      if (question) {
        const count = incrementCount(truthCounts, level.id);
        cards.push(createCard(level, "truth", count, question));
      }

      if (challenge) {
        const count = incrementCount(dareCounts, level.id);
        cards.push(createCard(level, "dare", count, challenge));
      }
    });

    return { levels, cards };
  }

  function createLevel(label, index) {
    const parts = label.split("|").map((part) => part.trim());
    const group = parts.length > 1 ? parts[0] : "";
    const name = parts.length > 1 ? parts.slice(1).join(" | ") : label;
    const mode = /^couple$/i.test(group) ? "couple" : "group";
    const id = LEVEL_IDS.get(label) || `${mode}-${slugify(name || label)}-${index + 1}`;

    return {
      id,
      mode,
      group,
      name,
      label,
      hint: LEVEL_HINTS.get(id) || "",
    };
  }

  function createCard(level, type, count, text) {
    return {
      id: `${level.id}-${type}-${String(count).padStart(3, "0")}`,
      mode: level.mode,
      levelId: level.id,
      levelLabel: level.label,
      type,
      text,
    };
  }

  function incrementCount(map, key) {
    const next = (map.get(key) || 0) + 1;
    map.set(key, next);
    return next;
  }

  function cleanCsvValue(value) {
    return normalizeSpaces(value).replace(/^\uFEFF/, "");
  }

  function normalizeSpaces(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function slugify(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 42) || "level";
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function saveState() {
    if (!state) return;
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setCacheStatus("Đã lưu", false);
    } catch (error) {
      setCacheStatus("Lỗi cache", true);
    }
  }

  function setCacheStatus(text, isError) {
    els.cacheStatus.textContent = text;
    els.cacheStatus.classList.toggle("is-error", Boolean(isError));
  }

  function baseState() {
    const mode = "group";
    return {
      version: 2,
      phase: "setup",
      mode,
      levelId: "all",
      players: starterNames[mode].map((name, index) => makePlayer(name, index, mode)),
      turnIndex: 0,
      round: 1,
      usedCardIds: [],
      log: [],
      currentDraw: null,
      notice: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  function normalizeState(input) {
    const next = input && input.version === 2 && typeof input === "object" ? input : baseState();
    next.version = 2;
    next.phase = next.phase === "play" ? "play" : "setup";
    next.mode = next.mode === "couple" ? "couple" : "group";
    next.levelId = typeof next.levelId === "string" ? next.levelId : "all";
    next.players = Array.isArray(next.players) ? next.players : [];
    next.usedCardIds = Array.isArray(next.usedCardIds) ? next.usedCardIds : [];
    next.log = Array.isArray(next.log) ? next.log.slice(0, MAX_LOG_ITEMS) : [];
    next.turnIndex = Number.isInteger(next.turnIndex) ? next.turnIndex : 0;
    next.round = Number.isInteger(next.round) && next.round > 0 ? next.round : 1;
    next.currentDraw = next.currentDraw && typeof next.currentDraw === "object" ? next.currentDraw : null;
    next.notice = next.notice && typeof next.notice === "object" ? next.notice : null;

    next.players = next.players
      .filter((player) => player && typeof player === "object")
      .map((player, index) => ({
        id: typeof player.id === "string" ? player.id : createId(),
        name: typeof player.name === "string" ? player.name : defaultName(next.mode, index),
        gender: genderLabels[player.gender] ? player.gender : "private",
      }));

    ensurePlayerBounds(next);

    const levelIds = validLevels(next.mode).map((level) => level.id);
    if (next.levelId !== "all" && !levelIds.includes(next.levelId)) {
      next.levelId = "all";
      next.currentDraw = null;
    }

    const cardIds = new Set(DATA.cards.map((card) => card.id));
    next.usedCardIds = next.usedCardIds.filter((id) => cardIds.has(id));
    next.log = next.log.filter((entry) => entry && (!entry.cardId || cardIds.has(entry.cardId)));
    if (next.currentDraw && next.currentDraw.cardId && !cardIds.has(next.currentDraw.cardId)) {
      next.currentDraw = null;
    }

    next.turnIndex = clampTurnIndex(next.turnIndex, next.players.length);
    return next;
  }

  function ensurePlayerBounds(target) {
    const min = target.mode === "couple" ? COUPLE_PLAYERS : 2;
    const max = target.mode === "couple" ? COUPLE_PLAYERS : MAX_GROUP_PLAYERS;

    if (target.players.length > max) {
      target.players = target.players.slice(0, max);
    }

    while (target.players.length < min) {
      target.players.push(makePlayer(defaultName(target.mode, target.players.length), target.players.length, target.mode));
    }
  }

  function makePlayer(name, index, mode) {
    const genders = ["male", "female", "private", "other"];
    return {
      id: createId(),
      name: name || defaultName(mode, index),
      gender: genders[index % genders.length],
    };
  }

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function defaultName(mode, index) {
    const names = starterNames[mode] || starterNames.group;
    return names[index] || `Người ${index + 1}`;
  }

  function setMode(mode) {
    const nextMode = mode === "couple" ? "couple" : "group";
    if (state.mode === nextMode) return;

    state.mode = nextMode;
    ensurePlayerBounds(state);
    state.turnIndex = clampTurnIndex(state.turnIndex, state.players.length);
    state.levelId = validLevels(state.mode).some((level) => level.id === state.levelId) ? state.levelId : "all";
    state.currentDraw = null;
    state.notice = null;
    state.usedCardIds = state.usedCardIds.filter((id) => {
      const card = DATA.cards.find((item) => item.id === id);
      return card && card.mode !== state.mode;
    });
    saveState();
    render();
  }

  function startGame() {
    if (!state) return;
    state.phase = "play";
    state.currentDraw = null;
    state.notice = null;
    state.turnIndex = clampTurnIndex(state.turnIndex, state.players.length);
    saveState();
    render();
    requestAnimationFrame(() => {
      document.querySelector(".play-panel")?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  function editRoom() {
    if (!state) return;
    state.phase = "setup";
    state.currentDraw = null;
    state.notice = null;
    saveState();
    render();
    requestAnimationFrame(() => {
      document.querySelector(".setup-panel")?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  function addPlayer() {
    if (!state) return;
    const max = state.mode === "couple" ? COUPLE_PLAYERS : MAX_GROUP_PLAYERS;
    if (state.players.length >= max) return;

    state.players.push(makePlayer(defaultName(state.mode, state.players.length), state.players.length, state.mode));
    state.notice = null;
    saveState();
    render();
  }

  function removeLastPlayer() {
    if (!state || state.players.length <= minPlayers()) return;
    state.players.pop();
    state.turnIndex = clampTurnIndex(state.turnIndex, state.players.length);
    state.currentDraw = null;
    state.notice = null;
    saveState();
    render();
  }

  function removePlayer(playerId) {
    if (state.players.length <= minPlayers()) return;
    const index = state.players.findIndex((player) => player.id === playerId);
    if (index < 0) return;

    state.players.splice(index, 1);
    state.turnIndex = clampTurnIndex(state.turnIndex, state.players.length);
    state.currentDraw = null;
    state.notice = null;
    saveState();
    render();
  }

  function minPlayers() {
    return state.mode === "couple" ? COUPLE_PLAYERS : 2;
  }

  function drawCard(type) {
    if (!state || state.currentDraw) return;
    state = normalizeState(state);
    const pool = availableCards(type);

    if (pool.length === 0) {
      state.notice = {
        title: "Hết card",
        text: "Reset deck để mở lại các lá đã bốc trong lựa chọn hiện tại.",
        tone: type,
      };
      saveState();
      render();
      return;
    }

    const card = pool[Math.floor(Math.random() * pool.length)];
    const player = activePlayer();
    const level = levelById(card.levelId);
    const entry = {
      id: createId(),
      kind: "card",
      cardId: card.id,
      cardType: card.type,
      mode: card.mode,
      levelId: card.levelId,
      levelName: level ? level.name : card.levelLabel,
      playerId: player.id,
      playerName: cleanPlayerName(player),
      gender: player.gender,
      round: state.round,
      turnIndex: state.turnIndex,
      text: card.text,
      createdAt: new Date().toISOString(),
    };

    state.usedCardIds.push(card.id);
    state.currentDraw = entry;
    state.notice = null;
    state.log = [entry].concat(state.log).slice(0, MAX_LOG_ITEMS);
    saveState();
    render();
  }

  function finishCurrentCard() {
    if (!state || !state.currentDraw) return;
    els.gameCard.style.transform = "";
    els.gameCard.style.opacity = "";
    state.currentDraw = null;
    state.notice = null;
    advanceTurn();
    saveState();
    render();
  }

  function skipTurn() {
    if (!state) return;

    if (state.currentDraw) {
      finishCurrentCard();
      return;
    }

    const player = activePlayer();
    const entry = {
      id: createId(),
      kind: "skip",
      mode: state.mode,
      playerId: player.id,
      playerName: cleanPlayerName(player),
      round: state.round,
      turnIndex: state.turnIndex,
      text: "Chuyển lượt.",
      createdAt: new Date().toISOString(),
    };

    state.notice = null;
    state.log = [entry].concat(state.log).slice(0, MAX_LOG_ITEMS);
    advanceTurn();
    saveState();
    render();
  }

  function advanceTurn() {
    const total = state.players.length;
    if (total === 0) return;
    state.turnIndex = (state.turnIndex + 1) % total;
    if (state.turnIndex === 0) {
      state.round += 1;
    }
  }

  function resetDeck() {
    if (!state) return;
    state.usedCardIds = [];
    state.currentDraw = null;
    state.notice = {
      title: "Deck đã reset",
      text: `${cleanPlayerName(activePlayer())}`,
      tone: "truth",
    };
    saveState();
    render();
  }

  function clearLog() {
    if (!state) return;
    state.log = [];
    state.notice = null;
    saveState();
    render();
  }

  function clearAll() {
    const accepted = window.confirm("Xóa toàn bộ cache game?");
    if (!accepted) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      // Ignore storage failures and reset in memory.
    }
    state = baseState();
    saveState();
    render();
  }

  function availableCards(type) {
    const used = new Set(state.usedCardIds);
    return filteredCards(type).filter((card) => !used.has(card.id));
  }

  function filteredCards(type) {
    return DATA.cards.filter((card) => {
      const modeMatch = card.mode === state.mode;
      const levelMatch = state.levelId === "all" || card.levelId === state.levelId;
      const typeMatch = !type || card.type === type;
      return modeMatch && levelMatch && typeMatch;
    });
  }

  function validLevels(mode) {
    return DATA.levels.filter((level) => level.mode === mode);
  }

  function levelById(levelId) {
    return DATA.levels.find((level) => level.id === levelId);
  }

  function activePlayer() {
    return state.players[clampTurnIndex(state.turnIndex, state.players.length)] || state.players[0];
  }

  function nextPlayer() {
    return offsetPlayer(1);
  }

  function cleanPlayerName(player) {
    const name = (player && player.name ? player.name : "").trim();
    return name || "Người chơi";
  }

  function clampTurnIndex(index, total) {
    if (!total) return 0;
    return Math.max(0, Math.min(index, total - 1));
  }

  function renderLoading() {
    setCacheStatus("Đang tải", false);
    els.cardKicker.textContent = "Đang tải";
    els.cardTitle.textContent = "Trust Or Do";
    els.cardText.textContent = "Card.csv";
    els.choiceActions.hidden = true;
    els.cardNextActions.hidden = true;
    setControlsDisabled(true);
  }

  function render() {
    if (!state) return;
    renderPhase();
    renderModes();
    renderLevels();
    renderPlayers();
    renderLiveSections();
    updateButtons();
  }

  function renderPhase() {
    els.gameLayout.classList.toggle("phase-setup", state.phase !== "play");
    els.gameLayout.classList.toggle("phase-play", state.phase === "play");
  }

  function renderLiveSections() {
    renderRoles();
    renderCard();
    renderState();
    renderLog();
    updateButtons();
  }

  function renderModes() {
    els.modeButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.mode === state.mode);
    });
  }

  function renderLevels() {
    const selected = state.levelId;
    els.levelSelect.innerHTML = "";

    const allOption = document.createElement("option");
    allOption.value = "all";
    allOption.textContent = state.mode === "couple" ? "Tất cả level Couple" : "Tất cả level Đông người";
    els.levelSelect.appendChild(allOption);

    validLevels(state.mode).forEach((level) => {
      const option = document.createElement("option");
      option.value = level.id;
      option.textContent = compactLevelName(level.name);
      els.levelSelect.appendChild(option);
    });

    els.levelSelect.value = selected;
    if (!els.levelSelect.value) {
      els.levelSelect.value = "all";
      state.levelId = "all";
    }
  }

  function renderPlayers() {
    const fragment = document.createDocumentFragment();
    const activeId = activePlayer().id;
    const holderId = state.currentDraw ? state.currentDraw.playerId : "";

    state.players.forEach((player) => {
      const row = els.playerTemplate.content.firstElementChild.cloneNode(true);
      row.dataset.playerId = player.id;
      row.classList.toggle("is-active", player.id === activeId && !state.currentDraw);
      row.classList.toggle("is-card-holder", player.id === holderId);

      const input = row.querySelector(".player-name");
      input.value = player.name;

      const select = row.querySelector(".player-gender");
      select.value = player.gender;

      const removeButton = row.querySelector(".remove-player");
      removeButton.disabled = state.players.length <= minPlayers();

      fragment.appendChild(row);
    });

    els.playersList.replaceChildren(fragment);
    els.playerCount.textContent = state.players.length;
  }

  function renderRoles() {
    const total = filteredCards(null).length;
    const remaining = availableCards(null).length;
    const current = state.currentDraw ? state.currentDraw.playerName : cleanPlayerName(activePlayer());
    const after = state.currentDraw ? cleanPlayerName(nextPlayer()) : current;
    const roles = [
      { label: state.currentDraw ? "Đang giữ card" : "Lượt hiện tại", value: current },
      { label: state.currentDraw ? "Sau card" : "Lựa chọn", value: state.currentDraw ? after : "Thật / Thách" },
      { label: "Level", value: selectedLevelName() },
      { label: "Deck", value: `${remaining}/${total}` },
    ];

    els.rolesGrid.innerHTML = roles
      .map((role) => `
        <div class="role-card">
          <span>${escapeHtml(role.label)}</span>
          <strong>${escapeHtml(role.value)}</strong>
        </div>
      `)
      .join("");
  }

  function offsetPlayer(offset) {
    const total = state.players.length;
    if (!total) return null;
    const index = (state.turnIndex + offset + total) % total;
    return state.players[index];
  }

  function renderCard() {
    const modeClass = state.mode === "couple" ? "mode-couple" : "mode-group";
    els.gameCard.style.transform = "";
    els.gameCard.style.opacity = "";

    if (state.notice) {
      const tone = state.notice.tone === "dare" ? "is-dare" : "is-truth";
      els.gameCard.className = `game-card ${modeClass} ${tone} is-notice`;
      els.cardCornerA.textContent = "TOD";
      els.cardCornerB.textContent = state.mode === "couple" ? "CPL" : "GROUP";
      els.cardKicker.textContent = "Thông báo";
      els.cardTitle.textContent = state.notice.title;
      els.cardText.textContent = state.notice.text;
      els.cardMode.textContent = modeLabel(state.mode);
      els.cardLevel.textContent = selectedLevelName();
      els.choiceActions.hidden = DATA.cards.length === 0;
      els.cardNextActions.hidden = true;
      return;
    }

    if (!state.currentDraw) {
      const player = activePlayer();
      els.gameCard.className = `game-card ${modeClass} is-choice`;
      els.cardCornerA.textContent = "LƯỢT";
      els.cardCornerB.textContent = state.mode === "couple" ? "CPL" : "GROUP";
      els.cardKicker.textContent = `Round ${state.round}`;
      els.cardTitle.textContent = cleanPlayerName(player);
      els.cardText.textContent = selectedLevelName();
      els.cardMode.textContent = modeLabel(state.mode);
      els.cardLevel.textContent = levelHint();
      els.choiceActions.hidden = false;
      els.cardNextActions.hidden = true;
      return;
    }

    const cardType = state.currentDraw.cardType;
    const typeClass = cardType === "dare" ? "is-dare" : "is-truth";

    els.gameCard.className = `game-card ${state.currentDraw.mode === "couple" ? "mode-couple" : "mode-group"} ${typeClass} is-revealed`;
    els.cardCornerA.textContent = cardType === "dare" ? "THÁCH" : "THẬT";
    els.cardCornerB.textContent = state.currentDraw.mode === "couple" ? "CPL" : "GROUP";
    els.cardKicker.textContent = state.currentDraw.playerName;
    els.cardTitle.textContent = typeLabel(cardType);
    els.cardText.textContent = state.currentDraw.text;
    els.cardMode.textContent = modeLabel(state.currentDraw.mode);
    els.cardLevel.textContent = compactLevelName(state.currentDraw.levelName || selectedLevelName());
    els.choiceActions.hidden = true;
    els.cardNextActions.hidden = false;
  }

  function renderState() {
    const total = filteredCards(null).length;
    const remaining = availableCards(null).length;
    const usedInScope = total - remaining;
    const tiles = [
      { label: "Mode", value: modeLabel(state.mode) },
      { label: "Level", value: selectedLevelName() },
      { label: "Người chơi", value: `${state.players.length}` },
      { label: "Đã bốc", value: `${usedInScope}` },
      { label: "Lượt", value: cleanPlayerName(activePlayer()) },
      { label: "Round", value: `${state.round}` },
    ];

    els.stateGrid.innerHTML = tiles
      .map((tile) => `
        <div class="state-tile">
          <span>${escapeHtml(tile.label)}</span>
          <strong>${escapeHtml(tile.value)}</strong>
        </div>
      `)
      .join("");

    els.deckRemainText.textContent = `${remaining}/${total}`;
    const percent = total > 0 ? Math.round((remaining / total) * 100) : 0;
    els.deckProgress.style.width = `${percent}%`;
    els.roundBadge.textContent = `Round ${state.round}`;
  }

  function renderLog() {
    els.logCount.textContent = state.log.length;

    if (state.log.length === 0) {
      els.logList.innerHTML = '<div class="empty-state">Chưa có log.</div>';
      return;
    }

    els.logList.innerHTML = state.log
      .map((entry) => {
        const klass = entry.kind === "skip" ? "skip" : entry.cardType;
        const title = entry.kind === "skip"
          ? `${entry.playerName} bỏ qua`
          : `${entry.playerName} - ${typeLabel(entry.cardType)}`;
        const level = entry.levelName ? compactLevelName(entry.levelName) : modeLabel(entry.mode);
        return `
          <article class="log-item ${escapeHtml(klass)}">
            <strong>${escapeHtml(title)}</strong>
            <p>${escapeHtml(entry.text)}</p>
            <small>${escapeHtml(level)} | ${formatTime(entry.createdAt)}</small>
          </article>
        `;
      })
      .join("");
  }

  function updateButtons() {
    const max = state.mode === "couple" ? COUPLE_PLAYERS : MAX_GROUP_PLAYERS;
    const min = minPlayers();
    const inCard = Boolean(state.currentDraw);
    const hasDeck = DATA.cards.length > 0;

    els.levelSelect.disabled = !hasDeck || inCard;
    els.addPlayerBtn.disabled = state.players.length >= max;
    els.startGameBtn.disabled = !hasDeck || state.players.length < min;
    els.editRoomBtn.disabled = false;
    els.quickAddPlayerBtn.disabled = state.players.length >= max;
    els.removePlayerBtn.disabled = state.players.length <= min;
    els.skipTurnBtn.disabled = state.players.length === 0;
    els.clearLogBtn.disabled = state.log.length === 0;
    els.resetDeckBtn.disabled = !hasDeck;
    els.clearAllBtn.disabled = false;
    els.nextTurnBtn.disabled = !inCard;
    els.drawTruthBtn.disabled = inCard || !hasDeck || availableCards("truth").length === 0;
    els.drawDareBtn.disabled = inCard || !hasDeck || availableCards("dare").length === 0;
  }

  function setControlsDisabled(disabled) {
    [
      els.levelSelect,
      els.startGameBtn,
      els.editRoomBtn,
      els.addPlayerBtn,
      els.quickAddPlayerBtn,
      els.removePlayerBtn,
      els.drawTruthBtn,
      els.drawDareBtn,
      els.nextTurnBtn,
      els.skipTurnBtn,
      els.clearLogBtn,
      els.resetDeckBtn,
      els.clearAllBtn,
    ].forEach((control) => {
      if (control) control.disabled = disabled;
    });
  }

  function selectedLevelName() {
    if (state.levelId === "all") {
      return state.mode === "couple" ? "Tất cả Couple" : "Tất cả Đông người";
    }
    const level = levelById(state.levelId);
    return level ? compactLevelName(level.name) : "Tất cả level";
  }

  function levelHint() {
    if (state.levelId === "all") {
      return state.mode === "couple" ? "3 level Couple" : "4 level Đông người";
    }
    const level = levelById(state.levelId);
    return level && level.hint ? level.hint : "Level đang chọn";
  }

  function compactLevelName(name) {
    return String(name || "")
      .replace(/\s*\(([^)]*)\)/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function modeLabel(mode) {
    return mode === "couple" ? "Couple" : "Đông người";
  }

  function typeLabel(type) {
    return type === "dare" ? "Thách" : "Thật";
  }

  function formatTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  function startSwipe(event) {
    if (!state || !state.currentDraw || event.target.closest("button, input, select")) return;
    drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      dy: 0,
    };
    els.gameCard.setPointerCapture(event.pointerId);
    els.gameCard.classList.add("is-dragging");
  }

  function moveSwipe(event) {
    if (!drag || drag.id !== event.pointerId) return;
    drag.dx = event.clientX - drag.startX;
    drag.dy = event.clientY - drag.startY;
    if (Math.abs(drag.dx) < 8) return;

    const rotate = Math.max(-7, Math.min(7, drag.dx / 18));
    const opacity = Math.max(0.72, 1 - Math.abs(drag.dx) / 520);
    els.gameCard.style.transform = `translateX(${drag.dx}px) rotate(${rotate}deg)`;
    els.gameCard.style.opacity = String(opacity);
  }

  function endSwipe(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const shouldAdvance = Math.abs(drag.dx) > 86 && Math.abs(drag.dx) > Math.abs(drag.dy) * 1.25;
    cancelSwipe();
    if (shouldAdvance) {
      finishCurrentCard();
    }
  }

  function cancelSwipe() {
    drag = null;
    els.gameCard.classList.remove("is-dragging");
    els.gameCard.style.transform = "";
    els.gameCard.style.opacity = "";
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
})();
