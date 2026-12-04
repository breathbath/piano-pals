// Cancelable timeouts. Everything a view schedules goes through here, so leaving the view cancels it
// (otherwise a late callback could flash keys / move the hand / re-enable input in the next screen).
const pending = new Set<number>();

export function later(fn: () => void, ms: number): number {
  const id = window.setTimeout(() => { pending.delete(id); fn(); }, ms);
  pending.add(id); return id;
}
export function cancelAllLater() { pending.forEach((id) => clearTimeout(id)); pending.clear(); }
