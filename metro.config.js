const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/** @type {import('metro-config').MetroConfig} */
const config = {
  resolver: {
    // `.native.tsx` wins over `.tsx` on Android; the shared `.tsx` file is the web/preview variant.
    sourceExts: ['js', 'jsx', 'json', 'ts', 'tsx', 'native.ts', 'native.tsx'],
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
