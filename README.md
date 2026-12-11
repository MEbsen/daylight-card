# Dagslys til Home Assistant

[![Tilføj Dagslys til HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=MEbsen&repository=daylight-card&category=plugin)

Et selvstændigt dashboardkort med dagens længde og ændringen siden i går. Tæt på vendepunktet viser kortet ændringer under et halvt minut i sekunder. Se også, hvor meget lys der er på vej i morgen, hvordan ugen og måneden har ændret sig, og hvor mange dage der er til næste vendepunkt.

![Dagslyskortet med et eksempel fra januar](docs/dagslys.png)

Kortet bruger Home Assistants placering og tidszone. Solopgang og solnedgang er astronomiske beregninger med standardhorisont og atmosfærisk brydning. Solen bevæger sig langs buen og står på toppen ved lokal solmiddag. Før solopgang og efter solnedgang vises markøren dæmpet ved horisonten. Kortet følger dashboardets bredde og tema og respekterer enhedens indstilling for reduceret bevægelse.

## Installation

Brug knappen ovenfor, eller tilføj `https://github.com/MEbsen/daylight-card` som et brugerdefineret **Dashboard**-repo i HACS. Installér **Dagslys**, genindlæs browseren og vælg **Dagslys** i dashboardets kortvælger.

Til lokal afprøvning kan `daylight-card.js` kopieres til Home Assistants `config/www/` og registreres under **Indstillinger → Dashboards → Ressourcer** som JavaScript-modul med URL `/local/daylight-card.js`.

## Konfiguration

Du kan ændre titlen og slå sektionerne til og fra i korteditoren eller via YAML. Alle sektioner er slået til som standard.

```yaml
type: custom:daylight-card
title: Dagslys
show_sun_path: true
show_comparisons: true
show_season: true
```

## Udgivelse

Kør `npm run check` med Node.js 22 eller nyere. GitHub Actions validerer JavaScript og HACS og opretter en release med JavaScript-filen ved push af en commit til `main` med beskeden `Release v<version>`. Versionsnummeret skal matche `package.json`.

Visningen er inspireret af [Dagens Længde](https://dagenslaengde.dk/).
