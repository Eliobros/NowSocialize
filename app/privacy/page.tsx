import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Política de Privacidade - SocializeNow",
  description: "Como o SocializeNow coleta, usa e protege seus dados pessoais (LGPD).",
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-xl font-semibold mb-3">{title}</h2>
      <div className="space-y-3 text-gray-600 dark:text-gray-300 leading-relaxed">{children}</div>
    </section>
  )
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="container mx-auto px-4 py-12 max-w-3xl">
        <Link href="/" className="text-blue-600 hover:underline text-sm">
          &larr; Voltar para o início
        </Link>
        <h1 className="text-3xl font-bold mt-4 mb-2">Política de Privacidade</h1>
        <p className="text-sm text-gray-500 mb-8">Última atualização: 11 de dezembro de 2026</p>

        <Section title="1. Quem somos">
          <p>
            O <strong>SocializeNow</strong> (&ldquo;nós&rdquo;) é uma rede social que permite criar um perfil,
            publicar conteúdos, conversar por mensagens, participar de grupos, fazer lives e
            interagir com outros usuários. Esta política explica quais dados coletamos, para que
            usamos e quais são os seus direitos, em conformidade com a Lei Geral de Proteção de
            Dados (Lei nº 13.709/2018 &ndash; LGPD).
          </p>
        </Section>

        <Section title="2. Dados que coletamos">
          <p><strong>Dados de cadastro:</strong> nome, e-mail, nome de usuário e senha (armazenada
          de forma criptografada &ndash; nunca temos acesso à sua senha em texto). O e-mail é
          verificado por código antes da criação da conta.</p>
          <p><strong>Dados do perfil:</strong> foto de avatar, biografia, interesses selecionados,
          idioma preferido, conexões (seguidores e seguindo) e selo de verificação.</p>
          <p><strong>Conteúdo publicado:</strong> posts, fotos, vídeos, stories, reels, comentários,
          curtidas, compartilhamentos, grupos e páginas que você cria ou dos quais participa.</p>
          <p><strong>Mensagens:</strong> conversas privadas e em grupo, incluindo mensagens de áudio
          e arquivos compartilhados.</p>
          <p><strong>Lives e chamadas:</strong> ao usar transmissões ao vivo ou chamadas de voz e
          vídeo, acessamos sua câmera e microfone somente durante o uso e apenas com a sua
          permissão no navegador ou aplicativo.</p>
          <p><strong>Verificação de identidade (selo):</strong> se você solicitar o selo de
          verificação, seus documentos são processados pelo nosso parceiro de verificação de
          identidade (Persona). Recebemos apenas o resultado (aprovado ou não), não armazenamos
          cópia dos seus documentos.</p>
          <p><strong>Pagamentos:</strong> ao adquirir o selo ou outros recursos pagos, coletamos
          nome, e-mail, valor, meio de pagamento e status da transação. Não armazenamos dados
          completos de cartão.</p>
          <p><strong>Assistente Tina (IA):</strong> mensagens enviadas à assistente virtual são
          processadas por provedor de inteligência artificial para gerar respostas.</p>
          <p><strong>Dados técnicos:</strong> identificadores de notificação push, tipo de
          dispositivo e navegador, status online e registros de acesso necessários à segurança.</p>
        </Section>

        <Section title="3. Como usamos seus dados">
          <p>Usamos os dados para: operar e manter a rede social; exibir seu perfil e conteúdo
          para outros usuários conforme suas configurações; enviar notificações internas e push;
          processar pagamentos; prevenir spam, fraude e abusos; cumprir obrigações legais; e
          melhorar o serviço.</p>
        </Section>

        <Section title="4. Com quem compartilhamos">
          <p>
            Não vendemos seus dados. Compartilhamos apenas com os serviços necessários à operação:
          </p>
          <ul className="list-disc pl-6 space-y-1">
            <li>Hospedagem e banco de dados (MongoDB Atlas);</li>
            <li>Armazenamento de fotos e vídeos (Cloudinary, AWS S3);</li>
            <li>Envio de e-mails transacionais (Brevo, Resend);</li>
            <li>Verificação de identidade (Persona);</li>
            <li>Inteligência artificial da assistente Tina (Google);</li>
            <li>Autoridades, somente quando exigido por lei ou ordem judicial.</li>
          </ul>
          <p>
            Conteúdos que você publica como públicos (posts, perfil, comentários) ficam visíveis
            para outros usuários da plataforma &ndash; isso faz parte do funcionamento de uma rede
            social.
          </p>
        </Section>

        <Section title="5. Cookies e armazenamento local">
          <p>
            Utilizamos armazenamento local no seu navegador para manter sua sessão (token de
            acesso) e preferências de interface. Não utilizamos cookies de publicidade de
            terceiros.
          </p>
        </Section>

        <Section title="6. Seus direitos (LGPD)">
          <p>Você pode, a qualquer momento: confirmar se tratamos seus dados; acessá-los;
          corrigir dados incompletos ou errados; solicitar anonimização, bloqueio ou eliminação;
          pedir portabilidade; e revogar consentimentos. Para exercer esses direitos ou excluir
          sua conta e dados, entre em contato pelo e-mail abaixo.</p>
        </Section>

        <Section title="7. Segurança e retenção">
          <p>
            Protegemos os dados com senhas criptografadas, conexões HTTPS, tokens de acesso e
            controle de acesso aos sistemas. Mantemos seus dados enquanto sua conta estiver ativa
            e pelo período exigido por lei (como registros de acesso, nos termos do Marco Civil
            da Internet). Ao excluir a conta, eliminamos seus dados pessoais, exceto os que a lei
            mandar guardar.
          </p>
        </Section>

        <Section title="8. Crianças e adolescentes">
          <p>
            O SocializeNow é destinado a maiores de 13 anos. Não coletamos intencionalmente dados
            de menores de 13 anos; se identificarmos uma conta nessa situação, ela será removida.
          </p>
        </Section>

        <Section title="9. Alterações nesta política">
          <p>
            Podemos atualizar esta política para refletir mudanças no serviço ou na lei. A versão
            vigente estará sempre publicada nesta página, com a data de atualização.
          </p>
        </Section>

        <Section title="10. Contato">
          <p>
            Dúvidas sobre privacidade ou solicitações sobre seus dados:{" "}
            <a href="mailto:contato@socializenow.topaziocoin.online" className="text-blue-600 hover:underline">
              contato@socializenow.topaziocoin.online
            </a>
          </p>
        </Section>

        <p className="text-sm text-gray-500 mt-8">
          Veja também nossos <Link href="/terms" className="text-blue-600 hover:underline">Termos de Uso</Link>.
        </p>
      </div>
    </div>
  )
}
