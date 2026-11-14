// lib/normalize.js — Utilitário de normalização insensível a acentos e maiúsculas/minúsculas
export function normalizarTexto(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizarDigitos(str) {
  if (!str) return '';
  return String(str).replace(/\D/g, '');
}

export function contemTexto(textoCompleto, termoBusca) {
  if (!termoBusca) return true;
  if (!textoCompleto) return false;
  return normalizarTexto(textoCompleto).includes(normalizarTexto(termoBusca));
}

export function compararTextos(str1, str2) {
  return normalizarTexto(str1) === normalizarTexto(str2);
}
