import { existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// Persist the release fix outside gen/: safe to rerun after every android init.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = join(root, "src-tauri/gen/android/app/src/main");
const manifest = join(main, "AndroidManifest.xml");
if (existsSync(manifest)) {
  const java = join(main, "java/com/hghub/player");
  mkdirSync(java, { recursive: true });
  copyFileSync(join(root, "src-tauri/android/OrientationPlugin.kt"), join(java, "OrientationPlugin.kt"));
  copyFileSync(join(root, "src-tauri/android/LoginWebViewProfile.kt"), join(java, "LoginWebViewProfile.kt"));
  for (const name of ["LoginWebViewPlugin.kt", "LoginWebViewActivity.kt", "PluginDocumentsPlugin.kt", "PluginDocumentPaths.kt"]) {
    copyFileSync(join(root, "src-tauri/android", name), join(java, name));
  }
  const test = join(main, "../androidTest");
  const testJava = join(test, "java/com/hghub/player");
  mkdirSync(testJava, { recursive: true });
  copyFileSync(join(root, "src-tauri/android/tests/LoginProfileIsolationTest.kt"), join(testJava, "LoginProfileIsolationTest.kt"));
  copyFileSync(join(root, "src-tauri/android/tests/AndroidManifest.xml"), join(test, "AndroidManifest.xml"));
  copyFileSync(join(root, "src-tauri/android/tests/ProcessLoginIsolationTest.kt"), join(testJava, "ProcessLoginIsolationTest.kt"));
  const unit = join(main, "../test/java/com/hghub/player");
  mkdirSync(unit, { recursive: true });
  copyFileSync(join(root, "src-tauri/android/tests/PluginDocumentPathsTest.kt"), join(unit, "PluginDocumentPathsTest.kt"));
  const debug = join(main, "../debug");
  const debugJava = join(debug, "java/com/hghub/player");
  mkdirSync(debugJava, { recursive: true });
  copyFileSync(join(root, "src-tauri/android/tests/process/ProcessIsolationFixture.kt"), join(debugJava, "ProcessIsolationFixture.kt"));
  copyFileSync(join(root, "src-tauri/android/tests/process/AndroidManifest.xml"), join(debug, "AndroidManifest.xml"));
  mkdirSync(join(main, "res/xml"), { recursive: true });
  copyFileSync(join(root, "src-tauri/android/network_security_config.xml"), join(main, "res/xml/network_security_config.xml"));
  let xml = readFileSync(manifest, "utf8");
  if (/android:networkSecurityConfig=/.test(xml)) xml = xml.replace(/android:networkSecurityConfig="[^"]*"/, 'android:networkSecurityConfig="@xml/network_security_config"');
  else xml = xml.replace(/<application\b/, '<application android:networkSecurityConfig="@xml/network_security_config"');
  if (!xml.includes('android:name=".LoginWebViewActivity"')) {
    xml = xml.replace("</application>", '    <activity android:name=".LoginWebViewActivity" android:exported="false" android:process=":hpp_login" android:configChanges="orientation|keyboardHidden|keyboard|screenSize|screenLayout|smallestScreenSize|uiMode" android:theme="@android:style/Theme.Material.Light.NoActionBar" />\n    </application>');
  }
  // Generated Android project is not tracked. Reapply TV support after every init.
  const appTag = xml.match(/<application\b[^>]*>/)?.[0];
  if (!appTag) throw new Error("TV: application tag missing");
  const setAttr = (tag, name, value) => {
    const pattern = new RegExp('android:' + name + '="[^"]*"');
    return pattern.test(tag) ? tag.replace(pattern, 'android:' + name + '="' + value + '"')
      : tag.replace(/>$/, ' android:' + name + '="' + value + '">');
  };
  xml = xml.replace(appTag, setAttr(setAttr(appTag, "banner", "@drawable/tv_banner"), "label", "HGhub TV"));
  for (const feature of ["android.hardware.touchscreen", "android.software.leanback"]) {
    const tags = xml.match(/<uses-feature\b[^>]*\/>/g) || [];
    const tag = tags.find(t => t.includes('android:name="' + feature + '"'));
    if (tag) xml = xml.replace(tag, tag.replace(/\s+android:required="[^"]*"/, "").replace(/\/>$/, ' android:required="false" />'));
    else xml = xml.replace(/<application\b/, '<uses-feature android:name="' + feature + '" android:required="false" />\n    <application');
  }
  const mainActivity = xml.match(/<activity\b[^>]*android:name="(?:\.|com\.hghub\.player\.)?MainActivity"[^>]*>[\s\S]*?<\/activity>/)?.[0];
  if (!mainActivity) throw new Error("TV: MainActivity missing");
  const openTag = mainActivity.match(/<activity\b[^>]*>/)[0];
  let activity = mainActivity.replace(openTag, setAttr(openTag, "screenOrientation", "landscape"));
  if (!activity.includes("android.intent.category.LEANBACK_LAUNCHER")) {
    activity = activity.replace("</activity>", '    <intent-filter>\n        <action android:name="android.intent.action.MAIN" />\n        <category android:name="android.intent.category.LEANBACK_LAUNCHER" />\n    </intent-filter>\n</activity>');
  }
  xml = xml.replace(mainActivity, activity);
  mkdirSync(join(main, "res/drawable"), { recursive: true });
  copyFileSync(join(root, "src-tauri/android/tv_banner.xml"), join(main, "res/drawable/tv_banner.xml"));
  writeFileSync(manifest, xml);
  console.log("[android] 已同步应用内媒体回环网络配置");
}
