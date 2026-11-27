import { teamsLightTheme } from '@fluentui/tokens';
import { readFileSync } from 'node:fs';

const roles = {
  'surface-workspace': 'colorNeutralBackground3',
  'surface-panel': 'colorNeutralBackground1',
  'surface-subtle': 'colorNeutralBackground2',
  'text-primary': 'colorNeutralForeground1',
  'text-secondary': 'colorNeutralForeground2',
  'divider': 'colorNeutralStroke2',
  'control-border': 'colorNeutralStrokeAccessible',
  'control-hover': 'colorNeutralBackground1Hover',
  'control-pressed': 'colorNeutralBackground1Pressed',
  'control-disabled': 'colorNeutralForegroundDisabled',
  'accent': 'colorBrandBackground',
  'accent-hover': 'colorBrandBackgroundHover',
  'accent-pressed': 'colorBrandBackgroundPressed',
  'accent-text': 'colorBrandForeground1',
  'selected': 'colorBrandBackground2',
  'planned': 'colorBrandBackground2',
  'actual': 'colorNeutralBackground2',
  'on-accent': 'colorNeutralForegroundOnBrand',
  'focus': 'colorStrokeFocus2',
  'floating-shadow': 'shadow16',
  'radius-control': 'borderRadiusMedium',
  'radius-panel': 'borderRadiusLarge',
  'duration': 'durationFast',
  'curve': 'curveEasyEase',
  'weight-heading': 'fontWeightSemibold',
  'space-inline': 'spacingHorizontalXXS',
  'danger-fill': 'colorPaletteRedBackground3',
  'done-fill': 'colorPaletteGreenBackground3',
  'danger': 'colorPaletteRedForeground1',
};

const labRoles = {
  surface: 'surface-workspace', ink: 'text-primary', muted: 'text-secondary',
  'grid-line': 'divider', accent: 'accent', status: 'accent',
  hover: 'control-hover', focus: 'focus',
  planned: 'planned', actual: 'actual',
};

export function fluentAssets(kind) {
  if (kind === 'LICENSE') {
    return readFileSync(new URL('../../../node_modules/@fluentui/tokens/LICENSE', import.meta.url), 'utf8');
  }
  const value = key => {
    const token = teamsLightTheme[key];
    if (typeof token !== 'string' && typeof token !== 'number') {
      throw new Error('Missing Fluent theme token: ' + key);
    }
    return token;
  };
  if (kind === 'LAB') {
    const colors = Object.fromEntries(Object.entries(labRoles).map(([field, role]) => {
      const color = value(roles[role]);
      if (!/^#[a-f\d]{6}$/i.test(color)) throw new Error('Unsupported lab color: ' + field);
      return [field, color.toLowerCase()];
    }));
    return 'const labFluentColors = ' + JSON.stringify(colors) + ';';
  }
  if (kind !== 'CSS') throw new Error('Unknown Fluent asset: ' + kind);
  const declarations = Object.entries(roles).map(([role, key]) => `  --ng-${role}: ${value(key)};`);
  const font = value('fontFamilyBase').replace('sans-serif', '"Yu Gothic UI", "Hiragino Sans", sans-serif');
  return [':root[data-ng-theme="fluent-teams"] {', ...declarations, `  --ng-font-family: ${font};`, '}'].join('\n');
}
