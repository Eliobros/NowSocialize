import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Termos de Uso - SocializeNow",
  description: "Regras de uso da rede social SocializeNow.",
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-xl font-semibold mb-3">{title}</h2>
      <div className="space-y-3 text-gray-600 dark:text-gray-300 leading-relaxed">{children}</div>
    </section>
  )
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="container mx-auto px-4 py-12 max-w-3xl">
        <Link href="/" className="text-blue-600 hover:underline text-sm">
          &larr; Voltar para o início
        </Link>
        <h1 className="text-3xl font-bold mt-4 mb-2">Termos de Uso</h1>
        <p className="text-sm text-gray-500 mb-8">Última atualização: 11 de dezembro de 2026</p>

        <Section title="1. O serviço">
          <p>
            O <strong>SocializeNow</strong> é uma rede social onde você pode criar um perfil,
            publicar posts, fotos, vídeos, stories e reels, trocar mensagens, participar de grupos
            e páginas, fazer lives e interagir com outros usuários. Ao criar uma conta, você
            concorda com estes Termos e com nossa{" "}
            <Link href="/privacy" className="text-blue-600 hover:underline">
              Política de Privacidade
            </Link>
            .
          </p>
        </Section>

        <Section title="2. Elegibilidade e conta">
          <p>
            Você deve ter pelo menos 13 anos para usar o SocializeNow. Ao se cadastrar, informe
            dados verdadeiros e mantenha sua senha em sigilo &ndash; você é responsável por toda
            atividade realizada na sua conta. Uma pessoa pode manter apenas uma conta pessoal.
            Avise-nos imediatamente em caso de uso não autorizado.
          </p>
        </Section>

        <Section title="3. Seu conteúdo">
          <p>
            Você mantém todos os direitos sobre o conteúdo que publica, mas nos concede uma licença
            mundial, gratuita e não exclusiva para hospedar, exibir e distribuir esse conteúdo
            dentro da plataforma, conforme suas configurações de visibilidade. Você declara que tem
            direito de publicar o conteúdo e que ele não viola direitos de terceiros. Podemos
            remover conteúdos que violem estes Termos ou a lei, com ou sem aviso prévio.
          </p>
        </Section>

        <Section title="4. Conduta proibida">
          <p>É proibido usar o SocializeNow para:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li>Publicar conteúdo ilegal, violento, pornográfico, de ódio ou discriminatório;</li>
            <li>Assediar, ameaçar, difamar ou expor dados privados de terceiros;</li>
            <li>Explorar sexualmente menores ou publicar qualquer conteúdo envolvendo menores em situação sexual &ndash; isso é crime e será denunciado às autoridades;</li>
            <li>Passar-se por outra pessoa ou criar contas falsas;</li>
            <li>Enviar spam, aplicar golpes, ou distribuir vírus e programas maliciosos;</li>
            <li>Violar direitos autorais, marcas ou outros direitos de terceiros;</li>
            <li>Tentar invadir, sobrecarregar ou fazer engenharia reversa da plataforma;</li>
            <li>Coletar dados de outros usuários por meios automatizados (scraping).</li>
          </ul>
        </Section>

        <Section title="5. Verificação e recursos pagos">
          <p>
            O selo de verificação pode exigir confirmação de identidade por parceiro especializado
            e/ou pagamento, conforme informado no momento da contratação. Valores pagos por selos e
            recursos digitais não são reembolsáveis após a ativação, exceto nos casos exigidos
            pelo Código de Defesa do Consumidor. O selo pode ser revogado em caso de violação
            destes Termos.
          </p>
        </Section>

        <Section title="6. Denúncias e moderação">
          <p>
            Você pode denunciar conteúdos e usuários abusivos pelos canais da plataforma. Analisamos
            denúncias e podemos advertir, suspender temporariamente ou encerrar contas infratoras,
            além de remover conteúdo. Medidas graves (como exploração de menores, terrorismo e
            ameaças concretas) serão comunicadas às autoridades competentes.
          </p>
        </Section>

        <Section title="7. Suspensão e encerramento">
          <p>
            Você pode excluir sua conta a qualquer momento pelas configurações ou entrando em
            contato conosco. Nós podemos suspender ou encerrar contas que violem estes Termos, a
            lei ou direitos de terceiros. Ao encerrar a conta, seu perfil e conteúdos deixam de
            ficar visíveis, observados os prazos legais de guarda de registros.
          </p>
        </Section>

        <Section title="8. Disponibilidade e limitações">
          <p>
            Fornecemos o serviço &ldquo;como está&rdquo;, sem garantia de disponibilidade
            ininterrupta ou livre de erros. Na máxima extensão permitida por lei, não nos
            responsabilizamos por conteúdos publicados por usuários, por condutas de terceiros na
            plataforma, nem por danos indiretos decorrentes do uso do serviço.
          </p>
        </Section>

        <Section title="9. Alterações">
          <p>
            Podemos atualizar estes Termos quando necessário. Mudanças relevantes serão comunicadas
            no app ou por e-mail, e o uso continuado após a vigência significa concordância com a
            nova versão.
          </p>
        </Section>

        <Section title="10. Lei aplicável e contato">
          <p>
            Estes Termos são regidos pelas leis do Brasil. Fica eleito o foro do domicílio do
            usuário para dirimir controvérsias, ressalvadas as hipóteses legais de competência
            diversa. Dúvidas e solicitações:{" "}
            <a href="mailto:contato@socializenow.topaziocoin.online" className="text-blue-600 hover:underline">
              contato@socializenow.topaziocoin.online
            </a>
          </p>
        </Section>
      </div>
    </div>
  )
}
