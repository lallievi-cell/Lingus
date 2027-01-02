# Lingus

Un gioco di sopravvivenza e civiltà nel quale il linguaggio determina ciò che una comunità può comprendere, ordinare e ricordare. Si comincia con sette persone e quattro parole innate. Le esperienze producono Scintille, le frasi dirigono le azioni, il Falò tramanda la memoria e i dogmi trasformano i traumi in vincoli duraturi.

Questa revisione estende il primo prototipo all'intero catalogo del documento `lingus.docx`: **45 parole, sei Tier, 16 risorse fisiche, i 20 edifici originali e l’approdo**, tradizioni, scrittura, leggi, città, diplomazia e tre condizioni finali. L'esistenza del catalogo e dei moduli non certifica la conformità al 100% né il completamento di una partita ordinaria fino a ogni vittoria: requisiti, prove e decisioni sono distinti in [CONFORMANCE.md](docs/CONFORMANCE.md).

## Avvio

Richiede Node.js 22 o successivo; l'ambiente cloud usa la versione 24 indicata in `.nvmrc`. React, TypeScript, Vite, font e icone sono dipendenze locali. Non servono database, account, chiavi API o servizi esterni per giocare.

```bash
cd /workspace/Lingus
npm ci
npm run dev -- --port 5173 --strictPort
```

Per una build statica:

```bash
npm run build
npm run preview -- --port 4173
```

L'output è in `dist/`. I processi devono essere riavviati quando una sessione cloud viene ripristinata. Pubblicare l'ambiente cloud, fare push del codice e distribuire il gioco su un servizio web sono operazioni distinte.

## Come giocare

Accanto al compositore, **Costruisci** apre le ricette note e spiega a cosa servono gli edifici. **Frasi** apre il frasario: cerca un ordine, segnalo con una stella o recuperalo dai recenti. **Espandi** offre più spazio per consultare frasi e costruzioni; **Riduci** torna alla vista compatta. Le frasi usate e le preferite restano nel salvataggio. **Prepara** imposta i tasselli e riapre il compositore senza eseguire l’ordine: verifica il gruppo, scegli il bersaglio e premi **Pronuncia**. Puoi conservare anche la frase composta prima di usarla. [FRASARIO.md](docs/FRASARIO.md) descrive funzionamento e verifiche; [RELEASE-036.md](docs/RELEASE-036.md) mostra le nuove viste mobile.

Le nuove storie propongono una **mappa casuale di 1.000 × 1.000 metri**, quattro volte la superficie della valle precedente, con cento settori da esplorare e **otto culture autonome**. Seed, dimensioni e regola di generazione permettono di riprodurre la geografia della stessa versione; **Seed Zero** conserva lo scenario originario di 500 × 500 metri. La scelta è indipendente da Guidata/Classica. I vecchi salvataggi mantengono il proprio mondo. [MAP-GENERATION.md](docs/MAP-GENERATION.md) descrive generazione, risorse iniziali e prove.

1. Componi **Gruppo + Colpire** e scegli un albero o una roccia. Il selettore vicino usa un raggio di quindici metri; **Tutti gli adulti** include anche i compagni sparpagliati. Scegliere gli esecutori non impartisce ancora un ordine.
2. Alla pronuncia, i segni ambrati sulla mappa indicano i compagni incaricati e la destinazione visibile. Le persone si muovono verso il bersaglio e interagiscono fisicamente. Le prime risorse non hanno ancora un nome: il loro aspetto e i tooltip cambiano con le scoperte. I dettagli della presentazione sono nelle [note di rilascio della 0.11.2](docs/RELEASE-0112.md).
3. Nelle nuove Guidate, Legno, Pietra e Pericolo vengono compresi attraverso esperienze reali, con un avviso che non ferma il mondo. Per le altre scoperte apri una Scintilla dalla mappa o dal pannello della tribù. Durante il puzzle il tempo si ferma. Collega l'esperienza alle parole note; un errore riduce la tensione cognitiva e impone un'attesa.
4. Le nuove parole rendono possibili trasporto, conservazione, strumenti, fuoco e costruzioni. La barra cresce da due a sei spazi secondo vocabolario stabile, catalizzatori e popolazione.
5. Tramanda il sapere ai giovani al Falò. Le parole non innate possono essere dimenticate o andare perdute con l'ultimo custode. Le stele e gli archivi offrono un supporto fisico alla memoria.
6. Con **Sempre** fissa i mestieri. Nelle ere successive governa città, vocazioni, leggi, tributi e rapporti con altre lingue attraverso frasi. L'interfaccia mostra ricette e informazioni; non sostituisce gli ordini con un menu edilizio autonomo.

La barra propone **Solo compatibili** fin dal primo capitolo: dopo ogni parola mostra le continuazioni ammesse dalla grammatica conosciuta. **Tutte**, i tipi e la ricerca restano disponibili. Una frase completa può essere pronunciata anche lasciando vuoti altri spazi. La cronologia ricompone le ultime otto frasi accettate senza eseguirle: controlla il bersaglio e poi pronuncia.

Dopo **Qui**, fai mangiare il gruppo sul posto. Se un compagno termina il pasto sazio e nella fonte resta ancora cibo, nasce la Scintilla **Il cibo che rimane**. Aprila e collega **Mangiare** e **Qui** per imparare **Portare**. Un pasto dalle scorte del campo soddisfa la fame senza fornire questo indizio.

Apri **Anteprima dell’ordine** per verificare esecutori, destinazioni, costi e attività interrotte prima di pronunciare. **Filtri e priorità** organizza la tribù per bisogni e attività; le schede spiegano incarichi e pause. Il pulsante con la foglia accanto al tempo apre la **preparazione stagionale**: manutenzione, cibo, carne cruda e riparo. Gli avvisi sulle parole perdute indicano come rivivere l’esperienza. Se sulla mappa più elementi si sovrappongono, puoi scegliere esplicitamente quale selezionare. Dettagli e limiti delle stime in [UI-QUALITY-OF-LIFE.md](docs/UI-QUALITY-OF-LIFE.md).

Le schede della tribù mostrano la risorsa e la fase dell’attività, anche da chiuse: **Raccoglie legno**, **Estrae pietra**, **Porta legno al campo**. La [revisione 0.3.8](docs/RELEASE-038.md) aggiunge anche profondità al terreno, ombre coerenti, correnti nel fiume ed effetti sincronizzati con passi e colpi.

Con il [ciclo delle ombre 0.3.9](docs/RELEASE-039.md), le ombre ruotano durante il giorno, si accorciano a mezzogiorno e svaniscono di notte. Seguono il calendario e si fermano con la simulazione.

Nelle nuove mappe casuali della [0.4.0](docs/RELEASE-040.md), persone, animali, carovane ed eserciti attraversano i fiumi passando dai **guadi**. Seleziona una destinazione di terra sull’altra riva per raggiungerla; i punti di acqua profonda vengono rifiutati senza spendere Voce. **Elementi → Luoghi** elenca gli attraversamenti esplorati. Le partite precedenti e Seed Zero mantengono i movimenti originali. È il primo passo dell’[espansione del mondo](docs/WORLD-EXPANSION.md).

La [0.5.0](docs/RELEASE-050.md) ha ampliato il territorio conservando le distanze del lavoro vicino al campo e lo zoom locale. La vista urbana e la minimappa coprono l’intera regione; esplorazione, colonie e collegamenti possono estendersi oltre i confini precedenti.

La [0.7.0](docs/RELEASE-070.md) rende funzionali sei ambienti nelle nuove regioni: prateria, foresta, montagna, fiume, zona umida e terra arida. Risorse, fertilità dei campi e tempi di viaggio differiscono secondo il terreno. Le otto culture introdotte nella [0.6.0](docs/RELEASE-060.md) pagano gli stessi costi del terreno per i viaggi e ne considerano la fertilità quando conoscono l’agricoltura. Seleziona un elemento o un punto esplorato e apri **Terreno** per leggere gli effetti. Le partite precedenti conservano geografia ed equilibri salvati. La [0.8.0](docs/RELEASE-080.md) aggiunge coste e mare fisici alle nuove regioni, con pesca dalla riva, pescato crudo e cotto distinti, riserve finite e trasporto reale. Nel Frasario, **Pesca e porta al campo** prepara l’ordine verso una postazione osservata e raggiungibile. La [0.9.0](docs/RELEASE-090.md) aggiunge l’approdo, scafi costruiti con lavoro e materiali reali, equipaggi, stive e traversate verso due piccoli isolotti. Le azioni contestuali preparano le parole; **Pronuncia** impartisce l’ordine. La scelta **Mondo** della [0.10.0](docs/RELEASE-0100.md) collega sedici regioni da un chilometro in un territorio di **16 km²**, con due grandi terre, cinque isole e un bacino interno. L’**Atlante** prepara passaggi fisici a piedi o in barca, conservando persone e carichi; le regioni già visitate continuano a simulare i bisogni fuori vista. Casuale e i salvataggi precedenti mantengono la propria scala. [WORLD-SCALE.md](docs/WORLD-SCALE.md) descrive funzionamento e limiti.

In Guidata, **Io** può nascere da un pasto autonomo o da manufatti personali: non occorre isolare un compagno. Le Scintille diverse dalle tre scoperte contestuali richiedono il primo puzzle; per una parola già compresa e poi perduta, una nuova esperienza e una nuova Scintilla permettono **Ricorda la parola**. Prima del consiglio puoi preparare una breve lezione al Falò con due unità di legno consegnate: ottieni fino a dieci punti Attenzione, poi paghi la lezione ordinaria. Il pannello mostra maestro, allievo, costo ed eventuali impedimenti. La Classica mantiene la risoluzione dei puzzle e la preparazione stagionale precedenti.

**Raduna al campo** pronuncia un vero ordine di movimento: costa una Voce, raggiunge gli adulti disponibili e lascia a terra gli eventuali carichi interrotti. Il richiamo sceglie il miglior riparo reale vicino al campo. Il freddo viene affrontato prima e non annulla un ordine diretto verso un posto più protetto. In Guidata, il Falò ha un nucleo più caldo, visibile nel cerchio interno; in Classica il calore resta uniforme.

Su cellulare, **Parole** o uno spazio della frase aprono una riga compatta di parole compatibili. In verticale la mappa si adatta allo spazio rimasto, senza essere coperta; in orizzontale i suggerimenti stanno sul lato destro. Puoi indicare un bersaglio mentre componi. Una frase completa senza altre continuazioni chiude la palette; i dettagli facoltativi restano disponibili. **Catalogo** apre esplicitamente tutte le parole scoperte e la ricerca. La [revisione del compositore](docs/MOBILE-COMPOSITION.md) documenta geometrie e prove.

Un riepilogo degli incarichi distingue lavoro concluso, fonte esaurita e interruzioni: **Prepara di nuovo** ricompone la frase, che richiede ancora Pronuncia. [PLAYTEST-QUALITY-OF-LIFE.md](docs/PLAYTEST-QUALITY-OF-LIFE.md) riporta parametri, differenze tra modalità e prove.

Il successivo [audit mobile](docs/MOBILE-PLAYTEST-AUDIT.md) riorganizza la schermata per lasciare la mappa visibile all’avvio, corregge i gesti touch e verifica comandi realmente raggiungibili, rotazione e spazio sottratto dalle barre del browser. Sul telefono una parola già inserita si può sostituire senza cancellare quelle successive.

La [revisione visiva delle schermate](docs/MOBILE-SCREEN-REVIEW.md) estende il controllo a diciannove viste: persone e urgenze prima dei riepiloghi, lezioni ricercabili al Falò, finestre con chiusura sempre raggiungibile e scorte delle città più leggibili.

La [revisione editoriale italiana](docs/EDITORIAL-REVIEW.md) rende più chiari istruzioni, indizi, avvisi e descrizioni delle regole: termini coerenti, quantità leggibili e consigli legati alle azioni disponibili, dalla prima Scintilla alle città.

Nelle **nuove Guidate**, il primo anno ha stagioni da **150 secondi**: 100 di luce e 50 di notte; l’inverno inizia a 450 secondi. Dal secondo anno le stagioni durano 90 secondi. **Classica e salvataggi precedenti** conservano 90 secondi, con il primo inverno a 270. Consumi e produzione sono proporzionati alla durata: [PATIENT-OPENING.md](docs/PATIENT-OPENING.md) documenta formule, Falò, memoria, vecchiaia e compatibilità. La voce ha capienza tre, poi cinque con il Re: gli ordini diretti costano un punto e ne viene recuperato uno ogni dieci secondi. Le istituzioni permanenti eseguono i propri cicli senza quel costo ripetuto.

| Controllo                          | Effetto                                                     |
| ---------------------------------- | ----------------------------------------------------------- |
| Clic o trascinamento di una parola | Aggiunge un concetto alla frase.                            |
| Spazio pieno                       | Desktop: rimuove. Telefono: apre la sostituzione.           |
| Clic sulla mappa                   | Seleziona un bersaglio o un punto.                          |
| Scegli il gruppo                   | Imposta il centro del selettore spaziale.                   |
| Tutti gli adulti                   | Seleziona gli adulti disponibili, anche distanti fra loro.  |
| Raduna al campo                    | Ordine di movimento verso il riparo, al costo di una Voce.  |
| Io e selezione di una persona      | Imposta l'individuo che eseguirà l'ordine.                  |
| Trascina la mappa                  | Sposta la visuale.                                          |
| Rotella o `+` / `−`                | Modifica lo zoom.                                           |
| Mirino o minimappa                 | Torna al campo.                                             |
| Spazio                             | Mette in pausa o riprende il tempo.                         |
| `1`, `2`, `3`                      | Velocità 1×, 2×, 4×.                                        |
| Esc                                | Chiude un pannello; nella valle cancella frase e bersaglio. |

Sulla mappa, tronchi e frammenti di pietra a terra sono distinti dagli alberi e dai giacimenti: indicano materiale estratto che deve ancora essere consegnato. Le carcasse sono riconoscibili e chi trasporta mostra il proprio carico. Selezionando un elemento, la scheda distingue «Da estrarre», «A terra», nutrimento sul posto e scorte consegnate; il clic seleziona il bersaglio, poi si impartisce l’ordine. I materiali ancora senza nome restano neutri. Selezionando il Falò acceso, un cerchio dorato mostra l’area riscaldata; in Guidata un secondo cerchio distingue il nucleo più caldo. Essere nel cerchio esterno non garantisce il recupero della temperatura: la scheda spiega la protezione disponibile e le stime stagionali includono il calore effettivo.

Un fumetto segnala l'ultima voce che custodisce una parola: verde, ambra per l'età avanzata, rosso per un pericolo immediato. Il pannello permette di tramandarla al Falò con l'insegnamento e il costo ordinari. Gli addetti liberano temporaneamente il posto per dormire o mangiare, poi riprendono il lavoro; le rese stagionali conservano il lavoro già svolto. Prove e limiti della crescita sono descritti in [GROWTH-AUDIT.md](docs/GROWTH-AUDIT.md).

Orologio, scorte, coesione e dati numerici dipendono dalle parole corrispondenti. Prima di **Numero**, le quantità del mondo sono descritte qualitativamente. L'audio facoltativo comprende ambiente e segnali per ordini accettati, Scintille, nascite, perdita dei custodi e disastri; si attiva con il pulsante del suono.

## Fauna nella valle 3D

La [valle 3D](https://lallievi-cell.github.io/Lingus/?live3d=1) usa la partita corrente. In alternativa attivala da **Impostazioni e salvataggi → Valle in 3D**. La vista iniziale senza parametro resta quella 2D.

- **Fauna** seleziona l’animale visibile più vicino al villaggio. Premi ancora per scorrere gli altri, poi le carcasse. Il mirino attiva e disattiva l’inseguimento. Trascina per sganciare la camera e usa la casa per tornare al campo.
- Puoi anche toccare direttamente un animale e comporre un ordine. Come in 2D, di giorno i lupi indisturbati lontani dalle persone restano nascosti. Dopo aver imparato **Preda**, segui le impronte lasciate sul terreno asciutto dall’animale selezionato o cacciato.
- **Mappa 2D** lascia la vista sperimentale. Per gli strumenti strategici, le funzioni avanzate e il pannello completo degli elementi usa la mappa 2D.
- Lo [Studio della fauna](https://lallievi-cell.github.io/Lingus/?preview=animal) mostra gli stessi modelli senza toccare la partita. Prova Riposo, Passo, Corsa, la pausa, il rallentatore e il pulsante con l’osso. Il confronto usa una scala comune. Le corporature dello studio sono prove visive.

### Verifica dei modelli

Con le dipendenze del progetto e Three.js 0.180.0 installate, esegui dalla radice del repository

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/blender/build_animals.py
node scripts/verify-wildlife.mjs
```

Blender esporta le armature con i pesi dei vertici. Le animazioni sono calcolate in Three.js, senza clip incorporate. La verifica carica i GLB, controlla la posa di riposo, l’indipendenza delle copie, il contatto a terra su piano orizzontale e il ciclo di vita in scena. Il terreno inclina la superficie sotto l’animale e la quota è campionata al centro del corpo. Sui pendii ogni zampa può quindi scostarsi dal suolo.

## Salvataggi

Autosave ogni cinque secondi nel `localStorage` del browser, chiave `lingus.save.v2`. La ripresa avviene in pausa. Le impostazioni consentono salvataggio immediato, esportazione/importazione JSON, recupero delle tre copie precedenti e conservazione di tre storie. Gli errori restano visibili; cambiare storia richiede prima di conservare quella aperta. Una modifica proveniente da un’altra scheda blocca le scritture della sessione precedente.

Lo schema corrente è **2**: separa bacche, carne, carne cotta e le altre risorse, e conserva istituzioni, città e stato geopolitico. Lo schema precedente aggregava dati che non possono essere ricostruiti fedelmente; i vecchi salvataggi non vengono convertiti inventando risorse. La chiave `lingus.save.v1` resta distinta. Un import non valido o oltre cinque megabyte viene rifiutato.

Il salvataggio appartiene all'origine e al browser utilizzati. Esporta una copia per trasferirlo o conservarlo indipendentemente dal browser.

## Verifiche

```bash
npm test
npm run build
npm run test:e2e
npm run test:production # dopo la build: verifica dist/ sotto /Lingus/
npm run format:check
```

- `conformance.test.ts` contiene valori attesi trascritti dal documento: profili iniziali, cataloghi, formule e casi di confine. Distingue le formule letterali dalle decisioni rese necessarie da contraddizioni nella fonte.
- Il replay ordinario del Seed Zero6842 supera il primo inverno usando soltanto ordini, Scintille reali e Attenzione guadagnata, con fuoco e scorte costruiti e almeno quattro superstiti.
- Le altre suite del motore verificano transizioni e collegamenti tra simulazione, grammatica, istituzioni e sistemi imperiali.
- Playwright esercita l'interfaccia nel browser. I test che preparano uno stato avanzato verificano quel sistema: non dimostrano una partita completa partita da zero.

Playwright usa `PLAYWRIGHT_CHROMIUM_EXECUTABLE` se impostata, altrimenti `/usr/bin/chromium` quando disponibile. In assenza di un browser di sistema:

```bash
npx playwright install chromium
```

Il server di sviluppo viene avviato automaticamente dai test oppure riutilizzato fuori dalla CI. Gli esiti effettivi della revisione sono riportati nel registro di conformità e nel resoconto di consegna, non dedotti dalla sola presenza dei comandi.

## Struttura e fedeltà

La valle usa uno stile **2D pittorico e naturale**, con terreno materico, vegetazione e animali illustrati, persone differenziate per età ed equipaggiamento, i venti edifici originali e il nuovo approdo. [GRAPHICS.md](docs/GRAPHICS.md) mostra un'anteprima e descrive copertura, interazione e prove.

Le azioni hanno pose specifiche e il gruppo occupa posti distinti attorno a fonti, edifici e giacigli. [ANIMATION.md](docs/ANIMATION.md) descrive movimento, animazioni e limiti della distribuzione.

La Barra del Linguaggio e le finestre cambiano materiali nelle sei ere, dalla pietra al marmo e al ferro. Clima, fumo, resti insepolti e malattia hanno effetti visivi legati allo stato reale della valle, con pausa e movimento ridotto. [UI-ATMOSPHERE.md](docs/UI-ATMOSPHERE.md) descrive copertura e verifiche.

La mappa regionale conserva le tracce dei convogli, distingue le vocazioni delle città e mostra colpi alle mura e occupazione. [REGIONAL-MAP.md](docs/REGIONAL-MAP.md) illustra comportamento, compatibilità dei salvataggi e prove.

Le culture straniere raccolgono e conservano cibo fisico, possono razziare quando ostili, inviare richieste, addestrare eserciti e finanziare colonie. Presidi e palizzate contrastano le incursioni; i doni viaggiano realmente. Le delegazioni pacifiche condividono parole senza imporre religioni. [FOREIGN-POLICY.md](docs/FOREIGN-POLICY.md) descrive parametri e limiti verificati.

Le nuove partite propongono **Guidata**, con più margine per il primo Falò, compiti materiali ripetuti e primo inverno senza tormente; **Classica** conserva il ritmo precedente. Entrambe mostrano sesso e fasi di vita, avvisi di nascite e lutti, parole perdute riconoscibili e pausa opzionale sugli eventi. Il pannello della crescita spiega cosa manca alle nascite; gli strumenti in mano corrispondono all'equipaggiamento effettivamente usato. [ONBOARDING-CALIBRATION.md](docs/ONBOARDING-CALIBRATION.md) riporta le differenze e le prove ordinarie.

[FOUR-IMPROVEMENTS.md](docs/FOUR-IMPROVEMENTS.md) raccoglie le ulteriori calibrazioni Guidate, la continuità delle scoperte urbane, l'assistente sintattico e l'audio. [VICTORY-ROUTES.md](docs/VICTORY-ROUTES.md) verifica le tre vie finali con tempo e costi reali da società avanzate preparate; queste prove restano separate dalle campagne complete da sette persone.

[CAMPAIGN-AUDIT.md](docs/CAMPAIGN-AUDIT.md) documenta trenta stagioni ordinarie con ricambio generazionale. [MIDGAME-TRANSITION.md](docs/MIDGAME-TRANSITION.md) documenta separatamente la crescita e la transizione urbana da un insediamento preparato di 35 persone; non chiude la campagna completa dall’inizio.

[PRODUCT-CONSOLIDATION.md](docs/PRODUCT-CONSOLIDATION.md) raccoglie gli interventi della versione 0.3: piani di insegnamento, storia del sapere, preferenze di leggibilità e audio, selezione da tastiera sulla mappa, economia straniera, affidabilità delle sessioni e controllo della build pubblicata. Il [protocollo di playtest](docs/PLAYTEST-PROTOCOL.md) prepara le prove con nuovi giocatori usando un resoconto locale facoltativo, senza telemetria.

- `src/game/content.ts`, `types.ts`, `state.ts`: cataloghi, schema e stato iniziale.
- `src/game/math.ts`: formule isolate; `runtime.ts`: inventario e utilità condivise.
- `src/game/simulation.ts`, `engine.ts`: vita individuale, eventi, lavoro, stagioni, memoria e API dei comandi.
- `src/game/grammar.ts`, `dogmas.ts`: sintassi, ricette e vincoli culturali.
- `src/game/imperial.ts`: città, economia, diplomazia, logistica, leggi, eserciti e condizioni finali.
- `src/App.tsx`, `src/components/`: interfaccia evolutiva e mappa.

Le scelte di interpretazione, rappresentazione e calibrazione sono in [DECISIONS.md](docs/DECISIONS.md); i completamenti e le verifiche aperte sono in [REMAINING.md](docs/REMAINING.md).

[CAMP-STOCKS.md](docs/CAMP-STOCKS.md) documenta le scorte visibili presso il giaciglio e l’inventario accessibile dall’inizio, comprese pelli e risorse possedute senza il relativo concetto.

[ART-DIRECTION.md](docs/ART-DIRECTION.md) presenta la direzione naturalistica applicata alla mappa, ai personaggi, agli animali, ai venti edifici e alla vista regionale, con immagini desktop e mobile.

Le regole definitive sono riassunte in [DESIGN.md](docs/DESIGN.md). [CONFORMANCE.md](docs/CONFORMANCE.md) collega i requisiti alla fonte e alle prove e collega gli indefiniti alle decisioni adottate. [ROADMAP.md](docs/ROADMAP.md) distingue verifiche ancora necessarie, decisioni di design e lavoro di prodotto.
