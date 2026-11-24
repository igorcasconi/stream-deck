module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  // Loads the web builds of reanimated/worklets (no native module in Jest)
  resolver: 'react-native-reanimated/jest/resolver',
  setupFiles: ['react-native-gesture-handler/jestSetup.js'],
  moduleNameMapper: {
    // RNGH's native build installs UI-runtime bindings that the worklets web build can't provide
    '/installUIRuntimeBindings$':
      require.resolve('react-native-gesture-handler/src/handlers/gestures/installUIRuntimeBindings.web.ts'),
    '^react-native-nitro-modules$': '<rootDir>/__mocks__/react-native-nitro-modules.ts',
    '^@react-native-community/netinfo$':
      require.resolve('@react-native-community/netinfo/jest/netinfo-mock.js'),
  },
}
