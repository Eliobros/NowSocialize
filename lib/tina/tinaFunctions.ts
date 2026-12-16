// lib/tina/tinaFunctions.ts
// Function Calling para Tina IA - Consultas ao MongoDB (dados do usuário autenticado)

import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { imageGenerations, type ChatTool } from "./metaClient"

async function getDb() {
  const client = await clientPromise
  return client.db("socializenow")
}

// ============================================
// 📋 TOOLS (formato OpenAI function calling)
// ============================================

function tool(
  name: string,
  description: string,
  properties: Record<string, any> = {},
  required: string[] = []
): ChatTool {
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: { type: "object", properties, required },
    },
  }
}

export const functionDeclarations: ChatTool[] = [
  tool(
    "minha_conta",
    "Retorna informações da conta do usuário autenticado: nome, email, username, data de criação, interesses, etc."
  ),
  tool("meus_posts", "Lista os posts do usuário autenticado, podendo limitar a quantidade", {
    limite: { type: "number", description: "Quantidade máxima de posts a retornar (padrão: 10)" },
  }),
  tool("meus_seguidores", "Lista os seguidores do usuário autenticado", {
    limite: { type: "number", description: "Quantidade máxima de seguidores a retornar (padrão: 20)" },
  }),
  tool("quem_eu_sigo", "Lista os usuários que o usuário autenticado segue", {
    limite: { type: "number", description: "Quantidade máxima de resultados (padrão: 20)" },
  }),
  tool(
    "minhas_estatisticas",
    "Retorna estatísticas do usuário: total de posts, likes recebidos, comentários, seguidores, seguindo"
  ),
  tool("meus_interesses", "Retorna os interesses que o usuário selecionou no cadastro"),
  tool("minhas_notificacoes", "Lista as notificações mais recentes do usuário autenticado", {
    limite: { type: "number", description: "Quantidade de notificações (padrão: 10)" },
  }),
  tool(
    "ler_apontamento",
    "Lê um apontamento escolar da turma pelo ID, com disciplina, título, conteúdo e estado de revisão (pendente ou validado). Só funciona para apontamentos de grupos onde o usuário é membro.",
    { noteId: { type: "string", description: "ID do apontamento a ler" } },
    ["noteId"]
  ),
  tool(
    "listar_apontamentos",
    "Lista os apontamentos (pendentes e validados) das turmas do usuário, podendo filtrar por disciplina e turma",
    {
      disciplina: { type: "string", description: "Filtrar por disciplina (ex: Matemática)" },
      turma: { type: "string", description: "Filtrar por turma (ex: 11A)" },
      limite: { type: "number", description: "Quantidade máxima de apontamentos (padrão: 10)" },
    }
  ),
  tool(
    "sugerir_texto_post",
    "Gera uma sugestão de texto para o usuário publicar como post, baseado em um assunto/tema fornecido",
    {
      assunto: { type: "string", description: "O assunto ou tema sobre o qual o post deve ser escrito" },
      tom: { type: "string", description: "Tom do texto: casual, profissional, engraçado, motivacional, informativo" },
    },
    ["assunto"]
  ),
  tool(
    "gerar_imagem",
    "Gera uma imagem, diagrama ou ilustração educativa (ou imagem para post) a partir de uma descrição. Use quando o usuário pedir para criar, desenhar ou ilustrar algo.",
    {
      descricao: { type: "string", description: "Descrição detalhada da imagem a gerar" },
      estilo: { type: "string", description: "Estilo opcional: realista, diagrama, cartoon, minimalista" },
    },
    ["descricao"]
  ),
]

// ============================================
// 🔧 IMPLEMENTAÇÕES DAS FUNÇÕES
// ============================================

const functionImplementations: Record<string, (args: any, userId: string) => Promise<any>> = {
  async minha_conta(_args: any, userId: string) {
    const db = await getDb()
    const user = await db.collection("users").findOne(
      { _id: new ObjectId(userId) },
      { projection: { password: 0 } }
    )

    if (!user) return { erro: "Usuário não encontrado" }

    const followersCount = await db.collection("follows").countDocuments({ followingId: new ObjectId(userId) })
    const followingCount = await db.collection("follows").countDocuments({ followerId: new ObjectId(userId) })
    const postsCount = await db.collection("posts").countDocuments({ authorId: new ObjectId(userId) })

    return {
      nome: user.name,
      email: user.email,
      username: user.username,
      email_verificado: user.userEmailVerified ?? false,
      verificado: user.isVerified ?? false,
      interesses: user.interests || [],
      total_posts: postsCount,
      total_seguidores: followersCount,
      total_seguindo: followingCount,
      cadastrado_em: user.createdAt,
    }
  },

  async meus_posts({ limite = 10 }: any, userId: string) {
    const db = await getDb()
    const posts = await db
      .collection("posts")
      .find({ authorId: new ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(limite)
      .toArray()

    return {
      total: posts.length,
      posts: posts.map((p) => ({
        id: p._id.toString(),
        conteudo: p.content?.substring(0, 200),
        tem_imagem: !!p.image,
        likes: p.likes || 0,
        criado_em: p.createdAt,
      })),
    }
  },

  async meus_seguidores({ limite = 20 }: any, userId: string) {
    const db = await getDb()
    const follows = await db
      .collection("follows")
      .aggregate([
        { $match: { followingId: new ObjectId(userId) } },
        {
          $lookup: {
            from: "users",
            localField: "followerId",
            foreignField: "_id",
            as: "user",
          },
        },
        { $unwind: "$user" },
        { $limit: limite },
        {
          $project: {
            "user.name": 1,
            "user.username": 1,
            "user.avatar": 1,
            createdAt: 1,
          },
        },
      ])
      .toArray()

    return {
      total: follows.length,
      seguidores: follows.map((f) => ({
        nome: f.user.name,
        username: f.user.username,
        desde: f.createdAt,
      })),
    }
  },

  async quem_eu_sigo({ limite = 20 }: any, userId: string) {
    const db = await getDb()
    const follows = await db
      .collection("follows")
      .aggregate([
        { $match: { followerId: new ObjectId(userId) } },
        {
          $lookup: {
            from: "users",
            localField: "followingId",
            foreignField: "_id",
            as: "user",
          },
        },
        { $unwind: "$user" },
        { $limit: limite },
        {
          $project: {
            "user.name": 1,
            "user.username": 1,
            "user.avatar": 1,
            createdAt: 1,
          },
        },
      ])
      .toArray()

    return {
      total: follows.length,
      seguindo: follows.map((f) => ({
        nome: f.user.name,
        username: f.user.username,
        desde: f.createdAt,
      })),
    }
  },

  async minhas_estatisticas(_args: any, userId: string) {
    const db = await getDb()
    const uid = new ObjectId(userId)

    const [postsCount, followersCount, followingCount, likesReceived] = await Promise.all([
      db.collection("posts").countDocuments({ authorId: uid }),
      db.collection("follows").countDocuments({ followingId: uid }),
      db.collection("follows").countDocuments({ followerId: uid }),
      db
        .collection("posts")
        .aggregate([
          { $match: { authorId: uid } },
          { $group: { _id: null, totalLikes: { $sum: "$likes" } } },
        ])
        .toArray(),
    ])

    return {
      total_posts: postsCount,
      total_seguidores: followersCount,
      total_seguindo: followingCount,
      total_likes_recebidos: likesReceived[0]?.totalLikes || 0,
    }
  },

  async meus_interesses(_args: any, userId: string) {
    const db = await getDb()
    const user = await db.collection("users").findOne(
      { _id: new ObjectId(userId) },
      { projection: { interests: 1 } }
    )

    return {
      interesses: user?.interests || [],
    }
  },

  async minhas_notificacoes({ limite = 10 }: any, userId: string) {
    const db = await getDb()
    const notifs = await db
      .collection("notifications")
      .find({ userId: new ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(limite)
      .toArray()

    return {
      total: notifs.length,
      notificacoes: notifs.map((n) => ({
        tipo: n.type,
        mensagem: n.message?.substring(0, 100),
        lida: !!n.readAt,
        data: n.createdAt,
      })),
    }
  },

  async ler_apontamento({ noteId }: any, userId: string) {
    if (!noteId || !ObjectId.isValid(noteId)) {
      return { erro: "ID do apontamento inválido" }
    }
    const db = await getDb()
    const note = await db.collection("school_notes").findOne({ _id: new ObjectId(noteId) })
    if (!note) return { erro: "Apontamento não encontrado" }

    const group = await db.collection("groups").findOne({
      _id: note.groupId,
      "members.userId": new ObjectId(userId),
    })
    if (!group) return { erro: "Você não tem acesso a este apontamento" }

    // Rascunho: só autor, professor e coordenador
    if (note.status === "rascunho") {
      const member = group.members.find((m: any) => String(m.userId) === String(userId))
      const privileged = member?.schoolRole === "professor" || member?.schoolRole === "coordenador"
      if (String(note.autorEscrivaoId) !== String(userId) && !privileged) {
        return { erro: "Apontamento não disponível" }
      }
    }

    return {
      id: note._id.toString(),
      titulo: note.titulo,
      disciplina: note.disciplina,
      turma: note.turma,
      estado_revisao: note.status,
      aula: note.aulaRef || null,
      conteudo: (note.content || "").substring(0, 6000),
      tem_fotos_caderno: (note.images || []).length > 0,
      total_fotos: (note.images || []).length,
      validado_em: note.validatedAt || null,
    }
  },

  async listar_apontamentos({ disciplina, turma, limite = 10 }: any, userId: string) {
    const db = await getDb()
    const groups = await db
      .collection("groups")
      .find({ "members.userId": new ObjectId(userId) })
      .project({ _id: 1 })
      .toArray()
    const groupIds = groups.map((g) => g._id)
    if (groupIds.length === 0) return { total: 0, apontamentos: [] }

    const match: Record<string, any> = {
      groupId: { $in: groupIds },
      status: { $in: ["pendente", "validado"] },
    }
    if (disciplina) match.disciplina = disciplina
    if (turma) match.turma = turma

    const notes = await db
      .collection("school_notes")
      .find(match)
      .sort({ createdAt: -1 })
      .limit(Math.min(limite, 30))
      .project({ titulo: 1, disciplina: 1, turma: 1, status: 1, createdAt: 1 })
      .toArray()

    return {
      total: notes.length,
      apontamentos: notes.map((n) => ({
        id: n._id.toString(),
        titulo: n.titulo,
        disciplina: n.disciplina,
        turma: n.turma,
        estado_revisao: n.status,
        criado_em: n.createdAt,
      })),
    }
  },

  async sugerir_texto_post({ assunto, tom = "casual" }: any, _userId: string) {
    // This function is special - it just returns context for the AI to generate the text
    return {
      instrucao: `Gere um texto criativo para post de rede social sobre "${assunto}" com tom ${tom}. O texto deve ser natural, envolvente e adequado para a SocializeNow. Máximo de 280 caracteres.`,
      assunto,
      tom,
    }
  },

  async gerar_imagem({ descricao, estilo }: any, _userId: string) {
    if (!descricao || !String(descricao).trim()) {
      return { erro: "Descreva a imagem a gerar" }
    }
    const prompt = estilo
      ? `${String(descricao).trim()} (estilo: ${String(estilo).trim()})`
      : String(descricao).trim()
    try {
      const img = await imageGenerations({ prompt: prompt.slice(0, 1000) })
      return {
        instrucao:
          "A imagem foi gerada. Apresente-a ao usuário com uma frase curta e mostre a imagem usando o formato ![descrição](url).",
        imagem_url: img.url,
        descricao_usada: prompt.slice(0, 200),
      }
    } catch (error: any) {
      console.error("❌ Erro ao gerar imagem:", error.message)
      return { erro: "Não consegui gerar a imagem agora. Peça de novo em instantes." }
    }
  },
}

// ============================================
// 🔧 EXECUTOR DE FUNÇÕES
// ============================================

export async function executeFunction(functionName: string, args: any, userId: string) {
  const fn = functionImplementations[functionName]
  if (!fn) {
    return { erro: `Função '${functionName}' não encontrada` }
  }

  try {
    console.log(`🔧 Tina IA - Executando: ${functionName}`, JSON.stringify(args))
    const result = await fn(args, userId)
    console.log(`✅ Função ${functionName} executada com sucesso`)
    return result
  } catch (error: any) {
    console.error(`❌ Erro na função ${functionName}:`, error.message)
    return { erro: `Falha ao executar ${functionName}: ${error.message}` }
  }
}
