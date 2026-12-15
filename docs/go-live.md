# Pornirea site-ului pe ridex.ro

Ghid pentru tine. Nimic de aici nu a fost făcut încă: fiecare pas îl faci tu, în ordinea de mai jos.
Întâi formularele (pașii 1–3), apoi mutarea pe ridex.ro (pașii 4–7).

Ce face site-ul azi: formularele nu trimit nimic nicăieri (pe ridex-moto.vercel.app se aruncă),
iar Google e rugat să nu indexeze nicio pagină. Totul se schimbă doar prin setările de mai jos.

## 1. Brevo: cheia, lista, expeditorul, domeniul, IP-urile

1. **Cheia API.** În Brevo, meniul din dreapta sus > **SMTP & API** > fila **API Keys** >
   **Generate a new API key**. Dă-i un nume (de ex. `site-ridex`) și copiaz-o: Brevo o arată o singură dată.
   Nu o trimite nimănui pe chat sau pe e-mail; o pui direct în Vercel (pasul 2).
2. **Lista de newsletter.** **Contacts** > **Lists**. Folosește lista existentă sau creează una
   (de ex. „Newsletter site”). Numărul din coloana **ID** e `BREVO_LIST_ID`.
   La **Contacts** > **Settings** > **Contact attributes** trebuie să existe `FIRSTNAME` și `LASTNAME`
   (de obicei sunt acolo din start).
3. **Expeditorul.** **Senders, Domains & Dedicated IPs** > **Senders** > **Add a sender**: pune adresa de pe
   care vor pleca e-mailurile cu formulare (de ex. `office@ridex.ro`) și confirmă codul primit pe ea.
4. **Domeniul: obligatoriu, înainte de pasul 3.** E-mailurile pleacă de la `office@ridex.ro` spre
   `office@ridex.ro`, prin serverele Brevo. Fără autentificarea domeniului, dacă `ridex.ro` are o regulă
   DMARC `quarantine` sau `reject`, serverul de e-mail al școlii le pune la spam sau le aruncă, fără niciun
   mesaj de eroare: formularul pare trimis, dar înscrierea nu ajunge.
   **Senders, Domains & Dedicated IPs** > **Domains** > **Add a domain** > `ridex.ro` > **Authenticate**.
   Dacă Brevo îți oferă autentificarea automată prin Cloudflare, alege varianta în care adaugi tu
   înregistrările, ca să vezi exact ce se schimbă. Brevo îți arată înregistrările; în Cloudflare > `ridex.ro`
   > **DNS** > **Records** le adaugi **exact cu valorile din Brevo**. De obicei sunt:

   | Tip | Nume în Cloudflare | Ce e | Proxy |
   |---|---|---|---|
   | `TXT` | `@` | codul Brevo (`brevo-code:…`) | (TXT nu are nor) |
   | `CNAME` | `brevo1._domainkey` | cheia DKIM 1 | **DNS only** (nor gri) |
   | `CNAME` | `brevo2._domainkey` | cheia DKIM 2 | **DNS only** (nor gri) |
   | `TXT` | `_dmarc` | regula DMARC (doar dacă nu există deja una, vezi mai jos) | (TXT nu are nor) |

   - Unele conturi Brevo dau DKIM ca un singur `TXT` cu numele `mail._domainkey` în loc de cele două
     `CNAME`: pui ce îți arată Brevo.
   - La `CNAME`, Cloudflare pornește din start norul portocaliu: dă click pe el până devine **gri (DNS only)**.
     Cu nor portocaliu DKIM nu se verifică.
   - La nume scrii doar partea din tabel (`brevo1._domainkey`); Cloudflare adaugă singur `.ridex.ro`. Dacă
     în listă apare `…ridex.ro.ridex.ro`, numele e greșit: corectează-l.
   - **DMARC: o singură înregistrare.** Caută înainte în listă un `TXT` cu numele `_dmarc`. Dacă există,
     **nu adăuga altul** (două înregistrări DMARC strică verificarea pentru tot e-mailul `ridex.ro`) și nu
     o lăsa pe Brevo să o înlocuiască: o păstrezi pe cea existentă. Dacă nu există, adaugi valoarea din Brevo.
   - **SPF: tot o singură înregistrare.** Dacă Brevo îți cere și SPF (`include:spf.brevo.com`), nu adăuga
     un al doilea `TXT` care începe cu `v=spf1`: editezi `TXT`-ul `v=spf1` existent și pui
     `include:spf.brevo.com` înainte de ultimul cuvânt (`~all` sau `-all`). Două înregistrări SPF strică
     tot e-mailul `ridex.ro`. Dacă Brevo nu cere SPF, nu atingi SPF-ul.
   - Nu modifica și nu șterge MX-urile și celelalte înregistrări care există.

   Apoi în Brevo apeși **Verify** / **Authenticate this email domain**. Merge să treacă de la câteva minute
   la 48 de ore. **Nu treci la pasul 3** până nu scrie la `ridex.ro` **Authenticated** (toate liniile bifate).
5. **IP-urile: oprește blocarea pentru cheia API, înainte de pasul 3.** Meniul cu numele tău, din dreapta
   sus > **Security** > **Authorised IPs** (sau **Authorized IPs**). Dacă blocarea IP-urilor necunoscute e
   pornită pentru **API keys**, apasă **Deactivate blocking** pentru API. Vercel trimite de pe IP-uri care se
   schimbă, deci o listă de IP-uri permise nu poate ține pasul: cu blocarea pornită, Brevo refuză fiecare
   formular (`brevo-error 401`). Brevo poate reporni singur blocarea mai târziu: dacă apare din nou `401`,
   te uiți întâi aici.

## 2. Vercel: variabilele

În Vercel, proiectul **ridex** > **Settings** > **Environment Variables**. Pentru fiecare: **Add New**,
scrii numele și valoarea, la **Environments** bifezi doar **Production**, apoi **Save**.

| Nume | Valoare | Ce face |
|---|---|---|
| `BREVO_API_KEY` | cheia de la 1.1 (bifează **Sensitive**) | pornește trimiterea prin Brevo |
| `BREVO_LIST_ID` | numărul de la 1.2, de ex. `7` | lista în care intră abonații |
| `FORM_NOTIFY_TO` | adresa școlii, de ex. `office@ridex.ro` | unde vin înscrierile și mesajele |
| `FORM_SENDER_EMAIL` | expeditorul verificat la 1.3 (pe domeniul autentificat la 1.4) | de pe ce adresă pleacă |
| `SITE_LIVE` | `1` | **doar la pasul 6**, nu acum |

`BREVO_API_BASE` nu se pune: e doar pentru teste.

## 3. Redeploy și proba formularelor (tot pe ridex-moto.vercel.app)

Doar după 1.4 (domeniul **Authenticated**) și 1.5 (blocarea IP oprită pentru API).

1. **Deployments** > ultimul deploy de **Production** > **⋯** > **Redeploy**. Variabilele noi se aplică
   doar unui deploy nou.
2. Pe https://ridex-moto.vercel.app trimite o înscriere de test, un mesaj din /contact/ și o abonare la
   newsletter (cu bifa de acord). Trebuie să apară: 2 e-mailuri la `FORM_NOTIFY_TO`, cu toate câmpurile și
   semnătura atașată (Reply merge direct la cel care a completat), plus contactul în lista de la 1.2.
3. Dacă vezi pagina „Trimiterea nu a reușit”: în Vercel > **Logs** cauți `[inbox]`. Lângă formular scrie
   motivul (de ex. `config-missing FORM_NOTIFY_TO` sau `brevo-error 401`). La `401`, verifică cheia și
   pasul 1.5 (blocarea IP-urilor). Dacă vezi „Trimiterea nu a fost confirmată” (în log `brevo-timeout` sau
   `brevo-unreachable`), Brevo nu a răspuns la timp: uită-te întâi în căsuța `FORM_NOTIFY_TO` și în lista
   Brevo dacă a ajuns totuși, apoi încearcă din nou.
4. Dacă formularul duce la pagina de „trimis”, dar e-mailul nu apare nici la spam: în Brevo >
   **Transactional** > **Logs** (sau **Real-time**) vezi dacă a plecat. Dacă a plecat și tot nu ajunge,
   cel mai probabil domeniul nu e încă autentificat: înapoi la 1.4.
5. Șterge apoi contactele și e-mailurile de test.

Înscrierile la cursuri nu adaugă pe nimeni la newsletter: în lista Brevo intră doar cine se abonează
explicit (banda de newsletter sau pagina /abonare/), cu bifa de acord.

## 4. Vercel: adaugă domeniile

Proiectul **ridex** > **Settings** > **Domains** > **Add**: `www.ridex.ro`, apoi `ridex.ro`.
Pune `ridex.ro` să facă **redirect** spre `www.ridex.ro` (adresa principală a site-ului e cu www).
Vercel îți arată pentru fiecare domeniu înregistrarea DNS de care are nevoie: **folosește exact valorile
afișate acolo**.

## 5. Cloudflare: schimbă doar 2 înregistrări

Notează înainte valorile vechi (o captură de ecran a listei DNS e suficientă), ca să poți reveni.
În Cloudflare > `ridex.ro` > **DNS** > **Records**:

| Tip | Nume | Valoare | Proxy |
|---|---|---|---|
| `A` | `ridex.ro` (`@`) | IP-ul arătat de Vercel (de obicei `76.76.21.21` sau `216.198.79.1`) | **DNS only** (nor gri) |
| `CNAME` | `www` | ținta arătată de Vercel (de ex. `cname.vercel-dns.com`) | **DNS only** (nor gri) |

- Editezi înregistrarea `A` existentă pentru `ridex.ro`. Dacă `www` e acum de tip `A`, o ștergi și adaugi
  `CNAME`-ul de mai sus.
- Dacă există și înregistrări `AAAA` pentru `ridex.ro` sau `www`, șterge-le: altfel unii vizitatori ajung tot
  la site-ul vechi.
- **Nu atinge** MX, TXT (SPF, DKIM, DMARC, Brevo), `CNAME`-urile `brevo1._domainkey` / `brevo2._domainkey`
  sau alte nume (mail, ftp etc.): e-mailul merge ca înainte.
- **CAA.** Caută în listă înregistrări de tip `CAA` (filtrează după tip). Dacă nu e niciuna, nu faci nimic.
  Dacă există măcar una, adaugi încă una, altfel Vercel nu poate face certificatul HTTPS și site-ul nu
  pornește pe ridex.ro: **Add record** > tip `CAA`, nume `@`, **Flags** `0`, **Tag** „Only allow specific
  hostnames” (`issue`), **CA domain name** `letsencrypt.org`. Pe scurt: `0 issue "letsencrypt.org"`. Nu
  șterge `CAA`-urile care există.
- De ce **DNS only**: Vercel face singur certificatul HTTPS și cache-ul. Cu norul portocaliu (proxy),
  certificatul se poate bloca și apar redirecționări în buclă.

În câteva minute, în Vercel > **Domains**, ambele domenii trebuie să arate **Valid Configuration**, iar
certificatul trebuie să fie emis (fără eroare de certificat). Dacă rămâne blocat la certificat, verifică
din nou CAA-ul de mai sus.

## 6. Pornește indexarea

Abia acum adaugi `SITE_LIVE` = `1` (doar **Production**, ca la pasul 2) și faci din nou **Redeploy**.
Fără el, paginile cer în continuare „noindex”. Adresa ridex-moto.vercel.app rămâne neindexată oricum:
acolo serverul trimite mereu antetul `X-Robots-Tag: noindex`.

## 7. Verifică

În Terminal (sau cere-mi să rulez eu verificările, doar citire):

```bash
curl -sI https://ridex.ro/ | grep -i '^location'
```
Trebuie să arate `https://www.ridex.ro/`.

```bash
curl -s https://www.ridex.ro/ | grep -o '<meta name="robots"[^>]*>'
```
Trebuie să înceapă cu `index, follow` (nu `noindex`).

```bash
curl -sI https://www.ridex.ro/ | grep -i x-robots-tag
```
Nu trebuie să afișeze nimic.

```bash
curl -sI https://ridex-moto.vercel.app/ | grep -i x-robots-tag
```
Trebuie să scrie `noindex, nofollow`.

```bash
dig +short MX ridex.ro
```
Trebuie să fie aceleași servere de e-mail ca înainte.

```bash
dig +short TXT _dmarc.ridex.ro
```
Trebuie să fie **o singură** linie care începe cu `v=DMARC1`.

```bash
dig +short TXT ridex.ro | grep -c 'v=spf1'
```
Trebuie să fie `1` (sau `0` dacă domeniul nu a avut niciodată SPF), niciodată `2`.

La final, trimite încă o dată un formular de pe www.ridex.ro și, în Google Search Console, trimite
harta site-ului: `https://www.ridex.ro/sitemap.xml`.

**Dacă ceva nu merge:** pui înapoi în Cloudflare valorile notate la pasul 5 și ștergi `SITE_LIVE` din
Vercel. Site-ul vechi revine în câteva minute.
