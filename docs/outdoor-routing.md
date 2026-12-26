# Nieuwe fietsroute

Open **Ontdekken → Routeplanner → Nieuwe fietsroute**. Klik een startpunt voor een rondrit, of kies de modus A naar B en klik de punten in volgorde. Bereken daarna de route. De geselecteerde route kan als GPX worden gedownload.

## Routebron

De Netlify-functie `/api/outdoor-route` controleert de vRide-inlog en berekent de route over het wegennet.

- Met `ORS_API_KEY` in de serveromgeving gebruikt de functie OpenRouteService, zoals Askbaro. Gebruik een eigen sleutel met voldoende quotum.
- Zonder die sleutel gebruikt de functie de publieke BRouter-server. Deze gedeelde server kan bij drukte of lange routes weigeren. Configureer OpenRouteService voor een voorspelbaarder gebruik.
- De sleutel blijft op de server. Plaats hem nooit in `assets`, de browserconfiguratie of Git.
- Windvoorkeur gebruikt de actuele windrichting bij het startpunt via Open-Meteo. Als die ontbreekt, wordt de richting vrij gekozen en toont de planner een melding.

Een rondrit krijgt maximaal twee verschillende kandidaten. De gewenste afstand en windrichting zijn benaderingen. Controleer de route op actuele afsluitingen en toegankelijkheid. De geschatte stijging komt uit de hoogtepunten van de routebron en kan ruis bevatten.

## Onbekende wegen

Wanneer de Strava-rittenkaart al is geladen, kan **Nieuwe wegen eerst** kandidaten lokaal rangschikken op het geschatte aandeel dat niet dicht bij geladen ritlijnen ligt. De vergelijking gebruikt vereenvoudigde Strava-lijnen en is daardoor indicatief. De ritgeschiedenis wordt niet naar de routebron gestuurd. Alleen gekozen en afgeleide routepunten worden verzonden.

## Controle

Voer `node --test netlify/functions/test/outdoor-routing.test.mjs` uit voor de routertests. `node tools/strava-world-map-browser-probe.mjs` controleert de kaart en de gebruikersstroom met testgegevens.
