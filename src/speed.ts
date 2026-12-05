// Playback speed: one analog slider for concerts (tempo + how fast notes fall) and for the "Listen" demos. Saved, so it is remembered.
import { persist, state } from './state';

export const SPEED_MIN = 0.4, SPEED_MAX = 1.5, SPEED_STEP = 0.05;
export const clampSpeed = (v: number) => Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.round(v / SPEED_STEP) * SPEED_STEP));
export const speedLabel = () => `${Math.round(state.speed * 100)}%`;

/** HTML of the slider; wire it with bindSpeed(). */
export const speedControl = () =>
  `<label class="speed" title="Speed: drag to suit you"><span class="sico">🐢</span><input type="range" min="${SPEED_MIN}" max="${SPEED_MAX}" step="${SPEED_STEP}" value="${state.speed}" aria-label="Speed"><span class="sico">🐇</span><b class="sval">${speedLabel()}</b></label>`;

/** Make the sliders found in the page change (and save) the speed; `onChange` runs after each change. */
export function bindSpeed(onChange?: () => void) {
  document.querySelectorAll<HTMLInputElement>('.speed input').forEach((el) => {
    el.oninput = () => {
      state.speed = clampSpeed(+el.value); persist();
      document.querySelectorAll('.sval').forEach((v) => (v.textContent = speedLabel()));
      onChange?.();
    };
  });
}
