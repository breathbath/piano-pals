// Tiny DOM helpers.
export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector(sel) as T;
export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
