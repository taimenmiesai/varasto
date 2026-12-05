# Varasto

Puhelimella toimiva varastonhallinta, joka on tehty **Google Sheetsin ja Apps Scriptin** päälle.
Google Cloud -projektia, API-avaimia tai OAuth-asetuksia ei tarvita.

- Tuotteet tallentuvat Google Sheets -taulukon välilehdelle **Tuotteet**
  (nimi, hyllypaikka, määrä, väri, linkki kuvaan)
- Kuvat tallentuvat Google Driven kansioon **varasto** (luodaan automaattisesti, jos sitä ei ole)

## Ominaisuudet

- Tuotteen lisäys: kuva puhelimen kameralla tai galleriasta, nimi, hyllypaikka, määrä, väri
- Tuotelista hyllypaikan mukaan järjestettynä, pikkukuvien ja lisäyspäivän kanssa
- Kuvan napautus avaa kuvat koko näytölle (selaus pyyhkäisemällä)
- Haku nimellä, hyllypaikalla tai värillä
- Määrän muutos suoraan listasta (− / +)
- Tuotteen muokkaus ja poisto (vanha kuva siirtyy Driven roskakoriin)
- Tuotteita voi katsoa ja muokata myös suoraan taulukossa

## Asennus (noin 5 minuuttia, tehdään kerran)

### 1. Luo taulukko

1. Avaa [sheets.new](https://sheets.new) (luo uuden Google Sheets -taulukon).
2. Nimeä taulukko esim. **Varasto**.

### 2. Liitä skripti

1. Valitse taulukon valikosta **Laajennukset → Apps Script**.
2. Editoriin aukeaa tiedosto `Code.gs`. Poista sen sisältö ja liitä tilalle tämän repon tiedoston
   [`apps-script/Code.gs`](apps-script/Code.gs) sisältö.
3. Paina vasemmalla **Tiedostot**-kohdan **+** → **HTML**, ja anna nimeksi `Index`
   (tarkalleen näin, editori lisää päätteen `.html` itse).
4. Poista uuden tiedoston sisältö ja liitä tilalle tiedoston
   [`apps-script/Index.html`](apps-script/Index.html) sisältö.
5. Tallenna (💾 tai Ctrl+S).

### 3. Anna oikeudet

1. Valitse editorin yläpalkin funktiovalikosta **setup** ja paina **Suorita**.
2. Google pyytää lupaa: **Tarkista luvat** → valitse tilisi.
3. Jos näkyy "Google ei ole vahvistanut tätä sovellusta": paina **Lisäasetukset** →
   **Siirry projektiin Varasto (ei turvallinen)** → **Salli**.
   (Varoitus tulee, koska skripti on itse tehty eikä Googlen tarkastama. Skripti käyttää vain omaa taulukkoasi ja Driveasi.)
4. Taulukkoon ilmestyy välilehti **Tuotteet** ja Driveen kansio **varasto**.

### 4. Julkaise verkkosovelluksena

1. Paina oikealta ylhäältä **Ota käyttöön → Uusi käyttöönotto**.
2. Rattaan kuvakkeesta valitse tyypiksi **Verkkosovellus**.
3. Asetukset:
   - **Suorita käyttäjänä:** *Minä* (kaikki kuvat ja rivit tallentuvat sinun Driveesi ja taulukkoosi)
   - **Kenellä on käyttöoikeus:**
     - *Vain minä*, jos käytät sovellusta vain itse, tai
     - *Kuka tahansa, jolla on Google-tili*, jos muutkin (esim. Jani) käyttävät sitä. Silloin kuka tahansa,
       jolla on linkki, voi muokata varastoa, joten jaa linkki vain niille, joille se kuuluu.
4. Paina **Ota käyttöön** ja kopioi **Verkkosovelluksen URL-osoite** (päättyy `/exec`).
5. Avaa osoite puhelimella ja lisää se kotinäytölle (selaimen valikko → *Lisää kotivalikkoon* /
   Safarissa *Jaa → Lisää Koti-valikkoon*).

## Päivittäminen

Kun koodi muuttuu, liitä uudet `Code.gs` ja `Index.html` editoriin ja valitse
**Ota käyttöön → Hallinnoi käyttöönottoja → ✏️ → Versio: Uusi versio → Ota käyttöön**.
Näin osoite pysyy samana.

## Miten tiedot tallentuvat

Välilehti **Tuotteet**:

| Sarake | Sisältö |
|---|---|
| ID | Tuotteen tunniste (piilotettu) |
| Nimi, Hyllypaikka, Määrä, Väri | Tuotteen tiedot |
| Hyllypaikka (vanha) | Vanhan Hylly + Hyllypaikka -jaon paikka; liitetään Hyllypaikan perään (piilotettu) |
| Kuva | Linkki pääkuvaan Drivessa |
| Kuvien ID:t | Driven tiedostotunnukset pilkulla erotettuna, pääkuva ensin (piilotettu) |
| Lisätty, Muokattu | Aikaleimat |
| Pikkukuva | Pääkuvan pieni esikatselukuva listaa varten (piilotettu) |

Rivejä voi muokata suoraan taulukossa. Älä muuta ID-saraketta tai sarakkeiden järjestystä.
Kuvat pienennetään puhelimessa ennen lähetystä (pisin sivu 1600 px).

## Tiedostot

| Tiedosto | Sisältö |
|---|---|
| `apps-script/Code.gs` | Palvelinpuoli: taulukko, Drive-kansio, tallennus |
| `apps-script/Index.html` | Mobiilikäyttöliittymä (HTML, CSS ja JavaScript samassa tiedostossa) |
