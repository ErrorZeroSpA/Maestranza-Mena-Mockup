import { createTheme, MantineColorsTuple } from '@mantine/core';

// Grafito de taller (hollín + acero). El índice 6 es el color de acción.
const acero: MantineColorsTuple = [
  '#f2f3f4', '#e3e5e8', '#c6cad0', '#a1a7b0', '#767d87', '#4a515a', '#2a2e34', '#23262b', '#1c1f23', '#141619',
];
// Superficies del modo oscuro (azul noche)
const dark: MantineColorsTuple = [
  '#d3d6da', '#bcc1c8', '#959ca5', '#666d76', '#454b53', '#31353c', '#262a30', '#1c1f23', '#181a1e', '#141619',
];
// Óxido: acento único, solo para la acción principal y lo activo.
const forja: MantineColorsTuple = [
  '#f9efe8', '#f1dccd', '#e3bb9d', '#d4976b', '#c57842', '#bb6328', '#b4561d', '#984718', '#7a3913', '#5a2a0e',
];

export const theme = createTheme({
  primaryColor: 'acero',
  autoContrast: true,
  primaryShade: { light: 6, dark: 4 },
  // los colores de estado de Mantine, apagados al tono de la app
  colors: {
    acero, forja, dark,
    teal: ['#eef4f0', '#dbe8e0', '#b6d0c0', '#8fb79f', '#6da083', '#4f8a69', '#3c7555', '#33694a', '#28523a', '#1d3b2a'],
    red: ['#faefed', '#f2dbd7', '#e4b4ad', '#d58a80', '#c6665a', '#b84b3d', '#a93a2c', '#8f3025', '#70261d', '#511b15'],
    blue: ['#eef2f6', '#dbe3ec', '#b7c6d8', '#90a8c2', '#6f8dae', '#56779c', '#44688f', '#385777', '#2c445d', '#203143'],
    orange: ['#f9efe8', '#f1dccd', '#e3bb9d', '#d4976b', '#c57842', '#bb6328', '#b4561d', '#984718', '#7a3913', '#5a2a0e'],
    yellow: ['#f8f2e3', '#f0e4c4', '#e2ca8d', '#d2ae55', '#c2982f', '#a8761c', '#946717', '#7a5412', '#5e410e', '#432e0a'],
  },
  fontFamily: 'var(--font-sans), system-ui, sans-serif',
  fontFamilyMonospace: 'var(--font-mono), ui-monospace, monospace',
  headings: { fontFamily: 'var(--font-sans), system-ui, sans-serif', fontWeight: '700' },
  defaultRadius: 'md',
  radius: { xs: '2px', sm: '4px', md: '4px', lg: '6px', xl: '8px' },
  black: '#1b1e22',
  components: {
    Button: { defaultProps: { fw: 600 } },
    Badge: { defaultProps: { radius: 'sm', fw: 600, tt: 'none' } },
    Tooltip: { defaultProps: { openDelay: 150 } },
  },
});
