set -eu
command -v pdfinfo >/dev/null || sudo apt-get install -y poppler-utils
node desktop/test/invoice-print.cjs
for count in 1 20; do
  stem="$RUNNER_TEMP/invoice-$count"
  google-chrome --headless --no-sandbox --disable-gpu --no-pdf-header-footer --print-to-pdf="$stem.pdf" "file://$stem.html"
  pages=$(pdfinfo "$stem.pdf" | awk '/^Pages:/ {print $2}')
  if [ "$count" = 1 ]; then test "$pages" = 1; else test "$pages" -gt 1; fi
  pdftotext -layout "$stem.pdf" "$stem.txt"
  test "$(grep -o HOLVDEB1 "$stem.txt" | wc -l)" = 1
  ! grep -q Entwurf "$stem.txt"
done
offer="$RUNNER_TEMP/offer"
google-chrome --headless --no-sandbox --disable-gpu --no-pdf-header-footer --print-to-pdf="$offer.pdf" "file://$offer.html"
test "$(pdfinfo "$offer.pdf" | awk '/^Pages:/ {print $2}')" = 1
pdftotext -layout "$offer.pdf" "$offer.txt"
grep -q 'Angebot' "$offer.txt"
grep -q 'Wir freuen uns' "$offer.txt"
grep -q '15.12.2026' "$offer.txt"
if grep -Eq 'Entwurf|ZAHLUNGSZIEL|IBAN' "$offer.txt"; then exit 1; fi
# Compare the actual PDF geometry of both templates using identical line items.
pdftotext -bbox "$offer.pdf" "$offer.words"
pdftotext -bbox "$RUNNER_TEMP/invoice-1.pdf" "$RUNNER_TEMP/invoice.words"
python3 - "$offer.words" "$RUNNER_TEMP/invoice.words" <<'PYTEST'
import sys,xml.etree.ElementTree as ET
def coords(file,word):
    node=next(n for n in ET.parse(file).iter() if n.tag.endswith('}word') and n.text==word)
    return [float(node.get(key)) for key in ('xMin','yMin')]
for word in ('Testkunde','POS.','LEISTUNG','BETRAG','Webseite'):
    assert all(abs(a-b)<1 for a,b in zip(coords(sys.argv[1],word),coords(sys.argv[2],word))),word
PYTEST
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell pm grant de.waci.buchhaltung android.permission.CAMERA
adb shell am start -W -n de.waci.buchhaltung/.Main
for i in $(seq 1 35); do
 adb shell uiautomator dump /sdcard/window.xml >/dev/null || true
 if adb shell cat /sdcard/window.xml | grep -q 'Neuer Tresor'; then
   pid=$(adb shell pidof de.waci.buchhaltung | tr -d '\r')
   adb forward tcp:19222 localabstract:webview_devtools_remote_$pid
   python3 android/check-insets.py
   bash android/test-password.sh
   exit 0
 fi
 sleep 2
done
adb logcat -d -s chromium AndroidRuntime | tail -120
exit 1
