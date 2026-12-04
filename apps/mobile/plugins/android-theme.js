// Android's own dialogs (Alert's buttons, text selection handles) take their colour from the
// theme's `colorAccent`, which Expo's template leaves at AppCompat's teal. Give them the brand:
// the light one by day and, in `values-night`, the dark theme's lighter one, matching the app.
const { withAndroidColors, withAndroidColorsNight, withAndroidStyles, AndroidConfig } =
  require('expo/config-plugins');

const LIGHT = '#9d174d';
const DARK = '#f472b6';

module.exports = function withAndroidTheme(config) {
  config = withAndroidColors(config, (mod) => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: 'colorAccent',
      value: LIGHT,
    });
    return mod;
  });
  config = withAndroidColorsNight(config, (mod) => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: 'colorAccent',
      value: DARK,
    });
    return mod;
  });
  return withAndroidStyles(config, (mod) => {
    mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'colorAccent',
      value: '@color/colorAccent',
    });
    return mod;
  });
};
