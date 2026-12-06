// Icons for the app's shortcuts on Android (a long press on its icon: `useHomeShortcuts`). The
// shortcut module looks them up as drawables by name, and `android/` is generated, so they are
// written here: the Material Symbols the app uses elsewhere (Regular `person` and `share`, their
// outlines read from the font, in its 960-unit box), brand berry on white. From Android 8 each is
// an adaptive icon, which the launcher crops to its own shape; Android 7.1 gets a plain circle.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const BRAND = '#9d174d';
const BACKGROUND = '#ffffff';

const GLYPHS = {
  shortcut_profile:
    'M367,433Q320,386 320,320Q320,254 367,207Q414,160 480,160Q546,160 593,207Q640,254 640,320Q640,386 593,433Q546,480 480,480Q414,480 367,433ZM160,800L160,688Q160,654 177.5,625.5Q195,597 224,582Q286,551 350,535.5Q414,520 480,520Q546,520 610,535.5Q674,551 736,582Q765,597 782.5,625.5Q800,654 800,688L800,800L160,800ZM240,720L720,720L720,688Q720,677 714.5,668Q709,659 700,654Q646,627 591,613.5Q536,600 480,600Q424,600 369,613.5Q314,627 260,654Q251,659 245.5,668Q240,677 240,688L240,720ZM536.5,376.5Q560,353 560,320Q560,287 536.5,263.5Q513,240 480,240Q447,240 423.5,263.5Q400,287 400,320Q400,353 423.5,376.5Q447,400 480,400Q513,400 536.5,376.5ZM480,320Q480,320 480,320Q480,320 480,320Q480,320 480,320Q480,320 480,320Q480,320 480,320Q480,320 480,320Q480,320 480,320Q480,320 480,320ZM480,720L480,720Q480,720 480,720Q480,720 480,720Q480,720 480,720Q480,720 480,720Q480,720 480,720Q480,720 480,720Q480,720 480,720Q480,720 480,720L480,720L480,720Z',
  shortcut_share:
    'M680,880Q630,880 595,845Q560,810 560,760Q560,754 563,732L282,568Q266,583 245,591.5Q224,600 200,600Q150,600 115,565Q80,530 80,480Q80,430 115,395Q150,360 200,360Q224,360 245,368.5Q266,377 282,392L563,228Q561,221 560.5,214.5Q560,208 560,200Q560,150 595,115Q630,80 680,80Q730,80 765,115Q800,150 800,200Q800,250 765,285Q730,320 680,320Q656,320 635,311.5Q614,303 598,288L317,452Q319,459 319.5,465.5Q320,472 320,480Q320,488 319.5,494.5Q319,501 317,508L598,672Q614,657 635,648.5Q656,640 680,640Q730,640 765,675Q800,710 800,760Q800,810 765,845Q730,880 680,880ZM680,800Q697,800 708.5,788.5Q720,777 720,760Q720,743 708.5,731.5Q697,720 680,720Q663,720 651.5,731.5Q640,743 640,760Q640,777 651.5,788.5Q663,800 680,800ZM200,520Q217,520 228.5,508.5Q240,497 240,480Q240,463 228.5,451.5Q217,440 200,440Q183,440 171.5,451.5Q160,463 160,480Q160,497 171.5,508.5Q183,520 200,520ZM720,200Q720,183 708.5,171.5Q697,160 680,160Q663,160 651.5,171.5Q640,183 640,200Q640,217 651.5,228.5Q663,240 680,240Q697,240 708.5,228.5Q720,217 720,200ZM680,760Q680,760 680,760Q680,760 680,760Q680,760 680,760Q680,760 680,760Q680,760 680,760Q680,760 680,760Q680,760 680,760Q680,760 680,760ZM200,480Q200,480 200,480Q200,480 200,480Q200,480 200,480Q200,480 200,480Q200,480 200,480Q200,480 200,480Q200,480 200,480Q200,480 200,480ZM680,200Q680,200 680,200Q680,200 680,200Q680,200 680,200Q680,200 680,200Q680,200 680,200Q680,200 680,200Q680,200 680,200Q680,200 680,200Z',
};

/** The glyph on a 108dp adaptive layer, 48dp across so it sits well inside the launcher's mask. */
const foreground = (glyph) => `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
  <group android:translateX="30" android:translateY="30" android:scaleX="0.05" android:scaleY="0.05">
    <path android:fillColor="${BRAND}" android:pathData="${glyph}"/>
  </group>
</vector>
`;

const adaptive = (name) => `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/shortcut_background"/>
  <foreground android:drawable="@drawable/${name}_foreground"/>
</adaptive-icon>
`;

/** Before adaptive icons: a 44dp circle with a 24dp glyph, the old shortcut icon template. */
const legacy = (glyph) => `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
  <path android:fillColor="${BACKGROUND}" android:pathData="M24,2a22,22 0,1 1,0 44a22,22 0,1 1,0 -44z"/>
  <group android:translateX="12" android:translateY="12" android:scaleX="0.025" android:scaleY="0.025">
    <path android:fillColor="${BRAND}" android:pathData="${glyph}"/>
  </group>
</vector>
`;

module.exports = function withAndroidShortcutIcons(config) {
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const res = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
      const write = (dir, file, text) => {
        fs.mkdirSync(path.join(res, dir), { recursive: true });
        fs.writeFileSync(path.join(res, dir, file), text);
      };
      write(
        'values',
        'shortcut_colors.xml',
        `<resources>\n  <color name="shortcut_background">${BACKGROUND}</color>\n</resources>\n`,
      );
      for (const [name, glyph] of Object.entries(GLYPHS)) {
        write('drawable', `${name}.xml`, legacy(glyph));
        write('drawable', `${name}_foreground.xml`, foreground(glyph));
        write('drawable-anydpi-v26', `${name}.xml`, adaptive(name));
      }
      return mod;
    },
  ]);
};
