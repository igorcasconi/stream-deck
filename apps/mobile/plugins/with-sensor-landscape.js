const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins')

/**
 * Expo's `orientation: "landscape"` pins Android to one side. `sensorLandscape` keeps landscape
 * but follows the sensor, so the deck also works upside down (rotated 180°).
 */
module.exports = function withSensorLandscape(config) {
  return withAndroidManifest(config, (mod) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults)
    activity.$['android:screenOrientation'] = 'sensorLandscape'
    return mod
  })
}
