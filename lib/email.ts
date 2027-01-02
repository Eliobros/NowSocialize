// Envio de e-mail transacional pela API da Brevo (mesmo provedor do registo).

export interface SendEmailInput {
  to: string
  toName?: string
  subject: string
  htmlContent: string
  textContent?: string
}

export interface SendEmailResult {
  ok: boolean
  status?: number
  error?: string
}

export async function sendEmail({ to, toName, subject, htmlContent, textContent }: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.BREVO_API_KEY
  if (!apiKey) {
    console.error("BREVO_API_KEY não está configurada.")
    return { ok: false, status: 500, error: "Erro de configuração do servidor." }
  }

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: "SocializeNow",
          email: process.env.BREVO_SENDER_EMAIL || "eliobrostech@topaziocoin.online",
        },
        to: [{ email: to, name: toName || to }],
        subject,
        htmlContent,
        ...(textContent ? { textContent } : {}),
      }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      console.error("Erro da Brevo:", errorData)
      return {
        ok: false,
        status: response.status,
        error: (errorData as any)?.message || "Erro ao enviar e-mail.",
      }
    }

    return { ok: true }
  } catch (error) {
    console.error("Erro ao enviar e-mail:", error)
    return { ok: false, status: 500, error: "Erro de conexão ao enviar e-mail." }
  }
}
