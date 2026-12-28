#!/bin/bash
# Builds docs/android/wifi-tracker.apk. Needs ANDROID_HOME, and KEY pointing at the signing key, which must never go in this repository.
set -e; cd "$(dirname "$0")"; T=$ANDROID_HOME/build-tools/35.0.0; J=$ANDROID_HOME/platforms/android-35/android.jar; O=$(mktemp -d)
cp ../docs/icon-192.png res/mipmap-xxhdpi/icon.png
$T/aapt2 compile --dir res -o $O/res.zip; $T/aapt2 link -I $J --manifest AndroidManifest.xml -o $O/a.apk $O/res.zip
javac -nowarn -source 11 -target 11 -classpath $J -d $O/c $(find src -name '*.java') 2>&1 | grep -v "^Note\|^Picked\|warning" || true
$T/d8 --release --min-api 29 --lib $J --output $O $(find $O/c -name '*.class') 2>&1 | grep -v Picked || true
(cd $O && zip -q a.apk classes.dex); $T/zipalign -f 4 $O/a.apk $O/b.apk; mkdir -p ../docs/android
$T/apksigner sign --ks "$KEY" --ks-pass file:"$KEY.pass" --out ../docs/android/wifi-tracker.apk $O/b.apk 2>&1 | grep -v Picked || true
rm -f ../docs/android/*.idsig; $T/apksigner verify --verbose ../docs/android/wifi-tracker.apk 2>&1 | grep -i "v2\|v3 \|error"; ls -l ../docs/android
