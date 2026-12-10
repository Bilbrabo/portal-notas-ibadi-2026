#!/usr/bin/env node
/**
 * Gera o cofre criptografado (data/vault.js) e o painel local do professor
 * (private/painel-professor.html) a partir de private/students-source.json.
 *
 * Uso: node tools/build-vault.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const SOURCE_PATH = path.join(ROOT_DIR, 'private', 'students-source.json');
const VAULT_PATH = path.join(ROOT_DIR, 'data', 'vault.js');
const TEACHER_PANEL_PATH = path.join(ROOT_DIR, 'private', 'painel-professor.html');

const PBKDF2_ITERATIONS = 150000;
const subtle = globalThis.crypto?.subtle;

if (!subtle) {
  console.error('Erro: Web Crypto API (globalThis.crypto.subtle) não disponível neste ambiente Node.');
  process.exit(1);
}

const enc = new TextEncoder();

function toBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

function randomBytes(length) {
  const arr = new Uint8Array(length);
  globalThis.crypto.getRandomValues(arr);
  return arr;
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const rand = new Uint32Array(1);
    globalThis.crypto.getRandomValues(rand);
    const j = rand[0] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function validateSource(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('JSON inválido.');
  }
  if (!data.disciplines?.bibliologia || !data.disciplines?.historicos) {
    throw new Error('As disciplinas "bibliologia" e "historicos" são obrigatórias.');
  }
  if (!Array.isArray(data.students) || data.students.length === 0) {
    throw new Error('Lista "students" vazia ou ausente.');
  }

  const seenPins = new Set();
  const seenIds = new Set();

  for (const s of data.students) {
    if (!s.id || !s.nome || !Array.isArray(s.aliases)) {
      throw new Error(`Aluno inválido: ${JSON.stringify(s)}`);
    }
    if (seenIds.has(s.id)) {
      throw new Error(`ID duplicado: ${s.id}`);
    }
    seenIds.add(s.id);

    if (!/^\d{4}$/.test(String(s.pin))) {
      throw new Error(`PIN inválido para ${s.nome}: "${s.pin}" (esperado 4 dígitos).`);
    }
    if (seenPins.has(s.pin)) {
      throw new Error(`PIN duplicado (${s.pin}) no aluno ${s.nome}.`);
    }
    seenPins.add(s.pin);

    for (const envKey of ['bibliologia', 'historicos']) {
      const rec = s.records?.[envKey];
      if (!rec) {
        throw new Error(`Registro "${envKey}" ausente para ${s.nome}.`);
      }
      if (typeof rec.pending !== 'boolean') {
        throw new Error(`Campo "pending" deve ser boolean em ${s.nome}.${envKey}.`);
      }
      if (typeof rec.notaNum !== 'number' || rec.notaNum < 0 || rec.notaNum > 10) {
        throw new Error(`"notaNum" fora de 0..10 em ${s.nome}.${envKey}: ${rec.notaNum}`);
      }
      if (!Array.isArray(rec.metrics) || !rec.feedback) {
        throw new Error(`"metrics" ou "feedback" ausente em ${s.nome}.${envKey}.`);
      }
    }
  }
}

function enrichPendingCrossMetrics(student, disciplines) {
  const cloned = structuredClone(student);
  const keys = Object.keys(disciplines);

  for (const envKey of keys) {
    const rec = cloned.records[envKey];
    if (!rec.pending) continue;

    const otherKey = keys.find(k => k !== envKey);
    if (!otherKey) continue;

    const otherDisc = disciplines[otherKey];
    const otherRec = cloned.records[otherKey];
    const alreadyHasOther = rec.metrics.some(
      m => m.label.toLowerCase() === otherDisc.shortTitle.toLowerCase()
    );

    if (!alreadyHasOther) {
      rec.metrics.push({
        label: otherDisc.shortTitle,
        value: otherRec.nota,
        sub: otherRec.pending ? 'pendente' : 'concluído',
        highlight: 'amber'
      });
    }
  }

  return cloned;
}

async function derivePinHmacKey(pin, lookupSalt) {
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const pinBits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: lookupSalt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );

  return subtle.importKey(
    'raw',
    pinBits,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function encryptStudentEntry(student, disciplines, hmacKey) {
  const entrySalt = randomBytes(16);
  const entrySaltB64 = toBase64(entrySalt);
  const iv = randomBytes(12);

  const tagSig = await subtle.sign(
    'HMAC',
    hmacKey,
    enc.encode(`tag:${entrySaltB64}`)
  );

  const aesKeyMaterial = await subtle.sign(
    'HMAC',
    hmacKey,
    enc.encode(`aes:${entrySaltB64}`)
  );

  const aesKey = await subtle.importKey(
    'raw',
    aesKeyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const enriched = enrichPendingCrossMetrics(student, disciplines);
  const payload = {
    id: enriched.id,
    nome: enriched.nome,
    aliases: enriched.aliases,
    records: enriched.records
  };

  const plaintext = enc.encode(JSON.stringify(payload));
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    plaintext
  );

  return {
    salt: entrySaltB64,
    iv: toBase64(iv),
    tag: toBase64(tagSig),
    ct: toBase64(ciphertext)
  };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildTeacherPanelHtml(source) {
  const bibStudents = source.students.map(s => ({
    nome: s.nome,
    pin: s.pin,
    pending: s.records.bibliologia.pending,
    nota: s.records.bibliologia.nota,
    detalhe: s.records.bibliologia.data
  }));

  const histStudents = source.students.map(s => ({
    nome: s.nome,
    pin: s.pin,
    pending: s.records.historicos.pending,
    nota: s.records.historicos.nota,
    detalhe: s.records.historicos.metrics[0]?.value || s.records.historicos.data
  }));

  const payloadJson = JSON.stringify({
    bibliologia: bibStudents,
    historicos: histStudents
  });

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>IBADI • Painel Local do Professor (NÃO PUBLICAR)</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      background: #0b1b3b;
      color: #f8fafc;
      padding: 24px 16px;
    }
    .wrap {
      max-width: 820px;
      margin: 0 auto;
      background: #10244d;
      border: 1px solid rgba(245, 158, 11, 0.35);
      border-radius: 20px;
      padding: 24px;
      box-shadow: 0 24px 50px rgba(0, 0, 0, 0.45);
    }
    .warn {
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.45);
      color: #fde68a;
      padding: 10px 14px;
      border-radius: 12px;
      font-size: 13px;
      margin-bottom: 18px;
    }
    h1 { margin: 0 0 6px; font-size: 22px; color: #fde68a; }
    p.sub { margin: 0 0 18px; color: #cbd5e1; font-size: 14px; }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
    }
    .tabs { display: flex; gap: 8px; flex-wrap: wrap; }
    button {
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: #0b1b3b;
      color: #e2e8f0;
      padding: 9px 14px;
      border-radius: 10px;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }
    button.active {
      background: #f59e0b;
      color: #0b1b3b;
      border-color: #f59e0b;
    }
    button.copy-btn {
      background: rgba(6, 182, 212, 0.2);
      border-color: #06b6d4;
      color: #67e8f9;
    }
    input.search {
      width: 100%;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1px solid rgba(148, 163, 184, 0.3);
      background: #08132b;
      color: #fff;
      font-size: 14px;
      margin-bottom: 14px;
    }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { padding: 10px 12px; border-bottom: 1px solid rgba(148, 163, 184, 0.16); text-align: left; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #94a3b8; }
    td.pin { font-family: ui-monospace, monospace; font-weight: 700; color: #67e8f9; font-size: 15px; }
    td.score { text-align: right; font-weight: 700; color: #fbbf24; }
    td.score.pending { color: #94a3b8; font-weight: 500; }
    .toast { font-size: 13px; color: #6ee7b7; margin-bottom: 10px; min-height: 18px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="warn">
      🔒 <strong>Uso exclusivo do Professor (arquivo local em <code>private/</code>):</strong> este arquivo está no <code>.gitignore</code> e não deve ser publicado no GitHub Pages.
    </div>
    <h1>IBADI 2026 • Controle de PINs e Notas</h1>
    <p class="sub">Prof. Pb. Fabiano Rodrigues — ${escapeHtml(String(source.students.length))} alunos cadastrados.</p>

    <div class="toolbar">
      <div class="tabs">
        <button type="button" id="tabBib" class="active">Bibliologia (${bibStudents.length})</button>
        <button type="button" id="tabHist">Livros Históricos (${histStudents.length})</button>
      </div>
      <button type="button" id="copyBtn" class="copy-btn">📋 Copiar Lista Completa (WhatsApp)</button>
    </div>

    <div class="toast" id="toast"></div>
    <input type="search" id="searchInput" class="search" placeholder="Filtrar por nome do aluno..." />

    <table>
      <thead>
        <tr>
          <th>Aluno(a)</th>
          <th>PIN</th>
          <th style="text-align:right">Nota / Status</th>
        </tr>
      </thead>
      <tbody id="tbody"></tbody>
    </table>
  </div>

  <script>
    const DATA = ${payloadJson};
    let currentTab = 'bibliologia';
    const tbody = document.getElementById('tbody');
    const searchInput = document.getElementById('searchInput');
    const tabBib = document.getElementById('tabBib');
    const tabHist = document.getElementById('tabHist');
    const copyBtn = document.getElementById('copyBtn');
    const toast = document.getElementById('toast');

    function render() {
      const q = searchInput.value.trim().toLowerCase();
      const list = DATA[currentTab].filter(s => s.nome.toLowerCase().includes(q));
      tbody.innerHTML = list.map(s => {
        const cls = s.pending ? 'score pending' : 'score';
        const label = s.pending ? 'Aguardando' : (s.nota + ' (' + s.detalhe + ')');
        return '<tr><td>' + s.nome + '</td><td class="pin">' + s.pin + '</td><td class="' + cls + '">' + label + '</td></tr>';
      }).join('');
    }

    tabBib.addEventListener('click', () => {
      currentTab = 'bibliologia';
      tabBib.classList.add('active');
      tabHist.classList.remove('active');
      render();
    });

    tabHist.addEventListener('click', () => {
      currentTab = 'historicos';
      tabHist.classList.add('active');
      tabBib.classList.remove('active');
      render();
    });

    searchInput.addEventListener('input', render);

    copyBtn.addEventListener('click', async () => {
      const bibLines = DATA.bibliologia
        .map(s => '• ' + s.nome + ' — PIN: ' + s.pin + ' (' + (s.pending ? 'Aguardando envio' : 'Nota: ' + s.nota) + ')')
        .join('\\n');
      const histLines = DATA.historicos
        .map(s => '• ' + s.nome + ' — PIN: ' + s.pin + ' (' + (s.pending ? 'Aguardando avaliação' : 'Nota: ' + s.nota) + ')')
        .join('\\n');
      const fullText = '=== SEMINÁRIO TEOLÓGICO IBADI — PINS 2026 ===\\n\\n[1] BIBLIOLOGIA (Manuscritos de Qumran)\\n' + bibLines + '\\n\\n[2] LIVROS HISTÓRICOS DO AT\\n' + histLines;

      let copied = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(fullText);
          copied = true;
        } catch {}
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = fullText;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try { copied = document.execCommand('copy'); } catch {}
        document.body.removeChild(ta);
      }
      toast.textContent = copied
        ? '✅ Lista completa copiada para a área de transferência!'
        : '⚠️ Não foi possível copiar automaticamente.';
    });

    render();
  </script>
</body>
</html>
`;
}

async function main() {
  const raw = fs.readFileSync(SOURCE_PATH, 'utf8');
  const source = JSON.parse(raw);

  validateSource(source);

  const lookupSalt = randomBytes(16);
  const entries = [];

  for (const student of source.students) {
    const hmacKey = await derivePinHmacKey(student.pin, lookupSalt);
    const entry = await encryptStudentEntry(student, source.disciplines, hmacKey);
    entries.push(entry);
  }

  shuffleInPlace(entries);

  const vaultPayload = {
    version: 1,
    iterations: PBKDF2_ITERATIONS,
    lookupSalt: toBase64(lookupSalt),
    disciplines: source.disciplines,
    entries
  };

  fs.mkdirSync(path.dirname(VAULT_PATH), { recursive: true });
  const vaultFileContent =
    '// Arquivo gerado automaticamente por tools/build-vault.mjs. Não editar manualmente.\n' +
    `window.IBADI_VAULT = ${JSON.stringify(vaultPayload, null, 2)};\n`;
  fs.writeFileSync(VAULT_PATH, vaultFileContent, 'utf8');

  fs.mkdirSync(path.dirname(TEACHER_PANEL_PATH), { recursive: true });
  fs.writeFileSync(TEACHER_PANEL_PATH, buildTeacherPanelHtml(source), 'utf8');

  console.log(`✔ Cofre gerado com sucesso: ${path.relative(ROOT_DIR, VAULT_PATH)} (${entries.length} registros criptografados)`);
  console.log(`✔ Painel local gerado: ${path.relative(ROOT_DIR, TEACHER_PANEL_PATH)}`);
}

main().catch(err => {
  console.error('Erro ao gerar cofre:', err);
  process.exit(1);
});
