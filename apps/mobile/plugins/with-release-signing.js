// Signs release builds with our own upload key instead of React Native's public debug key.
//
// The keystore and its passwords never enter the repo: Gradle reads them from ~/.gradle/gradle.properties
//   RESUMELENS_UPLOAD_STORE_FILE=/home/<you>/keys/resumelens.jks
//   RESUMELENS_UPLOAD_STORE_PASSWORD=...
//   RESUMELENS_UPLOAD_KEY_ALIAS=...
//   RESUMELENS_UPLOAD_KEY_PASSWORD=...
// Without them, assembleRelease fails rather than quietly signing with the debug key.
const { withAppBuildGradle } = require("expo/config-plugins")

const RELEASE_CONFIG = `
        release {
            if (project.hasProperty('RESUMELENS_UPLOAD_STORE_FILE')) {
                storeFile file(RESUMELENS_UPLOAD_STORE_FILE)
                storePassword RESUMELENS_UPLOAD_STORE_PASSWORD
                keyAlias RESUMELENS_UPLOAD_KEY_ALIAS
                keyPassword RESUMELENS_UPLOAD_KEY_PASSWORD
            }
        }`

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let gradle = cfg.modResults.contents
    if (gradle.includes("RESUMELENS_UPLOAD_STORE_FILE")) return cfg

    // Add a "release" signing config after the template's debug one
    gradle = gradle.replace(/(signingConfigs \{\s*debug \{[^}]*\})/, `$1${RELEASE_CONFIG}`)
    // Point the release build type at it (the template signs release with the debug key)
    gradle = gradle.replace(
      /(release \{[^{}]*?)signingConfig signingConfigs\.debug/,
      "$1signingConfig signingConfigs.release",
    )

    if (!gradle.includes("signingConfig signingConfigs.release")) {
      throw new Error("with-release-signing: android/app/build.gradle didn't match; update the plugin")
    }
    cfg.modResults.contents = gradle
    return cfg
  })
}
