import Database from 'better-sqlite3'
import { join } from 'node:path'
import type {
  ChunksPort,
  Conversation,
  ConversationMessage,
  ConversationRepositoryPort,
  ConversationSummary
} from '../../application/ports.ts'
import type { StoredChunk } from '../../domain/rag.ts'

export type SqliteContext = {
  db: Database.Database
  chunks: SqliteChunksRepository
  conversations: SqliteConversationRepository
}

export function createSqliteContext(dbPath = process.env.DB_PATH ?? join(process.cwd(), 'data.db')): SqliteContext {
  const db = new Database(dbPath)

  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      title     TEXT    NOT NULL,
      createdAt TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      conversationId INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role           TEXT    NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
      content        TEXT    NOT NULL,
      createdAt      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS chunks (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      source    TEXT    NOT NULL,
      section   TEXT    NOT NULL,
      position  INTEGER NOT NULL,
      content   TEXT    NOT NULL,
      embedding TEXT    NOT NULL
    );
  `)

  return {
    db,
    chunks: new SqliteChunksRepository(db),
    conversations: new SqliteConversationRepository(db)
  }
}

export class SqliteChunksRepository implements ChunksPort {
  private readonly insertChunk
  private readonly getAllChunks
  private readonly countChunks

  constructor(private readonly db: Database.Database) {
    this.insertChunk = db.prepare('INSERT INTO chunks (source, section, position, content, embedding) VALUES (?, ?, ?, ?, ?)')
    this.getAllChunks = db.prepare('SELECT id, source, section, position, content, embedding FROM chunks')
    this.countChunks = db.prepare('SELECT COUNT(*) as count FROM chunks')
  }

  replaceAll(chunks: StoredChunk[]): void {
    const replace = this.db.transaction((items: StoredChunk[]) => {
      this.db.prepare('DELETE FROM chunks').run()
      for (const chunk of items) {
        this.insertChunk.run(
          chunk.source,
          chunk.section,
          chunk.position,
          chunk.content,
          JSON.stringify(chunk.embedding)
        )
      }
    })

    replace(chunks)
  }

  findAll(): StoredChunk[] {
    return this.getAllChunks.all().map((row: any) => ({
      id: row.id,
      source: row.source,
      section: row.section,
      position: row.position,
      content: row.content,
      embedding: JSON.parse(row.embedding)
    }))
  }

  count(): number {
    return (this.countChunks.get() as { count: number }).count
  }
}

export class SqliteConversationRepository implements ConversationRepositoryPort {
  private readonly createConversation
  private readonly listConversations
  private readonly getConversation
  private readonly deleteConversation
  private readonly getMessages
  private readonly addConversationMessage
  private readonly updateConversationTitle

  constructor(db: Database.Database) {
    this.createConversation = db.prepare('INSERT INTO conversations (title) VALUES (?) RETURNING *')
    this.listConversations = db.prepare(`
      SELECT c.id, c.title, c.createdAt,
             COUNT(m.id) AS messageCount
      FROM conversations c
      LEFT JOIN messages m ON m.conversationId = c.id
      GROUP BY c.id ORDER BY c.createdAt DESC
    `)
    this.getConversation = db.prepare('SELECT * FROM conversations WHERE id = ?')
    this.deleteConversation = db.prepare('DELETE FROM conversations WHERE id = ?')
    this.getMessages = db.prepare('SELECT * FROM messages WHERE conversationId = ? ORDER BY id')
    this.addConversationMessage = db.prepare('INSERT INTO messages (conversationId, role, content) VALUES (?, ?, ?) RETURNING *')
    this.updateConversationTitle = db.prepare('UPDATE conversations SET title = ? WHERE id = ?')
  }

  create(title: string): Conversation {
    return this.createConversation.get(title) as Conversation
  }

  list(): ConversationSummary[] {
    return this.listConversations.all() as ConversationSummary[]
  }

  findById(id: number): Conversation | undefined {
    return this.getConversation.get(id) as Conversation | undefined
  }

  delete(id: number): number {
    return this.deleteConversation.run(id).changes
  }

  listMessages(conversationId: number): ConversationMessage[] {
    return this.getMessages.all(conversationId) as ConversationMessage[]
  }

  addMessage(conversationId: number, role: string, content: string): ConversationMessage {
    return this.addConversationMessage.get(conversationId, role, content) as ConversationMessage
  }

  updateTitle(id: number, title: string): void {
    this.updateConversationTitle.run(title, id)
  }
}
