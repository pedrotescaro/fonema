module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/src/**/*.native.test.tsx'],
  setupFiles: ['<rootDir>/jest.setup.cjs'],
  transformIgnorePatterns: [
    'node_modules/(?!((\.pnpm/)?((jest-)?react-native|@react-native|@react-navigation|react-native-svg|react-native-safe-area-context|expo|@expo|lucide-react-native)))',
  ],
};
