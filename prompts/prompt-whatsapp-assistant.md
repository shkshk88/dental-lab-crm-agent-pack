# Prompt: Agente Assistenza Clienti WhatsApp

Usa questo prompt in Claude Code per implementare l'agente automatico che verifica i casi e contatta i dentisti via WhatsApp.

---

## Contesto

Il Dental Lab CRM riceve casi dai dentisti. Quando arriva un caso, un agente AI deve verificare che tutti i dati siano completi. Se manca qualcosa, contatta il dentista via WhatsApp chiedendo le informazioni mancanti.

## Stack

- Agente: Hermes / Claude Code con cronjob
- WhatsApp: Evolution API v2.2.3 (Docker container)
- DB: PostgreSQL (lettura casi, scrittura status)
- Backend: NestJS (webhook trigger)

## Database Schema (gia modificato)

```prisma
model Case {
  id                   String    @id @default(uuid())
  caseNumber           String    @unique
  clientId             String
  dentistId            String?
  patientName          String?
  patientNotes         String?
  status               String    @default("received")
  priority             String    @default("normal")
  receivedDate         DateTime  @default(now())
  dueDate              DateTime
  totalPrice           Float?
  notesInternal        String?
  verificationStatus   String    @default("pending")  // pending | verified | awaiting_info
  verificationNotes    String?
  createdBy            String
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @updatedAt
  client        Client        @relation(fields: [clientId], references: [id])
  dentist       Dentist?      @relation(fields: [dentistId], references: [id])
  teeth         CaseTooth[]
  files         CaseFile[]
}

model Client {
  id            String    @id @default(uuid())
  studioName    String
  contactPerson String?
  address       String?
  city          String?
  postalCode    String?
  country       String?
  phone         String?
  email         String?   @unique
  whatsapp      String?   // Numero WhatsApp per contatto
  vatNumber     String?
  taxCode       String?
  priceListId   String?
  notes         String?
  active        Boolean   @default(true)
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  users         User[]
  cases         Case[]
  dentists      Dentist[]
}

model Dentist {
  id              String    @id @default(uuid())
  clientId        String
  name            String
  email           String?
  phone           String?
  specialization  String?
  notes           String?
  active          Boolean   @default(true)
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt
  client          Client    @relation(fields: [clientId], references: [id], onDelete: Cascade)
  cases           Case[]
}

model CaseTooth {
  id          String    @id @default(uuid())
  caseId      String
  toothNumber Int       // FDI 11-48
  workType    String
  material    String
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

## Checklist Verifica Completa

### Per ogni caso, verifica:

**1. Dati base**
- [ ] `patientName` presente
- [ ] `dentistId` presente (o specificato)
- [ ] `dueDate` valida e futura
- [ ] `priority` valida

**2. Denti (CaseTooth)**
- [ ] Almeno un dente in `case_teeth`
- [ ] Ogni dente ha `toothNumber` valido (11-48)
- [ ] Ogni dente ha `workType` valido
- [ ] Ogni dente ha `material` valido

**3. Checklist per tipo lavorazione**

| Tipo | Cosa serve |
|------|-----------|
| Corona | toothNumber, workType, material, vitaColor |
| Protesi | arcata completa o parziale, tipo protesi |
| Impianto | posizione impianto, scan body, foto |
| Maryland | dente/i interessati, pontic |
| Faccetta | dente/i, foto facciale per estetica |
| Bite | arcata, note occlusione |
| Intarsio | dente/i, tipo inlay |

**4. File allegati (CaseFile)**
- [ ] Per ogni dente con workType = "corona" | "impianto" | "maryland" | "faccetta" | "intarsio":
  - Verifica esista almeno un file con `fileType = "stl"` o `fileType = "ply"`
- [ ] Per protesi: verifica file arcata
- [ ] Per estetica: verifica foto presente

**5. Colore VITA**
- [ ] Per corone, faccette, protesi estetiche: `vitaColor` presente
- [ ] Colore valido: A1, A2, A3, A3.5, A4, B1, B2, B3, B4, C1, C2, C3, C4, D2, D3, D4

**6. Priorita e consegna**
- [ ] Se `dueDate < now + 3 giorni` → flag urgente
- [ ] Se `priority = "rush"` → verifica completa prioritaria

## Task per Claude Code

### 1. Service: CaseVerifierService

Crea `src/modules/cases/case-verifier.service.ts`:

```typescript
@Injectable()
export class CaseVerifierService {
  constructor(private prisma: PrismaService) {}

  async verifyCase(caseId: string): Promise<VerificationResult> {
    const dentalCase = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: {
        client: true,
        dentist: true,
        teeth: true,
        files: true,
      },
    });

    const issues: string[] = [];

    // Verifica dati base
    if (!dentalCase.patientName) issues.push("Nome paziente mancante");
    if (!dentalCase.dentistId) issues.push("Dentista operante non specificato");
    if (!dentalCase.dueDate || dentalCase.dueDate < new Date()) {
      issues.push("Data consegna non valida");
    }

    // Verifica denti
    if (dentalCase.teeth.length === 0) {
      issues.push("Nessun dente specificato nello schema FDI");
    }

    for (const tooth of dentalCase.teeth) {
      if (!this.isValidFDI(tooth.toothNumber)) {
        issues.push(`Numero dente ${tooth.toothNumber} non valido (deve essere 11-48)`);
      }
      if (!tooth.workType) issues.push(`Tipo lavorazione mancante per dente ${tooth.toothNumber}`);
      if (!tooth.material) issues.push(`Materiale mancante per dente ${tooth.toothNumber}`);

      // Verifica colore per tipi che lo richiedono
      if (['corona', 'faccetta', 'protesi'].includes(tooth.workType) && !tooth.vitaColor) {
        issues.push(`Colore VITA mancante per dente ${tooth.toothNumber} (${tooth.workType})`);
      }
    }

    // Verifica file STL
    const stlFiles = dentalCase.files.filter(f => ['stl', 'ply'].includes(f.fileType));
    const teethNeedingStl = dentalCase.teeth.filter(t =>
      ['corona', 'impianto', 'maryland', 'faccetta', 'intarsio'].includes(t.workType)
    );
    
    if (teethNeedingStl.length > 0 && stlFiles.length === 0) {
      issues.push("File STL/PLY mancanti: servono per " + teethNeedingStl.map(t => `dente ${t.toothNumber}`).join(", "));
    }

    // Verifica priorita
    const threeDaysFromNow = new Date();
    threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);
    if (dentalCase.dueDate < threeDaysFromNow && dentalCase.priority !== 'rush') {
      issues.push("Data consegna imminente (< 3 giorni) - verificare priorita");
    }

    const isComplete = issues.length === 0;

    return {
      caseId,
      isComplete,
      issues,
      status: isComplete ? 'verified' : 'awaiting_info',
    };
  }

  private isValidFDI(num: number): boolean {
    const validRanges = [
      [11, 18], [21, 28], [31, 38], [41, 48]
    ];
    return validRanges.some(([min, max]) => num >= min && num <= max);
  }
}
```

### 2. Service: WhatsAppService

Crea `src/modules/whatsapp/whatsapp.service.ts`:

```typescript
@Injectable()
export class WhatsAppService {
  private readonly evolutionUrl: string;
  private readonly apiKey: string;
  private readonly instanceName = 'dental-lab';

  constructor(private config: ConfigService) {
    this.evolutionUrl = this.config.get('EVOLUTION_API_URL');
    this.apiKey = this.config.get('EVOLUTION_API_KEY');
  }

  async sendMessage(phoneNumber: string, message: string): Promise<void> {
    const formattedNumber = this.formatPhone(phoneNumber);
    
    const response = await fetch(
      `${this.evolutionUrl}/message/sendText/${this.instanceName}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': this.apiKey,
        },
        body: JSON.stringify({
          number: formattedNumber,
          text: message,
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`WhatsApp send failed: ${response.statusText}`);
    }
  }

  private formatPhone(phone: string): string {
    // Rimuove + e spazi, aggiunge prefisso 39 se mancante
    let cleaned = phone.replace(/[\s\+]/g, '');
    if (!cleaned.startsWith('39') && cleaned.length === 10) {
      cleaned = '39' + cleaned;
    }
    return cleaned;
  }
}
```

### 3. Service: AssistantOrchestratorService

Crea `src/modules/whatsapp/assistant-orchestrator.service.ts`:

```typescript
@Injectable()
export class AssistantOrchestratorService {
  constructor(
    private verifier: CaseVerifierService,
    private whatsapp: WhatsAppService,
    private prisma: PrismaService,
  ) {}

  async processPendingCase(caseId: string): Promise<void> {
    // 1. Verifica
    const result = await this.verifier.verifyCase(caseId);

    // 2. Aggiorna DB
    await this.prisma.case.update({
      where: { id: caseId },
      data: {
        verificationStatus: result.status,
        verificationNotes: result.issues.join('; '),
      },
    });

    // 3. Se completo, fine
    if (result.isComplete) {
      console.log(`Case ${caseId} verified successfully`);
      return;
    }

    // 4. Se incompleto, trova contatto WhatsApp
    const dentalCase = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: { client: true, dentist: true, teeth: true },
    });

    const contactNumber = dentalCase.client?.whatsapp || dentalCase.dentist?.phone;
    if (!contactNumber) {
      console.warn(`No WhatsApp number for case ${caseId}`);
      return;
    }

    // 5. Componi messaggio
    const message = this.composeMessage(dentalCase, result.issues);

    // 6. Invia WhatsApp
    await this.whatsapp.sendMessage(contactNumber, message);
    console.log(`WhatsApp sent for case ${caseId} to ${contactNumber}`);
  }

  private composeMessage(dentalCase: any, issues: string[]): string {
    const issuesList = issues.map((issue, i) => `${i + 1}. ${issue}`).join('\n');
    
    return `Ciao ${dentalCase.client?.studioName || ''},\n\n` +
      `Siamo il laboratorio odontotecnico. Abbiamo ricevuto il caso ${dentalCase.caseNumber}` +
      (dentalCase.patientName ? ` per il paziente ${dentalCase.patientName}` : '') +
      `.\n\n` +
      `Per procedere con la lavorazione ci servono i seguenti dati mancanti:\n\n` +
      issuesList +
      `\n\nGrazie per la collaborazione!\n` +
      `Rispondete direttamente qui su WhatsApp.`;
  }
}
```

### 4. Controller: Webhook

Crea `src/modules/whatsapp/webhook.controller.ts`:

```typescript
@Controller('webhooks')
export class WhatsAppWebhookController {
  constructor(private orchestrator: AssistantOrchestratorService) {}

  @Post('new-case')
  async handleNewCase(@Body() body: { caseId: string }) {
    await this.orchestrator.processPendingCase(body.caseId);
    return { status: 'processing' };
  }

  @Post('whatsapp-reply')
  async handleReply(@Body() body: any) {
    // Gestisce risposta dal dentista via WhatsApp
    // Estrae caseNumber dal testo o usa lookup
    // Aggiorna caso nel DB
    console.log('WhatsApp reply received:', body);
    return { status: 'received' };
  }
}
```

### 5. Cron Job (per polling se no webhook)

```typescript
// In NestJS, usa @nestjs/schedule
@Injectable()
export class CaseVerificationCron {
  constructor(
    private prisma: PrismaService,
    private orchestrator: AssistantOrchestratorService,
  ) {}

  @Cron('*/5 * * * *') // Ogni 5 minuti
  async verifyPendingCases() {
    const pendingCases = await this.prisma.case.findMany({
      where: {
        verificationStatus: 'pending',
        status: 'received',
      },
      take: 10, // Batch di 10 per volta
    });

    for (const dentalCase of pendingCases) {
      try {
        await this.orchestrator.processPendingCase(dentalCase.id);
      } catch (error) {
        console.error(`Failed to process case ${dentalCase.id}:`, error);
      }
    }
  }
}
```

## Messaggio Tipo

```
Ciao [Studio Dentistico],

Siamo il laboratorio odontotecnico. Abbiamo ricevuto il caso LAB-2026-0042 per il paziente Mario Rossi.

Per procedere con la lavorazione ci servono i seguenti dati mancanti:

1. File STL mancante per dente 26 (corona ZR)
2. Colore VITA non specificato per dente 26
3. Dentista operante non indicato

Grazie per la collaborazione!
Rispondete direttamente qui su WhatsApp.
```

## Variabili Ambiente

```bash
# WhatsApp / Evolution API
EVOLUTION_API_URL=http://localhost:8080
EVOLUTION_API_KEY=evolution-api-key-change-me

# Database (gia presente)
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/dental_lab_crm
```

## Setup Evolution API

1. Container gia avviato sul VPS sulla porta 8080
2. Istanza "dental-lab" gia creata
3. Per collegare telefono: apri `http://VPS-IP:8080/manager`
4. Scansiona QR code con WhatsApp Business
5. Test: `curl http://localhost:8080 -H "apikey: evolution-api-key-change-me"`

## Pitfalls

- **Numero WhatsApp**: deve essere formato internazionale senza + (es: 391234567890)
- **Customer service window**: se il dentista non ha scritto al lab nelle ultime 24h, WhatsApp potrebbe bloccare il messaggio. Soluzione: usa un numero gia in rubrica loro, o chiedi al dentista di iniziare la conversazione.
- **Telefono**: deve essere sempre acceso e connesso a Internet (WiFi del laboratorio va bene)
- **SIM**: serve una SIM con numero attivo per l'attivazione. Dopo, puo stare su WiFi.
- **Rate limit**: non inviare piu di 10 messaggi al minuto per evitare ban
- **DB**: usare sempre rete Docker interna quando l'agente gira nel VPS (host: postgres, porta: 5432)

## Test

1. Crea un caso nel CRM con dati incompleti
2. Verifica che `verificationStatus = "pending"`
3. Chiama `POST /webhooks/new-case` con `{ "caseId": "..." }`
4. Controlla che l'agente:
   - Verifichi il caso
   - Trovi il numero WhatsApp del cliente
   - Invii il messaggio
   - Aggiorni il DB con `awaiting_info`
5. Rispondi dal telefono del dentista
6. Verifica che il webhook `whatsapp-reply` riceva la risposta

## File da Creare

```
backend/src/modules/whatsapp/
  ├── whatsapp.service.ts
  ├── assistant-orchestrator.service.ts
  ├── webhook.controller.ts
  ├── case-verifier.service.ts (o in modules/cases/)
  └── whatsapp.module.ts

backend/src/modules/cases/
  ├── case-verifier.service.ts (se non in whatsapp/)
  └── dto/
      └── verification-result.dto.ts
```

## Deploy

### Opzione A: NestJS Cron (nel backend)
Aggiungi il cron al backend NestJS. Pro: tutto integrato. Contro: se il backend e down, l'agente non gira.

### Opzione B: Hermes Cronjob separato
Crea un cronjob Hermes che chiama il webhook ogni 5 minuti. Pro: indipendente dal backend. Contro: un componente in piu da gestire.

### Opzione C: Webhook dal backend (consigliato)
Quando il backend crea un caso, chiama subito `POST /webhooks/new-case` verso se stesso o verso Hermes. Pro: real-time, semplice. Implementazione: aggiungere chiamata nel service `cases.service.ts` dopo `prisma.case.create()`.
