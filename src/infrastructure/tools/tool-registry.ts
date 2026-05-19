import { z } from 'zod'
import type { ChatToolDefinition } from '../../domain/chat.ts'
import type { DocumentsPort, ToolPort } from '../../application/ports.ts'

export class ToolRegistry implements ToolPort {
  readonly definitions: ChatToolDefinition[] = [
    {
      type: 'function',
      function: {
        name: 'get_weather',
        description: 'Retourne la météo actuelle pour une ville. Utilise une API publique.',
        parameters: {
          type: 'object',
          required: ['city'],
          properties: {
            city: { type: 'string', description: 'Nom de la ville (ex: Paris, Lyon, Bordeaux)' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'calculator',
        description: 'Évalue une expression mathématique simple (ex: "2 + 3 * 4", "sqrt(16)").',
        parameters: {
          type: 'object',
          required: ['expression'],
          properties: {
            expression: { type: 'string', description: 'Expression mathématique à évaluer' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'get_datetime',
        description: 'Retourne la date et l\'heure actuelle.',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'read_local_file',
        description: 'Lit le contenu d\'un fichier dans le dossier ./docs du projet.',
        parameters: {
          type: 'object',
          required: ['filename'],
          properties: {
            filename: { type: 'string', description: 'Nom du fichier dans ./docs (ex: "notes.md")' }
          }
        }
      }
    }
  ]

  constructor(private readonly documents: DocumentsPort) {}

  async execute(name: string, rawArgs: unknown): Promise<string> {
    switch (name) {
      case 'get_weather':
        return getWeather(z.object({ city: z.string().min(1) }).parse(rawArgs))
      case 'calculator':
        return calculator(z.object({ expression: z.string().min(1) }).parse(rawArgs))
      case 'get_datetime':
        z.object({}).passthrough().parse(rawArgs)
        return new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })
      case 'read_local_file': {
        const args = z.object({ filename: z.string().min(1) }).parse(rawArgs)
        const content = await this.documents.readMarkdownDocument(args.filename)
        return content.slice(0, 4000)
      }
      default:
        throw new Error(`Tool inconnu: ${name}`)
    }
  }
}

async function getWeather({ city }: { city: string }): Promise<string> {
  const url = `https://wttr.in/${encodeURIComponent(city)}?format=%C+%t+%h+humidité`
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Météo indisponible pour ${city}`)
  return response.text()
}

function calculator({ expression }: { expression: string }): string {
  const safe = /^[\d\s+\-*/().^%,a-z]+$/i
  if (!safe.test(expression)) throw new Error(`Expression non autorisée: ${expression}`)

  const mathFunction = new Function(
    'Math',
    `"use strict"; return (${expression
      .replace(/\^/g, '**')
      .replace(/sqrt/g, 'Math.sqrt')
      .replace(/abs/g, 'Math.abs')
      .replace(/floor/g, 'Math.floor')
      .replace(/ceil/g, 'Math.ceil')
      .replace(/round/g, 'Math.round')
      .replace(/pi/gi, 'Math.PI')
    })`
  )

  const result = mathFunction(Math)
  if (typeof result !== 'number' || !Number.isFinite(result)) throw new Error('Résultat invalide')
  return String(result)
}
