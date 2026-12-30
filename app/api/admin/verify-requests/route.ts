import { NextRequest, NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { isAdminAuthorized } from "@/lib/adminAuth"

export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      { error: "Não autorizado" },
      { status: 401 }
    )
  }

  try {
    const client = await clientPromise
    const db = client.db("socializenow")
    const verifyRequests = db.collection("verifyRequests")

    const requests = await verifyRequests
      .aggregate([
        {
          $lookup: {
            from: "users",
            localField: "userId",
            foreignField: "_id",
            as: "user",
          },
        },
        {
          $unwind: "$user",
        },
        {
          $project: {
            category: 1,
            reason: 1,
            socialLinks: 1,
            personaInquiryId: 1,
            identityStatus: 1,
            verificationStatus: 1,
            status: 1,
            submittedAt: 1,
            createdAt: 1,
            updatedAt: 1,
            "user.name": 1,
            "user.email": 1,
            "user.avatar": 1,
            "user.username": 1,
          },
        },
        {
          $sort: { submittedAt: -1 },
        },
      ])
      .toArray()

    // Pedidos antigos (Persona) guardam createdAt/status em vez de
    // submittedAt/verificationStatus — normalizar para a UI não mostrar
    // "Invalid Date" nem badges vazios.
    const normalized = requests.map((r: any) => ({
      ...r,
      category: r.category || "",
      reason: r.reason || "",
      submittedAt: r.submittedAt || r.createdAt || null,
      verificationStatus:
        r.verificationStatus ||
        (r.status === "processing" ? "pending_identity" : "awaiting_team_review"),
      identityStatus: r.identityStatus || "",
    }))

    return NextResponse.json({ requests: normalized })
  } catch (error) {
    console.error("Get verify requests error:", error)
    return NextResponse.json(
      { error: "Erro interno do servidor" },
      { status: 500 }
    )
  }
}

