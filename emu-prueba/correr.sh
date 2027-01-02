P=com.tkabi.app.prueba
adb install -r -g /tmp/app.apk; adb logcat -c
adb shell am start -n $P/com.tkabi.app.MainActivity; sleep 1; adb exec-out screencap -p > /tmp/f-0.png; sleep 1; adb exec-out screencap -p > /tmp/f-1.png; sleep 25; adb exec-out screencap -p > /tmp/f-2.png
adb shell input keyevent HOME; sleep 3; adb shell input swipe 300 1100 300 200 200; sleep 4; adb exec-out screencap -p > /tmp/f-3.png
for i in 0 1 2 3; do python3 -c "
import base64,io
from PIL import Image
i=Image.open('/tmp/f-$i.png').convert('RGB');i.thumbnail((420,900));b=io.BytesIO();i.save(b,'JPEG',quality=60);print('IMG$i '+base64.b64encode(b.getvalue()).decode())"; done
adb logcat -d | grep -E "FATAL|AndroidRuntime: |Resources\\\$NotFound" | tail -5
true
