# Redaktionsablauf für Blogbeiträge

Dieser Ablauf funktioniert von Hand oder mit dem [Blog-Skill](../plugins/schachfreunde-blog/README.md). GitHub ist der Ort für Entwurf, Prüfung und Freigabe. Ein bestimmter Assistent oder ein bestimmtes Postfach ist dafür nicht nötig.

1. **Einreichen.** Die Redaktion braucht den ausformulierten Text oder Stichpunkte, Name der Autorin oder des Autors, Datum und Anlass. Ergebnislisten möglichst als Originaldatei oder Link mitschicken. Bei Bildern Bildunterschrift, Quelle und Freigabe zur Veröffentlichung angeben.
2. **Vorbereiten.** Den Text natürlich formulieren und die Stimme des Autors erhalten. Titel und Zwischenüberschriften sollen die Orientierung erleichtern. Bestehende URLs bleiben bei Titeländerungen stabil. Die [Repository-Konventionen](../plugins/schachfreunde-blog/skills/create-schachfreunde-blog-post/references/repository-conventions.md) erklären Dateinamen, Anhänge und Metadaten.
3. **Prüfen.** Namen, Ergebnisse, Tabellen und Platzierungen mit dem gelieferten Material abgleichen. Widersprüche im Pull Request mit konkreten Zeilen und einer kurzen Rückfrage an den Autor markieren, statt Werte zu erraten. Prüfen, ob Titel, Gliederung und Artikelvorschau auch auf dem Handy gut funktionieren.
4. **Zur Freigabe vorlegen.** Einen Pull Request öffnen, die CI abwarten und dem Autor den PR-Link, die Cloudflare-Vorschau, eine kurze redaktionelle Rückmeldung und offene Prüfpunkte schicken. Wenn die Vorschau noch baut, das dazusagen, statt einen ungeprüften Link als fertig zu melden.
5. **Veröffentlichen.** Erst nach Freigabe durch die zuständige Person mergen. Anschließend den Produktions-Build und den öffentlichen Artikel prüfen. Eine Einsendung per Mail allein ist keine Veröffentlichungsfreigabe.

## Einreichung per E-Mail

Beiträge können an die betreuende Person geschickt werden. Wer einen persönlichen Dot nutzt, kann die Mail mit einem kurzen Arbeitsauftrag von seinem eigenen ChatGPT-Konto-Postfach weiterleiten. PR, Vorschau und Feedback gehen dann zuerst an diese Person, die sie an den Autor weitergibt. Direkte Einsendung oder Antwort über ein Assistenz-Postfach nur anbieten, wenn es externen Empfang und Versand nachweislich unterstützt.
