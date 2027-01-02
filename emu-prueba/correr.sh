P=com.tkabi.app.prueba; S=$P/com.tkabi.app.GuardiaService
nohup python3 emu-prueba/servidor.py > /tmp/srv.log 2>&1 < /dev/null &
SV=$!
adb install -r -g /tmp/app.apk
adb shell am start -W -n $P/com.tkabi.app.MainActivity; sleep 15; adb shell input keyevent HOME
H=$(( ($(date +%s)+80000)*1000 ))
printf 'pids=p1x\ntit.p1x=La Gloria\nuid=u1\nrefresco=R\nllave=K\nid=1\nhasta=%s\n' $H > /tmp/g.cfg
adb push /tmp/g.cfg /data/local/tmp/g.cfg; adb shell chmod 644 /data/local/tmp/g.cfg
adb shell "run-as $P mkdir -p files/tracks; run-as $P cp /data/local/tmp/g.cfg files/tracks/guardia.cfg; run-as $P ls -l files/tracks"
adb logcat -c
adb shell am start-foreground-service -n $S; sleep 8
ver(){ echo "=== $1"; adb shell dumpsys notification --noredact | grep -A14 "NotificationRecord(.*$P" | grep -E "NotificationRecord|channel=|android.title|importance|mIntercept|flags" | cut -c1-260; echo "-- audio"; adb shell dumpsys audio | grep -E 'usage=USAGE_ALARM' | tail -3; adb shell dumpsys audio | grep -iE "USAGE_ALARM.*state|STREAM_ALARM" -A3 | head -14; echo "-- vibra"; adb shell dumpsys vibrator_manager 2>/dev/null| grep -iE "mCurrentVibration|$P" | head -4; adb exec-out screencap -p > /tmp/f-$1.png; }
ver 1-activa
touch /tmp/ap; sleep 75; ver 2-apoyo; adb shell cmd statusbar expand-notifications; sleep 3; ver 2b-apoyo-panel; adb shell cmd statusbar collapse
adb shell input keyevent SLEEP; touch /tmp/hay; sleep 75; ver 3-peligro-bloqueado
adb shell input keyevent WAKEUP; sleep 2; adb shell wm dismiss-keyguard; sleep 2; adb shell cmd statusbar expand-notifications; sleep 3; ver 4-panel; adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml | grep -o 'text="[^"]\{3,\}"' | head -24
echo "=== canales"; adb shell dumpsys notification --noredact | grep -E "NotificationChannel\{mId='(guardia|emerg)" | cut -c1-400 | sort -u | head
echo "=== log"; adb logcat -d | grep -E "Tkabi|AndroidRuntime|GuardiaService|MediaPlayer|ForegroundService|FATAL" | tail -50 | cut -c1-260
for i in 2b-apoyo-panel 4-panel; do python3 -c "
import base64,io
from PIL import Image
i=Image.open('/tmp/f-$i.png').convert('RGB');i.thumbnail((420,900));b=io.BytesIO();i.save(b,'JPEG',quality=60);print('IMG$i '+base64.b64encode(b.getvalue()).decode())"; done
kill $SV
true
