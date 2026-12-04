# Varasto

Puhelimella toimiva varastonhallinta. Tuotteelle tallennetaan **nimi, kuva, hylly, hyllypaikka, määrä ja väri**.
Kuvat ja tuotelista tallennetaan kirjautuneen käyttäjän **Google Driveen kansioon `varasto`**
(kansio luodaan automaattisesti ensimmäisellä kirjautumisella).

## Ominaisuudet

- Tuotteen lisäys: kuva puhelimen kameralla tai galleriasta, nimi, hylly, hyllypaikka, määrä, väri
- Tuotelista, järjestetty hyllyn ja hyllypaikan mukaan, pikkukuvat
- Haku nimellä, hyllyllä, hyllypaikalla tai värillä
- Määrän muutos suoraan listasta (− / +)
- Tuotteen muokkaus ja poisto (poistettu kuva menee Driven roskakoriin)
- Voi lisätä puhelimen kotinäytölle (selaimen valikko → "Lisää kotivalikkoon")

## Miten tiedot tallentuvat

Sovellus on pelkkä staattinen verkkosivu (HTML + JavaScript), palvelinta ei tarvita.
Kaikki tieto on käyttäjän omassa Google Drivessa:

```
Oma Drive/
└── varasto/
    ├── tuotteet.json            ← tuotelista (nimi, hylly, paikka, määrä, väri, kuvan tunnus)
    ├── Kansiruuvi_M6x20_54bd047c.jpg
    └── ...
```

Kuvat pienennetään puhelimessa ennen lähetystä (pisin sivu 1600 px), jotta lähetys on nopea.

### Kirjautuminen ja Drive-oikeudet

Kirjautuminen tehdään Googlen omalla kirjautumisikkunalla (Google Identity Services).
Sovellus pyytää vain oikeuden **`drive.file`**: se näkee ja muokkaa **ainoastaan itse luomiaan tiedostoja**,
ei mitään muuta Drivessa. Tästä seuraa kaksi asiaa:

- Jos Drivessa on jo käsin tehty `varasto`-kansio, sovellus ei näe sitä ja luo oman `varasto`-kansionsa.
- Tiedot ovat sen Google-tilin Drivessa, jolla kirjaudutaan. Jos useamman ihmisen pitää nähdä sama varasto,
  kirjautukaa samalla Google-tilillä.

Kirjautuminen on voimassa noin tunnin kerrallaan; sen jälkeen Google kysyy tilin uudelleen.

## Käyttöönotto (tehdään kerran)

### 1. Google-tunnuksen luominen

1. Avaa [Google Cloud Console](https://console.cloud.google.com/) ja luo uusi projekti (esim. "Varasto").
2. **APIs & Services → Library**: hae **Google Drive API** ja paina **Enable**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - User type: **External**
   - Sovelluksen nimi: Varasto, tukisähköposti: oma osoite
   - Scopes: lisää `.../auth/drive.file`
   - **Audience → Test users**: lisää kaikkien käyttäjien Google-osoitteet
     (testitilassa vain listatut tilit pääsevät kirjautumaan; `drive.file` ei vaadi Googlen tarkastusta,
     joten sovelluksen voi myöhemmin myös julkaista "In production" -tilaan).
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins**:
     - `https://taimenmiesai.github.io`
     - (paikallista testausta varten) `http://localhost:8000`
   - Redirect URI -kenttää ei tarvita.
5. Kopioi saatu **Client ID** (päättyy `.apps.googleusercontent.com`) tiedostoon `config.js`:

   ```js
   GOOGLE_CLIENT_ID: "1234567890-abc.apps.googleusercontent.com",
   ```

   Client ID ei ole salaisuus, se saa olla julkisessa repossa. Client secretiä ei tarvita eikä sitä saa lisätä.

### 2. Julkaisu GitHub Pagesiin

1. GitHubissa: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Jokainen push `main`-haaraan julkaisee sivun osoitteeseen
   **https://taimenmiesai.github.io/varasto/**

### Paikallinen testaus

```sh
python3 -m http.server 8000
# avaa http://localhost:8000
```

## Tiedostot

| Tiedosto | Sisältö |
|---|---|
| `index.html` | Sivun rakenne (kirjautuminen, lista, lomake) |
| `app.js` | Käyttöliittymän logiikka, kuvien pienennys |
| `drive.js` | Google-kirjautuminen ja Drive-kutsut |
| `config.js` | Google Client ID ja kansion nimi |
| `styles.css` | Mobiiliulkoasu |
| `.github/workflows/pages.yml` | Julkaisu GitHub Pagesiin |
