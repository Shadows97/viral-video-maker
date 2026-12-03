import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  decryptSecret,
  encryptSecret,
  maskApiKey,
  ProviderHealthResult,
} from '@virale/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CredentialsService {
  constructor(private readonly prisma: PrismaService) {}

  private getMasterKey(): string {
    const key = process.env.ENCRYPTION_MASTER_KEY;
    if (!key) {
      throw new Error('ENCRYPTION_MASTER_KEY is not configured');
    }
    return key;
  }

  async listMasked() {
    const rows = await this.prisma.providerCredential.findMany({
      orderBy: { providerName: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      providerName: row.providerName,
      maskedKey: row.maskedKey,
      isActive: row.isActive,
      defaultModels: row.defaultModels,
      updatedAt: row.updatedAt,
    }));
  }

  async upsertCredential(providerName: string, apiKey: string, defaultModels?: Record<string, string>) {
    const normalized = providerName.trim().toLowerCase();
    const cleanedKey = apiKey.trim();
    if (!normalized || cleanedKey.length < 6) {
      throw new BadRequestException('Clé API invalide (longueur insuffisante).');
    }

    const encrypted = encryptSecret(cleanedKey, this.getMasterKey());
    const maskedKey = maskApiKey(cleanedKey);

    const saved = await this.prisma.providerCredential.upsert({
      where: { providerName: normalized },
      create: {
        providerName: normalized,
        encryptedApiKey: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        maskedKey,
        isActive: true,
        defaultModels: defaultModels ?? undefined,
      },
      update: {
        encryptedApiKey: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        maskedKey,
        isActive: true,
        ...(defaultModels ? { defaultModels } : {}),
      },
    });

    return {
      id: saved.id,
      providerName: saved.providerName,
      maskedKey: saved.maskedKey,
      isActive: saved.isActive,
      defaultModels: saved.defaultModels,
      updatedAt: saved.updatedAt,
    };
  }

  async deleteCredential(providerName: string) {
    const normalized = providerName.trim().toLowerCase();
    await this.prisma.providerCredential.deleteMany({
      where: { providerName: normalized },
    });
    return { deleted: true, providerName: normalized };
  }

  async getDecryptedKey(providerName: string): Promise<string> {
    const normalized = providerName.trim().toLowerCase();
    const row = await this.prisma.providerCredential.findUnique({
      where: { providerName: normalized },
    });
    if (!row || !row.isActive) {
      throw new NotFoundException(
        `Aucune clé API active trouvée pour le provider "${normalized}". Configurez-la dans Paramètres.`,
      );
    }
    return decryptSecret(
      {
        ciphertext: row.encryptedApiKey,
        iv: row.iv,
        authTag: row.authTag,
      },
      this.getMasterKey(),
    );
  }

  async testConnection(providerName: string, overrideApiKey?: string): Promise<ProviderHealthResult> {
    const normalized = providerName.trim().toLowerCase();
    const apiKey = overrideApiKey?.trim() || (await this.getDecryptedKey(normalized));
    const startedAt = Date.now();

    if (normalized === 'xai') {
      const baseUrl = (process.env.XAI_BASE_URL || 'https://api.x.ai/v1').replace(/\/$/, '');
      try {
        const res = await fetch(`${baseUrl}/models`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(15000),
        });
        const latencyMs = Date.now() - startedAt;
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          return {
            ok: false,
            latencyMs,
            message: `Erreur xAI HTTP ${res.status}: ${text.slice(0, 200)}`,
          };
        }
        const json = (await res.json()) as { data?: Array<{ id: string }> };
        const models = (json.data || []).map((m) => m.id).sort();
        return {
          ok: true,
          latencyMs,
          availableModels: models,
          message: `Connexion xAI réussie (${models.length} modèles disponibles).`,
        };
      } catch (err) {
        return {
          ok: false,
          latencyMs: Date.now() - startedAt,
          message: `Impossible de joindre xAI: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    if (normalized === 'openai') {
      try {
        const res = await fetch('https://api.openai.com/v1/models', {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(15000),
        });
        const latencyMs = Date.now() - startedAt;
        return {
          ok: res.ok,
          latencyMs,
          message: res.ok ? 'Connexion OpenAI réussie.' : `Erreur OpenAI HTTP ${res.status}`,
        };
      } catch (err) {
        return {
          ok: false,
          latencyMs: Date.now() - startedAt,
          message: `Erreur réseau OpenAI: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    if (normalized === 'anthropic') {
      try {
        const res = await fetch('https://api.anthropic.com/v1/models', {
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          signal: AbortSignal.timeout(15000),
        });
        const latencyMs = Date.now() - startedAt;
        return {
          ok: res.ok,
          latencyMs,
          message: res.ok ? 'Connexion Anthropic réussie.' : `Erreur Anthropic HTTP ${res.status}`,
        };
      } catch (err) {
        return {
          ok: false,
          latencyMs: Date.now() - startedAt,
          message: `Erreur réseau Anthropic: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    if (normalized === 'google') {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(15000) },
        );
        const latencyMs = Date.now() - startedAt;
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          return {
            ok: false,
            latencyMs,
            message: `Erreur Google Gemini HTTP ${res.status}: ${text.slice(0, 200)}`,
          };
        }
        const json = (await res.json()) as { models?: Array<{ name?: string }> };
        const models = (json.models || [])
          .map((m) => (m.name || '').replace(/^models\//, ''))
          .filter((n) => n.includes('gemini'))
          .sort();
        return {
          ok: true,
          latencyMs,
          availableModels: models,
          message: `Connexion Google Gemini réussie (${models.length} modèles Gemini détectés, TTS prêt).`,
        };
      } catch (err) {
        return {
          ok: false,
          latencyMs: Date.now() - startedAt,
          message: `Erreur réseau Google Gemini: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    if (normalized === 'elevenlabs') {
      try {
        const res = await fetch('https://api.elevenlabs.io/v1/voices', {
          headers: { 'xi-api-key': apiKey },
          signal: AbortSignal.timeout(15000),
        });
        const latencyMs = Date.now() - startedAt;
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          return {
            ok: false,
            latencyMs,
            message: `Erreur ElevenLabs HTTP ${res.status}: ${text.slice(0, 200)}`,
          };
        }
        const json = (await res.json()) as { voices?: Array<{ name?: string; voice_id?: string }> };
        const count = json.voices?.length || 0;
        return {
          ok: true,
          latencyMs,
          message: `Connexion ElevenLabs réussie (${count} voix disponibles, TTS & Speech-to-Speech prêts).`,
        };
      } catch (err) {
        return {
          ok: false,
          latencyMs: Date.now() - startedAt,
          message: `Erreur réseau ElevenLabs: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    return {
      ok: true,
      latencyMs: Date.now() - startedAt,
      message: `Clé enregistrée pour "${normalized}" (test distant non implémenté pour ce provider).`,
    };
  }
}
