# Prompt: Importazione Casi da Foto (Gemini Vision)

Usa questo prompt in Claude Code per implementare la feature di importazione casi da foto nel Dental Lab CRM.

---

## Contesto

Il Dental Lab CRM e un gestionale per laboratorio odontotecnico. I dentisti inviano ordini tramite foto (RX, intraorali, facciali) e talvolta anche documenti scritti (prescrizioni). Vogliamo che l'operatore possa scattare una foto o caricarne una, e il sistema estrae automaticamente i dati del caso.

## Stack

- Backend: NestJS + TypeScript + Prisma ORM
- DB: PostgreSQL
- AI Vision: Google Gemini 2.5 Flash via REST API
- Frontend: React + Vite + Tailwind + shadcn/ui

## Schema DB Rilevante

```prisma
model Case {
  id            String    @id @default(uuid())
  caseNumber    String    @unique
  clientId      String
  dentistId     String?
  patientName   String?
  patientNotes  String?
  status        String    @default("received")
  priority      String    @default("normal")
  receivedDate  DateTime  @default(now())
  dueDate       DateTime
  totalPrice    Float?
  notesInternal String?
  verificationStatus   String    @default("pending")
  verificationNotes    String?
  createdBy     String
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  client        Client    @relation(fields: [clientId], references: [id])
  dentist       Dentist?  @relation(fields: [dentistId], references: [id])
  teeth         CaseTooth[]
  files         CaseFile[]
}

model CaseTooth {
  id          String    @id @default(uuid())
  caseId      String
  toothNumber Int       // FDI 11-48
  workType    String    // corona, protesi, impianto, bite, maryland, intarsio, faccetta, altro
  material    String    // ZR, EMAX, PMMA, RES, CR_CO, CERAM, COMP, ALT
  vitaColor   String?
  unitPrice   Float?
  notes       String?
  case        Case      @relation(fields: [caseId], references: [id], onDelete: Cascade)
}

model CaseFile {
  id          String    @id @default(uuid())
  caseId      String
  fileName    String
  filePath    String
  fileType    String    // image, stl, ply, other
  fileSize    Int
  uploadedBy  String
  uploadedAt  DateTime  @default(now())
  isDeleted   Boolean   @default(false)
  case        Case      @relation(fields: [caseId], references: [id], onDelete: Cascade)
}
```

## Schema FDI Denti

```
ARCATA SUPERIORE DESTRA    |    ARCATA SUPERIORE SINISTRA
18 17 16 15 14 13 12 11    |    21 22 23 24 25 26 27 28
---------------------------+---------------------------
48 47 46 45 44 43 42 41    |    31 32 33 34 35 36 37 38
ARCATA INFERIORE DESTRA    |    ARCATA INFERIORE SINISTRA
```

## Materiali Valid

- ZR (Zirconio)
- EMAX (Disilicato di Litio)
- PMMA (Polimetilmetacrilato)
- RES (Resina)
- CR_CO (Cromo-Cobalto)
- CERAM (Ceramica)
- COMP (Composito)
- ALT (Altro)

## Task per Claude Code

### 1. Backend: Endpoint API Vision

Crea un nuovo endpoint `POST /api/cases/import-from-vision` che:

1. Riceve un'immagine Base64 o URL
2. Invia l'immagine a Gemini 2.5 Flash con questo prompt di sistema:

```
Sei un assistente per un laboratorio odontotecnico. Analizza questa immagine (RX dentale, foto intraorale, prescrizione scritta, o documento) ed estrai le seguenti informazioni:

1. Se e una RX/foto intraorale:
   - Identifica i denti presenti e mancanti
   - Per ogni dente che necessita lavorazione, indica: numero FDI, tipo di lavorazione, materiale, colore VITA

2. Se e una prescrizione scritta/documento:
   - Estrai: nome paziente, dentista, studio dentistico, denti da lavorare, tipo lavorazione, materiale, colore, data consegna richiesta

3. Se e una foto facciale/occlusale:
   - Identifica problemi estetici/estetica proposta

Rispondi SOLO in formato JSON con questa struttura:
{
  "patientName": "string|null",
  "dentistName": "string|null",
  "studioName": "string|null",
  "notes": "string|null",
  "teeth": [
    {
      "toothNumber": 11-48,
      "workType": "corona|protesi|impianto|bite|maryland|intarsio|faccetta|altro",
      "material": "ZR|EMAX|PMMA|RES|CR_CO|CERAM|COMP|ALT",
      "vitaColor": "string|null",
      "notes": "string|null"
    }
  ],
  "dueDate": "YYYY-MM-DD|null",
  "priority": "normal|urgent|rush",
  "confidence": 0-1
}

Se non sei sicuro, indica confidence < 0.7 e lascia campi null.
```

3. Riceve il JSON da Gemini
4. Crea un oggetto "Caso Proposto" (non salva ancora nel DB)
5. Restituisce al frontend il JSON con i dati estratti + un "reviewToken"

### 2. Backend: Endpoint Conferma

Crea `POST /api/cases/import-from-vision/confirm` che:

1. Riceve: `reviewToken` + `clientId` + dati eventualmente corretti dall'operatore
2. Crea il caso nel DB con Prisma
3. Genera caseNumber: LAB-YYYY-NNNN (autoincrement)
4. Salva i denti in `case_teeth`
5. Salva il file immagine in `case_files` (upload su MinIO)
6. Segna `verificationStatus = "pending"` (per l'agente WhatsApp)
7. Restituisce il caso creato

### 3. Frontend: Componente Import Vision

Crea una pagina/modale in React:

1. **Step 1 - Upload**: Drag & drop o scatto foto da camera
   - Accetta: jpg, png, webp, pdf
   - Preview dell'immagine
   - Bottone "Analizza con AI"

2. **Step 2 - Review**: Mostra dati estratti in forma tabellare
   - Lista denti con: numero FDI, tipo, materiale, colore
   - Campi editabili per correzioni
   - Selezione cliente (dropdown o search)
   - Bottone "Crea Caso"

3. **Step 3 - Conferma**: Mostra riepilogo caso creato
   - Case number generato
   - Link al dettaglio caso

### 4. API Gemini (direct call)

Usa questo pattern per chiamare Gemini direttamente dal backend:

```typescript
// src/modules/cases/gemini-vision.service.ts

async analyzeImage(imageBase64: string, mimeType: string): Promise<VisionResult> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${this.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: SYSTEM_PROMPT },
            { inline_data: { mime_type: mimeType, data: imageBase64 } }
          ]
        }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 4000,
          responseMimeType: "application/json"
        }
      })
    }
  );
  const data = await response.json();
  // Estrai JSON dalla risposta
  return JSON.parse(data.candidates[0].content.parts[0].text);
}
```

## Requisiti Chiave

- **maxOutputTokens**: 4000 (altrimenti JSON viene troncato)
- **temperature**: 0.2 (piu preciso, meno creativo)
- **responseMimeType**: "application/json" (forza JSON se supportato)
- **Fallback**: Se Gemini ritorna testo non-JSON, usa regex per estrarre il blocco JSON
- **Confidence**: Mostra warning se confidence < 0.7
- **Iterazione**: Se manca qualcosa, permetti di rinviare immagine aggiuntiva

## File da Creare

```
backend/src/modules/cases/
  ├── gemini-vision.service.ts
  ├── import-vision.controller.ts
  ├── import-vision.dto.ts
  └── vision-result.interface.ts

frontend/src/pages/admin/cases/
  ├── ImportVisionPage.tsx
  ├── VisionReviewModal.tsx
  └── VisionUploadZone.tsx
```

## Pitfalls

- Gemini 2.5 Flash e diverso da 2.0 Flash (quota separata su AI Studio)
- Non usare `gemini-2.0-flash` perche da 429 quota exceeded anche su key nuova
- API Key da creare su https://aistudio.google.com/apikey (non Google Cloud, non Maps API)
- Su VPS senza GPU, Hermes `vision_analyze` fallisce → usare call diretta HTTP come sopra
- Se il dentista invia piu foto (RX + facciale + intraorale), analizzale tutte e mergia i risultati
- I numeri FDI devono essere validi (11-18, 21-28, 31-38, 41-48)
- Se RX panoramica, Gemini potrebbe non vedere bene i dettagli → chiedi foto intraorali aggiuntive

## Variabili Ambiente

```bash
GEMINI_API_KEY=<key-da-aistudio.google.com>
```

## Test

Testa con:
1. RX panoramica (denti presenti/manenti)
2. Prescrizione scritta a mano
3. Foto intraorale con corona provvisoria
4. Documento digitale (PDF)

Verifica che i dati estratti siano coerenti con lo schema FDI e i materiali validi.
