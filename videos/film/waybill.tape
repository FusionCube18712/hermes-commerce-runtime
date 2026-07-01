Output videos/waybill.mp4

Set Shell "bash"
Set FontSize 16
Set Width 1320
Set Height 900
Set Padding 24
Set Margin 0
Set TypingSpeed 60ms

Hide
Type "export HERMES_USE_LIVE=1 HERMES_FILM_SPEED=1.0 FORCE_COLOR=3 NO_UPDATE_NOTIFIER=1"
Enter
Type "clear"
Enter
Show

Type "npm run film:waybill"
Sleep 600ms
Enter
Sleep 25s
