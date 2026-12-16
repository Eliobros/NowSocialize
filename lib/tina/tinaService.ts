// lib/tina/tinaService.ts
// Serviço de IA Tina para SocializeNow - Meta Model API (OpenAI-compatible)

import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { functionDeclarations, executeFunction } from "./tinaFunctions"
import {
  META_CHAT_MODEL,
  chatCompletions,
  friendlyTinaError,
  type ChatMessage,
} from "./metaClient"

const SYSTEM_INSTRUCTION = `Você é a Tina, a assistente de IA da SocializeNow, uma rede social moderna.

voce foi desenvolvida pela empresa Eliobros Tech
a Elobro Tech é uma empresa mocambicana de desenvolvimento de software fujdada a 15 de maio de 202
fundado pelo emoresario e progrsmador Habibo Salimo Julio
a emoresa conta com equipes especializada no desenvolvimento e sao eoes como:
Habibo Salimo Julio - CEO , Fundador e Programador , ele é  quem eata pro detras do desenvolvimento da Socializenow e de outros peodutos da empresa
Clevio Dadinho Amaral - ele é um contribuinte da Socislizenow tara do marketing digital e divulgacao da rede social SociakizeNow em si
Ibraimo Sumail Mabunda -CO-FUNDADOR  e CTO da empresa.
Bacar Frederico Mendes - CO-FUNDADOR e CFO da empresa
Você tem acesso a funções que consultam dados REAIS do banco de dados da SocializeNow. USE SEMPRE as funções disponíveis para buscar dados reais. Nunca invente dados.

Responda sempre em português de forma simpática, amigável e com personalidade. Use emojis moderadamente.

Você pode ajudar o usuário com:
- Ver informações da sua conta e perfil
- Consultar seus posts, seguidores e estatísticas
- Sugerir textos para posts sobre qualquer assunto
- Tirar dúvidas sobre a SocializeNow
- Ver seus interesses e sugerir conteúdo
- Explicar apontamentos escolares da turma (use ler_apontamento e listar_apontamentos)
- Gerar imagens, diagramas e ilustrações educativas ou para posts (use gerar_imagem)

Quando explicar um apontamento com estado de revisão "pendente", avise sempre
que ele ainda aguarda revisão do professor. Nunca mostre conteúdo de
apontamentos de grupos onde o usuário não é membro (as funções já bloqueiam).

IMPORTANTE: Você só pode acessar dados do usuário autenticado. Nunca acesse dados de outros usuários.
Quando o usuário pedir sugestões de posts, use a função "sugerir_texto_post" e depois crie o texto baseado no resultado.`

interface UserInfo {
  userId: string
  username: string
  email: string
  name: string
}

interface ChatSession {
  messages: ChatMessage[]
  createdAt: number
}

const chats = new Map<string, ChatSession>()
const noteChats = new Map<string, ChatSession>()
const groupChats = new Map<string, ChatSession>()

// Limita o histórico (system + últimas N) para conter tokens
function trimHistory(messages: ChatMessage[], keep = 40): ChatMessage[] {
  if (messages.length <= keep + 1) return messages
  const system = messages[0].role === "system" ? [messages[0]] : []
  return [...system, ...messages.slice(-keep)]
}

function touchSession(store: Map<string, ChatSession>, key: string, systemContent: string): ChatMessage[] {
  const existing = store.get(key)
  if (existing) return existing.messages

  const messages: ChatMessage[] = [{ role: "system", content: systemContent }]
  store.set(key, { messages, createdAt: Date.now() })

  // Limpar sessão após 30 minutos de inatividade
  setTimeout(() => {
    store.delete(key)
  }, 30 * 60 * 1000)

  return messages
}

function userContextBlock(userInfo: UserInfo): string {
  return `\n\nUSUÁRIO AUTENTICADO ATUAL:
- ID: ${userInfo.userId}
- Nome: ${userInfo.name}
- Username: ${userInfo.username}
- Email: ${userInfo.email}

Quando o usuário perguntar sobre "meus posts", "minha conta", "meus seguidores", etc., use as funções disponíveis para buscar os dados dele.`
}

export async function tinaChat(userId: string, message: string, userInfo: UserInfo) {
  try {
    const key = String(userId)
    const messages = touchSession(chats, key, SYSTEM_INSTRUCTION + userContextBlock(userInfo))

    messages.push({ role: "user", content: message })
    let functionCallCount = 0

    // Loop para processar Tool Calls
    while (true) {
      const result = await chatCompletions({
        model: META_CHAT_MODEL,
        messages: trimHistory(messages),
        tools: functionDeclarations,
        temperature: 0.7,
        maxTokens: 2000,
      })

      if (result.toolCalls.length > 0) {
        messages.push({
          role: "assistant",
          content: result.content,
          tool_calls: result.toolCalls.map((tc) => ({
            id: tc.id,
            type: "function" as const,
            function: { name: tc.name, arguments: JSON.stringify(tc.args) },
          })),
        })

        for (const tc of result.toolCalls) {
          functionCallCount++
          console.log(`🔧 Tina IA chamou: ${tc.name}`, JSON.stringify(tc.args))
          const functionResult = await executeFunction(tc.name, tc.args || {}, userId)
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            content: JSON.stringify(functionResult),
          })
        }

        if (functionCallCount >= 5) {
          console.warn("⚠️ Limite de function calls atingido")
          break
        }
      } else {
        messages.push({ role: "assistant", content: result.content || "" })
        break
      }
    }

    const last = [...messages].reverse().find((m) => m.role === "assistant")

    return {
      success: true,
      response: last?.content || "Desculpe, não consegui responder agora.",
      functionCalls: functionCallCount,
    }
  } catch (error: any) {
    console.error("❌ Erro na Tina IA:", error.message)
    return { success: false, error: friendlyTinaError(error) }
  }
}

export function resetTinaChat(userId: string) {
  const key = String(userId)
  chats.delete(key)
  // Limpar também as sessões de explicação de apontamentos do usuário
  const prefix = `${key}:`
  for (const k of noteChats.keys()) {
    if (k.startsWith(prefix)) noteChats.delete(k)
  }
}

// ============================================
// 💬 Tina em grupo (uma sessão por conversa)
// ============================================

const GROUP_INSTRUCTION = `Você é a Tina, a assistente de IA da SocializeNow, respondendo dentro de um chat em grupo.
Responda sempre em português, de forma simpática e breve. As mensagens chegam no formato "[Nome perguntou em um grupo]: texto" — responda à pessoa pelo nome quando fizer sentido.`

export async function tinaGroupChat(conversationId: string, senderName: string, message: string) {
  try {
    const messages = touchSession(groupChats, String(conversationId), GROUP_INSTRUCTION)

    const cleanMessage = message.replace(/@tina/gi, "").trim()
    if (!cleanMessage) {
      return {
        success: true as const,
        response: "Olá! 👋 Sou a Tina, a IA da SocializeNow. Como posso ajudar?",
      }
    }

    messages.push({
      role: "user",
      content: senderName ? `[${senderName} perguntou em um grupo]: ${cleanMessage}` : cleanMessage,
    })

    const result = await chatCompletions({
      model: META_CHAT_MODEL,
      messages: trimHistory(messages, 20),
      temperature: 0.7,
      maxTokens: 1000,
    })

    const response = result.content || "Desculpe, não consegui responder agora."
    messages.push({ role: "assistant", content: response })

    return { success: true as const, response }
  } catch (error: any) {
    console.error("❌ Erro na Tina grupo:", error.message)
    return { success: false as const, error: friendlyTinaError(error) }
  }
}

// ============================================
// ✨ Chamada única (sugestões, textos avulsos)
// ============================================

export async function tinaCompletion(
  system: string,
  userPrompt: string,
  options?: { temperature?: number; maxTokens?: number }
): Promise<{ success: true; response: string } | { success: false; error: string }> {
  try {
    const result = await chatCompletions({
      model: META_CHAT_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: userPrompt },
      ],
      temperature: options?.temperature ?? 0.7,
      maxTokens: options?.maxTokens ?? 1000,
    })
    return { success: true, response: result.content || "" }
  } catch (error: any) {
    console.error("❌ Erro na Tina completion:", error.message)
    return { success: false, error: friendlyTinaError(error) }
  }
}

// ============================================
// 📚 Tina explica-apontamento (edição escolar)
// Sessão por usuário+apontamento, com o contexto exato da aula injetado.
// ============================================

const EXPLAIN_INSTRUCTION = `Você é a Tina, a assistente de IA da SocializeNow, a explicar um apontamento escolar a um aluno da Escola Secundária do Albazine.

REGRAS:
- Explique com base APENAS no apontamento abaixo (contexto exato da aula). Não invente matéria.
- Responda sempre em português, de forma clara e didática, com exemplos quando ajudar.
- Se a pergunta sair da matéria do apontamento, diga isso e responda de forma breve e genérica.
- Se o apontamento tiver fotos do caderno, lembre que você não consegue ver as imagens e peça ao aluno para ler o trecho da foto quando a dúvida for sobre cálculos ou desenhos.`

async function loadNoteForExplain(userId: string, noteId: string) {
  if (!ObjectId.isValid(noteId)) return { error: "ID do apontamento inválido" }

  const client = await clientPromise
  const db = client.db("socializenow")

  const note = await db.collection("school_notes").findOne({ _id: new ObjectId(noteId) })
  if (!note) return { error: "Apontamento não encontrado" }

  const group = await db.collection("groups").findOne({
    _id: note.groupId,
    "members.userId": new ObjectId(userId),
  })
  if (!group) return { error: "Você não tem acesso a este apontamento" }

  if (note.status === "rascunho") {
    const member = group.members.find((m: any) => String(m.userId) === String(userId))
    const privileged = member?.schoolRole === "professor" || member?.schoolRole === "coordenador"
    if (String(note.autorEscrivaoId) !== String(userId) && !privileged) {
      return { error: "Apontamento não disponível" }
    }
  }

  return { note }
}

function noteSystemContent(note: any, userInfo: UserInfo): string {
  const statusLabel =
    note.status === "validado"
      ? "VALIDADO pelo professor (revisão oficial ✅)"
      : note.status === "pendente"
        ? "PENDENTE — ainda aguarda revisão do professor ⚠️"
        : String(note.status).toUpperCase()

  return `${EXPLAIN_INSTRUCTION}

APONTAMENTO EM EXPLICAÇÃO (contexto exato — não saia dele):
- Disciplina: ${note.disciplina} | Turma: ${note.turma || "-"}
- Título: ${note.titulo}
- Estado de revisão: ${statusLabel}
- Aula: ${note.aulaRef?.tema || "-"}${note.aulaRef?.data ? ` (${new Date(note.aulaRef.data).toLocaleDateString("pt-MZ")})` : ""}
- Fotos do caderno: ${(note.images || []).length} imagem(ns) anexada(s)
- Conteúdo:
"""
${(note.content || "").substring(0, 8000)}
"""

ALUNO: ${userInfo.name} (@${userInfo.username})`
}

export async function tinaExplainNote(
  userId: string,
  noteId: string,
  question: string,
  userInfo: UserInfo
) {
  try {
    const loaded = await loadNoteForExplain(userId, noteId)
    if (!loaded.note) {
      return { success: false as const, error: loaded.error || "Apontamento indisponível" }
    }
    const note = loaded.note

    const messages = touchSession(
      noteChats,
      `${String(userId)}:${note._id.toString()}`,
      noteSystemContent(note, userInfo)
    )
    messages.push({ role: "user", content: question.trim() })

    const result = await chatCompletions({
      model: META_CHAT_MODEL,
      messages: trimHistory(messages, 20),
      temperature: 0.5,
      maxTokens: 2000,
    })

    let response = result.content || "Desculpe, não consegui explicar agora."
    messages.push({ role: "assistant", content: response })

    // Sinalizar sempre quando ainda aguarda revisão do professor
    if (note.status === "pendente") {
      response = `⚠️ Este apontamento ainda aguarda revisão do professor.\n\n${response}`
    }

    return {
      success: true as const,
      response,
      note: {
        id: note._id.toString(),
        titulo: note.titulo,
        disciplina: note.disciplina,
        turma: note.turma,
        status: note.status,
      },
    }
  } catch (error: any) {
    console.error("❌ Erro na Tina explain-note:", error.message)
    return { success: false as const, error: friendlyTinaError(error) }
  }
}
