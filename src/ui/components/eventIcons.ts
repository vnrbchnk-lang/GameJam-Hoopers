import type { PendingEvent } from '../../game/types';

const OPEN =
  '<svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" stroke="#0b1119" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">';

/** Плоские иконки событий в языке игры: толстый контур, 3–4 цвета. */
export function eventIconMarkup(visual: PendingEvent['visual']): string {
  if (visual === 'tram') {
    return `${OPEN}<rect x="10" y="18" width="44" height="28" rx="3" fill="#f6efdf"/><rect x="10" y="36" width="44" height="10" rx="2" fill="#e3543c"/><rect x="15" y="23" width="9" height="9" fill="#f5c451"/><rect x="27" y="23" width="9" height="9" fill="#f5c451"/><rect x="39" y="23" width="9" height="9" fill="#f5c451"/><circle cx="20" cy="49" r="4" fill="#0b1119"/><circle cx="44" cy="49" r="4" fill="#0b1119"/><path d="M22 18 L22 10 L42 10 L42 18" stroke="#3f938c"/><path d="M14 10 L50 10" stroke="#3f938c"/></svg>`;
  }
  if (visual === 'barrier') {
    return `${OPEN}<path d="M12 40 L52 40" stroke-width="8"/><path d="M18 40 L18 54 M46 40 L46 54" stroke-width="4"/><rect x="10" y="22" width="44" height="14" rx="2" fill="#e3543c"/><path d="M16 22 L22 36 M28 22 L34 36 M40 22 L46 36" stroke="#f6efdf" stroke-width="5"/><circle cx="50" cy="17" r="4" fill="#f5c451"/></svg>`;
  }
  if (visual === 'evac') {
    return `${OPEN}<rect x="8" y="34" width="48" height="14" rx="2" fill="#f5c451"/><path d="M12 34 L12 24 L28 24 L28 34" fill="#f5c451"/><rect x="16" y="27" width="8" height="6" fill="#1a2a33"/><rect x="34" y="26" width="16" height="8" rx="2" fill="#e3543c"/><circle cx="18" cy="49" r="5" fill="#0b1119"/><circle cx="34" cy="49" r="5" fill="#0b1119"/><circle cx="48" cy="49" r="5" fill="#0b1119"/><path d="M14 20 L18 16 L22 20" stroke="#e3543c"/></svg>`;
  }
  if (visual === 'signal') {
    return `${OPEN}<path d="M32 54 L32 32" stroke-width="5"/><rect x="23" y="10" width="18" height="26" rx="3" fill="#0b1119"/><circle cx="32" cy="18" r="5" fill="#f5c451"/><circle cx="32" cy="28" r="4" fill="#3f938c"/><path d="M16 54 L48 54" stroke-width="4"/></svg>`;
  }
  if (visual === 'wind') {
    return `${OPEN}<path d="M14 18 L14 48" stroke-width="4"/><path d="M14 18 L44 24 L14 32 Z" fill="#e3543c"/><path d="M36 42 C42 38 48 46 54 42 M38 49 C44 45 50 53 56 49" stroke="#88cde0"/></svg>`;
  }
  if (visual === 'crowd') {
    return `${OPEN}<circle cx="23" cy="20" r="6" fill="#f5c451"/><path d="M14 50 L14 36 C14 30 19 27 23 27 C27 27 32 30 32 36 L32 50" fill="#3f938c"/><circle cx="43" cy="23" r="5" fill="#f6efdf"/><path d="M35 50 L35 39 C35 34 39 31 43 31 C47 31 51 34 51 39 L51 50" fill="#e3543c"/><path d="M10 52 L54 52" stroke-width="3"/></svg>`;
  }
  if (visual === 'taxi') {
    return `${OPEN}<rect x="8" y="34" width="48" height="14" rx="3" fill="#f5c451"/><path d="M15 34 L22 24 L42 24 L49 34" fill="#f5c451"/><rect x="24" y="27" width="9" height="7" fill="#88cde0"/><rect x="36" y="27" width="9" height="7" fill="#88cde0"/><rect x="24" y="18" width="16" height="6" rx="1" fill="#0b1119"/><path d="M26 21 L27 21 M29 21 L30 21 M32 21 L33 21 M35 21 L36 21 M38 21 L39 21" stroke="#f6efdf" stroke-width="2"/><circle cx="17" cy="49" r="5" fill="#0b1119"/><circle cx="47" cy="49" r="5" fill="#0b1119"/></svg>`;
  }
  if (visual === 'rival') {
    return `${OPEN}<rect x="8" y="26" width="46" height="22" rx="3" fill="#f6efdf"/><rect x="8" y="34" width="46" height="8" fill="#3f938c"/><rect x="14" y="29" width="12" height="4" fill="#0b1119"/><rect x="30" y="29" width="12" height="4" fill="#0b1119"/><rect x="12" y="18" width="14" height="6" rx="1" fill="#f5c451"/><text x="19" y="23" font-family="Onest, sans-serif" font-size="5" font-weight="700" text-anchor="middle" fill="#0b1119" stroke="none">347</text><circle cx="18" cy="50" r="5" fill="#0b1119"/><circle cx="45" cy="50" r="5" fill="#0b1119"/></svg>`;
  }
  if (visual === 'fare') {
    return `${OPEN}<circle cx="32" cy="26" r="12" fill="#f5c451"/><path d="M32 19 L32 33 M27 23 L37 23" stroke="#0b1119" stroke-width="3"/><path d="M12 50 C18 40 26 38 32 40 C38 42 44 42 52 48" fill="#f6efdf"/><path d="M18 44 L24 40 M27 42 L32 39" stroke-width="2"/></svg>`;
  }
  if (visual === 'snow') {
    return `${OPEN}<rect x="20" y="22" width="34" height="20" rx="3" fill="#e3543c"/><rect x="26" y="26" width="10" height="7" fill="#88cde0"/><rect x="40" y="26" width="10" height="7" fill="#88cde0"/><path d="M54 22 L58 10 L62 12 L58 24" fill="#f5c451"/><path d="M10 42 C14 38 18 44 22 40" stroke="#f6efdf" stroke-width="4"/><circle cx="28" cy="46" r="5" fill="#0b1119"/><circle cx="46" cy="46" r="5" fill="#0b1119"/><circle cx="12" cy="18" r="2" fill="#88cde0"/><circle cx="8" cy="28" r="2" fill="#88cde0"/></svg>`;
  }
  return `${OPEN}<path d="M32 50 C18 40 12 33 12 24 C12 17 18 13 24 15 C28 16 31 20 32 23 C33 20 36 16 40 15 C46 13 52 17 52 24 C52 33 46 40 32 50Z" fill="#e3543c"/><path d="M20 32 L27 32 L30 26 L34 38 L37 32 L44 32" stroke="#f6efdf" stroke-width="3"/></svg>`;
}
