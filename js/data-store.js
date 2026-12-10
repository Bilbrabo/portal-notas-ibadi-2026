(() => {
  'use strict';

  const globalNS = (window.IBADI = window.IBADI || {});

  // Para migrar para Google Planilhas no futuro, altere mode para 'api' e preencha apiEndpoint.
  const STORE_CONFIG = {
    mode: 'vault',
    apiEndpoint: ''
  };

  function getDisciplines() {
    if (window.IBADI_VAULT?.disciplines) {
      return window.IBADI_VAULT.disciplines;
    }
    return {
      bibliologia: {
        id: 'bibliologia',
        shortTitle: 'Bibliologia',
        headerMain: 'Bibliologia: Manuscritos de Qumran',
        headerSub: 'Trabalho de Pesquisa • Prof. Pb. Fabiano Rodrigues',
        cardSubjectLine: 'Disciplina: Bibliologia — Os Manuscritos de Qumran',
        verseText: '“Seca-se a erva, e cai a flor, porém a palavra de nosso Deus subsiste eternamente.”',
        verseRef: '— Isaías 40:8'
      },
      historicos: {
        id: 'historicos',
        shortTitle: 'Livros Históricos',
        headerMain: 'Livros Históricos do Antigo Testamento',
        headerSub: 'Avaliação Geral (Josué a Ester) • Prof. Pb. Fabiano Rodrigues',
        cardSubjectLine: 'Disciplina: Livros Históricos do Antigo Testamento — Avaliação Geral',
        verseText: '“Sede fortes e corajosos; não temais, nem vos espanteis... porque o Senhor, vosso Deus, é o que vai convosco.”',
        verseRef: '— Deuteronômio 31:6 / Josué 1:9'
      }
    };
  }

  async function authenticate(envKey, typedName, pin) {
    if (STORE_CONFIG.mode === 'api' && STORE_CONFIG.apiEndpoint) {
      const response = await fetch(STORE_CONFIG.apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ envKey, name: typedName, pin })
      });
      if (!response.ok) {
        throw new Error('Não foi possível conectar ao servidor de notas.');
      }
      const data = await response.json();
      if (!data.ok || !data.student) return null;
      return { student: data.student, defaultEnvKey: envKey };
    }

    const vault = window.IBADI_VAULT;
    const student = await globalNS.Crypto.unlockFromVault(vault, typedName, pin);
    if (!student) return null;
    return { student, defaultEnvKey: envKey };
  }

  globalNS.DataStore = {
    getDisciplines,
    authenticate
  };
})();
