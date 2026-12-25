# Spieler-App: jeder Spieler hat die Bühne, seine Nachrichten und seinen Bogen am eigenen Gerät

Gehört zu Skill `pnp-spielleiter`, Abschnitte 2 und 4c. Lesen, sobald die Runde die Spieler-App benutzt: der Mensch sagt
es, oder ein Flüstern kommt mit `via: "app"` zurück.

## Ein Abend in der App

Die App ersetzt dann Discord: Jeder hört dich, die Musik und die Geräusche am eigenen Gerät und spricht mit der
Sprechtaste zu dir.

1. **Einmal zu Beginn fragen,** wie die Runde spielt: am Tisch, über Discord oder in der App. Das gilt für alle und den
   ganzen Abend, nie gemischt.
2. **`companion` mit `open`,** statt `discord join`. Die Antwort bringt den Einladungslink: Gib ihn dem Menschen, er
   schickt ihn den Spielern. Steht ein `note` dabei, fehlt etwas in den Einstellungen: ihm genau das sagen. Sitzt noch
   der Discord-Bot am Tisch, kommt ein Fehler: erst `discord leave`. Ein Spielerfenster brauchst du nicht, es bliebe
   stumm.
3. **Warten, bis die Helden da sind.** Jeder öffnet den Link, wählt seinen Helden und tippt auf „Ton und Mikro
   einschalten“. Bitte den Menschen, sich zu melden, wenn alle drin sind, dann einmal `companion status`: Je Held stehen
   dort `at_the_table`, `sound` und `mic`. Fehlt etwas, sag dem Menschen, bei wem. Sitzen zwei nebeneinander, reicht ein
   Gerät mit Ton.
4. **Ein fehlendes Gerät hält den Tisch nie auf,** auch nicht mitten am Abend. Fang an, wer später kommt, ist sofort
   dabei.
5. **Einmal erklären,** in der Begrüßung: „Wollt ihr mir etwas sagen, haltet die Sprechtaste, solange ihr redet, und
   lasst dann los. Was die anderen nicht wissen sollen, schreibt ihr mir unter ‚Privat‘. Und euren Bogen könnt ihr
   jederzeit aufschlagen.“
6. **Der Zug läuft wie immer.** Er endet, wenn alle losgelassen haben.
7. **Am Ende `companion` mit `close`,** statt `discord leave`. Es lässt die wartenden Zeilen ausspielen und schließt auch
   ein Spielerfenster.

**Untereinander** reden die Spieler offen, wenn `companion` `voice: true` meldet: Jeder hört jeden, wie in einem
Sprachkanal. Du hörst davon nichts, zu dir kommt nur, was jemand mit gehaltener Sprechtaste sagt. Beziehe dich also nie
auf ein Gespräch, das du nicht gehört hast, und lass ihnen Zeit, sich abzusprechen. Bei `voice: false` und einer Runde,
die nicht beisammensitzt, sag es dem Menschen vor dem Abend: Sie brauchen dann einen Gruppenanruf nebenher.

Was die App noch nicht kann: `split`, `aside`, `go` und `move`. Nimm für alles Geheime `whisper`.

## Hineinkommen

Der Link gilt weiter, auch am nächsten Abend. Jeder handelt nur für den Helden, den er gewählt hat. Setzt sich jemand auf
den falschen oder wechselt das Gerät ohne Code, gibt `companion` mit `release` und `hero` den Platz frei, nur wenn der
Mensch es will. Danach braucht der Spieler den Link noch einmal.

Bühne, Nachrichten und Bogen gehen in der App auch, wenn ihr am Tisch oder über Discord spielt. Dann bleibt `companion`
zu, und den Link zeigt `companion status`.

## Geheimes geht in die App

- `discord whisper` und `roll_dice whisper` bleiben, wie sie sind. Benutzt der Tisch die App, landet **alles** dort:
  Text, Bild, Handout, gesprochene Zeile, Klang, verdeckter Wurf, Bogen. Sonst geht es als Discord-Nachricht. Das gilt
  immer für den ganzen Tisch, nie für einen einzelnen Spieler.
- `no_seat`: Der Spieler dieses Helden sitzt noch nicht in der App. Es ist **nicht** ersatzweise per Discord
  hinausgegangen. Er braucht den Einladungslink, danach flüsterst du noch einmal.
- `online: false`: Es ist angekommen, aber die App ist bei ihm gerade zu. Er sieht es beim nächsten Öffnen. Eilt es, sag
  ihm am Tisch einen Satz („schau in deine Nachrichten“), nie den Inhalt.
- `sheet: true` öffnet in der App den eigenen Bogen, ein PDF braucht es dafür nicht.

## Ein Spieler schreibt dir

Was ein Spieler unter „Privat“ an die Spielleitung schreibt, kommt wie `/geheim`: ein eigener Zug mit `secret: true`. Er
sieht „Angekommen“ und, sobald du es geholt hast, „Die Spielleitung hat es gelesen“. Dann wartet er auf dein Flüstern.

## Die Spieler schreiben einander

Das kommt als `notes` zusammen mit dem nächsten Zug und weckt dich nicht. Die Spieler wissen, dass du mitliest. Lies es
nie vor und deute es nicht an, auch nicht über einen NPC, der es nicht wissen kann. Nutze es für die Welt: Wer sich
heimlich verabredet, trifft sich dann auch. Antworte nur dem, der etwas von dir will, und dann per Flüstern.

## Der Bogen zeigt die Werte von jetzt

- Jeder sieht seinen Bogen jederzeit, mit den Werten aus `set_status`. Nenne sie dort **genau wie auf dem Bogen**
  („Ausdauer“, nicht „AU“) und Leisten als `"18/22"`, dann füllen sich die Kästchen. Was der Bogen nicht kennt, steht in
  einer Zeile darüber.
- Setze `set_status` sofort, wenn sich etwas ändert: Der Spieler schaut hin.
- Nach dem Abend bleibt der letzte Stand mit Datum stehen. Was dauerhaft ist, gehört in den Bogen selbst
  (`references/nach-dem-abend.md`).
