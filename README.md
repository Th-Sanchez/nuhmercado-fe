# nuhmercado-fe

Aplicativo mobile nativo do **NuhMercado** em **React Native (Expo + TypeScript)**.

## Estrutura Principal

- `src/api/` — Cliente HTTP tipado (`httpClient`), abstração de tokens (`tokenStore`) e funções de API (`healthApi`).
- `src/config/env.ts` — Variáveis de ambiente (`EXPO_PUBLIC_API_URL`).
- `src/navigation/` — Navegação por abas (`Listas`, `Escanear`, `Histórico` e `Perfil`).
- `src/providers/` — `QueryProvider` do TanStack Query.
- `src/screens/` — Telas do app.
- `src/theme/tokens.ts` — Tokens visuais acessíveis (cores, espaçamentos, raios e tipografia).

## Como rodar localmente

1. Copie `.env.example` para `.env` e ajuste `EXPO_PUBLIC_API_URL` se necessário:
   - Simulador iOS: `http://localhost:8080`
   - Emulador Android: `http://10.0.2.2:8080`
   - Celular físico (Expo Go): `http://<IP_DA_SUA_MAQUINA>:8080`
2. Inicie o app:
   ```powershell
   npm run start
   ```

## Verificação de tipos

```powershell
npx tsc --noEmit
```
