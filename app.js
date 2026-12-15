import { createDivida, createPagamento, deletePagamento, fetchAllData, importDemoDividasFromCSV } from './api.js';
import { getApiUrl, setApiUrl, STORAGE_KEYS } from './config.js';
import { setStoreData, store } from './store.js';
import { renderAll, renderExtratoModal, showToast } from './ui.js';
import { exportDividasCSV, formatBRL, nextSequentialId, parseBRL, parseCSV, toISODateInput } from './utils.js';

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEYS.THEME, theme);
  const sun = document.getElementById('icon-sun');
  const moon = document.getElementById('icon-moon');
  if (theme === 'dark') {
    sun.classList.remove('hidden');
    moon.classList.add('hidden');
  } else {
    sun.classList.add('hidden');
    moon.classList.remove('hidden');
  }
}

async function syncData(silent = false) {
  const syncBtn = document.getElementById('btn-sync');
  syncBtn.classList.add('spinning');
  store.loading = true;
  try {
    const res = await fetchAllData();
    setStoreData(res.dividas, res.pagamentos);
    renderAll();
    if (!silent) showToast('Dados atualizados!', 'success');
  } catch (err) {
    showToast(err.message || 'Falha ao carregar dados.', 'error');
  } finally {
    store.loading = false;
    syncBtn.classList.remove('spinning');
  }
}

function openNewDividaModal() {
  document.getElementById('form-divida').reset();
  document.getElementById('div-data').value = toISODateInput();
  document.getElementById('preview-next-div-id').textContent =
    nextSequentialId(store.dividas, 'idDivida', 'DIV');
  openModal('modal-divida');
  document.getElementById('div-fornecedor').focus();
}

function openPagamentoModal(idDivida) {
  const divida = store.dividas.find((d) => d.idDivida === idDivida);
  if (!divida || divida.saldoDevedor <= 0) return;

  store.selectedDividaId = idDivida;
  document.getElementById('form-pagamento').reset();
  document.getElementById('pag-divida-id').value = idDivida;
  document.getElementById('pag-fornecedor-label').textContent = divida.fornecedor;
  document.getElementById('pag-id-badge').textContent = divida.idDivida;
  document.getElementById('pag-desc-label').textContent = divida.descricao;
  document.getElementById('pag-saldo-label').textContent = formatBRL(divida.saldoDevedor);
  document.getElementById('pag-data').value = toISODateInput();
  document.getElementById('pag-forma').value = 'Carteira/Dinheiro';
  document.getElementById('preview-next-pag-id').textContent =
    nextSequentialId(store.pagamentos, 'idPagamento', 'PAG');

  const alertBox = document.getElementById('pag-security-alert');
  alertBox.classList.add('hidden');
  document.getElementById('btn-submit-pagamento').disabled = false;

  openModal('modal-pagamento');
  document.getElementById('pag-valor').focus();
}

function validatePagamentoValor() {
  const divida = store.dividas.find((d) => d.idDivida === store.selectedDividaId);
  if (!divida) return false;

  const val = parseFloat(document.getElementById('pag-valor').value);
  const alertBox = document.getElementById('pag-security-alert');
  const submitBtn = document.getElementById('btn-submit-pagamento');

  if (Number.isNaN(val) || val <= 0) {
    alertBox.textContent = 'O valor pago deve ser maior que zero.';
    alertBox.classList.remove('hidden');
    submitBtn.disabled = true;
    return false;
  }

  if (val > divida.saldoDevedor + 0.001) {
    alertBox.textContent = `Trava de Segurança: o valor (${formatBRL(val)}) excede o saldo devedor atual (${formatBRL(divida.saldoDevedor)}).`;
    alertBox.classList.remove('hidden');
    submitBtn.disabled = true;
    return false;
  }

  alertBox.classList.add('hidden');
  submitBtn.disabled = false;
  return true;
}

function bindEvents() {
  // Tema
  document.getElementById('btn-theme').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Sync
  document.getElementById('btn-sync').addEventListener('click', () => syncData(false));

  // Configurações
  const openSettings = () => {
    document.getElementById('cfg-api-url').value = getApiUrl();
    openModal('modal-settings');
  };
  document.getElementById('btn-settings').addEventListener('click', openSettings);
  document.getElementById('btn-connection-badge').addEventListener('click', openSettings);

  document.getElementById('btn-save-api-url').addEventListener('click', async () => {
    const url = document.getElementById('cfg-api-url').value.trim();
    setApiUrl(url);
    closeModal('modal-settings');
    await syncData(false);
  });

  document.getElementById('btn-use-demo').addEventListener('click', async () => {
    setApiUrl('');
    document.getElementById('cfg-api-url').value = '';
    closeModal('modal-settings');
    await syncData(false);
  });

  // Importar CSV
  document.getElementById('input-import-csv').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseCSV(text);
      if (rows.length < 2) throw new Error('Arquivo CSV vazio ou inválido.');

      const imported = [];
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const id = (r[0] || '').trim();
        if (!id) continue;
        imported.push({
          idDivida: id,
          fornecedor: (r[1] || '').trim(),
          descricao: (r[2] || '').trim(),
          dataCompra: (r[3] || '').trim(),
          valorTotal: parseBRL(r[4])
        });
      }

      if (imported.length === 0) throw new Error('Nenhuma dívida válida encontrada no CSV.');
      setApiUrl('');
      const res = importDemoDividasFromCSV(imported);
      setStoreData(res.dividas, res.pagamentos);
      renderAll();
      closeModal('modal-settings');
      showToast(`${imported.length} dívida(s) importada(s) do CSV!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  // Exportar CSV
  document.getElementById('btn-export-csv').addEventListener('click', () => {
    const csv = exportDividasCSV(store.dividas);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Controle Pagamentos Fornecedores.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV exportado com sucesso!', 'success');
  });

  // Busca & Filtros
  document.getElementById('search-input').addEventListener('input', (e) => {
    store.searchQuery = e.target.value;
    renderAll();
  });

  document.querySelectorAll('.pill[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pill[data-filter]').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      store.filterStatus = btn.dataset.filter;
      renderAll();
    });
  });

  // Botões Nova Dívida
  document.getElementById('btn-new-divida').addEventListener('click', openNewDividaModal);
  document.getElementById('btn-fab-new').addEventListener('click', openNewDividaModal);

  // Fechar Modais
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
    }
  });

  // Ações nos cards de Dívida
  document.getElementById('debts-container').addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;

    if (action === 'pagar') {
      openPagamentoModal(id);
    } else if (action === 'extrato') {
      store.selectedDividaId = id;
      renderExtratoModal(id);
      openModal('modal-extrato');
    }
  });

  // Ações dentro do Modal Extrato
  document.getElementById('extrato-body').addEventListener('click', async (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const { action, id, pagId } = target.dataset;

    if (action === 'pagar-from-ext') {
      closeModal('modal-extrato');
      openPagamentoModal(id);
    } else if (action === 'delete-pag') {
      if (!confirm(`Deseja realmente excluir o pagamento ${pagId}? O saldo devedor será recalculado.`)) {
        return;
      }
      try {
        target.disabled = true;
        const res = await deletePagamento(pagId);
        setStoreData(res.dividas, res.pagamentos);
        renderAll();
        renderExtratoModal(store.selectedDividaId);
        showToast(`Pagamento ${pagId} excluído.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
        target.disabled = false;
      }
    }
  });

  // Submit Nova Dívida
  document.getElementById('form-divida').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-submit-divida');
    btn.disabled = true;
    btn.textContent = 'Salvando...';

    try {
      const res = await createDivida({
        fornecedor: document.getElementById('div-fornecedor').value,
        descricao: document.getElementById('div-descricao').value,
        dataCompra: document.getElementById('div-data').value,
        valorTotal: document.getElementById('div-valor').value
      });
      setStoreData(res.dividas, res.pagamentos);
      renderAll();
      closeModal('modal-divida');
      showToast(`Dívida ${res.createdId} cadastrada com sucesso!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Salvar Dívida';
    }
  });

  // Validação ao vivo & Submit Pagamento Parcial
  document.getElementById('pag-valor').addEventListener('input', validatePagamentoValor);
  document.getElementById('btn-fill-full-balance').addEventListener('click', () => {
    const divida = store.dividas.find((d) => d.idDivida === store.selectedDividaId);
    if (!divida) return;
    document.getElementById('pag-valor').value = divida.saldoDevedor.toFixed(2);
    validatePagamentoValor();
  });

  document.getElementById('form-pagamento').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validatePagamentoValor()) return;

    const btn = document.getElementById('btn-submit-pagamento');
    btn.disabled = true;
    btn.textContent = 'Registrando...';

    try {
      const res = await createPagamento({
        idDivida: document.getElementById('pag-divida-id').value,
        dataPagamento: document.getElementById('pag-data').value,
        valorPago: document.getElementById('pag-valor').value,
        formaPagamento: document.getElementById('pag-forma').value,
        observacao: document.getElementById('pag-obs').value
      });
      setStoreData(res.dividas, res.pagamentos);
      renderAll();
      closeModal('modal-pagamento');
      showToast(`Pagamento ${res.createdId} registrado!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Confirmar Pagamento';
    }
  });
}

// Init
(function init() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  applyTheme(savedTheme);
  bindEvents();
  syncData(true);
})();
