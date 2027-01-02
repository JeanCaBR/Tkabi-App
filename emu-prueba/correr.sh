P=com.tkabi.app.prueba
adb install -r -g /tmp/app.apk; adb logcat -c
foto(){ echo "=== $1"; adb exec-out screencap -p > /tmp/f-$1.png; adb shell dumpsys activity activities | grep -m1 -E "ResumedActivity" ; adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml | grep -o 'text="[^"]\{3,\}"' | head -25 | paste -sd' ' | cut -c1-900; }
adb shell am start -W -n $P/com.tkabi.app.MainActivity; sleep 30; foto 1-inicio
adb shell "am start -W -n $P/com.tkabi.app.MainActivity -a android.intent.action.VIEW -d 'https://tkabi-app.com/ver/?p=abcdef\&k=ghijkl'"; sleep 15; foto 2-enlace-nuevo
adb shell "am start -W -n $P/com.tkabi.app.MainActivity -a android.intent.action.VIEW -d 'https://jeancabr.github.io/Tkabi-App/'"; sleep 12; foto 3-inicio-viejo
adb shell "am start -W -n $P/com.tkabi.app.MainActivity -a android.intent.action.VIEW -d 'https://jeancabr.github.io/Tkabi-App/ver/?p=abcdef\&k=ghijkl'"; sleep 15; foto 4-enlace-viejo
echo "=== verificacion de enlaces"; adb shell pm verify-app-links --re-verify $P; sleep 25; adb shell pm get-app-links $P
adb shell "am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'https://tkabi-app.com/ver/?p=abcdef\&k=ghijkl'"; sleep 8; foto 5-enlace-sin-nombrar-app
echo "=== log"; adb logcat -d | grep -E "Capacitor.*(Loading|Handling local|error)|Capacitor/Console|FATAL|AndroidRuntime" | grep -v Handling | cut -c1-900 | tail -30
true
