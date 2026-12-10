(() => {
  'use strict';

  const { AudioEngine, DataStore, CardGenerator } = window.IBADI;
  const disciplines = DataStore.getDisciplines();

  let activeEnvKey = 'bibliologia';
  let currentStudent = null;
  let currentCardPayload = null;
  let pinVisible = false;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Referências DOM
  const loginView = document.getElementById('loginView');
  const resultView = document.getElementById('resultView');
  const headerMainTitle = document.getElementById('headerMainTitle');
  const headerSubTitle = document.getElementById('headerSubTitle');

  const segmentedControl = document.querySelector('.segmented-control');
  const envBtnBibliologia = document.getElementById('envBtnBibliologia');
  const envBtnHistoricos = document.getElementById('envBtnHistoricos');

  const loginForm = document.getElementById('loginForm');
  const nameInput = document.getElementById('nameInput');
  const pinBoxes = Array.from(document.querySelectorAll('.pin-box'));
  const togglePinVisBtn = document.getElementById('togglePinVisBtn');
  const pinEyeIcon = document.getElementById('pinEyeIcon');
  const pinEyeLabel = document.getElementById('pinEyeLabel');
  const loginErrorBox = document.getElementById('loginErrorBox');
  const loginErrorMsg = document.getElementById('loginErrorMsg');
  const loginSubmitBtn = document.getElementById('loginSubmitBtn');

  const musicToggleBtn = document.getElementById('musicToggleBtn');
  const musicBtnLabel = document.getElementById('musicBtnLabel');
  const sfxToggleBtn = document.getElementById('sfxToggleBtn');
  const sfxIcon = document.getElementById('sfxIcon');
  const newConsultBtn = document.getElementById('newConsultBtn');

  const dockTabBib = document.getElementById('dockTabBib');
  const dockTabHist = document.getElementById('dockTabHist');
  const dockTabCard = document.getElementById('dockTabCard');
  const dotBib = document.getElementById('dotBib');
  const dotHist = document.getElementById('dotHist');

  const cardModal = document.getElementById('cardModal');
  const closeCardModalBtn = document.getElementById('closeCardModalBtn');
  const cardLoadingState = document.getElementById('cardLoadingState');
  const cardPreviewImg = document.getElementById('cardPreviewImg');
  const modalDownloadBtn = document.getElementById('modalDownloadBtn');
  const modalShareBtn = document.getElementById('modalShareBtn');
  const cardStatusMsg = document.getElementById('cardStatusMsg');

  // =========================================================================
  // 1. CONTROLE DE ÁUDIO NO TOPO
  // =========================================================================
  function syncAudioButtons(state) {
    const musicOn = state.musicEnabled;
    const playing = state.musicPlaying;
    musicToggleBtn.classList.toggle('is-active', musicOn);
    musicToggleBtn.classList.toggle('is-muted', !musicOn);
    musicToggleBtn.classList.toggle('is-playing', playing);
    musicToggleBtn.setAttribute('aria-pressed', String(musicOn));
    musicBtnLabel.textContent = musicOn ? 'Música' : 'Sem som';

    sfxToggleBtn.classList.toggle('is-active', state.sfxEnabled);
    sfxToggleBtn.classList.toggle('is-muted', !state.sfxEnabled);
    sfxToggleBtn.setAttribute('aria-pressed', String(state.sfxEnabled));
    sfxIcon.textContent = state.sfxEnabled ? '🔊' : '🔇';
  }

  AudioEngine.onChange(syncAudioButtons);

  musicToggleBtn.addEventListener('click', () => {
    AudioEngine.toggleMusic();
  });

  sfxToggleBtn.addEventListener('click', () => {
    AudioEngine.toggleSfx();
  });

  // =========================================================================
  // 2. SELETOR DE DISCIPLINA (LOGIN)
  // =========================================================================
  function selectLoginEnvironment(envKey, withSound = true) {
    activeEnvKey = envKey;
    const disc = disciplines[envKey];

    headerMainTitle.textContent = disc.headerMain;
    headerSubTitle.textContent = disc.headerSub;

    const isBib = envKey === 'bibliologia';
    segmentedControl.classList.toggle('is-second', !isBib);

    envBtnBibliologia.classList.toggle('is-selected', isBib);
    envBtnBibliologia.setAttribute('aria-selected', String(isBib));

    envBtnHistoricos.classList.toggle('is-selected', !isBib);
    envBtnHistoricos.setAttribute('aria-selected', String(!isBib));

    if (withSound) AudioEngine.tap();
  }

  envBtnBibliologia.addEventListener('click', () => selectLoginEnvironment('bibliologia', true));
  envBtnHistoricos.addEventListener('click', () => selectLoginEnvironment('historicos', true));

  // =========================================================================
  // 3. CAMPOS DO PIN + OLHINHO (MOSTRAR / OCULTAR)
  // =========================================================================
  function getPinValue() {
    return pinBoxes.map(b => b.value).join('');
  }

  function clearPinBoxes() {
    pinBoxes.forEach(b => {
      b.value = '';
    });
  }

  togglePinVisBtn.addEventListener('click', () => {
    pinVisible = !pinVisible;
    pinBoxes.forEach(box => {
      box.type = pinVisible ? 'text' : 'password';
    });
    togglePinVisBtn.setAttribute('aria-pressed', String(pinVisible));
    pinEyeIcon.textContent = pinVisible ? '🙈' : '👁️';
    pinEyeLabel.textContent = pinVisible ? 'Ocultar' : 'Mostrar';
    AudioEngine.tap();
  });

  pinBoxes.forEach((box, idx) => {
    box.addEventListener('input', e => {
      hideLoginError();
      const digits = e.target.value.replace(/\D/g, '');
      if (!digits) {
        e.target.value = '';
        return;
      }
      e.target.value = digits[0];
      AudioEngine.tap();
      if (idx < pinBoxes.length - 1) {
        pinBoxes[idx + 1].focus();
      }
    });

    box.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !e.target.value && idx > 0) {
        pinBoxes[idx - 1].focus();
      }
    });

    box.addEventListener('paste', e => {
      e.preventDefault();
      const pasted = (e.clipboardData || window.clipboardData)
        .getData('text')
        .replace(/\D/g, '')
        .slice(0, 4);
      if (!pasted) return;
      pasted.split('').forEach((ch, i) => {
        if (pinBoxes[i]) pinBoxes[i].value = ch;
      });
      const nextIdx = Math.min(pasted.length, pinBoxes.length - 1);
      pinBoxes[nextIdx].focus();
      AudioEngine.tap();
    });
  });

  nameInput.addEventListener('input', hideLoginError);

  function showLoginError(msg) {
    loginErrorMsg.textContent = msg;
    loginErrorBox.classList.remove('hidden', 'animate-shake');
    void loginErrorBox.offsetWidth;
    loginErrorBox.classList.add('animate-shake');
    AudioEngine.error();
  }

  function hideLoginError() {
    loginErrorBox.classList.add('hidden');
  }

  // =========================================================================
  // 4. AUTENTICAÇÃO
  // =========================================================================
  loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    AudioEngine.ensureMusicStarted();

    const typedName = nameInput.value.trim();
    const typedPin = getPinValue();

    if (!typedName) {
      showLoginError('Por favor, digite o seu nome para consultar.');
      nameInput.focus();
      return;
    }

    if (!/^\d{4}$/.test(typedPin)) {
      showLoginError('Preencha os 4 dígitos do seu PIN individual.');
      const emptyBox = pinBoxes.find(b => !b.value) || pinBoxes[0];
      emptyBox.focus();
      return;
    }

    const ctaText = loginSubmitBtn.querySelector('.cta-text');
    const prevText = ctaText.textContent;
    loginSubmitBtn.disabled = true;
    ctaText.textContent = 'Validando seu acesso...';

    const selectedEnvBtn = segmentedControl?.querySelector('.segmented-btn.is-selected');
    if (selectedEnvBtn?.dataset.env) {
      activeEnvKey = selectedEnvBtn.dataset.env;
    }

    try {
      const result = await DataStore.authenticate(activeEnvKey, typedName, typedPin);
      if (!result) {
        showLoginError('Nome ou PIN de 4 dígitos não conferem. Verifique seus dados ou fale com o professor.');
        return;
      }

      currentStudent = result.student;
      AudioEngine.unlock();
      renderDashboard(result.defaultEnvKey, true);
    } catch (err) {
      showLoginError(err.message || 'Erro ao validar os dados. Tente novamente.');
    } finally {
      loginSubmitBtn.disabled = false;
      ctaText.textContent = prevText;
    }
  });

  // =========================================================================
  // 5. RENDERIZAÇÃO DO DASHBOARD DO ALUNO
  // =========================================================================
  function getScoreTier(record) {
    if (record.pending) {
      return {
        cls: 'tier-pending',
        icon: '⏳',
        label: 'PENDENTE NESTA TURMA',
        caption: 'Sem nota lançada com o Prof. Pb. Fabiano Rodrigues nesta disciplina.',
        celebrate: false
      };
    }
    if (record.notaNum >= 9.0) {
      return {
        cls: 'tier-excellence',
        icon: '🏅',
        label: 'APROVADO(A) COM EXCELÊNCIA',
        caption: 'Parabéns pela sua dedicação no estudo das Escrituras!',
        celebrate: true
      };
    }
    if (record.notaNum >= 8.0) {
      return {
        cls: 'tier-good',
        icon: '✦',
        label: 'APROVADO(A) COM ÓTIMO DESEMPENHO',
        caption: 'Ótimo aproveitamento e firmeza no estudo das Escrituras!',
        celebrate: true
      };
    }
    if (record.notaNum >= 7.0) {
      return {
        cls: 'tier-good',
        icon: '✦',
        label: 'APROVADO(A)',
        caption: 'Parabéns pela conclusão desta etapa no curso!',
        celebrate: true
      };
    }
    return {
      cls: 'tier-review',
      icon: '📌',
      label: 'EM REVISÃO',
      caption: 'Confira abaixo o parecer e os pontos de revisão do professor.',
      celebrate: false
    };
  }

  function renderDashboard(envKey, initialEntry = false) {
    if (!currentStudent) return;

    const prevEnvKey = activeEnvKey;
    activeEnvKey = envKey;
    const disc = disciplines[envKey];
    const record = currentStudent.records[envKey];
    const tier = getScoreTier(record);

    // Saudação e Cabeçalho
    const firstName = currentStudent.nome.split(' ')[0];
    document.getElementById('resDisciplinePill').textContent = disc.shortTitle;
    document.getElementById('resGreetingHello').textContent = `Olá, ${firstName}!`;
    document.getElementById('resStudentName').textContent = currentStudent.nome;
    document.getElementById('resDeliveryDate').textContent = record.data.includes('/')
      ? `Entrega: ${record.data}`
      : record.data;

    // Status Pill
    const statusBadge = document.getElementById('statusBadge');
    statusBadge.className = `status-pill ${tier.cls}`;
    document.getElementById('statusBadgeIcon').textContent = tier.icon;
    document.getElementById('statusBadgeText').textContent = tier.label;
    document.getElementById('resHeroCaption').textContent = tier.caption;

    // Orbe Líquido
    const orb = document.getElementById('liquidScoreOrb');
    const orbTopLabel = document.getElementById('orbTopLabel');
    const orbBottomLabel = document.getElementById('orbBottomLabel');
    const scoreEl = document.getElementById('resScoreAnimated');
    const w1 = document.getElementById('waveLayer1');
    const w2 = document.getElementById('waveLayer2');

    orb.classList.toggle('is-pending', record.pending);
    const pendingNoticeBox = document.getElementById('pendingNoticeBox');
    if (pendingNoticeBox) {
      pendingNoticeBox.classList.toggle('hidden', !record.pending);
    }

    if (record.pending) {
      orbTopLabel.textContent = 'Situação';
      scoreEl.textContent = '—';
      orbBottomLabel.textContent = 'sem registro aqui';
      w1.style.top = '100%';
      w2.style.top = '100%';
    } else {
      orbTopLabel.textContent = 'Nota Final';
      orbBottomLabel.textContent = 'de 10,0 pts';
      const fillPct = Math.max(0.14, Math.min(1, record.notaNum / 10));
      const topPct = `${100 - fillPct * 82}%`;
      w1.style.top = '100%';
      w2.style.top = '100%';
      requestAnimationFrame(() => {
        w1.style.top = topPct;
        w2.style.top = topPct;
      });
      animateScoreNumber(scoreEl, record.notaNum, record.nota);
    }

    // Indicador geral de progresso do curso + status da outra disciplina
    const allKeys = ['bibliologia', 'historicos'];
    const completedCount = allKeys.filter(k => !currentStudent.records[k].pending).length;
    const totalCount = allKeys.length;
    const progressPct = Math.round((completedCount / totalCount) * 100);
    const discNoun = completedCount === 1 ? 'disciplina concluída' : 'disciplinas concluídas';

    const otherKey = envKey === 'bibliologia' ? 'historicos' : 'bibliologia';
    const otherDisc = disciplines[otherKey];
    const otherRec = currentStudent.records[otherKey];
    const crossHint = document.getElementById('crossSummaryHint');
    const crossTitle = document.getElementById('crossSummaryTitle');
    const crossOther = document.getElementById('crossSummaryOther');
    const crossFill = document.getElementById('crossProgressFill');

    crossHint.classList.toggle('is-complete', completedCount === totalCount);
    crossHint.classList.remove('is-notice', 'animate-shake');
    if (crossTitle) {
      crossTitle.textContent = `${completedCount}/${totalCount} ${discNoun}`;
    }
    if (crossOther) {
      crossOther.textContent = otherRec.pending
        ? `${otherDisc.shortTitle}: pendente nesta turma`
        : `${otherDisc.shortTitle}: nota ${otherRec.nota}`;
    }
    if (crossFill) {
      if (initialEntry && !prefersReducedMotion) {
        crossFill.style.width = '0%';
        requestAnimationFrame(() => {
          crossFill.style.width = `${progressPct}%`;
        });
      } else {
        crossFill.style.width = `${progressPct}%`;
      }
    }

    // Bento Grid de Métricas com Barras Animadas
    const metricsGrid = document.getElementById('metricsGrid');
    metricsGrid.className = record.metrics.length === 3
      ? 'bento-metrics-grid cols-3'
      : 'bento-metrics-grid';

    metricsGrid.innerHTML = record.metrics
      .map(m => {
        const valCls = m.highlight === 'cyan' ? 'is-cyan' : 'is-amber';
        const hasBar = typeof m.max === 'number' && typeof m.score === 'number' && m.max > 0;
        const pct = hasBar ? Math.round((m.score / m.max) * 100) : 0;
        const barHtml = hasBar
          ? `<div class="metric-bar-track"><div class="metric-bar-fill ${valCls}" data-pct="${pct}"></div></div>`
          : '';
        return `
          <div class="metric-tile">
            <span class="metric-label">${m.label}</span>
            <span class="metric-value ${valCls}">${m.value}</span>
            <span class="metric-sub">${m.sub}</span>
            ${barHtml}
          </div>
        `;
      })
      .join('');

    requestAnimationFrame(() => {
      metricsGrid.querySelectorAll('.metric-bar-fill').forEach(bar => {
        bar.style.width = `${bar.dataset.pct}%`;
      });
    });

    // Parecer e Versículo
    document.getElementById('resFeedback').textContent = record.feedback;
    document.getElementById('resVerseText').textContent = disc.verseText;
    document.getElementById('resVerseRef').textContent = disc.verseRef;

    // Dock Inferior
    const isBib = envKey === 'bibliologia';
    dockTabBib.classList.toggle('is-active', isBib);
    dockTabBib.setAttribute('aria-current', isBib ? 'page' : 'false');
    dockTabHist.classList.toggle('is-active', !isBib);
    dockTabHist.setAttribute('aria-current', !isBib ? 'page' : 'false');
    dotBib.classList.toggle('is-pending', currentStudent.records.bibliologia.pending);
    dotHist.classList.toggle('is-pending', currentStudent.records.historicos.pending);

    dockTabCard.classList.toggle('is-disabled', record.pending);
    dockTabCard.setAttribute('aria-disabled', String(record.pending));

    // Alternar Views + Transições Suaves
    loginView.classList.add('hidden');
    loginView.classList.remove('is-view-entering');
    resultView.classList.remove('hidden');
    newConsultBtn.classList.remove('hidden');

    const dashboardContent = resultView.querySelector('.dashboard-content');
    const greetingBar = resultView.querySelector('.result-greeting-bar');

    if (initialEntry) {
      resultView.classList.remove('is-view-entering');
      void resultView.offsetWidth;
      resultView.classList.add('is-view-entering');
    } else if (prevEnvKey !== envKey && dashboardContent) {
      const animCls = envKey === 'historicos' ? 'tab-transition-forward' : 'tab-transition-back';
      dashboardContent.classList.remove('tab-transition-forward', 'tab-transition-back');
      void dashboardContent.offsetWidth;
      dashboardContent.classList.add(animCls);

      if (greetingBar) {
        greetingBar.classList.remove('greeting-fade');
        void greetingBar.offsetWidth;
        greetingBar.classList.add('greeting-fade');
      }
    }

    const card = document.getElementById('resultCard');
    card.classList.remove('animate-unveil');
    void card.offsetWidth;
    card.classList.add('animate-unveil');

    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });

    if (record.pending) {
      if (initialEntry) AudioEngine.neutral();
    } else if (tier.celebrate) {
      AudioEngine.triumph();
      if (!prefersReducedMotion) launchGoldenConfetti();
    } else {
      AudioEngine.neutral();
    }
  }

  function animateScoreNumber(el, targetNum, finalLabel) {
    if (prefersReducedMotion) {
      el.textContent = finalLabel;
      return;
    }
    const duration = 1050;
    const start = performance.now();

    function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      const current = eased * targetNum;
      el.textContent = current.toFixed(1).replace('.', ',');
      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = finalLabel;
      }
    }
    requestAnimationFrame(tick);
  }

  // Dock Tabs
  dockTabBib.addEventListener('click', () => {
    if (!currentStudent || activeEnvKey === 'bibliologia') return;
    AudioEngine.tap();
    renderDashboard('bibliologia', false);
  });

  dockTabHist.addEventListener('click', () => {
    if (!currentStudent || activeEnvKey === 'historicos') return;
    AudioEngine.tap();
    renderDashboard('historicos', false);
  });

  dockTabCard.addEventListener('click', () => {
    if (!currentStudent) return;
    const record = currentStudent.records[activeEnvKey];
    if (record.pending) {
      AudioEngine.error();
      const crossHint = document.getElementById('crossSummaryHint');
      const crossOther = document.getElementById('crossSummaryOther');
      if (crossOther) {
        crossOther.textContent = 'Cartão JPG disponível após a conclusão.';
      }
      crossHint.classList.remove('is-notice', 'animate-shake');
      void crossHint.offsetWidth;
      crossHint.classList.add('is-notice', 'animate-shake');
      return;
    }
    AudioEngine.tap();
    openCardModal();
  });

  // Nova Consulta (Logout)
  newConsultBtn.addEventListener('click', () => {
    AudioEngine.tap();
    currentStudent = null;
    currentCardPayload = null;
    nameInput.value = '';
    clearPinBoxes();
    hideLoginError();
    selectLoginEnvironment('bibliologia', false);
    resultView.classList.add('hidden');
    resultView.classList.remove('is-view-entering');
    newConsultBtn.classList.add('hidden');
    loginView.classList.remove('hidden', 'is-view-entering');
    void loginView.offsetWidth;
    loginView.classList.add('is-view-entering');
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    nameInput.focus();
  });

  // =========================================================================
  // 6. MODAL DO CARTÃO JPG (PREVIA + DOWNLOAD + COMPARTILHAR MOBILE)
  // =========================================================================
  async function openCardModal() {
    if (!currentStudent) return;
    const disc = disciplines[activeEnvKey];
    const record = currentStudent.records[activeEnvKey];

    cardModal.classList.remove('hidden');
    cardLoadingState.classList.remove('hidden');
    cardPreviewImg.classList.add('hidden');
    cardStatusMsg.classList.add('hidden');
    modalDownloadBtn.disabled = true;
    modalShareBtn.classList.add('hidden');
    currentCardPayload = null;

    try {
      const payload = await CardGenerator.generateCardJpg(disc, currentStudent.nome, record);
      currentCardPayload = payload;
      cardPreviewImg.src = payload.dataUrl;
      cardPreviewImg.alt = `Cartão Oficial IBADI - ${currentStudent.nome} (${disc.shortTitle})`;
      cardLoadingState.classList.add('hidden');
      cardPreviewImg.classList.remove('hidden');
      modalDownloadBtn.disabled = false;

      if (navigator.share && navigator.canShare && payload.blob) {
        const testFile = new File([payload.blob], payload.filename, { type: 'image/jpeg' });
        if (navigator.canShare({ files: [testFile] })) {
          modalShareBtn.classList.remove('hidden');
        }
      }
    } catch (err) {
      cardLoadingState.textContent = err.message || 'Erro ao gerar a imagem do cartão.';
    }
  }

  function closeCardModal() {
    if (cardModal.classList.contains('hidden')) return;
    AudioEngine.tap();
    cardModal.classList.add('hidden');
    dockTabCard.focus();
  }

  closeCardModalBtn.addEventListener('click', closeCardModal);
  cardModal.addEventListener('click', e => {
    if (e.target === cardModal) closeCardModal();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !cardModal.classList.contains('hidden')) {
      closeCardModal();
    }
  });

  modalDownloadBtn.addEventListener('click', () => {
    if (!currentCardPayload) return;
    AudioEngine.tap();
    try {
      const link = document.createElement('a');
      link.href = currentCardPayload.dataUrl;
      link.download = currentCardPayload.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      cardStatusMsg.textContent = '✅ Download iniciado! Se abrir no WhatsApp, pressione a imagem acima para salvar.';
      cardStatusMsg.classList.remove('hidden');
    } catch {
      cardStatusMsg.textContent = 'Pressione e segure a imagem acima para salvar na Galeria.';
      cardStatusMsg.classList.remove('hidden');
    }
  });

  modalShareBtn.addEventListener('click', async () => {
    if (!currentCardPayload?.blob || !navigator.share) return;
    AudioEngine.tap();
    try {
      const file = new File([currentCardPayload.blob], currentCardPayload.filename, {
        type: 'image/jpeg'
      });
      await navigator.share({
        title: 'Boletim Oficial IBADI 2026',
        text: `${currentStudent.nome} — ${disciplines[activeEnvKey].shortTitle}`,
        files: [file]
      });
    } catch {}
  });

  // =========================================================================
  // 7. CONFETE LEVE NATIVO (SEM CDN EXTERNO)
  // =========================================================================
  let confettiAnimId = null;
  function launchGoldenConfetti() {
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#F59E0B', '#FDE68A', '#06B6D4', '#67E8F9', '#10B981'];
    const particles = Array.from({ length: 58 }, () => ({
      x: window.innerWidth * (0.2 + Math.random() * 0.6),
      y: window.innerHeight * 0.42,
      vx: (Math.random() - 0.5) * 8.5,
      vy: -(4 + Math.random() * 7),
      size: 5 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1
    }));

    cancelAnimationFrame(confettiAnimId);
    const start = performance.now();

    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24;
        p.vx *= 0.99;
        p.rot += p.vRot;
        if (elapsed > 1400) p.alpha = Math.max(0, p.alpha - 0.03);
        if (p.alpha <= 0 || p.y > window.innerHeight + 30) continue;

        alive = true;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        ctx.restore();
      }

      if (alive && elapsed < 2800) {
        confettiAnimId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    }

    confettiAnimId = requestAnimationFrame(frame);
  }
})();
