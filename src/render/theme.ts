export interface Palette {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  horizon: string;
  sun: string;
  far: string;
  farLit: string;
  mid: string;
  midLit: string;
  near: string;
  nearLit: string;
  snow: string;
  snowShade: string;
  asphalt: string;
  asphaltLight: string;
  lamp: string;
  window: string;
  windowAlt: string;
  accent: string;
  ice: string;
}

export const PALETTES: Record<'center' | 'bridge' | 'left', Palette> = {
  center: {
    skyTop: '#0a1726',
    skyMid: '#283047',
    skyLow: '#6f4250',
    horizon: '#e09362',
    sun: '#ffd9a0',
    far: '#1b2a3b',
    farLit: '#d98a55',
    mid: '#3a2f38',
    midLit: '#a85a43',
    near: '#4b2b2a',
    nearLit: '#c06a4d',
    snow: '#f3ecdf',
    snowShade: '#cfc7ba',
    asphalt: '#202631',
    asphaltLight: '#2b3240',
    lamp: '#ffc46b',
    window: '#ffc46b',
    windowAlt: '#ffdf9f',
    accent: '#e3543c',
    ice: '#b8e4ef',
  },
  bridge: {
    skyTop: '#05101b',
    skyMid: '#122536',
    skyLow: '#38445f',
    horizon: '#b06a63',
    sun: '#e9c9a0',
    far: '#0f1d2b',
    farLit: '#95a9b8',
    mid: '#26333f',
    midLit: '#607687',
    near: '#383d48',
    nearLit: '#7a8d9b',
    snow: '#e9f2f6',
    snowShade: '#b9cbd6',
    asphalt: '#28313e',
    asphaltLight: '#343f4e',
    lamp: '#ffd08a',
    window: '#ffd08a',
    windowAlt: '#bfe6f2',
    accent: '#e3543c',
    ice: '#b8e4ef',
  },
  left: {
    skyTop: '#060d16',
    skyMid: '#18202e',
    skyLow: '#4b3030',
    horizon: '#c06a38',
    sun: '#ffb35c',
    far: '#111a24',
    farLit: '#c47a42',
    mid: '#2f3037',
    midLit: '#8b5a42',
    near: '#3c2e2e',
    nearLit: '#a86343',
    snow: '#e7e3da',
    snowShade: '#bfbbb2',
    asphalt: '#1d232c',
    asphaltLight: '#28303a',
    lamp: '#ffb35c',
    window: '#ffb35c',
    windowAlt: '#ffd58a',
    accent: '#e3543c',
    ice: '#b8e4ef',
  },
};

export function lerpHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255;
  const ag = (pa >> 8) & 255;
  const ab = pa & 255;
  const br = (pb >> 16) & 255;
  const bg = (pb >> 8) & 255;
  const bb = pb & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

export function rgba(hex: string, alpha: number): string {
  const p = parseInt(hex.slice(1), 16);
  return `rgba(${(p >> 16) & 255},${(p >> 8) & 255},${p & 255},${alpha})`;
}

export const VAN_COLORS = {
  body: '#f1e4c8',
  bodyShade: '#d9c9a7',
  stripe: '#2f7d76',
  stripeLight: '#4aa39a',
  window: '#15232c',
  windowLight: '#35515d',
  tire: '#11161d',
  hub: '#9da6ad',
  light: '#ffe6a8',
  brake: '#ef4b38',
  snow: '#f5f1e8',
};

export const CAR_COLORS = [
  { body: '#9e3d35', shade: '#742b26', glass: '#1a2a33' },
  { body: '#4b6573', shade: '#354955', glass: '#1a2a33' },
  { body: '#d2c6ae', shade: '#aa9e85', glass: '#1a2a33' },
  { body: '#3f6a52', shade: '#2d4d3b', glass: '#1a2a33' },
  { body: '#b1743b', shade: '#86552a', glass: '#1a2a33' },
  { body: '#6d5c7a', shade: '#4f425a', glass: '#1a2a33' },
];

export const SKIN = ['#f0c9a3', '#d9a276', '#b97b53', '#8c5a3c', '#f3d6b4'];
export const COAT = ['#b8493a', '#3f6f73', '#b0823f', '#5a5d78', '#6d7c52', '#8b4a64', '#44607a'];
