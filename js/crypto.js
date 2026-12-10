(() => {
  'use strict';

  const globalNS = (window.IBADI = window.IBADI || {});
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const STOPWORDS = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);

  function normalizeStr(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tokenize(str) {
    return normalizeStr(str).split(' ').filter(Boolean);
  }

  function matchesStudentName(typedName, student) {
    const normalizedInput = normalizeStr(typedName);
    if (!normalizedInput) return false;

    const rawTokens = normalizedInput.split(' ').filter(Boolean);
    const meaningfulTokens = rawTokens.filter(
      token => token.length >= 2 && !STOPWORDS.has(token)
    );

    if (meaningfulTokens.length === 0) {
      return false;
    }

    const candidates = [student.nome, ...(student.aliases || [])];

    for (const candidate of candidates) {
      const normalizedCandidate = normalizeStr(candidate);
      if (normalizedCandidate === normalizedInput) {
        return true;
      }

      const candidateTokens = tokenize(candidate);
      const allMatch = meaningfulTokens.every(inputToken =>
        candidateTokens.some(
          cToken => cToken === inputToken || cToken.startsWith(inputToken)
        )
      );
      if (allMatch) {
        return true;
      }
    }

    return false;
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  function bytesToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  async function derivePinHmacKey(pin, lookupSaltBytes, iterations) {
    const subtle = window.crypto?.subtle;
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
        salt: lookupSaltBytes,
        iterations,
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

  async function unlockFromVault(vault, typedName, pin) {
    if (!window.crypto?.subtle) {
      throw new Error(
        'Seu navegador requer conexão segura (HTTPS ou localhost) para validar seu PIN com segurança.'
      );
    }
    if (!vault || !Array.isArray(vault.entries)) {
      throw new Error('Base de dados do portal não encontrada.');
    }

    const subtle = window.crypto.subtle;
    const lookupSaltBytes = base64ToBytes(vault.lookupSalt);
    const hmacKey = await derivePinHmacKey(
      pin,
      lookupSaltBytes,
      vault.iterations || 150000
    );

    for (const entry of vault.entries) {
      const expectedTagBuf = await subtle.sign(
        'HMAC',
        hmacKey,
        enc.encode(`tag:${entry.salt}`)
      );
      const expectedTagB64 = bytesToBase64(expectedTagBuf);

      if (expectedTagB64 !== entry.tag) continue;

      const aesKeyBuf = await subtle.sign(
        'HMAC',
        hmacKey,
        enc.encode(`aes:${entry.salt}`)
      );
      const aesKey = await subtle.importKey(
        'raw',
        aesKeyBuf,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );

      const plaintextBuf = await subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToBytes(entry.iv) },
        aesKey,
        base64ToBytes(entry.ct)
      );

      const student = JSON.parse(dec.decode(plaintextBuf));
      if (!matchesStudentName(typedName, student)) {
        return null;
      }
      return student;
    }

    return null;
  }

  globalNS.Crypto = {
    normalizeStr,
    matchesStudentName,
    unlockFromVault
  };
})();
