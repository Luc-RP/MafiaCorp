# Recuperação de senha por e-mail

- **Meu Perfil → Configurar e-mail de recuperação:** visita autenticada, senha atual e código recebido no endereço informado. Usuários existentes não têm e-mail presumido. Quem perdeu acesso antes de confirmar um endereço ainda precisa do procedimento administrativo já existente.
- **Esqueci minha senha:** recebe um código de 8 dígitos válido por 10 minutos, com 5 tentativas. A solicitação não revela se o endereço existe. A troca revoga sessões antigas sem mudar o cargo. A rota emergencial antiga é independente.
- Teste automatizado: `npm ci && npm test` com PostgreSQL local em memória e caixa fictícia. Nenhum código ou e-mail real é usado nos testes.
- Preparação: aplique `007_email_recovery.sql` no banco correto e valide primeiro fora de produção. Configure as seguintes variáveis **somente no servidor**:
  - `MC_SMTP_USER`: endereço Gmail dedicado.
  - `MC_SMTP_APP_PASSWORD`: senha de app do Google (verificação em duas etapas exigida); não é a senha principal da conta.
  - `MC_RECOVERY_CODE_SECRET`: 32 bytes aleatórios codificados em 64 caracteres hexadecimais, exclusivo para este site. Não registre nem compartilhe.
  - `MC_RECOVERY_ENABLED=true`: ligue somente no ambiente de teste até verificar envio real e login. Ativar em produção exige que a migração e as credenciais já estejam prontas.
- No teste de entrega, use uma conta de teste e endereço autorizado. Verifique recepção, expiração, revogação de sessão e login com a senha nova. Se o Gmail bloquear o SMTP do ambiente, use um remetente transacional aprovado antes do lançamento.
