# Vride: voorbereiding Firebase en multi-user

Status 29 november 2026: Google-aanmelding, Firebase UID-scoping, privéopslag in Firestore, expliciete lokale import, synchronisatieconflicten, RTDB-aanwezigheid met opt-in en lokale rules zijn in de workspace gebouwd. Firestore-regels zijn met de emulator getest. De regels zijn nog niet naar Firebase gepubliceerd en live-aanmelding is niet getest. De bestaande lokale Node-server blijft een prototype; publiceer die niet op internet.

## Bestaande gegevens

| Gegeven | Nu | Gewenste bestemming / aandachtspunt |
| --- | --- | --- |
| Account en kledingkeuze | `.vride-local/users.json`; lokaal wachtwoord en kleding | Firebase Authentication met Google; kleding in privéprofiel. Oude wachtwoorden niet migreren. |
| Instellingen | Browser, `vride-settings-v1` | Persoonlijke instellingen per Firebase-gebruiker; wijzigingen en conflictsituaties expliciet afhandelen. |
| Wereldkaartkeuze | Browser, `vride-world-map-setup` | Persoonlijke voorkeur. |
| GPX-bibliotheek en geselecteerde route | Browser, `vride-gpx-library-v1`, `vride-custom-route` | Privé per gebruiker; rekening houden met bestandsgrootte en limieten. |
| Ritten | Browser, `icsa-activities-v1`; oude `golden-hour-ride-log` | Privé per gebruiker; behoud stabiele rit-ID's en voorkom dubbele imports. |
| Actieve rit | Browser, `icsa-active-ride-v1` | Lokaal herstel na onderbreking; geen automatische overschrijving tussen apparaten. |
| Exportvoorkeuren | Browser, `icsa-export-preferences` | Accountvoorkeuren, behalve apparaatgebonden doelen. |
| Exportmap | IndexedDB `icsa-export-settings` | Lokaal: een browsermap-handle is apparaat- en toestemmingsgebonden. |
| Trainer en hartslagmeter | Browser, `golden-hour-ride-trainer`, `vride-heart-rate-device` | Lokaal per browser/apparaat; Bluetooth-toestemming blijft apparaatgebonden. |
| Helling, geluidmigratie | Browser, `golden-hour-ride-hills`, `vride-sound-default-off-v1` | Helling als voorkeur beoordelen; migratievlag is lokaal en hoeft niet mee. |
| Privacykeuze en taal | Browseropslag en cookie | Per keuze beoordelen of die apparaatgebonden blijft; privacytekst actualiseren. |
| Strava-tokens en uploadstatus | `.vride-local/users.json` | Tokens uitsluitend in beveiligde serveromgeving; opnieuw koppelen is veiliger dan automatische overdracht. |
| Aanwezigheid en posities | Geheugen van lokale Node-server | Gedeelde tijdelijke aanwezigheid, met expliciete privacykeuze, disconnect en verloop. |

Accountgegevens in de browser worden momenteel onder `account:<lokaal-id>:...` opgeslagen; oudere sleutels zonder accountprefix bestaan mogelijk ook. De gebruiker heeft aangegeven dat lokale testgegevens zoals testritten weg mogen. Bewaar die tijdens de bouw totdat de vervanging werkt. Een eventuele import mag de gebruiker nooit automatisch aan een Google-account koppelen. Browsergegevens op andere apparaten zijn niet vanaf deze computer te inventariseren.

## Technische randvoorwaarden

1. Firebase Authentication met Google; gebruik Firebase UID als eigenaarsidentiteit. Controleer tokens op elke beschermde serveraanroep.
2. Firestore voor privéprofielen, voorkeuren, ritten en routeverwijzingen. Rules moeten alle toegang standaard weigeren en eigendom per document afdwingen. Test met ten minste twee gebruikers en een niet-ingelogde bezoeker in de emulator. Houd rekening met Firestore-documentlimieten en omvangrijke ritmonsters en GPX-data.
3. Multiplayer vraagt gedeelde, kortlevende positiegegevens en duidelijke toestemming. Firebase documenteert aanwezigheid met Realtime Database en `onDisconnect`; werk route-gefilterd en beperk gegevens, updatefrequentie en bewaartermijn. Houd rekening met meerdere gelijktijdige apparaten per account.
4. Een servercomponent blijft nodig voor Strava: OAuth-state, veilig bewaren en vernieuwen van tokens, uploadrechten, dubbele uploads en callbacks. Admin-credentials en Strava-geheimen horen nooit in de browser. Firebase Admin SDK omzeilt Security Rules; backend-autorisatie blijft noodzakelijk.
5. Bepaal offlinegedrag en synchronisatie expliciet: geef een fout of wachtrij zichtbaar aan, bescherm een actieve rit tegen dataverlies en voorkom stille overschrijving op meerdere apparaten.
6. Gebruik HTTPS, beveiligingsheaders, passende toegangsbeperking en kostenbewaking. Test authenticatie, autorisatie, privacy, synchronisatie, herstel, migratie en multiplayer met twee onafhankelijke accounts voordat iets openbaar wordt.
7. Pas de privacyverklaring en verwijder- en exportmogelijkheden aan op de daadwerkelijk ingevoerde opslag en verwerkingen.

## Nog nodig voor ingebruikname

Het aparte project `vride-a18fa` staat op het Spark-abonnement. Google-aanmelding is ingeschakeld, Firestore staat in `europe-west4` en Realtime Database in `europe-west1`. Beide databases zijn bij aanmaak volledig afgeschermd. De lokale regels staan in `firestore.rules` en `firebase/database.rules.json`; Firestore-eigendom, cross-user weigering en server-only Strava-data zijn emulator-getest. De regels zijn nog niet gepubliceerd. De webclient is lokaal aangesloten; controleer de geautoriseerde domeinen en test Google-aanmelding op localhost en het uiteindelijke HTTPS-domein. Automatische Firestore-back-ups vereisen volgens de console een Blaze-abonnement. De Firebase CLI kon eerder geen projectlijst ophalen; de console is wel bereikbaar.

De daadwerkelijke frontend, backend, security rules, migratie en tests zijn nog te implementeren. Zolang die ontbreken is dit document geen beveiligings- of releasegoedkeuring.

Referenties: [Google-aanmelding](https://firebase.google.com/docs/auth/web/google-signin), [Firestore Security Rules](https://firebase.google.com/docs/firestore/security/get-started), [aanwezigheid](https://firebase.google.com/docs/firestore/solutions/presence).
