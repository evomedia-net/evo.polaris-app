# Changelog

Notable changes to evo.polaris-app, newest first. Each entry links the pull request that made it.

Versions have five parts, `v{major}.{rc}.{beta}.{alpha}.{build}`, and the build number
advances once per release. New changes go under Unreleased in the same pull request,
and the release moves them under its version.

## Unreleased

### Fixed

- **e2e:** the Android end-to-end tests no longer fail at random. Android's one-time "Viewing full screen" card hid the app from the accessibility tree, and a control measured half under the screen edge read as too small ([#9](https://github.com/evomedia-net/evo.polaris-app/issues/9))

- **android:** full screen fills the whole screen on a phone with a camera hole, which is most current Android phones. It used to leave a black strip across the top where the status bar had been, and the controls now keep clear of the hole ([#15](https://github.com/evomedia-net/evo.polaris-app/issues/15))
- **android, ios:** the app's saved settings, including the last location used, are kept out of phone backups, as the privacy policy says: Android's automatic backup to Google Drive is off, and on iPhone the web storage folder is excluded from iCloud and computer backups ([#10](https://github.com/evomedia-net/evo.polaris-app/issues/10))

### Added

- **store:** the Google Play screenshots are taken inside the Android app on an emulator, with the virtual phone held up to the sky so Auto Mode shows what a person would see ([#17](https://github.com/evomedia-net/evo.polaris-app/pull/17))
- **store:** a shell revision in the store version numbers, so a change to the app alone can go to the stores without a new polaris release. The first one is 0.0.1.0.76-1, versionCode 10000761 ([#15](https://github.com/evomedia-net/evo.polaris-app/issues/15))
- **e2e:** Appium end-to-end tests of the Android app on an emulator, in CI on every pull request: Android's location-permission dialog, the speech shim, the system bars in full screen, turning the phone, and WCAG checks in the accessibility tree TalkBack reads ([#5](https://github.com/evomedia-net/evo.polaris-app/pull/5))
- **store:** app icons, screenshots and listing text, store version numbers, Android release signing and a TestFlight upload ([#3](https://github.com/evomedia-net/evo.polaris-app/pull/3))
- bundle the released polaris in a Capacitor shell for Google Play and the App Store ([#1](https://github.com/evomedia-net/evo.polaris-app/pull/1))

### Changed

- **store:** the Play phone screenshots are taken 425 px wide, as on a large phone, instead of 360 px, where the buttons covered most of the sky; and there are now Play 7" and 10" tablet screenshots, upright and, for the sky scenes, on their side (`store/play/tablet-7-*`, `tablet-10-*`, `*-land-*`). Two new scenes zoom right out on zodiac figures that are up that night (Aquarius, Capricornus) with the art whole and the arrow pad hidden, as Auto Mode shows it. The stars are shot two steps brighter, and the large-text shot is the tracker card, since in full screen at that size the zoom buttons step up above the pad (evo.polaris#307)
- **store:** the store apps now bundle polaris 0.0.1.0.76 (was 0.0.1.0.75); Android versionCode 1000076, iOS 0.1.76 (1000076). It drops the Open-Meteo elevation lookup (evo.polaris#305), so the app sends nothing about the person, and the store privacy answers become Google Play "No data collected" and Apple "Data Not Collected"
- **store:** the listing description opens with "Created for disabled users, by a disabled user, for all users.", and says plainly that no pinch, drag or multi-finger gesture is needed, while pinch-to-zoom and dragging still work
- **store:** the store apps now bundle polaris 0.0.1.0.75 (was 0.0.1.0.70); Android versionCode 1000075, iOS 0.1.75 (1000075). It carries the fix for the longitude readout showing a minus and a hemisphere together (evo.polaris#300), so that e2e test is no longer marked as expected to fail
- **e2e:** `e2e/package.json` lists Appium's install script, pinned to its version. npm 12, which the workstation now runs, runs a dependency's install script only if `allowScripts` in package.json lists it. The script installs extra drivers only when an install asks for them with `--drivers`, and the UiAutomator2 driver is already a dependency here, so the approval keeps installs as they were under npm 11 ([#6](https://github.com/evomedia-net/evo.polaris-app/pull/6))

### Maintenance

- start evo.polaris-app, the store builds of evo.polaris
