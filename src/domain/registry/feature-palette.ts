export const FEATURE_PASTEL_PALETTE = [
  { token: 'sky', bg: '#E4EEFC', border: '#A8C3EE', swatch: '#4A7FD4' },
  { token: 'aqua', bg: '#DDF3F1', border: '#96D3CC', swatch: '#2A9D8F' },
  { token: 'lilac', bg: '#EEE7FB', border: '#C3B0EC', swatch: '#8B6BD1' },
  { token: 'sand', bg: '#F6EEDB', border: '#DCC79A', swatch: '#B8932E' },
  { token: 'rose', bg: '#FBE6EC', border: '#EDB0C0', swatch: '#CC5A7A' },
  { token: 'moss', bg: '#E8F1D9', border: '#B9D394', swatch: '#6E9A2E' },
  { token: 'slate', bg: '#E5E9F0', border: '#B4BFCF', swatch: '#5F6F86' },
  { token: 'clay', bg: '#F3E3DC', border: '#D9B3A3', swatch: '#A86A52' },
  { token: 'coral', bg: '#FCE4DF', border: '#EEAD9F', swatch: '#C96D5B' },
  { token: 'butter', bg: '#FBF4D2', border: '#E6D786', swatch: '#A48B23' },
  { token: 'mint', bg: '#DDF5E4', border: '#9FD8B0', swatch: '#3B9B68' },
  { token: 'ice', bg: '#E1F3FA', border: '#A0D2E7', swatch: '#387FA4' },
  { token: 'periwinkle', bg: '#E6E9FC', border: '#ABB7F0', swatch: '#6076C7' },
  { token: 'orchid', bg: '#F4E5F7', border: '#DAB4E4', swatch: '#9B63B0' },
  { token: 'tangerine', bg: '#FCE8D6', border: '#EFB88A', swatch: '#C6732D' },
  { token: 'olive', bg: '#F0F0D8', border: '#CED09C', swatch: '#878A41' },
] as const;

type FeaturePastel = (typeof FEATURE_PASTEL_PALETTE)[number];
export type FeatureColorToken = FeaturePastel['token'];

export const FEATURE_PASTEL_TOKENS: readonly FeatureColorToken[] =
  FEATURE_PASTEL_PALETTE.map(({ token }) => token);
export const DEFAULT_FEATURE_COLOR_TOKEN = 'sky' satisfies FeatureColorToken;

export const FEATURE_PASTEL_BY_TOKEN = Object.fromEntries(
  FEATURE_PASTEL_PALETTE.map((pastel) => [pastel.token, pastel]),
) as Readonly<Record<FeatureColorToken, FeaturePastel>>;

export function getFeaturePastel(token: FeatureColorToken): FeaturePastel {
  return FEATURE_PASTEL_BY_TOKEN[token];
}

export const PROJECT_COLOR_PRESETS = FEATURE_PASTEL_PALETTE.map(
  ({ swatch }) => swatch,
);

export function projectColorLabel(color: string) {
  const token = FEATURE_PASTEL_PALETTE.find(
    ({ swatch }) => swatch === color.toUpperCase(),
  )?.token;
  return token ? token[0]!.toUpperCase() + token.slice(1) : 'Custom';
}
