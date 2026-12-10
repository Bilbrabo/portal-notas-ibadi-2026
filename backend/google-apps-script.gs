/**
 * Seminário Teológico IBADI — Template Opcional de Backend (Google Apps Script)
 *
 * Caso deseje no futuro gerenciar as notas diretamente por uma Planilha Google
 * sem precisar gerar o cofre estático:
 * 1. Crie uma Planilha Google com abas: "Alunos", "Bibliologia" e "Historicos".
 * 2. Abra Extensões -> Apps Script e cole este código.
 * 3. Implante como "App da Web" (Executar como: Eu | Quem pode acessar: Qualquer pessoa).
 * 4. Em js/data-store.js, altere STORE_CONFIG.mode para 'api' e preencha apiEndpoint.
 */

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const typedName = normalizeStr_(body.name || '');
    const pin = String(body.pin || '').trim();

    if (!typedName || !/^\d{4}$/.test(pin)) {
      return jsonResponse_({ ok: false, error: 'Dados inválidos.' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const alunosSheet = ss.getSheetByName('Alunos');
    const bibSheet = ss.getSheetByName('Bibliologia');
    const histSheet = ss.getSheetByName('Historicos');

    const alunos = sheetToObjects_(alunosSheet);
    const matched = alunos.find(function (row) {
      return String(row.pin).trim() === pin && matchesName_(typedName, row.nome, row.aliases);
    });

    if (!matched) {
      return jsonResponse_({ ok: false, error: 'Aluno não encontrado.' });
    }

    const bibRow = sheetToObjects_(bibSheet).find(r => r.id === matched.id);
    const histRow = sheetToObjects_(histSheet).find(r => r.id === matched.id);

    const student = {
      id: matched.id,
      nome: matched.nome,
      aliases: String(matched.aliases || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
      records: {
        bibliologia: parseRecordRow_(bibRow),
        historicos: parseRecordRow_(histRow)
      }
    };

    return jsonResponse_({ ok: true, student: student });
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Erro interno ao consultar.' });
  }
}

function parseRecordRow_(row) {
  if (!row) {
    return {
      pending: true,
      data: 'Aguardando envio',
      nota: '—',
      notaNum: 0,
      metrics: [{ label: 'Situação', value: 'Pendente', sub: 'não entregue', highlight: 'cyan' }],
      feedback: 'Registro ainda não lançado.'
    };
  }
  return {
    pending: String(row.pending).toLowerCase() === 'true',
    data: String(row.data || ''),
    nota: String(row.nota || '—'),
    notaNum: Number(row.notaNum || 0),
    metrics: JSON.parse(row.metricsJson || '[]'),
    feedback: String(row.feedback || '')
  };
}

function sheetToObjects_(sheet) {
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1).map(function (row) {
    const obj = {};
    headers.forEach(function (h, i) {
      obj[h] = row[i];
    });
    return obj;
  });
}

function normalizeStr_(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesName_(typed, fullName, aliasesCsv) {
  const tokens = typed.split(' ').filter(t => t.length >= 2);
  if (!tokens.length) return false;
  const candidates = [fullName].concat(String(aliasesCsv || '').split(','));
  return candidates.some(function (cand) {
    const cTokens = normalizeStr_(cand).split(' ').filter(Boolean);
    return tokens.every(t => cTokens.some(ct => ct.indexOf(t) === 0));
  });
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
