// babel.config.js
const path = require('path');

function resolveBabelPresetExpo() {
  try {
    return require.resolve('babel-preset-expo');
  } catch {
    const expoDir = path.dirname(require.resolve('expo/package.json'));
    return require.resolve('babel-preset-expo', { paths: [expoDir] });
  }
}

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      [
        resolveBabelPresetExpo(),
        {
          // Jawne sterowanie wtyczką Reanimated poniżej zapobiega podwójnej transformacji workletów
          reanimated: false,
          worklets: false,
        },
      ],
    ],
    plugins: ['react-native-reanimated/plugin'],
  };
};
