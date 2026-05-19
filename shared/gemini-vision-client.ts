// Gemini Vision Client - Image Analysis for Dental Cases
// Chiamata diretta a Google Gemini 2.5 Flash API

interface GeminiContent {
  parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }>;
}

interface GeminiRequest {
  contents: GeminiContent[];
  generationConfig: {
    temperature: number;
    maxOutputTokens: number;
    responseMimeType?: string;
  };
}

interface VisionResult {
  patientName: string | null;
  dentistName: string | null;
  studioName: string | null;
  notes: string | null;
  teeth: Array<{
    toothNumber: number;
    workType: string;
    material: string;
    vitaColor: string | null;
    notes: string | null;
  }>;
  dueDate: string | null;
  priority: string;
  confidence: number;
}

export class GeminiVisionClient {
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model = 'gemini-2.5-flash') {
    this.apiKey = apiKey;
    this.model = model;
  }

  async analyzeImage(imageBase64: string, mimeType = 'image/jpeg'): Promise<VisionResult> {
    const systemPrompt = `Sei un assistente per un laboratorio odontotecnico. Analizza questa immagine (RX dentale, foto intraorale, prescrizione scritta, o documento) ed estrai le seguenti informazioni:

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
Schema FDI denti:
ARCATA SUPERIORE DESTRA: 18 17 16 15 14 13 12 11
ARCATA SUPERIORE SINISTRA: 21 22 23 24 25 26 27 28
ARCATA INFERIORE DESTRA: 48 47 46 45 44 43 42 41
ARCATA INFERIORE SINISTRA: 31 32 33 34 35 36 37 38

Materiali validi: ZR (Zirconio), EMAX (Disilicato Litio), PMMA, RES (Resina), CR_CO (Cromo-Cobalto), CERAM (Ceramica), COMP (Composito), ALT (Altro).`;

    const request: GeminiRequest = {
      contents: [{
        parts: [
          { text: systemPrompt },
          { inline_data: { mime_type: mimeType, data: imageBase64 } }
        ]
      }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 4000,
        responseMimeType: 'application/json',
      },
    };

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      }
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Gemini API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!text) {
      throw new Error('Empty response from Gemini');
    }

    // Estrai JSON dalla risposta (se Gemini wrappa in markdown)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const jsonStr = jsonMatch ? jsonMatch[0] : text;
    
    return JSON.parse(jsonStr) as VisionResult;
  }

  // Analizza multiple immagini e mergia risultati
  async analyzeMultipleImages(images: Array<{ base64: string; mimeType: string }>): Promise<VisionResult> {
    const results = await Promise.all(
      images.map(img => this.analyzeImage(img.base64, img.mimeType).catch(() => null))
    );

    const validResults = results.filter(r => r !== null) as VisionResult[];
    if (validResults.length === 0) {
      throw new Error('All image analyses failed');
    }

    if (validResults.length === 1) {
      return validResults[0];
    }

    // Merge: prendi il caso con piu denti e confidence piu alta
    return validResults.reduce((best, current) => {
      if (current.teeth.length > best.teeth.length) return current;
      if (current.teeth.length === best.teeth.length && current.confidence > best.confidence) {
        return current;
      }
      return best;
    });
  }

  // Converte file buffer in base64
  static bufferToBase64(buffer: Buffer): string {
    return buffer.toString('base64');
  }
}

export default GeminiVisionClient;
