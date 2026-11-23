module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  moduleNameMapper: {
    '^react-native-nitro-modules$': '<rootDir>/__mocks__/react-native-nitro-modules.ts',
  },
}
