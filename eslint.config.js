// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'node_modules/*', '.expo/*'] },
  {
    rules: {
      // Las reglas nuevas de react-hooks pensadas para el compilador de React (`refs`, `set-state-in-effect`, `purity`, `use-memo`)
      // marcan patrones habituales y correctos en React Native (por ejemplo, `useRef(new Animated.Value(0)).current`). La app no usa
      // el compilador de React, así que se dejan como avisos y no como errores.
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/use-memo': 'warn',
      'no-unused-expressions': ['warn', { allowShortCircuit: true, allowTernary: true }],
    },
  },
]);
