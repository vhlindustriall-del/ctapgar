import { isOnlineMode } from './config.js';
import { getDashboardSummary, getFilteredDividas, getPagamentosByDivida, store } from './store.js';
import { escapeHTML, formatBRL } from './utils.js';

function statusBadgeClass(status) {
  if (status === 'Quitado') return 'badge badge--paid';
  if (status === 'Pago Parcialmente') return 'badge badge--partial';
  return 'badge badge--open';
}

export function renderConnectionBadge() {
  const badge = document.getElementById('btn-connection-badge');
  const label = document.getElementById('connection-label');
  const online = isOnlineMode();

  badge.classList.toggle('online', online);
  label.textContent = online ? 'Google Sheets Conectado' : 'Modo Demo Local';
}

export function renderDashboard() {
  const summary = getDashboardSummary();
  document.getElementById('kpi-total-dividas').textContent = formatBRL(summary.totalDividas);
  document.getElementById('kpi-total-pago').textContent = formatBRL(summary.totalPago);
  document.getElementById('kpi-saldo-devedor').textContent = formatBRL(summary.saldoDevedor);

  document.getElementById('kpi-count-dividas').textContent =
    `${summary.countTotal} ${summary.countTotal === 1 ? 'dívida' : 'dívidas'}`;
  document.getElementById('kpi-percent-pago').textContent =
    `${summary.percentPago.toFixed(1).replace('.', ',')}% amortizado`;
  document.getElementById('kpi-count-aberto').textContent =
    `${summary.countPendentes} ${summary.countPendentes === 1 ? 'pendente' : 'pendentes'}`;
}

export function renderDebtsList() {
  const container = document.getElementById('debts-container');
  const items = getFilteredDividas();

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p><strong>Nenhuma dívida encontrada</strong></p>
        <p>Tente ajustar os filtros de status/busca ou cadastre uma nova dívida.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = items.map((d) => {
    const pct = d.valorTotal > 0 ? Math.min(100, Math.round((d.totalPago / d.valorTotal) * 100)) : 0;
    const isQuitado = d.status === 'Quitado';

    return `
      <article class="debt-card" data-id="${escapeHTML(d.idDivida)}">
        <div class="debt-card-header" data-action="extrato" data-id="${escapeHTML(d.idDivida)}">
          <div>
            <h3 class="debt-supplier">${escapeHTML(d.fornecedor)}</h3>
            <div class="debt-meta">
              <span class="id-tag">${escapeHTML(d.idDivida)}</span>
              <span>Compra: ${escapeHTML(d.dataCompra)}</span>
            </div>
          </div>
          <span class="${statusBadgeClass(d.status)}">${escapeHTML(d.status)}</span>
        </div>

        <p class="debt-desc" data-action="extrato" data-id="${escapeHTML(d.idDivida)}">${escapeHTML(d.descricao)}</p>

        <div class="progress-wrap">
          <div class="progress-labels">
            <span>Progresso da quitação</span>
            <span>${pct}%</span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill ${isQuitado ? 'progress-fill--paid' : ''}" style="width: ${pct}%"></div>
          </div>
        </div>

        <div class="debt-amounts">
          <div class="amount-item">
            <span>Original</span>
            <strong>${formatBRL(d.valorTotal)}</strong>
          </div>
          <div class="amount-item amount-item--paid">
            <span>Já Pago</span>
            <strong>${formatBRL(d.totalPago)}</strong>
          </div>
          <div class="amount-item amount-item--balance">
            <span>Saldo</span>
            <strong>${formatBRL(d.saldoDevedor)}</strong>
          </div>
        </div>

        <div class="debt-actions">
          <button type="button" class="btn btn-outline" data-action="extrato" data-id="${escapeHTML(d.idDivida)}">
            Extrato
          </button>
          <button type="button" class="btn btn-success" data-action="pagar" data-id="${escapeHTML(d.idDivida)}" ${isQuitado ? 'disabled' : ''}>
            ${isQuitado ? 'Quitado' : 'Pagar'}
          </button>
        </div>
      </article>
    `;
  }).join('');
}

export function renderExtratoModal(idDivida) {
  const divida = store.dividas.find((d) => d.idDivida === idDivida);
  if (!divida) return;

  const pagamentos = getPagamentosByDivida(idDivida);
  const pct = divida.valorTotal > 0 ? Math.min(100, Math.round((divida.totalPago / divida.valorTotal) * 100)) : 0;
  const isQuitado = divida.status === 'Quitado';

  document.getElementById('modal-ext-title').textContent = divida.fornecedor;
  document.getElementById('ext-subtitle').textContent = `${divida.idDivida} • Compra em ${divida.dataCompra}`;

  const historyHtml = pagamentos.length === 0
    ? `<div class="empty-state"><p>Nenhum pagamento parcial registrado para esta dívida ainda.</p></div>`
    : pagamentos.map((p) => `
      <div class="history-item">
        <div class="history-info">
          <div class="history-top">
            <span class="id-tag">${escapeHTML(p.idPagamento)}</span>
            <span class="history-amount">${formatBRL(p.valorPago)}</span>
          </div>
          <div class="history-meta">
            ${escapeHTML(p.dataPagamento)} • ${escapeHTML(p.formaPagamento)}
          </div>
          ${p.observacao ? `<div class="history-obs">${escapeHTML(p.observacao)}</div>` : ''}
        </div>
        <button type="button" class="btn-danger-ghost" data-action="delete-pag" data-pag-id="${escapeHTML(p.idPagamento)}">
          Excluir
        </button>
      </div>
    `).join('');

  document.getElementById('extrato-body').innerHTML = `
    <div class="debt-mini-banner">
      <div class="debt-mini-top">
        <strong>${escapeHTML(divida.descricao)}</strong>
        <span class="${statusBadgeClass(divida.status)}">${escapeHTML(divida.status)}</span>
      </div>
      <div class="progress-wrap" style="margin-top:6px;">
        <div class="progress-labels">
          <span>Quitado</span>
          <span>${pct}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${isQuitado ? 'progress-fill--paid' : ''}" style="width:${pct}%"></div>
        </div>
      </div>
      <div class="debt-amounts" style="margin-top:8px;">
        <div class="amount-item">
          <span>Original</span>
          <strong>${formatBRL(divida.valorTotal)}</strong>
        </div>
        <div class="amount-item amount-item--paid">
          <span>Já Pago</span>
          <strong>${formatBRL(divida.totalPago)}</strong>
        </div>
        <div class="amount-item amount-item--balance">
          <span>Falta</span>
          <strong>${formatBRL(divida.saldoDevedor)}</strong>
        </div>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;">
      <strong style="font-size:0.92rem;">Histórico de Pagamentos (${pagamentos.length})</strong>
      ${!isQuitado ? `<button type="button" class="btn btn-success" style="min-height:38px;padding:0 12px;font-size:0.84rem;" data-action="pagar-from-ext" data-id="${escapeHTML(divida.idDivida)}">+ Novo Pagamento</button>` : ''}
    </div>

    <div class="history-list">
      ${historyHtml}
    </div>
  `;
}

export function renderAll() {
  renderConnectionBadge();
  renderDashboard();
  renderDebtsList();
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'toast--success' : type === 'error' ? 'toast--error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3600);
}
