// Evolution API Client - WhatsApp Integration
// Usa questo file come reference per chiamare l'API WhatsApp dal backend NestJS

interface SendMessageRequest {
  number: string;     // Formato internazionale senza + (es: 391234567890)
  text: string;
}

interface EvolutionInstance {
  instanceName: string;
  instanceId: string;
  integration: string;
  status: string;
}

export class EvolutionApiClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(baseUrl: string, apiKey: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.apiKey = apiKey;
  }

  // Invia messaggio testo
  async sendText(instanceName: string, request: SendMessageRequest): Promise<any> {
    const response = await fetch(
      `${this.baseUrl}/message/sendText/${instanceName}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': this.apiKey,
        },
        body: JSON.stringify(request),
      }
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Evolution API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  // Invia immagine
  async sendImage(instanceName: string, number: string, imageBase64: string, caption?: string): Promise<any> {
    const response = await fetch(
      `${this.baseUrl}/message/sendMedia/${instanceName}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': this.apiKey,
        },
        body: JSON.stringify({
          number,
          media: imageBase64,
          caption: caption || '',
          mediatype: 'image',
        }),
      }
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Evolution API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  // Lista istanze
  async listInstances(): Promise<EvolutionInstance[]> {
    const response = await fetch(
      `${this.baseUrl}/instance/fetchInstances`,
      {
        headers: { 'apikey': this.apiKey },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to list instances: ${response.statusText}`);
    }

    return response.json();
  }

  // Crea istanza
  async createInstance(instanceName: string): Promise<any> {
    const response = await fetch(
      `${this.baseUrl}/instance/create`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': this.apiKey,
        },
        body: JSON.stringify({
          instanceName,
          token: `${instanceName}-secret-token`,
          qrcode: true,
          integration: 'WHATSAPP-BAILEYS',
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to create instance: ${response.statusText}`);
    }

    return response.json();
  }

  // Ottieni QR code per connessione
  async getQRCode(instanceName: string): Promise<any> {
    const response = await fetch(
      `${this.baseUrl}/instance/connect/${instanceName}`,
      {
        headers: { 'apikey': this.apiKey },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to get QR: ${response.statusText}`);
    }

    return response.json();
  }

  // Verifica stato istanza
  async getInstanceStatus(instanceName: string): Promise<any> {
    const response = await fetch(
      `${this.baseUrl}/instance/connectionState/${instanceName}`,
      {
        headers: { 'apikey': this.apiKey },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to get status: ${response.statusText}`);
    }

    return response.json();
  }

  // Configura webhook per ricevere risposte
  async setWebhook(instanceName: string, webhookUrl: string): Promise<any> {
    const response = await fetch(
      `${this.baseUrl}/webhook/set/${instanceName}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': this.apiKey,
        },
        body: JSON.stringify({
          enabled: true,
          url: webhookUrl,
          webhookByEvents: true,
          webhookBase64: false,
          events: [
            'messages.upsert',
            'messages.update',
            'connection.update',
          ],
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to set webhook: ${response.statusText}`);
    }

    return response.json();
  }

  // Formatta numero telefono per WhatsApp
  static formatPhone(phone: string): string {
    // Rimuove +, spazi, trattini
    let cleaned = phone.replace(/[\s\+\-()]/g, '');
    
    // Se inizia con 00, rimuovi
    if (cleaned.startsWith('00')) {
      cleaned = cleaned.substring(2);
    }
    
    // Se numero italiano senza prefisso (10 cifre), aggiungi 39
    if (cleaned.length === 10 && cleaned.startsWith('3')) {
      cleaned = '39' + cleaned;
    }
    
    return cleaned;
  }
}

// Esempio uso
async function example() {
  const client = new EvolutionApiClient(
    'http://localhost:8080',
    'evolution-api-key-change-me'
  );

  // Invia messaggio
  await client.sendText('dental-lab', {
    number: '391234567890',
    text: 'Ciao! Messaggio di test dal Dental Lab CRM.',
  });

  // Lista istanze
  const instances = await client.listInstances();
  console.log('Istanze:', instances);
}

export default EvolutionApiClient;
