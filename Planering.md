# Planering – slomp

_Projektplan upprättad vid projektets start._

## Idé

slomp är ett flerspelarspel där deltagarna gissar låtar utifrån korta ljudklipp, en
egen variant av Songless och Heardle. Man skapar ett rum, bjuder in vänner med en kod
och tävlar om att känna igen låtar snabbt. Ju kortare klipp man klarar att gissa på,
desto mer poäng.

## Mål och avgränsningar

- Realtids-flerspelarspel i webbläsaren, med privata rum (kod) och bläddringsbara
  publika rum.
- Flera spellägen: egna låtar eller slumpade hits.
- Gränssnitt som uppdateras live för alla spelare samtidigt.
- Ingen inloggning eller mobil-app. Identitet är tillfällig och knuten till rummet.
- Vi hyser inte musik själva, utan använder Deezers publika API.

## Teknikval

**Backend:** Python/FastAPI, PostgreSQL, Valkey/Redis för caching av ljud och omslag,
WebSockets för realtid, Deezers publika API för sökning och 30-sekunders klipp.

**Frontend:** SvelteKit, Svelte 5 (runes), TypeScript, TailwindCSS.

**Drift:** Nix/NixOS, dbmate för migreringar, strikt CORS och CSP.

Sökningarna, den största anropsvolymen, läggs i klienten. Det gör gränssnittet snabbt
så att användarna inte fryser upp, och låter oss göra fler förfrågningar totalt
eftersom Deezers ratelimits då räknas per spelare. Backend gör bara de anrop som måste
vara betrodda, som att hämta och klippa ljud.

## Etik kring att använda andras musik

Spelet bygger på att spela upp musik som andra äger rättigheterna till. Det kanske
inte är jätteetiskt. Principer:

- Vi hyser aldrig musik själva. Alla klipp hämtas från Deezers publika API.
- Vi använder bara korta preview-klipp och skär dessutom ner dem till någon sekund.
- Caching är tillfällig och har utgångstid.
- Projektet är ett skol- och hobbyprojekt utan vinstintresse. Sprids det brett måste
  rättighetsfrågan ses över.
- Artist, titel och omslag visas när rundan är slut, så att upphovspersonen krediteras.

## Funktioner

**Rum och lobby:** Skapa privata eller publika rum, gå med via kod eller live-listan,
rumsledare som styr inställningar och spelare, byta namn och synlighet, automatisk
ledarefterträdare, städning av tomma rum, åskådarläge för sena anslutningar.

**Spelfaser:** Lobby, val av låtar, spel och resultat, med omstart. Allt uppdateras i
realtid via WebSocket.

**Spellägen:**

- _Klassiskt:_ spelarna lämnar in egna låtar som spelas i rättvis round-robin-ordning.
  Den som lämnat in en låt gissar inte på den, och dubbletter slås ihop.
- _Slump:_ servern hämtar slumpade låtar från Deezers topplistor och alla gissar.

**Spelmekanik:** Rundan börjar med ett kort klipp som blir längre för varje fel
gissning (brackets). Ju kortare klipp man klarar, desto mer poäng. Slut på brackets
ger 0 poäng. Pickern gissar inte på sin egen låt. Valbara ledtrådar, konfigurerbar
maxtid och paus mellan rundor där facit visas.

**Anti-fusk:** Servern skär klippet till rätt längd per bracket, ID3-taggar strippas,
och omslaget visas suddigt/pixlat tills rundan är slut.

**Realtidssynk:** WebSocket per rum för alla händelser. Endast pickern ser
motståndarnas gissningar live, övriga ser bara hur långt andra kommit. Automatisk
återanslutning.

**Säkerhet:** Tillfällig identitet via sessionscookie (HTTPOnly, Secure i produktion),
WebSocket-auth via cookie och Origin-kontroll, strikt CORS och CSP.

## Arbetsplan

1. Grund: projektstruktur, Nix-miljö, databas, skelett för API och frontend.
2. Rum och lobby: sessioner, realtidslista, ledarroll.
3. Musik: Deezer-sökning, klipp, caching, server-side klippning, ID3-strippning.
4. Spelloop (klassiskt): val, rundor, brackets, poäng, resultat.
5. Realtid: WebSocket-händelser, picker-vy, återanslutning.
6. Anti-fusk: förvanskat omslag, server-side begränsningar, åskådarläge.
7. Slumpläge.
8. Putsning: säkerhet, felhantering, UI.

## Risker

- Deezers API kan stramas åt. API-koden ska vara isolerad och lätt att byta ut.
- Fusk motverkas med server-side klippning och förvanskning.
- Realtid medför tappade uppkopplingar och race conditions.
- Rättighetsfrågan måste bevakas om projektet växer utanför skolan.
