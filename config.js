export const STORAGE_KEYS = {
  API_URL: 'cp_fornecedores_api_url',
  THEME: 'cp_fornecedores_theme',
  DEMO_DIVIDAS: 'cp_fornecedores_demo_dividas',
  DEMO_PAGAMENTOS: 'cp_fornecedores_demo_pagamentos'
};

export function getApiUrl() {
  return (localStorage.getItem(STORAGE_KEYS.API_URL) || '').trim();
}

export function setApiUrl(url) {
  const clean = (url || '').trim();
  if (clean) {
    localStorage.setItem(STORAGE_KEYS.API_URL, clean);
  } else {
    localStorage.removeItem(STORAGE_KEYS.API_URL);
  }
}

export function isOnlineMode() {
  return Boolean(getApiUrl());
}
