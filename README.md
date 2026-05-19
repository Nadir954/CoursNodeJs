# CoursNodeJs

Step 6 du cours Node.js, réécrite en TypeScript avec une architecture hexagonale.

## Installation

```bash
npm install --legacy-peer-deps
```

## Lancer l'API HTTP

```bash
npm start
```

Par défaut, l'API écoute sur le port `3000`. Pour choisir un autre port :

```bash
PORT=3006 npm start
```

## Vérifier le serveur

```bash
curl http://localhost:3000/health
```

Réponse attendue :

```json
{"status":"ok"}
```

## Vérifier TypeScript

```bash
npm run typecheck
```

## Lancer le serveur MCP

```bash
npm run mcp
```
