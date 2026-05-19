# Dental Lab CRM Agent Pack

Pacchetto completo per sviluppo locale del sistema agenti AI per Dental Lab CRM.
Da usare con Claude Code / VS Code sul PC Windows.

---

## Contenuto

| Cartella | Descrizione |
|----------|-------------|
| `vision-case-import/` | Agente importazione casi da foto (Gemini Vision + estrazione dati) |
| `whatsapp-assistant/` | Agente assistenza clienti via WhatsApp (Evolution API) |
| `shared/` | Schema DB, API client, utility comuni |
| `docs/` | Documentazione completa |
| `prompts/` | Prompt pronti per Claude Code |

---

## Stack Tecnico

- **Backend**: NestJS + TypeScript + Prisma + PostgreSQL
- **Frontend**: React 18 + Vite + Tailwind + shadcn/ui
- **AI Vision**: Google Gemini 2.5 Flash (AI Studio API)
- **WhatsApp**: Evolution API v2.2.3 (Docker, Baileys)
- **Storage**: MinIO (S3-compatibile)
- **DB**: PostgreSQL 15 + Redis 7
- **Deploy**: Docker Compose su VPS

---

## Quick Start (PC Windows)

### 1. Prerequisiti
- Node.js 20+
- Docker Desktop
- VS Code + Claude Code extension
- Git

### 2. Clone e setup
```bash
git clone <repo-url>
cd dental-lab-crm-agent-pack
npm install
```

### 3. Variabili ambiente
Copia `.env.example` in `.env` e configura:
- `GEMINI_API_KEY` (da aistudio.google.com)
- `DATABASE_URL` (PostgreSQL locale o remoto)
- `EVOLUTION_API_URL` (http://localhost:8080 o VPS)
- `EVOLUTION_API_KEY`

### 4. Avvio locale
```bash
# DB + Redis + MinIO + Evolution API
docker-compose up -d

# Backend NestJS
cd backend && npm run start:dev

# Frontend Vite
cd frontend && npm run dev
```

---

## Struttura Progetto Completa

```
dental-lab-crm/
├── backend/
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/           # Google OAuth + JWT
│   │   │   ├── users/          # Admin, operator, client
│   │   │   ├── clients/        # Studi dentistici
│   │   │   ├── dentists/       # Dentisti operanti
│   │   │   ├── cases/          # Casi clinici + API import
│   │   │   ├── case-teeth/     # Schema dentale FDI
│   │   │   ├── files/          # Upload STL/PLY/IMG
│   │   │   ├── chat/           # WebSocket per caso
│   │   │   ├── price-lists/    # Listini prezzi
│   │   │   └── notifications/  # Alert interni
│   │   ├── prisma/
│   │   │   ├── schema.prisma   # Schema DB
│   │   │   └── seed.ts         # Dati demo
│   │   └── main.ts
│   ├── Dockerfile
│   └── .env.production
├── frontend/
│   ├── src/
│   │   ├── components/         # shadcn/ui + custom
│   │   ├── pages/
│   │   │   ├── admin/          # Dashboard, casi, clienti
│   │   │   ├── client/         # Portale dentisti
│   │   │   └── auth/           # Login
│   │   ├── hooks/              # useAuth, useCases
│   │   ├── services/           # API client
│   │   └── i18n/               # it, en, fr, he
│   └── vite.config.ts
├── docker-compose.yml            # Tutto il sistema
└── README.md
```

---

## Contatti e Supporto

- **Repo GitHub**: shkshk88/shen3d-cutter (o nuovo repo)
- **Deploy**: VPS con Docker Compose
- **AI**: Gemini API (Google AI Studio)
- **WhatsApp**: Evolution API self-hosted

---

## Prossimi Step Suggeriti

1. [ ] Configurare Gemini API key in `.env`
2. [ ] Testare importazione caso da foto fittizia
3. [ ] Collegare telefono WhatsApp a Evolution API
4. [ ] Testare messaggio automatico a dentista
5. [ ] Integrare webhook backend → agente Hermes
