# Painel web do CRM Imobiliário

Next.js App Router, React e Tailwind. O setup completo, permissões, banco e verificações estão no [README principal](../README.md).

- Desenvolvimento: `npm run dev` → http://localhost:3001/login.
- API esperada: `API_URL=http://localhost:3000` no servidor Next; configure em `.env.local` a partir de `.env.example` se necessário.
- Produção: `npm run build` e `npm start`. Use HTTPS e cookie Secure; para `npm start` local por HTTP, defina `SESSION_COOKIE_SECURE=false` em `.env.local`.
- Verificações: `npm run lint` e `npm run build`. Não há TypeScript configurado.
- Teste integrado do painel compilado: na pasta `api`, `npm run test:web`.

O navegador acessa `/api` na mesma origem. O JWT fica em cookie HttpOnly e é encaminhado à API pelo servidor Next. As páginas protegidas confirmam a sessão/perfil na API; permissões são verificadas novamente no backend.

O painel atual é interno. O site público previsto em ESCOPO ainda não foi implementado.
