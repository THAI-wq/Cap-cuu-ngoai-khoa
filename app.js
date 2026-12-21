(() => {
  const MAX_AP = 3;

  const data = { cards: [], clueSlots: [], bodyZones: [], cases: [], diagnosisChoices: [] };
  let soundEnabled = false;
  let audioCtx = null;
  let state = null;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function playBeep(freq = 680, duration = 0.08, type = "sine") {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {}
  }

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2900);
  }

  function formatClock(totalMinutes) {
    const base = 2 * 60 + totalMinutes; // 02:00 AM
    const hh = String(Math.floor(base / 60) % 24).padStart(2, "0");
    const mm = String(base % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  /* ================== SVG CHARACTER PORTRAITS (KIỂU A) ================== */
  function characterSVG(who, mood = "normal") {
    const brow = {
      normal: "",
      happy: "M42,46 Q48,43 54,46 M66,46 Q72,43 78,46",
      alert: "M41,44 L54,48 M79,44 L66,48",
      strict: "M41,47 L54,49 M79,47 L66,49",
      pain: "M41,48 L54,43 M79,48 L66,43",
      calm: "M42,46 L53,46 M67,46 L78,46",
      worried: "M41,48 Q47,42 54,46 M66,46 Q73,42 79,48",
      relieved: "M42,46 Q48,43 54,46 M66,46 Q72,43 78,46",
      angry: "M41,43 L54,50 M79,43 L66,50",
      shock: "M40,44 L54,42 M66,42 L80,44"
    }[mood] || "";

    const mouth = {
      normal: '<path d="M51,78 Q60,82 69,78" fill="none" stroke="#6b3b2e" stroke-width="2.6" stroke-linecap="round"/>',
      happy: '<path d="M49,76 Q60,87 71,76" fill="none" stroke="#6b3b2e" stroke-width="2.8" stroke-linecap="round"/>',
      relieved: '<path d="M50,77 Q60,86 70,77" fill="none" stroke="#6b3b2e" stroke-width="2.6" stroke-linecap="round"/>',
      alert: '<ellipse cx="60" cy="80" rx="6" ry="5" fill="#7c2d12"/>',
      strict: '<line x1="51" y1="79" x2="69" y2="79" stroke="#5b3428" stroke-width="2.8" stroke-linecap="round"/>',
      pain: '<path d="M49,81 Q54,75 60,81 Q66,75 71,81" fill="#7c2d12" stroke="#5b2618" stroke-width="1.8"/>',
      calm: '<path d="M52,79 Q60,83 68,79" fill="none" stroke="#6b3b2e" stroke-width="2.4" stroke-linecap="round"/>',
      worried: '<path d="M51,82 Q60,75 69,82" fill="none" stroke="#6b3b2e" stroke-width="2.6" stroke-linecap="round"/>',
      angry: '<path d="M50,83 Q60,74 70,83" fill="#7c2d12" stroke="#5b2618" stroke-width="1.8"/>',
      shock: '<ellipse cx="60" cy="80" rx="8" ry="7" fill="#5b1e1e"/>'
    }[mood] || '<line x1="52" y1="79" x2="68" y2="79" stroke="#6b3b2e" stroke-width="2.5"/>';

    const skin = who === "patient" && mood === "shock" ? "#dce1e5" : "#f2c6a0";
    const bgMap = {
      nurse: "#102d42",
      patient: mood === "shock" ? "#3b171b" : "#182d3f",
      family: "#2f1e36",
      senior: "#1a2f2e"
    };
    const shirtMap = {
      nurse: "#0284c7",
      patient: "#93c5fd",
      family: "#d97757",
      senior: "#e2e8f0"
    };

    const extras = {
      nurse: `
        <path d="M31,52 Q30,22 60,20 Q90,22 89,52 L85,38 Q60,29 35,38 Z" fill="#1e293b"/>
        <circle cx="92" cy="48" r="11" fill="#1e293b"/>
        <path d="M44,24 L76,24 L73,14 L47,14 Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
        <path d="M57,18 H63 M60,15 V21" stroke="#ef4444" stroke-width="2"/>
        <rect x="46" y="106" width="28" height="26" rx="4" fill="#0369a1" opacity="0.5"/>
        <rect x="53" y="114" width="14" height="9" rx="2" fill="#f8fafc"/>
      `,
      patient: `
        <path d="M33,48 Q34,24 60,24 Q86,24 87,48 Q75,35 60,36 Q45,35 33,48 Z" fill="#475569"/>
        ${(mood === "pain" || mood === "shock") ? '<path d="M81,52 Q85,59 81,63 Q77,59 81,52 Z" fill="#7dd3fc"/><path d="M39,57 Q42,63 39,66 Q36,63 39,57 Z" fill="#7dd3fc"/>' : ""}
        <line x1="48" y1="104" x2="48" y2="132" stroke="#3b82f6" stroke-width="2" opacity="0.45"/>
        <line x1="72" y1="104" x2="72" y2="132" stroke="#3b82f6" stroke-width="2" opacity="0.45"/>
      `,
      family: `
        <path d="M26,74 Q24,24 60,22 Q96,24 94,74 L86,62 Q84,38 60,35 Q36,38 34,62 Z" fill="#292524"/>
        ${mood === "worried" || mood === "angry" ? '<path d="M47,63 Q45,69 47,72" stroke="#7dd3fc" stroke-width="2" fill="none" stroke-linecap="round"/>' : ""}
        <path d="M47,102 Q60,113 73,102" fill="none" stroke="#fde68a" stroke-width="2"/>
      `,
      senior: `
        <path d="M32,48 Q31,21 60,20 Q89,21 88,48 Q76,34 60,34 Q44,34 32,48 Z" fill="#334155"/>
        <path d="M35,34 Q60,24 85,34" stroke="#94a3b8" stroke-width="2.2" fill="none"/>
        <rect x="40" y="51" width="16" height="10" rx="2" fill="none" stroke="#0f172a" stroke-width="2.1"/>
        <rect x="64" y="51" width="16" height="10" rx="2" fill="none" stroke="#0f172a" stroke-width="2.1"/>
        <line x1="56" y1="56" x2="64" y2="56" stroke="#0f172a" stroke-width="2"/>
        <polygon points="48,100 60,126 72,100" fill="#0d9488"/>
        <path d="M42,99 Q36,120 44,132 M78,99 Q84,120 76,132" fill="none" stroke="#334155" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="44" cy="129" r="4" fill="#94a3b8" stroke="#1e293b" stroke-width="1.2"/>
      `
    }[who] || "";

    const eyeClose = mood === "pain" || mood === "happy" || mood === "relieved";
    const eyes = eyeClose
      ? `<path d="M43,56 Q48,52 53,56 M67,56 Q72,52 77,56" fill="none" stroke="#1e293b" stroke-width="2.8" stroke-linecap="round"/>`
      : `<circle cx="48" cy="56" r="${mood === "shock" ? 4.2 : 3.2}" fill="#0f172a"/><circle cx="72" cy="56" r="${mood === "shock" ? 4.2 : 3.2}" fill="#0f172a"/><circle cx="49" cy="54.8" r="1.1" fill="#fff"/><circle cx="73" cy="54.8" r="1.1" fill="#fff"/>`;

    return `
      <svg viewBox="0 0 120 132" role="img" aria-label="${esc(who)}">
        <rect x="4" y="4" width="112" height="124" rx="16" fill="${bgMap[who] || "#162436"}" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
        <path d="M18,128 Q22,96 60,94 Q98,96 102,128 Z" fill="${shirtMap[who] || "#334155"}"/>
        <rect x="52" y="84" width="16" height="15" rx="6" fill="${skin}"/>
        <circle cx="32" cy="58" r="6" fill="${skin}"/>
        <circle cx="88" cy="58" r="6" fill="${skin}"/>
        <rect x="33" y="28" width="54" height="62" rx="26" fill="${skin}"/>
        ${eyes}
        ${brow ? `<path d="${brow}" fill="none" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round"/>` : ""}
        <path d="M60,57 L58,68 L62,69" fill="none" stroke="#b68562" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        ${mouth}
        ${extras}
      </svg>
    `;
  }

  /* ================== MEDICAL REPORT & OR SVG VISUALS ================== */
  function reportSVG(visualType) {
    if (visualType === "ecg_sinus" || visualType === "ecg_afib") {
      const gridLines = [];
      for (let x = 0; x <= 560; x += 20) gridLines.push(`<line x1="${x}" y1="0" x2="${x}" y2="140" stroke="rgba(239,68,68,0.18)" stroke-width="1"/>`);
      for (let y = 0; y <= 140; y += 20) gridLines.push(`<line x1="0" y1="${y}" x2="560" y2="${y}" stroke="rgba(239,68,68,0.18)" stroke-width="1"/>`);
      const pts = visualType === "ecg_sinus"
        ? "0,80 18,80 24,72 30,80 42,80 47,89 52,28 58,98 63,80 76,80 86,66 96,80 112,80 130,80 136,72 142,80 154,80 159,89 164,28 170,98 175,80 188,80 198,66 208,80 224,80 242,80 248,72 254,80 266,80 271,89 276,28 282,98 287,80 300,80 310,66 320,80 336,80 354,80 360,72 366,80 378,80 383,89 388,28 394,98 399,80 412,80 422,66 432,80 448,80 466,80 472,72 478,80 490,80 495,89 500,28 506,98 511,80 524,80 534,66 544,80 560,80"
        : "0,80 12,78 20,83 28,77 36,82 40,90 45,26 51,100 56,80 68,78 79,83 90,77 99,82 110,79 122,84 134,76 144,82 150,90 155,28 161,99 167,80 176,77 186,83 196,79 201,90 206,25 212,102 218,80 230,83 242,76 254,84 268,78 282,82 296,77 308,83 313,89 318,26 324,99 330,80 342,77 354,84 366,78 378,82 384,90 389,27 395,101 401,80 416,78 430,84 444,77 458,83 472,78 486,82 492,90 497,26 503,98 509,80 525,83 542,77 560,81";
      return `<svg viewBox="0 0 560 140"><rect width="560" height="140" fill="#fff1f2"/>${gridLines.join("")}<polyline fill="none" stroke="#111827" stroke-width="2.4" points="${pts}"/><text x="12" y="20" font-size="11" font-weight="700" fill="#991b1b">${visualType === "ecg_afib" ? "DII — 25 mm/s · Mất sóng P, R-R không đều" : "DII — 25 mm/s · Nhịp đều có sóng P"}</text></svg>`;
    }

    if (visualType.startsWith("xray_")) {
      const feature = visualType === "xray_free_air"
        ? `<path d="M84,175 Q128,136 170,174 Q128,150 84,175 Z" fill="#020617" stroke="#f8fafc" stroke-width="1.2"/>
           <line x1="60" y1="118" x2="108" y2="152" stroke="#facc15" stroke-width="2.2" marker-end="url(#arr)"/>
           <text x="16" y="112" font-size="11" fill="#fde047" font-weight="700">Liềm hơi!</text>`
        : visualType === "xray_air_fluid"
        ? `<rect x="92" y="148" width="66" height="32" rx="12" fill="#0f172a" stroke="#94a3b8"/><line x1="94" y1="164" x2="156" y2="164" stroke="#facc15" stroke-width="2"/>
           <rect x="172" y="176" width="76" height="34" rx="12" fill="#0f172a" stroke="#94a3b8"/><line x1="174" y1="194" x2="246" y2="194" stroke="#facc15" stroke-width="2"/>
           <rect x="114" y="204" width="68" height="28" rx="10" fill="#0f172a" stroke="#94a3b8"/><line x1="116" y1="219" x2="180" y2="219" stroke="#facc15" stroke-width="2"/>
           <text x="98" y="136" font-size="11" fill="#fde047" font-weight="700">Mức nước – hơi xếp bậc thang</text>`
        : visualType === "xray_sentinel"
        ? `<ellipse cx="212" cy="214" rx="28" ry="12" fill="#0f172a" stroke="#94a3b8" stroke-dasharray="4,3"/>
           <ellipse cx="236" cy="232" rx="22" ry="10" fill="#0f172a" stroke="#94a3b8" stroke-dasharray="4,3"/>
           <text x="148" y="255" font-size="10" fill="#cbd5e1">Quai ruột canh gác</text>`
        : `<ellipse cx="200" cy="222" rx="26" ry="9" fill="#0f172a" stroke="#64748b" stroke-dasharray="3,3"/>`;
      return `<svg viewBox="0 0 360 265">
        <defs><marker id="arr" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#facc15"/></marker></defs>
        <rect width="360" height="265" fill="#0b1118"/>
        <ellipse cx="180" cy="135" rx="125" ry="115" fill="#1e293b"/>
        <rect x="172" y="20" width="16" height="225" fill="#64748b" opacity="0.55" rx="4"/>
        <path d="M80,175 Q78,52 162,48 L166,174 Q124,142 80,175 Z" fill="#0f172a" opacity="0.92"/>
        <path d="M280,185 Q282,52 198,48 L194,184 Q236,154 280,185 Z" fill="#0f172a" opacity="0.92"/>
        <path d="M168,120 Q208,118 214,174 Q180,184 166,172 Z" fill="#94a3b8" opacity="0.78"/>
        <path d="M74,186 Q128,154 176,184 L176,258 L74,258 Z" fill="#475569" opacity="0.88"/>
        <path d="M184,192 Q232,166 286,196 L286,258 L184,258 Z" fill="#334155" opacity="0.88"/>
        <text x="12" y="20" font-size="11" fill="#94a3b8" font-weight="700">R</text><text x="340" y="20" font-size="11" fill="#94a3b8" font-weight="700">L</text>
        ${feature}
      </svg>`;
    }

    if (visualType.startsWith("pocus_")) {
      const inner = {
        pocus_free_fluid: `<path d="M115,105 Q180,86 245,108 Q180,124 115,105 Z" fill="#000" stroke="#7dd3fc"/><text x="116" y="142" font-size="11" fill="#fde047" font-weight="700">Dải dịch tự do + xảo ảnh khí</text>`,
        pocus_gallstones: `<ellipse cx="180" cy="126" rx="48" ry="26" fill="#020617" stroke="#64748b"/><circle cx="165" cy="134" r="8" fill="#f8fafc"/><rect x="157" y="142" width="16" height="54" fill="#000" opacity="0.82"/><circle cx="192" cy="136" r="6" fill="#e2e8f0"/><rect x="186" y="142" width="12" height="54" fill="#000" opacity="0.82"/><text x="122" y="88" font-size="11" fill="#fde047" font-weight="700">Sỏi túi mật + bóng lưng</text>`,
        pocus_bowel: `<ellipse cx="145" cy="128" rx="34" ry="24" fill="#020617" stroke="#94a3b8"/><ellipse cx="215" cy="132" rx="36" ry="25" fill="#020617" stroke="#94a3b8"/><text x="114" y="88" font-size="11" fill="#fde047" font-weight="700">Quai ruột giãn ứ dịch</text>`,
        pocus_appendicitis: `<circle cx="180" cy="126" r="34" fill="#334155" stroke="#94a3b8" stroke-width="4"/><circle cx="180" cy="126" r="20" fill="#020617"/><circle cx="180" cy="126" r="8" fill="#f8fafc"/><rect x="172" y="134" width="16" height="62" fill="#000" opacity="0.85"/><text x="96" y="76" font-size="11" fill="#fde047" font-weight="700">Hình bia > 6mm + sỏi phân</text>`,
        pocus_cholecystitis: `<ellipse cx="180" cy="126" rx="58" ry="32" fill="#020617" stroke="#f8fafc" stroke-width="6"/><ellipse cx="180" cy="126" rx="58" ry="32" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="5,3"/><circle cx="136" cy="126" r="9" fill="#f8fafc"/><rect x="128" y="135" width="16" height="58" fill="#000" opacity="0.82"/><text x="90" y="78" font-size="11" fill="#fde047" font-weight="700">Thành dày > 4mm + sỏi kẹt cổ</text>`,
        pocus_cbd_dilated: `<path d="M95,112 Q180,96 265,112" fill="none" stroke="#020617" stroke-width="24"/><path d="M95,112 Q180,96 265,112" fill="none" stroke="#7dd3fc" stroke-width="1" stroke-dasharray="3,3"/><circle cx="222" cy="108" r="9" fill="#f8fafc"/><rect x="214" y="117" width="16" height="72" fill="#000" opacity="0.84"/><text x="96" y="78" font-size="11" fill="#fde047" font-weight="700">Giãn OMC 14mm + sỏi đoạn cuối</text>`,
        pocus_aaa: `<circle cx="180" cy="126" r="46" fill="#020617" stroke="#f87171" stroke-width="4"/><path d="M138,126 A42,42 0 0,0 222,126 L202,126 A22,22 0 0,1 158,126 Z" fill="#475569"/><path d="M224,110 Q254,132 232,168" fill="none" stroke="#ef4444" stroke-width="6" opacity="0.7"/><text x="96" y="66" font-size="11" fill="#fca5a5" font-weight="700">Phình ĐMC bụng 7,4 cm vỡ!</text>`
      }[visualType] || "";
      return `<svg viewBox="0 0 360 220"><rect width="360" height="220" fill="#05080c"/><path d="M180,18 L328,196 Q180,220 32,196 Z" fill="#1f2937" stroke="#475569"/>${inner}</svg>`;
    }

    if (visualType.startsWith("ct_")) {
      const detail = {
        ct_perforation: `<ellipse cx="168" cy="58" rx="28" ry="12" fill="#000" stroke="#facc15" stroke-width="1.5"/><circle cx="122" cy="70" r="8" fill="#000" stroke="#facc15" stroke-width="1.2"/><text x="108" y="40" font-size="11" fill="#fde047" font-weight="700">Khí tự do trước gan & D1</text>`,
        ct_pancreatitis: `<path d="M126,120 Q180,96 236,122 Q220,148 180,142 Q140,152 126,120 Z" fill="#94a3b8" stroke="#facc15" stroke-width="1.5"/><ellipse cx="204" cy="128" rx="14" ry="9" fill="#334155"/><text x="114" y="84" font-size="11" fill="#fde047" font-weight="700">Tụy phù nề + thâm nhiễm mỡ</text>`,
        ct_thrombus: `<circle cx="176" cy="166" r="12" fill="#f8fafc"/><circle cx="176" cy="138" r="9" fill="#334155" stroke="#ef4444" stroke-width="2"/><circle cx="176" cy="138" r="5" fill="#0f172a"/><text x="114" y="114" font-size="11" fill="#f87171" font-weight="700">Khuyết thuốc tắc SMA!</text>`,
        ct_appendicitis: `<ellipse cx="118" cy="148" rx="24" ry="16" fill="#0f172a" stroke="#facc15" stroke-width="2.5"/><circle cx="122" cy="148" r="7" fill="#f8fafc"/><circle cx="118" cy="148" r="32" fill="none" stroke="#94a3b8" stroke-dasharray="3,3"/><text x="72" y="106" font-size="11" fill="#fde047" font-weight="700">Ruột thừa giãn 10mm + sỏi phân</text>`,
        ct_obstruction: `<ellipse cx="132" cy="118" rx="34" ry="20" fill="#0f172a" stroke="#cbd5e1" stroke-width="2"/><ellipse cx="212" cy="118" rx="32" ry="20" fill="#0f172a" stroke="#cbd5e1" stroke-width="2"/><line x1="168" y1="126" x2="180" y2="152" stroke="#facc15" stroke-width="2.5"/><ellipse cx="192" cy="162" rx="12" ry="7" fill="#334155" stroke="#64748b"/><text x="90" y="84" font-size="11" fill="#fde047" font-weight="700">Điểm chuyển tiếp · Thành đều</text>`,
        ct_cholecystitis: `<ellipse cx="116" cy="126" rx="30" ry="20" fill="#0f172a" stroke="#f8fafc" stroke-width="4"/><ellipse cx="116" cy="126" rx="38" ry="26" fill="none" stroke="#facc15" stroke-dasharray="4,3"/><circle cx="134" cy="126" r="6" fill="#e2e8f0"/><text x="64" y="84" font-size="11" fill="#fde047" font-weight="700">Túi mật căng, dày thành, thâm nhiễm</text>`,
        ct_cholangitis: `<circle cx="152" cy="116" r="14" fill="#0f172a" stroke="#7dd3fc" stroke-width="2"/><circle cx="152" cy="116" r="6" fill="#f8fafc"/><path d="M98,92 L126,108 M112,86 L138,104" stroke="#0f172a" stroke-width="5"/><text x="86" y="72" font-size="11" fill="#fde047" font-weight="700">Giãn đường mật + sỏi OMC</text>`,
        ct_aaa: `<circle cx="180" cy="148" r="36" fill="#cbd5e1" stroke="#ef4444" stroke-width="3"/><circle cx="176" cy="148" r="18" fill="#f8fafc"/><path d="M214,132 Q272,140 258,188 Q216,192 204,174 Z" fill="#7f1d1d" opacity="0.82"/><text x="82" y="96" font-size="11" fill="#fca5a5" font-weight="700">Phình ĐMC 7,4cm + máu tụ SPM</text>`
      }[visualType] || "";
      return `<svg viewBox="0 0 360 230"><rect width="360" height="230" fill="#090c10"/><ellipse cx="180" cy="122" rx="126" ry="86" fill="#1e293b" stroke="#64748b" stroke-width="3"/><ellipse cx="180" cy="186" rx="16" ry="18" fill="#cbd5e1"/><path d="M74,120 Q78,68 148,74 L142,146 Q92,162 74,120 Z" fill="#64748b"/><ellipse cx="250" cy="128" rx="34" ry="26" fill="#475569"/>${detail}</svg>`;
    }

    if (visualType.startsWith("or_") || visualType.startsWith("icu_")) {
      const mid = {
        or_perforation: `<ellipse cx="140" cy="96" rx="54" ry="30" fill="#d97757" stroke="#7c2d12" stroke-width="2"/><circle cx="136" cy="95" r="9" fill="#1c1917" stroke="#facc15" stroke-width="2"/><text x="72" y="142" font-size="11" fill="#fde047" font-weight="700">Lỗ thủng D1 (~1,5 cm)</text>`,
        or_pancreatitis: `<path d="M78,94 Q140,66 202,94 Q188,122 140,118 Q92,122 78,94 Z" fill="#b45309" stroke="#fca5a5" stroke-width="2"/><circle cx="112" cy="98" r="5" fill="#fef08a"/><circle cx="164" cy="92" r="6" fill="#fef08a"/><text x="58" y="142" font-size="11" fill="#fca5a5" font-weight="700">Tụy phù nề · KHÔNG THỦNG!</text>`,
        or_ischemia: `<path d="M72,96 Q104,68 136,96 Q168,124 200,96" fill="none" stroke="#6b21a8" stroke-width="22" stroke-linecap="round"/><path d="M84,116 Q116,92 148,116 Q180,140 206,112" fill="none" stroke="#581c87" stroke-width="18" stroke-linecap="round"/><text x="64" y="148" font-size="11" fill="#d8b4fe" font-weight="700">Ruột non tím thiếu máu!</text>`,
        or_appendicitis: `<ellipse cx="104" cy="92" rx="34" ry="24" fill="#d97757" stroke="#7c2d12"/><path d="M132,96 Q172,72 192,108" fill="none" stroke="#dc2626" stroke-width="15" stroke-linecap="round"/><circle cx="152" cy="88" r="5" fill="#fef08a"/><text x="56" y="142" font-size="11" fill="#fde047" font-weight="700">Ruột thừa viêm mủ, giả mạc</text>`,
        or_obstruction: `<path d="M68,94 Q102,68 138,94 Q174,120 208,92" fill="none" stroke="#f97316" stroke-width="20" stroke-linecap="round"/><line x1="138" y1="62" x2="138" y2="122" stroke="#f8fafc" stroke-width="3"/><text x="52" y="144" font-size="11" fill="#fdba74" font-weight="700">Dây dính mảnh · Ruột vẫn hồng!</text>`,
        or_cholecystitis: `<ellipse cx="140" cy="90" rx="44" ry="24" fill="#b91c1c" stroke="#fca5a5" stroke-width="2.5"/><path d="M98,94 L72,118 M100,82 L74,66" stroke="#fde047" stroke-width="4" stroke-linecap="round"/><text x="60" y="144" font-size="11" fill="#fde047" font-weight="700">Túi mật căng viêm · Tam giác Calot</text>`,
        or_aaa: `<rect x="122" y="42" width="36" height="90" rx="18" fill="#991b1b" stroke="#fca5a5" stroke-width="2"/><ellipse cx="140" cy="88" rx="34" ry="28" fill="#dc2626" opacity="0.88" stroke="#facc15" stroke-width="2"/><line x1="100" y1="54" x2="180" y2="54" stroke="#e2e8f0" stroke-width="4"/><text x="66" y="146" font-size="11" fill="#fca5a5" font-weight="700">Kẹp đầu trên ĐMC · Máu tụ SPM</text>`,
        icu_ercp: `<path d="M74,98 Q140,60 206,98" fill="none" stroke="#38bdf8" stroke-width="10"/><rect x="118" y="82" width="46" height="12" rx="4" fill="#facc15"/><text x="58" y="144" font-size="11" fill="#7dd3fc" font-weight="700">ERCP · Đặt stent giải áp mật</text>`,
        icu_stable: `<rect x="40" y="54" width="200" height="72" rx="10" fill="#064e3b" stroke="#34d399"/><polyline fill="none" stroke="#34d399" stroke-width="2.5" points="48,90 76,90 84,68 92,110 100,90 128,90 136,68 144,110 152,90 180,90 188,68 196,110 204,90 232,90"/><text x="72" y="146" font-size="11" fill="#6ee7b7" font-weight="700">ICU — Sinh hiệu ổn định dần</text>`,
        icu_deteriorate: `<rect x="40" y="54" width="200" height="72" rx="10" fill="#450a0a" stroke="#f87171"/><polyline fill="none" stroke="#f87171" stroke-width="2.5" points="48,90 66,64 78,114 90,90 106,62 118,116 130,90 148,60 160,118 172,90 190,62 202,116 232,90"/><text x="66" y="146" font-size="11" fill="#fca5a5" font-weight="700">BÁO ĐỘNG — Sốc tiến triển!</text>`
      }[visualType] || "";
      return `<svg viewBox="0 0 280 165"><defs><radialGradient id="lamp" cx="50%" cy="0%" r="85%"><stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.35"/><stop offset="100%" stop-color="#042f2e" stop-opacity="0"/></radialGradient></defs><rect width="280" height="165" fill="#062022"/><rect width="280" height="165" fill="url(#lamp)"/><rect x="34" y="34" width="212" height="96" rx="18" fill="#0f766e" opacity="0.45" stroke="#2dd4bf" stroke-dasharray="4,3"/>${mid}</svg>`;
    }
    return "";
  }
  
  /* ================== BODY MAP SVG (STAGE 2) ================== */
  function bodyMapSVG() {
    const zones = data.bodyZones.map((z) => {
      const done = Boolean(state.cluesRevealed[z.id]);
      const stroke = done ? "#38bdf8" : "#facc15";
      const fill = done ? "rgba(56,189,248,0.28)" : "rgba(250,204,21,0.16)";
      return `
        <g class="zone-hotspot" data-zone="${esc(z.id)}">
          <circle class="ring" cx="${z.x}" cy="${z.y}" r="${z.r}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-dasharray="${done ? "none" : "4,3"}"/>
          <text x="${z.x}" y="${z.y + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">${done ? "✓" : "?"}</text>
        </g>
      `;
    }).join("");

    return `
      <svg class="bodymap-svg" viewBox="0 0 220 265" aria-label="Sơ đồ khám cơ thể">
        <!-- Simple anatomical silhouette -->
        <circle cx="110" cy="42" r="24" fill="#1e3a52" stroke="#476c8c" stroke-width="2"/>
        <rect x="98" y="64" width="24" height="14" rx="5" fill="#1e3a52"/>
        <path d="M58,84 Q110,72 162,84 L172,188 L154,192 L148,118 L146,246 L114,246 L114,212 L106,212 L106,246 L74,246 L72,118 L66,192 L48,188 Z" fill="#183047" stroke="#476c8c" stroke-width="2"/>
        <!-- Ribcage hint -->
        <path d="M78,108 Q110,130 142,108" fill="none" stroke="#648cae" stroke-width="1.5" opacity="0.6"/>
        <path d="M84,132 L136,132 M110,124 L110,204" stroke="#648cae" stroke-width="1" stroke-dasharray="3,3" opacity="0.45"/>
        <text x="110" y="259" text-anchor="middle" font-size="9.5" fill="#8ea5bf">Chạm vùng để khám (1 AP)</text>
        ${zones}
      </svg>
    `;
  }

  /* ================== INIT & START SCREEN ================== */
  async function init() {
    try {
      const [cardsRes, casesRes] = await Promise.all([
        fetch("./data/cards.json", { cache: "no-cache" }),
        fetch("./data/cases.json", { cache: "no-cache" })
      ]);
      if (!cardsRes.ok || !casesRes.ok) throw new Error("Không tải được file JSON trong thư mục data/.");
      const cardsJson = await cardsRes.json();
      const casesJson = await casesRes.json();

      data.cards = cardsJson.cards || [];
      data.clueSlots = cardsJson.clueSlots || [];
      data.bodyZones = cardsJson.bodyZones || [];
      data.cases = casesJson.cases || [];
      data.diagnosisChoices = casesJson.diagnosisChoices || [];

      renderCastPreview();
      renderCaseSelector();
      bindEvents();
      showScreen("screen-start");
    } catch (err) {
      const box = $("load-error");
      box.textContent = `Lỗi nạp dữ liệu: ${err.message} Hãy kiểm tra lại data/cards.json và data/cases.json trên GitHub.`;
      box.classList.remove("hidden");
    }
  }

  function renderCastPreview() {
    const cast = [
      { id: "nurse", name: "ĐD. Lan", role: "Điều dưỡng trực", mood: "alert" },
      { id: "patient", name: "Bệnh nhân", role: "3 ca song sinh", mood: "pain" },
      { id: "family", name: "Cô Hạnh", role: "Người nhà", mood: "worried" },
      { id: "senior", name: "BS. Hùng", role: "Gây mê / Ngoại", mood: "strict" }
    ];
    $("cast-preview").innerHTML = cast.map((c) => `
      <div class="cast-chip">
        ${characterSVG(c.id, c.mood)}
        <div class="c-name">${esc(c.name)}</div>
        <div class="c-role">${esc(c.role)}</div>
      </div>
    `).join("");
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
      $("btn-sound").textContent = soundEnabled ? "🔊 Âm thanh" : "🔇 Tắt tiếng";
      if (soundEnabled) playBeep(880, 0.06);
    });
    $("btn-home").addEventListener("click", () => showScreen("screen-start"));
    $("btn-random-case").addEventListener("click", () => {
      startCase(data.cases[Math.floor(Math.random() * data.cases.length)].id);
    });

    $("btn-end-turn").addEventListener("click", endTurn);
    $("btn-go-or").addEventListener("click", () => enterStage4("emergency_surgery"));
    $("btn-go-icu").addEventListener("click", () => enterStage4("conservative_icu"));

    $("dtab-clues").addEventListener("click", () => toggleDrawer("clues"));
    $("dtab-reports").addEventListener("click", () => toggleDrawer("reports"));
    $("dtab-log").addEventListener("click", () => toggleDrawer("log"));

    $("btn-report-close").addEventListener("click", () => $("modal-report").classList.add("hidden"));
    $("btn-play-again").addEventListener("click", () => {
      const others = data.cases.filter((c) => c.id !== state?.caseData?.id);
      const next = others.length ? others[Math.floor(Math.random() * others.length)] : data.cases[0];
      startCase(next.id);
    });
    $("btn-back-menu").addEventListener("click", () => showScreen("screen-start"));
  }

  function showScreen(screenId) {
    ["screen-start", "screen-game", "screen-debrief"].forEach((id) => {
      $(id).classList.toggle("hidden", id !== screenId);
    });
    if (screenId !== "screen-game") document.body.removeAttribute("data-stage");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ================== GAME STATE ================== */
  function startCase(caseId) {
    const c = data.cases.find((x) => x.id === caseId) || data.cases[0];
    const st = c.initialState;
    state = {
      caseData: c,
      stage: "stage1", // stage1 | stage2 | stage3 | stage4 | stage5
      stage3Tab: "stage3_cls",
      drawerTab: null,
      turn: 1,
      minutes: 0,
      ap: MAX_AP,
      hp: st.hp,
      systolicBP: st.systolicBP,
      diastolicBP: st.diastolicBP,
      heartRate: st.heartRate,
      spo2: st.spo2,
      temp: st.temp,
      reputation: 100,
      scoreAdjust: 0,
      abcde: { oxy: false, iv: false, blood: false, analgesia: false, ng: false },
      cluesRevealed: {},
      newReports: new Set(),
      pending: [],
      delayedEffects: [],
      exhaustedIds: new Set(),
      usedOnceIds: new Set(),
      chosenDisposition: null,
      selectedDiagnosisId: null,
      consentDone: false,
      consentNote: "",
      stage5Choice: null,
      speaker: c.stageIntros.stage1.speaker,
      mood: c.stageIntros.stage1.mood,
      speech: c.stageIntros.stage1.text,
      logs: []
    };
    addLog(`02:00 — Nhận ${c.codeLabel}: ${st.presentingComplaint}`, "info");
    playBeep(720, 0.08);
    showScreen("screen-game");
    renderGame();
  }

  function addLog(text, type = "info") {
    state.logs.unshift({ time: formatClock(state.minutes), turn: state.turn, text, type });
  }

  function setDialogue(speaker, mood, text) {
    state.speaker = speaker;
    state.mood = mood;
    state.speech = text;
  }

  function applyStatDelta(hpDelta = 0, bpDelta = 0, hrDelta = 0, spo2Delta = 0) {
    state.hp = clamp(state.hp + hpDelta, 0, 100);
    state.systolicBP = clamp(state.systolicBP + bpDelta, 45, 136);
    state.diastolicBP = clamp(Math.round(state.diastolicBP + bpDelta * 0.55), 25, 90);
    state.heartRate = clamp(state.heartRate + hrDelta, 58, 165);
    state.spo2 = clamp(state.spo2 + spo2Delta, 78, 100);
  }

  function revealClue(slotId, label, openIfReport = false) {
    const text = state.caseData.clueReveals[slotId];
    if (!text) return;
    if (!state.cluesRevealed[slotId]) {
      state.cluesRevealed[slotId] = text;
      addLog(`Mở manh mối [${label}]: ${text}`, "good");
      if (state.caseData.reportData?.[slotId]) {
        state.newReports.add(slotId);
      }
      playBeep(940, 0.08);
    }
    if (openIfReport && state.caseData.reportData?.[slotId]) {
      openReportModal(slotId);
    }
  }

  function goToStage(nextStage) {
    if (state.stage === nextStage) return;
    state.stage = nextStage;
    const intro = state.caseData.stageIntros[nextStage];
    if (intro) setDialogue(intro.speaker, intro.mood, intro.text);
    playBeep(620, 0.06);
    renderGame();
  }

  function examineBodyZone(zoneId) {
    if (state.cluesRevealed[zoneId]) {
      const text = state.caseData.clueReveals[zoneId];
      if (state.caseData.reportData?.[zoneId]) {
        openReportModal(zoneId);
      } else {
        setDialogue("patient", "pain", text);
        renderGame();
      }
      return;
    }
    const zone = data.bodyZones.find((z) => z.id === zoneId);
    if (!zone) return;
    if (state.ap < zone.apCost) {
      showToast("Hết AP! Bấm 'Qua lượt (+10p)' để tiếp tục khám.");
      return;
    }
    state.ap -= zone.apCost;
    state.minutes += zone.minutes;
    revealClue(zoneId, zone.label, zoneId === "heart_pulse");
    const msg = state.caseData.clueReveals[zoneId];
    if (zoneId === "heart_pulse") {
      setDialogue("nurse", state.caseData.ecgPattern === "afib" ? "alert" : "normal", `Nghe tim/mạch: ${msg}`);
    } else if (zoneId === "head_history") {
      setDialogue("patient", "pain", msg);
    } else {
      setDialogue("nurse", "normal", `Kết quả [${zone.label}]: ${msg}`);
    }
    renderGame();
  }

  function playCard(cardId) {
    const card = data.cards.find((c) => c.id === cardId);
    if (!card) return;
    if (card.exhaustOnPlay && state.exhaustedIds.has(card.id)) return;
    if (card.apCost > state.ap) {
      showToast(`Không đủ AP! Cần ${card.apCost} AP (bấm Qua lượt +10p).`);
      return;
    }
    if (card.reputationCost && state.reputation < card.reputationCost) {
      showToast(`Không đủ Uy tín (cần ${card.reputationCost}).`);
      return;
    }
    if (card.specialAction === "speed_pending" && state.pending.length === 0) {
      showToast("Chưa có xét nghiệm nào đang chờ trả kết quả!");
      return;
    }

    state.ap -= card.apCost;
    state.minutes += card.minutes || 3;
    playBeep(560, 0.06, "triangle");

    // Track ABCDE flags
    if (card.id === "oxy_monitor") state.abcde.oxy = true;
    if (card.id === "iv_fluid_rl") state.abcde.iv = true;
    if (card.id === "draw_base_labs") state.abcde.blood = true;
    if (card.id === "analgesia_iv") state.abcde.analgesia = true;
    if (card.id === "ng_tube") state.abcde.ng = true;

    // Transport/BP check for CTA
    if (card.minSystolicBP && (state.systolicBP < card.minSystolicBP || (card.requireMonitor && !state.abcde.oxy))) {
      const reason = !state.abcde.oxy && state.systolicBP >= card.minSystolicBP
        ? "QUÊN GẮN MONITOR KHI ĐẨY ĐI CT! Bệnh nhân rối loạn nhịp/tụt áp trên hành lang! (-18 SH, -8 HA)"
        : card.failEvent;
      applyStatDelta(!state.abcde.oxy && state.systolicBP >= card.minSystolicBP ? -18 : -24, -10, 12);
      state.scoreAdjust -= 12;
      addLog(reason, "danger");
      setDialogue("nurse", "alert", reason);
      showToast("Biến cố vận chuyển CT!");
      playBeep(240, 0.25, "sawtooth");
      if (checkDefeat()) return;
      renderGame();
      return;
    }

    // Specials
    if (card.specialAction === "gain_ap") {
      state.ap += card.apGain || 2;
      state.usedOnceIds.add(card.id);
      addLog(`Uống ${card.name} (+${card.apGain} AP lượt này).`, "good");
      setDialogue("nurse", "happy", "Cà phê phin đậm quá ha bác! Tỉnh hẳn ra luôn (+2 AP).");
      showToast(`+${card.apGain} AP!`);
    } else if (card.specialAction === "speed_pending") {
      state.reputation = Math.max(0, state.reputation - card.reputationCost);
      const finished = [];
      state.pending.forEach((p) => {
        p.remaining -= 1;
        if (p.remaining <= 0) finished.push(p);
      });
      state.pending = state.pending.filter((p) => p.remaining > 0);
      finished.forEach((p) => revealClue(p.slotId, p.name, false));
      addLog(`Gọi đàn anh giục phòng CLS (-${card.reputationCost} Uy tín, giảm 1 lượt chờ).`, "info");
      setDialogue("senior", "strict", "Rồi tôi hối phòng xét nghiệm rồi đó, lần sau canh nhịp tốt hơn nha!");
      showToast(finished.length ? `Có ${finished.length} kết quả mới về!` : "Đã rút ngắn 1 lượt chờ CLS!");
    }

    // Diagnostic / Clue slot
    if (card.clueSlot && card.id !== "reassure_family") {
      let extra = "";
      if (card.id === "xray_upright" && state.systolicBP < 85) {
        extra = " (HA < 85 nên chuyển sang tư thế nằm nghiêng trái.)";
      }
      if (card.pendingTurns > 0) {
        if (!state.pending.find((p) => p.slotId === card.clueSlot) && !state.cluesRevealed[card.clueSlot]) {
          state.pending.push({ cardId: card.id, slotId: card.clueSlot, name: card.name, remaining: card.pendingTurns });
          addLog(`Chỉ định [${card.name}] — chờ ${card.pendingTurns} lượt trả kết quả.${extra}`, "info");
          setDialogue("nurse", "normal", `Đã gửi [${card.name}], khoảng ${card.pendingTurns} lượt nữa có phiếu.${extra}`);
          showToast(`Chờ kết quả (${card.pendingTurns} lượt)`);
        }
      } else {
        revealClue(card.clueSlot, card.name, Boolean(state.caseData.reportData?.[card.clueSlot]));
      }
    } else if (card.id === "reassure_family") {
      revealClue("family_secret", "Lời khai người nhà", false);
      setDialogue("family", "worried", state.caseData.clueReveals.family_secret);
      state.scoreAdjust += 6;
      showToast("Đã mở manh mối ẩn từ người nhà!");
    }

    // Case-specific reaction
    const rx = state.caseData.tagReactions?.[card.tag];
    if (rx) {
      if (card.tag === "vasopressor_early" && state.systolicBP >= 96) {
        applyStatDelta(-5, 8, 5);
        state.scoreAdjust -= 8;
        addLog("HA chưa quá thấp mà dùng vận mạch liều cao — tăng hậu gánh không cần thiết.", "warn");
        setDialogue("nurse", "alert", "HA đang > 95 mà đẩy vận mạch sớm coi chừng co mạch quá mức bác ơi!");
      } else {
        applyStatDelta(rx.hpDelta || 0, rx.bpDelta || 0, rx.hrDelta || 0, rx.spo2Delta || 0);
        state.scoreAdjust += rx.scoreBonus || 0;
        addLog(rx.log, rx.type || (rx.scoreBonus < 0 ? "warn" : "good"));
        setDialogue(rx.speaker || "nurse", rx.mood || "normal", rx.log);
        if (rx.delayedHp || rx.delayedBp) {
          state.delayedEffects.push({ hpDelta: rx.delayedHp || 0, bpDelta: rx.delayedBp || 0, log: rx.delayedLog });
        }
        if (rx.type === "danger") {
          showToast("Cảnh báo biến chứng nặng!");
          playBeep(240, 0.28, "sawtooth");
        }
      }
    }

    if (card.exhaustOnPlay) state.exhaustedIds.add(card.id);
    if (card.id === "draw_base_labs") state.exhaustedIds.add("coag_type"); // avoid duplicate order

    if (checkDefeat()) return;
    renderGame();
  }

  function endTurn() {
    if (!state || state.stage === "stage5") return;
    state.minutes += 10;

    const intents = state.caseData.turnIntents;
    const intent = intents[Math.min(state.turn - 1, intents.length - 1)];
    applyStatDelta(intent.hpDelta, intent.bpDelta, intent.hrDelta);
    addLog(`Diễn tiến lượt ${state.turn}: ${intent.label}`, "warn");

    if (state.delayedEffects.length > 0) {
      state.delayedEffects.forEach((e) => {
        applyStatDelta(e.hpDelta, e.bpDelta, 6);
        addLog(e.log, "danger");
        setDialogue("nurse", "alert", e.log);
      });
      state.delayedEffects = [];
      playBeep(260, 0.24, "sawtooth");
    }

    const done = [];
    state.pending.forEach((p) => {
      p.remaining -= 1;
      if (p.remaining <= 0) done.push(p);
    });
    state.pending = state.pending.filter((p) => p.remaining > 0);
    done.forEach((p) => revealClue(p.slotId, p.name, false));
    if (done.length > 0) {
      const names = done.map((d) => d.name).join(", ");
      setDialogue("nurse", "happy", `Có kết quả về rồi bác ơi: ${names}! Bấm mở 'Phiếu CLS' để xem ngay nha.`);
      showToast(`📄 Phiếu mới về: ${names}`);
    } else if (state.systolicBP < 82) {
      setDialogue("nurse", "alert", `Bác ơi huyết áp tụt còn ${state.systolicBP}/${state.diastolicBP} rồi! Bù dịch gấp!`);
    }

    if (checkDefeat()) return;
    if (state.turn >= state.caseData.initialState.maxTurns) {
      finishGame("Quá giờ vàng cấp cứu — bệnh nhân rơi vào sốc không hồi phục!", false);
      return;
    }

    state.turn += 1;
    state.ap = MAX_AP;
    playBeep(640, 0.06);
    renderGame();
  }

  function enterStage4(disp) {
    state.chosenDisposition = disp;
    state.selectedDiagnosisId = null;
    state.consentDone = false;
    state.stage = "stage4";
    const isOR = disp === "emergency_surgery";
    setDialogue(
      "senior",
      "strict",
      isOR
        ? "Đòi chuyển mổ cấp cứu hả? Để tôi soi bảng kiểm huyết động, đông máu và chẩn đoán trước!"
        : "Muốn bàn giao bảo tồn ICU hả? Kiểm tra lại dịch truyền, giảm đau và chốt chẩn đoán đi!"
    );
    playBeep(520, 0.08);
    renderGame();
  }

  function handleConsentChoice(idx) {
    const typeKey = state.chosenDisposition === "emergency_surgery" ? "OR" : "ICU";
    const choice = state.caseData.familyConsent[typeKey].options[idx];
    if (!choice) return;
    state.consentDone = true;
    state.consentNote = choice.label;
    state.scoreAdjust += choice.score;
    state.reputation = clamp(state.reputation + choice.rep, 0, 100);
    state.minutes += choice.min;
    addLog(`Giải thích người nhà: ${choice.reply}`, choice.score >= 0 ? "good" : "warn");
    setDialogue("family", choice.mood || "relieved", choice.reply);
    playBeep(choice.score >= 0 ? 860 : 320, 0.1);
    renderGame();
  }

  function enterStage5(forced = false) {
    if (!state.selectedDiagnosisId) {
      showToast("Hãy chọn chẩn đoán chốt trước khi bước vào Chặng 5!");
      return;
    }
    if (forced) {
      state.scoreAdjust -= 10;
      state.reputation = Math.max(0, state.reputation - 15);
      addLog("Ép chuyển phòng mổ khi chưa đủ bảng kiểm tiền phẫu (-10 điểm, -15 Uy tín)!", "danger");
    }
    state.stage = "stage5";
    const isOR = state.chosenDisposition === "emergency_surgery";
    const sc = isOR ? state.caseData.stage5.orScenario : state.caseData.stage5.icuScenario;
    setDialogue(
      "senior",
      sc.mismatch ? "angry" : "strict",
      sc.mismatch
        ? `CHẾT RỒI! ${sc.findingTitle} — Mau chọn hướng cứu vãn!`
        : `${sc.findingTitle}. Cậu chốt phương án xử trí cuối cùng đi!`
    );
    playBeep(sc.mismatch ? 260 : 780, 0.14);
    renderGame();
  }

  function pickStage5Option(optId) {
    const isOR = state.chosenDisposition === "emergency_surgery";
    const sc = isOR ? state.caseData.stage5.orScenario : state.caseData.stage5.icuScenario;
    const opt = sc.options.find((o) => o.id === optId);
    if (!opt) return;
    state.stage5Choice = opt;
    state.scoreAdjust += opt.scoreDelta;
    addLog(`Chặng 5 [${opt.name}]: ${opt.reaction}`, opt.type === "win" ? "good" : opt.type === "warn" ? "warn" : "danger");
    finishGame(null, true);
  }

  function checkDefeat() {
    if (state.hp <= 0) {
      finishGame("Bệnh nhân trụy mạch / tử vong trước khi hoàn tất quy trình cấp cứu!", false);
      return true;
    }
    return false;
  }

  /* ================== REPORT MODAL & DRAWER ================== */
  function openReportModal(slotId) {
    const rep = state.caseData.reportData?.[slotId];
    if (!rep) return;
    state.newReports.delete(slotId);
    $("report-title").textContent = rep.title;

    const vis = $("report-visual");
    if (rep.visual === "lab_table") {
      vis.innerHTML = `
        <div class="lab-paper">
          <table>
            <thead><tr><th>Xét nghiệm</th><th>Kết quả</th><th>Tham chiếu</th><th>Cờ</th></tr></thead>
            <tbody>
              ${rep.rows.map((r) => `
                <tr>
                  <td>${esc(r.name)}</td>
                  <td class="${r.flag === "H" ? "flag-H" : r.flag === "L" ? "flag-L" : ""}"><strong>${esc(r.val)}</strong></td>
                  <td>${esc(r.ref)}</td>
                  <td class="${r.flag === "H" ? "flag-H" : r.flag === "L" ? "flag-L" : ""}">${r.flag === "H" ? "↑ CAO" : r.flag === "L" ? "↓ THẤP" : "—"}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    } else {
      vis.innerHTML = reportSVG(rep.visual);
    }

    $("report-summary").textContent = rep.summary;
    $("modal-report").classList.remove("hidden");
    renderGame();
  }

  function toggleDrawer(tab) {
    state.drawerTab = state.drawerTab === tab ? null : tab;
    renderDrawer();
  }

  function renderDrawer() {
    ["clues", "reports", "log"].forEach((t) => {
      $(`dtab-${t}`).classList.toggle("active", state.drawerTab === t);
    });
    const body = $("drawer-body");
    if (!state.drawerTab) {
      body.classList.add("hidden");
      return;
    }
    body.classList.remove("hidden");

    if (state.drawerTab === "clues") {
      body.innerHTML = `<div class="clues-compact">` + data.clueSlots.map((slot) => {
        const rev = state.cluesRevealed[slot.id];
        const pend = state.pending.find((p) => p.slotId === slot.id);
        if (rev) return `<div class="clue-mini rev"><div class="lbl">✓ ${esc(slot.label)}</div>${esc(rev)}</div>`;
        if (pend) return `<div class="clue-mini pend"><div class="lbl">⏳ ${esc(slot.label)}</div>Chờ kết quả (còn ${pend.remaining} lượt)</div>`;
        return `<div class="clue-mini"><div class="lbl">? ${esc(slot.label)}</div><em>Chưa thu thập</em></div>`;
      }).join("") + `</div>`;
    } else if (state.drawerTab === "reports") {
      const readyKeys = Object.keys(state.cluesRevealed).filter((k) => state.caseData.reportData?.[k]);
      if (readyKeys.length === 0) {
        body.innerHTML = `<p style="font-size:0.82rem;color:#8ea5bf;">Chưa có phiếu xét nghiệm/hình ảnh nào trả về. Hãy nghe tim (Chặng 2) hoặc chỉ định CLS (Chặng 3).</p>`;
      } else {
        body.innerHTML = `<div class="cls-bay">` + readyKeys.map((k) => {
          const rep = state.caseData.reportData[k];
          const isNew = state.newReports.has(k);
          return `<button class="cls-chip ready" data-open-report="${esc(k)}"><strong>${esc(rep.title)}</strong><span class="st" style="color:${isNew ? "#facc15" : "#38bdf8"}">${isNew ? "● MỚI — Bấm mở phiếu" : "Bấm xem lại"}</span></button>`;
        }).join("") + `</div>`;
        body.querySelectorAll("[data-open-report]").forEach((btn) => {
          btn.addEventListener("click", () => openReportModal(btn.dataset.openReport));
        });
      }
    } else {
      body.innerHTML = `<div class="game-log">` + state.logs.map((l) => `
        <div class="log-item ${esc(l.type)}"><strong>[${esc(l.time)} · L${l.turn}]</strong> ${esc(l.text)}</div>
      `).join("") + `</div>`;
    }
  }

  /* ================== DEBRIEF ================== */
  function finishGame(forcedFailReason, reachedStage5) {
    const c = state.caseData;
    const alive = state.hp > 0 && !forcedFailReason;
    const rightDisp = state.chosenDisposition === c.correctDisposition;
    const rightDiag = state.selectedDiagnosisId === c.trueDiagnosisId;

    let raw = 0;
    if (alive && reachedStage5) {
      raw += rightDisp && rightDiag ? 52 : rightDisp ? 26 : 0;
      raw += Math.round(state.hp * 0.22);
      if (state.abcde.oxy && state.abcde.iv && state.abcde.blood) raw += 6;
    }
    raw += state.scoreAdjust;
    raw -= Math.round(Math.max(0, 100 - state.reputation) * 0.35);
    const score = clamp(Math.round(raw), 0, 100);

    let cls = "lose";
    let rank = "Báo động đỏ giao ban sáng — Rút kinh nghiệm sâu sắc!";
    let reason = forcedFailReason || c.dispositionFeedback[state.chosenDisposition] || "";

    if (alive && rightDisp && rightDiag && score >= 75) {
      cls = "win";
      rank = "Trưởng khoa gật gù khen trước giao ban sáng!";
    } else if (alive && rightDisp && score >= 50) {
      cls = "partial";
      rank = "Cứu được ca trực, nhưng vẫn còn vài điểm cần mài giũa.";
    } else if (alive && !rightDisp) {
      cls = "lose";
      rank = "Lệch hướng xử trí — Sáng mai ở lại pha trà cho khoa!";
    }

    const dispLabel = (d) => d === "emergency_surgery" ? "Chuyển mổ cấp cứu" : d === "conservative_icu" ? "Điều trị bảo tồn (ICU)" : "Chưa kịp chốt";
    const diagLabel = (id) => data.diagnosisChoices.find((x) => x.id === id)?.label || "Chưa chốt";

    $("debrief-banner").className = `debrief-banner ${cls}`;
    $("debrief-rank").textContent = rank;
    $("debrief-score").textContent = `Điểm ca trực: ${score} / 100`;
    $("debrief-reason").textContent = reason;

    $("debrief-summary-grid").innerHTML = `
      <div class="summary-box"><div class="k">Chẩn đoán thật</div><strong>${esc(c.trueDiagnosis)}</strong></div>
      <div class="summary-box"><div class="k">Bạn chốt</div><strong>${esc(diagLabel(state.selectedDiagnosisId))}</strong></div>
      <div class="summary-box"><div class="k">Hướng đúng / Bạn chọn</div><strong>${esc(dispLabel(c.correctDisposition))} / ${esc(dispLabel(state.chosenDisposition))}</strong></div>
      <div class="summary-box"><div class="k">Xử trí Chặng 5</div><strong>${esc(state.stage5Choice?.name || "Chưa tới Chặng 5")}</strong></div>
      <div class="summary-box"><div class="k">Thời gian & Sinh hiệu</div><strong>${formatClock(state.minutes)} · SH ${state.hp}/100 · HA ${state.systolicBP}/${state.diastolicBP}</strong></div>
      <div class="summary-box"><div class="k">Uy tín & Đồng thuận</div><strong>Uy tín ${state.reputation} · ${state.consentDone ? "Đã ký cam kết" : "Chưa ký"}</strong></div>
    `;

    $("debrief-pearls").innerHTML = c.debriefPearls.map((p) => `<li>${esc(p)}</li>`).join("");
    $("debrief-log").innerHTML = state.logs.slice().reverse().map((l) => `
      <div class="log-item ${esc(l.type)}"><strong>[${esc(l.time)} · L${l.turn}]</strong> ${esc(l.text)}</div>
    `).join("");

    playBeep(cls === "win" ? 960 : 280, cls === "win" ? 0.16 : 0.28);
    showScreen("screen-debrief");
  }

  /* ================== MAIN RENDER ================== */
  function renderGame() {
    const c = state.caseData;
    const isOR = state.chosenDisposition === "emergency_surgery";
    document.body.setAttribute("data-stage", state.stage === "stage5" ? (isOR ? "stage5-or" : "stage5-icu") : state.stage);

    // Stepper
    const stages = [
      { id: "stage1", label: "1. ABCDE" },
      { id: "stage2", label: "2. Khám" },
      { id: "stage3", label: "3. CLS" },
      { id: "stage4", label: "4. Tiền phẫu" },
      { id: "stage5", label: isOR ? "5. Phòng mổ" : state.chosenDisposition === "conservative_icu" ? "5. ICU" : "5. Kết" }
    ];
    const curIdx = stages.findIndex((s) => s.id === state.stage);
    $("stage-stepper").innerHTML = stages.map((s, i) => `
      <div class="step-pill ${i === curIdx ? "active" : i < curIdx ? "done" : ""}">${esc(s.label)}</div>
    `).join("");

    // Vitals & mini ECG
    $("vital-clock").textContent = `🕒 ${formatClock(state.minutes)} · L${state.turn}/${c.initialState.maxTurns}`;
    $("vital-hp").textContent = `SH ${state.hp}`;
    $("vital-hp").className = `vpill ${state.hp > 55 ? "good" : state.hp > 30 ? "warn" : "bad"}`;
    $("vital-bp").textContent = `HA ${state.systolicBP}/${state.diastolicBP}`;
    $("vital-bp").className = `vpill ${state.systolicBP >= 90 ? "good" : state.systolicBP >= 78 ? "warn" : "bad"}`;
    $("vital-hr").textContent = `M ${state.heartRate}`;
    $("vital-spo2").textContent = `SpO₂ ${state.spo2}%`;
    $("vital-rep").textContent = `Uy tín ${state.reputation}`;

    const ecgWrap = $("mini-ecg");
    ecgWrap.classList.toggle("danger", state.hp <= 35 || state.systolicBP < 80);
    const ecgPts = c.ecgPattern === "afib" && state.abcde.oxy
      ? "0,18 14,17 20,21 25,5 30,24 35,18 52,19 64,17 70,22 75,5 80,25 85,18 96,17 104,20 112,18 122,22 127,4 132,25 138,18 150,18 164,17 170,21 175,5 180,24 185,18 202,19 214,17 220,22 225,5 230,25 235,18 246,17 254,20 262,18 272,22 277,4 282,25 288,18 300,18"
      : "0,18 18,18 22,14 26,18 34,18 37,22 41,4 45,25 49,18 60,18 67,12 74,18 82,18 94,18 98,14 102,18 110,18 113,22 117,4 121,25 125,18 136,18 143,12 150,18 158,18 176,18 180,14 184,18 192,18 195,22 199,4 203,25 207,18 218,18 225,12 232,18 240,18 252,18 256,14 260,18 268,18 271,22 275,4 279,25 283,18 294,18 300,18";
    $("mini-ecg-line").setAttribute("points", ecgPts);
    $("mini-ecg-line").setAttribute("stroke", state.hp <= 35 ? "#f85149" : "#3fb950");

    // Intent line
    const intent = c.turnIntents[Math.min(state.turn - 1, c.turnIntents.length - 1)];
    $("intent-line").innerHTML = `<span><strong>Diễn tiến lượt kế:</strong> ${esc(intent.label)}</span><span>${state.pending.length ? `⏳ ${state.pending.length} CLS đang chờ` : ""}</span>`;

    // Drawer badges
    const revCount = Object.keys(state.cluesRevealed).length;
    $("dtab-clues").textContent = `Hồ sơ (${revCount}/${data.clueSlots.length})`;
    const newBadge = state.newReports.size ? `<span class="badge-dot">${state.newReports.size}</span>` : "";
    $("dtab-reports").innerHTML = `Phiếu CLS${newBadge}`;

    // Scene Characters
    const patientMood = state.hp <= 35 || state.systolicBP < 75 ? "shock" : state.abcde.analgesia ? "calm" : "pain";
    const leftChar = { id: "nurse", name: "ĐD. Lan", role: "Điều dưỡng trực", mood: state.speaker === "nurse" ? state.mood : (state.systolicBP < 82 ? "alert" : "normal") };
    const rightChar = (state.stage === "stage4" && !state.consentDone && state.selectedDiagnosisId) || state.stage === "stage2"
     ? { id: "family", name: c.familyName || "Cô Hạnh", role: "Người nhà BN", mood: state.speaker === "family" ? state.mood : "worried" }
      : (state.stage === "stage4" || state.stage === "stage5" || state.stage === "stage3")
      ? { id: "senior", name: "BS. Hùng", role: "Gây mê / Ngoại", mood: state.speaker === "senior" ? state.mood : "strict" }
      : { id: "patient", name: c.patientName, role: `${c.patientAge} tuổi`, mood: patientMood };

    $("char-left").className = `char-slot ${state.speaker === leftChar.id ? "speaking" : ""}`;
    $("char-left").innerHTML = `${characterSVG(leftChar.id, leftChar.mood)}<div class="char-name">${esc(leftChar.name)}</div><div class="char-role">${esc(leftChar.role)}</div>`;

    $("char-right").className = `char-slot ${state.speaker === rightChar.id ? "speaking" : ""}`;
    $("char-right").innerHTML = `${characterSVG(rightChar.id, rightChar.mood)}<div class="char-name">${esc(rightChar.name)}</div><div class="char-role">${esc(rightChar.role)}</div>`;

    // Speech Bubble
    const spMap = { nurse: "ĐD. Lan", patient: c.patientName, family: c.familyName || "Cô Hạnh", senior: "BS. Hùng" };
    $("speaker-tag").textContent = spMap[state.speaker] || "Monitor";
    $("speech-text").textContent = state.speech;

    // Scene Center Content
    const center = $("scene-center");
    if (state.stage === "stage1") {
      const abcReady = state.abcde.oxy && state.abcde.iv && state.abcde.blood;
      center.innerHTML = `
        <div class="center-title"><span>Chặng 1: Cửa cấp cứu · Đánh giá ABCDE</span><span>${abcReady ? "✔ Ổn định bước đầu" : "Ưu tiên Oxy + Dịch + Máu"}</span></div>
        <div class="stretcher-row">
          ${characterSVG("patient", patientMood)}
          <div class="complaint-box">
            <strong>${esc(c.codeLabel)} (${esc(c.patientName)}, ${c.patientAge}t):</strong><br>${esc(c.initialState.presentingComplaint)}
            <div style="margin-top:8px;">
              <button id="btn-to-stage2" class="${abcReady ? "btn-stage-next" : "btn-ghost"}" type="button">
                ${abcReady ? "Đưa vào buồng khám (Chặng 2) →" : "Bỏ qua & vào buồng khám (Chặng 2) →"}
              </button>
            </div>
          </div>
        </div>
        <div class="abcde-row">
          <div class="abcde-orb ${state.abcde.oxy ? "ok" : ""}"><strong>A/B</strong>Oxy</div>
          <div class="abcde-orb ${state.abcde.iv ? "ok" : ""}"><strong>C</strong>2 kim RL</div>
          <div class="abcde-orb ${state.abcde.blood ? "ok" : ""}"><strong>Lab</strong>Đông máu</div>
          <div class="abcde-orb ${state.abcde.analgesia ? "ok" : ""}"><strong>D</strong>Giảm đau</div>
          <div class="abcde-orb ${state.abcde.ng ? "ok" : ""}"><strong>E</strong>Sonde DD</div>
        </div>
      `;
      $("btn-to-stage2").addEventListener("click", () => {
        if (!state.abcde.oxy) showToast("Lưu ý: Chưa gắn Monitor/Oxy, nhớ làm trước khi đi CT!");
        goToStage("stage2");
      });
    } else if (state.stage === "stage2") {
      center.innerHTML = `
        <div class="center-title"><span>Chặng 2: Buồng khám · Sơ đồ cơ thể tương tác</span><span>Bấm trực tiếp để khám</span></div>
        <div class="bodymap-wrap">
          ${bodyMapSVG()}
          <div class="zone-list">
            ${data.bodyZones.map((z) => {
              const done = Boolean(state.cluesRevealed[z.id]);
              return `<button class="zone-btn ${done ? "done" : ""}" data-zone-btn="${esc(z.id)}" type="button">
                <span>${done ? "✓ " : ""}${esc(z.label)}</span>
                <span class="z-ap">${done ? (state.caseData.reportData?.[z.id] ? "Xem ECG" : "Đã khám") : `${z.apCost} AP`}</span>
              </button>`;
            }).join("")}
            <button id="btn-to-stage3" class="btn-stage-next" type="button" style="margin-top:4px;">Sang Chặng 3: Chỉ định CLS & CT →</button>
          </div>
        </div>
      `;
      center.querySelectorAll("[data-zone]").forEach((el) => el.addEventListener("click", () => examineBodyZone(el.dataset.zone)));
      center.querySelectorAll("[data-zone-btn]").forEach((el) => el.addEventListener("click", () => examineBodyZone(el.dataset.zoneBtn)));
      $("btn-to-stage3").addEventListener("click", () => goToStage("stage3"));
    } else if (state.stage === "stage3") {
      const bayIds = ["pocus", "lactate_abg", "lipase_labs", "coag_type", "xray_upright", "cta_abdomen"];
      center.innerHTML = `
        <div class="center-title"><span>Chặng 3: Hành lang CLS & Vận chuyển</span><span>${state.abcde.oxy && state.systolicBP >= 90 ? "✔ Đủ điều kiện đi CT" : "⚠ Kiểm tra HA ≥ 90 & Monitor"}</span></div>
        <div class="cls-bay">
          ${bayIds.map((id) => {
            const slot = data.clueSlots.find((s) => s.id === id);
            const rev = state.cluesRevealed[id];
            const pend = state.pending.find((p) => p.slotId === id);
            if (rev) {
              return `<button class="cls-chip ready" data-bay-open="${esc(id)}" type="button"><strong>✓ ${esc(slot.label)}</strong><span class="st" style="color:#38bdf8">${state.newReports.has(id) ? "● MỚI — Mở phiếu" : "Xem phiếu"}</span></button>`;
            }
            if (pend) {
              return `<div class="cls-chip pending"><strong>⏳ ${esc(slot.label)}</strong><span class="st" style="color:#d8b4fe">Còn ${pend.remaining} lượt</span></div>`;
            }
            return `<div class="cls-chip"><strong>? ${esc(slot.label)}</strong><span class="st" style="color:#64748b">Chưa chỉ định</span></div>`;
          }).join("")}
        </div>
        <div style="font-size:0.78rem;color:#9eb5cc;">Chọn thẻ CLS / Hồi sức bên dưới. Bấm <strong>Qua lượt (+10p)</strong> để trả kết quả Pending.</div>
      `;
      center.querySelectorAll("[data-bay-open]").forEach((btn) => btn.addEventListener("click", () => openReportModal(btn.dataset.bayOpen)));
    } else if (state.stage === "stage4") {
      const reqBP = c.orMinBP || 90;
      const bpOk = state.systolicBP >= reqBP;
      const coagOk = c.allowPendingCoag
        ? Boolean(state.cluesRevealed.coag_type || state.pending.some((p) => p.slotId === "coag_type"))
        : Boolean(state.cluesRevealed.coag_type);
      const fluidOk = state.abcde.iv;
      const analgesiaOk = state.abcde.analgesia;
      const allReady = isOR ? (bpOk && coagOk && fluidOk) : (fluidOk && analgesiaOk);

      if (!state.selectedDiagnosisId || !state.consentDone) {
        const consentKey = isOR ? "OR" : "ICU";
        const fc = c.familyConsent[consentKey];
        center.innerHTML = `
          <div class="center-title"><span>Chặng 4: Cổng tiền phẫu / Bàn giao ${isOR ? "Phòng mổ" : "ICU"}</span><span>${allReady ? "✔ Đủ chuẩn" : "⚠ Còn thiếu mục"}</span></div>
          <div class="gate-box">
            ${isOR ? `
              <div class="gate-item ${bpOk ? "ok" : "fail"}"><span>1. Huyết áp tâm thu ≥ ${reqBP} mmHg ${c.orMinBP ? "(Hạ HA cho phép)" : ""}</span><strong>${bpOk ? `${state.systolicBP} ✓` : `${state.systolicBP} ✗`}</strong></div>
              <div class="gate-item ${coagOk ? "ok" : "fail"}"><span>2. Đông máu & Nhóm máu ${c.allowPendingCoag ? "(Đã rút gửi sẵn)" : ""}</span><strong>${coagOk ? "Đạt ✓" : "Chưa ✗"}</strong></div>
              <div class="gate-item ${fluidOk ? "ok" : "fail"}"><span>3. Đã lập 2 đường truyền Ringer Lactate</span><strong>${fluidOk ? "Xong ✓" : "Chưa ✗"}</strong></div>
            ` : `
              <div class="gate-item ${fluidOk ? "ok" : "fail"}"><span>1. Đã bù dịch Ringer Lactate</span><strong>${fluidOk ? "Xong ✓" : "Chưa ✗"}</strong></div>
              <div class="gate-item ${analgesiaOk ? "ok" : "fail"}"><span>2. Đã giảm đau tĩnh mạch</span><strong>${analgesiaOk ? "Xong ✓" : "Chưa ✗"}</strong></div>
            `}
            <div style="font-size:0.78rem;font-weight:700;color:#fcd34d;margin-top:2px;">A. Chốt chẩn đoán nghi ngờ:</div>
            <div class="gate-diag-grid">
              ${data.diagnosisChoices.map((d) => `
                <button class="diag-btn ${state.selectedDiagnosisId === d.id ? "selected" : ""}" data-diag="${esc(d.id)}" type="button">${esc(d.label)}</button>
              `).join("")}
            </div>
            ${state.selectedDiagnosisId ? `
              <div style="font-size:0.78rem;font-weight:700;color:#7dd3fc;margin-top:4px;">B. Giải thích & xin chữ ký Cô Hạnh:</div>
              <div style="font-size:0.8rem;color:#e2e8f0;">${esc(fc.question)}</div>
              <div class="consent-options">
                ${fc.options.map((o, idx) => `<button class="consent-btn" data-consent="${idx}" type="button">${esc(o.label)}</button>`).join("")}
              </div>
            ` : ""}
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
              <button id="btn-back-s3" class="btn-ghost" type="button">← Quay lại Chặng 3 (Bù dịch/CLS)</button>
            </div>
          </div>
        `;
        center.querySelectorAll("[data-diag]").forEach((btn) => btn.addEventListener("click", () => {
          state.selectedDiagnosisId = btn.dataset.diag;
          renderGame();
        }));
        center.querySelectorAll("[data-consent]").forEach((btn) => btn.addEventListener("click", () => handleConsentChoice(Number(btn.dataset.consent))));
        $("btn-back-s3").addEventListener("click", () => goToStage("stage3"));
      } else {
        center.innerHTML = `
          <div class="center-title"><span>✔ Đã có chữ ký cam kết của Cô Hạnh</span><span>Sẵn sàng bước vào Chặng 5</span></div>
          <p style="font-size:0.88rem;color:#e2e8f0;">Chẩn đoán chốt: <strong>${esc(data.diagnosisChoices.find((d) => d.id === state.selectedDiagnosisId)?.label)}</strong> · Hướng: <strong>${isOR ? "Chuyển mổ cấp cứu" : "Điều trị bảo tồn ICU"}</strong>.</p>
          ${!allReady ? `<p style="font-size:0.8rem;color:#fca5a5;">BS. Hùng cảnh báo: còn mục kiểm tra chưa đạt chuẩn (HA ${state.systolicBP}, Đông máu: ${coagOk ? "có" : "thiếu"}). Bạn có thể quay lại hồi sức thêm hoặc chấp nhận rủi ro đẩy thẳng vào!</p>` : ""}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
            <button id="btn-enter-s5" class="btn-stage-next" type="button">${isOR ? "Đẩy vào Phòng mổ ngay →" : "Bàn giao vào ICU ngay →"}</button>
            ${!allReady ? `<button id="btn-force-s5" class="btn-op" type="button">Ép đẩy mổ bất chấp rủi ro (-15 Uy tín)</button>` : ""}
            <button id="btn-back-s3" class="btn-ghost" type="button">← Quay lại Chặng 3</button>
          </div>
        `;
        const enterBtn = $("btn-enter-s5");
        if (allReady) {
          enterBtn.addEventListener("click", () => enterStage5(false));
        } else {
          enterBtn.addEventListener("click", () => showToast("Còn thiếu mục tiền phẫu! Hãy quay lại Chặng 3 hoặc bấm Ép đẩy mổ."));
          $("btn-force-s5").addEventListener("click", () => enterStage5(true));
        }
        $("btn-back-s3").addEventListener("click", () => goToStage("stage3"));
      }
    } else if (state.stage === "stage5") {
      const sc = isOR ? c.stage5.orScenario : c.stage5.icuScenario;
      center.innerHTML = `
        <div class="center-title"><span>Chặng 5: ${isOR ? "Trong phòng mổ" : "Khoa ICU"}</span><span>Quyết định cuối cùng</span></div>
        <div class="or-visual-wrap">
          ${reportSVG(sc.visual)}
          <div>
            <strong style="color:${sc.mismatch ? "#fca5a5" : "#5eead4"};font-size:0.95rem;">${esc(sc.findingTitle)}</strong>
            <p style="font-size:0.84rem;color:#dce9ea;margin-top:4px;">${esc(sc.findingDesc)}</p>
          </div>
        </div>
        <div class="final-options">
          ${sc.options.map((o) => `
            <button class="final-card" data-final="${esc(o.id)}" type="button">
              <strong>${esc(o.name)}</strong>
              <span>${esc(o.desc)}</span>
            </button>
          `).join("")}
        </div>
      `;
      center.querySelectorAll("[data-final]").forEach((btn) => btn.addEventListener("click", () => pickStage5Option(btn.dataset.final)));
    }

    renderDrawer();
    renderHand();
  }

  function renderHand() {
    const handPanel = $("hand-panel");
    const bottomBar = $("action-bar");
    if (state.stage === "stage4" || state.stage === "stage5") {
      handPanel.classList.add("hidden");
      bottomBar.classList.toggle("hidden", state.stage === "stage5");
      return;
    }
    handPanel.classList.remove("hidden");
    bottomBar.classList.remove("hidden");

    const dots = [];
    for (let i = 0; i < Math.max(MAX_AP, state.ap); i++) {
      dots.push(`<span class="ap-dot ${i < state.ap ? "filled" : ""}"></span>`);
    }
    $("ap-dots").innerHTML = dots.join("");
    $("ap-text").textContent = `${state.ap} AP`;

    const subtabs = $("subtab-bar");
    if (state.stage === "stage3") {
      subtabs.classList.remove("hidden");
      subtabs.innerHTML = `
        <button class="subtab ${state.stage3Tab === "stage3_cls" ? "active" : ""}" data-st="stage3_cls" type="button">CLS (5)</button>
        <button class="subtab ${state.stage3Tab === "stage3_tx" ? "active" : ""}" data-st="stage3_tx" type="button">Hồi sức & Can thiệp</button>
      `;
      subtabs.querySelectorAll("[data-st]").forEach((b) => b.addEventListener("click", () => {
        state.stage3Tab = b.dataset.st;
        renderHand();
      }));
    } else {
      subtabs.classList.add("hidden");
    }

    const activeFilter = state.stage === "stage3" ? state.stage3Tab : state.stage;
    const cards = data.cards.filter((c) => c.stages.includes(activeFilter));

    const grid = $("hand-container");
    grid.innerHTML = "";
    cards.forEach((card) => {
      const done = card.exhaustOnPlay && state.exhaustedIds.has(card.id);
      const pending = card.clueSlot && state.pending.some((p) => p.slotId === card.clueSlot);
      const bpWarn = card.minSystolicBP && state.systolicBP < card.minSystolicBP;
      const monWarn = card.requireMonitor && !state.abcde.oxy;
      const btn = document.createElement("button");
      btn.className = `card-btn cat-${card.category}`;
      btn.disabled = done || pending || card.apCost > state.ap || (card.reputationCost && state.reputation < card.reputationCost) || (card.specialAction === "speed_pending" && state.pending.length === 0);

      const leftMeta = done ? `<span class="badge-done">✔ Đã làm</span>` : pending ? "⏳ Đang chờ" : card.pendingTurns ? `Chờ ${card.pendingTurns} lượt` : `+${card.minutes} phút`;
      const rightMeta = (bpWarn || monWarn) && !done && !pending
        ? `<span class="badge-warn">${bpWarn ? "⚠ HA<90" : "⚠ Monitor"}</span>`
        : card.reputationCost ? `-${card.reputationCost} Uy tín` : card.exhaustOnPlay ? "1 lần" : "Lặp lại";

      btn.innerHTML = `
        <div>
          <div class="card-top">
            <span class="card-cat">${esc(card.categoryLabel)}</span>
            <span class="ap-badge">${card.apCost} AP</span>
          </div>
          <div class="card-name">${esc(card.name)}</div>
        </div>
        <div class="card-desc">${esc(card.shortDesc)}</div>
        <div class="card-meta"><span>${leftMeta}</span><span>${rightMeta}</span></div>
      `;
      btn.addEventListener("click", () => playCard(card.id));
      grid.appendChild(btn);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
