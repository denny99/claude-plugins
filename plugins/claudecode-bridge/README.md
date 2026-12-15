# claudecode-bridge

Mod für Claude Code: jede Sitzung auf diesem Mac erscheint als eigener Chat im Matrix-Messenger
über die Bridge [mautrix-claudecode](https://github.com/denny99/mautrix-claudecode) neben dem eigenen Synapse. Antworten
in diesem Chat gehen als Prompt zurück in die Sitzung.

## Was gespiegelt wird

| In Claude Code | Im Chat |
|---|---|
| Dein Prompt (getippt) | deine Nachricht (Double Puppet, du selbst) |
| Claudes Text | Nachricht des Ghosts „Claude · <Projekt>“ (Markdown) |
| Werkzeugaufruf | eine Zeile als Hinweis, z. B. „🔧 Bash: flutter test“; nie die Ausgabe |
| Freigabe nötig | Hinweis „⏸ Claude wartet auf eine Freigabe …“ |
| Claude arbeitet / ist fertig | Tippen an / aus |

Nicht gespiegelt: Denken, Werkzeug-Ausgaben, Subagenten, Meldungen anderer Sitzungen und Automatik, Slash-Befehle.
Jeder Text geht vorher durch `$.session.redact` (Zugangsdaten werden maskiert). Der Raumname ist die erste
Zeile des ersten Prompts; ein Worktree `<repo>/.claude/worktrees/<name>` zählt als Projekt `<repo>`.

## Antworten aus Matrix

Nur Text. Der Mod holt Antworten per Long-Poll ab und reicht sie mit `$.prompt.submit({ asUser: true })` ein: wie
von dir getippt, nach dem laufenden Schritt (wartet auf Leerlauf). Die Bridge setzt beim Abholen eine
Lesebestätigung des Ghosts. Antworten, die die Sitzung nicht abholt (Sitzung zu), verfallen nach 24 h oder mit
einem Neustart der Bridge.

**Freigaben (Permission-Prompts) gehen nicht aus Matrix.** Wartet Claude auf „Erlauben?“, steht im Chat nur ein
Hinweis; antworten musst du in Claude Code selbst. Eine Antwort aus Matrix wartet so lange.

## Einrichten

1. Bridge einrichten ([README der Bridge](https://github.com/denny99/mautrix-claudecode#setup)).
2. Mod installieren: `/plugin install claudecode-bridge --marketplace denny99/claude-plugins`
   (oder beim Entwickeln `claude --plugin-dir plugins/claudecode-bridge`).
3. Option **Bridge-Adresse** setzen (`http://<LAN-Adresse des Servers>:29343`), Token in die Zwischenablage holen
   (gibt nichts aus): `ssh <server> 'docker run --rm -v <daten>/claudecode:/d:ro alpine:latest cat /d/api-token' | pbcopy`
   und bei der Option **API-Token** einfügen. Es liegt dann im sicheren Speicher von Claude Code, nie in einer
   Datei dieses Repos.

Optionen: `enabled` (an/aus), `bridgeUrl` (leer bis gesetzt; die API sollte nur im LAN oder über VPN erreichbar sein),
`token`, `mirrorTools`. Ohne Token oder Adresse tut der Mod nichts.

Außer Haus erreicht der Mac die Bridge nicht; Zeilen bleiben dann in einer Warteschlange (höchstens 500, bis zum
Neuladen des Mods) und gehen nach, sobald die Bridge wieder antwortet.

## Prüfen

    claude plugin validate plugins/claudecode-bridge
    claude plugin test plugins/claudecode-bridge
    tsc -p plugins/claudecode-bridge   # sobald die Engine die Typen nach .claude-plugin/types gelegt hat
