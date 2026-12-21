(() => {
  const MAX_AP = 3;
  const HAND_SIZE = 5;

  const data = {
    cards: [],
    clueSlots: [],
    cases: [],
    diagnosisChoices: []
  };

  let soundEnabled = false;
  let audioCtx = null;

  let state = null;
  let pendingDisposition = null;
  let selectedDiagnosisId = null;

  const $ = (id) => document.getElementById(id);

  const esc = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

  const shuffle = (arr) => {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  function playBeep(freq = 680, duration = 0.08, type = "sine") {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function showScreen(screenId) {
    ["screen-start", "screen-game", "screen-debrief"].forEach((id) => {
      $(id).classList.toggle("hidden", id !== screenId);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function init() {
    try {
      const [cardsRes, casesRes] = await Promise.all([
        fetch("./data/cards.json", { cache: "no-cache" }),
        fetch("./data/cases.json", { cache: "no-cache" })
      ]);
      if (!cardsRes.ok || !casesRes.ok) {
        throw new Error("Không tải được file JSON trong thư mục data/.");
      }
      const cardsJson = await cardsRes.json();
      const casesJson = await casesRes.json();

      data.cards = cardsJson.cards || [];
      data.clueSlots = cardsJson.clueSlots || [];
      data.cases = casesJson.cases || [];
      data.diagnosisChoices = casesJson.diagnosisChoices || [];

      renderCaseSelector();
      bindEvents();
      showScreen("screen-start");
    } catch (err) {
      const box = $("load-error");
      box.textContent = `Lỗi nạp dữ liệu: ${err.message} Hãy kiểm tra lại file data/cards.json và data/cases.json trên GitHub.`;
      box.classList.remove("hidden");
    }
  }

  function renderCaseSelector() {
    const wrap = $("case-list");
    wrap.innerHTML = "";
    data.cases.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "btn-ghost";
      btn.textContent = c.codeLabel;
      btn.addEventListener("click", () => startCase(c.id));
      wrap.appendChild(btn);
    });
  }

  function bindEvents() {
    $("btn-sound").addEventListener("click", () => {
      soundEnabled = !soundEnabled;
      $("btn-sound").textContent = soundEnabled ? "🔊 Âm thanh: Bật" : "🔇 Âm thanh: Tắt";
      if (soundEnabled) playBeep(880, 0.06);
    });

    $("btn-home").addEventListener("click", () => showScreen("screen-start"));
    $("btn-random-case").addEventListener("click", () => {
      const chosen = data.cases[Math.floor(Math.random() * data.cases.length)];
      startCase(chosen.id);
    });

    $("btn-end-turn").addEventListener("click", endTurn);
    $("btn-op").addEventListener("click", () => openDispositionModal("emergency_surgery"));
    $("btn-icu").addEventListener("click", () => openDispositionModal("conservative_icu"));

    $("btn-modal-cancel").addEventListener("click", closeModal);
    $("btn-modal-confirm").addEventListener("click", confirmDisposition);

    $("btn-play-again").addEventListener("click", () => {
      const others = data.cases.filter((c) => c.id !== state?.caseData?.id);
      const next = others.length
        ? others[Math.floor(Math.random() * others.length)]
        : data.cases[0];
      startCase(next.id);
    });
    $("btn-back-menu").addEventListener("click", () => showScreen("screen-start"));
  }

  function startCase(caseId) {
    const caseData = data.cases.find((c) => c.id === caseId) || data.cases[0];
    const initSt = caseData.initialState;

    state = {
      caseData,
      turn: 1,
      ap: MAX_AP,
      hp: initSt.hp,
      systolicBP: initSt.systolicBP,
      diastolicBP: initSt.diastolicBP,
      heartRate: initSt.heartRate,
      spo2: initSt.spo2,
      temp: initSt.temp,
      reputation: 100,
      scoreAdjust: 0,
      cluesRevealed: {},
      pending: [], // { cardId, slotId, name, remaining }
      delayedEffects: [], // { hpDelta, bpDelta, log }
      drawPile: [],
      hand: [],
      discardPile: [],
      exhaustedIds: new Set(),
      usedOnceIds: new Set(),
      logs: []
    };

    const pool = shuffle(data.cards.slice());
    // Ensure a fair opening hand: 1 exam, 1 diagnostic, and Ringer Lactate
    const opening = [];
    const pick = (predicate) => {
      const idx = pool.findIndex(predicate);
      if (idx >= 0) opening.push(pool.splice(idx, 1)[0]);
    };
    pick((c) => c.id === "fluid_rl");
    pick((c) => c.category === "exam");
    pick((c) => c.category === "diagnostic");
    while (opening.length < HAND_SIZE && pool.length > 0) {
      opening.push(pool.shift());
    }

    state.hand = shuffle(opening);
    state.drawPile = pool;

    addLog(
      `02:00 sáng — Nhận ${caseData.codeLabel}. Bệnh nhân vào viện với tình trạng tụt áp nhẹ, cần tìm manh mối trước khi chốt hướng xử trí!`,
      "info"
    );
    playBeep(720, 0.08);
    showScreen("screen-game");
    renderGame();
  }

  function addLog(text, type = "info") {
    state.logs.unshift({ turn: state.turn, text, type });
  }

  function drawCards(count) {
    for (let i = 0; i < count; i++) {
      if (state.drawPile.length === 0) {
        if (state.discardPile.length === 0) break;
        state.drawPile = shuffle(state.discardPile);
        state.discardPile = [];
      }
      state.hand.push(state.drawPile.shift());
    }
  }

  function revealClue(slotId, name) {
    const clueText = state.caseData.clueReveals[slotId];
    if (clueText && !state.cluesRevealed[slotId]) {
      state.cluesRevealed[slotId] = clueText;
      addLog(`Mở manh mối [${name}]: ${clueText}`, "good");
      playBeep(960, 0.09);
    }
  }

  function applyStatDelta(hpDelta = 0, bpDelta = 0, hrDelta = 0) {
    state.hp = clamp(state.hp + hpDelta, 0, 100);
    state.systolicBP = clamp(state.systolicBP + bpDelta, 45, 135);
    state.diastolicBP = clamp(Math.round(state.diastolicBP + bpDelta * 0.55), 25, 90);
    state.heartRate = clamp(state.heartRate + hrDelta, 55, 165);
  }

  function playCard(cardIndex) {
    const card = state.hand[cardIndex];
    if (!card) return;

    if (card.apCost > state.ap) {
      showToast(`Không đủ AP! Cần ${card.apCost} AP.`);
      return;
    }
    if (card.reputationCost && state.reputation < card.reputationCost) {
      showToast(`Uy tín không đủ (cần ${card.reputationCost} điểm).`);
      return;
    }
    if (card.oncePerCase && state.usedOnceIds.has(card.id)) {
      showToast("Lá bài này chỉ dùng 1 lần mỗi ca.");
      return;
    }

    // Remove from hand and pay AP
    state.hand.splice(cardIndex, 1);
    state.ap -= card.apCost;
    playBeep(560, 0.06, "triangle");

    // 1. Check BP condition (e.g., CTA abdomen)
    if (card.minSystolicBP && state.systolicBP < card.minSystolicBP) {
      applyStatDelta(-25, -10, 10);
      state.scoreAdjust -= 12;
      state.discardPile.push(card);
      addLog(card.failEvent || "Bệnh nhân tụt áp khi đi chụp!", "danger");
      showToast("Biến cố! Tụt áp trên bàn chụp CT (-25 Sinh hiệu)");
      playBeep(260, 0.25, "sawtooth");
      if (checkDefeat()) return;
      renderGame();
      return;
    }

    // 2. Special actions
    if (card.specialAction === "gain_ap") {
      state.ap += card.apGain || 2;
      state.usedOnceIds.add(card.id);
      addLog(`Uống ${card.name}: tỉnh hẳn! (+${card.apGain || 2} AP lượt này).`, "good");
      showToast(`+${card.apGain || 2} AP!`);
    } else if (card.specialAction === "speed_pending") {
      state.reputation = Math.max(0, state.reputation - (card.reputationCost || 10));
      if (state.pending.length > 0) {
        const finished = [];
        state.pending.forEach((p) => {
          p.remaining -= 1;
          if (p.remaining <= 0) finished.push(p);
        });
        state.pending = state.pending.filter((p) => p.remaining > 0);
        finished.forEach((p) => revealClue(p.slotId, p.name));
        addLog(`Đã gọi đàn anh giục phòng CLS (-10 Uy tín, giảm 1 lượt chờ).`, "info");
        showToast("Đã giục phòng CLS (-1 lượt chờ)!");
      } else {
        drawCards(1);
        addLog(`Gọi đàn anh hội chẩn nhanh (-10 Uy tín, rút +1 lá bài).`, "info");
        showToast("Rút thêm +1 lá bài!");
      }
    }

    // 3. Diagnostic / Exam clue reveal or pending queue
    if (card.clueSlot) {
      let extraNote = "";
      if (card.id === "xray_upright" && state.systolicBP < 85) {
        extraNote = " (HA < 85, bệnh nhân không đứng nổi → tự đổi sang nằm nghiêng trái.)";
      }

      if (card.pendingTurns > 0) {
        state.pending.push({
          cardId: card.id,
          slotId: card.clueSlot,
          name: card.name,
          remaining: card.pendingTurns
        });
        addLog(`Đã chỉ định [${card.name}] — chờ ${card.pendingTurns} lượt trả kết quả.${extraNote}`, "info");
        showToast(`Đang chờ kết quả (${card.pendingTurns} lượt)`);
      } else {
        revealClue(card.clueSlot, card.name);
        if (extraNote) addLog(extraNote, "warn");
      }
    }

    // 4. Tag reactions (resuscitation, traps, antibiotics, etc.)
    const reaction = state.caseData.tagReactions?.[card.tag];
    if (reaction) {
      if (card.tag === "vasopressor_early" && state.systolicBP >= 95) {
        applyStatDelta(-5, 8, 5);
        state.scoreAdjust -= 8;
        addLog("HA chưa quá thấp mà đã dùng vận mạch liều cao — tăng hậu gánh không cần thiết.", "warn");
      } else {
        applyStatDelta(reaction.hpDelta || 0, reaction.bpDelta || 0, reaction.hrDelta || 0);
        state.scoreAdjust += reaction.scoreBonus || 0;
        addLog(reaction.log, reaction.type || (reaction.scoreBonus < 0 ? "warn" : "good"));

        if (reaction.delayedHp || reaction.delayedBp) {
          state.delayedEffects.push({
            hpDelta: reaction.delayedHp || 0,
            bpDelta: reaction.delayedBp || 0,
            log: reaction.delayedLog || "Tác dụng phụ muộn từ can thiệp trước!"
          });
        }
        if (reaction.type === "danger") {
          showToast("Cảnh báo biến chứng nặng!");
          playBeep(240, 0.28, "sawtooth");
        }
      }
    }

    // 5. Move card to exhaust or discard
    if (card.exhaustOnPlay) {
      state.exhaustedIds.add(card.id);
    } else {
      state.discardPile.push(card);
    }

    if (checkDefeat()) return;
    renderGame();
  }

  function endTurn() {
    if (!state) return;

    // 1. Apply disease progression (intent)
    const intents = state.caseData.turnIntents;
    const intent = intents[Math.min(state.turn - 1, intents.length - 1)];
    applyStatDelta(intent.hpDelta, intent.bpDelta, intent.hrDelta);
    addLog(`Diễn tiến lượt ${state.turn}: ${intent.label}.`, "warn");

    // 2. Apply delayed effects (e.g., early vasopressor rebound)
    if (state.delayedEffects.length > 0) {
      state.delayedEffects.forEach((eff) => {
        applyStatDelta(eff.hpDelta, eff.bpDelta, 6);
        addLog(eff.log, "danger");
      });
      state.delayedEffects = [];
      playBeep(280, 0.22, "sawtooth");
    }

    // 3. Tick pending diagnostics
    if (state.pending.length > 0) {
      const done = [];
      state.pending.forEach((p) => {
        p.remaining -= 1;
        if (p.remaining <= 0) done.push(p);
      });
      state.pending = state.pending.filter((p) => p.remaining > 0);
      done.forEach((p) => revealClue(p.slotId, p.name));
    }

    // 4. Check HP <= 0
    if (checkDefeat()) return;

    // 5. Check max turns exceeded
    if (state.turn >= state.caseData.initialState.maxTurns) {
      finishGame(null, null, `Quá giờ vàng cấp cứu (${state.caseData.initialState.maxTurns} lượt) — bệnh nhân sốc không hồi phục!`);
      return;
    }

    // 6. Next turn setup
    state.turn += 1;
    state.ap = MAX_AP;
    state.discardPile.push(...state.hand);
    state.hand = [];
    drawCards(HAND_SIZE);
    playBeep(640, 0.06);
    renderGame();
  }

  function checkDefeat() {
    if (state.hp <= 0) {
      finishGame(null, null, "Bệnh nhân trụy mạch / tử vong trước khi kịp chốt hướng xử trí.");
      return true;
    }
    return false;
  }

  function openDispositionModal(disposition) {
    pendingDisposition = disposition;
    selectedDiagnosisId = null;

    const label =
      disposition === "emergency_surgery"
        ? "🔪 Chuyển mổ cấp cứu"
        : "🛏️ Điều trị bảo tồn (ICU)";
    $("modal-title").textContent = `Xác nhận: ${label}`;
    $("modal-desc").textContent =
      "Trước khi ra y lệnh cuối cùng, hãy chốt chẩn đoán bạn nghĩ tới nhiều nhất:";
    $("btn-modal-confirm").disabled = true;

    const wrap = $("diagnosis-options");
    wrap.innerHTML = "";
    data.diagnosisChoices.forEach((d) => {
      const btn = document.createElement("button");
      btn.className = "diag-option";
      btn.textContent = d.label;
      btn.addEventListener("click", () => {
        selectedDiagnosisId = d.id;
        wrap.querySelectorAll(".diag-option").forEach((el) => el.classList.remove("selected"));
        btn.classList.add("selected");
        $("btn-modal-confirm").disabled = false;
      });
      wrap.appendChild(btn);
    });

    $("modal-confirm").classList.remove("hidden");
  }

  function closeModal() {
    $("modal-confirm").classList.add("hidden");
    pendingDisposition = null;
    selectedDiagnosisId = null;
  }

  function confirmDisposition() {
    const disp = pendingDisposition;
    const diag = selectedDiagnosisId;
    closeModal();
    if (!disp || !diag) return;
    finishGame(disp, diag, null);
  }

  function finishGame(playerDisp, playerDiagId, forcedFailReason) {
    const c = state.caseData;
    const alive = state.hp > 0 && !forcedFailReason;
    const rightDisp = playerDisp === c.correctDisposition;
    const rightDiag = playerDiagId === c.trueDiagnosisId;

    let rawScore = 0;
    if (alive) {
      if (rightDisp && rightDiag) {
        rawScore += 60;
      } else if (rightDisp && !rightDiag) {
        rawScore += 30;
      } else {
        rawScore += 0;
      }
      rawScore += Math.round(state.hp * 0.25);
      if (rightDisp) {
        rawScore += Math.max(0, (c.initialState.maxTurns - state.turn + 1) * 3);
      }
    }
    rawScore += state.scoreAdjust;
    rawScore -= Math.round(Math.max(0, 100 - state.reputation) * 0.5);

    const score = clamp(Math.round(rawScore), 0, 100);

    let outcomeClass = "lose";
    let rankText = "Sáng mai ở lại pha trà cho khoa và viết tường trình!";
    let reasonText = forcedFailReason || "";

    if (!alive) {
      outcomeClass = "lose";
      rankText = "Báo động đỏ giao ban sáng — Rút kinh nghiệm sâu sắc!";
    } else if (rightDisp && rightDiag && score >= 75) {
      outcomeClass = "win";
      rankText = "Trưởng khoa gật gù khen trước giao ban sáng!";
      reasonText = c.dispositionFeedback[playerDisp];
    } else if (rightDisp && rightDiag) {
      outcomeClass = "partial";
      rankText = "Cứu được bệnh nhân, nhưng còn vài điểm cần mài giũa.";
      reasonText = c.dispositionFeedback[playerDisp];
    } else if (rightDisp && !rightDiag) {
      outcomeClass = "partial";
      rankText = "Xử trí đúng hướng nhưng chẩn đoán chưa trúng gốc bệnh!";
      reasonText = `Hướng xử trí cứu được bệnh nhân nhưng bạn chưa gọi đúng tên bệnh gốc (${c.trueDiagnosis}).`;
    } else {
      outcomeClass = "lose";
      rankText = "Quyết định lệch hướng — Sáng mai có lịch kiểm điểm ca!";
      reasonText = c.dispositionFeedback[playerDisp] || forcedFailReason;
    }

    const dispText = (d) =>
      d === "emergency_surgery"
        ? "Chuyển mổ cấp cứu"
        : d === "conservative_icu"
        ? "Điều trị bảo tồn (ICU)"
        : "Chưa kịp chốt";

    const diagText = (id) =>
      data.diagnosisChoices.find((x) => x.id === id)?.label || "Chưa chốt";

    const banner = $("debrief-banner");
    banner.className = `debrief-banner ${outcomeClass}`;
    $("debrief-rank").textContent = rankText;
    $("debrief-score").textContent = `Điểm trực đêm: ${score} / 100`;
    $("debrief-reason").textContent = reasonText;

    $("debrief-summary-grid").innerHTML = `
      <div class="summary-box">
        <div class="k">Chẩn đoán thật</div>
        <strong>${esc(c.trueDiagnosis)}</strong>
      </div>
      <div class="summary-box">
        <div class="k">Bạn chốt</div>
        <strong>${esc(diagText(playerDiagId))}</strong>
      </div>
      <div class="summary-box">
        <div class="k">Hướng xử trí đúng</div>
        <strong>${esc(dispText(c.correctDisposition))}</strong>
      </div>
      <div class="summary-box">
        <div class="k">Quyết định của bạn</div>
        <strong>${esc(dispText(playerDisp))}</strong>
      </div>
      <div class="summary-box">
        <div class="k">Sinh hiệu còn lại</div>
        <strong>${state.hp}/100 · HA ${state.systolicBP}/${state.diastolicBP} mmHg</strong>
      </div>
      <div class="summary-box">
        <div class="k">Số lượt / Uy tín</div>
        <strong>Lượt ${state.turn}/${c.initialState.maxTurns} · Uy tín ${state.reputation}</strong>
      </div>
    `;

    $("debrief-pearls").innerHTML = c.debriefPearls
      .map((p) => `<li>${esc(p)}</li>`)
      .join("");

    $("debrief-log").innerHTML = state.logs
      .slice()
      .reverse()
      .map(
        (l) =>
          `<div class="log-item ${esc(l.type)}"><strong>[L${l.turn}]</strong> ${esc(l.text)}</div>`
      )
      .join("");

    playBeep(outcomeClass === "win" ? 980 : 300, outcomeClass === "win" ? 0.16 : 0.3);
    showScreen("screen-debrief");
  }

  function renderGame() {
    const c = state.caseData;
    const maxTurns = c.initialState.maxTurns;
    const intent = c.turnIntents[Math.min(state.turn - 1, c.turnIntents.length - 1)];

    $("case-title").textContent = `${c.codeLabel} — 02:00 AM`;
    $("turn-badge").textContent = `Lượt ${state.turn} / ${maxTurns}`;
    $("complaint-text").textContent = c.initialState.presentingComplaint;
    $("intent-text").textContent = `Diễn tiến kế: ${intent.label}`;

    // Vitals
    $("vital-hp").textContent = `${state.hp} / 100`;
    $("vital-hp").className = `vital-value ${
      state.hp > 55 ? "vital-green" : state.hp > 30 ? "vital-amber" : "vital-red"
    }`;
    const hpBar = $("bar-hp");
    hpBar.style.width = `${state.hp}%`;
    hpBar.className = `hp-fill ${
      state.hp > 55 ? "" : state.hp > 30 ? "warn" : "danger"
    }`;

    $("vital-bp").textContent = `${state.systolicBP}/${state.diastolicBP}`;
    $("vital-bp").className = `vital-value ${
      state.systolicBP >= 90 ? "vital-green" : state.systolicBP >= 78 ? "vital-amber" : "vital-red"
    }`;

    $("vital-hr").textContent = `${state.heartRate} l/p`;
    $("vital-hr").className = `vital-value ${state.heartRate > 125 ? "vital-red" : "vital-amber"}`;
    $("vital-spo2").textContent = `${state.spo2}%`;
    $("vital-temp").textContent = state.temp;
    $("vital-rep").textContent = `${state.reputation}`;

    const ecgWrap = $("ecg-strip");
    ecgWrap.classList.toggle("danger", state.hp <= 35 || state.systolicBP < 80);
    $("ecg-line").setAttribute("stroke", state.hp <= 35 ? "#f85149" : "#3fb950");

    // Clues
    const revealedCount = Object.keys(state.cluesRevealed).length;
    $("clues-count").textContent = `${revealedCount} / ${data.clueSlots.length} đã mở`;
    const clueGrid = $("clues-grid");
    clueGrid.innerHTML = "";
    data.clueSlots.forEach((slot) => {
      const pend = state.pending.find((p) => p.slotId === slot.id);
      const rev = state.cluesRevealed[slot.id];
      const div = document.createElement("div");
      if (rev) {
        div.className = "clue-slot revealed";
        div.innerHTML = `<div class="clue-name">✔ ${esc(slot.label)}</div><div class="clue-body">${esc(rev)}</div>`;
      } else if (pend) {
        div.className = "clue-slot pending";
        div.innerHTML = `<div class="clue-name">⏳ ${esc(slot.label)}</div><div class="clue-body">Đang chờ kết quả (còn ${pend.remaining} lượt)</div>`;
      } else {
        div.className = "clue-slot";
        div.innerHTML = `<div class="clue-name">? ${esc(slot.label)}</div><div class="clue-body">Chưa thu thập</div>`;
      }
      clueGrid.appendChild(div);
    });

    const pendingBar = $("pending-bar");
    if (state.pending.length > 0) {
      pendingBar.classList.remove("hidden");
      pendingBar.innerHTML =
        `<strong>CLS đang chờ trả:</strong> ` +
        state.pending.map((p) => `${esc(p.name)} (còn ${p.remaining} lượt)`).join(" · ");
    } else {
      pendingBar.classList.add("hidden");
    }

    // Logs
    $("game-log").innerHTML = state.logs
      .map(
        (l) =>
          `<div class="log-item ${esc(l.type)}"><strong>[L${l.turn}]</strong> ${esc(l.text)}</div>`
      )
      .join("");

    // AP dots
    const dots = [];
    for (let i = 0; i < Math.max(MAX_AP, state.ap); i++) {
      dots.push(`<span class="ap-dot ${i < state.ap ? "filled" : ""}"></span>`);
    }
    $("ap-dots").innerHTML = dots.join("");
    $("ap-text").textContent = `${state.ap} AP`;
    $("deck-count").textContent = `Rút: ${state.drawPile.length}`;
    $("discard-count").textContent = `Bỏ: ${state.discardPile.length}`;

    // Hand
    const handEl = $("hand-container");
    handEl.innerHTML = "";
    state.hand.forEach((card, idx) => {
      const btn = document.createElement("button");
      btn.className = `card-btn cat-${card.category}`;
      const bpWarn = card.minSystolicBP && state.systolicBP < card.minSystolicBP;
      const disabled =
        card.apCost > state.ap ||
        (card.reputationCost && state.reputation < card.reputationCost);
      btn.disabled = Boolean(disabled);

      const metaLeft = card.pendingTurns
        ? `Pending: ${card.pendingTurns} lượt`
        : card.exhaustOnPlay
        ? "Dùng 1 lần"
        : "Tái sử dụng";
      const metaRight = bpWarn
        ? `<span class="badge-warn">⚠ HA &lt; ${card.minSystolicBP}!</span>`
        : card.reputationCost
        ? `-${card.reputationCost} Uy tín`
        : "";

      btn.innerHTML = `
        <div>
          <div class="card-top">
            <span class="card-cat">${esc(card.categoryLabel)}</span>
            <span class="ap-badge">${card.apCost} AP</span>
          </div>
          <div class="card-name">${esc(card.name)}</div>
        </div>
        <div class="card-desc">${esc(card.shortDesc)}</div>
        <div class="card-meta">
          <span>${esc(metaLeft)}</span>
          <span>${metaRight}</span>
        </div>
      `;
      btn.addEventListener("click", () => playCard(idx));
      handEl.appendChild(btn);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
