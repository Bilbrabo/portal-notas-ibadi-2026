(() => {
  'use strict';

  const globalNS = (window.IBADI = window.IBADI || {});

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    for (let i = 0; i < words.length; i++) {
      const testLine = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(testLine).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = testLine;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function getTierMeta(notaNum) {
    if (notaNum >= 9.0) {
      return {
        badge: 'APROVADO(A) COM EXCELÊNCIA',
        headline: 'Parabéns pela sua dedicação e excelência nos estudos!',
        badgeBg: '#ECFDF5',
        badgeBorder: '#10B981',
        badgeText: '#065F46',
        accent: '#D97706'
      };
    }
    if (notaNum >= 8.0) {
      return {
        badge: 'APROVADO(A) COM ÓTIMO DESEMPENHO',
        headline: 'Ótima dedicação e firmeza no estudo das Escrituras!',
        badgeBg: '#ECFEFF',
        badgeBorder: '#0891B2',
        badgeText: '#155E75',
        accent: '#0891B2'
      };
    }
    if (notaNum >= 7.0) {
      return {
        badge: 'APROVADO(A)',
        headline: 'Parabéns pela conclusão desta etapa acadêmica!',
        badgeBg: '#ECFEFF',
        badgeBorder: '#0891B2',
        badgeText: '#155E75',
        accent: '#0891B2'
      };
    }
    return {
      badge: 'EM REVISÃO ACADÊMICA',
      headline: 'Boletim oficial de acompanhamento da disciplina.',
      badgeBg: '#FFFBEB',
      badgeBorder: '#F59E0B',
      badgeText: '#92400E',
      accent: '#D97706'
    };
  }

  function drawTopBandAccents(ctx, W, bandH) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, bandH);
    ctx.clip();

    // Canto superior esquerdo: composição Bauhaus (círculo + arco + faceta + filete dourado)
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#06B6D4';
    ctx.beginPath();
    ctx.arc(0, 0, 210, 0, Math.PI / 2);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.09;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(255, 0);
    ctx.lineTo(116, 152);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 146, 0.08, Math.PI / 2 - 0.08);
    ctx.stroke();

    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(28, 30, 6, 6);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(42, 33);
    ctx.lineTo(104, 33);
    ctx.stroke();

    // Canto superior direito: composição Bauhaus complementar em âmbar/dourado
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(W, 0, 200, Math.PI / 2, Math.PI);
    ctx.lineTo(W, 0);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.09;
    ctx.beginPath();
    ctx.moveTo(W, 0);
    ctx.lineTo(W - 240, 0);
    ctx.lineTo(W - 104, 158);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W, 0, 138, Math.PI / 2 + 0.08, Math.PI - 0.08);
    ctx.stroke();

    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#06B6D4';
    ctx.fillRect(W - 34, 30, 6, 6);
    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(W - 104, 33);
    ctx.lineTo(W - 42, 33);
    ctx.stroke();

    ctx.restore();
  }

  function drawMedallionSeal(ctx, cx, cy, orbR, record) {
    // Anel ornamental externo em estilo selo acadêmico dourado
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, orbR + 16, 0, Math.PI * 2);
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.36)';
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(cx, cy, orbR + 9, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.58)';
    ctx.stroke();

    // 12 marcações radiais e 4 losangos cardeais no selo
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      if (i % 3 === 0) {
        const dx = cx + cos * (orbR + 16);
        const dy = cy + sin * (orbR + 16);
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.moveTo(dx, dy - 4);
        ctx.lineTo(dx + 4, dy);
        ctx.lineTo(dx, dy + 4);
        ctx.lineTo(dx - 4, dy);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + cos * (orbR + 9), cy + sin * (orbR + 9));
        ctx.lineTo(cx + cos * (orbR + 15), cy + sin * (orbR + 15));
        ctx.stroke();
      }
    }
    ctx.restore();

    // Orbe líquido interno
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, orbR, 0, Math.PI * 2);
    ctx.clip();

    const orbGrad = ctx.createLinearGradient(cx, cy - orbR, cx, cy + orbR);
    orbGrad.addColorStop(0, '#0F254E');
    orbGrad.addColorStop(1, '#091530');
    ctx.fillStyle = orbGrad;
    ctx.fillRect(cx - orbR, cy - orbR, orbR * 2, orbR * 2);

    const fillRatio = Math.max(0.12, Math.min(1, record.notaNum / 10));
    const waveTopY = cy + orbR - fillRatio * orbR * 1.65;
    ctx.beginPath();
    ctx.moveTo(cx - orbR - 10, waveTopY);
    ctx.bezierCurveTo(
      cx - orbR * 0.35,
      waveTopY - 14,
      cx + orbR * 0.35,
      waveTopY + 14,
      cx + orbR + 10,
      waveTopY
    );
    ctx.lineTo(cx + orbR + 10, cy + orbR + 10);
    ctx.lineTo(cx - orbR - 10, cy + orbR + 10);
    ctx.closePath();
    const waveGrad = ctx.createLinearGradient(0, waveTopY, 0, cy + orbR);
    waveGrad.addColorStop(0, 'rgba(245, 158, 11, 0.45)');
    waveGrad.addColorStop(1, 'rgba(6, 182, 212, 0.35)');
    ctx.fillStyle = waveGrad;
    ctx.fill();

    // Reflexo vítreo sutil no topo do medalhão
    ctx.beginPath();
    ctx.arc(cx, cy, orbR - 8, Math.PI * 1.18, Math.PI * 1.82);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    const ringGrad = ctx.createLinearGradient(cx - orbR, cy - orbR, cx + orbR, cy + orbR);
    ringGrad.addColorStop(0, '#FDE68A');
    ringGrad.addColorStop(0.5, '#F59E0B');
    ringGrad.addColorStop(1, '#B45309');

    ctx.beginPath();
    ctx.arc(cx, cy, orbR, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = ringGrad;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('NOTA FINAL', cx, cy - 36);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 56px "Cinzel", Georgia, serif';
    ctx.fillText(record.nota, cx, cy + 20);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('de 10,0 pontos', cx, cy + 52);
  }

  async function generateCardJpg(disc, studentName, record) {
    if (!record || record.pending) {
      throw new Error('Cartão oficial disponível após a conclusão da atividade.');
    }

    if (document.fonts && document.fonts.ready) {
      try {
        await document.fonts.ready;
      } catch {}
    }

    const W = 1080;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const SUBJECT_FONT = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    const HEADLINE_FONT = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    const NAME_FONT = '700 42px "Cinzel", Georgia, serif';
    const FEEDBACK_FONT = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
    const VERSE_FONT = 'italic 22px "Cinzel", Georgia, serif';

    const tier = getTierMeta(record.notaNum);

    ctx.font = SUBJECT_FONT;
    const subjectLines = wrapCanvasText(ctx, (disc.cardSubjectLine || '').toUpperCase(), W - 200);

    ctx.font = HEADLINE_FONT;
    const headlineLines = wrapCanvasText(ctx, tier.headline, W - 200);

    ctx.font = NAME_FONT;
    const nameLines = wrapCanvasText(ctx, studentName, W - 180);

    ctx.font = FEEDBACK_FONT;
    const feedbackLines = wrapCanvasText(ctx, record.feedback, W - 224);

    ctx.font = VERSE_FONT;
    const verseLines = wrapCanvasText(ctx, disc.verseText, W - 220);

    // Cálculo exato top-down para evitar qualquer sobreposição ou corte
    const headerH = 216;
    const bandH = headerH + 60;
    const cardTop = 154;
    const subjectLineH = 30;
    const headlineLineH = 28;
    const nameLineH = 52;
    const orbR = 96;
    const orbOuterPad = 18;
    const boxH = 118;
    const feedbackLineH = 36;
    const verseLineH = 32;

    let layoutY = cardTop + 56;
    const subjectStartY = layoutY;
    layoutY += Math.max(1, subjectLines.length) * subjectLineH;

    layoutY += 14;
    const badgeY = layoutY;

    layoutY += 48;
    const headlineStartY = layoutY;
    layoutY += Math.max(1, headlineLines.length) * headlineLineH;

    layoutY += 26;
    const nameStartY = layoutY;
    layoutY += Math.max(1, nameLines.length) * nameLineH;

    const orbY = (layoutY - nameLineH) + 38 + orbR + orbOuterPad;
    const metricsTop = orbY + orbR + orbOuterPad + 28;
    const fbTop = metricsTop + boxH + 28;
    const feedbackBoxH = 148 + Math.max(1, feedbackLines.length) * feedbackLineH;
    const verseStartY = fbTop + feedbackBoxH + 46;
    const verseRefY = verseStartY + Math.max(1, verseLines.length) * verseLineH + 6;
    const H = verseRefY + 46 + 44;

    canvas.width = W;
    canvas.height = H;

    // Fundo Editorial Claro com Moldura Navy
    ctx.fillStyle = '#EEF3FA';
    ctx.fillRect(0, 0, W, H);

    // Faixa superior Geométrica (Navy + Dourado + Ciano)
    const topGrad = ctx.createLinearGradient(0, 0, W, headerH);
    topGrad.addColorStop(0, '#091530');
    topGrad.addColorStop(0.55, '#122854');
    topGrad.addColorStop(1, '#0B3554');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, bandH);

    drawTopBandAccents(ctx, W, bandH);

    // Cabeçalho Institucional
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('SEMINÁRIO TEOLÓGICO IBADI • EDIÇÃO 2026', W / 2, 74);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Curso Básico em Teologia • Boletim Oficial de Aproveitamento', W / 2, 112);

    // Filete dourado sutil com losango central abaixo do cabeçalho
    const ruleGrad = ctx.createLinearGradient(W / 2 - 140, 132, W / 2 + 140, 132);
    ruleGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
    ruleGrad.addColorStop(0.5, 'rgba(253, 230, 138, 0.72)');
    ruleGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.strokeStyle = ruleGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 140, 132);
    ctx.lineTo(W / 2 + 140, 132);
    ctx.stroke();

    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.moveTo(W / 2, 127);
    ctx.lineTo(W / 2 + 5, 132);
    ctx.lineTo(W / 2, 137);
    ctx.lineTo(W / 2 - 5, 132);
    ctx.closePath();
    ctx.fill();

    // Cartão Principal Branco Elevado
    const cardH = H - cardTop - 44;
    ctx.save();
    ctx.shadowColor = 'rgba(11, 27, 59, 0.14)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    drawRoundRect(ctx, 46, cardTop, W - 92, cardH, 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    drawRoundRect(ctx, 46, cardTop, W - 92, cardH, 34);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.28)';
    ctx.stroke();

    // Disciplina (com quebra automática)
    ctx.fillStyle = '#0891B2';
    ctx.font = SUBJECT_FONT;
    let y = subjectStartY;
    subjectLines.forEach(line => {
      ctx.fillText(line, W / 2, y);
      y += subjectLineH;
    });

    // Badge de Status
    ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    const badgeTextW = ctx.measureText(tier.badge).width;
    const badgeW = Math.min(W - 160, badgeTextW + 58);
    drawRoundRect(ctx, (W - badgeW) / 2, badgeY - 24, badgeW, 38, 19);
    ctx.fillStyle = tier.badgeBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = tier.badgeBorder;
    ctx.stroke();
    ctx.fillStyle = tier.badgeText;
    ctx.fillText(tier.badge, W / 2, badgeY + 1);

    // Mensagem de destaque
    ctx.fillStyle = '#475569';
    ctx.font = HEADLINE_FONT;
    y = headlineStartY;
    headlineLines.forEach(hl => {
      ctx.fillText(hl, W / 2, y);
      y += headlineLineH;
    });

    // Nome do(a) aluno(a)
    ctx.fillStyle = '#0B1B3B';
    ctx.font = NAME_FONT;
    y = nameStartY;
    nameLines.forEach(nl => {
      ctx.fillText(nl, W / 2, y, W - 140);
      y += nameLineH;
    });

    // Medalhão da Nota com Selo Ornamental e Onda Líquida
    drawMedallionSeal(ctx, W / 2, orbY, orbR, record);

    // Grade de Critérios com mini barras horizontais de progresso
    const metrics = Array.isArray(record.metrics) ? record.metrics : [];
    const cols = Math.max(1, metrics.length);
    const boxGap = 16;
    const totalRowW = W - 168;
    const boxW = (totalRowW - boxGap * (cols - 1)) / cols;

    metrics.forEach((m, idx) => {
      const bx = 84 + idx * (boxW + boxGap);
      drawRoundRect(ctx, bx, metricsTop, boxW, boxH, 18);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(String(m.label || '').toUpperCase(), bx + boxW / 2, metricsTop + 28, boxW - 24);

      const isCyan = m.highlight === 'cyan';
      ctx.fillStyle = isCyan ? '#0891B2' : '#D97706';
      ctx.font = '700 28px "Cinzel", Georgia, serif';
      ctx.fillText(String(m.value ?? ''), bx + boxW / 2, metricsTop + 62, boxW - 24);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(String(m.sub ?? ''), bx + boxW / 2, metricsTop + 86, boxW - 24);

      if (typeof m.max === 'number' && typeof m.score === 'number' && m.max > 0) {
        const barX = bx + 22;
        const barY = metricsTop + 98;
        const barW = Math.max(24, boxW - 44);
        const barH = 6;
        const ratio = Math.max(0, Math.min(1, m.score / m.max));
        const fillW = ratio > 0 ? Math.max(6, barW * ratio) : 0;

        drawRoundRect(ctx, barX, barY, barW, barH, 3);
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();

        if (fillW > 0) {
          const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
          if (isCyan) {
            barGrad.addColorStop(0, '#06B6D4');
            barGrad.addColorStop(1, '#0891B2');
          } else {
            barGrad.addColorStop(0, '#F59E0B');
            barGrad.addColorStop(1, '#D97706');
          }
          drawRoundRect(ctx, barX, barY, fillW, barH, 3);
          ctx.fillStyle = barGrad;
          ctx.fill();
        }
      }
    });

    // Parecer do Professor
    drawRoundRect(ctx, 84, fbTop, W - 168, feedbackBoxH, 22);
    ctx.fillStyle = '#FFFDF7';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.38)';
    ctx.stroke();

    // Faixa dourada lateral
    drawRoundRect(ctx, 84, fbTop + 18, 6, feedbackBoxH - 36, 3);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#B45309';
    ctx.font = '700 20px "Cinzel", Georgia, serif';
    ctx.fillText('PARECER DO PROFESSOR', 114, fbTop + 44);

    ctx.fillStyle = '#1E293B';
    ctx.font = FEEDBACK_FONT;
    let fbY = fbTop + 86;
    feedbackLines.forEach(line => {
      ctx.fillText(line, 114, fbY);
      fbY += feedbackLineH;
    });

    ctx.fillStyle = '#64748B';
    ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Avaliado e assinado por:', 114, fbTop + feedbackBoxH - 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0B1B3B';
    ctx.font = '700 19px "Cinzel", Georgia, serif';
    ctx.fillText('Prof. Pb. Fabiano Rodrigues', W - 114, fbTop + feedbackBoxH - 24);

    // Versículo Bíblico
    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.font = VERSE_FONT;
    let verseY = verseStartY;
    verseLines.forEach(vl => {
      ctx.fillText(vl, W / 2, verseY);
      verseY += verseLineH;
    });

    ctx.fillStyle = '#B45309';
    ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(String(disc.verseRef || ''), W / 2, verseRefY);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.93);
    const blob = await new Promise(resolve =>
      canvas.toBlob(b => resolve(b), 'image/jpeg', 0.93)
    );
    const slug = globalNS.Crypto.normalizeStr(studentName).replace(/\s+/g, '_');
    const filename = `cartao_ibadi_${disc.id}_${slug}.jpg`;

    return { dataUrl, blob, filename };
  }

  globalNS.CardGenerator = {
    generateCardJpg
  };
})();
