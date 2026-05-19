# Istruzioni - Dental Lab CRM Agent Pack

## Per usare questo pacchetto sul tuo PC Windows con Claude Code

---

### 1. Copia i file sul PC

Scarica o copia l'intera cartella `dental-lab-crm-agent-pack/` sul tuo PC Windows in:
```
C:\Users\rsciu\projects\dental-lab-crm-agent-pack\
```

---

### 2. Prompt da dare a Claude Code

Apri VS Code con Claude Code e incolla questi prompt per implementare le feature.

#### Prompt A: Importazione Casi da Foto

```
Implementa la feature "Importazione Casi da Foto" nel Dental Lab CRM usando il file prompts/prompt-vision-import.md come guida completa.

Stack: NestJS backend + React frontend + Prisma + PostgreSQL.

Crea:
1. Backend: endpoint POST /api/cases/import-from-vision che riceve un'immagine, la analizza con Gemini 2.5 Flash, e restituisce i dati estratti
2. Frontend: componente ImportVisionPage con upload foto, preview risultati AI, e conferma creazione caso
3. Service: GeminiVisionService per chiamare l'API Google AI Studio

Usa lo schema Prisma fornito in shared/schema.prisma.
Usa il client Gemini fornito in shared/gemini-vision-client.ts come reference.

Chiave API Gemini: ottienila da https://aistudio.google.com/apikey
```

#### Prompt B: Agente Assistenza WhatsApp

```
Implementa l'agente assistenza clienti WhatsApp nel Dental Lab CRM usando il file prompts/prompt-whatsapp-assistant.md come guida completa.

Stack: NestJS + Prisma + PostgreSQL + Evolution API (WhatsApp).

Crea:
1. CaseVerifierService: verifica completezza dati di ogni caso clinico
2. WhatsAppService: invia messaggi via Evolution API
3. AssistantOrchestratorService: coordina verifica + invio WhatsApp
4. Webhook controller: riceve trigger dal backend e risposte dai dentisti
5. Cron job: verifica casi pending ogni 5 minuti

Usa lo schema Prisma fornito in shared/schema.prisma.
Usa il client Evolution API fornito in shared/evolution-api-client.ts come reference.

Evolution API e gia installato sul VPS (porta 8080). Per collegare il telefono:
- Apri http://VPS-IP:8080/manager
- Scansiona QR code con WhatsApp Business
```

---

### 3. Setup ambiente locale

#### Step 1: Installa prerequisiti
- Node.js 20+ (da nodejs.org)
- Docker Desktop (da docker.com)
- Git

#### Step 2: Avvia servizi Docker
```bash
cd dental-lab-crm-agent-pack
docker-compose up -d
```

Questo avvia:
- PostgreSQL su localhost:5432
- Redis su localhost:6379
- MinIO su localhost:9000/9001
- Evolution API su localhost:8080

#### Step 3: Configura variabili ambiente
```bash
cp .env.example .env
```
Modifica `.env` con:
- `GEMINI_API_KEY` (da aistudio.google.com)
- `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/dental_lab_crm`
- `EVOLUTION_API_URL=http://localhost:8080`

---

### 4. Struttura file del pacchetto

```
dental-lab-crm-agent-pack/
├── README.md                          # Panoramica progetto
├── ISTRUZIONI.md                      # Questo file
├── .env.example                       # Template variabili ambiente
├── docker-compose.yml                 # Docker per locale (DB, Redis, MinIO, Evolution)
├── prompts/
│   ├── prompt-vision-import.md        # Prompt completo per Claude Code: import foto
│   └── prompt-whatsapp-assistant.md   # Prompt completo per Claude Code: agente WhatsApp
└── shared/
    ├── schema.prisma                    # Schema database completo (Prisma)
    ├── gemini-vision-client.ts        # Client TypeScript per Gemini API
    └── evolution-api-client.ts        # Client TypeScript per WhatsApp API
```

---

### 5. Workflow consigliato

1. **Fase 1**: Dai Prompt A a Claude Code, implementa importazione foto
2. **Fase 2**: Testa con una foto RX/fake, verifica estrazione dati
3. **Fase 3**: Dai Prompt B a Claude Code, implementa agente WhatsApp
4. **Fase 4**: Collega telefono WhatsApp a Evolution API sul VPS
5. **Fase 5**: Crea caso incompleto, verifica che l'agente invii WhatsApp

---

### 6. Note importanti

- **Gemini API**: usa `gemini-2.5-flash`, non `gemini-2.0-flash` (quota diversa)
- **Evolution API**: telefono deve essere sempre acceso e connesso
- **Numero WhatsApp**: formato internazionale senza + (es: 391234567890)
- **Customer service window**: se il dentista non ha scritto al lab nelle ultime 24h, WhatsApp potrebbe bloccare il messaggio. Usa numero gia in rubrica.
- **Schema FDI**: numeri denti validi sono 11-18, 21-28, 31-38, 41-48

---

### 7. Supporto

Se hai problemi:
1. Controlla log Docker: `docker-compose logs`
2. Verifica API Evolution: `curl http://localhost:8080`
3. Verifica API Gemini: testa la key su aistudio.google.com
4. Chiedi a Hermes su Telegram per supporto

---

**Buon lavoro!**
