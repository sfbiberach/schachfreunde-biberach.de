# Redaktionsablauf für Blogbeiträge

Dieser Ablauf funktioniert von Hand oder mit dem [Blog-Skill](../plugins/schachfreunde-blog/README.md). GitHub ist der Ort für Entwurf, Prüfung und Freigabe. Ein bestimmter Assistent oder ein bestimmtes Postfach ist dafür nicht nötig.

1. **Einreichen.** Die Redaktion braucht den ausformulierten Text oder Stichpunkte, Name der Autorin oder des Autors, Datum und Anlass. Ergebnislisten möglichst als Originaldatei oder Link mitschicken. Bei Bildern Bildunterschrift, Quelle und Freigabe zur Veröffentlichung angeben.
2. **Vorbereiten.** Den Text natürlich formulieren und die Stimme des Autors erhalten. Titel und Zwischenüberschriften sollen die Orientierung erleichtern. Bestehende URLs bleiben bei Titeländerungen stabil. Die [Repository-Konventionen](../plugins/schachfreunde-blog/skills/create-schachfreunde-blog-post/references/repository-conventions.md) erklären Dateinamen, Anhänge und Metadaten.
3. **Prüfen.** Namen, Ergebnisse, Tabellen und Platzierungen mit dem gelieferten Material abgleichen. Widersprüche im Pull Request mit konkreten Zeilen und einer kurzen Rückfrage an den Autor markieren, statt Werte zu erraten. Prüfen, ob Titel, Gliederung und Artikelvorschau auch auf dem Handy gut funktionieren.
4. **Zur Freigabe vorlegen.** Einen Pull Request öffnen, die CI abwarten und dem Autor den PR-Link, die Cloudflare-Vorschau, eine kurze redaktionelle Rückmeldung und offene Prüfpunkte schicken. Wenn die Vorschau noch baut, das dazusagen, statt einen ungeprüften Link als fertig zu melden.
5. **Veröffentlichen.** Erst nach Freigabe durch die zuständige Person mergen. Anschließend den Produktions-Build und den öffentlichen Artikel prüfen. Eine Einsendung per Mail allein ist keine Veröffentlichungsfreigabe.

## Einreichung per E-Mail

Ein eigener Redaktionsalias kann Einsendungen an ein bestehendes Postfach weiterleiten. Ein Filter kennzeichnet die Nachrichten dort für die Redaktion. Der Empfang lässt sich mit einer Testmail von einer anderen Adresse als dem Weiterleitungsziel prüfen.

Eine Automatisierung darf im bestehenden Mailthread antworten, wenn die Redaktion sie dafür freigegeben hat und der Absender als berechtigter Vereinskontakt verifiziert ist. Links zu bereits veröffentlichten Berichten können direkt zurückgeschickt werden. Bei einem neuen Beitrag erhält der Absender nach Prüfung den Pull Request, die funktionierende Vorschau und redaktionelles Feedback. Nicht verifizierte Einsendungen prüft die Redaktion von Hand. Die Mail gibt keinen Beitrag für den Livegang frei.

Ohne Automatisierung kann die Redaktion dieselben Schritte manuell ausführen. Ein Assistenz-Postfach, das nur Mails vom eigenen Konto annimmt, ist kein direkter Eingang für Vereinsmitglieder.
