export const metadata = {
	title: "Política de privacidade",
	alternates: { canonical: "/site/privacidade" },
};

/**
 * Privacy policy of the showcase.
 *
 * @returns The page.
 */
export default function Privacidade() {
	return (
		<main id="conteudo" className="g-institutional g-privacy">
			<span className="g-eyebrow">TRANSPARÊNCIA E CUIDADO</span>
			<h1>Política de privacidade</h1>
			<p className="g-muted">Atualizada em 8 de outubro de 2026.</p>
			<p>
				A Garcia Negócios Imobiliários LTDA é responsável pelo tratamento de dados pessoais
				relacionado ao atendimento prestado por esta vitrine. Esta página explica como as
				informações são utilizadas e como entrar em contato sobre sua privacidade.
			</p>
			<section>
				<h2>O que usamos e para quê</h2>
				<p>
					Você pode consultar imóveis sem criar uma conta. As buscas utilizam os filtros informados
					para apresentar resultados. Ao conversar conosco por WhatsApp, telefone ou e-mail,
					recebemos as informações que você decidir compartilhar, como nome, contato e interesse em
					um imóvel, para responder à solicitação e organizar o atendimento.
				</p>
				<p>
					A infraestrutura que entrega as páginas e as imagens pode processar dados técnicos, como
					endereço IP, navegador e registros de acesso, para funcionamento, segurança e diagnóstico
					de falhas. Evite enviar documentos pessoais pelo primeiro contato; a equipe orientará
					quando forem necessários.
				</p>
			</section>
			<section>
				<h2>Mapas, imagens e serviços externos</h2>
				<p>
					Os mapas são fornecidos pelo Google Maps. No celular, eles só são carregados quando você
					toca em “Ver no mapa”; no computador, são carregados automaticamente nas páginas que
					mostram a região dos imóveis. Esse serviço pode receber informações técnicas da conexão e
					utilizar tecnologias próprias, conforme a{" "}
					<a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
						política de privacidade do Google
					</a>
					. O mapa mostra áreas aproximadas dos imóveis, sem divulgar suas coordenadas exatas.
				</p>
				<p>
					As fotos podem ser entregues por provedores externos de imagens. Ao abrir os links do
					WhatsApp ou Instagram, você acessa serviços da Meta, sujeitos às respectivas políticas. A
					mensagem sugerida pelo site só é enviada quando você confirmar o envio no serviço
					escolhido.
				</p>
			</section>
			<section>
				<h2>Cookies e escolhas</h2>
				<p>
					Esta vitrine conta, por dia, quantas vezes a página de cada imóvel é aberta e quantas
					vezes os botões de contato são tocados. Essa contagem não usa cookies e não identifica
					quem visita o site. Não usamos ferramentas de publicidade comportamental. O navegador
					permite controlar cookies e outras permissões; serviços externos podem ter controles
					adicionais.
				</p>
			</section>
			<section>
				<h2>Compartilhamento e conservação</h2>
				<p>
					As informações de atendimento ficam disponíveis às pessoas responsáveis por responder à
					sua solicitação e aos prestadores necessários à operação dos serviços. Seu uso deve se
					limitar a essa finalidade, às etapas solicitadas de uma negociação e às obrigações
					aplicáveis. Os prazos de conservação dependem da finalidade do atendimento, de eventual
					relação contratual e das exigências legais; informações desnecessárias devem ser
					eliminadas ou anonimizadas.
				</p>
			</section>
			<section>
				<h2>Seus direitos e nosso contato</h2>
				<p>
					Você pode solicitar informações sobre o tratamento, acesso e correção de dados, além de
					eliminação, oposição ou revogação de consentimento quando aplicáveis. A análise considera
					os direitos previstos na LGPD e eventuais obrigações de conservação. Podemos pedir
					informações proporcionais para confirmar sua identidade e proteger seus dados.
				</p>
				<p>
					Envie sua solicitação para{" "}
					<a href="mailto:garcia@garciaimoveis.com.br">garcia@garciaimoveis.com.br</a> ou ligue para{" "}
					<a href="tel:+558332264440">(83) 3226-4440</a>. Nosso endereço é Avenida Senador Ruy
					Carneiro, Sala 101 — Manaíra — João Pessoa — PB.
				</p>
			</section>
			<section>
				<h2>Atualizações</h2>
				<p>
					Esta política será revista quando houver mudanças relevantes nos serviços ou no tratamento
					de dados. A data acima identifica a versão apresentada nesta página.
				</p>
			</section>
		</main>
	);
}
