// react-native-mmkv returns its own in-memory mock under Jest (createMockMMKV), but still
// imports NitroModules at module load; the real package needs the native TurboModule.
export const NitroModules = {
  createHybridObject: () => {
    throw new Error('NitroModules are not available in Jest')
  },
}
